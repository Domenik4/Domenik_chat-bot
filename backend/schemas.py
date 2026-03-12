from pydantic import BaseModel, EmailStr, constr
from datetime import datetime
from typing import Optional


class UserBase(BaseModel):
    username: str = constr(min_length=3, max_length=50)
    email: EmailStr


class UserCreate(UserBase):
    password: str = constr(min_length=6)


class UserLogin(BaseModel):
    email: EmailStr
    password: str


class UserResponse(UserBase):
    id: str
    is_active: bool
    created_at: datetime

    class Config:
        from_attributes = True


class SessionBase(BaseModel):
    pass


class SessionCreate(SessionBase):
    pass


class SessionResponse(SessionBase):
    id: str
    user_id: Optional[str]
    created_at: datetime

    class Config:
        from_attributes = True


class MessageCreate(BaseModel):
    session_id: str
    message: str = constr(min_length=1, max_length=2000)


class MessageResponse(BaseModel):
    id: str
    session_id: str
    text: str
    sender: str
    created_at: datetime

    class Config:
        from_attributes = True


class Token(BaseModel):
    access_token: str
    token_type: str


class TokenData(BaseModel):
    email: Optional[str] = None