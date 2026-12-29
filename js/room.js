/* KiberБАЗА | Арена - Мультиплеерный модуль «Комната урока» (Вход, Ученик, Тьютор, Проектор) */
(function () {
  'use strict';

  window.KiberArena = window.KiberArena || {};

  var KEYS = {
    TUTOR_PROFILE: 'kiberarena_tutor_profile_v1',
    TUTOR_SESSION: 'kiberarena_tutor_room_v1',
    STUDENT_SESSION: 'kiberarena_student_room_v1',
    STUDENT_LAST_NAME: 'kiberarena_student_last_name_v1'
  };

  var currentMode = 'local'; /* 'local' | 'entry' | 'student' | 'tutor' | 'projector' */
  var pollTimer = null;
  var pollInFlight = false;
  var reconnecting = false;
  var useRoomRoster = true;

  /* Состояние ролей */
  var tutorProfile = { name: '', city: '' };
  var tutorSession = null; /* { roomCode, tutorToken } */
  var tutorState = null;

  var studentSession = null; /* { roomCode, playerId, playerToken, realName } */
  var studentState = null;
  var openingGrantId = '';
  var lastPendingCount = 0;

  var projectorCode = '';
  var projectorState = null;
  var spotlightShownIds = {};
  var spotlightQueue = [];
  var spotlightTimer = null;
  var projectorConfettiRaf = null;


  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function readJson(key, fallback) {
    try {
      var raw = localStorage.getItem(key);
      if (!raw) return fallback;
      return JSON.parse(raw);
    } catch (e) {
      return fallback;
    }
  }

  function writeJson(key, val) {
    try {
      if (val === null || val === undefined) {
        localStorage.removeItem(key);
      } else {
        localStorage.setItem(key, JSON.stringify(val));
      }
    } catch (e) {}
  }

  /* Активная сессия вкладки хранится в sessionStorage, чтобы Тьютор, Ученики и Проектор
     работали параллельно в одном окне браузера без перезатирания токенов */
  function readSessionJson(key, fallback) {
    try {
      var raw = sessionStorage.getItem(key);
      if (!raw) return fallback;
      return JSON.parse(raw);
    } catch (e) {
      return fallback;
    }
  }

  function writeSessionJson(key, val) {
    try {
      if (val === null || val === undefined) {
        sessionStorage.removeItem(key);
      } else {
        sessionStorage.setItem(key, JSON.stringify(val));
      }
    } catch (e) {}
  }

  function getApiBase() {
    var cfg = window.KiberArena.CONFIG || {};
    var raw = String(cfg.ROOM_API_URL || cfg.LIVE_API_URL || '').trim();
    return raw;
  }

  function isRoomApiEnabled() {
    if (window.location && window.location.protocol === 'file:') return false;
    var url = getApiBase();
    if (!url || url.indexOf('[') !== -1 || url.indexOf(']') !== -1) return false;
    return /^https?:\/\//i.test(url);
  }

  function isLocalDemoEnabled() {
    if (isRoomApiEnabled()) return false;
    var cfg = window.KiberArena.CONFIG || {};
    return Boolean(cfg.ENABLE_LOCAL_ROOM_DEMO && window.KiberArena.RoomMock);
  }

  function isMultiplayerAvailable() {
    return isRoomApiEnabled() || isLocalDemoEnabled();
  }

  function buildPageUrl(queryString) {
    var base = String(window.location.href || '').split('?')[0].split('#')[0];
    return base + (queryString || '');
  }

  function buildApiUrl(action, params) {
    var base = getApiBase();
    var sep = base.indexOf('?') === -1 ? '?' : '&';
    var q = ['action=' + encodeURIComponent(action)];
    if (params) {
      var keys = Object.keys(params);
      for (var i = 0; i < keys.length; i++) {
        var v = params[keys[i]];
        if (v !== undefined && v !== null && v !== '') {
          q.push(encodeURIComponent(keys[i]) + '=' + encodeURIComponent(String(v)));
        }
      }
    }
    return base + sep + q.join('&');
  }

  var signatures = new Map();
  var pollGeneration = 0;
  var failures = 0;
  var refreshPending = false;
  var revision = 0;
  var lastRev = '';
  var pendingTutor = new Set();
  var names = window.KiberArena.Profanity;
  var catalog = new Map();
  window.KiberArena.PRESETS.DEFAULT_CASES.forEach(function (c) {
    c.items.forEach(function (it) {
      catalog.set(c.id + '/' + it.id, {
        itemTitle: it.title, itemDesc: it.description, image: it.image,
        iconKey: it.iconKey, caseName: c.shortName || c.name
      });
    });
  });

  function changed(key, value) {
    var next = JSON.stringify(value);
    if (signatures.get(key) === next) return false;
    signatures.set(key, next);
    return true;
  }

  // Сохраняем узлы кнопок и фокус при добавлении строк и обновлении счетчиков.
  function renderRows(parent, items, key, build, patch) {
    var old = new Map();
    Array.from(parent.children).forEach(function (node) { old.set(node.dataset.row, node); });
    items.forEach(function (item, i) {
      var id = item[key];
      var node = old.get(id);
      var signature = JSON.stringify(item);
      if (!node || node.rowSignature !== signature) {
        var template = document.createElement('template');
        template.innerHTML = build(item);
        var next = template.content.firstElementChild;
        if (node && patch) patch(node, next);
        else {
          if (node) node.replaceWith(next);
          node = next;
          node.dataset.row = id;
        }
        node.rowSignature = signature;
      }
      old.delete(id);
      if (parent.children[i] !== node) parent.insertBefore(node, parent.children[i] || null);
    });
    old.forEach(function (node) { node.remove(); });
  }

  function busy(button, value) {
    if (!button) return;
    button.disabled = value;
    if (value) button.setAttribute('aria-busy', 'true');
    else button.removeAttribute('aria-busy');
  }

  function apiFetch(action, method, params) {
    var url = buildApiUrl(action, method === 'GET' ? params : null);
    return window.KiberArena.Network.request(url, method, params);
  }

  /* Единая транспортная обертка: реальный Yandex Cloud или локальный RoomMock */
  function apiRequest(action, method, bodyOrParams) {
    if (isRoomApiEnabled()) {
      return apiFetch(action, method, bodyOrParams);
    }
    if (isLocalDemoEnabled()) {
      return window.KiberArena.RoomMock.handle(action, method, bodyOrParams);
    }
    return Promise.reject(new Error('Онлайн-API комнат отключен'));
  }

  function getUrlParams() {
    var res = {};
    try {
      var sp = new URLSearchParams(window.location.search || '');
      res.role = String(sp.get('role') || '').toLowerCase();
      res.room = String(sp.get('room') || '').replace(/\D/g, '').slice(0, 4);
    } catch (e) {}
    return res;
  }

  function setUrlRole(role, room) {
    if (!window.history || !window.history.replaceState) return;
    if (window.location.protocol === 'file:') return;
    try {
      var url = new URL(window.location.href);
      if (role) url.searchParams.set('role', role);
      else url.searchParams.delete('role');
      if (room) url.searchParams.set('room', room);
      else url.searchParams.delete('room');
      window.history.replaceState({}, '', url.toString());
    } catch (e) {}
  }

  function getJoinUrl(roomCode) {
    try {
      var url = new URL(window.location.href);
      url.search = '';
      url.hash = '';
      if (roomCode) url.searchParams.set('room', roomCode);
      return url.toString();
    } catch (e) {
      return window.location.origin + window.location.pathname + (roomCode ? ('?room=' + roomCode) : '');
    }
  }

  function setReconnectBadge(show) {
    if (reconnecting === Boolean(show)) return;
    reconnecting = Boolean(show);
    var els = document.querySelectorAll('.room-reconnect-pill');
    for (var i = 0; i < els.length; i++) {
      els[i].hidden = !reconnecting;
    }
  }

  function toast(msg) {
    if (window.KiberArena.App && window.KiberArena.App.toast) {
      window.KiberArena.App.toast(msg);
    }
  }

  function formatTime(ts) {
    var d = new Date(ts || Date.now());
    var hh = d.getHours();
    var mm = d.getMinutes();
    return (hh < 10 ? '0' : '') + hh + ':' + (mm < 10 ? '0' : '') + mm;
  }


  /* ==================== ПЕРЕКЛЮЧЕНИЕ ОБОЛОЧЕК РОЛЕЙ ==================== */
  function setShellVisibility(mode) {
    lastRev = '';
    currentMode = mode;
    window.KiberArena.Contracts.setRole(mode);
    signatures.clear();
    syncLive();
    document.body.setAttribute('data-arena-mode', mode);

    var entryShell = document.getElementById('entry-shell');
    var studentShell = document.getElementById('student-shell');
    var projectorShell = document.getElementById('projector-shell');
    var mainHeader = document.querySelector('.portal-header');
    var statsStrip = document.querySelector('.stats-strip');
    var arenaMain = document.querySelector('.arena-main');
    var tutorBar = document.getElementById('tutor-room-bar');
    var classroomTabBtns = document.querySelectorAll('[data-tab="classroom"]');

    if (entryShell) entryShell.hidden = mode !== 'entry';
    if (studentShell) studentShell.hidden = mode !== 'student';
    if (projectorShell) projectorShell.hidden = mode !== 'projector';

    var showCore = (mode === 'local' || mode === 'tutor');
    if (mainHeader) mainHeader.hidden = !showCore;
    if (statsStrip) statsStrip.hidden = !showCore;
    if (arenaMain) arenaMain.hidden = !showCore;
    if (tutorBar) tutorBar.hidden = (mode !== 'tutor');
    document.getElementById('btn-local-leave').hidden = mode !== 'local' || !isMultiplayerAvailable();

    for (var i = 0; i < classroomTabBtns.length; i++) {
      classroomTabBtns[i].hidden = (mode !== 'tutor');
    }

    /* В режиме ученика витрина кейсов переводится в просмотр, при возврате - снова интерактивна */
    if (window.KiberArena.Cases && window.KiberArena.Cases.setViewOnlyMode) {
      window.KiberArena.Cases.setViewOnlyMode(mode === 'student');
    }

    if (mode === 'student') {
      mountSharedCasesIntoStudent();
    } else if (showCore) {
      restoreSharedCasesToCore();
    }

    if (mode !== 'local' && mode !== 'tutor') {
      if (window.KiberArena.Tour && window.KiberArena.Tour.isActive && window.KiberArena.Tour.isActive()) {
        window.KiberArena.Tour.finish(true);
      }
    }
  }

  /* Переиспользуем существующий #panel-cases в экране ученика без дублирования верстки и рулетки */
  function mountSharedCasesIntoStudent() {
    var casesPanel = document.getElementById('panel-cases');
    var mountPoint = document.getElementById('student-cases-mount');
    if (casesPanel && mountPoint && casesPanel.parentNode !== mountPoint) {
      casesPanel.classList.add('active');
      mountPoint.appendChild(casesPanel);
    }
  }

  function restoreSharedCasesToCore() {
    var casesPanel = document.getElementById('panel-cases');
    var arenaMain = document.querySelector('.arena-main');
    if (casesPanel && arenaMain && casesPanel.parentNode !== arenaMain) {
      arenaMain.appendChild(casesPanel);
    }
  }

  /* ==================== ПОСЛЕДОВАТЕЛЬНЫЙ УСТОЙЧИВЫЙ ПОЛИНГ ==================== */
  function syncLive() {
    window.KiberArena.Live.setRoomActive(isRoomApiEnabled() && Boolean(
      currentMode === 'student' && studentSession || currentMode === 'tutor' && tutorSession ||
      currentMode === 'projector' && projectorCode));
  }

  function stopPolling() {
    clearTimeout(pollTimer);
    pollGeneration++;
    lastRev = '';
    pendingTutor.clear();
    failures = 0;
    refreshPending = pollInFlight = false;
    setReconnectBadge(false);
  }

  function refreshRoom() {
    revision++;
    lastRev = '';
    if (pollInFlight) refreshPending = true;
    else runPollCycle();
  }

  async function runPollCycle() {
    if (pollInFlight || (document.hidden && !isLocalDemoEnabled())) return;
    var params;
    if (currentMode === 'student' && studentSession) {
      params = { roomCode: studentSession.roomCode, role: 'student', token: studentSession.playerToken };
    } else if (currentMode === 'tutor' && tutorSession) {
      params = { roomCode: tutorSession.roomCode, role: 'tutor', token: tutorSession.tutorToken };
    } else if (currentMode === 'projector' && projectorCode) {
      params = { roomCode: projectorCode, role: 'projector' };
    } else return;
    clearTimeout(pollTimer);
    if (lastRev) params.sinceRev = lastRev;
    var generation = pollGeneration;
    var version = revision;
    pollInFlight = true;
    try {
      var res = await apiRequest('room-state', 'GET', params);
      if (generation !== pollGeneration || version !== revision) return;
      if (!res.ok && !(res.closed || res.kicked || (res.error && [401, 403, 404].includes(res._httpStatus)))) {
        throw new Error('Состояние недоступно');
      }
      if (res.ok && res.unchanged) {
        if (!lastRev || res.rev !== lastRev) {
          lastRev = '';
          throw new Error('Нет исходного состояния');
        }
        failures = 0;
        setReconnectBadge(false);
        return;
      }
      if (res.ok) {
        if (params.role === 'tutor' && pendingTutor.size) return;
        names.cleanRoomView(res);
        var drops = res.myDrops || res.drops || res.recentDrops || [];
        function describeDrop(d) {
          var meta = catalog.get(d.caseId + '/' + d.itemId);
          if (meta) Object.assign(d, meta);
          else if (!d.itemTitle) d.itemTitle = 'Награда ' + d.itemId;
        }
        drops.forEach(describeDrop);
        if (res.classDrops) res.classDrops.forEach(describeDrop);
        window.KiberArena.Live.applyRoomDrops(res.classDrops || drops, res.serverTime, res.me && res.me.displayName);
        window.KiberArena.Live.applySnapshot(res.liveSnapshot);
      }
      if (params.role === 'student') applyStudentState(res);
      if (params.role === 'tutor') applyTutorState(res);
      if (params.role === 'projector') applyProjectorState(res);
      if (generation === pollGeneration) lastRev = res.rev || '';
      failures = 0;
      setReconnectBadge(false);
    } catch (error) {
      if (generation === pollGeneration) {
        failures++;
        setReconnectBadge(true);
      }
    } finally {
      if (generation === pollGeneration) {
        pollInFlight = false;
        var cfg = window.KiberArena.CONFIG;
        var delay = window.KiberArena.Network.nextDelay(currentMode === 'tutor' ? cfg.TUTOR_POLL_MS : cfg.ROOM_POLL_MS, failures);
        pollTimer = setTimeout(runPollCycle, refreshPending ? 0 : delay);
        refreshPending = false;
      }
    }
  }

  /* ==================== 1. ЭКРАН ВХОДА (ENTRY) ==================== */
  var entryPreviewData = null;
  var entrySelectedPresetName = '';

  function leaveRole() {
    if (openingGrantId || window.KiberArena.Cases.isSpinning() || window.KiberArena.Wheel.isSpinning()) {
      toast('Дождись результата и нажми «Выйти» ещё раз.');
      return;
    }
    stopPolling();
    if (currentMode === 'student') {
      writeSessionJson(KEYS.STUDENT_SESSION, null);
      studentSession = studentState = null;
      try { localStorage.removeItem(KEYS.STUDENT_LAST_NAME); } catch (e) {}
      document.getElementById('entry-student-name').value = '';
      document.getElementById('student-pause-overlay').hidden = true;
      document.getElementById('student-grants-list').replaceChildren();
      document.getElementById('student-rewards-list').replaceChildren();
      document.getElementById('student-grants-banner').classList.remove('is-open');
      document.getElementById('student-grants-count').hidden = true;
      document.getElementById('student-team-box').replaceChildren();
      document.getElementById('student-challenge-box').replaceChildren();
      document.getElementById('student-nick-panel').hidden = true;
      document.getElementById('student-nick-input').value = '';
    }
    // Управление активным уроком можно восстановить только в этой вкладке.
    tutorSession = tutorState = null;
    window.KiberArena.Teams.reset();
    window.KiberArena.Cases.hideOverlay();
    window.KiberArena.Cases.showShowcase();
    window.KiberArena.Wheel.hideOverlay();
    setUrlRole('', '');
    openEntryScreen('');
    if (location.protocol === 'file:' && (getUrlParams().role || getUrlParams().room)) {
      location.replace(buildPageUrl(''));
    }
  }

  // Одно поле для клавиатуры, вставки и экранного диктора.
  function highlightDigits(input) {
    var start = input.selectionStart;
    var end = input.selectionEnd;
    input.parentNode.querySelectorAll('span').forEach(function (slot, i) {
      slot.textContent = input.value[i] || '';
      slot.classList.toggle('current', start === end && i === Math.min(start, 3));
      slot.classList.toggle('selected', start <= i && i < end);
    });
  }

  function openEntryScreen(prefillCode) {
    stopPolling();
    setShellVisibility('entry');

    var codeInput = document.getElementById('entry-room-code');
    var nameInput = document.getElementById('entry-student-name');
    var resumeWrap = document.getElementById('entry-resume-wrap');
    var resumeBtn = document.getElementById('btn-entry-resume');

    if (nameInput) {
      var lastName = '';
      try { lastName = localStorage.getItem(KEYS.STUDENT_LAST_NAME) || ''; } catch (e) {}
      if (!nameInput.value && lastName) nameInput.value = names.sanitizeDisplayName(lastName);
    }

    var savedSt = readSessionJson(KEYS.STUDENT_SESSION, null);
    if (resumeWrap && resumeBtn) {
      if (savedSt && savedSt.roomCode && savedSt.playerToken) {
        resumeWrap.hidden = false;
        resumeBtn.textContent = 'Вернуться в комнату ' + savedSt.roomCode + ' (' + (savedSt.realName || 'Ученик') + ')';
      } else {
        resumeWrap.hidden = true;
      }
    }

    if (codeInput) {
      codeInput.value = prefillCode || '';
      highlightDigits(codeInput);
      if (location.hash !== '#contracts' && !window.matchMedia('(pointer: coarse)').matches) codeInput.focus({ preventScroll: true });
      if (prefillCode && prefillCode.length === 4) {
        fetchRoomPreview(prefillCode);
      } else {
        renderEntryPreview(null, '');
      }
    }
  }

  function renderEntryPreview(preview, errText) {
    if (preview) {
      names.cleanRoomView({ room: preview });
      preview.freePresetNames = (preview.freePresetNames || []).map(function (n) { return names.sanitizeDisplayName(n); });
    }
    entryPreviewData = preview;
    entrySelectedPresetName = '';

    var statusEl = document.getElementById('entry-room-status');
    var presetsWrap = document.getElementById('entry-presets-wrap');
    var presetsList = document.getElementById('entry-presets-list');
    var manualWrap = document.getElementById('entry-manual-name-wrap');

    if (statusEl) {
      if (errText) {
        statusEl.textContent = errText;
        statusEl.className = 'entry-room-status is-error';
        statusEl.hidden = false;
      } else if (preview) {
        var cityPart = preview.city ? (' · ' + preview.city) : '';
        statusEl.textContent = 'Комната найдена - тьютор ' + preview.tutorName + cityPart + ' (в классе: ' + preview.playersCount + ')';
        statusEl.className = 'entry-room-status is-ok';
        statusEl.hidden = false;
      } else {
        statusEl.hidden = true;
      }
    }

    var freeNames = (preview && Array.isArray(preview.freePresetNames)) ? preview.freePresetNames : [];
    if (presetsWrap && presetsList && manualWrap) {
      if (freeNames.length > 0) {
        presetsWrap.hidden = false;
        manualWrap.hidden = true;
        presetsList.innerHTML = freeNames.map(function (nm) {
          return '<button type="button" class="entry-name-chip" data-preset-name="' + escapeHtml(nm) + '">' + escapeHtml(nm) + '</button>';
        }).join('') + '<button type="button" class="entry-name-chip is-other" id="btn-entry-other-name">Другое имя</button>';

      } else {
        presetsWrap.hidden = true;
        manualWrap.hidden = false;
      }
    }
  }

  function fetchRoomPreview(code) {
    if (!isMultiplayerAvailable()) return;
    if (!entryPreviewData) {
      var status = document.getElementById('entry-room-status');
      status.className = 'entry-room-status';
      status.textContent = 'Ищем комнату...';
      status.hidden = false;
    }
    apiRequest('room-preview', 'GET', { roomCode: code })
      .then(function (res) {
        if (currentMode !== 'entry' || document.getElementById('entry-room-code').value !== code) return;
        if (res && res.ok && res.preview) {
          renderEntryPreview(res.preview, '');
        } else {
          renderEntryPreview(null, (res && res.error) || 'Комната не найдена');
        }
      })
      .catch(function () {
        if (currentMode !== 'entry' || document.getElementById('entry-room-code').value !== code) return;
        renderEntryPreview(null, 'Нет связи с сервером - проверь интернет');
      });
  }

  function submitStudentJoin() {
    if (!isMultiplayerAvailable()) {
      toast('Онлайн-API не настроен - переходим в локальный режим');
      enterLocalMode();
      return;
    }
    var codeEl = document.getElementById('entry-room-code');
    var nameEl = document.getElementById('entry-student-name');
    var btn = document.getElementById('btn-entry-join');
    if (btn && btn.disabled) return;

    var code = String(codeEl ? codeEl.value : '').replace(/\D/g, '').slice(0, 4);
    var chosenName = entrySelectedPresetName || String(nameEl ? nameEl.value : '').trim();

    if (code.length !== 4) {
      toast('Введи 4 цифры кода комнаты');
      if (codeEl) codeEl.focus();
      return;
    }
    if (!chosenName) {
      toast('Выбери свое имя или впиши его в поле');
      if (nameEl) nameEl.focus();
      return;
    }

    if (btn) {
      btn.disabled = true;
      btn.textContent = 'Входим…';
    }

    apiRequest('room-join', 'POST', { roomCode: code, realName: names.firstWord(chosenName) })
      .then(function (res) {
        if (currentMode !== 'entry') return;
        if (!res || !res.ok) {
          toast((res && res.error) || 'Не удалось войти в комнату');
          return;
        }
        try { localStorage.setItem(KEYS.STUDENT_LAST_NAME, res.player.realName); } catch (e) {}
        studentSession = {
          roomCode: code,
          playerId: res.playerId,
          playerToken: res.playerToken,
          realName: res.player.realName
        };
        writeSessionJson(KEYS.STUDENT_SESSION, studentSession);
        if (window.KiberArena.Audio) window.KiberArena.Audio.unlock();
        enterStudentMode();
      })
      .catch(function () {
        toast('Ошибка сети при входе в комнату');
      })
      .finally(function () {
        if (btn) {
          btn.disabled = false;
          btn.textContent = 'Войти в комнату';
        }
      });
  }

  /* ==================== 2. РЕЖИМ УЧЕНИКА ==================== */
  function enterStudentMode() {
    if (!studentSession || !studentSession.roomCode || !studentSession.playerToken) {
      openEntryScreen('');
      return;
    }
    studentState = null;
    lastPendingCount = 0;
    setUrlRole('student', studentSession.roomCode);
    setShellVisibility('student');
    switchStudentTab('cases');
    updateStudentHeader();
    runPollCycle();
  }

  function switchStudentTab(tabName) {
    if (tabName === 'contracts') window.KiberArena.Contracts.open();
    var btns = document.querySelectorAll('[data-student-tab]');
    for (var i = 0; i < btns.length; i++) {
      var selected = btns[i].getAttribute('data-student-tab') === tabName;
      btns[i].classList.toggle('active', selected);
      btns[i].setAttribute('aria-pressed', String(selected));
    }
    var panels = document.querySelectorAll('[data-student-panel]');
    for (var j = 0; j < panels.length; j++) {
      panels[j].hidden = panels[j].getAttribute('data-student-panel') !== tabName;
    }
  }

  function updateStudentHeader() {
    var codeEl = document.getElementById('student-room-badge');
    var nameEl = document.getElementById('student-name-badge');
    var logoSlot = document.getElementById('student-logo-slot');
    if (logoSlot && !logoSlot.innerHTML) {
      var coreLogo = document.getElementById('brand-logo-slot');
      if (coreLogo) logoSlot.innerHTML = coreLogo.innerHTML;
    }
    if (codeEl && studentSession) codeEl.textContent = 'Комната ' + studentSession.roomCode;
    if (nameEl) {
      var display = (studentState && studentState.me && studentState.me.displayName)
        ? studentState.me.displayName
        : (studentSession ? names.sanitizeDisplayName(studentSession.realName) : 'Ученик');
      nameEl.textContent = display;
    }
  }

  function applyStudentState(res) {
    if (!res || !res.ok) {
      if (res && (res.closed || res.kicked || res._httpStatus === 404 || res._httpStatus === 403 || res._httpStatus === 401)) {
        stopPolling();
        writeSessionJson(KEYS.STUDENT_SESSION, null);
        studentSession = studentState = null;
        lastPendingCount = 0;
        toast((res && res.error) || 'Комната закрыта');
        openEntryScreen('');
      }
      return;
    }
    var prevCount = lastPendingCount;
    studentState = res;
    var newCount = (res.pendingGrants || []).length;
    if (newCount > prevCount && window.KiberArena.Audio) {
      window.KiberArena.Audio.playLivePing();
    }
    lastPendingCount = newCount;
    renderStudentUi();
  }

  function renderStudentUi() {
    if (!studentState) return;
    if (changed('student-header', [studentSession.roomCode, studentState.me.displayName])) updateStudentHeader();
    /* Заморозка урока */
    var pauseOv = document.getElementById('student-pause-overlay');
    if (pauseOv && changed('pause', !!studentState.room.isPaused)) pauseOv.hidden = !(studentState.room && studentState.room.isPaused);

    /* Блок «Тебе прилетел кейс!» с плавным раскрытием и закрытием без рывков */
    var grants = studentState.pendingGrants || [];
    var banner = document.getElementById('student-grants-banner');
    var grantsList = document.getElementById('student-grants-list');
    var grantsTitle = document.getElementById('student-grants-title');
    var tabCount = document.getElementById('student-grants-count');

    if (tabCount && changed('count', grants.length)) {
      tabCount.textContent = String(grants.length);
      tabCount.hidden = grants.length === 0;
    }

    if (banner && grantsList && changed('grants', grants)) {
      var hasGrants = grants.length > 0;
      banner.classList.toggle('is-open', hasGrants);
      banner.setAttribute('aria-hidden', hasGrants ? 'false' : 'true');

      if (hasGrants) {
        if (grantsTitle) {
          var hasReroll = grants.some(function (g) { return g.reason === 'reroll'; });
          var hasUpgrade = grants.some(function (g) { return g.reason === 'upgrade'; });
          grantsTitle.textContent = hasUpgrade
            ? 'Апгрейд кейса - открывай уровень выше!'
            : (hasReroll ? 'Реролл - крути кейс еще раз!' : 'Тебе прилетел кейс!');
        }
        renderRows(grantsList, grants, 'grantId', function (gr) {
          var cObj = window.KiberArena.PRESETS.DEFAULT_CASES.find(function (c) { return c.id === gr.caseId; });
          var vis = window.KiberArena.PRESETS.renderCaseVisual(cObj);

          var badgeTxt = gr.reason === 'reroll'
            ? 'РЕРОЛЛ · ' + ((cObj && cObj.badge) || 'КЕЙС')
            : (gr.reason === 'upgrade' ? 'АПГРЕЙД · ' + ((cObj && cObj.badge) || 'КЕЙС') : ((cObj && cObj.badge) || 'КЕЙС'));
          return '<div class="grant-ticket-card" style="--case-accent:' + escapeHtml((cObj && cObj.accent) || '#06B6D4') + '">' +
            '<div class="grant-ticket-visual">' + vis + '</div>' +
            '<div class="grant-ticket-info">' +
              '<div class="grant-ticket-badge">' + escapeHtml(badgeTxt) + '</div>' +
              '<div class="grant-ticket-name">' + escapeHtml((cObj && cObj.name) || gr.caseId) + '</div>' +
            '</div>' +
            '<button type="button" class="btn-cta btn-cta-orange grant-open-btn" data-open-grant="' + escapeHtml(gr.grantId) + '" data-grant-case="' + escapeHtml(gr.caseId) + '">Открыть кейс' +
            '</button>' +
          '</div>';
        });
      } else {
        grantsList.replaceChildren();
      }
    }

    /* Вкладка «Мои награды» + разблокировка ника */
    var canNick = Boolean(studentState.me && studentState.me.canSetNickname);
    var nickPanel = document.getElementById('student-nick-panel');
    var nickInput = document.getElementById('student-nick-input');
    if (nickPanel && changed('nick-panel', canNick)) nickPanel.hidden = !canNick;
    if (nickInput && document.activeElement !== nickInput && studentState.me && changed('nickname', studentState.me.nickname)) {
      nickInput.value = studentState.me.nickname || '';
    }

    var rewardsWrap = document.getElementById('student-rewards-list');
    var drops = studentState.myDrops || [];
    if (rewardsWrap && changed('rewards', drops)) {
      if (drops.length === 0) {
        rewardsWrap.innerHTML = '<div class="empty-note">Когда откроешь кейс, здесь появятся твои награды.</div>';
      } else {
        rewardsWrap.innerHTML = drops.map(function (d) {
          var statusCls = d.claimed ? 'is-claimed' : 'is-pending';
          var statusTxt = d.claimed ? 'Выдано тьютором' : 'Ожидает выдачи';
          var vis = window.KiberArena.PRESETS.renderDropVisual(d.iconKey, d.itemTitle, d.image);
          return '<div class="student-reward-card" data-rarity="' + escapeHtml(d.rarity) + '">' +
            '<div class="student-reward-vis">' + vis + '</div>' +
            '<div class="student-reward-body">' +
              '<div class="student-reward-title">' + escapeHtml(d.itemTitle) + '</div>' +
              '<div class="student-reward-desc">' + escapeHtml(d.itemDesc || d.caseName) + '</div>' +
              '<div class="student-reward-meta">' +
                '<span class="reward-status-pill ' + statusCls + '">' + statusTxt + '</span>' +
                '<span class="mono">' + formatTime(d.createdAt) + '</span>' +
              '</div>' +
            '</div>' +
          '</div>';
        }).join('');
      }
    }

    /* Вкладка «Моя команда» + синхронизированный контракт */
    renderStudentTeamAndContract();
  }

  async function openStudentGrant(grantId, caseId, button) {
    if (!studentSession || !grantId) return;
    if (openingGrantId || window.KiberArena.Cases.isSpinning()) {
      toast('Дождись завершения открытия');
      return;
    }
    if (studentState.room.isPaused) {
      toast('Урок на паузе - внимание на тьютора');
      return;
    }
    var session = studentSession;
    openingGrantId = grantId;
    busy(button, true);
    try {
      window.KiberArena.Audio.unlock();
      var res = await apiRequest('room-open-case', 'POST', {
        roomCode: session.roomCode, playerToken: session.playerToken, grantId: grantId
      });
      if (session !== studentSession) return;
      if (!res.ok || !res.winningItemId) {
        toast(res.error || 'Не удалось открыть кейс. Попробуй еще раз');
        return;
      }
      if (res.drop) window.KiberArena.Live.applyRoomDrops([res.drop], res.serverTime, studentState.me.displayName);
      studentState.pendingGrants = studentState.pendingGrants.filter(function (g) { return g.grantId !== grantId; });
      lastPendingCount = studentState.pendingGrants.length;
      renderStudentUi();
      switchStudentTab('cases');
      if (!window.KiberArena.Cases.spin({
        forcedCaseId: res.caseId || caseId, forcedWinningItemId: res.winningItemId,
        recipientName: studentState.me.displayName, isStudentRoom: true,
        unlockedNicknameNow: Boolean(res.unlockedNicknameNow), bonusGrant: res.bonusGrant,
        onOpenBonusGrant: function (bg) {
          if (session === studentSession && bg) openStudentGrant(bg.grantId, bg.caseId);
        }
      })) toast('Кейс открыт. Результат доступен в разделе «Мои награды»');
    } catch (error) {
      toast('Не удалось открыть кейс. Проверь «Мои награды» и попробуй еще раз');
    } finally {
      busy(button, false);
      openingGrantId = '';
      if (session === studentSession) refreshRoom();
    }
  }

  function saveStudentNickname(rawNick, button) {
    if (!studentSession) return;
    var nick = String(rawNick || '').trim();
    if (!nick) {
      toast('Впиши игровой ник');
      return;
    }
    busy(button, true);
    apiRequest('room-set-nick', 'POST', {
      roomCode: studentSession.roomCode,
      playerToken: studentSession.playerToken,
      nickname: names.sanitizeDisplayName(nick)
    }).then(function (res) {
      if (!res || !res.ok) {
        toast((res && res.error) || 'Не удалось сохранить ник');
        return;
      }
      toast('Новый ник сохранен: ' + res.nickname);
      var box = document.getElementById('win-nick-unlock-box');
      if (box) box.hidden = true;
      refreshRoom();
    }).catch(function () {
      toast('Ошибка сети при сохранении ника');
    }).finally(function () { busy(button, false); });
  }

  function renderStudentTeamAndContract() {
    var teamWrap = document.getElementById('student-team-box');
    var chWrap = document.getElementById('student-challenge-box');
    var stage = (studentState && studentState.stage) || {};
    var meId = studentState && studentState.me ? studentState.me.playerId : '';
    var meReal = studentState && studentState.me ? studentState.me.realName : '';

    if (teamWrap) {
      var teams = Array.isArray(stage.teams) ? stage.teams : [];
      var myTeam = null;
      for (var i = 0; i < teams.length; i++) {
        var mems = teams[i].members || [];
        for (var j = 0; j < mems.length; j++) {
          if (mems[j].id === meId || mems[j].name === meReal) {
            myTeam = teams[i];
            break;
          }
        }
        if (myTeam) break;
      }
      if (changed('team', [myTeam, meId, meReal])) {
        if (!myTeam) {
          teamWrap.innerHTML = '<div class="empty-note">Когда тьютор соберёт команды, здесь появятся имена ребят из твоей команды.</div>';
        } else {
          teamWrap.innerHTML = '<div class="team-card" style="--team-color:' + escapeHtml(myTeam.color || '#06B6D4') + '">' +
            '<div class="team-card-head"><div class="team-name">' + escapeHtml(myTeam.name) + '</div><span class="team-tag mono">' + escapeHtml(myTeam.tag || 'TEAM') + '</span></div>' +
            '<div class="team-members">' + myTeam.members.map(function (m) {
              var isMe = m.id === meId || m.name === meReal;
              return '<div class="team-member-btn' + (isMe ? ' is-selected' : '') + '"><span>' + escapeHtml(m.name) + '</span>' + (isMe ? '<span class="mono" style="font-size:11px">ТЫ</span>' : '') + '</div>';
            }).join('') + '</div></div>';
        }
        }
    }

    if (chWrap && changed('contract', stage.contractId)) {
      window.KiberArena.Contracts.showStage(chWrap, stage.contractId);
    }
  }

  /* ==================== 3. ПУЛЬТ ТЬЮТОРА ==================== */
  function enterTutorMode() {
    tutorProfile = readJson(KEYS.TUTOR_PROFILE, { name: '', city: '' }) || { name: '', city: '' };
    tutorProfile.name = names.sanitizeDisplayName(tutorProfile.name, '');
    tutorProfile.city = names.sanitizeDisplayName(tutorProfile.city, '');
    tutorSession = readSessionJson(KEYS.TUTOR_SESSION, null);

    setUrlRole('tutor', tutorSession ? tutorSession.roomCode : '');
    setShellVisibility('tutor');

    renderTutorBar();
    renderClassroomPanel();

    if (!tutorProfile.name) {
      openTutorProfileModal();
    } else if (window.KiberArena.Tour && window.KiberArena.Tour.maybeStartAuto) {
      window.KiberArena.Tour.maybeStartAuto('tutor');
    }

    if (window.KiberArena.App && window.KiberArena.App.switchTab) {
      window.KiberArena.App.switchTab('classroom');
    }

    if (tutorSession && tutorSession.roomCode && tutorSession.tutorToken) {
      runPollCycle();
    }
  }

  function openTutorProfileModal() {
    var modal = document.getElementById('tutor-profile-modal');
    var nameInp = document.getElementById('tutor-profile-name');
    var cityInp = document.getElementById('tutor-profile-city');
    if (nameInp) nameInp.value = tutorProfile.name || '';
    if (cityInp) cityInp.value = tutorProfile.city || '';
    if (!modal.open) modal.showModal();
  }

  function saveTutorProfile() {
    var nameInp = document.getElementById('tutor-profile-name');
    var cityInp = document.getElementById('tutor-profile-city');
    var modal = document.getElementById('tutor-profile-modal');
    var nm = String(nameInp ? nameInp.value : '').trim();
    if (!nm) {
      toast('Укажи свое имя тьютора');
      return;
    }
    tutorProfile = { name: names.sanitizeDisplayName(nm), city: names.sanitizeDisplayName(cityInp && cityInp.value, '') };
    writeJson(KEYS.TUTOR_PROFILE, tutorProfile);
    modal.close('saved');
    renderTutorBar();
    if (window.KiberArena.Tour && window.KiberArena.Tour.maybeStartAuto) {
      window.KiberArena.Tour.maybeStartAuto('tutor');
    }
  }

  function getTutorStats() {
    if (!isTutorInActiveRoom()) return null;
    var state = tutorState || {};
    var room = state.room || {};
    var stats = { online: (state.players || []).filter(function (p) { return p.online; }).length,
      cases: 0, kiberons: 0, used: room.legendaryUsed || 0, limit: room.legendaryLimit == null ? 1 : room.legendaryLimit };
    (state.summary || state.drops || []).forEach(function (row) {
      stats.cases += state.summary ? Number(row.cases) : 1;
      stats.kiberons += Number(row.kiberons) || 0;
    });
    return stats;
  }

  function renderTutorBar() {
    window.KiberArena.Contracts.updateRoom();
    window.KiberArena.App.updateHeaderAndStats();
    var activeWrap = document.getElementById('tutor-bar-active');
    var groupSel = document.getElementById('tutor-preset-group-select');
    var tutorNameEl = document.getElementById('tutor-bar-name');
    var codeBtn = document.getElementById('btn-tutor-show-code');
    var countEl = document.getElementById('tutor-room-players-count');
    var pauseBtn = document.getElementById('btn-tutor-pause');

    if (tutorNameEl) {
      tutorNameEl.textContent = 'Тьютор: ' + (tutorProfile.name || 'Не указан');
    }

    if (groupSel && !tutorSession && changed('groups', window.KiberArena.Storage.getGroups())) {
      var groups = window.KiberArena.Storage.getGroups();
      groupSel.innerHTML = '<option value="">Каждый введёт своё имя</option>' +
        groups.map(function (g) {
          return '<option value="' + escapeHtml(g.id) + '">' + escapeHtml(g.name) + ' (' + g.students.length + ')</option>';
        }).join('');
    }

    var hasRoom = Boolean(tutorSession && tutorSession.roomCode);
    var demoMode = isLocalDemoEnabled();
    var demoBadge = document.getElementById('tutor-demo-badge');
    var spawnBtn = document.getElementById('btn-tutor-spawn-student');

    if (activeWrap) activeWrap.hidden = !hasRoom;
    if (!hasRoom) document.getElementById('btn-lesson-options').setAttribute('aria-expanded', 'false');
    if (demoBadge) demoBadge.hidden = !demoMode;
    if (spawnBtn) spawnBtn.hidden = !(hasRoom && demoMode);

    if (hasRoom) {
      if (codeBtn) codeBtn.textContent = 'КОД: ' + tutorSession.roomCode;
      if (countEl) countEl.textContent = 'В классе: ' + getTutorStats().online;
      var paused = Boolean(tutorState && tutorState.room && tutorState.room.isPaused);
      if (pauseBtn) {
        pauseBtn.classList.toggle('is-paused', paused);
        pauseBtn.textContent = paused ? 'Снять паузу' : 'Пауза урока';
      }
    }
  }

  function createTutorRoom() {
    if (!isMultiplayerAvailable()) {
      toast('Укажи ROOM_API_URL в data/config.js для онлайн-комнат');
      return;
    }
    if (!tutorProfile.name) {
      openTutorProfileModal();
      return;
    }
    var groupSel = document.getElementById('tutor-preset-group-select');
    var presetNames = [];
    if (groupSel && groupSel.value) {
      var groups = window.KiberArena.Storage.getGroups();
      for (var i = 0; i < groups.length; i++) {
        if (groups[i].id === groupSel.value) {
          presetNames = groups[i].students.filter(function (s) { return s.present !== false; }).map(function (s) { return s.name; });
          break;
        }
      }
    }

    var alternate = document.getElementById('btn-classroom-create-now');
    if (alternate.disabled) return;
    var leave = document.getElementById('btn-tutor-leave');
    leave.disabled = true;
    busy(alternate, true);
    alternate.textContent = 'Создаём комнату...';

    apiRequest('room-create', 'POST', {
      tutorName: names.sanitizeDisplayName(tutorProfile.name, 'Тьютор'),
      city: names.sanitizeDisplayName(tutorProfile.city, ''),
      presetNames: presetNames.map(function (n) { return names.sanitizeDisplayName(n); })
    })
      .then(function (res) {
        if (!res || !res.ok) {
          toast((res && res.error) || 'Не удалось создать комнату');
          return;
        }
        tutorSession = { roomCode: res.roomCode, tutorToken: res.tutorToken };
        tutorState = { room: res.room, players: [], drops: [], activeCount: 0, liveEligible: false };
        window.KiberArena.Teams.reset();
        syncLive();
        signatures.clear();
        writeSessionJson(KEYS.TUTOR_SESSION, tutorSession);
        setUrlRole('tutor', res.roomCode);
        renderTutorBar();
        renderClassroomPanel();
        openCodeBoardModal();
        runPollCycle();
      })
      .catch(function () {
        toast('Ошибка сети при создании комнаты');
      })
      .finally(function () {
        busy(alternate, false);
        alternate.textContent = 'Создать комнату';
        leave.disabled = false;
      });
  }

  function applyTutorState(res) {
    if (!res || !res.ok) {
      if (res && (res.closed || res._httpStatus === 404 || [401, 403].includes(res._httpStatus))) {
        stopPolling();
        writeSessionJson(KEYS.TUTOR_SESSION, null);
        tutorSession = null;
        tutorState = null;
        syncLive();
        signatures.clear();
        setUrlRole('tutor', '');
        renderTutorBar();
        renderClassroomPanel();
        toast('Комната урока завершена');
      }
      return;
    }
    tutorState = res;
    window.KiberArena.Teams.refreshPreview();
    window.KiberArena.Contracts.updateRoom();
    if (changed('bar', [getTutorStats().online, res.room.isPaused])) renderTutorBar();
    else window.KiberArena.App.updateHeaderAndStats();
    renderClassroomPanel();
    if (changed('wheel', getRoomStudents())) window.KiberArena.Wheel.refresh();
  }

  function renderClassroomPanel() {
    var emptyCard = document.getElementById('classroom-no-room');
    var bodyWrap = document.getElementById('classroom-active-body');
    var hasRoom = Boolean(tutorSession && tutorSession.roomCode);

    if (changed('has-room', hasRoom)) {
      if (emptyCard) emptyCard.hidden = hasRoom;
      if (bodyWrap) bodyWrap.hidden = !hasRoom;
    }
    if (!hasRoom) return;

    var room = (tutorState && tutorState.room) || { legendaryLimit: 1, legendaryUsed: 0, legendaryRemaining: 1 };
    var players = (tutorState && tutorState.players) || [];
    var drops = (tutorState && tutorState.drops) || [];
    var liveOk = Boolean(tutorState && tutorState.liveEligible);

    var liveBadge = document.getElementById('classroom-live-status');
    if (liveBadge && changed('live', liveOk)) {
      liveBadge.textContent = liveOk ? 'В эфире LIVE' : 'LIVE от 3 учеников';
      liveBadge.className = 'classroom-live-pill ' + (liveOk ? 'is-live' : 'is-local');
    }

    var legBadge = document.getElementById('classroom-legendary-pill');
    if (legBadge && changed('limit', [room.legendaryUsed, room.legendaryLimit])) {
      legBadge.textContent = 'Легендарка: ' + room.legendaryUsed + '/' + room.legendaryLimit;
    }

    var rosterChk = document.getElementById('chk-use-room-roster');
    if (rosterChk && rosterChk.checked !== useRoomRoster) rosterChk.checked = useRoomRoster;

    /* Список подключенных учеников */
    var plWrap = document.getElementById('classroom-players-list');
    if (plWrap && changed('players', players.map(function (p) { return [p.playerId, p.realName, p.displayName, p.online, p.pendingCount]; }))) {
      if (players.length === 0) {
        plWrap.innerHTML = '<div class="empty-note">Пока никто не вошел - покажи классу код <strong>' + escapeHtml(tutorSession.roomCode) + '</strong>!</div>';
      } else {
        renderRows(plWrap, players, 'playerId', function (pl) {
          return '<div class="classroom-player-row">' +
            '<div class="cp-ident">' +
              '<span class="cp-dot ' + (pl.online ? 'is-on' : 'is-off') + '" title="' + (pl.online ? 'Онлайн' : 'Неактивен') + '"></span>' +
              '<span class="cp-name">' + escapeHtml(pl.displayName) + '</span>' +
              (pl.pendingCount > 0 ? '<span class="cp-pending mono" title="Нераскрытые кейсы">' + pl.pendingCount + ' кейс.</span>' : '') +
            '</div>' +
            '<div class="cp-actions">' +
              window.KiberArena.PRESETS.DEFAULT_CASES.map(function (c) {
                var label = 'Выдать ' + escapeHtml(c.name);
                return '<button type="button" class="cp-grant-btn g-' + c.id + '" data-grant-pl="' +
                  escapeHtml(pl.playerId) + '" data-grant-case="' + c.id + '" data-pl-name="' + escapeHtml(pl.shortDisplayName) +
                  '" title="' + label + '" aria-label="' + label + '">' + window.KiberArena.PRESETS.renderCaseVisual(c, true) + '</button>';
              }).join('') +
              '<button type="button" class="btn-ghost-sm cp-rename-btn" data-rename-pl="' + escapeHtml(pl.playerId) + '" data-cur-name="' + escapeHtml(pl.realName) + '" title="Переименовать">Изм.</button>' +
              '<button type="button" class="btn-danger-ghost btn-sm cp-kick-btn" data-kick-pl="' + escapeHtml(pl.playerId) + '" title="Удалить из комнаты">&times;</button>' +
            '</div>' +
          '</div>';
        }, function (row, next) {
          row.firstElementChild.replaceWith(next.firstElementChild);
          row.querySelectorAll('button').forEach(function (btn, index) {
            var updated = next.querySelectorAll('button')[index];
            if (updated.dataset.plName) btn.dataset.plName = updated.dataset.plName;
            if (updated.dataset.curName) btn.dataset.curName = updated.dataset.curName;
          });
        });
      }
    }

    /* Серверный «Журнал выдачи» (античит) + сводка киберонов */
    var logWrap = document.getElementById('classroom-drops-log');
    var sumWrap = document.getElementById('classroom-kiberons-summary');

    if (logWrap && changed('log', drops)) {
      if (drops.length === 0) {
        logWrap.innerHTML = '<div class="empty-note">Здесь появятся награды, когда ученики откроют кейсы.</div>';
      } else {
        renderRows(logWrap, drops, 'dropId', function (d) {
          var who = d.displayName !== d.realName ? (d.displayName + ' (' + d.realName + ')') : d.realName;
          return '<div class="claim-log-row" data-rarity="' + escapeHtml(d.rarity) + '">' +
            '<div class="claim-log-main">' +
              '<div class="claim-log-title">' + escapeHtml(who) + ' - <strong>' + escapeHtml(d.itemTitle) + '</strong></div>' +
              '<div class="claim-log-sub">' + escapeHtml(d.caseName) + ' · ' + formatTime(d.createdAt) + (d.kiberons > 0 ? ' · +' + d.kiberons + ' киб.' : '') + '</div>' +
            '</div>' +
            '<button type="button" class="claim-toggle-btn' + (d.claimed ? ' is-claimed' : '') + '" data-claim-id="' + escapeHtml(d.dropId) + '" data-claim-val="' + (d.claimed ? '0' : '1') + '">' +
              (d.claimed ? 'Выдано' : 'Выдать') +
            '</button>' +
          '</div>';
        }, function (row, next) {
          var button = row.querySelector('button');
          var update = next.querySelector('button');
          button.className = update.className;
          button.dataset.claimVal = update.dataset.claimVal;
          button.textContent = update.textContent;
        });
      }
    }

    var totals = tutorState && tutorState.summary;
    if (sumWrap && changed('totals', totals || drops.map(function (d) { return [d.realName, d.kiberons]; }))) {
      var map = Object.create(null);
      for (var s = 0; s < drops.length; s++) {
        var dr = drops[s];
        var key = dr.realName || dr.displayName;
        if (!map[key]) map[key] = { name: key, cases: 0, kiberons: 0 };
        map[key].cases += 1;
        map[key].kiberons += Number(dr.kiberons) || 0;
      }
      var list = Object.keys(map).map(function (k) { return map[k]; });
      list.sort(function (a, b) { return b.kiberons - a.kiberons || b.cases - a.cases; });
      if (totals) list = totals;
      if (list.length === 0) {
        sumWrap.innerHTML = '<div class="empty-note">Сводка киберонов обновится после первого открытия</div>';
      } else {
        sumWrap.innerHTML = '<table class="summary-table"><thead><tr><th>Ученик</th><th>Кейсы</th><th style="text-align:right">Кибероны</th></tr></thead><tbody>' +
          list.map(function (r) {
            return '<tr><td><strong>' + escapeHtml(r.name) + '</strong></td><td class="mono">' + r.cases + '</td><td class="mono summary-kib">+' + r.kiberons + '</td></tr>';
          }).join('') + '</tbody></table>';
      }
    }
  }

  function provisionalChange(action, values) {
    if (!tutorState) return null;
    if (action === 'room-grant' || action === 'room-grant-all') {
      var players = tutorState.players.filter(function (p) { return !values.playerId || p.playerId === values.playerId; });
      players.forEach(function (p) { p.pendingCount = (p.pendingCount || 0) + 1; });
      return function () { players.forEach(function (p) { p.pendingCount--; }); };
    }
    if (action === 'room-claim') {
      var drop = tutorState.drops.find(function (d) { return d.dropId === values.dropId; });
      if (!drop) return null;
      var claimed = drop.claimed;
      drop.claimed = values.claimed;
      return function () { drop.claimed = claimed; };
    }
    if (values.command === 'pause' && tutorState.room) {
      var room = tutorState.room;
      var paused = room.isPaused;
      room.isPaused = values.payload.isPaused;
      return function () { room.isPaused = paused; };
    }
    return null;
  }

  async function tutorAction(button, action, values, onSuccess) {
    var session = tutorSession;
    if (!session || (button && button.disabled)) return;
    busy(button, true);
    var rollback;
    var accepted = false;
    try {
      rollback = provisionalChange(action, values);
      if (rollback) {
        pendingTutor.add(rollback);
        if (values.command === 'pause') {
          signatures.delete('bar');
          renderTutorBar();
        } else renderClassroomPanel();
      }
      var res = await apiRequest(action, 'POST', Object.assign({}, session, values));
      if (session !== tutorSession) return;
      if (!res.ok) {
        toast(res.error || 'Не удалось выполнить действие. Попробуй еще раз');
        return;
      }
      accepted = true;
      if (onSuccess) onSuccess(res);
    } catch (error) {
      toast('Нет подтверждения сервера. Проверь состояние комнаты');
    } finally {
      busy(button, false);
      pendingTutor.delete(rollback);
      if (session === tutorSession && values.command !== 'sync-stage') {
        if (rollback && !accepted) {
          rollback();
          if (values.command === 'pause') renderTutorBar();
          else renderClassroomPanel();
        }
        if (!pendingTutor.size) refreshRoom();
      }
    }
  }

  function grantCaseToPlayer(playerId, caseId, studentName, button) {
    return tutorAction(button, 'room-grant', { playerId: playerId, caseId: caseId }, function () {
      toast('Кейс отправлен ученику ' + studentName);
    });
  }

  function grantCaseToAll(caseId, button) {
    return tutorAction(button, 'room-grant-all', { caseId: caseId }, function (res) {
      toast('Кейсы выданы всему классу (' + res.count + ')');
    });
  }

  function sendTutorControl(command, payload, button) {
    return tutorAction(button, 'room-control', { command: command, payload: payload }, function () {
      if (command === 'reset-legendary') toast('Лимит легендарных наград сброшен');
      if (command === 'close') {
        stopPolling();
        writeSessionJson(KEYS.TUTOR_SESSION, null);
        tutorSession = tutorState = null;
        syncLive();
        signatures.clear();
        setUrlRole('tutor', '');
        renderTutorBar();
        renderClassroomPanel();
        window.KiberArena.Wheel.refresh();
        toast('Комната закрыта');
      }
    });
  }

  var stageSending = false;
  var stageUpdate = null;
  async function syncStage(stagePayload) {
    if (currentMode !== 'tutor' || !tutorSession) return;
    stageUpdate = { session: tutorSession, payload: stagePayload };
    if (stageSending) return;
    stageSending = true;
    try {
      while (stageUpdate) {
        var next = stageUpdate;
        stageUpdate = null;
        if (next.session === tutorSession) await sendTutorControl('sync-stage', next.payload);
      }
    } finally {
      stageSending = false;
    }
  }

  function openCodeBoardModal() {
    if (!tutorSession) return;
    var modal = document.getElementById('room-code-modal');
    var bigCode = document.getElementById('board-big-code');
    var linkEl = document.getElementById('board-join-url');
    if (bigCode) bigCode.textContent = tutorSession.roomCode;
    if (linkEl) linkEl.textContent = getJoinUrl(tutorSession.roomCode);
    if (modal) modal.hidden = false;
  }

  /* ==================== 4. ЭКРАН ПРОЕКТОРА (?role=projector&room=XXXX) ==================== */
  function enterProjectorRoomMode(roomCode) {
    projectorCode = String(roomCode || '').replace(/\D/g, '').slice(0, 4);
    if (projectorCode.length !== 4) {
      toast('Не указан 4-значный код комнаты для проектора');
      openEntryScreen('');
      return;
    }
    setUrlRole('projector', projectorCode);
    setShellVisibility('projector');

    var codeEl = document.getElementById('proj-room-code');
    var urlEl = document.getElementById('proj-join-url');
    if (codeEl) codeEl.textContent = projectorCode;
    if (urlEl) urlEl.textContent = getJoinUrl(projectorCode);

    runPollCycle();
  }

  function applyProjectorState(res) {
    if (!res.ok) {
      var stage = document.getElementById('proj-stage-main');
      stage.textContent = res.error || 'Комната закрыта';
      stopPolling();
      projectorCode = '';
      projectorState = null;
      syncLive();
      return;
    }
    projectorState = res;
    renderProjectorUi();
    checkProjectorSpotlights(res.recentDrops || [], res.serverTime || Date.now());
  }

  function renderProjectorUi() {
    if (!projectorState) return;
    var players = projectorState.players || [];
    var drops = projectorState.recentDrops || [];
    var stage = projectorState.stage || { mode: 'lobby' };

    var cntEl = document.getElementById('proj-players-count');
    var online = players.filter(function (p) { return p.online; }).length;
    if (cntEl && changed('projector-count', online)) cntEl.textContent = 'В классе: ' + online;

    var mainEl = document.getElementById('proj-stage-main');
    if (!mainEl) return;

    var modeChanged = changed('stage-mode', stage.mode);
    if (modeChanged) {
      delete mainEl.dataset.contractStage;
      signatures.delete('projector-grid');
      signatures.delete('projector-drops');
    }
    if (!changed('stage', [stage.mode, stage.teams, stage.contractId, stage.winnerName])
        && stage.mode !== 'lobby' && !mainEl.querySelector('.proj-lobby-layout')) return;

    if (stage.mode === 'teams' && Array.isArray(stage.teams) && stage.teams.length > 0) {
      mainEl.innerHTML = '<div class="proj-stage-heading">СРАЖЕНИЯ - КОМАНДЫ УРОКА</div>' +
        '<div class="proj-teams-grid' + (stage.teams.length > 8 ? ' is-dense' : '') + '">' +
        stage.teams.map(function (tm) {
          return '<article class="team-card" style="--team-color:' + escapeHtml(tm.color || '#06B6D4') + '">' +
            '<div class="team-card-head"><div class="team-name">' + escapeHtml(tm.name) + '</div><span class="team-tag mono">' + escapeHtml(tm.tag || '') + '</span></div>' +
            '<div class="team-members">' + (tm.members || []).map(function (m) {
              return '<div class="team-member-btn"><span>' + escapeHtml(m.name) + '</span></div>';
            }).join('') + '</div></article>';
        }).join('') + '</div>';
      return;
    }

    if (stage.mode === 'contract' && stage.contractId) {
      window.KiberArena.Contracts.showStage(mainEl, stage.contractId);
      return;
    }

    if (stage.mode === 'wheel' && stage.winnerName) {
      mainEl.innerHTML = '<div class="proj-wheel-winner">' +
        '<div class="winner-kicker">БАРАБАН ВЫБРАЛ УЧЕНИКА</div>' +
        '<div class="proj-wheel-name">' + escapeHtml(stage.winnerName) + '</div>' +
      '</div>';
      return;
    }

    /* Режим по умолчанию: живая сетка учеников + лучшие награды урока */
    if (modeChanged || !mainEl.querySelector('.proj-lobby-layout')) {
      mainEl.innerHTML = '<div class="proj-lobby-layout">' +
        '<div class="proj-col-players"><div class="proj-col-title">УЧЕНИКИ В КОМНАТЕ</div><div class="proj-roster"></div></div>' +
        '<div class="proj-col-drops"><div class="proj-col-title">НАГРАДЫ УРОКА</div><div class="proj-drops-list"></div></div></div>';
      signatures.delete('projector-grid');
      signatures.delete('projector-drops');
    }
    if (changed('projector-grid', players)) {
      var roster = mainEl.querySelector('.proj-roster');
      roster.classList.toggle('is-dense', players.length > 18);
      roster.innerHTML = players.length === 0
        ? '<div class="proj-waiting-box">Заходи с ноутбука и вводи код <strong class="mono">' + escapeHtml(projectorCode) + '</strong></div>'
        : '<div class="proj-players-grid">' + players.map(function (p) {
            var init = String(p.displayName || 'К').slice(0, 2).toUpperCase();
            return '<div class="proj-player-tile' + (p.online ? '' : ' is-off') + '">' +
              '<span class="proj-avatar mono">' + escapeHtml(init) + '</span>' +
              '<span class="proj-player-name">' + escapeHtml(p.displayName) + '</span>' +
            '</div>';
          }).join('') + '</div>';
    }
    var topDrops = drops.slice(0, 6);
    if (!changed('projector-drops', topDrops)) return;
    mainEl.querySelector('.proj-drops-list').innerHTML = topDrops.length === 0
      ? '<div class="empty-note">Награды урока появятся здесь после первых кейсов</div>'
      : topDrops.map(function (d) {
          var vis = window.KiberArena.PRESETS.renderDropVisual(d.iconKey, d.itemTitle, d.image);
          return '<div class="proj-drop-row" data-rarity="' + escapeHtml(d.rarity) + '">' +
            '<div class="proj-drop-vis">' + vis + '</div>' +
            '<div class="proj-drop-info">' +
              '<div class="proj-drop-title">' + escapeHtml(d.itemTitle) + '</div>' +
              '<div class="proj-drop-sub">' + escapeHtml(d.displayName) + ' · ' + escapeHtml(d.caseName) + '</div>' +
            '</div>' +
          '</div>';
        }).join('');

  }

  /* Перехват дропа на проекторе (Spotlight 5 сек строго в момент revealAt) */
  function checkProjectorSpotlights(recentDrops, serverNow) {
    for (var i = 0; i < recentDrops.length; i++) {
      var d = recentDrops[i];
      if (!d || !d.dropId || spotlightShownIds[d.dropId]) continue;
      /* Не показываем старые дропы старше 12 сек от revealAt при первой загрузке */
      var ageAfterReveal = serverNow - (Number(d.revealAt) || Number(d.createdAt) || serverNow);
      if (ageAfterReveal > 12000) {
        spotlightShownIds[d.dropId] = true;
        continue;
      }
      spotlightShownIds[d.dropId] = true;
      window.KiberArena.Audio.prepareWin(d.rarity);
      var delay = Math.max(0, (Number(d.revealAt) || serverNow) - serverNow);
      (function (dropItem, waitMs) {
        setTimeout(function () {
          spotlightQueue.push(dropItem);
          processSpotlightQueue();
        }, waitMs);
      })(d, delay);
    }
  }

  function processSpotlightQueue() {
    if (spotlightTimer || spotlightQueue.length === 0) return;
    var drop = spotlightQueue.shift();
    showProjectorSpotlight(drop);
  }

  function showProjectorSpotlight(drop) {
    var ov = document.getElementById('proj-spotlight-overlay');
    var card = document.getElementById('proj-spotlight-card');
    var tag = document.getElementById('proj-spot-rarity');
    var who = document.getElementById('proj-spot-who');
    var vis = document.getElementById('proj-spot-visual');
    var title = document.getElementById('proj-spot-title');
    if (!ov || !card) return;

    var rKey = (window.KiberArena.CONFIG.RARITIES[drop.rarity]) ? drop.rarity : 'COMMON';
    var rMeta = window.KiberArena.CONFIG.RARITIES[rKey];
    card.setAttribute('data-rarity', rKey);
    if (tag) tag.textContent = rMeta.label;
    if (who) who.textContent = (drop.displayName || 'Ученик') + ' выбил приз!';
    if (vis) vis.innerHTML = window.KiberArena.PRESETS.renderDropVisual(drop.iconKey, drop.itemTitle, drop.image);
    if (title) title.textContent = drop.itemTitle;
    ov.hidden = false;

    if (window.KiberArena.Audio) window.KiberArena.Audio.playWin(rKey);
    if (rKey === 'EPIC' || rKey === 'MYTHIC' || rKey === 'LEGENDARY') {
      launchProjectorConfetti(rKey);
    }

    spotlightTimer = setTimeout(function () {
      ov.hidden = true;
      spotlightTimer = null;
      processSpotlightQueue();
    }, 5000);
  }

  function launchProjectorConfetti(rKey) {
    if (document.documentElement.classList.contains('motion-paused')) return;
    var cv = document.getElementById('proj-confetti-canvas');
    if (!cv || document.hidden) return;
    var ctx = cv.getContext('2d');
    var w = window.innerWidth;
    var h = window.innerHeight;
    cv.width = w;
    cv.height = h;
    var cols = rKey === 'LEGENDARY'
      ? ['#FACC15', '#F59E0B', '#22D3EE', '#FFFFFF', '#FF6B00']
      : ['#EC4899', '#EF4444', '#FACC15', '#38BDF8', '#FFFFFF'];
    var parts = [];
    var n = rKey === 'LEGENDARY' ? 110 : 65;
    for (var i = 0; i < n; i++) {
      var a = Math.random() * Math.PI * 2;
      var spd = 3 + Math.random() * 10;
      parts.push({
        x: w / 2,
        y: h * 0.48,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 5,
        s: 6 + Math.random() * 6,
        c: cols[i % cols.length],
        life: 1
      });
    }
    if (projectorConfettiRaf) cancelAnimationFrame(projectorConfettiRaf);
    function step() {
      ctx.clearRect(0, 0, w, h);
      var alive = 0;
      for (var j = 0; j < parts.length; j++) {
        var p = parts[j];
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.22;
        p.life -= 0.01;
        if (p.life > 0 && p.y < h + 40) {
          alive++;
          ctx.globalAlpha = p.life;
          ctx.fillStyle = p.c;
          ctx.fillRect(p.x, p.y, p.s, p.s * 0.7);
        }
      }
      ctx.globalAlpha = 1;
      if (alive > 0 && !document.documentElement.classList.contains('motion-paused')) projectorConfettiRaf = requestAnimationFrame(step);
      else ctx.clearRect(0, 0, w, h);
    }
    projectorConfettiRaf = requestAnimationFrame(step);
  }

  /* ==================== 5. ЛОКАЛЬНЫЙ РЕЖИМ (1 ПК / file://) ==================== */
  function enterLocalMode() {
    stopPolling();
    setUrlRole('', '');
    setShellVisibility('local');
    if (window.KiberArena.App && window.KiberArena.App.switchTab) {
      window.KiberArena.App.switchTab('wheel');
    }
    if (window.KiberArena.Tour && window.KiberArena.Tour.maybeStartAuto) {
      window.KiberArena.Tour.maybeStartAuto('local');
    }
  }

  /* ==================== ПРИВЯЗКА UI-СОБЫТИЙ ==================== */
  function bindEvents() {
    document.getElementById('entry-presets-list').addEventListener('click', function (ev) {
      var chip = ev.target.closest('button');
      if (!chip) return;
      entrySelectedPresetName = chip.dataset.presetName || '';
      this.querySelectorAll('button').forEach(function (el) { el.classList.toggle('active', el === chip); });
      document.getElementById('entry-manual-name-wrap').hidden = !!entrySelectedPresetName;
      if (!entrySelectedPresetName) document.getElementById('entry-student-name').focus();
    });
    document.getElementById('student-grants-list').addEventListener('click', function (ev) {
      var btn = ev.target.closest('[data-open-grant]');
      if (btn) openStudentGrant(btn.dataset.openGrant, btn.dataset.grantCase, btn);
    });
    document.getElementById('classroom-players-list').addEventListener('click', function (ev) {
      var btn = ev.target.closest('button');
      if (!btn) return;
      var d = btn.dataset;
      if (d.grantPl) grantCaseToPlayer(d.grantPl, d.grantCase, d.plName, btn);
      if (d.renamePl) {
        var next = window.prompt('Новое имя ученика', d.curName);
        if (next && next.trim()) sendTutorControl('rename-player', { playerId: d.renamePl, realName: names.sanitizeDisplayName(next.trim()) }, btn);
      }
      if (d.kickPl) sendTutorControl('kick-player', { playerId: d.kickPl }, btn);
    });
    document.getElementById('classroom-drops-log').addEventListener('click', function (ev) {
      var btn = ev.target.closest('[data-claim-id]');
      if (btn) tutorAction(btn, 'room-claim', { dropId: btn.dataset.claimId, claimed: btn.dataset.claimVal === '1' });
    });
    /* Вход */
    var codeInput = document.getElementById('entry-room-code');
    if (codeInput) {
      ['focus', 'keyup', 'click', 'select', 'selectionchange'].forEach(function (evt) {
        codeInput.addEventListener(evt, function () { highlightDigits(codeInput); });
      });
      highlightDigits(codeInput);
      codeInput.addEventListener('input', function () {
        var clean = this.value.replace(/\D/g, '').slice(0, 4);
        if (this.value !== clean) this.value = clean;
        highlightDigits(this);
        if (clean.length === 4) { renderEntryPreview(null, ''); fetchRoomPreview(clean); }
        else renderEntryPreview(null, '');
      });
      codeInput.addEventListener('keydown', function (ev) {
        if (ev.key === 'Enter') submitStudentJoin();
      });
    }

    var nameInput = document.getElementById('entry-student-name');
    if (nameInput) {
      nameInput.addEventListener('keydown', function (ev) {
        if (ev.key === 'Enter') submitStudentJoin();
      });
    }

    var joinBtn = document.getElementById('btn-entry-join');
    if (joinBtn) joinBtn.addEventListener('click', submitStudentJoin);

    var resumeBtn = document.getElementById('btn-entry-resume');
    if (resumeBtn) {
      resumeBtn.addEventListener('click', function () {
        studentSession = readSessionJson(KEYS.STUDENT_SESSION, null);
        if (studentSession) enterStudentMode();
      });
    }

    var tutorBtn = document.getElementById('btn-entry-tutor');
    if (tutorBtn) tutorBtn.addEventListener('click', enterTutorMode);

    var localBtn = document.getElementById('btn-entry-local');
    if (localBtn) localBtn.addEventListener('click', enterLocalMode);

    /* Ученик */
    var stTabs = document.querySelectorAll('[data-student-tab]');
    for (var i = 0; i < stTabs.length; i++) {
      stTabs[i].addEventListener('click', function () {
        switchStudentTab(this.getAttribute('data-student-tab'));
      });
    }

    var options = document.getElementById('btn-lesson-options');
    options.addEventListener('click', function () {
      options.setAttribute('aria-expanded', String(options.getAttribute('aria-expanded') !== 'true'));
    });

    document.getElementById('btn-student-leave').addEventListener('click', leaveRole);
    document.getElementById('btn-pause-leave').addEventListener('click', leaveRole);
    document.getElementById('btn-local-leave').addEventListener('click', leaveRole);

    var btnSaveNick = document.getElementById('btn-student-save-nick');
    if (btnSaveNick) {
      btnSaveNick.addEventListener('click', function () {
        var inp = document.getElementById('student-nick-input');
        saveStudentNickname(inp ? inp.value : '', this);
      });
    }

    var btnWinNick = document.getElementById('btn-win-save-nick');
    if (btnWinNick) {
      btnWinNick.addEventListener('click', function () {
        var inp = document.getElementById('win-nick-input');
        saveStudentNickname(inp ? inp.value : '', this);
      });
    }

    /* Тьютор */
    var profile = document.getElementById('tutor-profile-modal');
    var exit = document.getElementById('tutor-exit-dialog');
    document.getElementById('btn-tutor-leave').onclick = function () {
      if (!tutorSession) return leaveRole();
      exit.returnValue = '';
      exit.showModal();
    };
    exit.onclose = function () {
      if (exit.returnValue === 'leave') leaveRole();
    };
    document.getElementById('btn-close-tutor-profile').onclick = function () { profile.close(); };
    profile.onclose = function () {
      if (!tutorProfile.name) leaveRole();
    };
    document.getElementById('tutor-profile-form').onsubmit = function (event) {
      event.preventDefault();
      saveTutorProfile();
    };

    var btnEditProf = document.getElementById('btn-tutor-edit-profile');
    if (btnEditProf) btnEditProf.addEventListener('click', openTutorProfileModal);

    var btnCreateRoomEmpty = document.getElementById('btn-classroom-create-now');
    if (btnCreateRoomEmpty) btnCreateRoomEmpty.addEventListener('click', createTutorRoom);

    var btnShowCode = document.getElementById('btn-tutor-show-code');
    if (btnShowCode) btnShowCode.addEventListener('click', openCodeBoardModal);

    var btnCloseBoard = document.getElementById('btn-close-board-modal');
    if (btnCloseBoard) {
      btnCloseBoard.addEventListener('click', function () {
        var m = document.getElementById('room-code-modal');
        if (m) m.hidden = true;
      });
    }

    var btnCopyUrl = document.getElementById('btn-copy-join-url');
    if (btnCopyUrl) {
      btnCopyUrl.addEventListener('click', function () {
        if (!tutorSession) return;
        var u = getJoinUrl(tutorSession.roomCode);
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(u).then(function () { toast('Ссылка скопирована'); }).catch(function () {});
        }
      });
    }

    var btnSpawnStudent = document.getElementById('btn-tutor-spawn-student');
    if (btnSpawnStudent) {
      btnSpawnStudent.addEventListener('click', function () {
        if (!tutorSession || !tutorSession.roomCode) return;
        var stUrl = buildPageUrl('?role=student&room=' + encodeURIComponent(tutorSession.roomCode));
        window.open(stUrl, '_blank', 'noopener');
      });
    }

    var btnOpenProj = document.getElementById('btn-tutor-open-projector');
    if (btnOpenProj) {
      btnOpenProj.addEventListener('click', function () {
        if (!tutorSession) return;
        var projUrl = buildPageUrl('?role=projector&room=' + encodeURIComponent(tutorSession.roomCode));
        window.open(projUrl, '_blank', 'noopener');
      });
    }

    var btnPause = document.getElementById('btn-tutor-pause');
    if (btnPause) {
      btnPause.addEventListener('click', function () {
        var cur = Boolean(tutorState && tutorState.room && tutorState.room.isPaused);
        sendTutorControl('pause', { isPaused: !cur }, this);
      });
    }

    var btnCloseRoom = document.getElementById('btn-tutor-close-room');
    if (btnCloseRoom) {
      btnCloseRoom.addEventListener('click', function () {
        if (window.confirm('Закрыть комнату урока? Ученики будут отключены.')) {
          sendTutorControl('close', {}, this);
        }
      });
    }

    var btnGrantAll = document.getElementById('btn-classroom-grant-all');
    if (btnGrantAll) {
      btnGrantAll.addEventListener('click', function () {
        var sel = document.getElementById('classroom-bulk-case-select');
        grantCaseToAll(sel ? sel.value : 'basic', this);
      });
    }

    var btnResetLeg = document.getElementById('btn-classroom-reset-leg');
    if (btnResetLeg) {
      btnResetLeg.addEventListener('click', function () {
        sendTutorControl('reset-legendary', {}, this);
      });
    }

    var chkRoster = document.getElementById('chk-use-room-roster');
    if (chkRoster) {
      chkRoster.addEventListener('change', function () {
        useRoomRoster = this.checked;
        window.KiberArena.Teams.reset();
        if (window.KiberArena.Wheel && window.KiberArena.Wheel.refresh) {
          window.KiberArena.Wheel.refresh();
        }
      });
    }

    /* Проектор */
    var projMute = document.getElementById('btn-proj-mute');
    if (projMute) {
      projMute.addEventListener('click', function () {
        var a = window.KiberArena.Audio;
        a.unlock();
        var m = a.setMuted(!a.isMuted());
        this.textContent = m ? 'Без звука' : 'Звук';
      });
    }

    document.addEventListener('visibilitychange', function () {
      if (document.hidden && projectorConfettiRaf) {
        cancelAnimationFrame(projectorConfettiRaf);
        projectorConfettiRaf = null;
        var cv = document.getElementById('proj-confetti-canvas');
        cv.getContext('2d').clearRect(0, 0, cv.width, cv.height);
      }
      if (document.visibilityState === 'visible' && (currentMode === 'student' || currentMode === 'tutor' || currentMode === 'projector')) {
        runPollCycle();
      }
    });

    window.addEventListener('focus', function () {
      if (currentMode === 'student' || currentMode === 'tutor' || currentMode === 'projector') {
        runPollCycle();
      }
    });

    /* Мгновенная реакция соседних вкладок в локальном демо-режиме комнат */
    if (window.KiberArena.RoomMock && window.KiberArena.RoomMock.subscribe) {
      var mockRefreshTimer = null;
      window.KiberArena.RoomMock.subscribe(function (evt) {
        if (!isLocalDemoEnabled()) return;
        var targetRoom = evt && evt.roomCode ? evt.roomCode : '';
        var activeRoom = '';
        if (currentMode === 'tutor' && tutorSession) activeRoom = tutorSession.roomCode;
        else if (currentMode === 'student' && studentSession) activeRoom = studentSession.roomCode;
        else if (currentMode === 'projector') activeRoom = projectorCode;

        if (currentMode === 'entry') {
          var ci = document.getElementById('entry-room-code');
          if (ci && ci.value.length === 4 && (!targetRoom || targetRoom === ci.value)) {
            fetchRoomPreview(ci.value);
          }
          return;
        }
        if (!activeRoom || (targetRoom && targetRoom !== activeRoom)) return;
        if (mockRefreshTimer) clearTimeout(mockRefreshTimer);
        mockRefreshTimer = setTimeout(function () {
          if (!pollInFlight) runPollCycle();
        }, 40);
      });
    }
  }

  function init() {
    bindEvents();
    var params = getUrlParams();
    var canMultiplayer = isMultiplayerAvailable();

    if (location.hash === '#contracts') {
      openEntryScreen('');
      return;
    }
    if (!canMultiplayer) {
      /* Классический автономный режим 1 ПК (когда ROOM_API_URL пуст и ENABLE_LOCAL_ROOM_DEMO === false) */
      enterLocalMode();
      return;
    }

    if (params.role === 'local') {
      enterLocalMode();
    } else if (params.role === 'tutor') {
      enterTutorMode();
    } else if (params.role === 'projector') {
      enterProjectorRoomMode(params.room);
    } else if (params.role === 'student') {
      studentSession = readSessionJson(KEYS.STUDENT_SESSION, null);
      if (studentSession && (!params.room || studentSession.roomCode === params.room)) {
        enterStudentMode();
      } else {
        openEntryScreen(params.room);
      }
    } else {
      openEntryScreen(params.room);
    }
  }

  function isTutorInActiveRoom() {
    return currentMode === 'tutor' && Boolean(tutorSession && tutorSession.roomCode);
  }

  function shouldUseRoomRoster() {
    return isTutorInActiveRoom() && useRoomRoster;
  }

  function getRoomStudents() {
    var players = (tutorState && tutorState.players) || [];
    return players.map(function (p) {
      return {
        id: p.playerId,
        name: p.shortDisplayName || p.realName,
        realName: p.realName,
        isRoomPlayer: true,
        present: true
      };
    });
  }

  window.KiberArena.Room = {
    init: init,
    getHeartbeat: function () {
      if (currentMode !== 'student' || !studentSession) return {};
      return { playerId: studentSession.playerId, roomCode: studentSession.roomCode, playerToken: studentSession.playerToken };
    },
    getMode: function () { return currentMode; },
    isRoomApiEnabled: isRoomApiEnabled,
    isLocalDemoEnabled: isLocalDemoEnabled,
    isMultiplayerAvailable: isMultiplayerAvailable,
    getTutorStats: getTutorStats,
    contractRoom: function () {
      return isTutorInActiveRoom() ? { code: tutorSession.roomCode, players: getRoomStudents() } : null;
    },
    contractSignature: function () { return tutorProfile.name || ''; },
    refreshRoom: refreshRoom,
    isTutorInActiveRoom: isTutorInActiveRoom,
    shouldUseRoomRoster: shouldUseRoomRoster,
    getRoomStudents: getRoomStudents,
    grantCaseToPlayer: grantCaseToPlayer,
    syncStage: syncStage,
    enterTutorMode: enterTutorMode,
    enterLocalMode: enterLocalMode,
    openEntryScreen: openEntryScreen
  };
})();
