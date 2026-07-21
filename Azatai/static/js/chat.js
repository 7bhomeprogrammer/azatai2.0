(function() {
    let currentChatId = null;
    let currentPartnerId = null;
    let currentCGId = null; // Channel/Group ID
    let currentChatType = 'direct'; // 'direct', 'channel', 'group'
    let lastMessageId = 0;
    let pollInterval = null;
    const voiceRecorder = new VoiceRecorder();
    let isRecording = false;

    // Translations
    const TRANSLATIONS = {
        ru: {
            online: "в сети",
            offline: "не в сети",
            recently: "был(а) недавно",
            saved_messages: "Избранное",
            channel: "Канал",
            group: "Группа",
            read_only: "Канал для чтения",
            blocked_msg: "Вы заблокировали этого пользователя или он заблокировал вас",
            already_contact: "В контактах",
            not_contact: "Добавить в контакты",
            read_receipt: "Просмотрено в ",
            unread_receipt: "Не прочитано",
            help_support: "Служба поддержки",
            invite_copied: "Ссылка скопирована!"
        },
        en: {
            online: "online",
            offline: "offline",
            recently: "last seen recently",
            saved_messages: "Saved Messages",
            channel: "Channel",
            group: "Group",
            read_only: "Read-only channel",
            blocked_msg: "You blocked this user or they blocked you",
            already_contact: "In Contacts",
            not_contact: "Add to Contacts",
            read_receipt: "Read at ",
            unread_receipt: "Unread",
            help_support: "Support Service",
            invite_copied: "Invite link copied!"
        }
    };
    const lang = CURRENT_USER.language || 'ru';
    const t = TRANSLATIONS[lang] || TRANSLATIONS.ru;

    // Audio Context Sound Synthesizer (Zero asset download required!)
    let audioCtx = null;
    function getAudioContext() {
        if (!audioCtx) {
            audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        }
        return audioCtx;
    }

    function playSentSound() {
        try {
            const ctx = getAudioContext();
            if (ctx.state === 'suspended') ctx.resume();
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.type = 'sine';
            osc.frequency.setValueAtTime(400, ctx.currentTime);
            osc.frequency.exponentialRampToValueAtTime(820, ctx.currentTime + 0.1);
            gain.gain.setValueAtTime(0.1, ctx.currentTime);
            gain.gain.linearRampToValueAtTime(0.01, ctx.currentTime + 0.1);
            osc.start();
            osc.stop(ctx.currentTime + 0.1);
        } catch (e) {}
    }

    function playReceivedSound() {
        try {
            const ctx = getAudioContext();
            if (ctx.state === 'suspended') ctx.resume();
            const osc1 = ctx.createOscillator();
            const osc2 = ctx.createOscillator();
            const gain = ctx.createGain();
            osc1.connect(gain);
            osc2.connect(gain);
            gain.connect(ctx.destination);
            osc1.type = 'sine';
            osc1.frequency.setValueAtTime(659, ctx.currentTime);
            osc1.frequency.setValueAtTime(880, ctx.currentTime + 0.08);
            osc2.type = 'sine';
            osc2.frequency.setValueAtTime(440, ctx.currentTime);
            osc2.frequency.setValueAtTime(554, ctx.currentTime + 0.08);
            gain.gain.setValueAtTime(0.08, ctx.currentTime);
            gain.gain.linearRampToValueAtTime(0.08, ctx.currentTime + 0.08);
            gain.gain.exponentialRampToValueAtTime(0.005, ctx.currentTime + 0.22);
            osc1.start();
            osc2.start();
            osc1.stop(ctx.currentTime + 0.22);
            osc2.stop(ctx.currentTime + 0.22);
        } catch (e) {}
    }

    // Ping Activity Periodically
    setInterval(async () => {
        if (CURRENT_USER.id) {
            await fetch('/api/ping', { method: 'POST' });
        }
    }, 30000);

    // Elements
    const sidebar = document.getElementById('sidebar');
    const chatArea = document.getElementById('chatArea');
    const welcomeScreen = document.getElementById('welcomeScreen');
    const activeChat = document.getElementById('activeChat');
    const messagesEl = document.getElementById('messages');
    const messagesContainer = document.getElementById('messagesContainer');
    const messageInput = document.getElementById('messageInput');
    const searchInput = document.getElementById('searchInput');
    const searchResults = document.getElementById('searchResults');
    const emojiPicker = document.getElementById('emojiPicker');
    const voiceRecording = document.getElementById('voiceRecording');
    
    // Sliders
    const settingsPanel = document.getElementById('settingsPanel');
    const contactsPanel = document.getElementById('contactsPanel');
    const blacklistPanel = document.getElementById('blacklistPanel');
    const groupSettingsPanel = document.getElementById('groupSettingsPanel');

    // Modals
    const createCGModal = document.getElementById('createCGModal');
    const storyCreatorModal = document.getElementById('storyCreatorModal');
    const storyViewer = document.getElementById('storyViewer');

    initEmojiPicker(emojiPicker, messageInput);

    // Side Menu Button Actions
    document.getElementById('menuBtn').addEventListener('click', () => {
        document.getElementById('sideMenu').classList.remove('hidden');
    });
    document.getElementById('menuOverlay').addEventListener('click', () => {
        document.getElementById('sideMenu').classList.add('hidden');
    });

    document.getElementById('menuSettingsBtn').addEventListener('click', (e) => {
        e.preventDefault();
        document.getElementById('sideMenu').classList.add('hidden');
        settingsPanel.classList.remove('hidden');
    });
    document.getElementById('settingsBackBtn').addEventListener('click', () => {
        settingsPanel.classList.add('hidden');
    });

    document.getElementById('menuContactsBtn').addEventListener('click', (e) => {
        e.preventDefault();
        document.getElementById('sideMenu').classList.add('hidden');
        contactsPanel.classList.remove('hidden');
        loadContacts();
    });
    document.getElementById('contactsBackBtn').addEventListener('click', () => {
        contactsPanel.classList.add('hidden');
    });

    document.getElementById('settingsBlacklistBtn').addEventListener('click', () => {
        blacklistPanel.classList.remove('hidden');
        loadBlacklist();
    });
    document.getElementById('blacklistBackBtn').addEventListener('click', () => {
        blacklistPanel.classList.add('hidden');
    });

    document.getElementById('menuCreateCGBtn').addEventListener('click', (e) => {
        e.preventDefault();
        document.getElementById('sideMenu').classList.add('hidden');
        createCGModal.classList.remove('hidden');
    });
    document.getElementById('createCGCancel').addEventListener('click', () => {
        createCGModal.classList.add('hidden');
    });
    document.getElementById('createCGModalOverlay').addEventListener('click', () => {
        createCGModal.classList.add('hidden');
    });

    // Language settings save immediate reload
    document.getElementById('settingsLanguage').addEventListener('change', function() {
        // Simple instant language preview or save
    });

    // Help Button
    document.getElementById('settingsHelpBtn').addEventListener('click', async () => {
        settingsPanel.classList.add('hidden');
        // Support is admin account
        const res = await fetch('/api/chat/1', { method: 'POST' });
        const data = await res.json();
        openChat(data.chat_id, 1, 'admin', t.help_support, 'admin', '');
    });

    // Saved Messages (Избранное)
    document.getElementById('menuSavedBtn').addEventListener('click', async (e) => {
        e.preventDefault();
        document.getElementById('sideMenu').classList.add('hidden');
        const res = await fetch('/api/chat/' + CURRENT_USER.id, { method: 'POST' });
        const data = await res.json();
        openChat(data.chat_id, CURRENT_USER.id, CURRENT_USER.username, t.saved_messages, CURRENT_USER.status, '');
    });

    // Mobile Back
    document.getElementById('backBtn').addEventListener('click', () => {
        closeChat();
    });

    function isMobile() { return window.innerWidth <= 768; }

    function closeChat() {
        currentChatId = null;
        currentCGId = null;
        lastMessageId = 0;
        activeChat.classList.add('hidden');
        welcomeScreen.classList.remove('hidden');
        if (isMobile()) {
            sidebar.classList.remove('hidden-mobile');
        }
        stopPolling();
    }

    // Open Chat (Direct, Group or Channel)
    window.openChat = function(chatId, partnerId, username, name, status, avatar, chatType = 'direct') {
        currentChatId = chatId;
        currentPartnerId = partnerId;
        currentCGId = (chatType !== 'direct') ? chatId : null;
        currentChatType = chatType;
        lastMessageId = 0;

        document.getElementById('headerName').textContent = name;
        
        const headerStatusEl = document.getElementById('headerStatus');
        const headerAvatar = document.getElementById('headerAvatar');
        
        // Reset header avatar classes
        headerAvatar.className = 'avatar';
        
        if (chatType === 'direct') {
            headerAvatar.classList.add('status-' + status);
            document.getElementById('headerName').className = 'header-name status-text-' + status;
            if (partnerId === CURRENT_USER.id) {
                headerStatusEl.textContent = t.saved_messages;
            } else {
                headerStatusEl.textContent = '@' + username;
            }
            if (avatar) {
                headerAvatar.innerHTML = '<img src="/uploads/avatars/' + avatar + '" alt="">';
            } else {
                headerAvatar.innerHTML = '<span>' + name[0].toUpperCase() + '</span>';
            }
            document.getElementById('chatHeaderUser').style.cursor = 'pointer';
            document.getElementById('reportBtn').classList.remove('hidden');
        } else {
            // Channel/Group
            headerStatusEl.textContent = (chatType === 'channel' ? t.channel : t.group);
            document.getElementById('headerName').className = 'header-name';
            if (avatar) {
                headerAvatar.innerHTML = '<img src="/uploads/channel_avatars/' + avatar + '" alt="">';
            } else {
                headerAvatar.innerHTML = '<span>' + name[0].toUpperCase() + '</span>';
            }
            document.getElementById('chatHeaderUser').style.cursor = 'pointer';
            document.getElementById('reportBtn').classList.add('hidden'); // disable reports on chat itself
        }

        // Welcome screen hide
        welcomeScreen.classList.add('hidden');
        activeChat.classList.remove('hidden');

        if (isMobile()) {
            sidebar.classList.add('hidden-mobile');
        }

        // Active state in sidebar
        document.querySelectorAll('.chat-item').forEach(el => {
            if (chatType === 'direct') {
                el.classList.toggle('active', el.dataset.chatId == chatId && el.dataset.chatType === 'direct');
            } else {
                el.classList.toggle('active', el.dataset.chatId == cgId && el.dataset.chatType === chatType);
            }
        });

        // Channel write privacy
        const inputRow = document.getElementById('inputRow');
        const readOnlyChannelBar = document.getElementById('readOnlyChannelBar');
        inputRow.classList.remove('hidden');
        readOnlyChannelBar.classList.add('hidden');

        if (chatType === 'channel') {
            // Check if admin/owner
            fetch('/api/channel-groups/' + currentCGId)
                .then(r => r.json())
                .then(cg => {
                    if (cg.role !== 'owner' && cg.role !== 'admin') {
                        inputRow.classList.add('hidden');
                        readOnlyChannelBar.classList.remove('hidden');
                    }
                });
        }

        loadMessages(true);
        startPolling();
        messageInput.focus();
    };

    // Load messages
    async function loadMessages(firstLoad = false) {
        let url = '';
        if (currentChatType === 'direct') {
            url = '/api/messages/' + currentChatId;
        } else {
            url = '/api/channel-groups/' + currentCGId + '/messages';
        }

        if (!firstLoad && lastMessageId > 0) {
            url += '?after=' + lastMessageId;
        }

        try {
            const res = await fetch(url);
            if (!res.ok) return;
            const messages = await res.json();
            
            if (firstLoad) {
                messagesEl.innerHTML = '';
                lastMessageId = 0;
            }

            if (messages.length > 0) {
                const hadMessages = messagesEl.children.length > 0;
                let newIncoming = false;

                messages.forEach(msg => {
                    if (msg.id > lastMessageId) {
                        lastMessageId = msg.id;
                    }
                    // Check if already drawn (safety check)
                    if (!messagesEl.querySelector(`[data-msg-id="${msg.id}"]`)) {
                        messagesEl.appendChild(createMessageEl(msg));
                        if (msg.sender_id !== CURRENT_USER.id) {
                            newIncoming = true;
                        }
                    }
                });

                scrollToBottom();

                // Play sounds
                if (hadMessages && !firstLoad) {
                    if (newIncoming) {
                        playReceivedSound();
                    } else {
                        playSentSound();
                    }
                }
            }

            // Update read receipts of existing elements in DOM
            if (!firstLoad && currentChatType === 'direct') {
                // Fetch full unread count or updates if ticks need changing
                // Simple: we can query messages again or let the tick update on next poll
            }

        } catch (e) {
            console.error("Error loading messages: ", e);
        }
    }

    function createMessageEl(msg) {
        const div = document.createElement('div');
        const isOutgoing = msg.sender_id === CURRENT_USER.id;
        div.className = 'message ' + (isOutgoing ? 'outgoing' : 'incoming');
        div.dataset.msgId = msg.id;
        div.dataset.senderId = msg.sender_id;
        div.dataset.readAt = msg.read_at || '';
        div.dataset.isRead = msg.is_read || 0;

        // Message text/voice
        let bodyHtml = '';
        
        // For groups, show sender name above message if incoming
        if (currentChatType === 'group' && !isOutgoing) {
            const senderName = document.createElement('span');
            senderName.className = 'message-sender-name status-text-' + msg.status;
            senderName.textContent = msg.display_name;
            div.appendChild(senderName);
        }

        if (msg.message_type === 'voice' && msg.voice_file) {
            bodyHtml = '<div class="message-voice">' +
                '<div class="voice-icon">🎤</div>' +
                '<audio controls preload="none" src="/uploads/voice/' + msg.voice_file + '"></audio>' +
                '</div>';
        } else {
            bodyHtml = document.createTextNode(msg.content).textContent; // Escape HTML safely
        }

        const contentEl = document.createElement('div');
        contentEl.className = 'message-content-text';
        if (msg.message_type === 'voice') {
            contentEl.innerHTML = bodyHtml;
        } else {
            contentEl.textContent = bodyHtml;
        }
        div.appendChild(contentEl);

        // Meta info (time, read checkmarks)
        const meta = document.createElement('div');
        meta.className = 'message-meta';
        
        const time = document.createElement('span');
        time.className = 'message-time';
        time.textContent = msg.created_at ? msg.created_at.substring(11, 16) : '';
        meta.appendChild(time);

        // Checkmarks for outgoing direct messages
        if (isOutgoing && currentChatType === 'direct') {
            const ticks = document.createElement('span');
            ticks.className = 'message-ticks';
            ticks.innerHTML = msg.is_read ? '✓✓' : '✓';
            meta.appendChild(ticks);
        }
        
        div.appendChild(meta);

        // Read receipt click listener
        if (isOutgoing && currentChatType === 'direct') {
            div.style.cursor = 'pointer';
            div.addEventListener('click', (e) => {
                const readAt = div.dataset.readAt;
                const isRead = parseInt(div.dataset.isRead);
                if (isRead && readAt) {
                    const formattedDate = readAt.substring(8,10) + '.' + readAt.substring(5,7) + ' ' + readAt.substring(11,16);
                    alert(t.read_receipt + formattedDate);
                } else {
                    alert(t.unread_receipt);
                }
                e.stopPropagation();
            });
        }

        return div;
    }

    function scrollToBottom() {
        messagesContainer.scrollTop = messagesContainer.scrollHeight;
    }

    function startPolling() {
        stopPolling();
        pollInterval = setInterval(async () => {
            if (currentChatId || currentCGId) {
                await loadMessages(false);
            }
            refreshChatList();
        }, 2000);
    }

    function stopPolling() {
        if (pollInterval) { clearInterval(pollInterval); pollInterval = null; }
    }

    // Refresh Chat List
    async function refreshChatList() {
        // Fetch direct chats
        const resDirect = await fetch('/api/chats');
        const chats = await resDirect.json();
        
        // Fetch channels & groups
        const resCG = await fetch('/api/channel-groups');
        const cgs = await resCG.json();

        const chatList = document.getElementById('chatList');
        
        // Save current tab filter
        const activeTab = document.querySelector('.chat-tab.active').dataset.tab;

        // Render combined lists or filter them
        let combined = [];
        chats.forEach(c => {
            c.chat_type = 'direct';
            combined.push(c);
        });
        cgs.forEach(g => {
            g.chat_type = g.type; // 'channel' or 'group'
            combined.push(g);
        });

        // Sort by last message time
        combined.sort((a, b) => {
            const timeA = a.last_time || a.created_at;
            const timeB = b.last_time || b.created_at;
            return timeB.localeCompare(timeA);
        });

        chatList.innerHTML = '';
        let visibleCount = 0;

        combined.forEach(item => {
            // Apply tab filter
            if (activeTab === 'chats' && item.chat_type !== 'direct') return;
            if (activeTab === 'groups' && item.chat_type === 'direct') return;

            visibleCount++;

            const div = document.createElement('div');
            div.className = 'chat-item';
            if (item.chat_type === 'direct') {
                div.dataset.chatId = item.id;
                div.dataset.partnerId = item.partner_id;
                div.dataset.username = item.username;
                div.dataset.name = item.display_name;
                div.dataset.status = item.status;
                div.dataset.avatar = item.avatar || '';
                div.dataset.chatType = 'direct';
                
                if (currentChatId == item.id && currentChatType === 'direct') {
                    div.classList.add('active');
                }
            } else {
                div.dataset.chatId = item.id;
                div.dataset.name = item.name;
                div.dataset.avatar = item.avatar || '';
                div.dataset.chatType = item.chat_type; // 'channel' or 'group'
                
                if (currentCGId == item.id && currentChatType === item.chat_type) {
                    div.classList.add('active');
                }
            }

            const avatarClass = item.chat_type === 'direct' ? 'avatar status-' + item.status : 'avatar';
            const avatarPath = item.chat_type === 'direct' ? '/uploads/avatars/' : '/uploads/channel_avatars/';
            const displayName = item.chat_type === 'direct' ? item.display_name : item.name;
            const nameClass = item.chat_type === 'direct' ? 'chat-name status-text-' + item.status : 'chat-name';

            div.innerHTML = `<div class="${avatarClass}">` +
                (item.avatar ? `<img src="${avatarPath}${item.avatar}" alt="">` : `<span>${displayName[0].toUpperCase()}</span>`) +
                `</div>` +
                `<div class="chat-info">` +
                    `<div class="chat-top">` +
                        `<span class="${nameClass}">${displayName}</span>` +
                        `<span class="chat-time">${item.last_time ? item.last_time.substring(11, 16) : ''}</span>` +
                    `</div>` +
                    `<div class="chat-bottom">` +
                        `<span class="chat-preview">${item.last_type === 'voice' ? '🎤 Голосовое' : (item.last_message ? item.last_message.substring(0, 40) : 'Начните общение')}</span>` +
                        (item.unread ? `<span class="unread-badge">${item.unread}</span>` : '') +
                    `</div>` +
                `</div>`;

            chatList.appendChild(div);
        });

        if (visibleCount === 0) {
            chatList.innerHTML = '<div class="empty-chats"><p>Нет чатов</p></div>';
        }
    }

    // Tabs filter click
    document.querySelectorAll('.chat-tab').forEach(tab => {
        tab.addEventListener('click', (e) => {
            document.querySelectorAll('.chat-tab').forEach(t => t.classList.remove('active'));
            tab.classList.add('active');
            refreshChatList();
        });
    });

    // Send direct or channel/group message
    async function sendMessage() {
        const content = messageInput.value.trim();
        if (!content) return;
        messageInput.value = '';

        let url = '';
        let body = {};
        if (currentChatType === 'direct') {
            url = '/api/messages/' + currentChatId;
            body = { content };
        } else {
            url = '/api/channel-groups/' + currentCGId + '/messages';
            body = { content };
        }

        const res = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body)
        });

        if (res.status === 403) {
            alert(t.blocked_msg);
            return;
        }

        const msg = await res.json();
        
        // Prevent double drawing if already polled
        if (!messagesEl.querySelector(`[data-msg-id="${msg.id}"]`)) {
            messagesEl.appendChild(createMessageEl(msg));
            lastMessageId = msg.id;
            scrollToBottom();
            playSentSound();
        }
    }

    document.getElementById('sendBtn').addEventListener('click', sendMessage);
    messageInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            sendMessage();
        }
    });

    // Emoji trigger toggle
    document.getElementById('emojiBtn').addEventListener('click', () => {
        emojiPicker.classList.toggle('hidden');
    });
    document.addEventListener('click', (e) => {
        if (!e.target.closest('#emojiBtn') && !e.target.closest('#emojiPicker')) {
            emojiPicker.classList.add('hidden');
        }
    });

    // Voice actions
    document.getElementById('voiceBtn').addEventListener('click', async () => {
        if (!currentChatId && !currentCGId) return;
        if (!isRecording) {
            try {
                await voiceRecorder.start();
                isRecording = true;
                document.getElementById('voiceBtn').classList.add('recording');
                voiceRecording.classList.remove('hidden');
                voiceRecorder.startTimer(document.getElementById('recordingTime'));
            } catch (err) {
                alert('Не удалось получить доступ к микрофону');
            }
        }
    });

    document.getElementById('cancelVoice').addEventListener('click', () => {
        voiceRecorder.cancel();
        isRecording = false;
        document.getElementById('voiceBtn').classList.remove('recording');
        voiceRecording.classList.add('hidden');
    });

    document.getElementById('sendVoice').addEventListener('click', async () => {
        const blob = await voiceRecorder.stop();
        isRecording = false;
        document.getElementById('voiceBtn').classList.remove('recording');
        voiceRecording.classList.add('hidden');

        const formData = new FormData();
        formData.append('voice', blob, 'voice.webm');

        let url = '';
        if (currentChatType === 'direct') {
            url = '/api/voice/' + currentChatId;
        } else {
            url = '/api/channel-groups/' + currentCGId + '/voice';
        }

        const res = await fetch(url, { method: 'POST', body: formData });
        if (res.status === 403) {
            alert(t.blocked_msg);
            return;
        }
        const msg = await res.json();
        
        if (!messagesEl.querySelector(`[data-msg-id="${msg.id}"]`)) {
            messagesEl.appendChild(createMessageEl(msg));
            lastMessageId = msg.id;
            scrollToBottom();
            playSentSound();
        }
    });

    // Click chat item in list
    document.getElementById('chatList').addEventListener('click', (e) => {
        const item = e.target.closest('.chat-item');
        if (!item) return;
        
        const cId = parseInt(item.dataset.chatId);
        const cType = item.dataset.chatType;

        if (cType === 'direct') {
            openChat(
                cId,
                parseInt(item.dataset.partnerId),
                item.dataset.username,
                item.dataset.name,
                item.dataset.status,
                item.dataset.avatar,
                'direct'
            );
        } else {
            openChat(
                cId,
                null,
                null,
                item.dataset.name,
                null,
                item.dataset.avatar,
                cType
            );
        }
    });

    // Header click to open profile or group settings
    document.getElementById('chatHeaderUser').addEventListener('click', (e) => {
        e.preventDefault();
        if (currentChatType === 'direct') {
            window.location.href = '/profile/' + document.getElementById('headerStatus').textContent.replace('@', '');
        } else {
            // Group/Channel settings panel
            openGroupSettings();
        }
    });

    // Search input
    let searchTimeout;
    searchInput.addEventListener('input', () => {
        clearTimeout(searchTimeout);
        const q = searchInput.value.trim();
        if (q.length < 1) {
            searchResults.classList.add('hidden');
            searchResults.innerHTML = '';
            return;
        }
        searchTimeout = setTimeout(async () => {
            const res = await fetch('/api/search?q=' + encodeURIComponent(q));
            const users = await res.json();
            searchResults.innerHTML = '';

            // Handle joining search
            if (users.length === 0 && q.replace('@','').length > 2) {
                // Look for channel/groups
                const resCG = await fetch('/api/channel-groups/join/' + encodeURIComponent(q.replace('@','')), { method: 'POST' });
                if (resCG.ok) {
                    const joinData = await resCG.json();
                    searchResults.innerHTML = `<div class="search-result-item" style="padding:12px;color:var(--accent)">Найдена публичная группа/канал @${q.replace('@','')}. Нажмите, чтобы открыть.</div>`;
                    searchResults.querySelector('.search-result-item').addEventListener('click', () => {
                        openChat(joinData.channel_group_id, null, null, q.replace('@',''), null, '', 'group');
                        searchInput.value = '';
                        searchResults.classList.add('hidden');
                    });
                    searchResults.classList.remove('hidden');
                    return;
                }
            }

            if (users.length === 0) {
                searchResults.innerHTML = '<div class="empty-chats"><small>Никого не найдено</small></div>';
            } else {
                users.forEach(u => {
                    const div = document.createElement('div');
                    div.className = 'search-result-item';
                    div.innerHTML = '<div class="avatar status-' + u.status + '">' +
                        (u.avatar ? '<img src="/uploads/avatars/' + u.avatar + '">' : '<span>' + u.display_name[0].toUpperCase() + '</span>') +
                        '</div><div><div class="chat-name status-text-' + u.status + '">' + u.display_name + '</div>' +
                        '<div class="chat-preview">@' + u.username + '</div></div>';
                    div.addEventListener('click', async () => {
                        const res = await fetch('/api/chat/' + u.id, { method: 'POST' });
                        const data = await res.json();
                        searchInput.value = '';
                        searchResults.classList.add('hidden');
                        openChat(data.chat_id, u.id, u.username, u.display_name, u.status, u.avatar || '', 'direct');
                    });
                    searchResults.appendChild(div);
                });
            }
            searchResults.classList.remove('hidden');
        }, 400);
    });

    // Close search results on document click
    document.addEventListener('click', (e) => {
        if (!e.target.closest('#searchInput') && !e.target.closest('#searchResults')) {
            searchResults.classList.add('hidden');
        }
    });

    // Settings Profile Avatar Upload Live Preview
    document.getElementById('settingsAvatarInput').addEventListener('change', function() {
        const file = this.files[0];
        if (file) {
            const reader = new FileReader();
            reader.onload = function(e) {
                document.getElementById('settingsAvatarPreview').innerHTML = '<img src="' + e.target.result + '">';
            };
            reader.readAsDataURL(file);
        }
    });

    // Save Settings
    document.getElementById('settingsForm').addEventListener('submit', async function(e) {
        e.preventDefault();
        const formData = new FormData(this);
        const res = await fetch('/api/settings', { method: 'POST', body: formData });
        if (res.ok) {
            alert('Настройки успешно сохранены!');
            location.reload();
        } else {
            alert('Ошибка сохранения настроек');
        }
    });

    // Contacts list loading
    async function loadContacts() {
        const res = await fetch('/api/contacts');
        const list = await res.json();
        const contactsContainer = document.getElementById('contactsList');
        contactsContainer.innerHTML = '';

        if (list.length === 0) {
            contactsContainer.innerHTML = '<div class="empty-state">Нет контактов</div>';
            return;
        }

        list.forEach(c => {
            const div = document.createElement('div');
            div.className = 'contact-item-row';
            div.innerHTML = `<div class="avatar status-${c.status}">` +
                (c.avatar ? `<img src="/uploads/avatars/${c.avatar}">` : `<span>${c.display_name[0].toUpperCase()}</span>`) +
                `</div>` +
                `<div style="flex:1">` +
                    `<div class="chat-name status-text-${c.status}">${c.display_name}</div>` +
                    `<div class="contact-last-seen" style="font-size:12px;color:var(--text-muted)">${c.online_status === 'online' ? t.online : c.online_status}</div>` +
                `</div>` +
                `<button class="btn btn-secondary btn-sm contact-remove-btn" data-id="${c.id}">Удалить</button>`;
            
            // Clicking name opens chat
            div.querySelector('div[style="flex:1"]').addEventListener('click', async () => {
                contactsPanel.classList.add('hidden');
                const resChat = await fetch('/api/chat/' + c.id, { method: 'POST' });
                const chatData = await resChat.json();
                openChat(chatData.chat_id, c.id, c.username, c.display_name, c.status, c.avatar || '', 'direct');
            });

            div.querySelector('.contact-remove-btn').addEventListener('click', async (e) => {
                e.stopPropagation();
                await fetch('/api/contacts/remove/' + c.id, { method: 'POST' });
                loadContacts();
            });

            contactsContainer.appendChild(div);
        });
    }

    // Add contact btn
    document.getElementById('contactAddBtn').addEventListener('click', async () => {
        const username = document.getElementById('contactAddInput').value.trim().replace('@','');
        if (!username) return;
        
        // Search first
        const searchRes = await fetch('/api/search?q=' + encodeURIComponent(username));
        const users = await searchRes.json();
        const target = users.find(u => u.username.toLowerCase() === username.toLowerCase());
        
        if (!target) {
            alert('Пользователь не найден');
            return;
        }

        const res = await fetch('/api/contacts/add/' + target.id, { method: 'POST' });
        if (res.ok) {
            document.getElementById('contactAddInput').value = '';
            loadContacts();
        } else {
            const data = await res.json();
            alert(data.error || 'Ошибка добавления');
        }
    });

    // Blacklist list loading
    async function loadBlacklist() {
        const res = await fetch('/api/blocked');
        const list = await res.json();
        const blacklistContainer = document.getElementById('blacklistList');
        blacklistContainer.innerHTML = '';

        if (list.length === 0) {
            blacklistContainer.innerHTML = '<div class="empty-state">Черный список пуст</div>';
            return;
        }

        list.forEach(u => {
            const div = document.createElement('div');
            div.className = 'contact-item-row';
            div.innerHTML = `<div class="avatar status-${u.status}">` +
                (u.avatar ? `<img src="/uploads/avatars/${u.avatar}">` : `<span>${u.display_name[0].toUpperCase()}</span>`) +
                `</div>` +
                `<div style="flex:1">` +
                    `<div class="chat-name status-text-${u.status}">${u.display_name}</div>` +
                    `<div style="font-size:12px;color:var(--text-muted)">@${u.username}</div>` +
                `</div>` +
                `<button class="btn btn-secondary btn-sm unblock-btn" data-id="${u.id}">Разблокировать</button>`;

            div.querySelector('.unblock-btn').addEventListener('click', async () => {
                await fetch('/api/unblock/' + u.id, { method: 'POST' });
                loadBlacklist();
            });

            blacklistContainer.appendChild(div);
        });
    }

    // Toggle public username on group creation
    document.getElementById('createCGPrivacy').addEventListener('change', function() {
        const area = document.getElementById('createCGUsernameArea');
        if (this.value == '1') {
            area.classList.remove('hidden');
        } else {
            area.classList.add('hidden');
        }
    });

    // Submit Create Group/Channel
    document.getElementById('createCGSubmit').addEventListener('click', async () => {
        const name = document.getElementById('createCGName').value.trim();
        const type = document.getElementById('createCGType').value;
        const is_public = parseInt(document.getElementById('createCGPrivacy').value);
        const username = document.getElementById('createCGUsername').value.trim();
        const description = document.getElementById('createCGDescription').value.trim();

        if (!name) {
            alert('Заполните название');
            return;
        }

        const res = await fetch('/api/channel-groups/create', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name, type, is_public, username, description })
        });

        const data = await res.json();
        if (res.ok) {
            createCGModal.classList.add('hidden');
            // reset form
            document.getElementById('createCGName').value = '';
            document.getElementById('createCGUsername').value = '';
            document.getElementById('createCGDescription').value = '';
            
            // join chat
            openChat(data.channel_group_id, null, null, name, null, '', type);
            refreshChatList();
        } else {
            alert(data.error || 'Ошибка создания');
        }
    });

    // Group Settings edit fields handler
    async function openGroupSettings() {
        const res = await fetch('/api/channel-groups/' + currentCGId);
        const cg = await res.json();

        document.getElementById('groupSettingsNameDisplay').textContent = cg.name;
        document.getElementById('groupSettingsTypeDisplay').textContent = (cg.type === 'channel' ? t.channel : t.group) + (cg.is_public ? ' (Публичный)' : ' (Приватный)');

        const preview = document.getElementById('groupAvatarPreview');
        if (cg.avatar) {
            preview.innerHTML = '<img src="/uploads/channel_avatars/' + cg.avatar + '">';
        } else {
            preview.innerHTML = '<span>' + cg.name[0].toUpperCase() + '</span>';
        }

        // Show/hide owner settings edit
        const saveBtn = document.getElementById('groupSettingsSaveBtn');
        const formFields = document.getElementById('groupSettingsForm');
        const avatarEditOverlay = document.getElementById('groupAvatarEditOverlay');

        // Invite Link
        document.getElementById('groupInviteLinkLabel').textContent = window.location.origin + '/' + cg.invite_link;

        if (cg.role === 'owner') {
            saveBtn.classList.remove('hidden');
            avatarEditOverlay.classList.remove('hidden');
            document.getElementById('groupSettingsNameInput').value = cg.name;
            document.getElementById('groupSettingsBioInput').value = cg.description;
            document.getElementById('groupSettingsUsernameInput').value = cg.username || '';
            document.getElementById('groupNameFieldGroup').classList.remove('hidden');
            if (cg.is_public) {
                document.getElementById('groupPublicUsernameFieldGroup').classList.remove('hidden');
            } else {
                document.getElementById('groupPublicUsernameFieldGroup').classList.add('hidden');
            }
        } else {
            saveBtn.classList.add('hidden');
            avatarEditOverlay.classList.add('hidden');
            document.getElementById('groupSettingsNameInput').value = cg.name;
            document.getElementById('groupSettingsBioInput').value = cg.description;
            document.getElementById('groupNameFieldGroup').classList.add('hidden');
            document.getElementById('groupPublicUsernameFieldGroup').classList.add('hidden');
        }

        // Leave/Delete button rename
        const leaveBtn = document.getElementById('groupLeaveBtn');
        leaveBtn.textContent = (cg.role === 'owner' ? 'Удалить чат' : 'Выйти из чата');

        // Load members list
        loadGroupMembers(cg.role === 'owner' || cg.role === 'admin');

        groupSettingsPanel.classList.remove('hidden');
    }

    document.getElementById('groupSettingsBackBtn').addEventListener('click', () => {
        groupSettingsPanel.classList.add('hidden');
    });

    // Copy Group Link
    document.getElementById('groupCopyLinkBtn').addEventListener('click', () => {
        const link = document.getElementById('groupInviteLinkLabel').textContent;
        navigator.clipboard.writeText(link).then(() => {
            alert(t.invite_copied);
        });
    });

    // Group avatar input listener preview
    document.getElementById('groupAvatarInput').addEventListener('change', function() {
        const file = this.files[0];
        if (file) {
            const reader = new FileReader();
            reader.onload = function(e) {
                document.getElementById('groupAvatarPreview').innerHTML = '<img src="' + e.target.result + '">';
            };
            reader.readAsDataURL(file);
        }
    });

    // Save Group Settings Form
    document.getElementById('groupSettingsForm').addEventListener('submit', async function(e) {
        e.preventDefault();
        const formData = new FormData();
        formData.append('name', document.getElementById('groupSettingsNameInput').value.trim());
        formData.append('description', document.getElementById('groupSettingsBioInput').value.trim());
        
        const usernameInput = document.getElementById('groupSettingsUsernameInput');
        if (usernameInput && usernameInput.value) {
            formData.append('username', usernameInput.value.trim());
        }

        const fileInput = document.getElementById('groupAvatarInput');
        if (fileInput.files[0]) {
            formData.append('avatar', fileInput.files[0]);
        }

        const res = await fetch('/api/channel-groups/' + currentCGId + '/settings', {
            method: 'POST',
            body: formData
        });

        if (res.ok) {
            alert('Настройки успешно обновлены!');
            groupSettingsPanel.classList.add('hidden');
            refreshChatList();
            // reload chat header
            openChat(currentCGId, null, null, document.getElementById('groupSettingsNameInput').value.trim(), null, '', currentChatType);
        } else {
            const data = await res.json();
            alert(data.error || 'Ошибка сохранения');
        }
    });

    // Load group members list
    async function loadGroupMembers(isPrivileged) {
        const res = await fetch('/api/channel-groups/' + currentCGId + '/members');
        const members = await res.json();
        const list = document.getElementById('groupMembersList');
        list.innerHTML = '';

        members.forEach(m => {
            const div = document.createElement('div');
            div.className = 'contact-item-row';
            
            let roleLabel = '';
            if (m.role === 'owner') roleLabel = '<small style="color:var(--vip-gold)">Владелец</small>';
            else if (m.role === 'admin') roleLabel = '<small style="color:var(--accent)">Админ</small>';

            const showKick = isPrivileged && m.role !== 'owner' && m.id !== CURRENT_USER.id;

            div.innerHTML = `<div class="avatar status-${m.status}">` +
                (m.avatar ? `<img src="/uploads/avatars/${m.avatar}">` : `<span>${m.display_name[0].toUpperCase()}</span>`) +
                `</div>` +
                `<div style="flex:1">` +
                    `<div class="chat-name status-text-${m.status}">${m.display_name} ${roleLabel}</div>` +
                    `<div style="font-size:12px;color:var(--text-muted)">@${m.username}</div>` +
                `</div>` +
                (showKick ? `<button class="btn btn-danger btn-sm kick-member-btn" data-id="${m.id}" style="padding:4px 8px;font-size:11px">Выгнать</button>` : '');

            if (showKick) {
                div.querySelector('.kick-member-btn').addEventListener('click', async () => {
                    if (confirm('Выгнать этого пользователя?')) {
                        await fetch('/api/channel-groups/' + currentCGId + '/members/kick/' + m.id, { method: 'POST' });
                        loadGroupMembers(isPrivileged);
                    }
                });
            }

            list.appendChild(div);
        });
    }

    // Leave/Delete Group
    document.getElementById('groupLeaveBtn').addEventListener('click', async () => {
        if (confirm('Вы уверены?')) {
            await fetch('/api/channel-groups/' + currentCGId + '/leave', { method: 'POST' });
            groupSettingsPanel.classList.add('hidden');
            closeChat();
            refreshChatList();
        }
    });

    // --- STORIES ---
    // Load stories on sidebar
    async function loadStories() {
        const res = await fetch('/api/stories');
        if (!res.ok) return;
        const list = await res.json();
        
        const container = document.getElementById('storiesList');
        container.innerHTML = '';

        // Group stories by user to show unique avatar rings
        const userStories = {};
        list.forEach(s => {
            if (!userStories[s.user_id]) {
                userStories[s.user_id] = [];
            }
            userStories[s.user_id].push(s);
        });

        Object.keys(userStories).forEach(uid => {
            const stories = userStories[uid];
            const first = stories[0];
            const allRead = stories.every(s => s.is_viewed > 0);

            const div = document.createElement('div');
            div.className = 'story-item ' + (allRead ? 'read' : 'unread');
            
            const avatarClass = 'story-avatar status-' + first.status;
            div.innerHTML = `<div class="${avatarClass}">` +
                (first.avatar ? `<img src="/uploads/avatars/${first.avatar}">` : `<span>${first.display_name[0].toUpperCase()}</span>`) +
                `</div>` +
                `<span class="story-name">${first.user_id === CURRENT_USER.id ? 'Моя' : first.display_name.split(' ')[0]}</span>`;
            
            div.addEventListener('click', () => {
                playStories(stories);
            });
            container.appendChild(div);
        });
    }

    // Stories viewer logic
    let storyQueue = [];
    let currentStoryIdx = 0;
    let storyTimeout = null;
    let storyStartTimestamp = 0;

    function playStories(storiesList) {
        storyQueue = storiesList;
        currentStoryIdx = 0;
        storyViewer.classList.remove('hidden');
        showStory(0);
    }

    async function showStory(idx) {
        if (idx < 0 || idx >= storyQueue.length) {
            closeStoryViewer();
            return;
        }

        currentStoryIdx = idx;
        const story = storyQueue[idx];

        // Author
        document.getElementById('storyAuthorName').textContent = story.display_name;
        document.getElementById('storyAuthorName').className = 'story-author-name status-text-' + story.status;
        
        const avatar = document.getElementById('storyAuthorAvatar');
        avatar.className = 'avatar small status-' + story.status;
        if (story.avatar) {
            avatar.innerHTML = '<img src="/uploads/avatars/' + story.avatar + '">';
        } else {
            avatar.innerHTML = '<span>' + story.display_name[0].toUpperCase() + '</span>';
        }

        // Time
        document.getElementById('storyDate').textContent = story.created_at.substring(11, 16);

        // Image
        const img = document.getElementById('storyViewerImage');
        img.src = '/uploads/stories/' + story.media_file;

        // Caption
        const caption = document.getElementById('storyViewerCaption');
        if (story.caption) {
            caption.classList.remove('hidden');
            caption.textContent = story.caption;
        } else {
            caption.classList.add('hidden');
        }

        // Views count (only show to owner)
        const viewsArea = document.getElementById('storyViewsArea');
        if (story.user_id === CURRENT_USER.id) {
            viewsArea.classList.remove('hidden');
            const res = await fetch(`/api/stories/${story.id}/views`);
            const views = await res.json();
            document.getElementById('storyViewsCount').textContent = views.length;
        } else {
            viewsArea.classList.add('hidden');
        }

        // Record View
        if (story.user_id !== CURRENT_USER.id && !story.is_viewed) {
            await fetch(`/api/stories/view/${story.id}`, { method: 'POST' });
            story.is_viewed = 1; // Mark local read
            loadStories(); // Refresh rings
        }

        // Progress animation
        const fill = document.getElementById('storyProgressFill');
        fill.style.transition = 'none';
        fill.style.width = '0%';
        
        setTimeout(() => {
            fill.style.transition = 'width 5000ms linear';
            fill.style.width = '100%';
        }, 50);

        // Clear existing timer
        clearTimeout(storyTimeout);
        storyTimeout = setTimeout(() => {
            showStory(currentStoryIdx + 1);
        }, 5050);
    }

    function closeStoryViewer() {
        clearTimeout(storyTimeout);
        storyViewer.classList.add('hidden');
        storyQueue = [];
    }

    document.getElementById('storyCloseBtn').addEventListener('click', closeStoryViewer);
    document.getElementById('storyPrevBtn').addEventListener('click', () => {
        showStory(currentStoryIdx - 1);
    });
    document.getElementById('storyNextBtn').addEventListener('click', () => {
        showStory(currentStoryIdx + 1);
    });

    // Story Creator triggers
    document.getElementById('createStoryBtn').addEventListener('click', () => {
        storyCreatorModal.classList.remove('hidden');
        loadContactsForStorySelected();
    });
    document.getElementById('storyCreatorCancel').addEventListener('click', () => {
        storyCreatorModal.classList.add('hidden');
        document.getElementById('storyCreatorForm').reset();
        document.getElementById('storyImagePreviewWrap').classList.add('hidden');
    });

    // Story image preview listener
    document.getElementById('storyImageInput').addEventListener('change', function() {
        const file = this.files[0];
        if (file) {
            const reader = new FileReader();
            reader.onload = function(e) {
                document.getElementById('storyImagePreviewWrap').classList.remove('hidden');
                document.getElementById('storyImagePreview').src = e.target.result;
            };
            reader.readAsDataURL(file);
        }
    });

    // Story privacy change handler
    document.getElementById('storyPrivacySelect').addEventListener('change', function() {
        const list = document.getElementById('storySelectedUsersSelectGroup');
        if (this.value === 'selected') {
            list.classList.remove('hidden');
        } else {
            list.classList.add('hidden');
        }
    });

    // Load contacts as checklist for stories
    async function loadContactsForStorySelected() {
        const res = await fetch('/api/contacts');
        const list = await res.json();
        const container = document.getElementById('storySelectedUsersList');
        container.innerHTML = '';

        if (list.length === 0) {
            container.innerHTML = '<small style="color:var(--text-muted)">Список контактов пуст</small>';
            return;
        }

        list.forEach(c => {
            const label = document.createElement('label');
            label.style.display = 'flex';
            label.style.alignItems = 'center';
            label.style.gap = '8px';
            label.style.margin = '4px 0';
            label.style.cursor = 'pointer';
            
            label.innerHTML = `<input type="checkbox" value="${c.id}" class="story-user-check">` +
                `<span class="status-text-${c.status}">${c.display_name}</span>` +
                `<small style="color:var(--text-muted)">@${c.username}</small>`;
            container.appendChild(label);
        });
    }

    // Submit Story Form
    document.getElementById('storyCreatorForm').addEventListener('submit', async function(e) {
        e.preventDefault();
        const formData = new FormData(this);

        // Append selected users array if chosen
        const privacy = document.getElementById('storyPrivacySelect').value;
        if (privacy === 'selected') {
            const checked = [];
            document.querySelectorAll('.story-user-check:checked').forEach(cb => {
                checked.push(parseInt(cb.value));
            });
            formData.append('selected_users', JSON.stringify(checked));
        }

        const res = await fetch('/api/stories/create', {
            method: 'POST',
            body: formData
        });

        if (res.ok) {
            alert('История успешно опубликована!');
            storyCreatorModal.classList.add('hidden');
            this.reset();
            document.getElementById('storyImagePreviewWrap').classList.add('hidden');
            loadStories();
        } else {
            alert('Ошибка публикации истории');
        }
    });

    // On Load Initializers
    loadStories();

    // Report Dialog Modal triggers
    const reportBtn = document.getElementById('reportBtn');
    const reportModal = document.getElementById('reportModal');
    reportBtn.addEventListener('click', () => {
        if (!currentPartnerId) return;
        reportModal.classList.remove('hidden');
    });
    reportModal.querySelector('.modal-overlay').addEventListener('click', () => {
        reportModal.classList.add('hidden');
    });
    document.getElementById('cancelReport').addEventListener('click', () => {
        reportModal.classList.add('hidden');
    });
    document.getElementById('submitReport').addEventListener('click', async () => {
        const reason = document.getElementById('reportReason').value.trim();
        if (!reason) return;
        await fetch('/api/complaint', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ reported_user_id: currentPartnerId, reason })
        });
        reportModal.classList.add('hidden');
        document.getElementById('reportReason').value = '';
        alert('Жалоба отправлена');
    });

    // Window Resize Mobile adjustments
    window.addEventListener('resize', () => {
        if (!isMobile() && (currentChatId || currentCGId)) {
            sidebar.classList.remove('hidden-mobile');
        }
    });

    // Open chat from URL parameter
    const params = new URLSearchParams(window.location.search);
    const chatParam = params.get('chat');
    if (chatParam) {
        // Find in DOM lists or let it load
        const item = document.querySelector(`[data-chat-id="${chatParam}"]`);
        if (item) {
            openChat(
                parseInt(item.dataset.chatId),
                parseInt(item.dataset.partnerId || 0),
                item.dataset.username || '',
                item.dataset.name,
                item.dataset.status || '',
                item.dataset.avatar || '',
                item.dataset.chatType
            );
        }
    }

})();

