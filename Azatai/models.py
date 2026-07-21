import sqlite3
from datetime import datetime
from werkzeug.security import generate_password_hash, check_password_hash
from config import DATABASE


def get_db():
    conn = sqlite3.connect(DATABASE)
    conn.row_factory = sqlite3.Row
    return conn


def init_db():
    conn = get_db()
    c = conn.cursor()

    c.execute('''
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT UNIQUE NOT NULL,
            password_hash TEXT NOT NULL,
            display_name TEXT NOT NULL,
            bio TEXT DEFAULT '',
            avatar TEXT DEFAULT '',
            status TEXT DEFAULT 'normal',
            is_admin INTEGER DEFAULT 0,
            created_at TEXT NOT NULL
        )
    ''')

    c.execute('''
        CREATE TABLE IF NOT EXISTS chats (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user1_id INTEGER NOT NULL,
            user2_id INTEGER NOT NULL,
            created_at TEXT NOT NULL,
            UNIQUE(user1_id, user2_id),
            FOREIGN KEY (user1_id) REFERENCES users(id),
            FOREIGN KEY (user2_id) REFERENCES users(id)
        )
    ''')

    c.execute('''
        CREATE TABLE IF NOT EXISTS messages (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            chat_id INTEGER,
            sender_id INTEGER NOT NULL,
            content TEXT DEFAULT '',
            message_type TEXT DEFAULT 'text',
            voice_file TEXT DEFAULT '',
            is_read INTEGER DEFAULT 0,
            created_at TEXT NOT NULL,
            FOREIGN KEY (chat_id) REFERENCES chats(id),
            FOREIGN KEY (sender_id) REFERENCES users(id)
        )
    ''')

    c.execute('''
        CREATE TABLE IF NOT EXISTS complaints (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            reporter_id INTEGER NOT NULL,
            reported_user_id INTEGER NOT NULL,
            reason TEXT NOT NULL,
            status TEXT DEFAULT 'pending',
            created_at TEXT NOT NULL,
            FOREIGN KEY (reporter_id) REFERENCES users(id),
            FOREIGN KEY (reported_user_id) REFERENCES users(id)
        )
    ''')

    # Create new tables
    c.execute('''
        CREATE TABLE IF NOT EXISTS blocked_users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            blocker_id INTEGER NOT NULL,
            blocked_id INTEGER NOT NULL,
            created_at TEXT NOT NULL,
            UNIQUE(blocker_id, blocked_id),
            FOREIGN KEY (blocker_id) REFERENCES users(id),
            FOREIGN KEY (blocked_id) REFERENCES users(id)
        )
    ''')

    c.execute('''
        CREATE TABLE IF NOT EXISTS contacts (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            contact_id INTEGER NOT NULL,
            created_at TEXT NOT NULL,
            UNIQUE(user_id, contact_id),
            FOREIGN KEY (user_id) REFERENCES users(id),
            FOREIGN KEY (contact_id) REFERENCES users(id)
        )
    ''')

    c.execute('''
        CREATE TABLE IF NOT EXISTS channel_groups (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            type TEXT NOT NULL, -- 'channel' or 'group'
            name TEXT NOT NULL,
            username TEXT UNIQUE DEFAULT NULL, -- for public
            description TEXT DEFAULT '',
            avatar TEXT DEFAULT '',
            invite_link TEXT NOT NULL,
            owner_id INTEGER NOT NULL,
            is_public INTEGER DEFAULT 0,
            created_at TEXT NOT NULL,
            FOREIGN KEY (owner_id) REFERENCES users(id)
        )
    ''')

    c.execute('''
        CREATE TABLE IF NOT EXISTS channel_group_members (
            channel_group_id INTEGER NOT NULL,
            user_id INTEGER NOT NULL,
            role TEXT DEFAULT 'member', -- 'owner', 'admin', 'member'
            joined_at TEXT NOT NULL,
            PRIMARY KEY(channel_group_id, user_id),
            FOREIGN KEY (channel_group_id) REFERENCES channel_groups(id) ON DELETE CASCADE,
            FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
        )
    ''')

    c.execute('''
        CREATE TABLE IF NOT EXISTS channel_group_read_states (
            channel_group_id INTEGER NOT NULL,
            user_id INTEGER NOT NULL,
            last_read_message_id INTEGER DEFAULT 0,
            PRIMARY KEY(channel_group_id, user_id),
            FOREIGN KEY (channel_group_id) REFERENCES channel_groups(id) ON DELETE CASCADE,
            FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
        )
    ''')

    c.execute('''
        CREATE TABLE IF NOT EXISTS stories (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            media_file TEXT NOT NULL,
            caption TEXT DEFAULT '',
            privacy TEXT DEFAULT 'everyone', -- 'everyone', 'contacts', 'selected'
            created_at TEXT NOT NULL,
            FOREIGN KEY (user_id) REFERENCES users(id)
        )
    ''')

    c.execute('''
        CREATE TABLE IF NOT EXISTS story_views (
            story_id INTEGER NOT NULL,
            user_id INTEGER NOT NULL,
            viewed_at TEXT NOT NULL,
            PRIMARY KEY(story_id, user_id),
            FOREIGN KEY (story_id) REFERENCES stories(id) ON DELETE CASCADE,
            FOREIGN KEY (user_id) REFERENCES users(id)
        )
    ''')

    c.execute('''
        CREATE TABLE IF NOT EXISTS story_selected_users (
            story_id INTEGER NOT NULL,
            user_id INTEGER NOT NULL,
            PRIMARY KEY(story_id, user_id),
            FOREIGN KEY (story_id) REFERENCES stories(id) ON DELETE CASCADE,
            FOREIGN KEY (user_id) REFERENCES users(id)
        )
    ''')

    # Upgrade users table columns if missing
    c.execute("PRAGMA table_info(users)")
    user_cols = [r['name'] for r in c.fetchall()]
    for col, definition in [
        ('phone', "TEXT DEFAULT ''"),
        ('phone_privacy', "TEXT DEFAULT 'everyone'"),
        ('last_seen_privacy', "TEXT DEFAULT 'everyone'"),
        ('avatar_privacy', "TEXT DEFAULT 'everyone'"),
        ('birthday', "TEXT DEFAULT ''"),
        ('birthday_privacy', "TEXT DEFAULT 'everyone'"),
        ('two_factor_secret', "TEXT DEFAULT ''"),
        ('last_seen', "TEXT DEFAULT ''"),
        ('language', "TEXT DEFAULT 'ru'")
    ]:
        if col not in user_cols:
            c.execute(f"ALTER TABLE users ADD COLUMN {col} {definition}")

    # Upgrade messages table columns if missing
    c.execute("PRAGMA table_info(messages)")
    msg_cols = [r['name'] for r in c.fetchall()]
    for col, definition in [
        ('read_at', "TEXT DEFAULT NULL"),
        ('channel_group_id', "INTEGER DEFAULT NULL")
    ]:
        if col not in msg_cols:
            c.execute(f"ALTER TABLE messages ADD COLUMN {col} {definition}")

    # Create default admin user if not exists
    admin = c.execute('SELECT id FROM users WHERE username = ?', ('admin',)).fetchone()
    if not admin:
        now = datetime.utcnow().isoformat()
        c.execute(
            'INSERT INTO users (username, password_hash, display_name, status, is_admin, created_at) VALUES (?, ?, ?, ?, ?, ?)',
            ('admin', generate_password_hash('admin123'), 'Admin', 'admin', 1, now)
        )

    conn.commit()
    conn.close()



