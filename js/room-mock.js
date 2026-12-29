/* KiberБАЗА | Арена - Локальный демо-сервер комнат (IndexedDB + BroadcastChannel)
   Полностью повторяет контракты backend/yandex-function/index.js для тестирования
   всех 3 ролей (Тьютор, Ученик, Проектор) в одном браузере до деплоя Yandex Cloud. */
(function () {
  'use strict';

  window.KiberArena = window.KiberArena || {};

  var STORAGE_KEY = 'kiberarena_mock_rooms_v1';
  var CHANNEL_NAME = 'kiberarena_mock_rooms';
  var ROOM_TTL_MS = 4 * 60 * 60 * 1000;
  var PLAYER_ONLINE_MS = 5 * 60 * 1000;
  var LIVE_ACTIVE_WINDOW_MS = 5 * 60 * 1000;
  var LIVE_MIN_ACTIVE_PLAYERS = 3;
  var REVEAL_DELAY_MS = 4500;
  var UPGRADE_MAP = { basic: 'gold', gold: 'boss', team: 'boss', boss: 'boss' };


  var channel = null;
  var listeners = [];
  var lastSeenRev = 0;

  function initTransport() {
    if (typeof BroadcastChannel !== 'undefined' && !channel) {
      try {
        channel = new BroadcastChannel(CHANNEL_NAME);
        channel.onmessage = function (ev) {
          var data = ev && ev.data;
          if (data && data.type === 'room-updated') {
            if (typeof data.rev === 'number') lastSeenRev = Math.max(lastSeenRev, data.rev);
            notifyListeners(data);
          }
        };
      } catch (e) {
        channel = null;
      }
    }

    window.addEventListener('storage', function (ev) {
      if (ev && ev.key === STORAGE_KEY && ev.newValue) {
        try {
          var parsed = JSON.parse(ev.newValue);
          var nextRev = Number(parsed && parsed.rev) || 0;
          if (nextRev > lastSeenRev) {
            lastSeenRev = nextRev;
            notifyListeners({ type: 'room-updated', roomCode: '', rev: nextRev, ts: Date.now() });
          }
        } catch (e) {}
      }
    });
  }

  function notifyListeners(evt) {
    for (var i = 0; i < listeners.length; i++) {
      try {
        listeners[i](evt);
      } catch (e) {}
    }
  }

  function broadcastUpdate(roomCode, rev) {
    var payload = { type: 'room-updated', roomCode: roomCode || '', rev: rev || 0, ts: Date.now() };
    if (channel) {
      try {
        channel.postMessage(payload);
      } catch (e) {}
    }
  }

  function readStore() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return { rev: 0, rooms: {} };
      var parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object' || !parsed.rooms || typeof parsed.rooms !== 'object') {
        return { rev: 0, rooms: {} };
      }
      if (typeof parsed.rev !== 'number') parsed.rev = 0;
      return parsed;
    } catch (e) {
      return { rev: 0, rooms: {} };
    }
  }

  function writeStore(store) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
      return true;
    } catch (e) {
      return false;
    }
  }

  function randomHex(bytesLen) {
    var len = bytesLen || 8;
    var out = '';
    if (window.crypto && window.crypto.getRandomValues) {
      var arr = new Uint8Array(len);
      window.crypto.getRandomValues(arr);
      for (var i = 0; i < arr.length; i++) {
        out += (arr[i] < 16 ? '0' : '') + arr[i].toString(16);
      }
      return out;
    }
    for (var j = 0; j < len; j++) {
      var b = Math.floor(Math.random() * 256);
      out += (b < 16 ? '0' : '') + b.toString(16);
    }
    return out;
  }

  function secureRandomFloat() {
    if (window.crypto && window.crypto.getRandomValues) {
      var arr = new Uint32Array(1);
      window.crypto.getRandomValues(arr);
      return arr[0] / 4294967296;
    }
    return Math.random();
  }

  var sanitizeDisplayName = window.KiberArena.Profanity.sanitizeDisplayName;

  var sanitizeFirstWord = window.KiberArena.Profanity.firstWord;

  function sanitizeRoomCode(raw) {
    var code = String(raw || '').replace(/\D/g, '').slice(0, 4);
    return code.length === 4 ? code : '';
  }

  function getCasesList() {
    if (window.KiberArena.PRESETS && Array.isArray(window.KiberArena.PRESETS.DEFAULT_CASES)) {
      return window.KiberArena.PRESETS.DEFAULT_CASES;
    }
    if (window.KiberArena.Storage && window.KiberArena.Storage.getCases) {
      return window.KiberArena.Storage.getCases();
    }
    return [];
  }

  function findCase(caseId) {
    var list = getCasesList();
    var target = String(caseId || '');
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === target) return list[i];
    }
    return null;
  }

  function rollCaseItem(caseObj, allowLegendary) {
    var items = caseObj.items || [];
    var weights = [];
    var total = 0;
    for (var i = 0; i < items.length; i++) {
      var rawW = Math.max(0, Number(items[i].weight) || 0);
      var w = (items[i].rarity === 'LEGENDARY' && !allowLegendary) ? 0 : rawW;
      weights.push(w);
      total += w;
    }
    if (total <= 0) {
      total = 0;
      for (var j = 0; j < items.length; j++) {
        var rw = Math.max(1, Number(items[j].weight) || 1);
        weights[j] = rw;
        total += rw;
      }
    }
    var roll = secureRandomFloat() * total;
    var acc = 0;
    for (var k = 0; k < items.length; k++) {
      acc += weights[k];
      if (roll < acc) return items[k];
    }
    return items[items.length - 1];
  }

  function publicRoom(room) {
    return {
      roomCode: room.roomCode,
      tutorName: room.tutorName,
      city: room.city || '',
      isPaused: Boolean(room.isPaused),
      legendaryLimit: Number(room.legendaryLimit) || 0,
      legendaryUsed: Number(room.legendaryUsed) || 0,
      legendaryRemaining: Math.max(0, (Number(room.legendaryLimit) || 0) - (Number(room.legendaryUsed) || 0)),
      status: room.status || 'OPEN',
      createdAt: room.createdAt,
      expiresAt: room.expiresAt
    };
  }

  function isRoomActive(room, now) {
    return Boolean(room && room.status === 'OPEN' && room.expiresAt >= now);
  }

  function getActivePlayers(room) {
    var list = Array.isArray(room.players) ? room.players : [];
    return list.filter(function (p) { return p && !p.kicked; });
  }

  function okResp(status, payload) {
    var out = Object.assign({ ok: true }, payload || {});
    out._httpStatus = status || 200;
    return out;
  }

  function errResp(status, message, extra) {
    var out = Object.assign({ ok: false, error: message || 'Ошибка' }, extra || {});
    out._httpStatus = status || 400;
    return out;
  }

  /* ==================== ОБРАБОТЧИКИ ВСЕХ МАРШРУТОВ ==================== */
  function handlePreview(store, params) {
    var roomCode = sanitizeRoomCode(params && params.roomCode);
    if (!roomCode) return { response: errResp(400, 'Введите 4-значный код комнаты') };
    var now = Date.now();
    var room = store.rooms[roomCode];
    if (!isRoomActive(room, now)) {
      return { response: errResp(404, 'Комната не найдена или уже закрыта') };
    }
    var players = getActivePlayers(room);
    var taken = {};
    for (var i = 0; i < players.length; i++) {
      taken[String(players[i].realName || '').toLowerCase()] = true;
    }
    var presetNames = Array.isArray(room.presetNames) ? room.presetNames : [];
    var freePresetNames = presetNames.filter(function (n) {
      return !taken[String(n || '').toLowerCase()];
    });
    return {
      response: okResp(200, {
        preview: {
          roomCode: room.roomCode,
          tutorName: room.tutorName,
          city: room.city || '',
          isPaused: Boolean(room.isPaused),
          presetNames: presetNames.map(function (n) { return sanitizeDisplayName(n); }),
          freePresetNames: freePresetNames.map(function (n) { return sanitizeDisplayName(n); }),
          playersCount: players.length
        }
      })
    };
  }

  function handleCreate(store, body) {
    var b = body || {};
    var tutorName = sanitizeDisplayName(b.tutorName, 'Тьютор');
    var city = sanitizeDisplayName(b.city || '', '');
    var rawNames = Array.isArray(b.presetNames) ? b.presetNames : [];
    var presetNames = [];
    var seen = {};
    for (var i = 0; i < rawNames.length; i++) {
      var clean = sanitizeDisplayName(rawNames[i], '');
      var low = clean.toLowerCase();
      if (clean && !seen[low]) {
        seen[low] = true;
        presetNames.push(clean);
        if (presetNames.length >= 100) break;
      }
    }

    var now = Date.now();
    var expiresAt = now + ROOM_TTL_MS;
    var roomCode = '';
    for (var attempt = 0; attempt < 20; attempt++) {
      var candidate = String(1000 + Math.floor(secureRandomFloat() * 9000));
      var existing = store.rooms[candidate];
      if (!existing || !isRoomActive(existing, now)) {
        roomCode = candidate;
        break;
      }
    }
    if (!roomCode) {
      return { response: errResp(503, 'Все выбранные коды заняты. Попробуй еще раз') };
    }

    var tutorToken = 'tt-' + randomHex(12);
    var room = {
      roomCode: roomCode,
      tutorToken: tutorToken,
      tutorName: tutorName,
      city: city,
      presetNames: presetNames,
      isPaused: false,
      legendaryLimit: 1,
      legendaryUsed: 0,
      status: 'OPEN',
      stage: { mode: 'lobby', updatedAt: now },
      lastLiveAt: 0,
      lastLiveLegendaryAt: 0,
      createdAt: now,
      expiresAt: expiresAt,
      players: [],
      grants: [],
      drops: []
    };

    store.rooms[roomCode] = room;
    return {
      changed: true,
      broadcast: true,
      roomCode: roomCode,
      response: okResp(201, {
        roomCode: roomCode,
        tutorToken: tutorToken,
        room: publicRoom(room)
      })
    };
  }

  function handleJoin(store, body) {
    var b = body || {};
    var roomCode = sanitizeRoomCode(b.roomCode);
    if (!roomCode) return { response: errResp(400, 'Укажи 4-значный код комнаты') };

    var now = Date.now();
    var room = store.rooms[roomCode];
    if (!isRoomActive(room, now)) {
      return { response: errResp(404, 'Комната не найдена или уже закрыта') };
    }

    var realName = sanitizeFirstWord(b.realName);
    var playerId = 'pl-' + now.toString(36) + '-' + randomHex(4);
    var playerToken = 'pt-' + randomHex(12);

    var player = {
      playerId: playerId,
      roomCode: roomCode,
      playerToken: playerToken,
      realName: realName,
      nickname: '',
      canSetNickname: false,
      kicked: false,
      joinedAt: now,
      lastSeenAt: now
    };
    room.players.push(player);

    return {
      changed: true,
      broadcast: true,
      roomCode: roomCode,
      response: okResp(201, {
        playerId: playerId,
        playerToken: playerToken,
        player: {
          playerId: playerId,
          realName: realName,
          nickname: '',
          displayName: realName,
          canSetNickname: false
        },
        room: publicRoom(room)
      })
    };
  }

  function roomTotals(room) {
    var rows = new Map();
    (room.archivedTotals || []).forEach(function (row) { rows.set(row.name, Object.assign({}, row)); });
    (room.drops || []).forEach(function (drop) {
      var name = drop.realName || drop.displayName;
      var row = rows.get(name) || { name: name, cases: 0, kiberons: 0 };
      row.cases++;
      row.kiberons += Number(drop.kiberons) || 0;
      rows.set(name, row);
    });
    return Array.from(rows.values()).sort(function (a, b) { return b.kiberons - a.kiberons || b.cases - a.cases; });
  }

  function handleState(store, params) {
    var qs = params || {};
    var roomCode = sanitizeRoomCode(qs.roomCode);
    var role = String(qs.role || '').toLowerCase();
    var token = String(qs.token || '').trim();

    if (!roomCode || (role !== 'student' && role !== 'tutor' && role !== 'projector')) {
      return { response: errResp(400, 'Некорректные параметры room-state') };
    }

    var now = Date.now();
    var room = store.rooms[roomCode];
    if (!isRoomActive(room, now)) {
      return { response: errResp(404, 'Комната закрыта', { closed: true }) };
    }

    if (role === 'student') {
      var me = null;
      for (var i = 0; i < room.players.length; i++) {
        if (room.players[i].playerToken === token) {
          me = room.players[i];
          break;
        }
      }
      if (!me) {
        return { response: errResp(401, 'Сессия ученика не найдена', { kicked: true }) };
      }
      if (me.kicked) {
        return { response: errResp(403, 'Тьютор удалил тебя из комнаты', { kicked: true }) };
      }

      var elapsedSeen = now - (me.lastSeenAt || 0);
      var wasOffline = elapsedSeen > PLAYER_ONLINE_MS;
      var shouldTouch = wasOffline || elapsedSeen >= 25000;
      if (shouldTouch) {
        me.lastSeenAt = now;
      }

      var pendingGrants = (room.grants || [])
        .filter(function (g) { return g.playerId === me.playerId && g.status === 'PENDING'; })
        .sort(function (a, b) { return a.createdAt - b.createdAt; });

      var myDrops = (room.drops || [])
        .filter(function (d) { return d.playerId === me.playerId; })
        .sort(function (a, b) { return b.createdAt - a.createdAt; })
        .slice(0, 40);

      return {
        changed: shouldTouch,
        broadcast: wasOffline,
        roomCode: roomCode,
        response: okResp(200, {
          serverTime: now,
          room: publicRoom(room),
          me: {
            playerId: me.playerId,
            realName: me.realName,
            nickname: me.nickname || '',
            displayName: me.nickname || me.realName,
            canSetNickname: Boolean(me.canSetNickname)
          },
          pendingGrants: pendingGrants,
          myDrops: myDrops,
          classDrops: room.drops.slice(0, 40).map(function (d) {
            return { dropId: d.dropId, caseId: d.caseId, itemId: d.itemId, rarity: d.rarity,
              displayName: sanitizeFirstWord(d.displayName, d.dropId), createdAt: d.createdAt, revealAt: d.revealAt };
          }),
          stage: room.stage || { mode: 'lobby' }
        })
      };
    }

    if (role === 'tutor') {
      if (!token || token !== room.tutorToken) {
        return { response: errResp(403, 'Неверный токен тьютора') };
      }

      var activePlayers = getActivePlayers(room).sort(function (a, b) { return a.joinedAt - b.joinedAt; });
      var pendingCountMap = {};
      var grantsList = room.grants || [];
      for (var g = 0; g < grantsList.length; g++) {
        if (grantsList[g].status === 'PENDING') {
          pendingCountMap[grantsList[g].playerId] = (pendingCountMap[grantsList[g].playerId] || 0) + 1;
        }
      }

      var activeCount120 = 0;
      var playersDto = activePlayers.map(function (p) {
        var online = (now - (p.lastSeenAt || 0)) <= PLAYER_ONLINE_MS;
        if ((now - (p.lastSeenAt || 0)) <= LIVE_ACTIVE_WINDOW_MS) activeCount120++;
        return {
          playerId: p.playerId,
          realName: p.realName,
          nickname: p.nickname || '',
          displayName: p.nickname ? (p.nickname + ' (' + p.realName + ')') : p.realName,
          shortDisplayName: p.nickname || p.realName,
          canSetNickname: Boolean(p.canSetNickname),
          online: online,
          pendingCount: pendingCountMap[p.playerId] || 0
        };
      });

      var drops = (room.drops || [])
        .slice()
        .sort(function (a, b) { return b.createdAt - a.createdAt; })
        .slice(0, 120);

      return {
        response: okResp(200, {
          serverTime: now,
          room: publicRoom(room),
          players: playersDto,
          drops: drops,
          summary: roomTotals(room),
          activeCount: activeCount120,
          liveEligible: activeCount120 >= LIVE_MIN_ACTIVE_PLAYERS,
          stage: room.stage || { mode: 'lobby' }
        })
      };
    }

    /* role === 'projector' */
    var projPlayers = getActivePlayers(room)
      .sort(function (a, b) { return a.joinedAt - b.joinedAt; })
      .map(function (p) {
        return {
          playerId: p.playerId,
          displayName: p.nickname || p.realName,
          realName: p.realName,
          online: (now - (p.lastSeenAt || 0)) <= PLAYER_ONLINE_MS
        };
      });

    var recentDrops = (room.drops || [])
      .slice()
      .sort(function (a, b) { return b.createdAt - a.createdAt; })
      .slice(0, 30);

    return {
      response: okResp(200, {
        serverTime: now,
        room: publicRoom(room),
        players: projPlayers,
        recentDrops: recentDrops,
        stage: room.stage || { mode: 'lobby' }
      })
    };
  }

  function handleGrant(store, body, grantAll) {
    var b = body || {};
    var roomCode = sanitizeRoomCode(b.roomCode);
    var tutorToken = String(b.tutorToken || '').trim();
    var caseObj = findCase(b.caseId);
    if (!roomCode || !tutorToken || !caseObj) {
      return { response: errResp(400, 'Некорректные параметры выдачи кейса') };
    }

    var now = Date.now();
    var room = store.rooms[roomCode];
    if (!isRoomActive(room, now)) return { response: errResp(404, 'Комната не найдена') };
    if (room.tutorToken !== tutorToken) return { response: errResp(403, 'Нет доступа тьютора') };

    var players = getActivePlayers(room);
    var targets = grantAll
      ? players
      : players.filter(function (p) { return p.playerId === String(b.playerId || ''); });

    if (targets.length === 0) {
      return { response: errResp(404, 'Ученики для выдачи не найдены') };
    }

    var createdGrants = [];
    for (var i = 0; i < targets.length; i++) {
      var grantId = 'gr-' + now.toString(36) + '-' + randomHex(4);
      var grant = {
        grantId: grantId,
        roomCode: roomCode,
        playerId: targets[i].playerId,
        caseId: caseObj.id,
        status: 'PENDING',
        createdAt: now,
        openedAt: 0
      };
      room.grants.push(grant);
      createdGrants.push({ grantId: grantId, playerId: targets[i].playerId, caseId: caseObj.id });
    }

    return {
      changed: true,
      broadcast: true,
      roomCode: roomCode,
      response: okResp(201, { count: createdGrants.length, grants: createdGrants })
    };
  }

  function handleOpenCase(store, body) {
    var b = body || {};
    var roomCode = sanitizeRoomCode(b.roomCode);
    var playerToken = String(b.playerToken || '').trim();
    var grantId = String(b.grantId || '').trim();
    if (!roomCode || !playerToken || !grantId) {
      return { response: errResp(400, 'Некорректные параметры открытия кейса') };
    }

    var now = Date.now();
    var room = store.rooms[roomCode];
    if (!isRoomActive(room, now)) {
      return { response: errResp(404, 'Комната не найдена или закрыта') };
    }
    if (room.isPaused) {
      return { response: errResp(423, 'Урок на паузе - внимание на тьютора') };
    }

    var player = null;
    for (var i = 0; i < room.players.length; i++) {
      if (room.players[i].playerToken === playerToken) {
        player = room.players[i];
        break;
      }
    }
    if (!player) return { response: errResp(401, 'Неверная сессия ученика') };
    if (player.kicked) return { response: errResp(403, 'Ученик исключен из комнаты') };

    var grant = null;
    for (var j = 0; j < room.grants.length; j++) {
      if (room.grants[j].grantId === grantId) {
        grant = room.grants[j];
        break;
      }
    }
    if (!grant) return { response: errResp(404, 'Грант не найден') };
    if (grant.roomCode !== roomCode || grant.playerId !== player.playerId) {
      return { response: errResp(403, 'Чужой грант') };
    }
    if (grant.status !== 'PENDING') {
      return { response: errResp(409, 'Этот кейс уже открыт') };
    }

    var caseObj = findCase(grant.caseId);
    if (!caseObj) return { response: errResp(400, 'Неизвестный тип кейса') };

    var allowLegendary = (Number(room.legendaryUsed) || 0) < (Number(room.legendaryLimit) || 0);
    var winningItem = rollCaseItem(caseObj, allowLegendary);
    var revealAt = now + REVEAL_DELAY_MS;
    var dropId = 'rd-' + grantId;
    var displayName = sanitizeDisplayName(player.nickname || player.realName);
    var unlocksNick = winningItem.title === 'Свой ник на Арене';
    var isReroll = winningItem.title === 'Реролл';
    var isUpgrade = winningItem.title === 'Апгрейд кейса';

    grant.status = 'OPENED';
    grant.openedAt = now;
    player.lastSeenAt = now;
    if (unlocksNick) player.canSetNickname = true;
    if (winningItem.rarity === 'LEGENDARY') {
      room.legendaryUsed = (Number(room.legendaryUsed) || 0) + 1;
    }

    /* Автоматическая выдача повторного кейса при Реролле или кейса выше при Апгрейде */
    var bonusGrant = null;
    if (isReroll || isUpgrade) {
      var nextCaseId = isReroll ? caseObj.id : (UPGRADE_MAP[caseObj.id] || 'gold');
      var bonusGrantId = 'gr-' + now.toString(36) + '-' + randomHex(4);
      room.grants.push({
        grantId: bonusGrantId,
        roomCode: roomCode,
        playerId: player.playerId,
        caseId: nextCaseId,
        status: 'PENDING',
        createdAt: now + 1,
        openedAt: 0,
        reason: isReroll ? 'reroll' : 'upgrade'
      });
      bonusGrant = {
        grantId: bonusGrantId,
        caseId: nextCaseId,
        reason: isReroll ? 'reroll' : 'upgrade'
      };
    }

    var dropRecord = {
      dropId: dropId,
      roomCode: roomCode,
      playerId: player.playerId,
      grantId: grantId,
      caseId: caseObj.id,
      caseName: caseObj.shortName || caseObj.name,
      itemId: winningItem.id,
      itemTitle: winningItem.title,
      itemDesc: winningItem.description || '',
      rarity: winningItem.rarity,
      kiberons: Number(winningItem.kiberons) || 0,
      iconKey: winningItem.iconKey,
      image: winningItem.image || '',
      displayName: displayName,
      realName: sanitizeDisplayName(player.realName),
      claimed: Boolean(bonusGrant),
      createdAt: now,
      revealAt: revealAt
    };

    room.drops.unshift(dropRecord);
    if (room.drops.length > 200) {
      room.archivedTotals = roomTotals({ archivedTotals: room.archivedTotals, drops: room.drops.splice(200) });
    }

    return {
      changed: true,
      broadcast: true,
      roomCode: roomCode,
      response: okResp(200, {
        caseId: caseObj.id,
        winningItemId: winningItem.id,
        revealAt: revealAt,
        canSetNickname: Boolean(player.canSetNickname),
        unlockedNicknameNow: unlocksNick,
        bonusGrant: bonusGrant,
        drop: dropRecord
      })
    };
  }

  function handleSetNick(store, body) {
    var b = body || {};
    var roomCode = sanitizeRoomCode(b.roomCode);
    var playerToken = String(b.playerToken || '').trim();
    var nickname = sanitizeDisplayName(b.nickname, '');
    if (!roomCode || !playerToken || !nickname) {
      return { response: errResp(400, 'Укажи корректный игровой ник (до 20 символов)') };
    }

    var room = store.rooms[roomCode];
    if (!room || room.status !== 'OPEN') return { response: errResp(404, 'Комната не найдена') };

    var pl = null;
    for (var i = 0; i < room.players.length; i++) {
      if (room.players[i].playerToken === playerToken) {
        pl = room.players[i];
        break;
      }
    }
    if (!pl) return { response: errResp(401, 'Сессия не найдена') };
    if (pl.kicked) return { response: errResp(403, 'Ученик исключен') };
    if (!pl.canSetNickname) {
      return { response: errResp(403, 'Смена ника открывается после выпадения приза «Свой ник на Арене»') };
    }

    pl.nickname = nickname;
    pl.lastSeenAt = Date.now();
    return {
      changed: true,
      broadcast: true,
      roomCode: roomCode,
      response: okResp(200, { nickname: nickname })
    };
  }

  function handleClaim(store, body) {
    var b = body || {};
    var roomCode = sanitizeRoomCode(b.roomCode);
    var tutorToken = String(b.tutorToken || '').trim();
    var dropId = String(b.dropId || '').trim();
    var claimed = Boolean(b.claimed);
    if (!roomCode || !tutorToken || !dropId) {
      return { response: errResp(400, 'Некорректные параметры') };
    }

    var room = store.rooms[roomCode];
    if (!room || room.tutorToken !== tutorToken) {
      return { response: errResp(403, 'Нет доступа тьютора') };
    }

    for (var i = 0; i < room.drops.length; i++) {
      if (room.drops[i].dropId === dropId) {
        room.drops[i].claimed = claimed;
        break;
      }
    }

    return {
      changed: true,
      broadcast: true,
      roomCode: roomCode,
      response: okResp(200, { dropId: dropId, claimed: claimed })
    };
  }

  function handleControl(store, body) {
    var b = body || {};
    var roomCode = sanitizeRoomCode(b.roomCode);
    var tutorToken = String(b.tutorToken || '').trim();
    var command = String(b.command || '').trim();
    var payload = b.payload || {};
    if (!roomCode || !tutorToken || !command) {
      return { response: errResp(400, 'Некорректная команда управления') };
    }

    var room = store.rooms[roomCode];
    if (!room || room.tutorToken !== tutorToken) {
      return { response: errResp(403, 'Нет доступа тьютора') };
    }

    if (command === 'pause') {
      room.isPaused = Boolean(payload.isPaused);
      return {
        changed: true,
        broadcast: true,
        roomCode: roomCode,
        response: okResp(200, { isPaused: room.isPaused })
      };
    }

    if (command === 'rename-player') {
      var rPid = String(payload.playerId || '').trim();
      var rName = sanitizeDisplayName(payload.realName, '');
      if (!rPid || !rName) return { response: errResp(400, 'Укажи новое имя') };
      for (var i = 0; i < room.players.length; i++) {
        if (room.players[i].playerId === rPid) {
          room.players[i].realName = rName;
          break;
        }
      }
      return {
        changed: true,
        broadcast: true,
        roomCode: roomCode,
        response: okResp(200, { playerId: rPid, realName: rName })
      };
    }

    if (command === 'kick-player') {
      var kPid = String(payload.playerId || '').trim();
      if (!kPid) return { response: errResp(400, 'Не указан playerId') };
      for (var j = 0; j < room.players.length; j++) {
        if (room.players[j].playerId === kPid) {
          room.players[j].kicked = true;
          break;
        }
      }
      return {
        changed: true,
        broadcast: true,
        roomCode: roomCode,
        response: okResp(200, { playerId: kPid })
      };
    }

    if (command === 'reset-legendary') {
      if (typeof payload.legendaryLimit === 'number') {
        room.legendaryLimit = Math.max(0, Math.min(20, Math.floor(payload.legendaryLimit)));
      }
      room.legendaryUsed = 0;
      return {
        changed: true,
        broadcast: true,
        roomCode: roomCode,
        response: okResp(200, { legendaryLimit: room.legendaryLimit, legendaryUsed: 0 })
      };
    }

    if (command === 'sync-stage') {
      room.stage = window.KiberArena.Profanity.cleanRoomView({
        stage: Object.assign({}, payload || {}, { updatedAt: Date.now() })
      }).stage;
      return {
        changed: true,
        broadcast: true,
        roomCode: roomCode,
        response: okResp(200, {})
      };
    }

    if (command === 'close') {
      room.status = 'CLOSED';
      return {
        changed: true,
        broadcast: true,
        roomCode: roomCode,
        response: okResp(200, { closed: true })
      };
    }

    return { response: errResp(400, 'Неизвестная команда: ' + command) };
  }

  // Вкладки file:// могут читать устаревшие копии localStorage даже под Web Lock.
  // В IndexedDB чтение, проверка и запись комнаты составляют одну транзакцию.
  var database;
  function openDatabase() {
    if (!database) database = new Promise(function (resolve) {
      var req;
      try { req = indexedDB.open('kiberarena-local', 1); }
      catch (error) { resolve(null); return; }
      req.onupgradeneeded = function () { req.result.createObjectStore('state'); };
      req.onerror = function () { resolve(null); };
      req.onsuccess = function () {
        req.result.onversionchange = function () { req.result.close(); database = null; };
        resolve(req.result);
      };
    });
    return database;
  }

  async function handle(action, method, payload) {
    var db = await openDatabase();
    if (!db) {
      function fallback() {
        var store = readStore();
        return processAction(store, action, payload, function (roomCode) {
          if (!writeStore(store)) return false;
          if (roomCode !== null) broadcastUpdate(roomCode, store.rev);
          return true;
        });
      }
      return navigator.locks ? navigator.locks.request('kiberarena-local-room', fallback) : fallback();
    }
    return new Promise(function (resolve, reject) {
      var tx = db.transaction('state', 'readwrite');
      var table = tx.objectStore('state');
      var request = table.get(STORAGE_KEY);
      var result, store, dirty = false, notifyRoom = null;
      request.onsuccess = function () {
        // При первом запуске переносим прежнюю комнату вместе с журналом приёмки.
        store = request.result || readStore();
        try {
          result = processAction(store, action, payload, function (roomCode) {
            table.put(store, STORAGE_KEY);
            dirty = true;
            notifyRoom = roomCode;
            return true;
          });
        } catch (error) {
          tx.abort();
          reject(error);
        }
      };
      tx.oncomplete = function () {
        // Совместимость с индикатором онлайна и событиями storage в старых вкладках.
        if (dirty) writeStore(store);
        if (notifyRoom !== null) broadcastUpdate(notifyRoom, store.rev);
        resolve(result);
      };
      tx.onabort = function () { resolve(errResp(507, 'Не удалось сохранить комнату в браузере')); };
    });
  }

  function processAction(store, action, payload, commit) {
    var act = String(action || '').trim().toLowerCase();
    var outcome = null;

    if (act === 'contracts-history' || act === 'contract-complete') {
      if (!window.KiberArena.Room.isLocalDemoEnabled() || !window.KiberArena.ContractsMock) return errResp(404, 'Локальная приёмка отключена');
      outcome = window.KiberArena.ContractsMock.handle(store, act, payload, function (roomCode, playerId, caseId) {
        return handleGrant(store, { roomCode: roomCode, tutorToken: store.rooms[roomCode]?.tutorToken, playerId: playerId, caseId: caseId }, false).response;
      });
    }
    else if (act === 'room-preview') outcome = handlePreview(store, payload);
    else if (act === 'room-create') outcome = handleCreate(store, payload);
    else if (act === 'room-join') outcome = handleJoin(store, payload);
    else if (act === 'room-state') outcome = handleState(store, payload);
    else if (act === 'room-grant') outcome = handleGrant(store, payload, false);
    else if (act === 'room-grant-all') outcome = handleGrant(store, payload, true);
    else if (act === 'room-open-case') outcome = handleOpenCase(store, payload);
    else if (act === 'room-set-nick') outcome = handleSetNick(store, payload);
    else if (act === 'room-claim') outcome = handleClaim(store, payload);
    else if (act === 'room-control') outcome = handleControl(store, payload);
    else outcome = { response: errResp(404, 'Unknown mock action: ' + act) };

    if (outcome && outcome.changed) {
      if (outcome.broadcast) {
        store.rev = (Number(store.rev) || 0) + 1;
        lastSeenRev = Math.max(lastSeenRev, store.rev);
      }
      if (!commit(outcome.broadcast ? outcome.roomCode || '' : null)) {
        return errResp(507, 'Нет места для данных комнаты. Проверь хранилище браузера');
      }
    }

    if (act === 'room-state' && outcome.response.ok) {
      var view = window.KiberArena.Profanity.cleanRoomView(outcome.response);
      var json = JSON.stringify(view, function (k, v) { return k === 'serverTime' ? undefined : v; });
      var hash = 2166136261;
      for (var i = 0; i < json.length; i++) hash = Math.imul(hash ^ json.charCodeAt(i), 16777619);
      view.rev = json.length + '-' + (hash >>> 0).toString(36);
      if (payload.sinceRev === view.rev) return okResp(200, { unchanged: true, rev: view.rev, serverTime: view.serverTime });
    }
    return outcome ? outcome.response : errResp(500, 'Mock error');
  }

  function subscribe(fn) {
    if (typeof fn === 'function') {
      listeners.push(fn);
    }
  }

  initTransport();

  window.KiberArena.RoomMock = {
    handle: handle,
    subscribe: subscribe,
    STORAGE_KEY: STORAGE_KEY,
    CHANNEL_NAME: CHANNEL_NAME
  };
})();
