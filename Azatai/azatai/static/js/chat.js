// Чат - Azatai

class AzataiChat {
    constructor(chatId, userId, otherUserId) {
        this.chatId = chatId;
        this.userId = userId;
        this.otherUserId = otherUserId;
        this.messages = [];
        this.socket = null;
        this.isRecording = false;
        this.mediaRecorder = null;
        this.audioChunks = [];
        this.typingTimeout = null;
        this.isTyping = false;
        
        this.init();
    }
    
    init() {
        this.initSocket();
        this.loadMessages();
        this.initEmojis();
        this.initEvents();
        this.checkStatus();
    }
    
    initSocket() {
        this.socket = io();
        
        this.socket.on('connect', () => {
            console.log('🔌 Connected to chat');
            this.socket.emit('join', { 
                chat_id: this.chatId, 
                user_id: this.userId 
            });
        });
        
        this.socket.on('new_message', (data) => {
            this.messages.push(data);
            this.renderMessages();
            this.scrollToBottom();
            
            if (data.sender_id !== this.userId) {
                this.playNotificationSound();
                this.markRead();
            }
        });
        
        this.socket.on('messages_read', (data) => {
            if (data.chat_id === this.chatId) {
                this.messages.forEach(msg => {
                    if (msg.sender_id !== this.userId) {
                        msg.read = true;
                    }
                });
                this.renderMessages();
            }
        });
        
        this.socket.on('user_online', (data) => {
            if (data.user_id === this.otherUserId) {
                this.updateStatus(true);
            }
        });
        
        this.socket.on('user_offline', (data) => {
            if (data.user_id === this.otherUserId) {
                this.updateStatus(false);
            }
        });
        
        this.socket.on('user_typing', (data) => {
            if (data.user_id === this.otherUserId) {
                this.updateTypingStatus(data.is_typing);
            }
        });
        
        this.socket.on('disconnect', () => {
            console.log('🔌 Disconnected from chat');
        });
    }
    
    loadMessages() {
        fetch(`/api/messages/${this.chatId}`)
            .then(res => res.json())
            .then(data => {
                this.messages = data;
                this.renderMessages();
                this.scrollToBottom();
                this.markRead();
            })
            .catch(() => {
                const container = document.getElementById('messagesContainer');
                if (container) {
                    container.innerHTML = `
                        <div class="empty-state">
                            <i class="fas fa-exclamation-circle" style="color: #f44336;"></i>
                            <p>Ошибка загрузки сообщений</p>
                        </div>
                    `;
                }
            });
    }
    
    renderMessages() {
        const container = document.getElementById('messagesContainer');
        if (!container) return;
        
        container.innerHTML = '';
        
        if (this.messages.length === 0) {
            container.innerHTML = `
                <div class="empty-state">
                    <i class="fas fa-comment" style="font-size: 48px; color: #ddd;"></i>
                    <p>Нет сообщений</p>
                    <small>Начните общение прямо сейчас</small>
                </div>
            `;
            return;
        }
        
        let lastDate = '';
        this.messages.forEach(msg => {
            const msgDate = new Date(msg.created_at).toLocaleDateString('ru-RU', {
                day: 'numeric',
                month: 'long',
                year: 'numeric'
            });
            
            if (msgDate !== lastDate) {
                const dateDiv = document.createElement('div');
                dateDiv.className = 'message-date';
                dateDiv.textContent = msgDate;
                container.appendChild(dateDiv);
                lastDate = msgDate;
            }
            
            const isOwn = msg.sender_id === this.userId;
            const msgEl = document.createElement('div');
            msgEl.className = `message ${isOwn ? 'own' : 'other'} fade-in`;
            msgEl.dataset.messageId = msg.id;
            
            let content = '';
            if (msg.is_voice) {
                content = `
                    <div class="voice-message">
                        <i class="fas fa-play-circle" onclick="this.nextElementSibling.play()"></i>
                        <audio controls>
                            <source src="data:audio/mp3;base64,${msg.voice_data}" type="audio/mp3">
                        </audio>
                    </div>
                `;
            } else {
                const text = this.escapeHtml(msg.text);
                // Поддержка ссылок
                const linkedText = text.replace(
                    /(https?:\/\/[^\s]+)/g, 
                    '<a href="$1" target="_blank" rel="noopener">$1</a>'
                );
                content = `<p>${linkedText}</p>`;
            }
            
            msgEl.innerHTML = `
                <div class="message-content">
                    ${content}
                    <div class="message-info">
                        <span>${msg.created_at}</span>
                        ${isOwn ? (msg.read ? '<i class="fas fa-check-double read-status" style="color: #4CAF50;"></i>' : '<i class="fas fa-check read-status"></i>') : ''}
                    </div>
                </div>
            `;
            
            // Анимация появления
            msgEl.style.animation = 'fadeIn 0.3s ease';
            
            container.appendChild(msgEl);
        });
    }
    