def create_user(username, password, display_name):
    conn = get_db()
    try:
        now = datetime.utcnow().isoformat()
        conn.execute(
            'INSERT INTO users (username, password_hash, display_name, created_at) VALUES (?, ?, ?, ?)',
            (username.lower(), generate_password_hash(password), display_name, now)
        )
        conn.commit()
        user_id = conn.execute('SELECT last_insert_rowid()').fetchone()[0]
        return user_id
    except sqlite3.IntegrityError:
        return None
    finally:
        conn.close()


def get_user_by_username(username):
    conn = get_db()
    user = conn.execute('SELECT * FROM users WHERE username = ?', (username.lower(),)).fetchone()
    conn.close()
    return user


def get_user_by_id(user_id):
    conn = get_db()
    user = conn.execute('SELECT * FROM users WHERE id = ?', (user_id,)).fetchone()
    conn.close()
    return user


def verify_password(user, password):
    return check_password_hash(user['password_hash'], password)


def search_users(query, exclude_id=None):
    conn = get_db()
    q = f'%{query.lower()}%'
    if exclude_id:
        users = conn.execute(
            'SELECT id, username, display_name, avatar, status FROM users WHERE (username LIKE ? OR display_name LIKE ?) AND id != ? LIMIT 20',
            (q, q, exclude_id)
        ).fetchall()
    else:
        users = conn.execute(
            'SELECT id, username, display_name, avatar, status FROM users WHERE username LIKE ? OR display_name LIKE ? LIMIT 20',
            (q, q)
        ).fetchall()
    conn.close()
    return users


