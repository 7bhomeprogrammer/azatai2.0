from sqlalchemy import Column, Integer, String, Boolean, DateTime, Text, ForeignKey, Float, JSON
from sqlalchemy.ext.declarative import declarative_base
from sqlalchemy.orm import relationship
from datetime import datetime

Base = declarative_base()

class User(Base):
    __tablename__ = 'users'
    
    id = Column(Integer, primary_key=True)
    username = Column(String(50), unique=True, nullable=False)
    password = Column(String(255), nullable=False)
    full_name = Column(String(100))
    tag = Column(String(50), unique=True)
    email = Column(String(100))
    phone = Column(String(20))
    bio = Column(Text)
    birthday = Column(String(20))
    photo = Column(String(255))
    
    is_admin = Column(Boolean, default=False)
    is_vip = Column(Boolean, default=False)
    is_wife = Column(Boolean, default=False)
    
    created_at = Column(DateTime, default=datetime.now)
    last_active = Column(DateTime)
    
    # Отношения
    messages_sent = relationship('Message', foreign_keys='Message.sender_id', back_populates='sender')
    chats_as_user1 = relationship('Chat', foreign_keys='Chat.user1_id', back_populates='user1')
    chats_as_user2 = relationship('Chat', foreign_keys='Chat.user2_id', back_populates='user2')
    contacts = relationship('Contact', foreign_keys='Contact.user_id', back_populates='user')
    contact_of = relationship('Contact', foreign_keys='Contact.contact_id', back_populates='contact')
    settings = relationship('UserSettings', back_populates='user', uselist=False)
    stories = relationship('Story', back_populates='user')
    reports_made = relationship('Report', foreign_keys='Report.user_id', back_populates='user')
    reports_received = relationship('Report', foreign_keys='Report.reported_user_id', back_populates='reported_user')

class Chat(Base):
    __tablename__ = 'chats'
    
    id = Column(Integer, primary_key=True)
    user1_id = Column(Integer, ForeignKey('users.id'))
    user2_id = Column(Integer, ForeignKey('users.id'))
    created_at = Column(DateTime, default=datetime.now)
    last_message = Column(Text)
    last_message_at = Column(DateTime)
    
    user1 = relationship('User', foreign_keys=[user1_id], back_populates='chats_as_user1')
    user2 = relationship('User', foreign_keys=[user2_id], back_populates='chats_as_user2')
    messages = relationship('Message', back_populates='chat', cascade='all, delete-orphan')

class Message(Base):
    __tablename__ = 'messages'
    
    id = Column(Integer, primary_key=True)
    chat_id = Column(Integer, ForeignKey('chats.id'))
    sender_id = Column(Integer, ForeignKey('users.id'))
    text = Column(Text)
    is_voice = Column(Boolean, default=False)
    voice_data = Column(Text)
    created_at = Column(DateTime, default=datetime.now)
    read = Column(Boolean, default=False)
    read_at = Column(DateTime)
    
    chat = relationship('Chat', back_populates='messages')
    sender = relationship('User', foreign_keys=[sender_id], back_populates='messages_sent')

class Channel(Base):
    __tablename__ = 'channels'
    
    id = Column(Integer, primary_key=True)
    name = Column(String(100))
    description = Column(Text)
    owner_id = Column(Integer, ForeignKey('users.id'))
    link = Column(String(50), unique=True)
    is_private = Column(Boolean, default=False)
    created_at = Column(DateTime, default=datetime.now)
    photo = Column(String(255))
    subscribers = Column(Integer, default=0)
    
    owner = relationship('User')

class Group(Base):
    __tablename__ = 'groups'
    
    id = Column(Integer, primary_key=True)
    name = Column(String(100))
    description = Column(Text)
    owner_id = Column(Integer, ForeignKey('users.id'))
    link = Column(String(50), unique=True)
    is_private = Column(Boolean, default=False)
    created_at = Column(DateTime, default=datetime.now)
    photo = Column(String(255))
    members = Column(Integer, default=0)
    
    owner = relationship('User')

class Contact(Base):
    __tablename__ = 'contacts'
    
    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey('users.id'))
    contact_id = Column(Integer, ForeignKey('users.id'))
    blocked = Column(Boolean, default=False)
    created_at = Column(DateTime, default=datetime.now)
    
    user = relationship('User', foreign_keys=[user_id], back_populates='contacts')
    contact = relationship('User', foreign_keys=[contact_id], back_populates='contact_of')

class Report(Base):
    __tablename__ = 'reports'
    
    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey('users.id'))
    reported_user_id = Column(Integer, ForeignKey('users.id'))
    reason = Column(Text)
    created_at = Column(DateTime, default=datetime.now)
    status = Column(String(20), default='pending')
    
    user = relationship('User', foreign_keys=[user_id], back_populates='reports_made')
    reported_user = relationship('User', foreign_keys=[reported_user_id], back_populates='reports_received')

class Story(Base):
    __tablename__ = 'stories'
    
    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey('users.id'))
    content = Column(Text)
    type = Column(String(20), default='text')
    visibility = Column(String(20), default='contacts')
    created_at = Column(DateTime, default=datetime.now)
    expires_at = Column(DateTime)
    
    user = relationship('User', back_populates='stories')

class UserSettings(Base):
    __tablename__ = 'user_settings'
    
    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey('users.id'), unique=True)
    phone = Column(String(20))
    birthday = Column(String(20))
    bio = Column(Text)
    status_privacy = Column(String(20), default='everyone')
    phone_privacy = Column(String(20), default='everyone')
    photo_privacy = Column(String(20), default='everyone')
    birthday_privacy = Column(String(20), default='everyone')
    language = Column(String(10), default='ru')
    two_factor_enabled = Column(Boolean, default=False)
    two_factor_secret = Column(String(100))
    notifications_enabled = Column(Boolean, default=True)
    theme = Column(String(20), default='light')
    
    user = relationship('User', back_populates='settings')