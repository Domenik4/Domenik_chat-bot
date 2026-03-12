import APIService from './api.js';
import ChatManager from './chat.js';

class ChatBotApp {
    constructor() {
        this.chatManager = new ChatManager();
        this.apiService = new APIService();
        this.currentSessionId = null;
        this.currentUser = null;
        this.isTyping = false;

        this.initializeElements();
        this.bindEvents();
        this.loadFromStorage();
        this.checkAuthStatus();
    }
    initializeElements() {
        this.messageInput = document.getElementById('messageInput');
        this.sendButton = document.getElementById('sendButton');
        this.clearChatBtn = document.getElementById('clearChatBtn');
        this.clearHistoryBtn = document.getElementById('clearHistoryBtn');
        this.newChatBtn = document.getElementById('newChatBtn');
        this.chatMessages = document.getElementById('chatMessages');
        this.typingIndicator = document.getElementById('typingIndicator');

        this.loginBtn = document.getElementById('loginBtn');
        this.registerBtn = document.getElementById('registerBtn');
        this.authModal = document.getElementById('authModal');
        this.registerModal = document.getElementById('registerModal');
        this.authForm = document.getElementById('authForm');
        this.registerForm = document.getElementById('registerForm');
        this.switchToRegister = document.getElementById('switchToRegister');
        this.closeModals = document.querySelectorAll('.close-modal');

        this.sessionsList = document.getElementById('sessionsList');
        this.botStatus = document.getElementById('botStatus');
    }
    bindEvents() {
        this.sendButton.addEventListener('click', () => this.sendMessage());
        this.messageInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                this.sendMessage();
            }
        });

        this.messageInput.addEventListener('input', () => {
            this.messageInput.style.height = 'auto';
            this.messageInput.style.height = `${this.messageInput.scrollHeight}px`;
        });

        this.clearChatBtn.addEventListener('click', () => this.clearCurrentChat());
        this.clearHistoryBtn.addEventListener('click', () => this.clearAllHistory());

        this.newChatBtn.addEventListener('click', () => this.createNewSession());

        this.loginBtn.addEventListener('click', () => this.showModal('authModal'));
        this.registerBtn.addEventListener('click', () => this.showModal('registerModal'));
        this.authForm.addEventListener('submit', (e) => this.handleLogin(e));
        this.registerForm.addEventListener('submit', (e) => this.handleRegister(e));
        this.switchToRegister.addEventListener('click', (e) => {
            e.preventDefault();
            this.hideModal('authModal');
            this.showModal('registerModal');
        });

        this.closeModals.forEach((btn) => {
            btn.addEventListener('click', () => {
                this.hideModal('authModal');
                this.hideModal('registerModal');
            });
        });

        window.addEventListener('click', (e) => {
            if (e.target === this.authModal) this.hideModal('authModal');
            if (e.target === this.registerModal) this.hideModal('registerModal');
        });
    }
    async sendMessage() {
        const message = this.messageInput.value.trim();
        if (!message || this.isTyping) return;
        
        this.chatManager.addMessage(message, 'user');
        this.messageInput.value = '';
        this.messageInput.style.height = 'auto';

        this.scrollToBottom();

        this.showTypingIndicator();

        try {
            if (!this.currentSessionId) {
                const session = await this.apiService.createSession();
                this.currentSessionId = session.id;
            }

            const response = await this.apiService.sendMessage(
                this.currentSessionId,
                message,
            );

            const botResponse = response.text;
            this.hideTypingIndicator();
            this.chatManager.addMessage(botResponse, 'bot');

            if (this.currentUser) {
                await this.loadSessions();
            }
            this.scrollToBottom();
        } catch (error) {
            console.error('Ошибка отправки сообщения:', error);
            this.hideTypingIndicator();
            this.chatManager.addMessage(
                'Извините, произошла ошибка. Пожалуйста, попробуйте позже.',
                'bot',
            );
        }
    }
    showTypingIndicator() {
        this.isTyping = true;
        this.typingIndicator.classList.add('active');
        this.messageInput.disabled = true;
        this.sendButton.disabled = true;
    }
    hideTypingIndicator() {
        this.isTyping = false;
        this.typingIndicator.classList.remove('active');
        this.messageInput.disabled = false;
        this.sendButton.disabled = false;
    }
    scrollToBottom() {
        this.chatMessages.scrollTop = this.chatMessages.scrollHeight;
    }
    clearCurrentChat() {
        if (confirm('Вы уверены, что хотите очистить текущий чат?')) {
            this.chatMessages.innerHTML = '';
            if (this.currentSessionId) {
                localStorage.removeItem(`chat_session_${this.currentSessionId}`);
            }
            this.chatManager.addMessage('Чат очищен. Чем могу помочь?', 'bot');
        }
    }
    async clearAllHistory() {
        if (confirm('Вы уверены, что хотите очистить всю историю чатов?')) {
            localStorage.clear();
            this.sessionsList.innerHTML = '';
            if (this.currentUser) {
                try {
                    await this.apiService.clearHistory();
                } catch (error) {
                    console.error('Ошибка очистки истории на сервере:', error);
                }
            }
        }
    }
    async createNewSession() {
        if (this.currentUser) {
            try {
                const session = await this.apiService.createSession();
                this.currentSessionId = session.id;
                await this.loadSessions();
            } catch (error) {
                console.error('Ошибка создания сессии:', error);
            }
        } else {
            this.currentSessionId = `session_${Date.now()}`;
        }
        this.chatMessages.innerHTML = '';
        this.chatManager.addMessage(
            'Привет! Я бот технической поддержки. Чем могу помочь?',
            'bot',
        );
    }
    async loadSessions() {
        if (!this.currentUser) {
            this.loadLocalSessions();
            return;
        }
        try {
            const sessions = await this.apiService.getSessions();
            this.renderSessions(sessions);
        } catch (error) {
            console.error('Ошибка загрузки сессий:', error);
            this.loadLocalSessions();
        }
    }
    loadLocalSessions() {
        const sessions = [];
        for (let i = 0; i < localStorage.length; i += 1) {
            const key = localStorage.key(i);
            if (key.startsWith('chat_session_')) {
                sessions.push({
                    id: key.replace('chat_session_', ''),
                    lastMessage: 'Локальная сессия',
                    timestamp: new Date().toLocaleTimeString(),
                });
            }
        }
        this.renderSessions(sessions);
    }
    renderSessions(sessions) {
        this.sessionsList.innerHTML = '';
        sessions.forEach((session) => {
            const sessionElement = document.createElement('div');
            sessionElement.className = `session-item ${session.id === this.currentSessionId ? 'active' : ''}`;
            sessionElement.innerHTML = `
                <i class="fas fa-comment"></i>
                <span>${session.lastMessage || 'Новая сессия'}</span>
                <span class="session-time">${session.timestamp || ''}</span>
            `;
            sessionElement.addEventListener('click', () => this.loadSession(session.id));
            this.sessionsList.appendChild(sessionElement);
        });
    }
    async loadSession(sessionId) {
        this.currentSessionId = sessionId;
        this.chatMessages.innerHTML = '';

        if (this.currentUser) {
            try {
                const history = await this.apiService.getChatHistory(sessionId);
                history.forEach((msg) => {
                    this.chatManager.addMessage(msg.text, msg.sender === 'user' ? 'user' : 'bot');
                });
            } catch (error) {
                console.error('Ошибка загрузки истории:', error);
            }
        } else {
            const history = JSON.parse(localStorage.getItem(`chat_session_${sessionId}`) || '[]');
            history.forEach((msg) => {
                this.chatManager.addMessage(msg.text, msg.sender || msg.type);
            });
        }
        document.querySelectorAll('.session-item').forEach((item) => {
            item.classList.remove('active');
        });
        this.scrollToBottom();
    }
    async handleLogin(e) {
        e.preventDefault();
        const email = document.getElementById('email').value;
        const password = document.getElementById('password').value;
        try {
            const response = await this.apiService.login(email, password);
            this.currentUser = {
                email,
                token: response.access_token,
            };
            localStorage.setItem('user_token', response.access_token);
            localStorage.setItem('user_email', email);
            this.hideModal('authModal');
            this.updateAuthUI();
            await this.loadSessions();
            this.showNotification('Вы успешно авторизовались!', 'success');
        } catch (error) {
            console.error('Ошибка авторизации:', error);
            this.showNotification('Ошибка авторизации. Проверьте данные.', 'error');
        }
    }
    async handleRegister(e) {
        e.preventDefault();
        const username = document.getElementById('regUsername').value;
        const email = document.getElementById('regEmail').value;
        const password = document.getElementById('regPassword').value;
        try {
            await this.apiService.register(username, email, password);
            this.hideModal('registerModal');
            this.showNotification('Регистрация успешна! Теперь вы можете войти.', 'success');
            this.showModal('authModal');
        } catch (error) {
            console.error('Ошибка регистрации:', error);
            this.showNotification('Ошибка регистрации. Возможно, email уже используется.', 'error');
        }
    }
    checkAuthStatus() {
        const token = localStorage.getItem('user_token');
        const email = localStorage.getItem('user_email');
        if (token && email) {
            this.currentUser = { email, token };
            this.updateAuthUI();
            this.apiService.setToken(token);
        }
    }
    updateAuthUI() {
        if (this.currentUser) {
            this.loginBtn.innerHTML = `<i class="fas fa-user"></i> ${this.currentUser.email}`;
            this.registerBtn.innerHTML = '<i class="fas fa-sign-out-alt"></i> Выйти';
            this.registerBtn.onclick = () => this.logout();
        } else {
            this.loginBtn.innerHTML = '<i class="fas fa-sign-in-alt"></i> Войти';
            this.registerBtn.innerHTML = '<i class="fas fa-user-plus"></i> Регистрация';
            this.registerBtn.onclick = () => this.showModal('registerModal');
        }
    }
    logout() {
        this.currentUser = null;
        localStorage.removeItem('user_token');
        localStorage.removeItem('user_email');
        this.updateAuthUI();
        this.showNotification('Вы вышли из системы', 'info');
    }

    showModal(modalId) {
        document.getElementById(modalId).classList.add('active');
    }

    hideModal(modalId) {
        document.getElementById(modalId).classList.remove('active');
    }

    showNotification(message, type = 'info') {
        const notification = document.createElement('div');
        notification.className = `notification notification-${type}`;
        notification.innerHTML = `
            <i class="fas fa-${type === 'success' ? 'check-circle' : type === 'error' ? 'exclamation-circle' : 'info-circle'}"></i>
            <span>${message}</span>
        `;
        document.body.appendChild(notification);
        setTimeout(() => {
            notification.classList.add('show');
        }, 10);
        setTimeout(() => {
            notification.classList.remove('show');
            setTimeout(() => {
                if (notification.parentNode) {
                    notification.parentNode.removeChild(notification);
                }
            }, 300);
        }, 3000);
    }

    loadFromStorage() {
        const lastSession = localStorage.getItem('last_session');
        if (lastSession) {
            this.currentSessionId = lastSession;
            this.loadSession(lastSession);
        }
    }

    saveToStorage() {
        if (this.currentSessionId) {
            localStorage.setItem('last_session', this.currentSessionId);
        }
    }
}
const notificationStyles = document.createElement('style');
notificationStyles.textContent = `
    .notification {
        position: fixed;
        top: 20px;
        right: 20px;
        padding: 1rem 1.5rem;
        border-radius: 8px;
        color: white;
        display: flex;
        align-items: center;
        gap: 0.75rem;
        z-index: 2000;
        transform: translateX(150%);
        transition: transform 0.3s ease;
        box-shadow: 0 4px 12px rgba(0,0,0,0.15);
    }
    .notification.show {
        transform: translateX(0);
    }
    .notification-success {
        background: linear-gradient(45deg, #00b894, #00cec9);
    }
    .notification-error {
        background: linear-gradient(45deg, #d63031, #fd79a8);
    }
    .notification-info {
        background: linear-gradient(45deg, #0984e3, #74b9ff);
    }
    .notification i {
        font-size: 1.25rem;
    }
`;
document.head.appendChild(notificationStyles);

document.addEventListener('DOMContentLoaded', () => {
    window.chatApp = new ChatBotApp();
});