def get_or_create_chat(user1_id, user2_id):
    conn = get_db()
    a, b = min(user1_id, user2_id), max(user1_id, user2_id)
    chat = conn.execute(
        'SELECT * FROM chats WHERE user1_id = ? AND user2_id = ?', (a, b)
    ).fetchone()
    if not chat:
        now = datetime.utcnow().isoformat()
        conn.execute(
            'INSERT INTO chats (user1_id, user2_id, created_at) VALUES (?, ?, ?)',
            (a, b, now)
        )
        conn.commit()
        chat = conn.execute(
            'SELECT * FROM chats WHERE user1_id = ? AND user2_id = ?', (a, b)
        ).fetchone()
    conn.close()
    return chat


def get_user_chats(user_id):
    conn = get_db()
    chats = conn.execute('''
        SELECT c.id, c.created_at,
            CASE WHEN c.user1_id = ? THEN c.user2_id ELSE c.user1_id END as partner_id,
            u.username, u.display_name, u.avatar, u.status,
            (SELECT content FROM messages WHERE chat_id = c.id ORDER BY created_at DESC LIMIT 1) as last_message,
            (SELECT message_type FROM messages WHERE chat_id = c.id ORDER BY created_at DESC LIMIT 1) as last_type,
            (SELECT created_at FROM messages WHERE chat_id = c.id ORDER BY created_at DESC LIMIT 1) as last_time,
            (SELECT COUNT(*) FROM messages WHERE chat_id = c.id AND sender_id != ? AND is_read = 0) as unread
        FROM chats c
        JOIN users u ON u.id = CASE WHEN c.user1_id = ? THEN c.user2_id ELSE c.user1_id END
        WHERE c.user1_id = ? OR c.user2_id = ?
        ORDER BY last_time DESC NULLS LAST, c.created_at DESC
    ''', (user_id, user_id, user_id, user_id, user_id)).fetchall()
    conn.close()
    return chats


def get_chat_messages(chat_id, limit=50, before_id=None):
    conn = get_db()
    if before_id:
        messages = conn.execute('''
            SELECT m.*, u.username, u.display_name, u.avatar, u.status
            FROM messages m JOIN users u ON u.id = m.sender_id
            WHERE m.chat_id = ? AND m.id < ?
            ORDER BY m.created_at DESC LIMIT ?
        ''', (chat_id, before_id, limit)).fetchall()
    else:
        messages = conn.execute('''
            SELECT m.*, u.username, u.display_name, u.avatar, u.status
            FROM messages m JOIN users u ON u.id = m.sender_id
            WHERE m.chat_id = ?
            ORDER BY m.created_at DESC LIMIT ?
        ''', (chat_id, limit)).fetchall()
    conn.close()
    return list(reversed(messages))


def add_message(chat_id, sender_id, content='', message_type='text', voice_file=''):
    conn = get_db()
    now = datetime.utcnow().isoformat()
    conn.execute(
        'INSERT INTO messages (chat_id, sender_id, content, message_type, voice_file, created_at) VALUES (?, ?, ?, ?, ?, ?)',
        (chat_id, sender_id, content, message_type, voice_file, now)
    )
    conn.commit()
    msg_id = conn.execute('SELECT last_insert_rowid()').fetchone()[0]
    msg = conn.execute('''
        SELECT m.*, u.username, u.display_name, u.avatar, u.status
        FROM messages m JOIN users u ON u.id = m.sender_id WHERE m.id = ?
    ''', (msg_id,)).fetchone()
    conn.close()
    return msg


