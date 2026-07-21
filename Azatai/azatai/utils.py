from functools import wraps
from flask import session, redirect, url_for, jsonify
from models import User
from database import db_session
from datetime import datetime

def get_user(user_id):
    """Получить пользователя по ID"""
    if not user_id:
        return None
    return db_session().query(User).filter_by(id=user_id).first()

def login_required(f):
    """Декоратор для проверки авторизации"""
    @wraps(f)
    def decorated_function(*args, **kwargs):
        if 'user_id' not in session:
            return redirect(url_for('login'))
        return f(*args, **kwargs)
    return decorated_function

def admin_required(f):
    """Декоратор для проверки прав администратора"""
    @wraps(f)
    def decorated_function(*args, **kwargs):
        if 'user_id' not in session:
            return redirect(url_for('login'))
        user = get_user(session['user_id'])
        if not user or not user.is_admin:
            return jsonify({'error': 'Access denied'}), 403
        return f(*args, **kwargs)
    return decorated_function

def get_user_status(user_id):
    """Получить статус пользователя (онлайн/офлайн)"""
    user = get_user(user_id)
    if not user or not user.last_active:
        return {'online': False, 'last_seen': None}
    
    time_diff = datetime.now() - user.last_active
    if time_diff.total_seconds() < 60:
        return {'online': True, 'last_seen': None}
    else:
        return {'online': False, 'last_seen': user.last_active.strftime('%H:%M')}

def format_last_seen(last_seen):
    """Форматирование времени последнего визита"""
    if not last_seen:
        return "давно"
    
    now = datetime.now()
    diff = now - last_seen
    
    if diff.days > 0:
        return f"{diff.days} дн. назад"
    elif diff.seconds // 3600 > 0:
        return f"{diff.seconds // 3600} ч. назад"
    elif diff.seconds // 60 > 0:
        return f"{diff.seconds // 60} мин. назад"
    else:
        return "только что"