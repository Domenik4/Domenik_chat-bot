from fastapi import FastAPI, WebSocket, WebSocketDisconnect, HTTPException, Depends
from fastapi.middleware.cors import CORSMiddleware
from contextlib import asynccontextmanager
import asyncio
from typing import List, Optional
from datetime import datetime
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
import os
from pathlib import Path

from backend.database import engine, get_db
from backend.models import Base, User, Session, Message
from backend.schemas import (
    UserCreate,
    UserLogin,
    UserResponse,
    MessageCreate,
    MessageResponse,
    SessionCreate,
    SessionResponse,
    Token,
)
from backend.auth import (
    create_access_token,
    get_current_user,
    verify_password,
    get_password_hash,
    decode_access_token,
)
from backend.bot_logic import BotProcessor


Base.metadata.create_all(bind=engine)


@asynccontextmanager
async def lifespan(app: FastAPI):
    print("Сервер запущен")
    yield
    print("Сервер остановлен")


app = FastAPI(
    title="Чат-бот поддержки API",
    description="API для чат-бота технической поддержки",
    version="1.0.0",
    lifespan=lifespan,
)

frontend_dir = Path(__file__).resolve().parent.parent / 'frontend'
app.mount("/static", StaticFiles(directory=str(frontend_dir)), name="static")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

bot_processor = BotProcessor()
active_connections: List[WebSocket] = []





@app.get("/")
def serve_frontend():
    return FileResponse(str(frontend_dir / 'index.html'))



@app.post("/auth/register", response_model=UserResponse)
async def register(user_data: UserCreate, db=Depends(get_db)):
    existing_user = db.query(User).filter(
        (User.email == user_data.email) | (User.username == user_data.username)
    ).first()
    if existing_user:
        raise HTTPException(
            status_code=400,
            detail="Пользователь с таким email или именем уже существует",
        )
    hashed_password = get_password_hash(user_data.password)
    user = User(
        username=user_data.username,
        email=user_data.email,
        hashed_password=hashed_password,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


@app.post("/auth/login", response_model=Token)
async def login(user_data: UserLogin, db=Depends(get_db)):
    user = db.query(User).filter(User.email == user_data.email).first()
    if not user or not verify_password(user_data.password, user.hashed_password):
        raise HTTPException(status_code=401, detail="Неверный email или пароль")
    access_token = create_access_token(data={"sub": user.email})
    return {"access_token": access_token, "token_type": "bearer"}


@app.post("/chat/session", response_model=SessionResponse)
async def create_session(db=Depends(get_db)):
    session = Session(user_id=None)
    db.add(session)
    db.commit()
    db.refresh(session)
    return session


@app.get("/chat/sessions", response_model=List[SessionResponse])
async def get_sessions(current_user: User = Depends(get_current_user), db=Depends(get_db)):
    sessions = (
        db.query(Session)
        .filter(Session.user_id == current_user.id)
        .order_by(Session.created_at.desc())
        .all()
    )
    return sessions


@app.post("/chat/message", response_model=MessageResponse)
async def send_message( 
    message_data: MessageCreate,
    db = Depends(get_db),
):
    session = db.query(Session).filter(Session.id == message_data.session_id).first()
    if not session:
        session = await create_session(db)
        
    user_message = Message(
        session_id=session.id,
        text=message_data.message,
        sender="user",
    )
    db.add(user_message)

    bot_response = bot_processor.process_message(message_data.message)

    bot_message = Message(
        session_id=session.id,
        text=bot_response,
        sender="bot",
    )
    db.add(bot_message)

    db.commit()
    db.refresh(bot_message)
    return bot_message


@app.get("/chat/history/{session_id}", response_model=List[MessageResponse])
async def get_chat_history(
    session_id: str,
    db = Depends(get_db),
):
    session = db.query(Session).filter(Session.id == session_id).first()
    if not session:
        raise HTTPException(status_code=404, detail="Сессия не найдена")
    messages = (
        db.query(Message)
        .filter(Message.session_id == session_id)
        .order_by(Message.created_at.asc())
        .all()
    )
    return messages


@app.post("/chat/clear-history")
async def clear_history(current_user: User = Depends(get_current_user), db=Depends(get_db)):

    deleted_count = db.query(Session).filter(Session.user_id == current_user.id).delete()
    db.commit()
    return {"message": f"Удалено {deleted_count} сессий"}


@app.websocket("/ws/chat")
async def websocket_chat(websocket: WebSocket, token: Optional[str] = None):
    
    await websocket.accept()
    db_gen = get_db()
    db = next(db_gen)
    try:
        user = None
        if token:
            email = decode_access_token(token)
            if email:
                user = db.query(User).filter(User.email == email).first()
        
        session = Session(user_id=user.id if user else None)
        db.add(session)
        db.commit()
        db.refresh(session)

        active_connections.append(websocket)
        while True:
            data = await websocket.receive_json()
            message_text = data.get("message", "").strip()
            if not message_text:
                continue

            user_message = Message(
                session_id=session.id,
                text=message_text,
                sender="user",
            )
            db.add(user_message)

            await asyncio.sleep(1.5)

            bot_response = bot_processor.process_message(message_text)
            bot_message = Message(
                session_id=session.id,
                text=bot_response,
                sender="bot",
            )
            db.add(bot_message)
            db.commit()

            await websocket.send_json(
                {
                    "type": "message",
                    "text": bot_response,
                    "sender": "bot",
                    "timestamp": datetime.now().isoformat(),
                }
            )
    except WebSocketDisconnect:
        if websocket in active_connections:
            active_connections.remove(websocket)
    except Exception as e:
        print(f"WebSocket ошибка: {e}")
    finally:
        db.close()
        try:
            db_gen.close()
        except Exception:
            pass


@app.get("/users/me", response_model=UserResponse)
async def read_users_me(current_user: User = Depends(get_current_user)):
    return current_user