def mark_messages_read(chat_id, user_id):
    conn = get_db()
    now = datetime.utcnow().isoformat()
    conn.execute(
        'UPDATE messages SET is_read = 1, read_at = ? WHERE chat_id = ? AND sender_id != ? AND is_read = 0',
        (now, chat_id, user_id)
    )
    conn.commit()
    conn.close()


def update_user_profile(user_id, display_name=None, bio=None, avatar=None):
    conn = get_db()
    if display_name is not None:
        conn.execute('UPDATE users SET display_name = ? WHERE id = ?', (display_name, user_id))
    if bio is not None:
        conn.execute('UPDATE users SET bio = ? WHERE id = ?', (bio, user_id))
    if avatar is not None:
        conn.execute('UPDATE users SET avatar = ? WHERE id = ?', (avatar, user_id))
    conn.commit()
    conn.close()


def update_user_status(user_id, status):
    conn = get_db()
    conn.execute('UPDATE users SET status = ? WHERE id = ?', (status, user_id))
    conn.commit()
    conn.close()


def add_complaint(reporter_id, reported_user_id, reason):
    conn = get_db()
    now = datetime.utcnow().isoformat()
    conn.execute(
        'INSERT INTO complaints (reporter_id, reported_user_id, reason, created_at) VALUES (?, ?, ?, ?)',
        (reporter_id, reported_user_id, reason, now)
    )
    conn.commit()
    conn.close()


def get_all_complaints():
    conn = get_db()
    complaints = conn.execute('''
        SELECT c.*, 
            r.username as reporter_username, r.display_name as reporter_name,
            u.username as reported_username, u.display_name as reported_name
        FROM complaints c
        JOIN users r ON r.id = c.reporter_id
        JOIN users u ON u.id = c.reported_user_id
        ORDER BY c.created_at DESC
    ''').fetchall()
    conn.close()
    return complaints


def update_complaint_status(complaint_id, status):
    conn = get_db()
    conn.execute('UPDATE complaints SET status = ? WHERE id = ?', (status, complaint_id))
    conn.commit()
    conn.close()


def get_all_users():
    conn = get_db()
    users = conn.execute(
        'SELECT id, username, display_name, avatar, status, is_admin, created_at FROM users ORDER BY created_at DESC'
    ).fetchall()
    conn.close()
    return users


def block_user(blocker_id, blocked_id):
    conn = get_db()
    now = datetime.utcnow().isoformat()
    try:
        conn.execute('INSERT OR IGNORE INTO blocked_users (blocker_id, blocked_id, created_at) VALUES (?, ?, ?)', (blocker_id, blocked_id, now))
        conn.commit()
        return True
    except sqlite3.Error:
        return False
    finally:
        conn.close()


def unblock_user(blocker_id, blocked_id):
    conn = get_db()
    conn.execute('DELETE FROM blocked_users WHERE blocker_id = ? AND blocked_id = ?', (blocker_id, blocked_id))
    conn.commit()
    conn.close()


def is_blocked_by(blocker_id, blocked_id):
    conn = get_db()
    res = conn.execute('SELECT 1 FROM blocked_users WHERE blocker_id = ? AND blocked_id = ?', (blocker_id, blocked_id)).fetchone()
    conn.close()
    return res is not None


def is_any_blocked(user1_id, user2_id):
    conn = get_db()
    res = conn.execute(
        'SELECT 1 FROM blocked_users WHERE (blocker_id = ? AND blocked_id = ?) OR (blocker_id = ? AND blocked_id = ?)',
        (user1_id, user2_id, user2_id, user1_id)
    ).fetchone()
    conn.close()
    return res is not None


def get_blocked_users(blocker_id):
    conn = get_db()
    blocked = conn.execute('''
        SELECT u.id, u.username, u.display_name, u.avatar, u.status
        FROM blocked_users b
        JOIN users u ON u.id = b.blocked_id
        WHERE b.blocker_id = ?
        ORDER BY u.display_name ASC
    ''', (blocker_id,)).fetchall()
    conn.close()
    return blocked


def add_contact(user_id, contact_id):
    conn = get_db()
    now = datetime.utcnow().isoformat()
    try:
        conn.execute('INSERT OR IGNORE INTO contacts (user_id, contact_id, created_at) VALUES (?, ?, ?)', (user_id, contact_id, now))
        conn.commit()
        return True
    except sqlite3.Error:
        return False
    finally:
        conn.close()