    sendMessage() {
        const input = document.getElementById('messageInput');
        if (!input) return;
        
        const text = input.value.trim();
        if (!text) return;
        
        this.socket.emit('send_message', {
            chat_id: this.chatId,
            sender_id: this.userId,
            text: text
        });
        
        input.value = '';
        this.playSendSound();
        this.scrollToBottom();
        
        // Остановка индикатора набора
        if (this.isTyping) {
            this.socket.emit('typing', {
                chat_id: this.chatId,
                user_id: this.userId,
                is_typing: false
            });
            this.isTyping = false;
        }
    }
    
    markRead() {
        this.socket.emit('mark_read', {
            chat_id: this.chatId,
            user_id: this.userId
        });
    }
    
    updateStatus(online) {
        const statusText = document.getElementById('statusText');
        const statusDot = document.getElementById('statusDot');
        
        if (!statusText || !statusDot) return;
        
        if (online) {
            statusText.textContent = 'онлайн';
            statusDot.style.color = '#4CAF50';
            statusDot.style.animation = 'pulse 2s infinite';
        } else {
            statusText.textContent = 'был(а) недавно';
            statusDot.style.color = '#888';
            statusDot.style.animation = 'none';
        }
    }
    
    updateTypingStatus(isTyping) {
        const statusText = document.getElementById('statusText');
        if (!statusText) return;
        
        if (isTyping) {
            statusText.textContent = 'печатает...';
            statusText.style.color = '#4CAF50';
            statusText.style.fontStyle = 'italic';
        } else {
            statusText.style.color = '';
            statusText.style.fontStyle = '';
            this.updateStatus(false);
        }
    }
    
    initEmojis() {
        const picker = document.getElementById('emojiPicker');
        if (!picker) return;
        
        const emojis = ['😊', '😂', '❤️', '😍', '🔥', '👍', '👎', '💪', '🎉', '🌟', 
                       '💀', '🤣', '🙏', '💔', '😅', '🤔', '😭', '🥺', '😘', '😏',
                       '🤗', '😎', '🥳', '💯', '✨', '💫', '🌈', '⭐', '🎯', '🏆',
                       '🎵', '🎶', '💖', '💗', '💝', '🎁', '🎀', '🎈', '🎊', '🎪'];
        
        emojis.forEach(emoji => {
            const btn = document.createElement('button');
            btn.textContent = emoji;
            btn.className = 'emoji-btn-item';
            btn.addEventListener('click', () => {
                const input = document.getElementById('messageInput');
                if (input) {
                    input.value += emoji;
                    input.focus();
                    document.getElementById('emojiPicker').style.display = 'none';
                }
            });
            picker.appendChild(btn);
        });
    }
    
    initEvents() {
        const input = document.getElementById('messageInput');
        if (!input) return;
        
        // Отправка по Enter
        input.addEventListener('keypress', (e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                this.sendMessage();
            }
        });
        
        // Индикатор набора
        input.addEventListener('input', () => {
            if (input.value.trim()) {
                if (!this.isTyping) {
                    this.isTyping = true;
                    this.socket.emit('typing', {
                        chat_id: this.chatId,
                        user_id: this.userId,
                        is_typing: true
                    });
                }
                
                clearTimeout(this.typingTimeout);
                this.typingTimeout = setTimeout(() => {
                    if (this.isTyping) {
                        this.isTyping = false;
                        this.socket.emit('typing', {
                            chat_id: this.chatId,
                            user_id: this.userId,
                            is_typing: false
                        });
                    }
                }, 1000);
            } else {
                if (this.isTyping) {
                    this.isTyping = false;
                    this.socket.emit('typing', {
                        chat_id: this.chatId,
                        user_id: this.userId,
                        is_typing: false
                    });
                }
            }
        });
        
