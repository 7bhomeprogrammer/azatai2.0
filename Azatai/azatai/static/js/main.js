// Основной JavaScript для Azatai

// Глобальные функции
function showNotification(text, type = 'info') {
    const modal = document.getElementById('notificationModal');
    const textEl = document.getElementById('notificationText');
    
    if (!modal) {
        // Создаем уведомление если модальное окно не найдено
        const notification = document.createElement('div');
        notification.className = 'toast-notification';
        notification.innerHTML = `
            <div class="toast-content">
                <i class="fas fa-${type === 'success' ? 'check-circle' : type === 'error' ? 'exclamation-circle' : 'info-circle'}"></i>
                <span>${text}</span>
            </div>
        `;
        document.body.appendChild(notification);
        
        setTimeout(() => {
            notification.classList.add('toast-show');
        }, 10);
        
        setTimeout(() => {
            notification.classList.remove('toast-show');
            setTimeout(() => notification.remove(), 300);
        }, 3000);
        return;
    }
    
    textEl.textContent = text;
    modal.style.display = 'flex';
    
    if (type === 'success') {
        modal.style.borderLeft = '4px solid #4CAF50';
    } else if (type === 'error') {
        modal.style.borderLeft = '4px solid #f44336';
    } else {
        modal.style.borderLeft = '4px solid #2196F3';
    }
    
    setTimeout(() => {
        modal.style.display = 'none';
    }, 3000);
}

function closeNotification() {
    const modal = document.getElementById('notificationModal');
    if (modal) {
        modal.style.display = 'none';
    }
}

// Глобальный поиск
document.addEventListener('DOMContentLoaded', function() {
    const searchInput = document.getElementById('globalSearch');
    const searchResults = document.getElementById('searchResults');
    
    if (searchInput) {
        let searchTimeout;
        
        searchInput.addEventListener('input', function() {
            clearTimeout(searchTimeout);
            const query = this.value.trim();
            
            if (query.length < 2) {
                searchResults.style.display = 'none';
                return;
            }
            
            searchTimeout = setTimeout(() => {
                fetch(`/api/search?q=${encodeURIComponent(query)}`)
                    .then(res => res.json())
                    .then(users => {
                        if (users.length === 0) {
                            searchResults.innerHTML = '<div class="search-result-item">Ничего не найдено</div>';
                            searchResults.style.display = 'block';
                            return;
                        }
                        
                        searchResults.innerHTML = users.map(user => `
                            <div class="search-result-item" onclick="location.href='/profile/${user.tag}'">
                                <div class="search-result-avatar">
                                    ${user.photo ? `<img src="${user.photo}" alt="${user.username}">` : 
                                    `<span>${user.username[0].toUpperCase()}</span>`}
                                </div>
                                <div>
                                    <strong>${user.full_name || user.username}</strong>
                                    <small>@${user.tag}</small>
                                </div>
                            </div>
                        `).join('');
                        searchResults.style.display = 'block';
                    });
            }, 300);
        });
        
        // Закрытие поиска при клике вне
        document.addEventListener('click', function(e) {
            if (!searchInput.contains(e.target) && !searchResults.contains(e.target)) {
                searchResults.style.display = 'none';
            }
        });
    }
    
    // Переключение темы (если есть)
    const themeToggle = document.getElementById('themeToggle');
    if (themeToggle) {
        themeToggle.addEventListener('click', function() {
            document.body.classList.toggle('dark-theme');
            const isDark = document.body.classList.contains('dark-theme');
            localStorage.setItem('azatai_theme', isDark ? 'dark' : 'light');
        });
        
        // Загрузка сохраненной темы
        const savedTheme = localStorage.getItem('azatai_theme');
        if (savedTheme === 'dark') {
            document.body.classList.add('dark-theme');
        }
    }
});

// WebSocket соединение
let socket = null;

function initSocket() {
    if (!socket) {
        socket = io();
        
        socket.on('connect', function() {
            console.log('🔌 WebSocket connected');
        });
        
        socket.on('disconnect', function() {
            console.log('🔌 WebSocket disconnected');
        });
        
        socket.on('notification', function(data) {
            showNotification(`📩 Новое сообщение: ${data.message}`);
            playNotificationSound();
            
            // Обновляем бейдж
            const badge = document.getElementById('unreadBadge');
            if (badge) {
                const current = parseInt(badge.textContent) || 0;
                badge.textContent = current + 1;
                badge.style.display = 'inline';
            }
        });
    }
    return socket;
}

// ===== ЗВУКИ (используем твой файл) =====
function playSendSound() {
    try {
        const audio = new Audio('/static/sounds/matthewvakaliuk73627-message-send-292621.mp3');
        audio.volume = 0.4;
        audio.play().catch(() => {});
    } catch(e) {}
}

function playNotificationSound() {
    try {
        const audio = new Audio('/static/sounds/matthewvakaliuk73627-message-send-292621.mp3');
        audio.volume = 0.5;
        audio.play().catch(() => {});
    } catch(e) {}
}

// Инициализация WebSocket при загрузке
document.addEventListener('DOMContentLoaded', function() {
    if (document.querySelector('.chat-container')) {
        // В чате инициализация происходит отдельно
    } else {
        initSocket();
    }
});

// Обработка ссылки на чаты
document.addEventListener('DOMContentLoaded', function() {
    const chatsLink = document.getElementById('chatsLink');
    if (chatsLink) {
        chatsLink.addEventListener('click', function(e) {
            e.preventDefault();
            showNotification('🔜 Список чатов будет доступен в следующем обновлении');
        });
    }
    
    const storiesLink = document.getElementById('storiesLink');
    if (storiesLink) {
        storiesLink.addEventListener('click', function(e) {
            e.preventDefault();
            document.querySelector('.stories-section')?.scrollIntoView({ behavior: 'smooth' });
        });
    }
    
    const viewAllChats = document.getElementById('viewAllChats');
    if (viewAllChats) {
        viewAllChats.addEventListener('click', function() {
            showNotification('🔜 Все чаты будут доступны в следующем обновлении');
        });
    }
});

// Функция для escape HTML
function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

// Функция для форматирования даты
function formatDate(date) {
    const d = new Date(date);
    const now = new Date();
    const diff = now - d;
    
    if (diff < 60000) return 'только что';
    if (diff < 3600000) return Math.floor(diff / 60000) + ' мин. назад';
    if (diff < 86400000) return Math.floor(diff / 3600000) + ' ч. назад';
    if (diff < 2592000000) return Math.floor(diff / 86400000) + ' дн. назад';
    return d.toLocaleDateString('ru-RU');
}

// Экспорт
window.showNotification = showNotification;
window.closeNotification = closeNotification;
window.initSocket = initSocket;
window.playSendSound = playSendSound;
window.playNotificationSound = playNotificationSound;
window.escapeHtml = escapeHtml;
window.formatDate = formatDate;