def remove_contact(user_id, contact_id):
    conn = get_db()
    conn.execute('DELETE FROM contacts WHERE user_id = ? AND contact_id = ?', (user_id, contact_id))
    conn.commit()
    conn.close()


def is_contact(user_id, contact_id):
    conn = get_db()
    res = conn.execute('SELECT 1 FROM contacts WHERE user_id = ? AND contact_id = ?', (user_id, contact_id)).fetchone()
    conn.close()
    return res is not None


def get_contacts(user_id):
    conn = get_db()
    contacts = conn.execute('''
        SELECT u.id, u.username, u.display_name, u.avatar, u.status, u.last_seen, u.last_seen_privacy
        FROM contacts c
        JOIN users u ON u.id = c.contact_id
        WHERE c.user_id = ?
        ORDER BY u.display_name ASC
    ''', (user_id,)).fetchall()
    conn.close()
    return contacts


def create_channel_group(owner_id, name, type_name, username=None, description='', avatar='', is_public=0):
    conn = get_db()
    now = datetime.utcnow().isoformat()
    
    # Check limit: private max 5, public max 10
    owned_count = conn.execute(
        'SELECT COUNT(*) FROM channel_groups WHERE owner_id = ? AND type = ? AND is_public = ?',
        (owner_id, type_name, is_public)
    ).fetchone()[0]
    
    limit = 10 if is_public else 5
    if owned_count >= limit:
        conn.close()
        return None, "limit_reached"
        
    if is_public:
        if not username:
            conn.close()
            return None, "username_required"
        username_clean = username.lower().strip()
        # check uniqueness
        exists = conn.execute('SELECT 1 FROM channel_groups WHERE username = ?', (username_clean,)).fetchone()
        if exists or username_clean == 'admin':
            conn.close()
            return None, "username_taken"
        invite_link = f"c/{username_clean}"
    else:
        import secrets
        invite_link = f"join_private_{secrets.token_hex(8)}"
        username_clean = None
        
    try:
        conn.execute('''
            INSERT INTO channel_groups (type, name, username, description, avatar, invite_link, owner_id, is_public, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        ''', (type_name, name, username_clean, description, avatar, invite_link, owner_id, is_public, now))
        
        cg_id = conn.execute('SELECT last_insert_rowid()').fetchone()[0]
        
        # Add owner to members
        conn.execute('''
            INSERT INTO channel_group_members (channel_group_id, user_id, role, joined_at)
            VALUES (?, ?, 'owner', ?)
        ''', (cg_id, owner_id, now))
        
        conn.commit()
        return cg_id, None
    except sqlite3.IntegrityError:
        return None, "error"
    finally:
        conn.close()


def join_channel_group(cg_id, user_id, role='member'):
    conn = get_db()
    now = datetime.utcnow().isoformat()
    try:
        conn.execute('''
            INSERT OR IGNORE INTO channel_group_members (channel_group_id, user_id, role, joined_at)
            VALUES (?, ?, ?, ?)
        ''', (cg_id, user_id, role, now))
        conn.commit()
        return True
    except sqlite3.Error:
        return False
    finally:
        conn.close()


def leave_channel_group(cg_id, user_id):
    conn = get_db()
    member = conn.execute('SELECT role FROM channel_group_members WHERE channel_group_id = ? AND user_id = ?', (cg_id, user_id)).fetchone()
    if member and member['role'] == 'owner':
        conn.execute('DELETE FROM channel_groups WHERE id = ?', (cg_id,))
    else:
        conn.execute('DELETE FROM channel_group_members WHERE channel_group_id = ? AND user_id = ?', (cg_id, user_id))
    conn.commit()
    conn.close()


def get_channel_group_members(cg_id):
    conn = get_db()
    members = conn.execute('''
        SELECT m.role, m.joined_at, u.id, u.username, u.display_name, u.avatar, u.status
        FROM channel_group_members m
        JOIN users u ON u.id = m.user_id
        WHERE m.channel_group_id = ?
        ORDER BY CASE WHEN m.role='owner' THEN 1 WHEN m.role='admin' THEN 2 ELSE 3 END, u.display_name ASC
    ''', (cg_id,)).fetchall()
    conn.close()
    return members


