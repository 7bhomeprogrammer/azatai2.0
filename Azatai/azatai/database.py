import os
import sys
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker, scoped_session
from models import Base

# Попытка настроить UTF-8 для Windows (если возможно)
if sys.platform == 'win32':
    try:
        sys.stdout.reconfigure(encoding='utf-8')
    except AttributeError:
        pass

# Создание папки instance если её нет
if not os.path.exists('instance'):
    os.makedirs('instance')

engine = create_engine('sqlite:///instance/azatai.db', echo=True)
Session = scoped_session(sessionmaker(bind=engine))

def init_db():
    """Инициализация базы данных"""
    Base.metadata.create_all(engine)
    print("База данных создана!")  # <-- без эмодзи

def db_session():
    """Получение сессии базы данных"""
    return Session()

def close_db(e=None):
    """Закрытие сессии базы данных"""
    Session.remove()