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
  var seenIds = Object.create(null);
  var onlineCount = 1;
  var activeFilter = 'all'; /* 'all' | 'top' | 'class' */
  var pollTimer = null;
  var channel = null;
  var peerMap = {};
  var trackEl = null;
  var onlineEl = null;
  var viewport, prev, next, drag;
  var pendingReveals = new Set();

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

  var names = window.KiberArena.Profanity;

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

  // Только название и код. Имена, группа и заметки остаются в закрытом журнале.
  function recordContract(item, completion) {
    if (!completion || !completion.batch_id) return;
    mergeDrops([{ id: 'contract-' + completion.batch_id, createdAt: completion.created_at,
      itemTitle: item.title, caseName: item.id, contractCase: item.caseType,
      studentName: 'Сдан контракт', rarity: 'COMMON', isLocalClass: true }], false);
  }

  function mergeDrops(incoming, notifyNew) {
    var maxItems = window.KiberArena.CONFIG.LIVE_MAX_ITEMS || 40;
    var hasExternalNew = false;
    var newIdSet = Object.create(null);
    var promoted = false;

    for (var i = 0; i < incoming.length; i++) {
      var d = incoming[i];
      if (!d || !d.id) continue;
      if (!seenIds[d.id]) {
        seenIds[d.id] = d;
        newIdSet[d.id] = true;
        if (notifyNew && !d.isLocalClass) {
          hasExternalNew = true;
        }
        drops.push(names.cleanLiveDrop(d));
      } else if (d.isLocalClass) {
        var existing = seenIds[d.id];
        if (!existing.isLocalClass) {
          existing.isLocalClass = true;
          promoted = true;
        }
      }
    }

    if (!promoted && !Object.keys(newIdSet).length) return;
    drops.sort(function (a, b) {
      return (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0) || String(b.id).localeCompare(String(a.id));
    });
    if (drops.length > maxItems) {
      drops.length = maxItems;
    }

    seenIds = Object.create(null);
    drops.forEach(function (item) { seenIds[item.id] = item; });
    if (!promoted && !Object.keys(newIdSet).some(function (id) { return seenIds[id]; })) return;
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
    var reward = window.KiberArena.PRESETS.DEFAULT_CASES.find(function (c) { return c.id === drop.contractCase; });
    if (reward) visual = window.KiberArena.PRESETS.renderCaseVisual(reward, true);
    var geoClass = (rarity === 'MYTHIC' || rarity === 'LEGENDARY') ? 'drop-geo-bg is-diamond' : 'drop-geo-bg';

    return '<div class="live-card' + (isNew ? ' is-new' : '') + '" data-rarity="' + rarity + '">' +
      '<div class="live-card-visual">' +
        '<span class="' + geoClass + '" aria-hidden="true"></span>' +
        visual +
      '</div>' +
      '<div class="live-card-info">' +
        '<div class="live-card-title" title="' + escapeHtml(drop.itemTitle) + '">' + escapeHtml(drop.itemTitle) + '</div>' +
        '<div class="live-card-meta">' +
          '<span class="live-card-student">' + escapeHtml(drop.studentName) + '</span>' +
          '<span class="live-card-case">' + escapeHtml(drop.caseName || 'Кейс') + '</span>' +
        '</div>' +
      '</div>' +
    '</div>';
  }

  function updateArrows() {
    var limit = viewport.scrollWidth - viewport.clientWidth;
    var start = viewport.scrollLeft <= 1;
    var end = viewport.scrollLeft >= limit - 1;
    if (prev.disabled !== start) prev.disabled = start;
    if (next.disabled !== end) next.disabled = end;
  }

  function measureTrack() {
    var available = viewport.clientWidth + prev.offsetWidth + next.offsetWidth;
    var first = trackEl.firstElementChild;
    var last = trackEl.lastElementChild;
    // Ширина содержимого без стрелок, чтобы порог не зависел от их видимости.
    var scrollable = Boolean(first?.classList.contains('live-card') &&
      last.offsetLeft - first.offsetLeft + last.offsetWidth + 24 > available + 1);
    if (prev.hidden === scrollable) {
      prev.hidden = next.hidden = !scrollable;
      viewport.classList.toggle('can-drag', scrollable);
    }
    updateArrows();
  }

  function initScrolling() {
    viewport = trackEl.parentElement;
    prev = document.getElementById('live-prev');
    next = document.getElementById('live-next');
    function step(direction) {
      var card = trackEl.firstElementChild;
      var width = card.nextElementSibling ? card.nextElementSibling.offsetLeft - card.offsetLeft : card.offsetWidth;
      viewport.scrollBy({ left: direction * width,
        behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
    }
    prev.addEventListener('click', function () { step(-1); });
    next.addEventListener('click', function () { step(1); });
    viewport.addEventListener('scroll', updateArrows, { passive: true });
    viewport.addEventListener('dragstart', function (ev) { ev.preventDefault(); });
    viewport.addEventListener('pointerdown', function (ev) {
      if (prev.hidden || ev.pointerType !== 'mouse' || ev.button !== 0) return;
      viewport.setPointerCapture(ev.pointerId);
      drag = { id: ev.pointerId, x: ev.clientX, left: viewport.scrollLeft };
      viewport.classList.add('dragging');
    });
    viewport.addEventListener('pointermove', function (ev) {
      if (drag && drag.id === ev.pointerId) viewport.scrollLeft = drag.left + drag.x - ev.clientX;
    });
    viewport.addEventListener('lostpointercapture', function () {
      drag = null;
      viewport.classList.remove('dragging');
    });
    viewport.addEventListener('wheel', function (ev) {
      if (ev.ctrlKey || ev.shiftKey || ev.deltaX || !ev.deltaY || prev.hidden) return;
      if (ev.deltaY > 0 ? next.disabled : prev.disabled) return;
      ev.preventDefault();
      viewport.scrollLeft += ev.deltaY * (ev.deltaMode === 1 ? 18 : ev.deltaMode === 2 ? viewport.clientWidth : 1);
    }, { passive: false });
    if (window.ResizeObserver) {
      var observer = new ResizeObserver(measureTrack);
      observer.observe(viewport);
      observer.observe(trackEl);
    } else window.addEventListener('resize', measureTrack);
  }

  function render(newIdSet) {
    if (!trackEl) return;
    var topSet = window.KiberArena.CONFIG.TOP_RARITIES;
    var filtered = drops.filter(function (d) {
      if (activeFilter === 'top') return topSet.indexOf(d.rarity) !== -1;
      if (activeFilter === 'class') return Boolean(d.isLocalClass);
      return true;
    });

    var signature = JSON.stringify([activeFilter, filtered]);
    if (signature === lastRendered) return;
    lastRendered = signature;

    if (filtered.length === 0) {
      var emptyMsg = activeFilter === 'top' ? 'Пока нет редких наград' :
        activeFilter === 'class' ? 'Здесь появятся награды класса' : 'Здесь появятся награды и сданные контракты';
      trackEl.innerHTML = '<div class="live-empty">' + emptyMsg + '</div>';
      measureTrack();
      return;
    }

    // На старте показываем самый свежий дроп. При ручном просмотре удерживаем видимую карточку.
    var anchor = viewport.scrollLeft > 1 && Array.from(trackEl.children).find(function (card) {
      return card.offsetLeft + card.offsetWidth > viewport.scrollLeft;
    });
    var before = anchor && anchor.offsetLeft;
    var previous = new Map();
    Array.from(trackEl.children).forEach(function (card) { previous.set(card.dataset.dropId, card); });
    filtered.forEach(function (drop, index) {
      var card = previous.get(drop.id);
      if (!card) {
        var template = document.createElement('template');
        template.innerHTML = buildDropCardHtml(drop, Boolean(newIdSet && newIdSet[drop.id]));
        card = template.content.firstElementChild;
        card.dataset.dropId = drop.id;
      }
      previous.delete(drop.id);
      if (trackEl.children[index] !== card) trackEl.insertBefore(card, trackEl.children[index] || null);
    });
    previous.forEach(function (el) { el.remove(); });
    measureTrack();
    if (anchor && anchor.isConnected) {
      var shift = anchor.offsetLeft - before;
      viewport.scrollLeft += shift;
      if (drag) drag.left += shift;
    } else if (!anchor) viewport.scrollLeft = 0;
    updateArrows();
  }

  function updateOnlineBadge() {
    if (!onlineEl) return;
    var label = 'Онлайн: ' + Math.max(1, onlineCount);
    if (onlineEl.textContent !== label) onlineEl.textContent = label;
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

  var lastRendered = '';
  var inRoom = false;
  var failures = 0;
  var fetching = false;
  var heartbeatTimer;

  function nextDelay(base, errors) {
    var delay = errors ? [4000, 6000, 10000][Math.min(2, errors - 1)] : base;
    return delay + Math.floor(Math.random() * 1001) - 500;
  }

  async function request(url, method, body, background) {
    var cfg = window.KiberArena.CONFIG;
    var action = method === 'POST' && !background;
    var options = { method: method, cache: 'no-store' };
    if (method === 'POST') {
      options.headers = { 'Content-Type': 'application/json' };
      var id = Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-');
      options.body = JSON.stringify(Object.assign({ requestId: id }, body));
    }
    for (var attempt = 0; ; attempt++) {
      var ctrl = new AbortController();
      var timer = setTimeout(function () { ctrl.abort(); }, action ? cfg.ACTION_TIMEOUT_MS : cfg.LIVE_TIMEOUT_MS);
      try {
        var res = await fetch(url, Object.assign({ signal: ctrl.signal }, options));
        if (res.status >= 500) throw new Error('HTTP ' + res.status);
        var data;
        try { data = await res.json(); }
        catch (error) {
          if (res.ok) throw error;
          data = { ok: false };
        }
        if (!res.ok) data.ok = false;
        data._httpStatus = res.status;
        return data;
      } catch (error) {
        if (!action || attempt) throw error;
      } finally {
        clearTimeout(timer);
      }
      await new Promise(function (resolve) { setTimeout(resolve, 150 + Math.random() * 250); });
    }
  }

  window.KiberArena.Network = { request: request, nextDelay: nextDelay };

  // Сервер пишет тот же приз в комнату (rd-) и выборочно в общую ленту (ld-).
  // Ждём раскрытия приза и сохраняем только публичные поля, без повторного POST.
  function applyRoomDrops(records, serverTime, studentName) {
    var ready = [];
    var anonymous = window.KiberArena.Storage.getSettings().anonymousLive;
    records.slice(0, window.KiberArena.CONFIG.LIVE_MAX_ITEMS).forEach(function (item) {
      if (!item.dropId) return;
      var id = item.dropId.replace(/^rd-/, 'ld-');
      if (pendingReveals.has(id) || (seenIds[id] && seenIds[id].isLocalClass)) return;
      var drop = {
        id: id, createdAt: item.createdAt, rarity: item.rarity,
        iconKey: item.iconKey, itemTitle: item.itemTitle, caseName: item.caseName,
        studentName: anonymous ? names.replacement(id) : names.firstWord(item.displayName || studentName, id),
        isLocalClass: true
      };
      var delay = Math.min(4500, Number(item.revealAt) - (Number(serverTime) || Date.now()));
      if (delay > 0 && !seenIds[id]) {
        pendingReveals.add(id);
        setTimeout(function () {
          pendingReveals.delete(id);
          mergeDrops([drop], false);
        }, delay);
      } else ready.push(drop);
    });
    if (ready.length) mergeDrops(ready, false);
  }

  function applySnapshot(data) {
    if (!data) return;
    if (typeof data.online === 'number' && data.online >= 1) {
      onlineCount = data.online;
      updateOnlineBadge();
    }
    if (Array.isArray(data.drops)) {
      var normalized = data.drops.filter(function (item) {
        return item && item.id && !pendingReveals.has(item.id);
      }).map(function (item) {
        return {
          id: String(item.id),
          rarity: String(item.rarity || 'COMMON'),
          itemTitle: String(item.itemTitle || item.item_title || 'Награда'),
          studentName: String(item.studentName || item.student_name || ''),
          caseName: String(item.caseName || item.case_name || 'Кейс'),
          iconKey: String(item.iconKey || item.icon_key || 'kiberon-small'),
          createdAt: Number(item.createdAt || item.created_at) || Date.now(),
          isLocalClass: false
        };
      });
      mergeDrops(normalized, true);
    }
  }

  function setRoomActive(active) {
    if (inRoom === active) return;
    inRoom = active;
    failures = 0;
    clearTimeout(pollTimer);
    if (!active && trackEl) pollRemote();
  }

  async function pollRemote() {
    if (fetching || inRoom || document.hidden) return;
    clearTimeout(pollTimer);
    fetching = true;
    try {
      if (!isRemoteEnabled()) {
        recomputeLocalPeers(false);
        return;
      }
      var base = window.KiberArena.CONFIG.LIVE_API_URL;
      var data = await request(base + (base.includes('?') ? '&' : '?') + 'action=live', 'GET');
      if (!data.ok) throw new Error('LIVE');
      failures = 0;
      if (!inRoom) applySnapshot(data);
    } catch (error) {
      failures++;
    } finally {
      fetching = false;
      if (!inRoom && !document.hidden) {
        pollTimer = setTimeout(pollRemote, nextDelay(window.KiberArena.CONFIG.LIVE_POLL_MS, failures));
      }
    }
  }

  function heartbeat() {
    clearTimeout(heartbeatTimer);
    var cfg = window.KiberArena.CONFIG;
    if (isRemoteEnabled()) {
      var student = window.KiberArena.Room.getHeartbeat();
      var url = inRoom ? (cfg.ROOM_API_URL || cfg.LIVE_API_URL) : cfg.LIVE_API_URL;
      request(url + (url.includes('?') ? '&' : '?') + 'action=heartbeat', 'POST',
        Object.assign({ clientId: clientId }, student), true).catch(function () {});
    } else {
      recomputeLocalPeers(true);
    }
    heartbeatTimer = setTimeout(heartbeat, cfg.HEARTBEAT_MS);
  }

  function publishDrop(payload) {
    var settings = window.KiberArena.Storage.getSettings();
    var id = window.KiberArena.Storage.uid('drop');
    var publicName = settings.anonymousLive ? names.replacement(id) : names.firstWord(payload.studentName, id);

    var dropObj = {
      id: id,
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
          drop: dropObj
        });
      } catch (e) {}
    }

    /* Отправка в Yandex Cloud Function, если URL настроен и не file:// */
    if (isRemoteEnabled()) {
      var baseUrl = String(window.KiberArena.CONFIG.LIVE_API_URL).trim();
      var sep = baseUrl.indexOf('?') === -1 ? '?' : '&';
      var url = baseUrl + sep + 'action=live-drop';
      request(url, 'POST', {
        rarity: dropObj.rarity, itemTitle: dropObj.itemTitle, studentName: dropObj.studentName,
        caseName: dropObj.caseName, iconKey: dropObj.iconKey
      }).then(function (res) {
        if (!res.ok) throw new Error('LIVE');
      }).catch(function () {
        window.KiberArena.App.toast('Награда сохранена на этом устройстве. LIVE временно недоступна');
      });
    }
  }

  function setFilter(filterName) {
    if (filterName !== 'all' && filterName !== 'top' && filterName !== 'class') return;
    activeFilter = filterName;
    trackEl.parentElement.scrollLeft = 0;
    var btns = document.querySelectorAll('[data-live-filter]');
    for (var i = 0; i < btns.length; i++) {
      var selected = btns[i].getAttribute('data-live-filter') === activeFilter;
      btns[i].classList.toggle('active', selected);
      btns[i].setAttribute('aria-pressed', String(selected));
    }
    render(null);
  }

  function init() {
    clientId = getOrCreateClientId();
    trackEl = document.getElementById('live-track');
    onlineEl = document.getElementById('live-online-count');

    initScrolling();
    var stored = loadLocalDrops().filter(function (d) { return d && d.id && !/^seed-/.test(d.id); });
    for (var i = 0; i < stored.length; i++) {
      if (stored[i] && stored[i].id) {
        seenIds[stored[i].id] = stored[i];
      }
    }
    drops = stored.filter(function (d) { return d && d.id; }).map(names.cleanLiveDrop);
    setFilter('all');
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

    pollTimer = setTimeout(pollRemote, 0);
    heartbeatTimer = setTimeout(heartbeat, 200 + Math.random() * 1800);
  }

  window.KiberArena.Live = {
    applyRoomDrops: applyRoomDrops,
    applySnapshot: applySnapshot,
    setRoomActive: setRoomActive,
    init: init,
    publishDrop: publishDrop,
    recordContract: recordContract,
    setFilter: setFilter,
    isRemoteEnabled: isRemoteEnabled,
    buildDropCardHtml: buildDropCardHtml
  };
})();