def get_user_channel_groups(user_id):
    conn = get_db()
    cgs = conn.execute('''
        SELECT cg.*, m.role,
            (SELECT content FROM messages WHERE channel_group_id = cg.id ORDER BY created_at DESC LIMIT 1) as last_message,
            (SELECT message_type FROM messages WHERE channel_group_id = cg.id ORDER BY created_at DESC LIMIT 1) as last_type,
            (SELECT created_at FROM messages WHERE channel_group_id = cg.id ORDER BY created_at DESC LIMIT 1) as last_time,
            (SELECT COUNT(*) FROM messages WHERE channel_group_id = cg.id AND id > COALESCE((SELECT last_read_message_id FROM channel_group_read_states WHERE channel_group_id = cg.id AND user_id = ?), 0)) as unread
        FROM channel_groups cg
        JOIN channel_group_members m ON m.channel_group_id = cg.id
        WHERE m.user_id = ?
        ORDER BY last_time DESC NULLS LAST, cg.created_at DESC
    ''', (user_id, user_id)).fetchall()
    conn.close()
    return cgs


def get_channel_group_by_id(cg_id):
    conn = get_db()
    cg = conn.execute('SELECT * FROM channel_groups WHERE id = ?', (cg_id,)).fetchone()
    conn.close()
    return cg


def get_channel_group_by_username(username):
    conn = get_db()
    cg = conn.execute('SELECT * FROM channel_groups WHERE username = ?', (username.lower().strip(),)).fetchone()
    conn.close()
    return cg


def get_channel_group_by_invite_link(link):
    conn = get_db()
    cg = conn.execute('SELECT * FROM channel_groups WHERE invite_link = ?', (link.strip(),)).fetchone()
    conn.close()
    return cg


def update_channel_group(cg_id, name=None, description=None, avatar=None, is_public=None, username=None):
    conn = get_db()
    updates = []
    params = []
    if name is not None:
        updates.append("name = ?")
        params.append(name)
    if description is not None:
        updates.append("description = ?")
        params.append(description)
    if avatar is not None:
        updates.append("avatar = ?")
        params.append(avatar)
    if is_public is not None:
        updates.append("is_public = ?")
        params.append(is_public)
    if username is not None:
        username_clean = username.lower().strip() if username else None
        if username_clean:
            exists = conn.execute('SELECT 1 FROM channel_groups WHERE username = ? AND id != ?', (username_clean, cg_id)).fetchone()
            if exists or username_clean == 'admin':
                conn.close()
                return False, "username_taken"
        updates.append("username = ?")
        params.append(username_clean)
        updates.append("invite_link = ?")
        params.append(f"c/{username_clean}" if username_clean else f"join_private_{cg_id}")
    if updates:
        params.append(cg_id)
        conn.execute(f"UPDATE channel_groups SET {', '.join(updates)} WHERE id = ?", params)
        conn.commit()
    conn.close()
    return True, None


def get_channel_group_messages(cg_id, limit=50, before_id=None):
    conn = get_db()
    if before_id:
        messages = conn.execute('''
            SELECT m.*, u.username, u.display_name, u.avatar, u.status
            FROM messages m JOIN users u ON u.id = m.sender_id
            WHERE m.channel_group_id = ? AND m.id < ?
            ORDER BY m.created_at DESC LIMIT ?
        ''', (cg_id, before_id, limit)).fetchall()
    else:
        messages = conn.execute('''
            SELECT m.*, u.username, u.display_name, u.avatar, u.status
            FROM messages m JOIN users u ON u.id = m.sender_id
            WHERE m.channel_group_id = ?
            ORDER BY m.created_at DESC LIMIT ?
        ''', (cg_id, limit)).fetchall()
    conn.close()
    return list(reversed(messages))


def add_channel_group_message(cg_id, sender_id, content='', message_type='text', voice_file=''):
    conn = get_db()
    now = datetime.utcnow().isoformat()
    conn.execute('''
        INSERT INTO messages (channel_group_id, sender_id, content, message_type, voice_file, created_at)
        VALUES (?, ?, ?, ?, ?, ?)
    ''', (cg_id, sender_id, content, message_type, voice_file, now))
    conn.commit()
    msg_id = conn.execute('SELECT last_insert_rowid()').fetchone()[0]
    msg = conn.execute('''
        SELECT m.*, u.username, u.display_name, u.avatar, u.status
        FROM messages m JOIN users u ON u.id = m.sender_id WHERE m.id = ?
    ''', (msg_id,)).fetchone()
    conn.close()
    return msg


