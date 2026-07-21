from flask import Flask, render_template, request, redirect, url_for, session, jsonify
from flask_socketio import SocketIO, emit, join_room, leave_room
from datetime import datetime, timedelta
from models import User, Message, Chat, Channel, Group, Contact, Report, Story, UserSettings
from database import db_session, init_db
from utils import login_required, admin_required, get_user, get_user_status
import bcrypt
import secrets
import json
import os

app = Flask(__name__)
app.config['SECRET_KEY'] = 'azatai_secret_key_2026_super_secure'
app.config['PERMANENT_SESSION_LIFETIME'] = timedelta(days=30)

socketio = SocketIO(app, cors_allowed_origins="*", async_mode='eventlet')

init_db()

with app.app_context():
    session_db = db_session()
    admin = session_db.query(User).filter_by(username='admin').first()
    if not admin:
        hashed = bcrypt.hashpw('admin123'.encode('utf-8'), bcrypt.gensalt())
        admin = User(
            username='admin',
            password=hashed,
            full_name='Администратор',
            tag='admin',
            is_admin=True,
            created_at=datetime.now()
        )
        session_db.add(admin)
        session_db.commit()
        print("✅ Администратор создан: admin / admin123")

# ============ ИНТРО И ГЛАВНАЯ ============
@app.route('/')
def index():
    if 'user_id' in session:
        user = get_user(session['user_id'])
        if user:
            return render_template('index.html', user=user)
    # Если не авторизован – показываем интро
    return render_template('intro.html')

@app.route('/register', methods=['GET', 'POST'])
def register():
    if request.method == 'POST':
        username = request.form.get('username')
        password = request.form.get('password')
        full_name = request.form.get('full_name')
        if not username or not password:
            return render_template('register.html', error='Заполните все поля')
        session_db = db_session()
        existing_user = session_db.query(User).filter_by(username=username).first()
        if existing_user:
            return render_template('register.html', error='Пользователь уже существует')
        hashed = bcrypt.hashpw(password.encode('utf-8'), bcrypt.gensalt())
        new_user = User(
            username=username,
            password=hashed,
            full_name=full_name or username,
            tag=username.lower().replace(' ', '_'),
            created_at=datetime.now()
        )
        session_db.add(new_user)
        session_db.commit()
        settings = UserSettings(user_id=new_user.id)
        session_db.add(settings)
        session_db.commit()
        return redirect(url_for('login'))
    return render_template('register.html')

@app.route('/login', methods=['GET', 'POST'])
def login():
    if request.method == 'POST':
        username = request.form.get('username')
        password = request.form.get('password')
        session_db = db_session()
        user = session_db.query(User).filter_by(username=username).first()
        if user and bcrypt.checkpw(password.encode('utf-8'), user.password):
            session.permanent = True
            session['user_id'] = user.id
            return redirect(url_for('index'))
        return render_template('login.html', error='Неверный логин или пароль')
    return render_template('login.html')

@app.route('/logout')
def logout():
    session.pop('user_id', None)
    return redirect(url_for('index'))

# ============ ПРОФИЛЬ ============
@app.route('/profile/<tag>')
@login_required
def profile(tag):
    user = get_user(session['user_id'])
    session_db = db_session()
    profile_user = session_db.query(User).filter_by(tag=tag).first()
    if not profile_user:
        return "Пользователь не найден", 404
    settings = session_db.query(UserSettings).filter_by(user_id=profile_user.id).first()
    can_see_info = True
    if profile_user.id != user.id:
        contact = session_db.query(Contact).filter_by(
            user_id=user.id, contact_id=profile_user.id, blocked=False
        ).first()
        if settings:
            if settings.status_privacy == 'contacts' and not contact:
                can_see_info = False
            elif settings.status_privacy == 'nobody':
                can_see_info = False
    status_info = get_user_status(profile_user.id) if can_see_info else {'online': False, 'last_seen': None}
    is_contact = session_db.query(Contact).filter_by(
        user_id=user.id, contact_id=profile_user.id, blocked=False
    ).first() is not None
    is_blocked = session_db.query(Contact).filter_by(
        user_id=user.id, contact_id=profile_user.id, blocked=True
    ).first() is not None
    return render_template('profile.html',
                           user=user,
                           profile_user=profile_user,
                           is_online=status_info['online'],
                           last_seen=status_info['last_seen'],
                           can_see_info=can_see_info,
                           is_contact=is_contact,
                           is_blocked=is_blocked,
                           settings=settings)

