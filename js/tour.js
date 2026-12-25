/* KiberБАЗА | Арена - Адаптивный визуальный гайд (только локальный режим и пульт тьютора) */
(function () {
  'use strict';

  window.KiberArena = window.KiberArena || {};

  var STORAGE_KEY_LOCAL = 'kiberarena_tour_done_v1';
  var STORAGE_KEY_TUTOR = 'kiberarena_tour_tutor_done_v1';

  var LOCAL_STEPS = [
    {
      selector: '#brand-plaque',
      tab: 'wheel',
      title: 'Добро пожаловать в KiberБАЗА | Арена!',
      text: 'Это игровой комбайн 4 в 1 для школьного проектора: Барабан имен, Кейсы с киберонами, командные Сражения и Контракты с таймером.',
      hint: 'Давай за минуту пройдемся по всем основным возможностям Арены'
    },
    {
      selector: '.live-bar',
      tab: 'wheel',
      title: 'Живая LIVE-лента выпадений',
      text: 'Вверху экрана в реальном времени появляются свежие дропы учеников. Слева можно включить фильтр «Все», «Топ» (Эпик, Мифик, Легендарка) или «Класс».',
      hint: 'В онлайн-комнатах лента защищена автоматическим антиспам-фильтром'
    },
    {
      selector: '#btn-open-groups',
      tab: 'wheel',
      title: 'Выбор группы и отметка присутствующих',
      text: 'Нажми на кнопку группы в правом верхнем углу - откроется панель состава класса. Там можно отметить присутствующих, вставить список учеников и сохранить бэкап в JSON.',
      hint: 'На Барабан и в Сражения попадают только отмеченные ученики'
    },
    {
      selector: '#btn-spin-wheel',
      tab: 'wheel',
      title: 'Режим 1: Барабан имен',
      text: 'Жми «КРУТИТЬ БАРАБАН» (или пробел), чтобы выбрать ученика. Справа можно в 1 клик исключить или вернуть любого ученика в текущий круг.',
      hint: 'После остановки победителя можно сразу отправить в Кейсы'
    },
    {
      selector: '#cases-showcase-grid',
      tab: 'cases',
      title: 'Режим 2: Витрина кейсов и рулетка',
      text: '4 кейса с честными шансами и топ-дропами 10, 20, 50 и 100 киберонов. Гарантированные кибероны выпадают только в Мификах и Легендарках.',
      hint: 'Лимит Легендарки на урок настраивается по клику на плитку «Легендарка»'
    },
    {
      selector: '.header-tabs',
      tab: 'teams',
      title: 'Режимы 3 и 4: Сражения и Контракты',
      text: 'В «Сражениях» класс делится на команды (2 клика меняют участников местами). В «Контрактах» - банк заданий по возрасту со встроенным таймером.',
      hint: 'Переключай вкладки в 1 клик или клавишами 1, 2, 3, 4'
    },
    {
      selector: '#btn-open-history',
      tab: 'wheel',
      title: 'История урока, звук и кнопка «Гайд»',
      text: 'В «Истории» суммируются все кибероны за занятие. Рядом - кнопка «Гайд» для повторного запуска этой инструкции, громкость и тема.',
      hint: 'Нажми M для быстрого выключения/включения звука'
    },
    {
      selector: '#btn-projector-mode',
      tab: 'wheel',
      title: 'Режим Проектора для доски',
      text: 'Нажми «Проектор» (или клавишу F), чтобы скрыть лишние панели, увеличить шрифты для последних парт и вывести компактный пульт внизу экрана.',
      hint: 'Горячие клавиши: Space - запуск, 1-4 - вкладки, M - звук, F - проектор, Esc - закрыть'
    }
  ];

  var TUTOR_STEPS = [
    {
      selector: '#tutor-room-bar',
      tab: 'classroom',
      title: 'Панель комнаты урока (режим Kahoot)',
      text: 'Здесь создается 4-значный код комнаты урока. Можно прикрепить локальную группу, чтобы дети 6-8 лет заходили в 1 клик по кнопке со своим именем.',
      hint: 'В активной комнате здесь доступны Код для доски, Экран проектора и Пауза урока'
    },
    {
      selector: '#panel-classroom',
      tab: 'classroom',
      title: 'Вкладка «Класс и выдача»',
      text: 'Живой список подключенных учеников с онлайн-индикатором, 4 кнопками мгновенной выдачи кейсов (+Баз, +Зол, +Ком, +Босс) и серверным Журналом выдачи с защитой от F12.',
      hint: 'Кнопка «Выдать / Выдано» синхронизирует статус награды на экране ученика'
    },
    {
      selector: '#btn-spin-wheel',
      tab: 'wheel',
      title: 'Барабан с отправкой кейса ученику',
      text: 'В активной комнате Барабан автоматически берет подключенных учеников. После выпадения победителя нажми «Отправить кейс» - кейс сразу прилетит на его ноутбук!',
      hint: 'Результат барабана автоматически зеркалируется на Экран проектора'
    },
    {
      selector: '#cases-showcase-grid',
      tab: 'cases',
      title: 'Кейсы и серверная честность',
      text: 'Шансы и лимит Легендарок считаются на сервере. Когда ученик открывает выданный кейс, через 4.5 секунды его приз эффектно всплывает на Экране проектора.',
      hint: 'Глобальная LIVE-лента включается автоматически при 3 и более активных учениках'
    },
    {
      selector: '.header-tabs',
      tab: 'teams',
      title: 'Синхронизация Сражений и Контрактов',
      text: 'Собранные команды и запущенный Контракт с таймером автоматически появляются на Экране проектора и во вкладке «Моя команда» у каждого ученика.',
      hint: 'Переключай режимы сверху или клавишами 1-4'
    },
    {
      selector: '#btn-start-tour',
      tab: 'classroom',
      title: 'Инструкция всегда под рукой',
      text: 'Ты всегда можешь открыть этот гайд повторно кнопкой «Гайд» в шапке. Ученики и проектор видят только свой чистый экран без лишних подсказок.',
      hint: 'Готово - создавай комнату урока и запускай Арену!'
    }
  ];

  var layerEl = null;
  var spotlightEl = null;
  var pointerEl = null;
  var cardEl = null;
  var stepPillEl = null;
  var closeBtnEl = null;
  var titleEl = null;
  var textEl = null;
  var hintEl = null;
  var prevBtnEl = null;
  var nextBtnEl = null;
  var dotsEl = null;

  var active = false;
  var mandatory = false;
  var activeSteps = LOCAL_STEPS;
  var activeRoleKey = 'local';
  var stepIdx = 0;

  function getRoleAllowed() {
    if (!window.KiberArena.Room || !window.KiberArena.Room.getMode) return 'local';
    var mode = window.KiberArena.Room.getMode();
    if (mode === 'local' || mode === 'tutor') return mode;
    return null;
  }

  function storageKeyFor(role) {
    return role === 'tutor' ? STORAGE_KEY_TUTOR : STORAGE_KEY_LOCAL;
  }

  function isCompleted(role) {
    try {
      return localStorage.getItem(storageKeyFor(role)) === '1';
    } catch (e) {
      return false;
    }
  }

  function markCompleted(role) {
    try {
      localStorage.setItem(storageKeyFor(role), '1');
    } catch (e) {}
  }

  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  function isElementVisible(el) {
    if (!el) return false;
    var rect = el.getBoundingClientRect();
    return rect.width > 4 && rect.height > 4 && window.getComputedStyle(el).display !== 'none';
  }

  function positionStep() {
    if (!active || !layerEl) return;
    var step = activeSteps[stepIdx];
    if (!step) return;

    var target = document.querySelector(step.selector);
    var vw = window.innerWidth;
    var vh = window.innerHeight;
    var pad = 8;
    var hasValidRect = isElementVisible(target);

    if (hasValidRect) {
      var rect = target.getBoundingClientRect();
      var sl = clamp(rect.left - pad, 4, vw - 20);
      var st = clamp(rect.top - pad, 4, vh - 20);
      var sw = Math.min(rect.width + pad * 2, vw - sl - 4);
      var sh = Math.min(rect.height + pad * 2, vh - st - 4);

      spotlightEl.style.left = sl + 'px';
      spotlightEl.style.top = st + 'px';
      spotlightEl.style.width = sw + 'px';
      spotlightEl.style.height = sh + 'px';
      spotlightEl.style.opacity = '1';

      var ptrX = clamp(sl + sw / 2, 56, vw - 56);
      var spaceBelow = vh - (st + sh);
      var placeBelow = spaceBelow >= 235 || st < 190;

      pointerEl.style.left = ptrX + 'px';
      if (placeBelow) {
        pointerEl.style.top = (st + sh + 8) + 'px';
        pointerEl.classList.remove('point-down');
        pointerEl.classList.add('point-up');
      } else {
        pointerEl.style.top = Math.max(12, st - 38) + 'px';
        pointerEl.classList.remove('point-up');
        pointerEl.classList.add('point-down');
      }
      pointerEl.hidden = false;

      var cardW = Math.min(430, vw - 24);
      cardEl.style.width = cardW + 'px';
      var cardH = cardEl.offsetHeight || 220;
      var cardLeft = clamp(sl + sw / 2 - cardW / 2, 12, vw - cardW - 12);
      var cardTop = placeBelow
        ? clamp(st + sh + 48, 16, vh - cardH - 14)
        : clamp(st - cardH - 48, 16, vh - cardH - 14);

      cardEl.style.left = cardLeft + 'px';
      cardEl.style.top = cardTop + 'px';
    } else {
      spotlightEl.style.opacity = '0';
      pointerEl.hidden = true;
      var cw = Math.min(440, vw - 24);
      cardEl.style.width = cw + 'px';
      cardEl.style.left = Math.round((vw - cw) / 2) + 'px';
      cardEl.style.top = Math.round(Math.max(40, (vh - 240) / 2)) + 'px';
    }
  }

  function renderStep() {
    var step = activeSteps[stepIdx];
    if (!step) return;

    if (step.tab && window.KiberArena.App && window.KiberArena.App.switchTab) {
      window.KiberArena.App.switchTab(step.tab);
      if (step.tab === 'cases' && window.KiberArena.Cases && window.KiberArena.Cases.showShowcase) {
        window.KiberArena.Cases.showShowcase();
      }
    }

    if (stepPillEl) stepPillEl.textContent = 'ШАГ ' + (stepIdx + 1) + ' / ' + activeSteps.length;
    if (titleEl) titleEl.textContent = step.title;
    if (textEl) textEl.textContent = step.text;
    if (hintEl) hintEl.textContent = step.hint || '';
    if (closeBtnEl) closeBtnEl.hidden = mandatory;

    if (prevBtnEl) {
      prevBtnEl.disabled = stepIdx === 0;
      prevBtnEl.style.visibility = stepIdx === 0 ? 'hidden' : 'visible';
    }
    if (nextBtnEl) {
      nextBtnEl.innerHTML = stepIdx === activeSteps.length - 1 ? 'Начать урок!' : 'Далее &rarr;';
    }

    if (dotsEl) {
      var dotsHtml = '';
      for (var i = 0; i < activeSteps.length; i++) {
        dotsHtml += '<span class="tour-dot' + (i === stepIdx ? ' active' : (i < stepIdx ? ' done' : '')) + '"></span>';
      }
      dotsEl.innerHTML = dotsHtml;
    }

    setTimeout(positionStep, 50);
  }

  function start(isMandatory) {
    if (!layerEl) return;
    var allowedRole = getRoleAllowed();
    if (!allowedRole) return; /* Полностью отключен на экране входа, у ученика и на проекторе */

    if (document.body.classList.contains('projector-mode') && window.KiberArena.App) {
      window.KiberArena.App.setProjectorMode(false);
    }

    activeRoleKey = allowedRole;
    activeSteps = (allowedRole === 'tutor') ? TUTOR_STEPS : LOCAL_STEPS;
    mandatory = Boolean(isMandatory);
    active = true;
    stepIdx = 0;
    layerEl.hidden = false;
    renderStep();
  }

  function finish(silent) {
    active = false;
    if (!silent) {
      markCompleted(activeRoleKey);
    }
    if (layerEl) layerEl.hidden = true;
    if (!silent && window.KiberArena.App && window.KiberArena.App.switchTab) {
      window.KiberArena.App.switchTab(activeRoleKey === 'tutor' ? 'classroom' : 'wheel');
    }
  }

  function maybeStartAuto(role) {
    if (role !== 'local' && role !== 'tutor') return;
    if (isCompleted(role)) return;
    setTimeout(function () {
      if (getRoleAllowed() === role) {
        start(true);
      }
    }, 300);
  }

  function init() {
    layerEl = document.getElementById('tour-layer');
    spotlightEl = document.getElementById('tour-spotlight');
    pointerEl = document.getElementById('tour-pointer');
    cardEl = document.getElementById('tour-card');
    stepPillEl = document.getElementById('tour-step-pill');
    closeBtnEl = document.getElementById('tour-close-btn');
    titleEl = document.getElementById('tour-title');
    textEl = document.getElementById('tour-text');
    hintEl = document.getElementById('tour-action-hint');
    prevBtnEl = document.getElementById('tour-prev-btn');
    nextBtnEl = document.getElementById('tour-next-btn');
    dotsEl = document.getElementById('tour-dots');

    if (!layerEl) return;

    prevBtnEl.addEventListener('click', function () {
      if (stepIdx > 0) {
        stepIdx -= 1;
        renderStep();
      }
    });

    nextBtnEl.addEventListener('click', function () {
      if (window.KiberArena.Audio) {
        window.KiberArena.Audio.unlock();
        window.KiberArena.Audio.playSwap();
      }
      if (stepIdx < activeSteps.length - 1) {
        stepIdx += 1;
        renderStep();
      } else {
        finish(false);
      }
    });

    closeBtnEl.addEventListener('click', function () {
      if (!mandatory) finish(false);
    });

    window.addEventListener('resize', function () {
      if (active) positionStep();
    });
  }

  window.KiberArena.Tour = {
    init: init,
    start: start,
    finish: finish,
    maybeStartAuto: maybeStartAuto,
    isActive: function () { return active; },
    isMandatory: function () { return mandatory; }
  };
})();