def mark_channel_group_read(cg_id, user_id, last_msg_id):
    conn = get_db()
    conn.execute('''
        INSERT INTO channel_group_read_states (channel_group_id, user_id, last_read_message_id)
        VALUES (?, ?, ?)
        ON CONFLICT(channel_group_id, user_id) DO UPDATE SET last_read_message_id = max(last_read_message_id, excluded.last_read_message_id)
    ''', (cg_id, user_id, last_msg_id))
    conn.commit()
    conn.close()


def add_story(user_id, media_file, caption='', privacy='everyone', selected_users=None):
    conn = get_db()
    now = datetime.utcnow().isoformat()
    conn.execute(
        'INSERT INTO stories (user_id, media_file, caption, privacy, created_at) VALUES (?, ?, ?, ?, ?)',
        (user_id, media_file, caption, privacy, now)
    )
    story_id = conn.execute('SELECT last_insert_rowid()').fetchone()[0]
    if privacy == 'selected' and selected_users:
        for su_id in selected_users:
            conn.execute('INSERT OR IGNORE INTO story_selected_users (story_id, user_id) VALUES (?, ?)', (story_id, su_id))
    conn.commit()
    conn.close()
    return story_id


def get_stories(viewer_id):
    conn = get_db()
    from datetime import timedelta
    limit_time = (datetime.utcnow() - timedelta(hours=24)).isoformat()
    query = '''
        SELECT s.*, u.username, u.display_name, u.avatar, u.status,
            (SELECT COUNT(*) FROM story_views WHERE story_id = s.id AND user_id = ?) as is_viewed
        FROM stories s
        JOIN users u ON u.id = s.user_id
        WHERE s.created_at >= ?
          AND s.user_id NOT IN (SELECT blocked_id FROM blocked_users WHERE blocker_id = ?)
          AND s.user_id NOT IN (SELECT blocker_id FROM blocked_users WHERE blocked_id = ?)
          AND (
              s.user_id = ?
              OR s.privacy = 'everyone'
              OR (s.privacy = 'contacts' AND ? IN (SELECT contact_id FROM contacts WHERE user_id = s.user_id))
              OR (s.privacy = 'selected' AND ? IN (SELECT user_id FROM story_selected_users WHERE story_id = s.id))
          )
        ORDER BY s.created_at DESC
    '''
    stories = conn.execute(query, (viewer_id, limit_time, viewer_id, viewer_id, viewer_id, viewer_id, viewer_id)).fetchall()
    conn.close()
    return stories


def view_story(story_id, user_id):
    conn = get_db()
    now = datetime.utcnow().isoformat()
    conn.execute('INSERT OR IGNORE INTO story_views (story_id, user_id, viewed_at) VALUES (?, ?, ?)', (story_id, user_id, now))
    conn.commit()
    conn.close()


def get_story_views(story_id):
    conn = get_db()
    views = conn.execute('''
        SELECT v.*, u.username, u.display_name, u.avatar, u.status
        FROM story_views v
        JOIN users u ON u.id = v.user_id
        WHERE v.story_id = ?
        ORDER BY v.viewed_at DESC
    ''', (story_id,)).fetchall()
    conn.close()
    return views


