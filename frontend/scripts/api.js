export default class APIService {
    constructor() {
        this.baseURL = 'http://localhost:8000';
        this.token = localStorage.getItem('user_token');
    }

    setToken(token) {
        this.token = token;
        localStorage.setItem('user_token', token);
    }

    getHeaders() {
        const headers = {
            'Content-Type': 'application/json',
        };
        if (this.token) {
            headers['Authorization'] = `Bearer ${this.token}`;
        }
        return headers;
    }
    async handleResponse(response) {
        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.detail || 'Ошибка сервера');
        }
        return response.json();
    }

    
    async register(username, email, password) {
        const response = await fetch(`${this.baseURL}/auth/register`, {
            method: 'POST',
            headers: this.getHeaders(),
            body: JSON.stringify({ username, email, password }),
        });
        return this.handleResponse(response);
    }

    
    async login(email, password) {
        const response = await fetch(`${this.baseURL}/auth/login`, {
            method: 'POST',
            headers: this.getHeaders(),
            body: JSON.stringify({ email, password }),
        });
        const data = await this.handleResponse(response);
        if (data.access_token) {
            this.setToken(data.access_token);
        }
        return data;
    }
    async createSession() {
        const response = await fetch(`${this.baseURL}/chat/session`, {
            method: 'POST',
            headers: this.getHeaders(),
        });
        return this.handleResponse(response);
    }
    async getSessions() {
        const response = await fetch(`${this.baseURL}/chat/sessions`, {
            method: 'GET',
            headers: this.getHeaders(),
        });
        return this.handleResponse(response);
    }
    async sendMessage(sessionId, message) {
        const response = await fetch(`${this.baseURL}/chat/message`, {
            method: 'POST',
            headers: this.getHeaders(),
            body: JSON.stringify({
                session_id: sessionId,
                message: message,
            }),
        });
        return this.handleResponse(response);
    }
    async getChatHistory(sessionId) {
        const response = await fetch(`${this.baseURL}/chat/history/${sessionId}`, {
            method: 'GET',
            headers: this.getHeaders(),
        });
        return this.handleResponse(response);
    }
    async clearHistory() {
        const response = await fetch(`${this.baseURL}/chat/clear-history`, {
            method: 'POST',
            headers: this.getHeaders(),
        });
        return this.handleResponse(response);
    }
    createWebSocket(sessionId) {
        const ws = new WebSocket(`${this.baseURL.replace('http', 'ws')}/ws/chat?session_id=${sessionId}`);
        ws.onopen = () => {
            console.log('WebSocket соединение установлено');
        };
        ws.onmessage = (event) => {
            const data = JSON.parse(event.data);
            if (data.type === 'message') {
                const customEvent = new CustomEvent('websocket-message', { detail: data });
                window.dispatchEvent(customEvent);
            }
        };
        ws.onerror = (error) => {
            console.error('WebSocket ошибка:', error);
        };
        return ws;
    }
    async checkHealth() {
        try {
            const response = await fetch(`${this.baseURL}/health`);
            return response.ok;
        } catch {
            return false;
        }
    }
}


