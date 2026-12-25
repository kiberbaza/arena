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

  /* Таймер контракта на проекторе / ученике */
  var syncedTimerInterval = null;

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

  function apiFetch(action, method, bodyOrParams) {
    var timeoutMs = (window.KiberArena.CONFIG && window.KiberArena.CONFIG.LIVE_TIMEOUT_MS) || 4000;
    var isGet = method === 'GET';
    var url = isGet ? buildApiUrl(action, bodyOrParams) : buildApiUrl(action);
    var ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, timeoutMs) : null;

    var opts = {
      method: method,
      cache: 'no-store'
    };
    if (ctrl) opts.signal = ctrl.signal;
    if (!isGet) {
      opts.headers = { 'Content-Type': 'application/json' };
      opts.body = JSON.stringify(bodyOrParams || {});
    }

    return fetch(url, opts)
      .then(function (res) {
        return res.json().catch(function () { return { ok: false, error: 'HTTP ' + res.status }; })
          .then(function (data) {
            data._httpStatus = res.status;
            return data;
          });
      })
      .finally(function () {
        if (timer) clearTimeout(timer);
      });
  }

  /* Единая транспортная обертка: реальный Yandex Cloud или локальный RoomMock */
  function apiRequest(action, method, bodyOrParams) {
    if (isRoomApiEnabled()) {
      return apiFetch(action, method, bodyOrParams);
    }
    if (isLocalDemoEnabled()) {
      return Promise.resolve().then(function () {
        return window.KiberArena.RoomMock.handle(action, method, bodyOrParams);
      });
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

  function formatMMSS(sec) {
    var s = Math.max(0, Math.floor(sec));
    var mm = Math.floor(s / 60);
    var ss = s % 60;
    return (mm < 10 ? '0' : '') + mm + ':' + (ss < 10 ? '0' : '') + ss;
  }

  /* ==================== ПЕРЕКЛЮЧЕНИЕ ОБОЛОЧЕК РОЛЕЙ ==================== */
  function setShellVisibility(mode) {
    currentMode = mode;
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
  function stopPolling() {
    if (pollTimer) {
      clearTimeout(pollTimer);
      pollTimer = null;
    }
    pollInFlight = false;
  }

  function scheduleNextPoll() {
    if (pollTimer) clearTimeout(pollTimer);
    var baseMs = (window.KiberArena.CONFIG && window.KiberArena.CONFIG.POLL_INTERVAL_MS) || 2500;
    /* Пока вкладка ученика открыта (даже в фоне), продолжаем редкий heartbeat, чтобы не уходить в AFK */
    var ms = (document.visibilityState === 'hidden' && currentMode === 'student') ? 20000 : baseMs;
    pollTimer = setTimeout(runPollCycle, ms);
  }

  function runPollCycle() {
    if (pollInFlight) return;
    if (document.visibilityState === 'hidden' && currentMode !== 'student' && !isLocalDemoEnabled()) {
      scheduleNextPoll();
      return;
    }

    var promise = null;
    if (currentMode === 'student' && studentSession) {
      promise = pollStudentState();
    } else if (currentMode === 'tutor' && tutorSession) {
      promise = pollTutorState();
    } else if (currentMode === 'projector' && projectorCode) {
      promise = pollProjectorState();
    } else {
      return;
    }

    pollInFlight = true;
    promise
      .then(function () {
        setReconnectBadge(false);
      })
      .catch(function () {
        setReconnectBadge(true);
      })
      .finally(function () {
        pollInFlight = false;
        if (currentMode === 'student' || currentMode === 'tutor' || currentMode === 'projector') {
          scheduleNextPoll();
        }
      });
  }

  /* ==================== 1. ЭКРАН ВХОДА (ENTRY) ==================== */
  var entryPreviewData = null;
  var entrySelectedPresetName = '';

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
      if (!nameInput.value && lastName) nameInput.value = lastName;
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
      setTimeout(function () { codeInput.focus(); }, 50);
      if (prefillCode && prefillCode.length === 4) {
        fetchRoomPreview(prefillCode);
      } else {
        renderEntryPreview(null, '');
      }
    }
  }

  function renderEntryPreview(preview, errText) {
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

        var chips = presetsList.querySelectorAll('[data-preset-name]');
        for (var i = 0; i < chips.length; i++) {
          chips[i].addEventListener('click', function () {
            entrySelectedPresetName = this.getAttribute('data-preset-name');
            for (var k = 0; k < chips.length; k++) chips[k].classList.remove('active');
            this.classList.add('active');
            manualWrap.hidden = true;
          });
        }
        var otherBtn = document.getElementById('btn-entry-other-name');
        if (otherBtn) {
          otherBtn.addEventListener('click', function () {
            entrySelectedPresetName = '';
            for (var k = 0; k < chips.length; k++) chips[k].classList.remove('active');
            manualWrap.hidden = false;
            var inp = document.getElementById('entry-student-name');
            if (inp) inp.focus();
          });
        }
      } else {
        presetsWrap.hidden = true;
        manualWrap.hidden = false;
      }
    }
  }

  function fetchRoomPreview(code) {
    if (!isMultiplayerAvailable()) return;
    apiRequest('room-preview', 'GET', { roomCode: code })
      .then(function (res) {
        if (res && res.ok && res.preview) {
          renderEntryPreview(res.preview, '');
        } else {
          renderEntryPreview(null, (res && res.error) || 'Комната не найдена');
        }
      })
      .catch(function () {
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
      btn.textContent = 'ВХОДИМ...';
    }

    apiRequest('room-join', 'POST', { roomCode: code, realName: chosenName })
      .then(function (res) {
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
          btn.textContent = 'ВОЙТИ В АРЕНУ';
        }
      });
  }

  /* ==================== 2. РЕЖИМ УЧЕНИКА ==================== */
  function enterStudentMode() {
    if (!studentSession || !studentSession.roomCode || !studentSession.playerToken) {
      openEntryScreen('');
      return;
    }
    setUrlRole('student', studentSession.roomCode);
    setShellVisibility('student');
    switchStudentTab('cases');
    updateStudentHeader();
    runPollCycle();
  }

  function switchStudentTab(tabName) {
    var btns = document.querySelectorAll('[data-student-tab]');
    for (var i = 0; i < btns.length; i++) {
      btns[i].classList.toggle('active', btns[i].getAttribute('data-student-tab') === tabName);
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
        : (studentSession ? studentSession.realName : 'Ученик');
      nameEl.textContent = display;
    }
  }

  function pollStudentState() {
    return apiRequest('room-state', 'GET', {
      roomCode: studentSession.roomCode,
      role: 'student',
      token: studentSession.playerToken
    }).then(function (res) {
      if (!res || !res.ok) {
        if (res && (res.closed || res.kicked || res._httpStatus === 404 || res._httpStatus === 403 || res._httpStatus === 401)) {
          stopPolling();
          writeSessionJson(KEYS.STUDENT_SESSION, null);
          studentSession = null;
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
    });
  }

  function renderStudentUi() {
    if (!studentState) return;
    updateStudentHeader();

    /* Заморозка урока */
    var pauseOv = document.getElementById('student-pause-overlay');
    if (pauseOv) pauseOv.hidden = !(studentState.room && studentState.room.isPaused);

    /* Блок «Тебе прилетел кейс!» с плавным раскрытием и закрытием без рывков */
    var grants = studentState.pendingGrants || [];
    var banner = document.getElementById('student-grants-banner');
    var grantsList = document.getElementById('student-grants-list');
    var grantsTitle = document.getElementById('student-grants-title');
    var tabCount = document.getElementById('student-grants-count');

    if (tabCount) {
      tabCount.textContent = String(grants.length);
      tabCount.hidden = grants.length === 0;
    }

    if (banner && grantsList && !openingGrantId) {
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
        grantsList.innerHTML = grants.map(function (gr) {
          var cObj = window.KiberArena.Storage.getCaseById(gr.caseId);
          var vis = window.KiberArena.PRESETS.renderCaseVisual(cObj);
          var isBusy = openingGrantId === gr.grantId;
          var badgeTxt = gr.reason === 'reroll'
            ? 'РЕРОЛЛ · ' + ((cObj && cObj.badge) || 'КЕЙС')
            : (gr.reason === 'upgrade' ? 'АПГРЕЙД · ' + ((cObj && cObj.badge) || 'КЕЙС') : ((cObj && cObj.badge) || 'КЕЙС'));
          return '<div class="grant-ticket-card' + (isBusy ? ' is-launching' : '') + '" style="--case-accent:' + escapeHtml((cObj && cObj.accent) || '#06B6D4') + '">' +
            '<div class="grant-ticket-visual">' + vis + '</div>' +
            '<div class="grant-ticket-info">' +
              '<div class="grant-ticket-badge">' + escapeHtml(badgeTxt) + '</div>' +
              '<div class="grant-ticket-name">' + escapeHtml((cObj && cObj.name) || gr.caseId) + '</div>' +
            '</div>' +
            '<button type="button" class="btn-cta btn-cta-orange grant-open-btn" data-open-grant="' + escapeHtml(gr.grantId) + '" data-grant-case="' + escapeHtml(gr.caseId) + '"' + (isBusy ? ' disabled' : '') + '>' +
              (isBusy ? 'ЗАПУСКАЕМ...' : 'ОТКРЫТЬ КЕЙС') +
            '</button>' +
          '</div>';
        }).join('');

        var btns = grantsList.querySelectorAll('[data-open-grant]');
        for (var i = 0; i < btns.length; i++) {
          btns[i].addEventListener('click', function () {
            openStudentGrant(this.getAttribute('data-open-grant'), this.getAttribute('data-grant-case'));
          });
        }
      }
    }

    /* Вкладка «Мои награды» + разблокировка ника */
    var canNick = Boolean(studentState.me && studentState.me.canSetNickname);
    var nickPanel = document.getElementById('student-nick-panel');
    var nickInput = document.getElementById('student-nick-input');
    if (nickPanel) nickPanel.hidden = !canNick;
    if (nickInput && document.activeElement !== nickInput && studentState.me && studentState.me.nickname) {
      nickInput.value = studentState.me.nickname;
    }

    var rewardsWrap = document.getElementById('student-rewards-list');
    var drops = studentState.myDrops || [];
    if (rewardsWrap) {
      if (drops.length === 0) {
        rewardsWrap.innerHTML = '<div class="empty-note">Пока нет открытых наград - дождись кейса от тьютора!</div>';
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

  function openStudentGrant(grantId, caseId) {
    if (!studentSession || !grantId || openingGrantId) return;
    if (studentState && studentState.room && studentState.room.isPaused) {
      toast('Урок на паузе - внимание на тьютора');
      return;
    }
    if (window.KiberArena.Cases && window.KiberArena.Cases.isSpinning()) return;

    openingGrantId = grantId;
    renderStudentUi();
    if (window.KiberArena.Audio) window.KiberArena.Audio.unlock();

    apiRequest('room-open-case', 'POST', {
      roomCode: studentSession.roomCode,
      playerToken: studentSession.playerToken,
      grantId: grantId
    })
      .then(function (res) {
        if (!res || !res.ok || !res.winningItemId) {
          openingGrantId = '';
          toast((res && res.error) || 'Не удалось открыть кейс');
          renderStudentUi();
          return;
        }

        /* Запускаем родную рулетку js/cases.js строго с серверным winningItemId */
        if (window.KiberArena.Cases && window.KiberArena.Cases.spin) {
          /* Плавно сворачиваем баннер сразу при старте крутки (если других грантов нет) */
          var curBanner = document.getElementById('student-grants-banner');
          if (studentState && Array.isArray(studentState.pendingGrants)) {
            studentState.pendingGrants = studentState.pendingGrants.filter(function (g) {
              return g.grantId !== grantId;
            });
            if (curBanner && studentState.pendingGrants.length === 0) {
              curBanner.classList.remove('is-open');
              curBanner.setAttribute('aria-hidden', 'true');
            }
          }
          window.KiberArena.Cases.spin({
            forcedCaseId: res.caseId || caseId,
            forcedWinningItemId: res.winningItemId,
            recipientName: (studentState && studentState.me && studentState.me.displayName) || studentSession.realName,
            isStudentRoom: true,
            unlockedNicknameNow: Boolean(res.unlockedNicknameNow),
            bonusGrant: res.bonusGrant || null,
            onOpenBonusGrant: function (bg) {
              if (!bg || !bg.grantId) return;
              openingGrantId = '';
              openStudentGrant(bg.grantId, bg.caseId);
            },
            onFinished: function () {
              openingGrantId = '';
              pollStudentState().catch(function () {});
            }
          });
        } else {
          openingGrantId = '';
        }
      })
      .catch(function () {
        openingGrantId = '';
        toast('Ошибка сети при открытии кейса');
        renderStudentUi();
      });
  }

  function saveStudentNickname(rawNick) {
    if (!studentSession) return;
    var nick = String(rawNick || '').trim();
    if (!nick) {
      toast('Впиши игровой ник');
      return;
    }
    apiRequest('room-set-nick', 'POST', {
      roomCode: studentSession.roomCode,
      playerToken: studentSession.playerToken,
      nickname: nick
    }).then(function (res) {
      if (!res || !res.ok) {
        toast((res && res.error) || 'Не удалось сохранить ник');
        return;
      }
      toast('Новый ник сохранен: ' + res.nickname);
      var box = document.getElementById('win-nick-unlock-box');
      if (box) box.hidden = true;
      pollStudentState().catch(function () {});
    }).catch(function () {
      toast('Ошибка сети при сохранении ника');
    });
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
      if (!myTeam) {
        teamWrap.innerHTML = '<div class="empty-note">Команды еще не распределены - дождись запуска «Сражений» у тьютора.</div>';
      } else {
        teamWrap.innerHTML = '<div class="team-card" style="--team-color:' + escapeHtml(myTeam.color || '#06B6D4') + '">' +
          '<div class="team-card-head"><div class="team-name">' + escapeHtml(myTeam.name) + '</div><span class="team-tag mono">' + escapeHtml(myTeam.tag || 'TEAM') + '</span></div>' +
          '<div class="team-members">' + myTeam.members.map(function (m) {
            var isMe = m.id === meId || m.name === meReal;
            return '<div class="team-member-btn' + (isMe ? ' is-selected' : '') + '"><span>' + escapeHtml(m.name) + '</span>' + (isMe ? '<span class="mono" style="font-size:11px">ТЫ</span>' : '') + '</div>';
          }).join('') + '</div></div>';
      }
    }

    if (chWrap) {
      if (stage.mode === 'challenge' && stage.challenge) {
        var ch = stage.challenge;
        var rem = computeSyncedRemaining(stage.timer);
        chWrap.innerHTML = '<div class="mission-card student-mission-mini">' +
          '<div class="mission-meta-row">' +
            '<span class="mission-cat-badge">' + escapeHtml(ch.categoryLabel || 'КОНТРАКТ') + '</span>' +
            '<span class="mission-reward-badge">' + escapeHtml(ch.reward || '') + '</span>' +
          '</div>' +
          '<h3 class="mission-title" style="font-size:22px">' + escapeHtml(ch.title) + '</h3>' +
          '<p class="mission-desc" style="font-size:14.5px">' + escapeHtml(ch.description) + '</p>' +
          '<div class="timer-display mono synced-timer-val" data-synced-timer="student" style="font-size:34px">' + formatMMSS(rem) + '</div>' +
        '</div>';
      } else {
        chWrap.innerHTML = '<div class="empty-note">Активного контракта на класс пока нет.</div>';
      }
    }
  }

  function computeSyncedRemaining(timerObj) {
    if (!timerObj) return 0;
    var base = Number(timerObj.remainingSeconds) || 0;
    if (!timerObj.running) return base;
    var elapsed = Math.floor((Date.now() - (Number(timerObj.syncedAt) || Date.now())) / 1000);
    return Math.max(0, base - Math.max(0, elapsed));
  }

  /* ==================== 3. ПУЛЬТ ТЬЮТОРА ==================== */
  function enterTutorMode() {
    tutorProfile = readJson(KEYS.TUTOR_PROFILE, { name: '', city: '' }) || { name: '', city: '' };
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
    if (modal) modal.hidden = false;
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
    tutorProfile = { name: nm.slice(0, 24), city: String(cityInp ? cityInp.value : '').trim().slice(0, 24) };
    writeJson(KEYS.TUTOR_PROFILE, tutorProfile);
    if (modal) modal.hidden = true;
    renderTutorBar();
    if (window.KiberArena.Tour && window.KiberArena.Tour.maybeStartAuto) {
      window.KiberArena.Tour.maybeStartAuto('tutor');
    }
  }

  function renderTutorBar() {
    var createWrap = document.getElementById('tutor-bar-create');
    var activeWrap = document.getElementById('tutor-bar-active');
    var groupSel = document.getElementById('tutor-preset-group-select');
    var tutorNameEl = document.getElementById('tutor-bar-name');
    var codeBtn = document.getElementById('btn-tutor-show-code');
    var countEl = document.getElementById('tutor-room-players-count');
    var pauseBtn = document.getElementById('btn-tutor-pause');

    if (tutorNameEl) {
      tutorNameEl.textContent = 'Тьютор: ' + (tutorProfile.name || 'Не указан');
    }

    if (groupSel) {
      var groups = window.KiberArena.Storage.getGroups();
      groupSel.innerHTML = '<option value="">Без списка (ручной ввод имени)</option>' +
        groups.map(function (g) {
          return '<option value="' + escapeHtml(g.id) + '">' + escapeHtml(g.name) + ' (' + g.students.length + ')</option>';
        }).join('');
    }

    var hasRoom = Boolean(tutorSession && tutorSession.roomCode);
    var demoMode = isLocalDemoEnabled();
    var demoBadge = document.getElementById('tutor-demo-badge');
    var spawnBtn = document.getElementById('btn-tutor-spawn-student');

    if (createWrap) createWrap.hidden = hasRoom;
    if (activeWrap) activeWrap.hidden = !hasRoom;
    if (demoBadge) demoBadge.hidden = !demoMode;
    if (spawnBtn) spawnBtn.hidden = !(hasRoom && demoMode);

    if (hasRoom) {
      if (codeBtn) codeBtn.textContent = 'КОД: ' + tutorSession.roomCode;
      var players = (tutorState && tutorState.players) || [];
      if (countEl) countEl.textContent = 'В классе: ' + players.length;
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

    var btn = document.getElementById('btn-tutor-create-room');
    if (btn) { btn.disabled = true; btn.textContent = 'Создаем...'; }

    apiRequest('room-create', 'POST', {
      tutorName: tutorProfile.name,
      city: tutorProfile.city,
      presetNames: presetNames
    })
      .then(function (res) {
        if (!res || !res.ok) {
          toast((res && res.error) || 'Не удалось создать комнату');
          return;
        }
        tutorSession = { roomCode: res.roomCode, tutorToken: res.tutorToken };
        tutorState = { room: res.room, players: [], drops: [], activeCount: 0, liveEligible: false };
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
        if (btn) { btn.disabled = false; btn.textContent = 'Создать комнату урока'; }
      });
  }

  function pollTutorState() {
    return apiRequest('room-state', 'GET', {
      roomCode: tutorSession.roomCode,
      role: 'tutor',
      token: tutorSession.tutorToken
    }).then(function (res) {
      if (!res || !res.ok) {
        if (res && (res.closed || res._httpStatus === 404 || res._httpStatus === 403)) {
          stopPolling();
          writeSessionJson(KEYS.TUTOR_SESSION, null);
          tutorSession = null;
          tutorState = null;
          setUrlRole('tutor', '');
          renderTutorBar();
          renderClassroomPanel();
          toast('Комната урока завершена');
        }
        return;
      }
      tutorState = res;
      renderTutorBar();
      renderClassroomPanel();
      if (window.KiberArena.Wheel && window.KiberArena.Wheel.refresh) {
        window.KiberArena.Wheel.refresh();
      }
    });
  }

  function renderClassroomPanel() {
    var emptyCard = document.getElementById('classroom-no-room');
    var bodyWrap = document.getElementById('classroom-active-body');
    var hasRoom = Boolean(tutorSession && tutorSession.roomCode);

    if (emptyCard) emptyCard.hidden = hasRoom;
    if (bodyWrap) bodyWrap.hidden = !hasRoom;
    if (!hasRoom) return;

    var room = (tutorState && tutorState.room) || { legendaryLimit: 1, legendaryUsed: 0, legendaryRemaining: 1 };
    var players = (tutorState && tutorState.players) || [];
    var drops = (tutorState && tutorState.drops) || [];
    var liveOk = Boolean(tutorState && tutorState.liveEligible);

    var liveBadge = document.getElementById('classroom-live-status');
    if (liveBadge) {
      liveBadge.textContent = liveOk ? 'В эфире LIVE' : 'Локальная комната (< 3 учеников)';
      liveBadge.className = 'classroom-live-pill ' + (liveOk ? 'is-live' : 'is-local');
    }

    var legBadge = document.getElementById('classroom-legendary-pill');
    if (legBadge) {
      legBadge.textContent = 'Легендарка: ' + room.legendaryRemaining + '/' + room.legendaryLimit;
    }

    var rosterChk = document.getElementById('chk-use-room-roster');
    if (rosterChk) rosterChk.checked = useRoomRoster;

    /* Список подключенных учеников */
    var plWrap = document.getElementById('classroom-players-list');
    if (plWrap) {
      if (players.length === 0) {
        plWrap.innerHTML = '<div class="empty-note">Пока никто не вошел - покажи классу код <strong>' + escapeHtml(tutorSession.roomCode) + '</strong>!</div>';
      } else {
        plWrap.innerHTML = players.map(function (pl) {
          return '<div class="classroom-player-row">' +
            '<div class="cp-ident">' +
              '<span class="cp-dot ' + (pl.online ? 'is-on' : 'is-off') + '" title="' + (pl.online ? 'Онлайн' : 'Неактивен') + '"></span>' +
              '<span class="cp-name">' + escapeHtml(pl.displayName) + '</span>' +
              (pl.pendingCount > 0 ? '<span class="cp-pending mono" title="Нераскрытые кейсы">' + pl.pendingCount + ' кейс.</span>' : '') +
            '</div>' +
            '<div class="cp-actions">' +
              '<button type="button" class="cp-grant-btn g-basic" data-grant-pl="' + escapeHtml(pl.playerId) + '" data-grant-case="basic" data-pl-name="' + escapeHtml(pl.shortDisplayName) + '">+ Баз</button>' +
              '<button type="button" class="cp-grant-btn g-gold" data-grant-pl="' + escapeHtml(pl.playerId) + '" data-grant-case="gold" data-pl-name="' + escapeHtml(pl.shortDisplayName) + '">+ Зол</button>' +
              '<button type="button" class="cp-grant-btn g-team" data-grant-pl="' + escapeHtml(pl.playerId) + '" data-grant-case="team" data-pl-name="' + escapeHtml(pl.shortDisplayName) + '">+ Ком</button>' +
              '<button type="button" class="cp-grant-btn g-boss" data-grant-pl="' + escapeHtml(pl.playerId) + '" data-grant-case="boss" data-pl-name="' + escapeHtml(pl.shortDisplayName) + '">+ Босс</button>' +
              '<button type="button" class="btn-ghost-sm cp-rename-btn" data-rename-pl="' + escapeHtml(pl.playerId) + '" data-cur-name="' + escapeHtml(pl.realName) + '" title="Переименовать">Изм.</button>' +
              '<button type="button" class="btn-danger-ghost btn-sm cp-kick-btn" data-kick-pl="' + escapeHtml(pl.playerId) + '" title="Удалить из комнаты">&times;</button>' +
            '</div>' +
          '</div>';
        }).join('');

        var gBtns = plWrap.querySelectorAll('[data-grant-pl]');
        for (var i = 0; i < gBtns.length; i++) {
          gBtns[i].addEventListener('click', function () {
            grantCaseToPlayer(this.getAttribute('data-grant-pl'), this.getAttribute('data-grant-case'), this.getAttribute('data-pl-name'));
          });
        }
        var rBtns = plWrap.querySelectorAll('[data-rename-pl]');
        for (var j = 0; j < rBtns.length; j++) {
          rBtns[j].addEventListener('click', function () {
            var pid = this.getAttribute('data-rename-pl');
            var cur = this.getAttribute('data-cur-name');
            var next = window.prompt('Новое имя ученика:', cur);
            if (next && next.trim()) {
              sendTutorControl('rename-player', { playerId: pid, realName: next.trim() });
            }
          });
        }
        var kBtns = plWrap.querySelectorAll('[data-kick-pl]');
        for (var k = 0; k < kBtns.length; k++) {
          kBtns[k].addEventListener('click', function () {
            sendTutorControl('kick-player', { playerId: this.getAttribute('data-kick-pl') });
          });
        }
      }
    }

    /* Серверный «Журнал выдачи» (античит) + сводка киберонов */
    var logWrap = document.getElementById('classroom-drops-log');
    var sumWrap = document.getElementById('classroom-kiberons-summary');

    if (logWrap) {
      if (drops.length === 0) {
        logWrap.innerHTML = '<div class="empty-note">Серверные открытия учеников появятся здесь в реальном времени.</div>';
      } else {
        logWrap.innerHTML = drops.map(function (d) {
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
        }).join('');

        var cBtns = logWrap.querySelectorAll('[data-claim-id]');
        for (var c = 0; c < cBtns.length; c++) {
          cBtns[c].addEventListener('click', function () {
            var did = this.getAttribute('data-claim-id');
            var val = this.getAttribute('data-claim-val') === '1';
            apiRequest('room-claim', 'POST', {
              roomCode: tutorSession.roomCode,
              tutorToken: tutorSession.tutorToken,
              dropId: did,
              claimed: val
            }).then(function () { pollTutorState().catch(function () {}); });
          });
        }
      }
    }

    if (sumWrap) {
      var map = {};
      for (var s = 0; s < drops.length; s++) {
        var dr = drops[s];
        var key = dr.realName || dr.displayName;
        if (!map[key]) map[key] = { name: key, cases: 0, kiberons: 0 };
        map[key].cases += 1;
        map[key].kiberons += Number(dr.kiberons) || 0;
      }
      var list = Object.keys(map).map(function (k) { return map[k]; });
      list.sort(function (a, b) { return b.kiberons - a.kiberons || b.cases - a.cases; });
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

  function grantCaseToPlayer(playerId, caseId, studentName) {
    if (!tutorSession) return;
    apiRequest('room-grant', 'POST', {
      roomCode: tutorSession.roomCode,
      tutorToken: tutorSession.tutorToken,
      playerId: playerId,
      caseId: caseId
    }).then(function (res) {
      if (res && res.ok) {
        toast('Кейс отправлен ученику ' + (studentName || ''));
        pollTutorState().catch(function () {});
      } else {
        toast((res && res.error) || 'Ошибка выдачи кейса');
      }
    }).catch(function () { toast('Ошибка сети'); });
  }

  function grantCaseToAll(caseId) {
    if (!tutorSession) return;
    apiRequest('room-grant-all', 'POST', {
      roomCode: tutorSession.roomCode,
      tutorToken: tutorSession.tutorToken,
      caseId: caseId
    }).then(function (res) {
      if (res && res.ok) {
        toast('Выдано кейсов всему классу: ' + res.count);
        pollTutorState().catch(function () {});
      } else {
        toast((res && res.error) || 'Нет учеников в комнате');
      }
    }).catch(function () { toast('Ошибка сети'); });
  }

  function sendTutorControl(command, payload) {
    if (!tutorSession) return Promise.resolve();
    return apiRequest('room-control', 'POST', {
      roomCode: tutorSession.roomCode,
      tutorToken: tutorSession.tutorToken,
      command: command,
      payload: payload || {}
    }).then(function (res) {
      if (res && res.ok) {
        if (command === 'close') {
          stopPolling();
          writeSessionJson(KEYS.TUTOR_SESSION, null);
          tutorSession = null;
          tutorState = null;
          setUrlRole('tutor', '');
          renderTutorBar();
          renderClassroomPanel();
          toast('Комната закрыта');
        } else if (command !== 'sync-stage') {
          pollTutorState().catch(function () {});
        }
      }
    }).catch(function () {});
  }

  function syncStage(stagePayload) {
    if (currentMode !== 'tutor' || !tutorSession) return;
    sendTutorControl('sync-stage', stagePayload);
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

  function pollProjectorState() {
    return apiRequest('room-state', 'GET', {
      roomCode: projectorCode,
      role: 'projector'
    }).then(function (res) {
      if (!res || !res.ok) {
        if (res && res.closed) {
          var st = document.getElementById('proj-stage-main');
          if (st) st.innerHTML = '<div class="proj-empty-banner">Комната урока ' + escapeHtml(projectorCode) + ' закрыта</div>';
          stopPolling();
        }
        return;
      }
      projectorState = res;
      renderProjectorUi();
      checkProjectorSpotlights(res.recentDrops || [], res.serverTime || Date.now());
    });
  }

  function renderProjectorUi() {
    if (!projectorState) return;
    var players = projectorState.players || [];
    var drops = projectorState.recentDrops || [];
    var stage = projectorState.stage || { mode: 'lobby' };

    var cntEl = document.getElementById('proj-players-count');
    if (cntEl) cntEl.textContent = 'В классе: ' + players.length;

    var mainEl = document.getElementById('proj-stage-main');
    if (!mainEl) return;

    if (stage.mode === 'teams' && Array.isArray(stage.teams) && stage.teams.length > 0) {
      mainEl.innerHTML = '<div class="proj-stage-heading">СРАЖЕНИЯ - КОМАНДЫ УРОКА</div>' +
        '<div class="proj-teams-grid">' +
        stage.teams.map(function (tm) {
          return '<article class="team-card" style="--team-color:' + escapeHtml(tm.color || '#06B6D4') + '">' +
            '<div class="team-card-head"><div class="team-name">' + escapeHtml(tm.name) + '</div><span class="team-tag mono">' + escapeHtml(tm.tag || '') + '</span></div>' +
            '<div class="team-members">' + (tm.members || []).map(function (m) {
              return '<div class="team-member-btn"><span>' + escapeHtml(m.name) + '</span></div>';
            }).join('') + '</div></article>';
        }).join('') + '</div>';
      return;
    }

    if (stage.mode === 'challenge' && stage.challenge) {
      var ch = stage.challenge;
      var rem = computeSyncedRemaining(stage.timer);
      mainEl.innerHTML = '<div class="proj-challenge-wrap">' +
        '<article class="mission-card proj-mission-card">' +
          '<div class="mission-meta-row">' +
            '<span class="mission-cat-badge">' + escapeHtml(ch.categoryLabel || 'КОНТРАКТ') + '</span>' +
            '<span class="mission-age-badge mono">' + escapeHtml((ch.age || '6-14') + ' лет') + '</span>' +
            '<span class="mission-reward-badge">' + escapeHtml(ch.reward || '') + '</span>' +
          '</div>' +
          '<h2 class="mission-title">' + escapeHtml(ch.title) + '</h2>' +
          '<p class="mission-desc">' + escapeHtml(ch.description) + '</p>' +
          '<div class="timer-display mono synced-timer-val" data-synced-timer="projector">' + formatMMSS(rem) + '</div>' +
        '</article></div>';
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
    var playersHtml = players.length === 0
      ? '<div class="proj-waiting-box">Заходи с ноутбука и вводи код <strong class="mono">' + escapeHtml(projectorCode) + '</strong></div>'
      : '<div class="proj-players-grid">' + players.map(function (p) {
          var init = String(p.displayName || 'К').slice(0, 2).toUpperCase();
          return '<div class="proj-player-tile' + (p.online ? '' : ' is-off') + '">' +
            '<span class="proj-avatar mono">' + escapeHtml(init) + '</span>' +
            '<span class="proj-player-name">' + escapeHtml(p.displayName) + '</span>' +
          '</div>';
        }).join('') + '</div>';

    var topDrops = drops.slice(0, 6);
    var dropsHtml = topDrops.length === 0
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

    mainEl.innerHTML = '<div class="proj-lobby-layout">' +
      '<div class="proj-col-players"><div class="proj-col-title">УЧЕНИКИ В КОМНАТЕ</div>' + playersHtml + '</div>' +
      '<div class="proj-col-drops"><div class="proj-col-title">НАГРАДЫ УРОКА</div><div class="proj-drops-list">' + dropsHtml + '</div></div>' +
    '</div>';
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
    var cv = document.getElementById('proj-confetti-canvas');
    if (!cv) return;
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
      if (alive > 0) projectorConfettiRaf = requestAnimationFrame(step);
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
    /* Вход */
    var codeInput = document.getElementById('entry-room-code');
    if (codeInput) {
      codeInput.addEventListener('input', function () {
        var clean = this.value.replace(/\D/g, '').slice(0, 4);
        if (this.value !== clean) this.value = clean;
        if (clean.length === 4) fetchRoomPreview(clean);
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

    var stMute = document.getElementById('btn-student-mute');
    if (stMute) {
      stMute.addEventListener('click', function () {
        var a = window.KiberArena.Audio;
        a.unlock();
        var m = a.setMuted(!a.isMuted());
        this.textContent = m ? 'Без звука' : 'Звук';
      });
    }

    var stLeave = document.getElementById('btn-student-leave');
    if (stLeave) {
      stLeave.addEventListener('click', function () {
        stopPolling();
        writeSessionJson(KEYS.STUDENT_SESSION, null);
        studentSession = null;
        studentState = null;
        setUrlRole('', '');
        openEntryScreen('');
      });
    }

    var btnSaveNick = document.getElementById('btn-student-save-nick');
    if (btnSaveNick) {
      btnSaveNick.addEventListener('click', function () {
        var inp = document.getElementById('student-nick-input');
        saveStudentNickname(inp ? inp.value : '');
      });
    }

    var btnWinNick = document.getElementById('btn-win-save-nick');
    if (btnWinNick) {
      btnWinNick.addEventListener('click', function () {
        var inp = document.getElementById('win-nick-input');
        saveStudentNickname(inp ? inp.value : '');
      });
    }

    /* Тьютор */
    var btnSaveProf = document.getElementById('btn-save-tutor-profile');
    if (btnSaveProf) btnSaveProf.addEventListener('click', saveTutorProfile);

    var btnEditProf = document.getElementById('btn-tutor-edit-profile');
    if (btnEditProf) btnEditProf.addEventListener('click', openTutorProfileModal);

    var btnCreateRoom = document.getElementById('btn-tutor-create-room');
    if (btnCreateRoom) btnCreateRoom.addEventListener('click', createTutorRoom);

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
        window.open(stUrl, '_blank');
      });
    }

    var btnOpenProj = document.getElementById('btn-tutor-open-projector');
    if (btnOpenProj) {
      btnOpenProj.addEventListener('click', function () {
        if (!tutorSession) return;
        var projUrl = buildPageUrl('?role=projector&room=' + encodeURIComponent(tutorSession.roomCode));
        window.open(projUrl, '_blank');
      });
    }

    var btnPause = document.getElementById('btn-tutor-pause');
    if (btnPause) {
      btnPause.addEventListener('click', function () {
        var cur = Boolean(tutorState && tutorState.room && tutorState.room.isPaused);
        sendTutorControl('pause', { isPaused: !cur });
      });
    }

    var btnCloseRoom = document.getElementById('btn-tutor-close-room');
    if (btnCloseRoom) {
      btnCloseRoom.addEventListener('click', function () {
        if (window.confirm('Закрыть комнату урока? Ученики будут отключены.')) {
          sendTutorControl('close', {});
        }
      });
    }

    var btnGrantAll = document.getElementById('btn-classroom-grant-all');
    if (btnGrantAll) {
      btnGrantAll.addEventListener('click', function () {
        var sel = document.getElementById('classroom-bulk-case-select');
        grantCaseToAll(sel ? sel.value : 'basic');
      });
    }

    var btnResetLeg = document.getElementById('btn-classroom-reset-leg');
    if (btnResetLeg) {
      btnResetLeg.addEventListener('click', function () {
        sendTutorControl('reset-legendary', {});
        toast('Лимит Легендарки в комнате сброшен');
      });
    }

    var chkRoster = document.getElementById('chk-use-room-roster');
    if (chkRoster) {
      chkRoster.addEventListener('change', function () {
        useRoomRoster = this.checked;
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

    /* Ежесекундный тик синхронизированного таймера контракта для ученика и проектора */
    syncedTimerInterval = setInterval(function () {
      if (currentMode === 'student' && studentState && studentState.stage && studentState.stage.timer) {
        var el = document.querySelector('[data-synced-timer="student"]');
        if (el) el.textContent = formatMMSS(computeSyncedRemaining(studentState.stage.timer));
      }
      if (currentMode === 'projector' && projectorState && projectorState.stage && projectorState.stage.timer) {
        var pel = document.querySelector('[data-synced-timer="projector"]');
        if (pel) pel.textContent = formatMMSS(computeSyncedRemaining(projectorState.stage.timer));
      }
    }, 1000);

    document.addEventListener('visibilitychange', function () {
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
    getMode: function () { return currentMode; },
    isRoomApiEnabled: isRoomApiEnabled,
    isLocalDemoEnabled: isLocalDemoEnabled,
    isMultiplayerAvailable: isMultiplayerAvailable,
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
