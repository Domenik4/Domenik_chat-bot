export default class ChatManager {
    constructor() {
        this.messages = [];
        this.currentSessionId = null;
    }
    addMessage(text, sender = 'user') {
        const message = {
            id: Date.now(),
            text,
            sender,
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            date: new Date().toISOString(),
        };
        this.messages.push(message);
        this.renderMessage(message);
        this.saveToStorage();
        return message;
    }
    renderMessage(message) {
        const chatMessages = document.getElementById('chatMessages');
        const messageElement = document.createElement('div');
        messageElement.className = `message ${message.sender}-message`;
        messageElement.innerHTML = `
            <div class="message-avatar">
                <i class="fas fa-${message.sender === 'user' ? 'user' : 'robot'}"></i>
            </div>
            <div class="message-content">
                <div class="message-sender">${message.sender === 'user' ? 'Вы' : 'ТехПоддержка Бот'}</div>
                <div class="message-text">${this.formatMessage(message.text)}</div>
                <div class="message-time">${message.timestamp}</div>
            </div>
        `;
        chatMessages.appendChild(messageElement);
    }
    formatMessage(text) {
        let result = text.replace(/\n/g, '<br>');
        result = result.replace(/\* (.*?)(?=\n|$)/g, '<li>$1</li>');
        result = result.replace(/(<li>.*<\/li>)/s, '<ul>$1</ul>');
        result = result.replace(/`(.*?)`/g, '<code>$1</code>');
        return result;
    }
    getMessages() {
        return this.messages;
    }
    clearMessages() {
        this.messages = [];
        const chatMessages = document.getElementById('chatMessages');
        chatMessages.innerHTML = '';
        this.clearStorage();
    }
    saveToStorage() {
        if (!this.currentSessionId) {
            this.currentSessionId = `session_${Date.now()}`;
        }
        localStorage.setItem(
            `chat_session_${this.currentSessionId}`,
            JSON.stringify(this.messages),
        );
        localStorage.setItem('last_session', this.currentSessionId);
    }
    loadFromStorage(sessionId = null) {
        const sessionToLoad = sessionId || localStorage.getItem('last_session');
        if (!sessionToLoad) return [];
        const stored = localStorage.getItem(`chat_session_${sessionToLoad}`);
        if (stored) {
            this.currentSessionId = sessionToLoad;
            this.messages = JSON.parse(stored);
            return this.messages;
        }
        return [];
    }
    clearStorage() {
        if (this.currentSessionId) {
            localStorage.removeItem(`chat_session_${this.currentSessionId}`);
        }
    }
    getAllSessions() {
        const sessions = [];
        for (let i = 0; i < localStorage.length; i += 1) {
            const key = localStorage.key(i);
            if (key.startsWith('chat_session_')) {
                const messages = JSON.parse(localStorage.getItem(key));
                if (messages.length > 0) {
                    sessions.push({
                        id: key.replace('chat_session_', ''),
                        lastMessage: messages[messages.length - 1].text,
                        messageCount: messages.length,
                        lastActivity: messages[messages.length - 1].date,
                    });
                }
            }
        }
        return sessions.sort((a, b) => new Date(b.lastActivity) - new Date(a.lastActivity));
    }
    deleteSession(sessionId) {
        localStorage.removeItem(`chat_session_${sessionId}`);
        if (this.currentSessionId === sessionId) {
            this.currentSessionId = null;
            this.messages = [];
        }
    }
}


