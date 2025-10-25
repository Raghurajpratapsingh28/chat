class TCPChatApp {
    constructor() {
        this.ws = null;
        this.clientId = null;
        this.username = 'Guest';
        this.isConnected = false;
        this.messageCount = 0;
        this.connectedUsers = new Map();
        
        this.initializeElements();
        this.setupEventListeners();
        this.connectToServer();
    }

    initializeElements() {
        // Connection elements
        this.connectionStatus = document.getElementById('connectionStatus');
        this.statusText = document.getElementById('statusText');
        this.currentUser = document.getElementById('currentUser');
        this.connectionInfo = document.getElementById('connectionInfo');
        
        // Chat elements
        this.chatMessages = document.getElementById('chatMessages');
        this.messageInput = document.getElementById('messageInput');
        this.sendButton = document.getElementById('sendButton');
        this.charCount = document.getElementById('charCount');
        
        // User management
        this.usersList = document.getElementById('usersList');
        this.usernameInput = document.getElementById('usernameInput');
        this.changeUsernameBtn = document.getElementById('changeUsernameBtn');
        this.messageCountElement = document.getElementById('messageCount');
        
        // Toast
        this.toast = document.getElementById('toast');
    }

    setupEventListeners() {
        // Message sending
        this.sendButton.addEventListener('click', () => this.sendMessage());
        this.messageInput.addEventListener('keypress', (e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                this.sendMessage();
            }
        });

        // Character count
        this.messageInput.addEventListener('input', () => this.updateCharCount());

        // Username change
        this.changeUsernameBtn.addEventListener('click', () => this.changeUsername());
        this.usernameInput.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') {
                this.changeUsername();
            }
        });

        // Auto-focus message input when connected
        this.messageInput.addEventListener('focus', () => {
            if (!this.isConnected) {
                this.showToast('Please wait for connection...', 'info');
            }
        });
    }

    connectToServer() {
        const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        const wsUrl = `${protocol}//${window.location.host}`;
        
        this.updateConnectionStatus('connecting', 'Connecting...');
        this.connectionInfo.textContent = 'Connecting to server...';

        try {
            this.ws = new WebSocket(wsUrl);

            this.ws.onopen = () => {
                this.isConnected = true;
                this.updateConnectionStatus('connected', 'Connected');
                this.connectionInfo.textContent = 'Connected to server';
                this.sendButton.disabled = false;
                this.messageInput.disabled = false;
                this.showToast('Connected to chat server!', 'success');
                
                // Start ping interval
                this.startPingInterval();
            };

            this.ws.onmessage = (event) => {
                try {
                    const data = JSON.parse(event.data);
                    this.handleMessage(data);
                } catch (error) {
                    console.error('Error parsing message:', error);
                }
            };

            this.ws.onclose = () => {
                this.isConnected = false;
                this.updateConnectionStatus('disconnected', 'Disconnected');
                this.connectionInfo.textContent = 'Connection lost - attempting to reconnect...';
                this.sendButton.disabled = true;
                this.messageInput.disabled = true;
                this.showToast('Connection lost. Attempting to reconnect...', 'error');
                
                // Attempt to reconnect after 3 seconds
                setTimeout(() => {
                    if (!this.isConnected) {
                        this.connectToServer();
                    }
                }, 3000);
            };

            this.ws.onerror = (error) => {
                console.error('WebSocket error:', error);
                this.showToast('Connection error occurred', 'error');
            };

        } catch (error) {
            console.error('Failed to connect:', error);
            this.showToast('Failed to connect to server', 'error');
        }
    }

    handleMessage(data) {
        switch (data.type) {
            case 'welcome':
                this.handleWelcome(data);
                break;
            case 'chat_message':
                this.handleChatMessage(data);
                break;
            case 'user_joined':
                this.handleUserJoined(data);
                break;
            case 'user_left':
                this.handleUserLeft(data);
                break;
            case 'username_changed':
                this.handleUsernameChanged(data);
                break;
            case 'pong':
                // Handle ping response
                break;
        }
    }

    handleWelcome(data) {
        this.clientId = data.clientId;
        this.username = `User_${this.clientId.toString().slice(-4)}`;
        this.currentUser.textContent = this.username;
        this.usernameInput.value = this.username;

        // Load message history
        if (data.messageHistory && data.messageHistory.length > 0) {
            this.clearWelcomeMessage();
            data.messageHistory.forEach(message => {
                this.addMessageToChat(message);
            });
        }

        // Update connected users
        if (data.connectedUsers) {
            data.connectedUsers.forEach(user => {
                this.connectedUsers.set(user.id, user);
            });
            this.updateUsersList();
        }

        this.messageCount = data.messageHistory ? data.messageHistory.length : 0;
        this.updateMessageCount();
    }

    handleChatMessage(data) {
        this.addMessageToChat(data);
        this.messageCount++;
        this.updateMessageCount();
    }

    handleUserJoined(data) {
        this.addSystemMessage(`${data.username} joined the chat`, 'user-joined');
        
        // Add to users list if not already there
        if (!this.connectedUsers.has(data.ip)) {
            this.connectedUsers.set(data.ip, {
                username: data.username,
                ip: data.ip,
                joinedAt: new Date(data.timestamp)
            });
            this.updateUsersList();
        }
    }

    handleUserLeft(data) {
        this.addSystemMessage(`${data.username} left the chat`, 'user-left');
        
        // Remove from users list
        this.connectedUsers.delete(data.ip);
        this.updateUsersList();
    }

    handleUsernameChanged(data) {
        this.addSystemMessage(`${data.oldUsername} changed their name to ${data.newUsername}`, 'username-changed');
        
        // Update users list
        this.connectedUsers.forEach((user, ip) => {
            if (user.username === data.oldUsername) {
                user.username = data.newUsername;
            }
        });
        this.updateUsersList();
    }

    sendMessage() {
        if (!this.isConnected || !this.ws) {
            this.showToast('Not connected to server', 'error');
            return;
        }

        const message = this.messageInput.value.trim();
        if (!message) return;

        const messageData = {
            type: 'chat_message',
            message: message
        };

        this.ws.send(JSON.stringify(messageData));
        this.messageInput.value = '';
        this.updateCharCount();
    }

    changeUsername() {
        const newUsername = this.usernameInput.value.trim();
        if (!newUsername || newUsername === this.username) return;

        if (!this.isConnected || !this.ws) {
            this.showToast('Not connected to server', 'error');
            return;
        }

        const messageData = {
            type: 'username_change',
            username: newUsername
        };

        this.ws.send(JSON.stringify(messageData));
        this.username = newUsername;
        this.currentUser.textContent = newUsername;
        this.showToast(`Username changed to ${newUsername}`, 'success');
    }

    addMessageToChat(message) {
        this.clearWelcomeMessage();
        
        const messageElement = document.createElement('div');
        messageElement.className = 'message';
        
        const time = new Date(message.timestamp).toLocaleTimeString();
        const avatar = message.username.charAt(0).toUpperCase();
        
        messageElement.innerHTML = `
            <div class="message-header">
                <div class="message-avatar">${avatar}</div>
                <div class="message-meta">
                    <span class="message-username">${message.username}</span>
                    <span class="message-time">${time}</span>
                    <span class="message-ip">${message.ip}</span>
                </div>
            </div>
            <div class="message-content">${this.escapeHtml(message.message)}</div>
        `;
        
        this.chatMessages.appendChild(messageElement);
        this.scrollToBottom();
    }

    addSystemMessage(text, type = '') {
        this.clearWelcomeMessage();
        
        const systemElement = document.createElement('div');
        systemElement.className = `system-message ${type}`;
        systemElement.textContent = text;
        
        this.chatMessages.appendChild(systemElement);
        this.scrollToBottom();
    }

    clearWelcomeMessage() {
        const welcomeMessage = this.chatMessages.querySelector('.welcome-message');
        if (welcomeMessage) {
            welcomeMessage.remove();
        }
    }

    updateUsersList() {
        this.usersList.innerHTML = '';
        
        this.connectedUsers.forEach((user, ip) => {
            const userElement = document.createElement('div');
            userElement.className = 'user-item';
            
            const avatar = user.username.charAt(0).toUpperCase();
            const joinedTime = user.joinedAt ? user.joinedAt.toLocaleTimeString() : 'Unknown';
            
            userElement.innerHTML = `
                <div class="user-avatar">${avatar}</div>
                <div class="user-info-details">
                    <div class="user-name">${user.username}</div>
                    <div class="user-ip">${ip} • ${joinedTime}</div>
                </div>
            `;
            
            this.usersList.appendChild(userElement);
        });
    }

    updateConnectionStatus(status, text) {
        this.connectionStatus.className = `status-indicator ${status}`;
        this.statusText.textContent = text;
    }

    updateCharCount() {
        const count = this.messageInput.value.length;
        this.charCount.textContent = `${count}/500`;
        
        if (count > 450) {
            this.charCount.style.color = '#ef4444';
        } else if (count > 400) {
            this.charCount.style.color = '#f59e0b';
        } else {
            this.charCount.style.color = '#64748b';
        }
    }

    updateMessageCount() {
        this.messageCountElement.textContent = this.messageCount;
    }

    scrollToBottom() {
        this.chatMessages.scrollTop = this.chatMessages.scrollHeight;
    }

    showToast(message, type = 'info') {
        const toastContent = this.toast.querySelector('.toast-content');
        const toastIcon = toastContent.querySelector('.toast-icon');
        const toastMessage = toastContent.querySelector('.toast-message');
        
        // Set icon based on type
        switch (type) {
            case 'success':
                toastIcon.className = 'toast-icon fas fa-check-circle';
                break;
            case 'error':
                toastIcon.className = 'toast-icon fas fa-exclamation-circle';
                break;
            case 'info':
            default:
                toastIcon.className = 'toast-icon fas fa-info-circle';
                break;
        }
        
        toastMessage.textContent = message;
        this.toast.className = `toast ${type} show`;
        
        // Auto-hide after 3 seconds
        setTimeout(() => {
            this.toast.classList.remove('show');
        }, 3000);
    }

    startPingInterval() {
        setInterval(() => {
            if (this.isConnected && this.ws) {
                this.ws.send(JSON.stringify({ type: 'ping' }));
            }
        }, 30000); // Ping every 30 seconds
    }

    escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }
}

// Initialize the app when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
    new TCPChatApp();
});

// Handle page visibility changes to maintain connection
document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
        console.log('Page hidden - connection maintained');
    } else {
        console.log('Page visible - checking connection');
    }
});

// Handle beforeunload to notify server
window.addEventListener('beforeunload', () => {
    if (window.tcpChatApp && window.tcpChatApp.ws) {
        window.tcpChatApp.ws.close();
    }
});
