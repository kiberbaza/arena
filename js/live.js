/* KiberБАЗА | Арена - Глобальная LIVE-лента (Yandex Cloud polling + BroadcastChannel + localStorage фоллбэк) */
(function () {
  'use strict';

  window.KiberArena = window.KiberArena || {};

  var LIVE_STORAGE_KEY = 'kiberarena_live_drops_v3';
  var LOCAL_PRESENCE_KEY = 'kiberarena_local_presence_v1';
  var CLIENT_ID_KEY = 'kiberarena_client_id_v1';
  var CHANNEL_NAME = 'kiberarena_live_channel_v1';
  var LOCAL_PRESENCE_TTL_MS = 5 * 60 * 1000;

  var clientId = '';
  var drops = [];
  var seenIds = {};
  var onlineCount = 1;
  var activeFilter = 'all'; /* 'all' | 'top' | 'class' */
  var pollTimer = null;
  var channel = null;
  var peerMap = {};
  var trackEl = null;
  var onlineEl = null;

  function getOrCreateClientId() {
    try {
      var id = sessionStorage.getItem(CLIENT_ID_KEY);
      if (id) return id;
      id = 'cl-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
      sessionStorage.setItem(CLIENT_ID_KEY, id);
      return id;
    } catch (e) {
      return 'cl-' + Math.random().toString(36).slice(2, 10);
    }
  }

  function isRemoteEnabled() {
    if (window.location && window.location.protocol === 'file:') return false;
    var url = String(window.KiberArena.CONFIG.LIVE_API_URL || '').trim();
    if (!url || url.indexOf('[') !== -1 || url.indexOf(']') !== -1) return false;
    return /^https?:\/\//i.test(url);
  }

  function sanitizeFirstWord(name) {
    var clean = String(name || '').trim().split(/\s+/)[0] || '';
    clean = clean.replace(/[^\p{L}\p{N}_-]/gu, '').slice(0, 20);
    return clean || 'Кибергерой';
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function loadLocalDrops() {
    try {
      var raw = localStorage.getItem(LIVE_STORAGE_KEY);
      if (!raw) return [];
      var parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch (e) {
      return [];
    }
  }

  function saveLocalDrops() {
    try {
      localStorage.setItem(LIVE_STORAGE_KEY, JSON.stringify(drops.slice(0, window.KiberArena.CONFIG.LIVE_MAX_ITEMS)));
    } catch (e) {}
  }

  function createSeedDrops() {
    var now = Date.now();
    return [
      {
        id: 'seed-1',
        rarity: 'EPIC',
        itemTitle: 'Дополнительная пачка печенек',
        studentName: 'София',
        caseName: 'Золотой',
        iconKey: 'cookies',
        createdAt: now - 180000,
        isLocalClass: false
      },
      {
        id: 'seed-2',
        rarity: 'RARE',
        itemTitle: 'DJ на перемене',
        studentName: 'Артем',
        caseName: 'Базовый',
        iconKey: 'music',
        createdAt: now - 310000,
        isLocalClass: false
      },
      {
        id: 'seed-3',
        rarity: 'MYTHIC',
        itemTitle: '+10 киберонов',
        studentName: 'Максим',
        caseName: 'Золотой',
        iconKey: 'kiberon-10',
        createdAt: now - 490000,
        isLocalClass: false
      },
      {
        id: 'seed-4',
        rarity: 'RARE',
        itemTitle: 'Попить чай на перемене',
        studentName: 'Алиса',
        caseName: 'Базовый',
        iconKey: 'tea',
        createdAt: now - 620000,
        isLocalClass: false
      },
      {
        id: 'seed-5',
        rarity: 'LEGENDARY',
        itemTitle: 'Джекпот +10 киберонов',
        studentName: 'Даниил',
        caseName: 'Базовый',
        iconKey: 'kiberon-jackpot',
        createdAt: now - 780000,
        isLocalClass: false
      }
    ];
  }

  function mergeDrops(incoming, notifyNew) {
    var maxItems = window.KiberArena.CONFIG.LIVE_MAX_ITEMS || 40;
    var hasExternalNew = false;
    var newIdSet = {};

    for (var i = 0; i < incoming.length; i++) {
      var d = incoming[i];
      if (!d || !d.id) continue;
      if (!seenIds[d.id]) {
        seenIds[d.id] = true;
        newIdSet[d.id] = true;
        if (notifyNew && !d.isLocalClass) {
          hasExternalNew = true;
        }
        drops.push(d);
      }
    }

    drops.sort(function (a, b) {
      return (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0);
    });
    if (drops.length > maxItems) {
      drops.length = maxItems;
    }

    saveLocalDrops();
    render(newIdSet);

    if (hasExternalNew && window.KiberArena.Audio) {
      window.KiberArena.Audio.playLivePing();
    }
  }

  function buildDropCardHtml(drop, isNew) {
    var cfg = window.KiberArena.CONFIG;
    var rarity = cfg.RARITIES[drop.rarity] ? drop.rarity : 'COMMON';
    var visual = window.KiberArena.PRESETS.renderDropVisual(drop.iconKey || 'kiberon-small', drop.itemTitle);
    var geoClass = (rarity === 'MYTHIC' || rarity === 'LEGENDARY') ? 'drop-geo-bg is-diamond' : 'drop-geo-bg';

    return '<div class="live-card' + (isNew ? ' is-new' : '') + '" data-rarity="' + rarity + '">' +
      '<div class="live-card-visual">' +
        '<span class="' + geoClass + '" aria-hidden="true"></span>' +
        visual +
      '</div>' +
      '<div class="live-card-info">' +
        '<div class="live-card-title" title="' + escapeHtml(drop.itemTitle) + '">' + escapeHtml(drop.itemTitle) + '</div>' +
        '<div class="live-card-meta">' +
          '<span class="live-card-student">' + escapeHtml(drop.studentName || 'Кибергерой') + '</span>' +
          '<span class="live-card-case">' + escapeHtml(drop.caseName || 'Кейс') + '</span>' +
        '</div>' +
      '</div>' +
    '</div>';
  }

  function render(newIdSet) {
    if (!trackEl) return;
    var topSet = window.KiberArena.CONFIG.TOP_RARITIES;
    var filtered = drops.filter(function (d) {
      if (activeFilter === 'top') return topSet.indexOf(d.rarity) !== -1;
      if (activeFilter === 'class') return Boolean(d.isLocalClass);
      return true;
    });

    if (filtered.length === 0) {
      var emptyMsg = activeFilter === 'class'
        ? 'Откройте первый кейс на этом уроке - дроп сразу появится здесь'
        : 'Пока нет выпадений по выбранному фильтру';
      trackEl.innerHTML = '<div class="live-empty">' + emptyMsg + '</div>';
      return;
    }

    var html = '';
    for (var i = 0; i < filtered.length; i++) {
      var d = filtered[i];
      html += buildDropCardHtml(d, Boolean(newIdSet && newIdSet[d.id]));
    }
    trackEl.innerHTML = html;
  }

  function updateOnlineBadge() {
    if (!onlineEl) return;
    onlineEl.textContent = 'Онлайн: ' + Math.max(1, onlineCount);
  }

  function readLocalPresence() {
    var now = Date.now();
    var map = {};
    try {
      var raw = localStorage.getItem(LOCAL_PRESENCE_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          var keys = Object.keys(parsed);
          for (var i = 0; i < keys.length; i++) {
            var ts = Number(parsed[keys[i]]) || 0;
            if (now - ts < LOCAL_PRESENCE_TTL_MS) {
              map[keys[i]] = ts;
            }
          }
        }
      }
    } catch (e) {}
    return map;
  }

  function touchLocalPresence(removeSelf) {
    if (isRemoteEnabled()) return {};
    var now = Date.now();
    var map = readLocalPresence();
    if (removeSelf) {
      delete map[clientId];
    } else if (clientId) {
      map[clientId] = now;
    }
    try {
      localStorage.setItem(LOCAL_PRESENCE_KEY, JSON.stringify(map));
    } catch (e) {}
    return map;
  }

  function recomputeLocalPeers(shouldWriteSelf) {
    if (isRemoteEnabled()) return;
    var now = Date.now();
    var activeSet = {};
    if (clientId) activeSet[clientId] = true;

    /* 1. Активные пиры из BroadcastChannel */
    var pKeys = Object.keys(peerMap);
    for (var i = 0; i < pKeys.length; i++) {
      if (now - peerMap[pKeys[i]] < LOCAL_PRESENCE_TTL_MS) {
        activeSet[pKeys[i]] = true;
      } else {
        delete peerMap[pKeys[i]];
      }
    }

    /* 2. Общая таблица открытых вкладок из localStorage (пишем только по таймеру/старту, чтобы не было storage-шторма) */
    var map = shouldWriteSelf ? touchLocalPresence(false) : readLocalPresence();
    var mKeys = Object.keys(map);
    for (var j = 0; j < mKeys.length; j++) {
      if (now - (Number(map[mKeys[j]]) || 0) < LOCAL_PRESENCE_TTL_MS) {
        activeSet[mKeys[j]] = true;
      }
    }

    var tabCount = Object.keys(activeSet).length;

    /* 3. Учитываем также подключенных учеников в локальном демо-сервере комнат */
    var roomOnline = 0;
    try {
      var mockKey = (window.KiberArena.RoomMock && window.KiberArena.RoomMock.STORAGE_KEY) || 'kiberarena_mock_rooms_v1';
      var rawRooms = localStorage.getItem(mockKey);
      if (rawRooms) {
        var store = JSON.parse(rawRooms);
        var rooms = (store && store.rooms) || {};
        var rCodes = Object.keys(rooms);
        for (var r = 0; r < rCodes.length; r++) {
          var rm = rooms[rCodes[r]];
          if (!rm || rm.status !== 'OPEN' || rm.expiresAt < now) continue;
          var pls = Array.isArray(rm.players) ? rm.players : [];
          for (var p = 0; p < pls.length; p++) {
            if (!pls[p].kicked && (now - (Number(pls[p].lastSeenAt) || 0)) < LOCAL_PRESENCE_TTL_MS) {
              roomOnline += 1;
            }
          }
        }
      }
    } catch (e) {}

    onlineCount = Math.max(1, tabCount, roomOnline);
    updateOnlineBadge();
  }

  function fetchWithTimeout(url, options, timeoutMs) {
    var ms = timeoutMs || window.KiberArena.CONFIG.LIVE_TIMEOUT_MS || 4000;
    if (typeof AbortController === 'undefined') {
      return fetch(url, options);
    }
    var ctrl = new AbortController();
    var timer = setTimeout(function () { ctrl.abort(); }, ms);
    var opts = Object.assign({}, options || {}, { signal: ctrl.signal });
    return fetch(url, opts).finally(function () {
      clearTimeout(timer);
    });
  }

  function pollRemote() {
    if (!isRemoteEnabled()) {
      if (channel) {
        try { channel.postMessage({ type: 'ping', clientId: clientId, ts: Date.now() }); } catch (e) {}
      }
      recomputeLocalPeers(true);
      return;
    }
    if (document.visibilityState !== 'visible') return;

    var baseUrl = String(window.KiberArena.CONFIG.LIVE_API_URL).trim();
    var sep = baseUrl.indexOf('?') === -1 ? '?' : '&';
    var url = baseUrl + sep + 'action=live&clientId=' + encodeURIComponent(clientId);

    fetchWithTimeout(url, { method: 'GET', cache: 'no-store' })
      .then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.json();
      })
      .then(function (data) {
        if (!data || typeof data !== 'object') return;
        if (typeof data.online === 'number' && data.online >= 1) {
          onlineCount = data.online;
          updateOnlineBadge();
        }
        if (Array.isArray(data.drops)) {
          var normalized = data.drops.map(function (item) {
            return {
              id: String(item.id),
              rarity: String(item.rarity || 'COMMON'),
              itemTitle: String(item.itemTitle || item.item_title || 'Награда'),
              studentName: String(item.studentName || item.student_name || 'Кибергерой'),
              caseName: String(item.caseName || item.case_name || 'Кейс'),
              iconKey: String(item.iconKey || item.icon_key || 'kiberon-small'),
              createdAt: Number(item.createdAt || item.created_at) || Date.now(),
              isLocalClass: Boolean(seenIds[item.id] && drops.some(function (x) { return x.id === item.id && x.isLocalClass; }))
            };
          });
          mergeDrops(normalized, true);
        }
      })
      .catch(function () {
        /* Бесшовный фоллбэк: тихо остаемся в автономном режиме без ошибок в консоли */
      });
  }

  function publishDrop(payload) {
    var settings = window.KiberArena.Storage.getSettings();
    var publicName = settings.anonymousLive ? 'Кибергерой' : sanitizeFirstWord(payload.studentName);

    var dropObj = {
      id: window.KiberArena.Storage.uid('drop'),
      rarity: payload.rarity || 'COMMON',
      itemTitle: String(payload.itemTitle || 'Приз').slice(0, 48),
      studentName: publicName,
      caseName: String(payload.caseName || 'Кейс').slice(0, 28),
      iconKey: payload.iconKey || 'kiberon-small',
      createdAt: Date.now(),
      isLocalClass: true
    };

    mergeDrops([dropObj], false);

    /* Синхронизация между вкладками одного ПК */
    if (channel) {
      try {
        channel.postMessage({
          type: 'drop',
          clientId: clientId,
          drop: Object.assign({}, dropObj, { isLocalClass: false })
        });
      } catch (e) {}
    }

    /* Отправка в Yandex Cloud Function, если URL настроен и не file:// */
    if (isRemoteEnabled()) {
      var baseUrl = String(window.KiberArena.CONFIG.LIVE_API_URL).trim();
      var sep = baseUrl.indexOf('?') === -1 ? '?' : '&';
      var url = baseUrl + sep + 'action=live-drop';
      fetchWithTimeout(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          rarity: dropObj.rarity,
          itemTitle: dropObj.itemTitle,
          studentName: dropObj.studentName,
          caseName: dropObj.caseName,
          iconKey: dropObj.iconKey
        })
      }).catch(function () {
        /* Тихий откат при недоступности сети */
      });
    }
  }

  function setFilter(filterName) {
    if (filterName !== 'all' && filterName !== 'top' && filterName !== 'class') return;
    activeFilter = filterName;
    var btns = document.querySelectorAll('[data-live-filter]');
    for (var i = 0; i < btns.length; i++) {
      btns[i].classList.toggle('active', btns[i].getAttribute('data-live-filter') === activeFilter);
    }
    render(null);
  }

  function init() {
    clientId = getOrCreateClientId();
    trackEl = document.getElementById('live-track');
    onlineEl = document.getElementById('live-online-count');

    var stored = loadLocalDrops();
    if (stored.length === 0) {
      stored = createSeedDrops();
    }
    for (var i = 0; i < stored.length; i++) {
      if (stored[i] && stored[i].id) {
        seenIds[stored[i].id] = true;
      }
    }
    drops = stored;
    render(null);
    updateOnlineBadge();

    /* Фильтры Все / Топ / Класс */
    var btns = document.querySelectorAll('[data-live-filter]');
    for (var j = 0; j < btns.length; j++) {
      btns[j].addEventListener('click', function () {
        setFilter(this.getAttribute('data-live-filter'));
      });
    }

    /* BroadcastChannel для реалтайма между локальными вкладками */
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        channel = new BroadcastChannel(CHANNEL_NAME);
        channel.onmessage = function (ev) {
          var msg = ev.data;
          if (!msg || msg.clientId === clientId) return;
          if (msg.type === 'ping') {
            peerMap[msg.clientId] = Date.now();
            try { channel.postMessage({ type: 'pong', clientId: clientId, ts: Date.now() }); } catch (e) {}
            recomputeLocalPeers(false);
          } else if (msg.type === 'pong') {
            peerMap[msg.clientId] = Date.now();
            recomputeLocalPeers(false);
          } else if (msg.type === 'bye') {
            delete peerMap[msg.clientId];
            recomputeLocalPeers(false);
          } else if (msg.type === 'drop' && msg.drop) {
            mergeDrops([msg.drop], true);
          }
        };
        channel.postMessage({ type: 'ping', clientId: clientId, ts: Date.now() });
      } catch (e) {
        channel = null;
      }
    }

    /* Fallback синхронизация через storage event (работает и без BroadcastChannel) */
    window.addEventListener('storage', function (ev) {
      if (ev.key === LIVE_STORAGE_KEY && ev.newValue) {
        try {
          var arr = JSON.parse(ev.newValue);
          if (Array.isArray(arr)) mergeDrops(arr, true);
        } catch (e) {}
      } else if (ev.key === LOCAL_PRESENCE_KEY || ev.key === 'kiberarena_mock_rooms_v1') {
        recomputeLocalPeers(false);
      }
    });

    window.addEventListener('pagehide', function () {
      touchLocalPresence(true);
      if (channel) {
        try { channel.postMessage({ type: 'bye', clientId: clientId }); } catch (e) {}
      }
    });

    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible') {
        pollRemote();
      }
    });

    pollRemote();
    var pollMs = window.KiberArena.CONFIG.LIVE_POLL_MS || 5000;
    pollTimer = setInterval(pollRemote, pollMs);
  }

  window.KiberArena.Live = {
    init: init,
    publishDrop: publishDrop,
    setFilter: setFilter,
    isRemoteEnabled: isRemoteEnabled,
    buildDropCardHtml: buildDropCardHtml
  };
})();