@app.route('/settings', methods=['GET', 'POST'])
@login_required
def settings():
    user = get_user(session['user_id'])
    session_db = db_session()
    settings = session_db.query(UserSettings).filter_by(user_id=user.id).first()
    if not settings:
        settings = UserSettings(user_id=user.id)
        session_db.add(settings)
        session_db.commit()
    if request.method == 'POST':
        user.full_name = request.form.get('full_name', user.full_name)
        user.bio = request.form.get('bio', user.bio)
        user.phone = request.form.get('phone', user.phone)
        user.birthday = request.form.get('birthday', user.birthday)
        settings.status_privacy = request.form.get('status_privacy', 'everyone')
        settings.phone_privacy = request.form.get('phone_privacy', 'everyone')
        settings.photo_privacy = request.form.get('photo_privacy', 'everyone')
        settings.birthday_privacy = request.form.get('birthday_privacy', 'everyone')
        settings.language = request.form.get('language', 'ru')
        settings.notifications_enabled = request.form.get('notifications_enabled') == 'on'
        if request.form.get('enable_2fa'):
            settings.two_factor_enabled = True
            settings.two_factor_secret = request.form.get('two_factor_secret', secrets.token_hex(16))
        else:
            settings.two_factor_enabled = False
        session_db.commit()
        return redirect(url_for('settings'))
    return render_template('settings.html', user=user, settings=settings)

@app.route('/chat/<int:chat_id>')
@login_required
def chat(chat_id):
    user = get_user(session['user_id'])
    session_db = db_session()
    chat = session_db.query(Chat).get(chat_id)
    if not chat:
        return "Чат не найден", 404
    if user.id not in [chat.user1_id, chat.user2_id]:
        return "Доступ запрещен", 403
    other_user_id = chat.user2_id if chat.user1_id == user.id else chat.user1_id
    other_user = session_db.query(User).get(other_user_id)
    return render_template('chat.html', user=user, chat=chat, other_user=other_user)

@app.route('/start_chat/<int:user_id>')
@login_required
def start_chat(user_id):
    user = get_user(session['user_id'])
    session_db = db_session()
    other_user = session_db.query(User).get(user_id)
    if not other_user:
        return "Пользователь не найден", 404
    blocked = session_db.query(Contact).filter_by(
        user_id=user.id, contact_id=user_id, blocked=True
    ).first()
    if blocked:
        return "Пользователь в черном списке", 403
    chat = session_db.query(Chat).filter(
        ((Chat.user1_id == user.id) & (Chat.user2_id == user_id)) |
        ((Chat.user1_id == user_id) & (Chat.user2_id == user.id))
    ).first()
    if not chat:
        chat = Chat(user1_id=user.id, user2_id=user_id)
        session_db.add(chat)
        session_db.commit()
    return redirect(url_for('chat', chat_id=chat.id))

# ============ API ============
@app.route('/api/messages/<int:chat_id>')
@login_required
def get_messages(chat_id):
    session_db = db_session()
    messages = session_db.query(Message).filter_by(chat_id=chat_id).order_by(Message.created_at).all()
    return jsonify([{
        'id': m.id,
        'sender_id': m.sender_id,
        'text': m.text,
        'created_at': m.created_at.strftime('%H:%M'),
        'is_voice': m.is_voice,
        'voice_data': m.voice_data,
        'read': m.read,
        'read_at': m.read_at.strftime('%H:%M') if m.read_at else None
    } for m in messages])

@app.route('/api/user_status/<int:user_id>')
@login_required
def api_user_status(user_id):
    return jsonify(get_user_status(user_id))

@app.route('/api/search')
@login_required
def search_users():
    query = request.args.get('q', '')
    if len(query) < 2:
        return jsonify([])
    session_db = db_session()
    users = session_db.query(User).filter(
        (User.username.contains(query)) |
        (User.full_name.contains(query)) |
        (User.tag.contains(query))
    ).limit(20).all()
    return jsonify([{
        'id': u.id,
        'username': u.username,
        'full_name': u.full_name,
        'tag': u.tag,
        'photo': u.photo
    } for u in users])

# ============ КОНТАКТЫ ============
@app.route('/add_contact/<int:user_id>', methods=['POST'])
@login_required
def add_contact(user_id):
    user = get_user(session['user_id'])
    if user.id == user_id:
        return jsonify({'error': 'Нельзя добавить себя'}), 400
    session_db = db_session()
    existing = session_db.query(Contact).filter_by(user_id=user.id, contact_id=user_id).first()
    if existing:
        if existing.blocked:
            existing.blocked = False
            session_db.commit()
            return jsonify({'success': True, 'message': 'Пользователь добавлен в контакты'})
        return jsonify({'error': 'Уже в контактах'}), 400
    contact = Contact(user_id=user.id, contact_id=user_id)
    session_db.add(contact)
    session_db.commit()
    return jsonify({'success': True})

