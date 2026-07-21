// Настройки пользователя - Azatai

document.addEventListener('DOMContentLoaded', function() {
    // Валидация телефона
    const phoneInput = document.getElementById('phone');
    if (phoneInput) {
        phoneInput.addEventListener('input', function() {
            // Форматирование телефона
            let value = this.value.replace(/\D/g, '');
            if (value.length > 0) {
                if (value.length <= 1) {
                    this.value = '+' + value;
                } else if (value.length <= 4) {
                    this.value = '+' + value.slice(0, 1) + ' (' + value.slice(1);
                } else if (value.length <= 7) {
                    this.value = '+' + value.slice(0, 1) + ' (' + value.slice(1, 4) + ') ' + value.slice(4);
                } else if (value.length <= 9) {
                    this.value = '+' + value.slice(0, 1) + ' (' + value.slice(1, 4) + ') ' + value.slice(4, 7) + '-' + value.slice(7);
                } else {
                    this.value = '+' + value.slice(0, 1) + ' (' + value.slice(1, 4) + ') ' + value.slice(4, 7) + '-' + value.slice(7, 9) + '-' + value.slice(9, 11);
                }
            }
        });
    }
    
    // Переключение 2FA
    const twoFactorCheckbox = document.querySelector('input[name="enable_2fa"]');
    const twoFactorSecret = document.getElementById('two_factor_secret');
    if (twoFactorCheckbox && twoFactorSecret) {
        twoFactorCheckbox.addEventListener('change', function() {
            if (this.checked) {
                twoFactorSecret.disabled = false;
                twoFactorSecret.style.opacity = '1';
                if (!twoFactorSecret.value) {
                    // Генерация секретного слова
                    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
                    let secret = '';
                    for (let i = 0; i < 16; i++) {
                        secret += chars.charAt(Math.floor(Math.random() * chars.length));
                    }
                    twoFactorSecret.value = secret;
                }
            } else {
                twoFactorSecret.disabled = true;
                twoFactorSecret.style.opacity = '0.5';
            }
        });
    }
    
    // Предпросмотр изменений
    const form = document.querySelector('.settings-form');
    if (form) {
        const inputs = form.querySelectorAll('input, select, textarea');
        inputs.forEach(input => {
            input.addEventListener('change', function() {
                const submitBtn = form.querySelector('button[type="submit"]');
                if (submitBtn) {
                    submitBtn.style.background = '#ff6b35';
                    submitBtn.textContent = '💾 Сохранить изменения';
                }
            });
        });
    }
    
    // Анимация при сохранении
    const submitBtn = document.querySelector('.settings-form button[type="submit"]');
    if (submitBtn) {
        submitBtn.addEventListener('click', function(e) {
            this.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Сохранение...';
            this.disabled = true;
            
            setTimeout(() => {
                this.innerHTML = '✅ Сохранено!';
                this.style.background = '#4CAF50';
                
                setTimeout(() => {
                    this.innerHTML = '<i class="fas fa-save"></i> Сохранить изменения';
                    this.style.background = '';
                    this.disabled = false;
                }, 2000);
            }, 1000);
        });
    }
    
    // Управление вкладками настроек (если есть)
    const tabs = document.querySelectorAll('.settings-tab');
    const contents = document.querySelectorAll('.settings-tab-content');
    
    tabs.forEach(tab => {
        tab.addEventListener('click', function() {
            const target = this.dataset.tab;
            
            tabs.forEach(t => t.classList.remove('active'));
            this.classList.add('active');
            
            contents.forEach(c => {
                c.style.display = c.dataset.tab === target ? 'block' : 'none';
            });
        });
    });
    
    // Экспорт настроек
    const exportBtn = document.getElementById('exportSettings');
    if (exportBtn) {
        exportBtn.addEventListener('click', function() {
            const settings = {
                user: {
                    full_name: document.getElementById('full_name')?.value || '',
                    bio: document.getElementById('bio')?.value || '',
                    phone: document.getElementById('phone')?.value || '',
                    birthday: document.getElementById('birthday')?.value || ''
                },
                privacy: {
                    status: document.getElementById('status_privacy')?.value || 'everyone',
                    phone: document.getElementById('phone_privacy')?.value || 'everyone',
                    photo: document.getElementById('photo_privacy')?.value || 'everyone',
                    birthday: document.getElementById('birthday_privacy')?.value || 'everyone'
                },
                settings: {
                    language: document.getElementById('language')?.value || 'ru',
                    notifications: document.querySelector('input[name="notifications_enabled"]')?.checked || true,
                    two_factor: document.querySelector('input[name="enable_2fa"]')?.checked || false
                }
            };
            
            const blob = new Blob([JSON.stringify(settings, null, 2)], {type: 'application/json'});
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = 'azatai_settings_backup.json';
            a.click();
            URL.revokeObjectURL(url);
            
            showNotification('✅ Настройки экспортированы');
        });
    }
    
    // Импорт настроек
    const importBtn = document.getElementById('importSettings');
    if (importBtn) {
        importBtn.addEventListener('click', function() {
            const input = document.createElement('input');
            input.type = 'file';
            input.accept = '.json';
            
            input.onchange = function(e) {
                const file = e.target.files[0];
                if (!file) return;
                
                const reader = new FileReader();
                reader.onload = function(e) {
                    try {
                        const settings = JSON.parse(e.target.result);
                        
                        // Заполнение полей
                        if (settings.user) {
                            document.getElementById('full_name').value = settings.user.full_name || '';
                            document.getElementById('bio').value = settings.user.bio || '';
                            document.getElementById('phone').value = settings.user.phone || '';
                            document.getElementById('birthday').value = settings.user.birthday || '';
                        }
                        
                        if (settings.privacy) {
                            document.getElementById('status_privacy').value = settings.privacy.status || 'everyone';
                            document.getElementById('phone_privacy').value = settings.privacy.phone || 'everyone';
                            document.getElementById('photo_privacy').value = settings.privacy.photo || 'everyone';
                            document.getElementById('birthday_privacy').value = settings.privacy.birthday || 'everyone';
                        }
                        
                        if (settings.settings) {
                            document.getElementById('language').value = settings.settings.language || 'ru';
                            document.querySelector('input[name="notifications_enabled"]').checked = settings.settings.notifications !== false;
                            document.querySelector('input[name="enable_2fa"]').checked = settings.settings.two_factor || false;
                        }
                        
                        showNotification('✅ Настройки импортированы');
                    } catch (err) {
                        showNotification('❌ Ошибка импорта');
                    }
                };
                reader.readAsText(file);
            };
            
            input.click();
        });
    }
});

// Функция для уведомлений (если не определена в main.js)
function showNotification(text) {
    const modal = document.getElementById('notificationModal');
    const textEl = document.getElementById('notificationText');
    if (modal && textEl) {
        textEl.textContent = text;
        modal.style.display = 'flex';
        setTimeout(() => {
            modal.style.display = 'none';
        }, 3000);
    } else {
        // Fallback
        alert(text);
    }
}