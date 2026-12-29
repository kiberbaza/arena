/* KiberБАЗА | Арена - Хранилище состояния, групп, кейсов, истории урока и JSON экспорт/импорт */
(function () {
  'use strict';

  window.KiberArena = window.KiberArena || {};

  var KEYS = {
    GROUPS: 'kiberarena_groups_v1',
    ACTIVE_GROUP: 'kiberarena_active_group_v1',
    CASES: 'kiberarena_cases_v2',
    PRESETS_VERSION: 'kiberarena_presets_version',
    LESSON: 'kiberarena_lesson_v1',
    SETTINGS: 'kiberarena_settings_v1',
    THEME: 'kiberarena_theme'
  };

  function deepClone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function uid(prefix) {
    return (prefix || 'id') + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7);
  }

  function readJson(key, fallback) {
    try {
      var raw = localStorage.getItem(key);
      if (!raw) return fallback;
      var parsed = JSON.parse(raw);
      return parsed !== null && parsed !== undefined ? parsed : fallback;
    } catch (e) {
      return fallback;
    }
  }

  function writeJson(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (e) {
      /* игнорируем переполнение или запрет storage */
    }
  }

  var state = {
    groups: [],
    activeGroupId: '',
    cases: [],
    lesson: {
      casesOpened: 0,
      kiberonsGiven: 0,
      legendaryUsed: 0,
      excludedStudentIds: [],
      history: []
    },
    settings: {
      legendaryLimit: 1,
      anonymousLive: false,
      excludeWheelWinners: true,
      showChances: false
    }
  };

  var listeners = [];

  function notify(topic) {
    for (var i = 0; i < listeners.length; i++) {
      try {
        listeners[i](topic || 'all', state);
      } catch (e) {
        /* защищаем шину событий */
      }
    }
  }

  function subscribe(fn) {
    if (typeof fn === 'function') listeners.push(fn);
  }

  function init() {
    var presets = window.KiberArena.PRESETS;
    var cfg = window.KiberArena.CONFIG;

    var savedGroups = readJson(KEYS.GROUPS, null);
    if (Array.isArray(savedGroups) && savedGroups.length > 0) {
      state.groups = savedGroups;
    } else {
      state.groups = deepClone(presets.DEFAULT_GROUPS);
      writeJson(KEYS.GROUPS, state.groups);
    }

    var savedActiveId = '';
    try { savedActiveId = localStorage.getItem(KEYS.ACTIVE_GROUP) || ''; } catch (e) {}
    var hasActive = state.groups.some(function (g) { return g.id === savedActiveId; });
    state.activeGroupId = hasActive ? savedActiveId : state.groups[0].id;

    /* Авто-миграция кейсов по PRESETS_VERSION без потери групп учеников и истории урока */
    var targetVersion = Number(presets.PRESETS_VERSION) || 1;
    var savedVersion = 0;
    try {
      savedVersion = parseInt(localStorage.getItem(KEYS.PRESETS_VERSION) || '0', 10) || 0;
    } catch (e) {}

    var savedCases = readJson(KEYS.CASES, null);
    if (savedVersion !== targetVersion || !Array.isArray(savedCases) || savedCases.length === 0) {
      state.cases = deepClone(presets.DEFAULT_CASES);
      writeJson(KEYS.CASES, state.cases);
      try { localStorage.setItem(KEYS.PRESETS_VERSION, String(targetVersion)); } catch (e) {}
    } else {
      state.cases = savedCases;
    }

    var savedLesson = readJson(KEYS.LESSON, null);
    if (savedLesson && typeof savedLesson === 'object') {
      state.lesson = {
        casesOpened: Number(savedLesson.casesOpened) || 0,
        kiberonsGiven: Number(savedLesson.kiberonsGiven) || 0,
        legendaryUsed: Number(savedLesson.legendaryUsed) || 0,
        excludedStudentIds: Array.isArray(savedLesson.excludedStudentIds) ? savedLesson.excludedStudentIds : [],
        history: Array.isArray(savedLesson.history) ? savedLesson.history : []
      };
    }

    var savedSettings = readJson(KEYS.SETTINGS, null);
    if (savedSettings && typeof savedSettings === 'object') {
      state.settings = {
        legendaryLimit: typeof savedSettings.legendaryLimit === 'number' ? savedSettings.legendaryLimit : cfg.DEFAULT_LEGENDARY_LIMIT,
        anonymousLive: Boolean(savedSettings.anonymousLive),
        excludeWheelWinners: savedSettings.excludeWheelWinners !== false,
        showChances: Boolean(savedSettings.showChances)
      };
    } else {
      state.settings.legendaryLimit = cfg.DEFAULT_LEGENDARY_LIMIT;
    }
  }

  function saveGroups() {
    writeJson(KEYS.GROUPS, state.groups);
    try { localStorage.setItem(KEYS.ACTIVE_GROUP, state.activeGroupId); } catch (e) {}
    notify('groups');
  }

  function saveCases() {
    writeJson(KEYS.CASES, state.cases);
    notify('cases');
  }

  function saveLesson() {
    writeJson(KEYS.LESSON, state.lesson);
    notify('lesson');
  }

  function saveSettings() {
    writeJson(KEYS.SETTINGS, state.settings);
    notify('settings');
  }

  /* ---- Группы ---- */
  function getGroups() {
    return state.groups;
  }

  function getActiveGroup() {
    for (var i = 0; i < state.groups.length; i++) {
      if (state.groups[i].id === state.activeGroupId) return state.groups[i];
    }
    return state.groups[0] || null;
  }

  function getPresentStudents() {
    var g = getActiveGroup();
    if (!g || !Array.isArray(g.students)) return [];
    return g.students.filter(function (s) { return s.present !== false; });
  }

  function setActiveGroup(groupId) {
    var exists = state.groups.some(function (g) { return g.id === groupId; });
    if (!exists) return;
    state.activeGroupId = groupId;
    state.lesson.excludedStudentIds = [];
    saveLesson();
    saveGroups();
  }

  function createGroup(name, ageTag) {
    var newGroup = {
      id: uid('grp'),
      name: (name || 'Новая группа').trim(),
      ageTag: ['6-9','10-14'].includes(ageTag) ? ageTag : '10-15',
      students: [
        { id: uid('st'), name: 'Ученик 1', present: true },
        { id: uid('st'), name: 'Ученик 2', present: true },
        { id: uid('st'), name: 'Ученик 3', present: true },
        { id: uid('st'), name: 'Ученик 4', present: true }
      ]
    };
    state.groups.push(newGroup);
    state.activeGroupId = newGroup.id;
    state.lesson.excludedStudentIds = [];
    saveLesson();
    saveGroups();
    return newGroup;
  }

  function updateActiveGroupMeta(name, ageTag) {
    var g = getActiveGroup();
    if (!g) return;
    if (name && name.trim()) g.name = name.trim();
    if (['6-9','10-14','10-15'].includes(ageTag)) g.ageTag = ageTag;
    saveGroups();
  }

  function deleteActiveGroup() {
    if (state.groups.length <= 1) return false;
    state.groups = state.groups.filter(function (g) { return g.id !== state.activeGroupId; });
    state.activeGroupId = state.groups[0].id;
    state.lesson.excludedStudentIds = [];
    saveLesson();
    saveGroups();
    return true;
  }

  function toggleStudentPresent(studentId, present) {
    var g = getActiveGroup();
    if (!g) return;
    for (var i = 0; i < g.students.length; i++) {
      if (g.students[i].id === studentId) {
        g.students[i].present = Boolean(present);
        break;
      }
    }
    saveGroups();
  }

  function setAllStudentsPresent(present) {
    var g = getActiveGroup();
    if (!g) return;
    for (var i = 0; i < g.students.length; i++) {
      g.students[i].present = Boolean(present);
    }
    saveGroups();
  }

  function replaceActiveGroupStudents(rawLines) {
    var g = getActiveGroup();
    if (!g) return 0;
    var lines = String(rawLines || '')
      .split(/\r?\n/)
      .map(function (line) { return line.trim(); })
      .filter(function (line) { return line.length > 0; });
    if (lines.length === 0) return 0;

    g.students = lines.map(function (name) {
      return { id: uid('st'), name: name.slice(0, 40), present: true };
    });
    state.lesson.excludedStudentIds = [];
    saveLesson();
    saveGroups();
    return g.students.length;
  }

  /* ---- Кейсы и лимит Легендарки ---- */
  function getCases() {
    return state.cases;
  }

  function getCaseById(caseId) {
    for (var i = 0; i < state.cases.length; i++) {
      if (state.cases[i].id === caseId) return state.cases[i];
    }
    return state.cases[0] || null;
  }

  function updateCaseItems(caseId, items) {
    var c = getCaseById(caseId);
    if (!c) return;
    c.items = items;
    saveCases();
  }

  function resetCasesToFactory() {
    var presets = window.KiberArena.PRESETS;
    state.cases = deepClone(presets.DEFAULT_CASES);
    try { localStorage.setItem(KEYS.PRESETS_VERSION, String(presets.PRESETS_VERSION || 3)); } catch (e) {}
    saveCases();
  }

  function getLegendaryInfo() {
    var limit = Math.max(0, Number(state.settings.legendaryLimit) || 0);
    var used = Math.max(0, Number(state.lesson.legendaryUsed) || 0);
    var remaining = Math.max(0, limit - used);
    return { limit: limit, used: used, remaining: remaining };
  }

  function setLegendaryLimit(limit) {
    var n = parseInt(limit, 10);
    if (isNaN(n) || n < 0) n = 0;
    if (n > 20) n = 20;
    state.settings.legendaryLimit = n;
    saveSettings();
  }

  function resetLegendaryUsed() {
    state.lesson.legendaryUsed = 0;
    saveLesson();
  }

  /* ---- Состояние урока и история ---- */
  function getLesson() {
    return state.lesson;
  }

  function getSettings() {
    return state.settings;
  }

  function updateSetting(key, value) {
    state.settings[key] = value;
    saveSettings();
  }

  function addExcludedStudent(studentId) {
    if (!studentId) return;
    if (state.lesson.excludedStudentIds.indexOf(studentId) === -1) {
      state.lesson.excludedStudentIds.push(studentId);
      saveLesson();
    }
  }

  function toggleWheelExclusion(id) {
    var ids = state.lesson.excludedStudentIds;
    var index = ids.indexOf(id);
    if (index === -1) ids.push(id);
    else ids.splice(index, 1);
    saveLesson();
  }

  function resetExcludedStudents() {
    state.lesson.excludedStudentIds = [];
    saveLesson();
  }

  function recordWheelWin(studentName) {
    state.lesson.history.unshift({
      id: uid('ev'),
      type: 'wheel',
      studentName: studentName,
      title: 'Выбран на барабане',
      rarity: 'COMMON',
      kiberons: 0,
      caseName: 'Барабан',
      createdAt: Date.now()
    });
    if (state.lesson.history.length > 150) {
      state.lesson.history.length = 150;
    }
    saveLesson();
  }

  function recordCaseDrop(drop) {
    var kib = Math.max(0, Number(drop.kiberons) || 0);
    state.lesson.casesOpened += 1;
    state.lesson.kiberonsGiven += kib;
    if (drop.rarity === 'LEGENDARY') {
      state.lesson.legendaryUsed += 1;
    }
    state.lesson.history.unshift({
      id: uid('ev'),
      type: 'case',
      studentName: drop.studentName || 'Без имени',
      title: drop.itemTitle,
      rarity: drop.rarity,
      kiberons: kib,
      caseName: drop.caseName,
      iconKey: drop.iconKey,
      createdAt: Date.now()
    });
    if (state.lesson.history.length > 150) {
      state.lesson.history.length = 150;
    }
    saveLesson();
  }

  function clearLesson() {
    state.lesson = {
      casesOpened: 0,
      kiberonsGiven: 0,
      legendaryUsed: 0,
      excludedStudentIds: [],
      history: []
    };
    saveLesson();
  }

  function getKiberonSummary() {
    var map = {};
    var hist = state.lesson.history;
    for (var i = 0; i < hist.length; i++) {
      var ev = hist[i];
      if (ev.type !== 'case') continue;
      var name = ev.studentName || 'Без имени';
      if (!map[name]) {
        map[name] = { name: name, kiberons: 0, cases: 0 };
      }
      map[name].kiberons += Number(ev.kiberons) || 0;
      map[name].cases += 1;
    }
    var list = Object.keys(map).map(function (k) { return map[k]; });
    list.sort(function (a, b) {
      if (b.kiberons !== a.kiberons) return b.kiberons - a.kiberons;
      return b.cases - a.cases;
    });
    return list;
  }

  /* ---- Экспорт / Импорт JSON ---- */
  function exportBackupJson() {
    return JSON.stringify({
      app: 'KiberBAZA-Arena',
      version: 1,
      exportedAt: new Date().toISOString(),
      groups: state.groups,
      cases: state.cases,
      settings: state.settings
    }, null, 2);
  }

  function importBackupJson(rawText) {
    var parsed = JSON.parse(rawText);
    if (!parsed || typeof parsed !== 'object') {
      throw new Error('Некорректный JSON-файл');
    }
    if (Array.isArray(parsed.groups) && parsed.groups.length > 0) {
      state.groups = parsed.groups;
      state.activeGroupId = state.groups[0].id;
    }
    if (Array.isArray(parsed.cases) && parsed.cases.length > 0) {
      state.cases = parsed.cases;
    }
    if (parsed.settings && typeof parsed.settings === 'object') {
      state.settings.legendaryLimit = typeof parsed.settings.legendaryLimit === 'number'
        ? parsed.settings.legendaryLimit
        : state.settings.legendaryLimit;
      if (typeof parsed.settings.anonymousLive === 'boolean') {
        state.settings.anonymousLive = parsed.settings.anonymousLive;
      }
    }
    saveGroups();
    saveCases();
    saveSettings();
    return true;
  }

  /* ---- Тема ---- */
  function getTheme() {
    return document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
  }

  function setTheme(theme) {
    var next = theme === 'light' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    try { localStorage.setItem(KEYS.THEME, next); } catch (e) {}
    notify('theme');
    return next;
  }

  function toggleTheme() {
    return setTheme(getTheme() === 'dark' ? 'light' : 'dark');
  }

  init();

  window.KiberArena.Storage = {
    uid: uid,
    subscribe: subscribe,
    getGroups: getGroups,
    getActiveGroup: getActiveGroup,
    getPresentStudents: getPresentStudents,
    setActiveGroup: setActiveGroup,
    createGroup: createGroup,
    updateActiveGroupMeta: updateActiveGroupMeta,
    deleteActiveGroup: deleteActiveGroup,
    toggleStudentPresent: toggleStudentPresent,
    setAllStudentsPresent: setAllStudentsPresent,
    replaceActiveGroupStudents: replaceActiveGroupStudents,
    getCases: getCases,
    getCaseById: getCaseById,
    updateCaseItems: updateCaseItems,
    resetCasesToFactory: resetCasesToFactory,
    getLegendaryInfo: getLegendaryInfo,
    setLegendaryLimit: setLegendaryLimit,
    resetLegendaryUsed: resetLegendaryUsed,
    getLesson: getLesson,
    getSettings: getSettings,
    updateSetting: updateSetting,
    addExcludedStudent: addExcludedStudent,
    toggleWheelExclusion: toggleWheelExclusion,
    resetExcludedStudents: resetExcludedStudents,
    recordWheelWin: recordWheelWin,
    recordCaseDrop: recordCaseDrop,
    clearLesson: clearLesson,
    getKiberonSummary: getKiberonSummary,
    exportBackupJson: exportBackupJson,
    importBackupJson: importBackupJson,
    getTheme: getTheme,
    setTheme: setTheme,
    toggleTheme: toggleTheme
  };
})();