def format_last_seen(last_seen_str):
    if not last_seen_str:
        return 'recently'
    try:
        from datetime import datetime, timezone
        dt = datetime.fromisoformat(last_seen_str)
        now = datetime.utcnow()
        diff = (now - dt).total_seconds()
        if diff < 60:
            return 'online'
        elif diff < 3600:
            minutes = int(diff // 60)
            return f"был(а) в сети {minutes} мин. назад"
        if dt.date() == now.date():
            return f"был(а) в сети сегодня в {dt.strftime('%H:%M')}"
        import datetime as dt_mod
        if dt.date() == (now - dt_mod.timedelta(days=1)).date():
            return f"был(а) в сети вчера в {dt.strftime('%H:%M')}"
        return f"был(а) в сети {dt.strftime('%d.%m.%Y в %H:%M')}"
    except Exception:
        return 'recently'


def get_user_public_status(target_user_id, observer_id):
    conn = get_db()
    is_blocked_1 = conn.execute('SELECT 1 FROM blocked_users WHERE blocker_id = ? AND blocked_id = ?', (target_user_id, observer_id)).fetchone()
    is_blocked_2 = conn.execute('SELECT 1 FROM blocked_users WHERE blocker_id = ? AND blocked_id = ?', (observer_id, target_user_id)).fetchone()
    if is_blocked_1 or is_blocked_2:
        conn.close()
        return 'recently'
        
    target = conn.execute('SELECT last_seen, last_seen_privacy FROM users WHERE id = ?', (target_user_id,)).fetchone()
    if not target:
        conn.close()
        return 'recently'
        
    privacy = target['last_seen_privacy'] or 'everyone'
    last_seen_str = target['last_seen']
    
    show_actual = False
    if privacy == 'everyone':
        show_actual = True
    elif privacy == 'contacts':
        is_cnt = conn.execute('SELECT 1 FROM contacts WHERE user_id = ? AND contact_id = ?', (target_user_id, observer_id)).fetchone()
        if is_cnt or target_user_id == observer_id:
            show_actual = True
    else:
        if target_user_id == observer_id:
            show_actual = True
            
    conn.close()
    if not show_actual:
        return 'recently'
    return format_last_seen(last_seen_str)


def ping_user_activity(user_id):
    conn = get_db()
    now = datetime.utcnow().isoformat()
    conn.execute('UPDATE users SET last_seen = ? WHERE id = ?', (now, user_id))
    conn.commit()
    conn.close()


def update_user_settings(user_id, **kwargs):
    conn = get_db()
    updates = []
    params = []
    for col in ['display_name', 'bio', 'avatar', 'phone', 'phone_privacy', 'last_seen_privacy', 'avatar_privacy', 'birthday', 'birthday_privacy', 'two_factor_secret', 'language']:
        if col in kwargs and kwargs[col] is not None:
            updates.append(f"{col} = ?")
            params.append(kwargs[col])
    if updates:
        params.append(user_id)
        conn.execute(f"UPDATE users SET {', '.join(updates)} WHERE id = ?", params)
        conn.commit()
    conn.close()


def get_chat_messages_after(chat_id, after_id):
    conn = get_db()
    messages = conn.execute('''
        SELECT m.*, u.username, u.display_name, u.avatar, u.status
        FROM messages m JOIN users u ON u.id = m.sender_id
        WHERE m.chat_id = ? AND m.id > ?
        ORDER BY m.created_at ASC
    ''', (chat_id, after_id)).fetchall()
    conn.close()
    return messages


def get_channel_group_messages_after(cg_id, after_id):
    conn = get_db()
    messages = conn.execute('''
        SELECT m.*, u.username, u.display_name, u.avatar, u.status
        FROM messages m JOIN users u ON u.id = m.sender_id
        WHERE m.channel_group_id = ? AND m.id > ?
        ORDER BY m.created_at ASC
    ''', (cg_id, after_id)).fetchall()
    conn.close()
    return messages


def check_privacy(target_id, observer_id, field_name):
    if target_id == observer_id:
        return True
    conn = get_db()
    is_blocked_1 = conn.execute('SELECT 1 FROM blocked_users WHERE blocker_id = ? AND blocked_id = ?', (target_id, observer_id)).fetchone()
    is_blocked_2 = conn.execute('SELECT 1 FROM blocked_users WHERE blocker_id = ? AND blocked_id = ?', (observer_id, target_id)).fetchone()
    if is_blocked_1 or is_blocked_2:
        conn.close()
        return False
    target = conn.execute(f'SELECT {field_name}_privacy FROM users WHERE id = ?', (target_id,)).fetchone()
    if not target:
        conn.close()
        return False
    privacy = target[f'{field_name}_privacy'] or 'everyone'
    if privacy == 'everyone':
        conn.close()
        return True
    elif privacy == 'contacts':
        is_cnt = conn.execute('SELECT 1 FROM contacts WHERE user_id = ? AND contact_id = ?', (target_id, observer_id)).fetchone()
        conn.close()
        return is_cnt is not None
    conn.close()
    return False



