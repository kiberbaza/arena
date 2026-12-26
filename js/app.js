/* KiberБАЗА | Арена - Инициализация приложения, роутинг, Drawers, Проектор, Хоткеи и Яндекс Метрика */
(function () {
  'use strict';

  window.KiberArena = window.KiberArena || {};

  var activeTab = 'wheel';
  var activeDrawer = null;
  var editingCaseId = null;

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function toast(message) {
    var stack = document.getElementById('toast-stack');
    if (!stack) return;
    var el = document.createElement('div');
    el.className = 'toast-item';
    el.textContent = message;
    stack.appendChild(el);
    setTimeout(function () {
      if (el.parentNode) el.parentNode.removeChild(el);
    }, 3000);
  }

  /* ==================== ЯНДЕКС МЕТРИКА (ТОЛЬКО HTTP/HTTPS И ЧИСЛОВОЙ ID) ==================== */
  function initYandexMetrika() {
    if (window.location && window.location.protocol === 'file:') return;
    var rawId = String(window.KiberArena.CONFIG.METRIKA_ID || '').trim();
    if (!/^\d+$/.test(rawId)) return;
    var counterId = parseInt(rawId, 10);

    (function (m, e, t, r, i, k, a) {
      m[i] = m[i] || function () { (m[i].a = m[i].a || []).push(arguments); };
      m[i].l = 1 * new Date();
      for (var j = 0; j < document.scripts.length; j++) {
        if (document.scripts[j].src === r) return;
      }
      k = e.createElement(t);
      a = e.getElementsByTagName(t)[0];
      k.async = 1;
      k.src = r;
      a.parentNode.insertBefore(k, a);
    })(window, document, 'script', 'https://mc.yandex.ru/metrika/tag.js', 'ym');

    window.ym(counterId, 'init', {
      clickmap: true,
      trackLinks: true,
      accurateTrackBounce: true
    });
  }

  /* ==================== БРЕНД ==================== */
  function renderBrand() {
    var slot = document.getElementById('brand-logo-slot');
    var logoSrc = String(window.KiberArena.CONFIG.LOGO_SRC || '').trim();
    var hasValidLogo = logoSrc && logoSrc.indexOf('[') === -1 && logoSrc.indexOf(']') === -1;

    if (slot) {
      if (hasValidLogo) {
        slot.innerHTML = '<img src="' + escapeHtml(logoSrc) +
          '" data-src-key="' + escapeHtml(logoSrc) +
          '" data-fallback-kind="logo" data-fallback-key="logo" alt="KiberБАЗА | Арена" onerror="window.KiberArena.handleAssetError(this)">';
      } else {
        slot.innerHTML = window.KiberArena.PRESETS.DEFAULT_LOGO_SVG;
      }
    }
  }

  /* ==================== ВКЛАДКИ И ДОК ПРОЕКТОРА ==================== */
  var DOCK_ACTION_LABELS = {
    classroom: 'ВЫДАТЬ ВСЕМ',
    wheel: 'КРУТИТЬ БАРАБАН',
    cases: 'ОТКРЫТЬ КЕЙС',
    teams: 'СОБРАТЬ КОМАНДЫ',
    challenges: 'ВЫДАТЬ КОНТРАКТ'
  };

  function switchTab(tabName) {
    if (!DOCK_ACTION_LABELS[tabName]) return;
    activeTab = tabName;

    var tabs = document.querySelectorAll('.nav-tab, .dock-tab');
    for (var i = 0; i < tabs.length; i++) {
      var isAct = tabs[i].getAttribute('data-tab') === tabName;
      tabs[i].classList.toggle('active', isAct);
      if (tabs[i].hasAttribute('aria-selected')) {
        tabs[i].setAttribute('aria-selected', isAct ? 'true' : 'false');
      }
    }

    var panels = document.querySelectorAll('.mode-panel');
    for (var j = 0; j < panels.length; j++) {
      panels[j].classList.toggle('active', panels[j].getAttribute('data-panel') === tabName);
    }

    var dockAction = document.getElementById('dock-primary-action');
    if (dockAction) {
      dockAction.textContent = DOCK_ACTION_LABELS[tabName];
    }

    if (tabName === 'wheel' && window.KiberArena.Wheel) {
      setTimeout(function () { window.KiberArena.Wheel.resize(); }, 20);
    }
  }

  function runPrimaryAction() {
    if (activeTab === 'wheel' && window.KiberArena.Wheel) {
      window.KiberArena.Wheel.spin();
    } else if (activeTab === 'cases' && window.KiberArena.Cases) {
      window.KiberArena.Cases.spin();
    } else if (activeTab === 'teams' && window.KiberArena.Teams) {
      window.KiberArena.Teams.generate();
    } else if (activeTab === 'challenges' && window.KiberArena.Challenges) {
      window.KiberArena.Challenges.deal();
    }
  }

  /* ==================== СТАТИСТИКА И ШАПКА ==================== */
  function updateHeaderAndStats() {
    var storage = window.KiberArena.Storage;
    var group = storage.getActiveGroup();
    var present = storage.getPresentStudents().length;
    var total = group && group.students ? group.students.length : 0;
    var lesson = storage.getLesson();
    var leg = storage.getLegendaryInfo();

    var shortGroupName = group ? group.name : 'Группа';
    var hdrGroupLabel = document.getElementById('hdr-group-label');
    var hdrGroupCount = document.getElementById('hdr-group-count');
    var dockGroupName = document.getElementById('dock-group-name');

    if (hdrGroupLabel && hdrGroupLabel.textContent !== shortGroupName) hdrGroupLabel.textContent = shortGroupName;
    if (hdrGroupCount && hdrGroupCount.textContent !== present + '/' + total) hdrGroupCount.textContent = present + '/' + total;
    if (dockGroupName && dockGroupName.textContent !== shortGroupName + ' · ' + present + '/' + total) dockGroupName.textContent = shortGroupName + ' · ' + present + '/' + total;

    var statAtt = document.getElementById('stat-attendance');
    var statCases = document.getElementById('stat-cases-opened');
    var statKib = document.getElementById('stat-kiberons');
    var statLeg = document.getElementById('stat-legendary');

    function setStatPop(el, val) {
      if (!el || el.textContent === String(val)) return;
      el.textContent = val;
      if (el.animate && !document.documentElement.classList.contains('motion-paused')) {
        el.animate([{ transform: 'scale(.94)', opacity: .58 }, { transform: 'scale(1.09)', offset: .45 },
          { transform: 'scale(1)', opacity: 1 }], { duration: 360, easing: 'ease-out' });
      }
    }

    var stats = window.KiberArena.Room.getTutorStats();
    var tile = document.getElementById('stat-legendary-tile');
    var hint = stats ? 'Использовано в комнате / лимит' : 'Настроить кейсы и лимит Легендарки';
    if (tile.title !== hint) tile.title = hint;
    setStatPop(statAtt, stats ? stats.online + ' онлайн' : present + ' / ' + total);
    setStatPop(statCases, stats ? stats.cases : lesson.casesOpened);
    setStatPop(statKib, stats ? stats.kiberons : lesson.kiberonsGiven);
    setStatPop(statLeg, stats ? stats.used + ' / ' + stats.limit : leg.remaining + ' / ' + leg.limit);
  }

  /* ==================== ЗВУК ==================== */
  function updateSoundUi() {
    var audio = window.KiberArena.Audio;
    var muted = audio.isMuted();
    var volPct = Math.round(audio.getVolume() * 100);

    var btn = document.getElementById('btn-sound-toggle');
    var slider = document.getElementById('volume-slider');
    var valEl = document.getElementById('volume-value');
    var dockMute = document.getElementById('dock-mute-btn');

    if (btn) btn.classList.toggle('is-muted', muted);
    if (slider) slider.value = String(volPct);
    if (valEl) valEl.textContent = volPct + '%';
    if (dockMute) dockMute.textContent = muted ? 'Без звука' : 'Звук';
  }

  /* ==================== РЕЖИМ ПРОЕКТОРА ==================== */
  function setProjectorMode(enable) {
    var next = Boolean(enable);
    document.body.classList.toggle('projector-mode', next);

    if (next) {
      if (document.documentElement.requestFullscreen && !document.fullscreenElement) {
        document.documentElement.requestFullscreen().catch(function () {});
      }
    } else if (document.fullscreenElement && document.exitFullscreen) {
      document.exitFullscreen().catch(function () {});
    }

    setTimeout(function () {
      if (window.KiberArena.Wheel) window.KiberArena.Wheel.resize();
    }, 80);
  }

  function toggleProjectorMode() {
    setProjectorMode(!document.body.classList.contains('projector-mode'));
  }

  /* ==================== ВЫДВИЖНЫЕ ПАНЕЛИ (DRAWERS) ==================== */
  function openDrawer(drawerId) {
    closeAllPopovers();
    closeDrawers();
    var el = document.getElementById(drawerId);
    var backdrop = document.getElementById('drawer-backdrop');
    if (!el || !backdrop) return;
    activeDrawer = drawerId;
    backdrop.hidden = false;
    el.hidden = false;

    if (drawerId === 'drawer-groups') renderGroupsDrawer();
    if (drawerId === 'drawer-cases') renderCasesDrawer();
    if (drawerId === 'drawer-history') renderHistoryDrawer();
  }

  function closeDrawers() {
    activeDrawer = null;
    var backdrop = document.getElementById('drawer-backdrop');
    if (backdrop) backdrop.hidden = true;
    var drawers = document.querySelectorAll('.drawer');
    for (var i = 0; i < drawers.length; i++) {
      drawers[i].hidden = true;
    }
  }

  function closeAllPopovers() {
    var volPop = document.getElementById('volume-popover');
    if (volPop) volPop.hidden = true;
  }

  /* ---- Drawer 1: Группы ---- */
  function renderGroupsDrawer() {
    var storage = window.KiberArena.Storage;
    var groups = storage.getGroups();
    var active = storage.getActiveGroup();

    var sel = document.getElementById('group-select');
    var nameInp = document.getElementById('group-name-input');
    var ageSel = document.getElementById('group-age-select');
    var delBtn = document.getElementById('btn-delete-group');
    var checklist = document.getElementById('students-checklist');
    var countEl = document.getElementById('drawer-present-count');
    var bulkArea = document.getElementById('bulk-students-textarea');

    if (sel) {
      sel.innerHTML = groups.map(function (g) {
        return '<option value="' + escapeHtml(g.id) + '"' + (active && g.id === active.id ? ' selected' : '') + '>' +
          escapeHtml(g.name) + ' (' + escapeHtml(g.ageTag) + ' лет)</option>';
      }).join('');
    }

    if (active) {
      if (nameInp) nameInp.value = active.name;
      if (ageSel) ageSel.value = active.ageTag === '6-9' ? '6-9' : '10-14';
      if (delBtn) delBtn.disabled = groups.length <= 1;

      var presentCount = 0;
      var listHtml = '';
      var lines = [];
      for (var i = 0; i < active.students.length; i++) {
        var st = active.students[i];
        var isPres = st.present !== false;
        if (isPres) presentCount++;
        lines.push(st.name);
        listHtml += '<label class="student-check-item' + (isPres ? '' : ' is-absent') + '">' +
          '<input type="checkbox" data-student-id="' + escapeHtml(st.id) + '"' + (isPres ? ' checked' : '') + '>' +
          '<span>' + escapeHtml(st.name) + '</span>' +
        '</label>';
      }

      if (countEl) countEl.textContent = presentCount + '/' + active.students.length;
      if (checklist) {
        checklist.innerHTML = listHtml;
        var checks = checklist.querySelectorAll('input[data-student-id]');
        for (var j = 0; j < checks.length; j++) {
          checks[j].addEventListener('change', function () {
            storage.toggleStudentPresent(this.getAttribute('data-student-id'), this.checked);
          });
        }
      }
      if (bulkArea) bulkArea.value = lines.join('\n');
    }
  }

  /* ---- Drawer 2: Кейсы и шансы ---- */
  function renderCasesDrawer() {
    var storage = window.KiberArena.Storage;
    var cases = storage.getCases();
    var leg = storage.getLegendaryInfo();

    var limInp = document.getElementById('input-legendary-limit');
    var legStatus = document.getElementById('drawer-legendary-status');
    if (limInp) limInp.value = String(leg.limit);
    if (legStatus) {
      legStatus.textContent = 'Осталось на урок: ' + leg.remaining + ' из ' + leg.limit + ' (выпало: ' + leg.used + ')';
    }

    var caseSel = document.getElementById('case-edit-select');
    if (!editingCaseId || !cases.some(function (c) { return c.id === editingCaseId; })) {
      editingCaseId = (window.KiberArena.Cases && window.KiberArena.Cases.getActiveCaseId()) || cases[0].id;
    }

    if (caseSel) {
      caseSel.innerHTML = cases.map(function (c) {
        return '<option value="' + escapeHtml(c.id) + '"' + (c.id === editingCaseId ? ' selected' : '') + '>' +
          escapeHtml(c.name) + ' (' + escapeHtml(c.badge) + ')</option>';
      }).join('');
    }

    var currentCase = storage.getCaseById(editingCaseId);
    var editor = document.getElementById('case-items-editor');
    if (!currentCase || !editor) return;

    var totalWeight = 0;
    for (var t = 0; t < currentCase.items.length; t++) {
      totalWeight += Math.max(0, Number(currentCase.items[t].weight) || 0);
    }
    if (totalWeight <= 0) totalWeight = 1;

    var cfg = window.KiberArena.CONFIG;
    var iconMap = window.KiberArena.PRESETS.DROP_ICONS;
    var iconKeys = Object.keys(iconMap);

    var html = '';
    for (var i = 0; i < currentCase.items.length; i++) {
      var it = currentCase.items[i];
      var pct = ((Math.max(0, Number(it.weight) || 0) / totalWeight) * 100).toFixed(1);

      var rarityOpts = cfg.RARITY_ORDER.map(function (rKey) {
        return '<option value="' + rKey + '"' + (it.rarity === rKey ? ' selected' : '') + '>' + cfg.RARITIES[rKey].label + '</option>';
      }).join('');

      var iconOpts = iconKeys.map(function (ik) {
        return '<option value="' + ik + '"' + (it.iconKey === ik ? ' selected' : '') + '>' + escapeHtml(iconMap[ik].label) + '</option>';
      }).join('');

      html += '<div class="case-item-row" data-rarity="' + escapeHtml(it.rarity) + '" data-item-idx="' + i + '">' +
        '<input type="text" class="ui-input" data-field="title" value="' + escapeHtml(it.title) + '" placeholder="Название награды">' +
        '<select class="ui-select" data-field="rarity">' + rarityOpts + '</select>' +
        '<select class="ui-select" data-field="iconKey">' + iconOpts + '</select>' +
        '<div class="case-item-row-bottom">' +
          '<label class="mini-field">Вес: <input type="number" class="ui-input mono" data-field="weight" min="0.1" max="500" step="0.1" value="' + (Number(it.weight) || 1) + '"></label>' +
          '<label class="mini-field">Кибероны: <input type="number" class="ui-input mono" data-field="kiberons" min="0" max="500" value="' + (Number(it.kiberons) || 0) + '"></label>' +
          '<span class="item-pct-pill mono">' + pct + '%</span>' +
          '<button type="button" class="btn-danger-ghost btn-sm" data-remove-item="' + i + '" title="Удалить награду">Удалить</button>' +
        '</div>' +
      '</div>';
    }

    editor.innerHTML = html;

    /* Привязка редактирования на лету */
    var rows = editor.querySelectorAll('.case-item-row');
    for (var r = 0; r < rows.length; r++) {
      rows[r].addEventListener('change', function (ev) {
        var idx = parseInt(this.getAttribute('data-item-idx'), 10);
        var field = ev.target.getAttribute('data-field');
        if (!field || isNaN(idx)) return;
        var itemsCopy = currentCase.items.slice();
        var target = Object.assign({}, itemsCopy[idx]);
        if (field === 'weight') {
          var parsedW = parseFloat(ev.target.value);
          target.weight = (!isNaN(parsedW) && parsedW > 0) ? Math.round(parsedW * 10) / 10 : 1;
        } else if (field === 'kiberons') {
          target.kiberons = Math.max(0, parseInt(ev.target.value, 10) || 0);
        } else {
          target[field] = ev.target.value;
        }
        itemsCopy[idx] = target;
        storage.updateCaseItems(currentCase.id, itemsCopy);
      });
    }

    var remBtns = editor.querySelectorAll('[data-remove-item]');
    for (var d = 0; d < remBtns.length; d++) {
      remBtns[d].addEventListener('click', function () {
        if (currentCase.items.length <= 2) {
          toast('В кейсе должно остаться минимум 2 награды');
          return;
        }
        var idx = parseInt(this.getAttribute('data-remove-item'), 10);
        var itemsCopy = currentCase.items.slice();
        itemsCopy.splice(idx, 1);
        storage.updateCaseItems(currentCase.id, itemsCopy);
      });
    }
  }

  /* ---- Drawer 3: История урока ---- */
  function formatTime(ts) {
    var d = new Date(ts || Date.now());
    var hh = d.getHours();
    var mm = d.getMinutes();
    return (hh < 10 ? '0' : '') + hh + ':' + (mm < 10 ? '0' : '') + mm;
  }

  function renderHistoryDrawer() {
    var storage = window.KiberArena.Storage;
    var settings = storage.getSettings();
    var lesson = storage.getLesson();

    var chkAnon = document.getElementById('chk-live-anonymous');
    if (chkAnon) chkAnon.checked = Boolean(settings.anonymousLive);

    var sumWrap = document.getElementById('history-summary-table');
    var summary = storage.getKiberonSummary();
    if (sumWrap) {
      if (summary.length === 0) {
        sumWrap.innerHTML = '<div class="empty-note">Пока не открыто ни одного кейса за этот урок</div>';
      } else {
        var rows = summary.map(function (row) {
          return '<tr>' +
            '<td><strong>' + escapeHtml(row.name) + '</strong></td>' +
            '<td class="mono">' + row.cases + '</td>' +
            '<td class="mono summary-kib">+' + row.kiberons + '</td>' +
          '</tr>';
        }).join('');
        sumWrap.innerHTML = '<table class="summary-table">' +
          '<thead><tr><th>Ученик</th><th>Кейсы</th><th style="text-align:right">Кибероны</th></tr></thead>' +
          '<tbody>' + rows + '</tbody>' +
        '</table>';
      }
    }

    var listWrap = document.getElementById('history-events-list');
    if (listWrap) {
      if (!lesson.history.length) {
        listWrap.innerHTML = '<div class="empty-note">События барабана и кейсов появятся здесь автоматически</div>';
      } else {
        listWrap.innerHTML = lesson.history.map(function (ev) {
          var rAttr = ev.type === 'case' ? ' data-rarity="' + escapeHtml(ev.rarity || 'COMMON') + '"' : '';
          return '<div class="history-event-item"' + rAttr + '>' +
            '<div class="history-event-main">' +
              '<div class="history-event-title">' + escapeHtml(ev.studentName) + ' - ' + escapeHtml(ev.title) + '</div>' +
              '<div class="history-event-sub">' + escapeHtml(ev.caseName || 'Арена') + '</div>' +
            '</div>' +
            '<span class="history-event-time mono">' + formatTime(ev.createdAt) + '</span>' +
          '</div>';
        }).join('');
      }
    }
  }

  /* ==================== ПРИВЯЗКА СОБЫТИЙ ==================== */
  function bindEvents() {
    var storage = window.KiberArena.Storage;
    var audio = window.KiberArena.Audio;

    /* Разблокировка Web Audio по первому клику */
    document.addEventListener('pointerdown', function () {
      audio.unlock();
    }, { once: true });

    /* Поповер громкости */
    var volBtn = document.getElementById('btn-volume-popover');
    var volPop = document.getElementById('volume-popover');
    volBtn.addEventListener('click', function (ev) {
      ev.stopPropagation();
      var nextOpen = volPop.hidden;
      closeAllPopovers();
      volPop.hidden = !nextOpen;
    });

    volPop.addEventListener('click', function (ev) { ev.stopPropagation(); });
    document.addEventListener('click', closeAllPopovers);

    /* Звук */
    document.getElementById('btn-sound-toggle').addEventListener('click', function () {
      audio.unlock();
      audio.setMuted(!audio.isMuted());
      updateSoundUi();
    });

    document.getElementById('dock-mute-btn').addEventListener('click', function () {
      audio.unlock();
      audio.setMuted(!audio.isMuted());
      updateSoundUi();
    });

    document.getElementById('volume-slider').addEventListener('input', function () {
      audio.unlock();
      audio.setVolume(Number(this.value) / 100);
      updateSoundUi();
    });

    /* Тема */
    document.getElementById('btn-theme-toggle').addEventListener('click', function () {
      storage.toggleTheme();
    });

    /* Вкладки */
    var tabBtns = document.querySelectorAll('.nav-tab, .dock-tab');
    for (var i = 0; i < tabBtns.length; i++) {
      tabBtns[i].addEventListener('click', function () {
        switchTab(this.getAttribute('data-tab'));
      });
    }

    /* Проектор и док */
    document.getElementById('btn-projector-mode').addEventListener('click', toggleProjectorMode);
    document.getElementById('dock-exit-btn').addEventListener('click', function () { setProjectorMode(false); });
    document.getElementById('dock-primary-action').addEventListener('click', runPrimaryAction);
    document.getElementById('dock-group-btn').addEventListener('click', function () { openDrawer('drawer-groups'); });

    document.addEventListener('fullscreenchange', function () {
      if (!document.fullscreenElement && document.body.classList.contains('projector-mode')) {
        /* Если пользователь нажал Esc в браузере и вышел из fullscreen - синхронно выходим из projector-mode */
        document.body.classList.remove('projector-mode');
        if (window.KiberArena.Wheel) setTimeout(function () { window.KiberArena.Wheel.resize(); }, 60);
      }
    });

    /* Открытие / закрытие Drawers и повторный запуск гайда */
    document.getElementById('btn-open-groups').addEventListener('click', function () { openDrawer('drawer-groups'); });
    document.getElementById('btn-open-history').addEventListener('click', function () { openDrawer('drawer-history'); });
    var btnTour = document.getElementById('btn-start-tour');
    if (btnTour) {
      btnTour.addEventListener('click', function () {
        closeAllPopovers();
        closeDrawers();
        if (window.KiberArena.Tour) window.KiberArena.Tour.start(false);
      });
    }
    document.getElementById('btn-open-cases-drawer').addEventListener('click', function () { openDrawer('drawer-cases'); });
    document.getElementById('btn-open-cases-drawer-top').addEventListener('click', function () { openDrawer('drawer-cases'); });
    document.getElementById('stat-legendary-tile').addEventListener('click', function () {
      if (window.KiberArena.Room.isTutorInActiveRoom()) switchTab('classroom');
      else openDrawer('drawer-cases');
    });
    document.getElementById('drawer-backdrop').addEventListener('click', closeDrawers);

    var closeBtns = document.querySelectorAll('[data-close-drawer]');
    for (var c = 0; c < closeBtns.length; c++) {
      closeBtns[c].addEventListener('click', closeDrawers);
    }

    /* События Drawer Группы */
    document.getElementById('group-select').addEventListener('change', function () {
      storage.setActiveGroup(this.value);
    });

    document.getElementById('btn-new-group').addEventListener('click', function () {
      storage.createGroup('Новая группа ' + (storage.getGroups().length + 1), '10-14');
      toast('Создана новая группа');
    });

    document.getElementById('btn-save-group-meta').addEventListener('click', function () {
      var name = document.getElementById('group-name-input').value;
      var age = document.getElementById('group-age-select').value;
      storage.updateActiveGroupMeta(name, age);
      toast('Данные группы сохранены');
    });

    document.getElementById('btn-delete-group').addEventListener('click', function () {
      if (storage.deleteActiveGroup()) {
        toast('Группа удалена');
      } else {
        toast('Нельзя удалить единственную группу');
      }
    });

    document.getElementById('btn-check-all').addEventListener('click', function () { storage.setAllStudentsPresent(true); });
    document.getElementById('btn-uncheck-all').addEventListener('click', function () { storage.setAllStudentsPresent(false); });

    document.getElementById('btn-apply-bulk-students').addEventListener('click', function () {
      var text = document.getElementById('bulk-students-textarea').value;
      var count = storage.replaceActiveGroupStudents(text);
      if (count > 0) {
        toast('Список обновлен: ' + count + ' учеников');
      } else {
        toast('Добавь хотя бы одно имя (по одному на строку)');
      }
    });

    /* Экспорт / Импорт JSON */
    document.getElementById('btn-export-json').addEventListener('click', function () {
      var data = storage.exportBackupJson();
      var blob = new Blob([data], { type: 'application/json;charset=utf-8' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = 'kiberbaza-arena-backup.json';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
      toast('Файл резервной копии скачан');
    });

    document.getElementById('input-import-json').addEventListener('change', function () {
      var file = this.files && this.files[0];
      if (!file) return;
      var reader = new FileReader();
      reader.onload = function () {
        try {
          storage.importBackupJson(reader.result);
          toast('Группы и кейсы успешно импортированы');
        } catch (err) {
          toast('Ошибка чтения JSON-файла');
        }
      };
      reader.readAsText(file);
      this.value = '';
    });

    /* События Drawer Кейсы */
    document.getElementById('input-legendary-limit').addEventListener('change', function () {
      storage.setLegendaryLimit(this.value);
    });

    document.getElementById('btn-reset-legendary').addEventListener('click', function () {
      storage.resetLegendaryUsed();
      toast('Лимит Легендарки сброшен');
    });

    document.getElementById('case-edit-select').addEventListener('change', function () {
      editingCaseId = this.value;
      renderCasesDrawer();
    });

    document.getElementById('btn-add-case-item').addEventListener('click', function () {
      var c = storage.getCaseById(editingCaseId);
      if (!c) return;
      var itemsCopy = c.items.slice();
      itemsCopy.push({
        id: storage.uid('item'),
        title: 'Новый бонус',
        description: 'Особый приз от тьютора',
        rarity: 'RARE',
        weight: 5,
        kiberons: 0,
        iconKey: 'gift',
        image: 'assets/drops/gift.png'
      });
      storage.updateCaseItems(c.id, itemsCopy);
    });

    document.getElementById('btn-reset-cases-factory').addEventListener('click', function () {
      storage.resetCasesToFactory();
      toast('Кейсы возвращены к заводским настройкам');
    });

    /* События Drawer История */
    document.getElementById('chk-live-anonymous').addEventListener('change', function () {
      storage.updateSetting('anonymousLive', this.checked);
    });

    document.getElementById('btn-clear-lesson').addEventListener('click', function () {
      storage.clearLesson();
      toast('История урока и счетчики очищены');
    });

    /* Глобальная подписка на изменения */
    storage.subscribe(function () {
      updateHeaderAndStats();
      if (activeDrawer === 'drawer-groups') renderGroupsDrawer();
      if (activeDrawer === 'drawer-cases') renderCasesDrawer();
      if (activeDrawer === 'drawer-history') renderHistoryDrawer();
    });

    /* Горячие клавиши (вне полей ввода) */
    document.addEventListener('keydown', function (ev) {
      var tag = ev.target && ev.target.tagName ? ev.target.tagName.toUpperCase() : '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (ev.target && ev.target.isContentEditable)) {
        return;
      }

      if (window.KiberArena.Room && window.KiberArena.Room.getMode) {
        var rMode = window.KiberArena.Room.getMode();
        if (rMode !== 'local' && rMode !== 'tutor') return;
      }

      if (window.KiberArena.Tour && window.KiberArena.Tour.isActive()) {
        if (ev.code === 'Escape' && !window.KiberArena.Tour.isMandatory()) {
          window.KiberArena.Tour.finish();
        }
        return;
      }

      if (ev.code === 'Escape') {
        closeAllPopovers();
        if (activeDrawer) {
          closeDrawers();
          return;
        }
        if (window.KiberArena.Wheel) window.KiberArena.Wheel.hideOverlay();
        if (window.KiberArena.Cases) window.KiberArena.Cases.hideOverlay();
        if (document.body.classList.contains('projector-mode')) {
          setProjectorMode(false);
        }
        return;
      }

      if (activeDrawer) return;

      if (ev.code === 'Space') {
        ev.preventDefault();
        runPrimaryAction();
      } else if (ev.key === '1') {
        switchTab('wheel');
      } else if (ev.key === '2') {
        switchTab('cases');
      } else if (ev.key === '3') {
        switchTab('teams');
      } else if (ev.key === '4') {
        switchTab('challenges');
      } else if (ev.key === 'm' || ev.key === 'M' || ev.key === 'ь' || ev.key === 'Ь') {
        audio.unlock();
        audio.setMuted(!audio.isMuted());
        updateSoundUi();
      } else if (ev.key === 'f' || ev.key === 'F' || ev.key === 'а' || ev.key === 'А') {
        toggleProjectorMode();
      }
    });
  }

  // Один цикл снега на все роли. Скорость не зависит от частоты экрана.
  function initSnowfall() {
    var canvas = document.getElementById('snow-canvas');
    var ctx = canvas.getContext('2d');
    var root = document.documentElement;
    var button = document.getElementById('btn-eco');
    var key = 'kiberarena_eco';
    var eco = false;
    var frameId = 0;
    var last = 0;
    try { eco = localStorage.getItem(key) === '1'; } catch (e) {}
    var flakes = Array.from({ length: 32 }, function () {
      return { x: Math.random(), y: Math.random(), r: 1.2 + Math.random() * 2.8,
        alpha: .22 + Math.random() * .55, speed: 14 + Math.random() * 23 };
    });
    function resize() {
      canvas.width = Math.max(1, window.innerWidth);
      canvas.height = Math.max(1, window.innerHeight);
    }
    function frame(now) {
      var dt = last ? Math.min((now - last) / 1000, .06) : 0;
      last = now;
      var w = canvas.width;
      var h = canvas.height;
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = root.dataset.theme === 'light' ? '#0ea5e9' : '#e0f2fe';
      for (var j = 0; j < flakes.length; j++) {
        var f = flakes[j];
        f.y = (f.y + f.speed * dt / h) % 1;
        ctx.globalAlpha = f.alpha;
        ctx.beginPath();
        ctx.arc(f.x * w + 14 * Math.sin(now * .0006 + j), f.y * h, f.r, 0, Math.PI * 2);
        ctx.fill();
      }
      frameId = requestAnimationFrame(frame);
    }
    function syncMotion() {
      var paused = eco || document.visibilityState === 'hidden';
      root.classList.toggle('is-eco', eco);
      if (!eco) document.querySelector('.live-track-wrap').scrollLeft = 0;
      root.classList.toggle('motion-paused', paused);
      button.setAttribute('aria-pressed', String(eco));
      if (paused) {
        cancelAnimationFrame(frameId);
        last = frameId = 0;
      } else if (!frameId) frameId = requestAnimationFrame(frame);
    }
    button.addEventListener('click', function () {
      eco = !eco;
      try { localStorage.setItem(key, eco ? '1' : '0'); } catch (e) {}
      syncMotion();
      toast(eco ? 'Эко-режим включен' : 'Анимации включены');
    });
    window.addEventListener('storage', function (ev) {
      if (ev.key === key) { eco = ev.newValue === '1'; syncMotion(); }
    });
    document.addEventListener('visibilitychange', syncMotion);
    window.addEventListener('resize', resize);
    resize();
    syncMotion();
  }

  function bootstrap() {
    initYandexMetrika();
    renderBrand();
    bindEvents();
    updateHeaderAndStats();
    updateSoundUi();
    initSnowfall();

    if (window.KiberArena.Live) window.KiberArena.Live.init();
    if (window.KiberArena.Wheel) window.KiberArena.Wheel.init();
    if (window.KiberArena.Cases) window.KiberArena.Cases.init();
    if (window.KiberArena.Teams) window.KiberArena.Teams.init();
    if (window.KiberArena.Challenges) window.KiberArena.Challenges.init();
    if (window.KiberArena.Tour) window.KiberArena.Tour.init();
    if (window.KiberArena.Room) window.KiberArena.Room.init();
  }

  window.KiberArena.App = {
    updateHeaderAndStats: updateHeaderAndStats,
    switchTab: switchTab,
    toast: toast,
    openDrawer: openDrawer,
    setProjectorMode: setProjectorMode
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootstrap);
  } else {
    bootstrap();
  }
})();