@app.route('/remove_contact/<int:user_id>', methods=['POST'])
@login_required
def remove_contact(user_id):
    user = get_user(session['user_id'])
    session_db = db_session()
    contact = session_db.query(Contact).filter_by(user_id=user.id, contact_id=user_id).first()
    if contact:
        session_db.delete(contact)
        session_db.commit()
        return jsonify({'success': True})
    return jsonify({'error': 'Не в контактах'}), 400

@app.route('/toggle_block/<int:user_id>', methods=['POST'])
@login_required
def toggle_block(user_id):
    user = get_user(session['user_id'])
    if user.id == user_id:
        return jsonify({'error': 'Нельзя заблокировать себя'}), 400
    session_db = db_session()
    contact = session_db.query(Contact).filter_by(user_id=user.id, contact_id=user_id).first()
    if contact:
        contact.blocked = not contact.blocked
        session_db.commit()
        return jsonify({'blocked': contact.blocked})
    else:
        new_contact = Contact(user_id=user.id, contact_id=user_id, blocked=True)
        session_db.add(new_contact)
        session_db.commit()
        return jsonify({'blocked': True})

# ============ КАНАЛЫ И ГРУППЫ ============
@app.route('/create_channel', methods=['GET', 'POST'])
@login_required
def create_channel():
    user = get_user(session['user_id'])
    session_db = db_session()
    if session_db.query(Channel).filter_by(owner_id=user.id).count() >= 5:
        return render_template('create_channel.html', user=user, error='Максимум 5 каналов')
    if request.method == 'POST':
        name = request.form.get('name')
        description = request.form.get('description')
        is_private = request.form.get('is_private') == 'on'
        channel = Channel(
            name=name,
            description=description,
            owner_id=user.id,
            is_private=is_private,
            link=f"channel_{secrets.token_hex(6)}"
        )
        session_db.add(channel)
        session_db.commit()
        return redirect(url_for('index'))
    return render_template('create_channel.html', user=user)

@app.route('/create_group', methods=['GET', 'POST'])
@login_required
def create_group():
    user = get_user(session['user_id'])
    session_db = db_session()
    if session_db.query(Group).filter_by(owner_id=user.id).count() >= 5:
        return render_template('create_group.html', user=user, error='Максимум 5 групп')
    if request.method == 'POST':
        name = request.form.get('name')
        description = request.form.get('description')
        is_private = request.form.get('is_private') == 'on'
        group = Group(
            name=name,
            description=description,
            owner_id=user.id,
            is_private=is_private,
            link=f"group_{secrets.token_hex(6)}"
        )
        session_db.add(group)
        session_db.commit()
        return redirect(url_for('index'))
    return render_template('create_group.html', user=user)

# ============ ИСТОРИИ ============
@app.route('/create_story', methods=['POST'])
@login_required
def create_story():
    user = get_user(session['user_id'])
    data = request.json
    session_db = db_session()
    story = Story(
        user_id=user.id,
        content=data.get('content', ''),
        type=data.get('type', 'text'),
        visibility=data.get('visibility', 'contacts'),
        expires_at=datetime.now() + timedelta(hours=24)
    )
    session_db.add(story)
    session_db.commit()
    return jsonify({'success': True})

@app.route('/api/stories')
@login_required
def get_stories():
    user = get_user(session['user_id'])
    session_db = db_session()
    contacts = session_db.query(Contact).filter_by(user_id=user.id, blocked=False).all()
    contact_ids = [c.contact_id for c in contacts]
    contact_ids.append(user.id)
    stories = session_db.query(Story).filter(
        Story.user_id.in_(contact_ids),
        Story.expires_at > datetime.now()
    ).order_by(Story.created_at.desc()).limit(50).all()
    result = []
    for s in stories:
        user_obj = session_db.query(User).get(s.user_id)
        result.append({
            'user_id': s.user_id,
            'username': user_obj.username if user_obj else 'Unknown',
            'full_name': user_obj.full_name if user_obj else 'Unknown',
            'content': s.content,
            'type': s.type,
            'created_at': s.created_at.strftime('%H:%M'),
            'expires_at': s.expires_at.strftime('%H:%M')
        })
    return jsonify(result)

