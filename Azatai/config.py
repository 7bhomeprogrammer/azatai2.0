import os

BASE_DIR = os.path.abspath(os.path.dirname(__file__))
SECRET_KEY = os.environ.get('SECRET_KEY', 'azatai-secret-key-change-in-production')
DATABASE = os.path.join(BASE_DIR, 'azatai.db')
UPLOAD_FOLDER = os.path.join(BASE_DIR, 'static', 'uploads')
AVATAR_FOLDER = os.path.join(UPLOAD_FOLDER, 'avatars')
VOICE_FOLDER = os.path.join(UPLOAD_FOLDER, 'voice')
STORY_FOLDER = os.path.join(UPLOAD_FOLDER, 'stories')
CHANNEL_AVATAR_FOLDER = os.path.join(UPLOAD_FOLDER, 'channel_avatars')
MAX_CONTENT_LENGTH = 16 * 1024 * 1024  # 16 MB