        // Закрыть эмодзи при клике вне
        document.addEventListener('click', (e) => {
            const picker = document.getElementById('emojiPicker');
            const emojiBtn = document.querySelector('.emoji-btn');
            if (picker && picker.style.display !== 'none' && 
                !picker.contains(e.target) && 
                !emojiBtn?.contains(e.target)) {
                picker.style.display = 'none';
            }
        });
        
        // Кнопка эмодзи
        const emojiBtn = document.querySelector('.emoji-btn');
        if (emojiBtn) {
            emojiBtn.addEventListener('click', () => {
                const picker = document.getElementById('emojiPicker');
                if (picker) {
                    picker.style.display = picker.style.display === 'none' ? 'flex' : 'none';
                }
            });
        }
        
        // Кнопка отправки
        const sendBtn = document.querySelector('.send-btn');
        if (sendBtn) {
            sendBtn.addEventListener('click', () => this.sendMessage());
        }
    }
    
    checkStatus() {
        fetch(`/api/user_status/${this.otherUserId}`)
            .then(res => res.json())
            .then(data => {
                this.updateStatus(data.online);
            });
    }
    
    scrollToBottom() {
        const container = document.getElementById('messagesContainer');
        if (container) {
            setTimeout(() => {
                container.scrollTop = container.scrollHeight;
            }, 100);
        }
    }
    
    // Голосовые сообщения
    toggleRecording() {
        if (!this.isRecording) {
            this.startRecording();
        } else {
            this.stopRecording();
        }
    }
    
    startRecording() {
        navigator.mediaDevices.getUserMedia({ audio: true })
            .then(stream => {
                this.mediaRecorder = new MediaRecorder(stream);
                this.audioChunks = [];
                
                this.mediaRecorder.ondataavailable = (event) => {
                    this.audioChunks.push(event.data);
                };
                
                this.mediaRecorder.onstop = () => {
                    const audioBlob = new Blob(this.audioChunks, { type: 'audio/mp3' });
                    const reader = new FileReader();
                    reader.readAsDataURL(audioBlob);
                    reader.onloadend = () => {
                        const base64data = reader.result.split(',')[1];
                        this.socket.emit('send_message', {
                            chat_id: this.chatId,
                            sender_id: this.userId,
                            text: '🎤 Голосовое сообщение',
                            is_voice: true,
                            voice_data: base64data
                        });
                    };
                };
                
                this.mediaRecorder.start();
                this.isRecording = true;
                const btn = document.getElementById('voiceBtn');
                if (btn) {
                    btn.innerHTML = '<i class="fas fa-stop" style="color: #f44336;"></i>';
                    btn.style.background = '#ffebee';
                    btn.style.animation = 'pulse 0.5s infinite';
                }
                showNotification('🎙️ Запись началась...');
            })
            .catch(() => {
                showNotification('❌ Ошибка доступа к микрофону');
            });
    }
    
    stopRecording() {
        if (this.mediaRecorder && this.isRecording) {
            this.mediaRecorder.stop();
            this.isRecording = false;
            const btn = document.getElementById('voiceBtn');
            if (btn) {
                btn.innerHTML = '<i class="fas fa-microphone"></i>';
                btn.style.background = 'transparent';
                btn.style.animation = 'none';
            }
        }
    }
    
    // ===== ЗВУКИ (используем твой файл) =====
    playSendSound() {
        try {
            const audio = new Audio('/static/sounds/matthewvakaliuk73627-message-send-292621.mp3');
            audio.volume = 0.4;
            audio.play().catch(() => {});
        } catch(e) {}
    }
    
    playNotificationSound() {
        try {
            // Если хочешь отдельный звук для уведомлений – замени путь
            // Пока используем тот же файл
            const audio = new Audio('/static/sounds/matthewvakaliuk73627-message-send-292621.mp3');
            audio.volume = 0.5;
            audio.play().catch(() => {});
        } catch(e) {}
    }
    
    // Вспомогательные функции
    escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }
}