# ============ ЖАЛОБЫ ============
@app.route('/report', methods=['POST'])
@login_required
def report():
    user = get_user(session['user_id'])
    data = request.json
    session_db = db_session()
    report = Report(
        user_id=user.id,
        reported_user_id=data.get('reported_user_id'),
        reason=data.get('reason', ''),
        status='pending'
    )
    session_db.add(report)
    session_db.commit()
    return jsonify({'success': True})

# ============ АДМИН ============
@app.route('/admin')
@login_required
@admin_required
def admin_panel():
    user = get_user(session['user_id'])
    session_db = db_session()
    reports = session_db.query(Report).order_by(Report.created_at.desc()).all()
    users = session_db.query(User).all()
    return render_template('admin.html', user=user, reports=reports, users=users)

@app.route('/admin/set_status/<int:user_id>', methods=['POST'])
@login_required
@admin_required
def set_user_status(user_id):
    data = request.json
    status_type = data.get('status')
    session_db = db_session()
    user = session_db.query(User).get(user_id)
    if user:
        if status_type == 'vip':
            user.is_vip = True
            user.is_wife = False
        elif status_type == 'wife':
            user.is_wife = True
            user.is_vip = False
        else:
            user.is_vip = False
            user.is_wife = False
        session_db.commit()
        return jsonify({'success': True})
    return jsonify({'error': 'User not found'}), 404

@app.route('/admin/resolve_report/<int:report_id>', methods=['POST'])
@login_required
@admin_required
def resolve_report(report_id):
    session_db = db_session()
    report = session_db.query(Report).get(report_id)
    if report:
        report.status = 'resolved'
        session_db.commit()
        return jsonify({'success': True})
    return jsonify({'error': 'Report not found'}), 404

# ============ WEBSOCKET ============
@socketio.on('connect')
def handle_connect():
    if 'user_id' in session:
        user = get_user(session['user_id'])
        if user:
            user.last_active = datetime.now()
            db_session().commit()
            join_room(f'user_{user.id}')
            emit('user_online', {'user_id': user.id}, broadcast=True)

@socketio.on('disconnect')
def handle_disconnect():
    if 'user_id' in session:
        user = get_user(session['user_id'])
        if user:
            user.last_active = datetime.now()
            db_session().commit()
            emit('user_offline', {'user_id': user.id}, broadcast=True)

@socketio.on('join')
def handle_join(data):
    chat_id = data.get('chat_id')
    if chat_id:
        join_room(str(chat_id))

@socketio.on('leave')
def handle_leave(data):
    chat_id = data.get('chat_id')
    if chat_id:
        leave_room(str(chat_id))

@socketio.on('send_message')
def handle_send_message(data):
    chat_id = data.get('chat_id')
    text = data.get('text')
    sender_id = data.get('sender_id')
    is_voice = data.get('is_voice', False)
    voice_data = data.get('voice_data', '')
    session_db = db_session()
    message = Message(
        chat_id=chat_id,
        sender_id=sender_id,
        text=text,
        is_voice=is_voice,
        voice_data=voice_data if is_voice else None
    )
    session_db.add(message)
    session_db.commit()
    chat = session_db.query(Chat).get(chat_id)
    if chat:
        chat.last_message = text
        chat.last_message_at = datetime.now()
        session_db.commit()
    emit('new_message', {
        'id': message.id,
        'sender_id': sender_id,
        'text': text,
        'created_at': message.created_at.strftime('%H:%M'),
        'is_voice': is_voice,
        'voice_data': voice_data,
        'read': False
    }, room=str(chat_id))
    chat = session_db.query(Chat).get(chat_id)
    other_user_id = chat.user2_id if chat.user1_id == sender_id else chat.user1_id
    emit('notification', {
        'chat_id': chat_id,
        'message': text[:50] + ('...' if len(text) > 50 else ''),
        'sender_id': sender_id
    }, room=f'user_{other_user_id}')

@socketio.on('mark_read')
def handle_mark_read(data):
    chat_id = data.get('chat_id')
    user_id = data.get('user_id')
    session_db = db_session()
    messages = session_db.query(Message).filter_by(chat_id=chat_id, read=False).all()
    for msg in messages:
        if msg.sender_id != user_id:
            msg.read = True
            msg.read_at = datetime.now()
    session_db.commit()
    emit('messages_read', {'chat_id': chat_id}, room=str(chat_id))

@socketio.on('typing')
def handle_typing(data):
    chat_id = data.get('chat_id')
    user_id = data.get('user_id')
    is_typing = data.get('is_typing', True)
    emit('user_typing', {
        'user_id': user_id,
        'is_typing': is_typing
    }, room=str(chat_id))

if __name__ == '__main__':
    socketio.run(app, debug=True, host='127.0.0.1', port=5001)