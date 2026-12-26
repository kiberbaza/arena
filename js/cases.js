/* KiberБАЗА | Арена - Вкладка 2: Витрина кейсов, честная рулетка с Near-Miss и конфетти */
(function () {
  'use strict';

  window.KiberArena = window.KiberArena || {};

  var showcaseView = null;
  var showcaseGrid = null;
  var lastShowcase = '';
  var openView = null;
  var openBadgeEl = null;
  var openNameEl = null;
  var recipientSelect = null;
  var legendaryBadgeEl = null;
  var rouletteStage = null;
  var rouletteViewport = null;
  var rouletteTrack = null;
  var btnSpinCase = null;
  var btnToggleChances = null;
  var contentsGrid = null;

  var winOverlay = null;
  var winScreenFlash = null;
  var winBanner = null;
  var winScene = null;
  var winCard = null;
  var tiltRaf = null;
  var targetRx = 0;
  var targetRy = 0;
  var winRarityTag = null;
  var winRecipientLine = null;
  var winAssetSlot = null;
  var winItemTitle = null;
  var winItemDesc = null;
  var winItemSub = null;
  var confettiCanvas = null;
  var confettiCtx = null;

  var activeCaseId = null;
  var selectedRecipient = '';
  var viewOnlyMode = false;
  var activeServerSpin = null;
  var spinning = false;
  var spinRaf = null;
  var confettiRaf = null;
  var confettiParticles = [];

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  /* Вычисление эффективных весов с учетом лимита Легендарок на урок */
  function getEffectiveWeights(items) {
    var legInfo = window.KiberArena.Storage.getLegendaryInfo();
    var allowLegendary = legInfo.remaining > 0;
    var weights = [];
    var total = 0;

    for (var i = 0; i < items.length; i++) {
      var raw = Math.max(0, Number(items[i].weight) || 0);
      var w = (items[i].rarity === 'LEGENDARY' && !allowLegendary) ? 0 : raw;
      weights.push(w);
      total += w;
    }

    /* Защита: если все предметы оказались LEGENDARY и лимит 0, откатываем к сырым весам */
    if (total <= 0) {
      total = 0;
      for (var j = 0; j < items.length; j++) {
        var rw = Math.max(1, Number(items[j].weight) || 1);
        weights[j] = rw;
        total += rw;
      }
    }

    return { weights: weights, total: total, allowLegendary: allowLegendary };
  }

  /* Криптографически равномерный генератор [0, 1) для честных шансов */
  function secureRandom() {
    if (window.crypto && window.crypto.getRandomValues) {
      var buf = new Uint32Array(1);
      window.crypto.getRandomValues(buf);
      return buf[0] / 4294967296;
    }
    return Math.random();
  }

  function pickWeightedItem(items, weights, total) {
    var roll = secureRandom() * total;
    var acc = 0;
    for (var i = 0; i < items.length; i++) {
      acc += weights[i];
      if (roll < acc) return items[i];
    }
    return items[items.length - 1];
  }

  /* Построение сегментированной цветной полосы редкостей для карточки кейса */
  function buildRarityBarHtml(caseObj) {
    var cfg = window.KiberArena.CONFIG;
    var sums = {};
    var total = 0;
    for (var i = 0; i < caseObj.items.length; i++) {
      var it = caseObj.items[i];
      var w = Math.max(0, Number(it.weight) || 0);
      sums[it.rarity] = (sums[it.rarity] || 0) + w;
      total += w;
    }
    if (total <= 0) total = 1;

    var html = '';
    for (var r = 0; r < cfg.RARITY_ORDER.length; r++) {
      var rKey = cfg.RARITY_ORDER[r];
      var sw = sums[rKey] || 0;
      if (sw <= 0) continue;
      var pct = Math.max(4, (sw / total) * 100);
      html += '<span class="case-rarity-seg" style="width:' + pct.toFixed(1) + '%;background:' + cfg.RARITIES[rKey].color + '"></span>';
    }
    return html;
  }

  function caseList() {
    return viewOnlyMode ? window.KiberArena.PRESETS.DEFAULT_CASES : window.KiberArena.Storage.getCases();
  }

  function lookupCase(id) {
    return caseList().find(function (c) { return c.id === id; });
  }

  var pendingTick = null;
  var burstTimers = [];
  function scheduleTick(tick) {
    pendingTick = tick;
    if (!document.hidden) spinRaf = requestAnimationFrame(function (now) {
      spinRaf = pendingTick = null;
      tick(now);
    });
  }

  document.addEventListener('visibilitychange', function () {
    if (document.hidden) {
      if (spinRaf) cancelAnimationFrame(spinRaf);
      if (tiltRaf) cancelAnimationFrame(tiltRaf);
      spinRaf = tiltRaf = null;
      stopConfetti();
    } else if (pendingTick) scheduleTick(pendingTick);
  });

  function renderShowcase() {
    if (!showcaseGrid) return;
    var cases = caseList();
    var html = '';

    for (var i = 0; i < cases.length; i++) {
      var c = cases[i];
      var visual = window.KiberArena.PRESETS.renderCaseVisual(c, i > 0);
      var delay = (i * 0.45).toFixed(2) + 's';
      var kibValues = (c.items || []).map(function (it) { return Number(it.kiberons) || 0; });
      var maxKib = kibValues.length ? Math.max.apply(null, kibValues) : 0;
      var topLabel = 'Топ-дроп: ' + maxKib + ' киб.';
      var footHint = viewOnlyMode
        ? '<span class="case-grant-only-badge">Выдает тьютор</span>'
        : '<span class="case-open-hint">Открыть &rarr;</span>';
      html += '<article class="case-card" data-case-id="' + escapeHtml(c.id) + '" style="--case-accent:' + escapeHtml(c.accent || '#06B6D4') + ';--float-delay:' + delay + '" tabindex="0" role="button">' +
        '<div class="case-spotlight" aria-hidden="true"></div>' +
        '<div class="case-gloss-sweep" aria-hidden="true"></div>' +
        '<span class="case-tilt-badge">' + escapeHtml(c.badge || 'КЕЙС') + '</span>' +
        '<span class="case-top-pill mono">' + escapeHtml(topLabel) + '</span>' +
        '<div class="case-pedestal">' +
          '<div class="case-holo-ring" aria-hidden="true"></div>' +
          visual +
        '</div>' +
        '<div class="case-card-name">' + escapeHtml(c.name) + '</div>' +
        '<div class="case-card-desc">' + escapeHtml(c.description || '') + '</div>' +
        '<div class="case-rarity-bar">' + buildRarityBarHtml(c) + '</div>' +
        '<div class="case-card-foot">' +
          '<span>' + c.items.length + ' наград</span>' +
          footHint +
        '</div>' +
      '</article>';
    }

    if (lastShowcase === html) return;
    lastShowcase = html;
    showcaseGrid.innerHTML = html;
  }

  function selectCase(event) {
    var card = event.target.closest('.case-card');
    if (!card || (event.type === 'keydown' && event.key !== 'Enter' && event.key !== ' ')) return;
    event.preventDefault();
    openCase(card.dataset.caseId);
  }

  function renderRecipientOptions() {
    if (!recipientSelect) return;
    var students = window.KiberArena.Storage.getPresentStudents();
    var html = '<option value="">Без имени</option>';
    var foundSelected = false;

    for (var i = 0; i < students.length; i++) {
      var name = students[i].name;
      var isSel = selectedRecipient && selectedRecipient === name;
      if (isSel) foundSelected = true;
      html += '<option value="' + escapeHtml(name) + '"' + (isSel ? ' selected' : '') + '>' + escapeHtml(name) + '</option>';
    }

    if (selectedRecipient && !foundSelected) {
      html += '<option value="' + escapeHtml(selectedRecipient) + '" selected>' + escapeHtml(selectedRecipient) + '</option>';
    }

    recipientSelect.innerHTML = html;
    recipientSelect.value = selectedRecipient || '';
  }

  function buildDropSlotHtml(item, chanceHtml, lazy) {
    var rKey = window.KiberArena.CONFIG.RARITIES[item.rarity] ? item.rarity : 'COMMON';
    var visual = window.KiberArena.PRESETS.renderDropVisual(item.iconKey, item.title, item.image, lazy);
    var geoClass = (rKey === 'MYTHIC' || rKey === 'LEGENDARY') ? 'drop-geo-bg is-diamond' : 'drop-geo-bg';
    var kibText = Number(item.kiberons) > 0 ? '+' + Number(item.kiberons) + ' киб.' : window.KiberArena.CONFIG.RARITIES[rKey].label;
    var descAttr = item.description ? ' title="' + escapeHtml(item.description) + '"' : '';

    return '<div class="drop-slot-card" data-rarity="' + rKey + '"' + descAttr + '>' +
      (chanceHtml || '') +
      '<div class="drop-slot-visual">' +
        '<span class="' + geoClass + '" aria-hidden="true"></span>' +
        visual +
      '</div>' +
      '<div class="drop-slot-title">' + escapeHtml(item.title) + '</div>' +
      '<div class="drop-slot-kib mono">' + escapeHtml(kibText) + '</div>' +
    '</div>';
  }

  function renderCaseContents(caseObj) {
    if (!contentsGrid || !caseObj) return;
    var showChances = Boolean(window.KiberArena.Storage.getSettings().showChances);
    var eff = getEffectiveWeights(caseObj.items);

    if (btnToggleChances) {
      btnToggleChances.setAttribute('aria-pressed', showChances ? 'true' : 'false');
      btnToggleChances.textContent = showChances ? 'Скрыть шансы %' : 'Показать шансы %';
    }

    var html = '';
    for (var i = 0; i < caseObj.items.length; i++) {
      var item = caseObj.items[i];
      var chanceBadge = '';
      if (showChances) {
        var isLockedLeg = item.rarity === 'LEGENDARY' && !eff.allowLegendary;
        var pct = eff.total > 0 ? (eff.weights[i] / eff.total) * 100 : 0;
        chanceBadge = isLockedLeg
          ? '<span class="chance-badge is-locked mono">лимит 0%</span>'
          : '<span class="chance-badge mono">' + pct.toFixed(1) + '%</span>';
      }
      html += buildDropSlotHtml(item, chanceBadge, true);
    }
    contentsGrid.innerHTML = html;
  }

  function renderIdleStrip(caseObj) {
    if (!rouletteTrack || !caseObj || !caseObj.items.length) return;
    rouletteTrack.style.transform = 'translate3d(0px, 0, 0)';
    var html = '';
    for (var i = 0; i < 16; i++) {
      var item = caseObj.items[i % caseObj.items.length];
      html += buildDropSlotHtml(item);
    }
    rouletteTrack.innerHTML = html;
  }

  function updateLegendaryBadge() {
    if (!legendaryBadgeEl) return;
    var info = window.KiberArena.Storage.getLegendaryInfo();
    legendaryBadgeEl.textContent = 'Легендарка: ' + info.remaining + '/' + info.limit;
    legendaryBadgeEl.classList.toggle('is-empty', info.remaining <= 0);
  }

  function openCase(caseId) {
    if (spinning) return;
    var c = lookupCase(caseId);
    if (!c) return;
    activeCaseId = c.id;

    if (showcaseView) showcaseView.hidden = true;
    if (openView) openView.hidden = false;

    if (openBadgeEl) {
      openBadgeEl.textContent = c.badge || 'КЕЙС';
      openBadgeEl.style.background = c.accent || '#06B6D4';
      openBadgeEl.style.color = (c.id === 'boss' || c.id === 'team') ? '#FFFFFF' : '#050A10';
    }
    if (openNameEl) openNameEl.textContent = c.name;

    renderRecipientOptions();
    updateLegendaryBadge();
    renderCaseContents(c);
    renderIdleStrip(c);
    updateViewOnlyUi();
  }

  function updateViewOnlyUi() {
    var ctaRow = document.querySelector('.roulette-cta-row');
    var noteEl = document.getElementById('student-viewonly-note');
    if (btnSpinCase) {
      btnSpinCase.hidden = viewOnlyMode && !activeServerSpin;
    }
    if (noteEl) {
      noteEl.hidden = !(viewOnlyMode && !activeServerSpin);
    }
    if (ctaRow) {
      ctaRow.classList.toggle('is-view-only', viewOnlyMode && !activeServerSpin);
    }
  }

  function setViewOnlyMode(enabled) {
    viewOnlyMode = Boolean(enabled);
    var hint = document.getElementById('cases-hint');
    if (!hint.dataset.defaultText) hint.dataset.defaultText = hint.textContent;
    hint.textContent = viewOnlyMode ? 'Посмотри награды. Когда тьютор выдаст кейс, он появится сверху.' : hint.dataset.defaultText;
    renderShowcase();
    updateViewOnlyUi();
  }

  function showShowcase() {
    if (spinning) return;
    activeCaseId = null;
    if (openView) openView.hidden = true;
    if (showcaseView) showcaseView.hidden = false;
    renderShowcase();
  }

  function setRecipient(studentName) {
    selectedRecipient = String(studentName || '').trim();
    renderRecipientOptions();
    /* Если перешли с Барабана и кейс еще не выбран - сразу подсвечиваем витрину или обновляем селект */
  }

  /* Построение 55 карточек рулетки с честным победителем на индексе 44 и Near-Miss на 43/45 */
  function buildRouletteSequence(caseObj, winnerItem, eff) {
    var totalCards = window.KiberArena.CONFIG.ROULETTE_TOTAL_CARDS || 55;
    var winIndex = window.KiberArena.CONFIG.ROULETTE_WIN_INDEX || 44;
    var topRarities = window.KiberArena.CONFIG.TOP_RARITIES;

    var highTierItems = caseObj.items.filter(function (it) {
      return topRarities.indexOf(it.rarity) !== -1 && it.id !== winnerItem.id;
    });
    if (highTierItems.length === 0) {
      highTierItems = caseObj.items.slice();
    }

    var seq = [];
    for (var i = 0; i < totalCards; i++) {
      if (i === winIndex) {
        seq.push(winnerItem);
      } else {
        seq.push(pickWeightedItem(caseObj.items, eff.weights, eff.total));
      }
    }

    /* Драматургия Near-Miss: с вероятностью ~75% ставим дорогой предмет на 43 или 45 позицию */
    if (highTierItems.length > 0 && Math.random() < 0.78) {
      var nearSlot = Math.random() < 0.5 ? (winIndex - 1) : (winIndex + 1);
      if (nearSlot >= 0 && nearSlot < totalCards) {
        seq[nearSlot] = highTierItems[Math.floor(Math.random() * highTierItems.length)];
      }
    }

    return seq;
  }

  function easeOutQuint(t) {
    return 1 - Math.pow(1 - t, 5);
  }

  function spinCase(options) {
    if (spinning) return;
    var opts = (options && typeof options === 'object' && !options.target) ? options : null;
    if (viewOnlyMode && !(opts && opts.forcedWinningItemId)) {
      if (window.KiberArena.App && window.KiberArena.App.toast) {
        window.KiberArena.App.toast('В режиме ученика кейсы выдает тьютор');
      }
      return;
    }
    window.KiberArena.Audio.unlock();

    if (opts && opts.forcedCaseId) {
      var serverCase = window.KiberArena.PRESETS.DEFAULT_CASES.find(function (c) { return c.id === opts.forcedCaseId; });
      if (!serverCase || !serverCase.items.some(function (it) { return it.id === opts.forcedWinningItemId; })) return false;
      activeServerSpin = opts;
      openCase(opts.forcedCaseId);
    } else {
      activeServerSpin = null;
      if (!activeCaseId) {
        var firstCase = window.KiberArena.Storage.getCases()[0];
        if (!firstCase) return;
        openCase(firstCase.id);
      }
    }

    var caseObj = serverCase || lookupCase(activeCaseId);
    if (!caseObj || !caseObj.items || caseObj.items.length === 0) {
      activeServerSpin = null;
      return;
    }

    hideWinOverlay();
    spinning = true;
    updateViewOnlyUi();
    if (rouletteStage) {
      rouletteStage.classList.add('is-spinning');
      rouletteStage.classList.remove('is-tension');
    }
    if (btnSpinCase) {
      btnSpinCase.disabled = true;
      btnSpinCase.textContent = 'ОТКРЫВАЕМ...';
    }

    /* 1. Определение победителя: в онлайн-комнате строго по forcedWinningItemId с сервера, локально - честно по весам */
    var eff = getEffectiveWeights(caseObj.items);
    var winnerItem = null;
    if (opts && opts.forcedWinningItemId) {
      for (var fi = 0; fi < caseObj.items.length; fi++) {
        if (caseObj.items[fi].id === opts.forcedWinningItemId) {
          winnerItem = caseObj.items[fi];
          break;
        }
      }
    }
    if (!winnerItem) {
      winnerItem = pickWeightedItem(caseObj.items, eff.weights, eff.total);
    }

    window.KiberArena.Audio.prepareWin(winnerItem.rarity);

    /* 2. Сборка ленты из 55 карточек */
    var seq = buildRouletteSequence(caseObj, winnerItem, eff);
    var html = '';
    for (var i = 0; i < seq.length; i++) {
      html += buildDropSlotHtml(seq[i]);
    }
    rouletteTrack.innerHTML = html;
    rouletteTrack.style.transform = 'translate3d(0px, 0, 0)';

    /* 3. Измерение точной геометрии карточек (работает и в обычном, и в проекторном режиме) */
    var firstCard = rouletteTrack.querySelector('.drop-slot-card');
    var cardWidth = firstCard ? firstCard.offsetWidth : 160;
    var trackStyle = getComputedStyle(rouletteTrack);
    var gap = parseFloat(trackStyle.columnGap) || 10;
    var stride = cardWidth + gap;
    var paddingLeft = parseFloat(trackStyle.paddingLeft) || 0;
    var viewportWidth = rouletteViewport ? rouletteViewport.clientWidth : 900;
    var winIndex = window.KiberArena.CONFIG.ROULETTE_WIN_INDEX || 44;

    /* Случайное смещение внутри ширины выигрышной карточки (от 18% до 82%) */
    var jitter = (Math.random() - 0.5) * (cardWidth * 0.64);
    var winCenterX = paddingLeft + winIndex * stride + cardWidth / 2 + jitter;
    var targetOffset = Math.max(0, winCenterX - viewportWidth / 2);

    var duration = (opts && opts.forcedWinningItemId) ? 4500 : 5300;
    var startTime = performance.now();
    var lastCardIdx = -1;

    function tick(now) {
      var elapsed = now - startTime;
      var t = Math.min(1, elapsed / duration);
      var eased = easeOutQuint(t);
      var currentX = targetOffset * eased;

      rouletteTrack.style.transform = 'translate3d(' + (-currentX).toFixed(2) + 'px, 0, 0)';

      /* Синхронный хрусткий щелчок на каждой границе карточки под центральной линией */
      var centerPos = currentX + viewportWidth / 2 - paddingLeft;
      var cardIdx = Math.floor(centerPos / stride);
      if (cardIdx !== lastCardIdx && cardIdx >= 0) {
        lastCardIdx = cardIdx;
        window.KiberArena.Audio.playCaseTick();
      }

      if (t > 0.62 && rouletteStage && !rouletteStage.classList.contains('is-tension')) {
        rouletteStage.classList.add('is-tension');
      }

      if (t < 1) {
        scheduleTick(tick);
      } else {
        spinning = false;
        var finishedOpts = activeServerSpin;
        activeServerSpin = null;
        if (rouletteStage) {
          rouletteStage.classList.remove('is-spinning', 'is-tension');
        }
        if (btnSpinCase) {
          btnSpinCase.disabled = false;
          btnSpinCase.textContent = 'ОТКРЫТЬ КЕЙС';
        }
        updateViewOnlyUi();
        onCaseFinished(caseObj, winnerItem, finishedOpts);
      }
    }

    scheduleTick(tick);
    return true;
  }

  function onCaseFinished(caseObj, winnerItem, serverOpts) {
    var recipient = (serverOpts && serverOpts.recipientName)
      ? serverOpts.recipientName
      : ((recipientSelect && recipientSelect.value) ? recipientSelect.value : 'Без имени');
    var rKey = window.KiberArena.CONFIG.RARITIES[winnerItem.rarity] ? winnerItem.rarity : 'COMMON';

    /* Звук победы по редкости */
    window.KiberArena.Audio.playWin(rKey);

    /* 5 уровней реакции сцены: от спокойного COMMON до масштабного LEGENDARY */
    if ((rKey === 'MYTHIC' || rKey === 'LEGENDARY') && rouletteStage) {
      var shakeCls = rKey === 'LEGENDARY' ? 'is-shaking-heavy' : 'is-shaking';
      rouletteStage.classList.remove('is-shaking', 'is-shaking-heavy');

      rouletteStage.classList.add(shakeCls);
      setTimeout(function () {
        if (rouletteStage) rouletteStage.classList.remove('is-shaking', 'is-shaking-heavy');
      }, rKey === 'LEGENDARY' ? 420 : 280);
    }

    /* В серверном режиме комнаты история и LIVE уже записаны бэкендом */
    if (!(serverOpts && serverOpts.isStudentRoom)) {
      window.KiberArena.Storage.recordCaseDrop({
        studentName: recipient,
        itemTitle: winnerItem.title,
        rarity: rKey,
        kiberons: winnerItem.kiberons,
        caseName: caseObj.shortName || caseObj.name,
        iconKey: winnerItem.iconKey
      });

      if (window.KiberArena.Live) {
        window.KiberArena.Live.publishDrop({
          rarity: rKey,
          itemTitle: winnerItem.title,
          studentName: recipient === 'Без имени' ? '' : recipient,
          caseName: caseObj.shortName || caseObj.name,
          iconKey: winnerItem.iconKey
        });
      }
    }

    updateLegendaryBadge();
    renderCaseContents(caseObj);
    showWinOverlay(winnerItem, recipient, rKey, serverOpts);
    if (serverOpts && typeof serverOpts.onFinished === 'function') {
      serverOpts.onFinished(winnerItem);
    }
  }

  var pendingBonusGrantAction = null;

  function showWinOverlay(item, recipient, rKey, serverOpts) {
    if (!winOverlay || !winCard) return;
    var rMeta = window.KiberArena.CONFIG.RARITIES[rKey];
    winOverlay.setAttribute('data-rarity', rKey);
    winCard.setAttribute('data-rarity', rKey);

    pendingBonusGrantAction = null;
    pendingBonusGrantAction = null;
    var bonusGrant = (serverOpts && serverOpts.bonusGrant) || null;

    /* Кнопка «Открыть еще раз»: в режиме ученика показываем при авто-Реролле или Апгрейде кейса */
    var btnAgain = document.getElementById('btn-win-again');
    if (btnAgain) {
      if (serverOpts && serverOpts.isStudentRoom) {
        if (bonusGrant && typeof serverOpts.onOpenBonusGrant === 'function') {
          btnAgain.hidden = false;
          btnAgain.textContent = bonusGrant.reason === 'upgrade'
            ? 'Открыть кейс выше!'
            : 'Открыть еще раз (Реролл)';
          pendingBonusGrantAction = function () {
            serverOpts.onOpenBonusGrant(bonusGrant);
          };
        } else {
          btnAgain.hidden = true;
          btnAgain.textContent = 'Открыть еще раз';
        }
      } else {
        btnAgain.hidden = false;
        btnAgain.textContent = 'Открыть еще раз';
      }
    }

    /* Разблокировка поля смены ника прямо в оверлее, если выпал «Свой ник на Арене» */
    var nickBox = document.getElementById('win-nick-unlock-box');
    if (nickBox) {
      nickBox.hidden = !(serverOpts && serverOpts.isStudentRoom && serverOpts.unlockedNicknameNow);
    }

    /* Перезапуск анимации карточки и вспышки экрана */
    winCard.classList.remove('reveal-COMMON', 'reveal-RARE', 'reveal-EPIC', 'reveal-MYTHIC', 'reveal-LEGENDARY');

    winCard.classList.add('reveal-' + rKey);

    if (winScreenFlash) {
      winScreenFlash.className = 'win-screen-flash';

      if (rKey === 'MYTHIC') winScreenFlash.classList.add('flash-mythic');
      if (rKey === 'LEGENDARY') winScreenFlash.classList.add('flash-legendary');
    }

    if (winBanner) {
      if (rKey === 'LEGENDARY') {
        winBanner.textContent = 'ЛЕГЕНДАРНЫЙ ДРОП!';
        winBanner.hidden = false;
      } else if (rKey === 'MYTHIC') {
        winBanner.textContent = 'МИФИЧЕСКИЙ ДРОП!';
        winBanner.hidden = false;
      } else if (rKey === 'EPIC') {
        winBanner.textContent = 'ЭПИЧЕСКАЯ НАГРАДА!';
        winBanner.hidden = false;
      } else {
        winBanner.hidden = true;
      }
    }

    if (winRarityTag) winRarityTag.textContent = rMeta.label;
    if (winRecipientLine) {
      winRecipientLine.textContent = recipient && recipient !== 'Без имени'
        ? 'Получатель: ' + recipient
        : 'Награда открыта на сцене';
    }
    if (winAssetSlot) {
      winAssetSlot.innerHTML = window.KiberArena.PRESETS.renderDropVisual(item.iconKey, item.title, item.image);
    }
    if (winItemTitle) winItemTitle.textContent = item.title;
    if (winItemDesc) {
      winItemDesc.textContent = item.description || '';
      winItemDesc.hidden = !item.description;
    }
    if (winItemSub) {
      if (bonusGrant && bonusGrant.reason === 'reroll') {
        winItemSub.textContent = 'РЕРОЛЛ - ПОВТОРНЫЙ КЕЙС УЖЕ ВЫДАН АВТОМАТИЧЕСКИ!';
      } else if (bonusGrant && bonusGrant.reason === 'upgrade') {
        winItemSub.textContent = 'АПГРЕЙД - КЕЙС УРОВНЕМ ВЫШЕ УЖЕ ВЫДАН АВТОМАТИЧЕСКИ!';
      } else {
        winItemSub.textContent = Number(item.kiberons) > 0
          ? '+' + Number(item.kiberons) + ' КИБЕРОНОВ ЗАПИСАНО В ИСТОРИЮ УРОКА'
          : 'НАГРАДА ЗАПИСАНА В ИСТОРИЮ УРОКА';
      }
    }

    winOverlay.hidden = false;

    /* 5 уровней частиц: COMMON - без частиц, RARE - легкие искры, EPIC - конфетти, MYTHIC - пушки с двух сторон, LEGENDARY - 3-волновой праздничный салют */
    if (rKey === 'COMMON') {
      stopConfetti();
    } else {
      launchConfetti(rKey);
    }
  }

  function hideWinOverlay() {
    if (winOverlay) winOverlay.hidden = true;
    if (winScene) winScene.style.transform = '';
    if (tiltRaf) {
      cancelAnimationFrame(tiltRaf);
      tiltRaf = null;
    }
    if (window.KiberArena.Audio && window.KiberArena.Audio.stopWinMusic) {
      window.KiberArena.Audio.stopWinMusic();
    }
    stopConfetti();
  }

  /* Легкий 60 FPS Canvas частиц и салюта (оптимизировано для ноутбуков и проекторов) */
  function launchConfetti(rarityKey) {
    if (document.hidden) return;
    stopConfetti();
    if (!confettiCanvas || document.documentElement.classList.contains('motion-paused')) return;
    confettiCtx = confettiCanvas.getContext('2d');
    var w = window.innerWidth;
    var h = window.innerHeight;
    confettiCanvas.width = w;
    confettiCanvas.height = h;
    confettiCtx.setTransform(1, 0, 0, 1, 0, 0);

    var isRare = rarityKey === 'RARE';
    var isEpic = rarityKey === 'EPIC';
    var isMythic = rarityKey === 'MYTHIC';
    var isLegendary = rarityKey === 'LEGENDARY';

    var colors = isLegendary
      ? ['#FACC15', '#F59E0B', '#FEF08A', '#06B6D4', '#FFFFFF', '#FF6B00', '#34D399']
      : isMythic
        ? ['#EF4444', '#F97316', '#FACC15', '#EC4899', '#FFFFFF']
        : isEpic
          ? ['#EC4899', '#A855F7', '#22D3EE', '#FEF08A', '#FFFFFF']
          : ['#A855F7', '#C084FC', '#38BDF8', '#E9D5FF'];

    confettiParticles = [];

    function spawnBurst(cx, cy, n, power, upwardBias) {
      for (var i = 0; i < n; i++) {
        var angle = Math.random() * Math.PI * 2;
        var speed = (2.4 + Math.random() * 8.8) * power;
        confettiParticles.push({
          x: cx + (Math.random() - 0.5) * 70,
          y: cy + (Math.random() - 0.5) * 36,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - (upwardBias || 4.8),
          size: isRare ? (4 + Math.random() * 3) : (6 + Math.random() * 6),
          rot: Math.random() * Math.PI * 2,
          vrot: (Math.random() - 0.5) * 0.22,
          color: colors[i % colors.length],
          shape: isRare ? 'spark' : (i % 3 === 0 ? 'spark' : 'rect'),
          gravity: isRare ? 0.06 : 0.21,
          decay: isLegendary ? 0.0085 : (isRare ? 0.014 : 0.011),
          life: 1
        });
      }
    }

    if (isRare) {
      spawnBurst(w * 0.5, h * 0.48, 22, 0.55, 2.2);
    } else if (isEpic) {
      spawnBurst(w * 0.5, h * 0.46, 52, 0.95, 5.0);
    } else if (isMythic) {
      spawnBurst(w * 0.5, h * 0.45, 68, 1.12, 5.4);
      burstTimers.push(setTimeout(function () {
        if (winOverlay && !winOverlay.hidden) {
          spawnBurst(w * 0.26, h * 0.52, 32, 1.0, 5.8);
          spawnBurst(w * 0.74, h * 0.52, 32, 1.0, 5.8);
        }
      }, 220));
    } else if (isLegendary) {
      spawnBurst(w * 0.5, h * 0.45, 95, 1.28, 5.8);
      burstTimers.push(setTimeout(function () {
        if (winOverlay && !winOverlay.hidden) {
          spawnBurst(w * 0.24, h * 0.34, 48, 1.1, 5.0);
          spawnBurst(w * 0.76, h * 0.34, 48, 1.1, 5.0);
        }
      }, 320));
      burstTimers.push(setTimeout(function () {
        if (winOverlay && !winOverlay.hidden) {
          spawnBurst(w * 0.38, h * 0.24, 38, 0.95, 3.2);
          spawnBurst(w * 0.62, h * 0.24, 38, 0.95, 3.2);
        }
      }, 680));
    }

    if (confettiRaf) cancelAnimationFrame(confettiRaf);
    function step() {
      if (document.documentElement.classList.contains('is-eco')) return stopConfetti();
      confettiCtx.clearRect(0, 0, w, h);
      var alive = 0;
      for (var j = 0; j < confettiParticles.length; j++) {
        var p = confettiParticles[j];
        p.x += p.vx;
        p.y += p.vy;
        p.vy += p.gravity;
        p.vx *= 0.99;
        p.rot += p.vrot;
        p.life -= p.decay;
        if (p.life > 0 && p.y < h + 50) {
          alive++;
          confettiCtx.globalAlpha = Math.max(0, p.life);
          confettiCtx.fillStyle = p.color;
          if (p.shape === 'spark') {
            confettiCtx.fillRect(p.x - p.size * 0.4, p.y - p.size * 0.4, p.size * 0.8, p.size * 0.8);
          } else {
            confettiCtx.save();
            confettiCtx.translate(p.x, p.y);
            confettiCtx.rotate(p.rot);
            confettiCtx.fillRect(-p.size / 2, -p.size * 0.35, p.size, p.size * 0.7);
            confettiCtx.restore();
          }
        }
      }
      confettiCtx.globalAlpha = 1;
      if (alive > 0) {
        confettiRaf = requestAnimationFrame(step);
      } else {
        confettiRaf = null;
        confettiCtx.clearRect(0, 0, w, h);
      }
    }
    confettiRaf = requestAnimationFrame(step);
  }

  function stopConfetti() {
    burstTimers.forEach(clearTimeout);
    burstTimers = [];
    confettiParticles = [];
    if (confettiRaf) {
      cancelAnimationFrame(confettiRaf);
      confettiRaf = null;
    }
    if (confettiCtx && confettiCanvas) {
      confettiCtx.clearRect(0, 0, confettiCanvas.width, confettiCanvas.height);
    }
  }

  function init() {
    showcaseView = document.getElementById('cases-showcase-view');
    showcaseGrid = document.getElementById('cases-showcase-grid');
    showcaseGrid.addEventListener('click', selectCase);
    showcaseGrid.addEventListener('keydown', selectCase);
    openView = document.getElementById('case-open-view');
    openBadgeEl = document.getElementById('open-case-badge');
    openNameEl = document.getElementById('open-case-name');
    recipientSelect = document.getElementById('case-recipient-select');
    legendaryBadgeEl = document.getElementById('open-case-legendary-badge');
    rouletteStage = document.getElementById('roulette-stage');
    rouletteViewport = document.getElementById('roulette-viewport');
    rouletteTrack = document.getElementById('roulette-track');
    btnSpinCase = document.getElementById('btn-spin-case');
    btnToggleChances = document.getElementById('btn-toggle-chances');
    contentsGrid = document.getElementById('case-contents-grid');

    winOverlay = document.getElementById('case-win-overlay');
    winScreenFlash = document.getElementById('win-screen-flash');
    winBanner = document.getElementById('win-cinematic-banner');
    winScene = document.getElementById('win-3d-scene');
    winCard = document.getElementById('case-win-card');
    winRarityTag = document.getElementById('win-rarity-tag');
    winRecipientLine = document.getElementById('win-recipient-line');
    winAssetSlot = document.getElementById('win-asset-slot');
    winItemTitle = document.getElementById('win-item-title');
    winItemDesc = document.getElementById('win-item-desc');
    winItemSub = document.getElementById('win-item-sub');
    confettiCanvas = document.getElementById('confetti-canvas');

    /* Плавный GPU-наклон 3D-сцены через rAF (не конфликтует с анимацией входа карточки) */
    if (winOverlay && winScene) {
      winOverlay.addEventListener('mousemove', function (ev) {
        if (document.documentElement.classList.contains('motion-paused') || winOverlay.hidden) return;
        var nx = (ev.clientX / Math.max(1, window.innerWidth) - 0.5) * 2;
        var ny = (ev.clientY / Math.max(1, window.innerHeight) - 0.5) * 2;
        targetRx = Math.max(-7, Math.min(7, -ny * 6));
        targetRy = Math.max(-9, Math.min(9, nx * 8));
        if (!tiltRaf) {
          tiltRaf = requestAnimationFrame(function () {
            tiltRaf = null;
            if (winScene && winOverlay && !winOverlay.hidden) {
              winScene.style.transform = 'perspective(1100px) rotateX(' + targetRx.toFixed(2) + 'deg) rotateY(' + targetRy.toFixed(2) + 'deg)';
            }
          });
        }
      });
      winOverlay.addEventListener('mouseleave', function () {
        if (winScene) winScene.style.transform = '';
      });
    }

    document.getElementById('btn-back-to-showcase').addEventListener('click', showShowcase);
    btnSpinCase.addEventListener('click', spinCase);

    recipientSelect.addEventListener('change', function () {
      selectedRecipient = this.value;
    });

    btnToggleChances.addEventListener('click', function () {
      var cur = Boolean(window.KiberArena.Storage.getSettings().showChances);
      window.KiberArena.Storage.updateSetting('showChances', !cur);
      if (activeCaseId) {
        renderCaseContents(lookupCase(activeCaseId));
      }
    });

    document.getElementById('btn-win-again').addEventListener('click', function () {
      var bonusFn = pendingBonusGrantAction;
      pendingBonusGrantAction = null;
      hideWinOverlay();
      if (bonusFn) {
        bonusFn();
      } else {
        spinCase();
      }
    });

    document.getElementById('btn-win-close').addEventListener('click', hideWinOverlay);

    window.KiberArena.Storage.subscribe(function (topic) {
      if (topic === 'groups') {
        renderRecipientOptions();
      }
      if (topic === 'cases' || topic === 'lesson' || topic === 'settings') {
        renderShowcase();
        updateLegendaryBadge();
        if (activeCaseId) {
          var c = lookupCase(activeCaseId);
          if (c) renderCaseContents(c);
        }
      }
    });

    renderShowcase();
    renderRecipientOptions();
    updateLegendaryBadge();
  }

  window.KiberArena.Cases = {
    init: init,
    openCase: openCase,
    showShowcase: showShowcase,
    spin: spinCase,
    setRecipient: setRecipient,
    setViewOnlyMode: setViewOnlyMode,
    hideOverlay: hideWinOverlay,
    isSpinning: function () { return spinning; },
    getActiveCaseId: function () { return activeCaseId; }
  };
})();