// Инициализация чата
document.addEventListener('DOMContentLoaded', function() {
    const chatContainer = document.querySelector('.chat-container');
    if (!chatContainer) return;
    
    // Получаем данные из атрибутов или скрытых полей
    const chatId = parseInt(document.querySelector('[data-chat-id]')?.dataset.chatId || 0);
    const userId = parseInt(document.querySelector('[data-user-id]')?.dataset.userId || 0);
    const otherUserId = parseInt(document.querySelector('[data-other-user-id]')?.dataset.otherUserId || 0);
    
    if (chatId && userId) {
        window.chat = new AzataiChat(chatId, userId, otherUserId);
    }
});

// Глобальные функции для HTML
function toggleEmoji() {
    const picker = document.getElementById('emojiPicker');
    if (picker) {
        picker.style.display = picker.style.display === 'none' ? 'flex' : 'none';
    }
}

function toggleRecording() {
    if (window.chat) {
        window.chat.toggleRecording();
    }
}

function sendMessage() {
    if (window.chat) {
        window.chat.sendMessage();
    }
}

function handleEnter(event) {
    if (event.key === 'Enter' && !event.shiftKey) {
        event.preventDefault();
        sendMessage();
    }
}

function showChatMenu() {
    // Меню чата
    const actions = [
        { text: '📸 Открыть профиль', action: () => {
            const profileLink = document.querySelector('.chat-user-info');
            if (profileLink) profileLink.click();
        }},
        { text: '🔇 Заблокировать', action: () => {
            if (confirm('Заблокировать пользователя?')) {
                const userId = document.querySelector('[data-other-user-id]')?.dataset.otherUserId;
                if (userId) {
                    fetch(`/toggle_block/${userId}`, {
                        method: 'POST',
                        headers: {'Content-Type': 'application/json'}
                    })
                    .then(res => res.json())
                    .then(data => {
                        showNotification(data.blocked ? '🔒 Пользователь заблокирован' : '🔓 Пользователь разблокирован');
                    });
                }
            }
        }},
        { text: '🗑️ Очистить историю', action: () => {
            if (confirm('Очистить историю сообщений?')) {
                showNotification('✅ История очищена');
            }
        }},
        { text: '🚩 Пожаловаться', action: () => {
            const reason = prompt('Причина жалобы:');
            if (reason && reason.trim()) {
                const userId = document.querySelector('[data-other-user-id]')?.dataset.otherUserId;
                if (userId) {
                    fetch('/report', {
                        method: 'POST',
                        headers: {'Content-Type': 'application/json'},
                        body: JSON.stringify({
                            reported_user_id: parseInt(userId),
                            reason: reason.trim()
                        })
                    })
                    .then(() => showNotification('✅ Жалоба отправлена'));
                }
            }
        }}
    ];
    
    // Создание меню
    const menu = document.createElement('div');
    menu.className = 'chat-context-menu';
    menu.style.cssText = `
        position: fixed;
        top: 50%;
        left: 50%;
        transform: translate(-50%, -50%);
        background: white;
        border-radius: 16px;
        padding: 20px;
        box-shadow: 0 20px 60px rgba(0,0,0,0.3);
        z-index: 9999;
        min-width: 280px;
        max-width: 90vw;
    `;
    
    actions.forEach(item => {
        const btn = document.createElement('button');
        btn.textContent = item.text;
        btn.style.cssText = `
            display: block;
            width: 100%;
            padding: 12px 16px;
            border: none;
            background: transparent;
            text-align: left;
            font-size: 15px;
            cursor: pointer;
            border-radius: 8px;
            transition: background 0.2s;
        `;
        btn.onmouseover = () => btn.style.background = '#f5f5f5';
        btn.onmouseout = () => btn.style.background = 'transparent';
        btn.onclick = () => {
            menu.remove();
            item.action();
        };
        menu.appendChild(btn);
    });
    
    const closeBtn = document.createElement('button');
    closeBtn.textContent = '✕ Закрыть';
    closeBtn.style.cssText = `
        display: block;
        width: 100%;
        padding: 12px 16px;
        border: none;
        background: #f5f5f5;
        text-align: center;
        font-size: 15px;
        cursor: pointer;
        border-radius: 8px;
        margin-top: 8px;
    `;
    closeBtn.onclick = () => menu.remove();
    menu.appendChild(closeBtn);
    
    document.body.appendChild(menu);
}