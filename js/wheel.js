/* KiberБАЗА | Арена - Вкладка 1: Игровой LED-Барабан с искрами, живым тикером и панелью участников */
(function () {
  'use strict';

  window.KiberArena = window.KiberArena || {};

  var SLICE_PALETTE = [
    ['#06B6D4', '#0E4E6E'],
    ['#3B82F6', '#172E6E'],
    ['#A855F7', '#4B1D7A'],
    ['#EC4899', '#7C1549'],
    ['#F97316', '#7C2D12'],
    ['#10B981', '#065F46'],
    ['#6366F1', '#282678'],
    ['#0EA5E9', '#0B4369'],
    ['#D946EF', '#6B1878'],
    ['#F59E0B', '#78350F']
  ];

  var canvas = null;
  var ctx = null;
  var fxCanvas = null;
  var fxCtx = null;
  var stageEl = null;
  var btnSpin = null;
  var chkExclude = null;
  var remainingBadge = null;
  var btnReset = null;
  var overlayEl = null;
  var winnerNameEl = null;
  var winnerBtnNameEl = null;
  var btnOpenCase = null;
  var btnSpinAgain = null;
  var tickerNameEl = null;
  var rosterChipsEl = null;
  var recentListEl = null;

  var currentAngle = 0;
  var pointerAngle = 0;
  var pointerVel = 0;
  var spinning = false;
  var winCelebrationUntil = 0;
  var lastWinner = null;
  var canvasSize = 440;
  var ledPhase = 0;
  var sparks = [];
  var confetti = [];

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function getSourceStudents() {
    if (window.KiberArena.Room && window.KiberArena.Room.shouldUseRoomRoster && window.KiberArena.Room.shouldUseRoomRoster()) {
      return window.KiberArena.Room.getRoomStudents();
    }
    return window.KiberArena.Storage.getPresentStudents();
  }

  function getActivePool() {
    var present = getSourceStudents();
    var settings = window.KiberArena.Storage.getSettings();
    var excluded = window.KiberArena.Storage.getLesson().excludedStudentIds || [];
    if (!settings.excludeWheelWinners) return present;
    return present.filter(function (s) { return excluded.indexOf(s.id) === -1; });
  }

  var wheelLabels = new Map();
  var stageSize = { width: 0, height: 0 };

  function resizeCanvas() {
    if (!canvas || !stageEl) return;
    var rect = stageEl.getBoundingClientRect();
    stageSize = rect;
    wheelLabels.clear();
    var size = Math.floor(Math.min(rect.width - 28, rect.height - 62));
    if (size < 250) size = 250;
    canvasSize = size;

    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.style.width = size + 'px';
    canvas.style.height = size + 'px';
    canvas.width = Math.floor(size * dpr);
    canvas.height = Math.floor(size * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    if (fxCanvas && fxCtx) {
      fxCanvas.width = Math.floor(rect.width * dpr);
      fxCanvas.height = Math.floor(rect.height * dpr);
      fxCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    draw(performance.now());
  }

  function spawnPegSparks(cx, py) {
    for (var i = 0; i < 6; i++) {
      var a = (Math.random() - 0.5) * Math.PI * 0.9 - Math.PI / 2;
      var spd = 2.2 + Math.random() * 4.5;
      sparks.push({
        x: cx,
        y: py,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd + 1.5,
        r: 2 + Math.random() * 2.5,
        color: i % 2 === 0 ? '#FEF08A' : '#38BDF8',
        life: 1
      });
    }
  }

  function spawnWheelConfetti() {
    if (!stageEl || document.documentElement.classList.contains('motion-paused')) return;
    var rect = stageSize;
    var cols = ['#FACC15', '#06B6D4', '#EC4899', '#A855F7', '#34D399', '#FFFFFF'];
    for (var i = 0; i < 85; i++) {
      var a = Math.random() * Math.PI * 2;
      var spd = 3 + Math.random() * 9;
      confetti.push({
        x: rect.width / 2,
        y: rect.height / 2,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 4,
        size: 5 + Math.random() * 6,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 0.28,
        color: cols[i % cols.length],
        life: 1
      });
    }
  }

  function draw(now) {
    if (!ctx) return;
    var pool = spinningPool || getActivePool();
    var size = canvasSize;
    var cx = size / 2;
    var cy = size / 2 + 10;
    var outerR = Math.max(90, size / 2 - 20);
    var bezelThick = 18;
    var wheelR = outerR - bezelThick;

    ctx.clearRect(0, 0, size, size);

    /* Внешнее глубокое сияние за барабаном */
    var isWinGlow = now < winCelebrationUntil;
    var glow = ctx.createRadialGradient(cx, cy, wheelR * 0.72, cx, cy, outerR + 18);
    glow.addColorStop(0, isWinGlow ? 'rgba(250, 204, 21, 0.36)' : 'rgba(6, 182, 212, 0.28)');
    glow.addColorStop(1, 'rgba(6, 182, 212, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(cx, cy, outerR + 18, 0, Math.PI * 2);
    ctx.fill();

    /* 3D металлический корпус-обод с фаской */
    var rimGrad = ctx.createLinearGradient(cx - outerR, cy - outerR, cx + outerR, cy + outerR);
    rimGrad.addColorStop(0, '#475569');
    rimGrad.addColorStop(0.32, '#1E293B');
    rimGrad.addColorStop(0.68, '#0B1120');
    rimGrad.addColorStop(1, '#334155');
    ctx.fillStyle = rimGrad;
    ctx.beginPath();
    ctx.arc(cx, cy, outerR, 0, Math.PI * 2);
    ctx.fill();

    ctx.lineWidth = 2.5;
    ctx.strokeStyle = isWinGlow ? '#FACC15' : 'rgba(56, 189, 248, 0.75)';
    ctx.stroke();

    /* Внутренний темный желоб обода */
    ctx.beginPath();
    ctx.arc(cx, cy, wheelR + 4, 0, Math.PI * 2);
    ctx.fillStyle = '#050A10';
    ctx.fill();

    /* 24 мягких бегущих LED-лампочки по ободу (плавная синусоида по времени без резкого стробоскопа) */
    var bulbCount = 24;
    var bulbRingR = outerR - bezelThick * 0.45;
    var tSec = (now || performance.now()) * 0.001;
    var wavePhase = spinning ? (tSec * 4.2) : (isWinGlow ? (tSec * 3.6) : (tSec * 1.6));

    for (var b = 0; b < bulbCount; b++) {
      var ba = (b / bulbCount) * Math.PI * 2 - Math.PI / 2;
      var bx = cx + Math.cos(ba) * bulbRingR;
      var by = cy + Math.sin(ba) * bulbRingR;

      /* Плавное затухание и перетекание яркости без бешеного мигания */
      var wave = isWinGlow
        ? (0.5 + 0.5 * Math.sin(tSec * 5.0 + (b % 2) * Math.PI))
        : (0.5 + 0.5 * Math.sin(ba * 3.0 - wavePhase));
      var brightness = 0.22 + 0.78 * Math.pow(wave, 2.0);
      var bCol = (b % 3 === 0) ? '#FACC15' : (b % 3 === 1 ? '#38BDF8' : '#F472B6');

      /* Быстрый мягкий ореол без тяжелого shadowBlur */
      if (brightness > 0.45) {
        ctx.save();
        ctx.globalAlpha = (brightness - 0.35) * 0.42;
        ctx.fillStyle = bCol;
        ctx.beginPath();
        ctx.arc(bx, by, 7.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      ctx.save();
      ctx.globalAlpha = brightness;
      ctx.fillStyle = bCol;
      ctx.beginPath();
      ctx.arc(bx, by, 2.7 + brightness * 1.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    if (pool.length === 0) {
      ctx.fillStyle = '#0F172A';
      ctx.beginPath();
      ctx.arc(cx, cy, wheelR, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#F8FAFC';
      ctx.font = '800 ' + Math.round(size * 0.048) + 'px Onest, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('Все уже выпадали!', cx, cy - 12);
      ctx.fillStyle = '#38BDF8';
      ctx.font = '700 ' + Math.round(size * 0.036) + 'px Onest, system-ui, sans-serif';
      ctx.fillText('Нажми «Сбросить круг»', cx, cy + 20);
      drawPointer(cx, cy - outerR - 4);
      return;
    }

    var count = pool.length;
    var sliceArc = (Math.PI * 2) / count;
    var baseFont = Math.min(24, Math.max(13, Math.round((wheelR * 0.145) - count * 0.42)));
    if (document.body.classList.contains('projector-mode')) {
      baseFont = Math.min(28, baseFont + 3);
    }

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(currentAngle);

    for (var i = 0; i < count; i++) {
      var startA = i * sliceArc;
      var endA = startA + sliceArc;
      var pal = SLICE_PALETTE[i % SLICE_PALETTE.length];

      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, wheelR, startA, endA);
      ctx.closePath();

      var sGrad = ctx.createRadialGradient(0, 0, wheelR * 0.12, 0, 0, wheelR);
      sGrad.addColorStop(0, pal[1]);
      sGrad.addColorStop(0.72, pal[0]);
      sGrad.addColorStop(1, pal[0]);
      ctx.fillStyle = sGrad;
      ctx.fill();

      /* Глянцевый блик вдоль внешнего края сектора */
      ctx.lineWidth = 2;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
      ctx.stroke();

      /* Имя ученика */
      ctx.save();
      ctx.rotate(startA + sliceArc / 2);
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '900 ' + baseFont + 'px Onest, system-ui, sans-serif';
      ctx.shadowColor = 'rgba(5, 10, 16, 0.85)';
      ctx.shadowBlur = 6;

      var name = String(pool[i].name || '');
      var cacheKey = baseFont + ':' + name;
      var label = wheelLabels.get(cacheKey);
      if (label === undefined) {
        label = name;
        var maxTextW = wheelR * .66;
        while (label.length > 3 && ctx.measureText(label).width > maxTextW) label = label.slice(0, -1);
        if (label !== name) label = label.slice(0, -1) + '..';
        if (wheelLabels.size >= 256) wheelLabels.clear();
        wheelLabels.set(cacheKey, label);
      }
      ctx.fillText(label, wheelR - 18, 0);
      ctx.restore();
    }

    /* Тонкий глянцевый внутренний ободок */
    ctx.beginPath();
    ctx.arc(0, 0, wheelR - 1, 0, Math.PI * 2);
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.stroke();

    /* Металлические золотые колышки на стыках секторов */
    for (var p = 0; p < count; p++) {
      var pa = p * sliceArc;
      var px = Math.cos(pa) * (wheelR - 2);
      var py = Math.sin(pa) * (wheelR - 2);
      ctx.beginPath();
      ctx.arc(px, py, 4.6, 0, Math.PI * 2);
      ctx.fillStyle = '#FEF08A';
      ctx.fill();
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = '#78350F';
      ctx.stroke();
    }

    ctx.restore();

    /* Объемный центральный реактор-хаб */
    var hubR = Math.max(28, wheelR * 0.17);
    ctx.beginPath();
    ctx.arc(cx, cy, hubR + 7, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(6, 182, 212, 0.35)';
    ctx.fill();

    var hubGrad = ctx.createRadialGradient(cx - 6, cy - 6, 4, cx, cy, hubR);
    hubGrad.addColorStop(0, '#1E293B');
    hubGrad.addColorStop(1, '#050A10');
    ctx.beginPath();
    ctx.arc(cx, cy, hubR, 0, Math.PI * 2);
    ctx.fillStyle = hubGrad;
    ctx.fill();
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = isWinGlow ? '#FACC15' : '#22D3EE';
    ctx.stroke();

    /* Вращающаяся дуга энергии вокруг хаба */
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(ledPhase * 0.25);
    ctx.beginPath();
    ctx.arc(0, 0, hubR + 4, 0, Math.PI * 0.7);
    ctx.strokeStyle = '#FACC15';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = '#FACC15';
    ctx.font = '800 ' + Math.round(hubR * 0.58) + 'px JetBrains Mono, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('</>', cx, cy + 1);

    /* Искры от столкновения колышка со стрелкой */
    for (var s = sparks.length - 1; s >= 0; s--) {
      var sp = sparks[s];
      sp.x += sp.vx;
      sp.y += sp.vy;
      sp.vy += 0.22;
      sp.life -= 0.055;
      if (sp.life <= 0) {
        sparks.splice(s, 1);
      } else {
        ctx.save();
        ctx.globalAlpha = sp.life;
        ctx.fillStyle = sp.color;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, sp.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    drawPointer(cx, cy - outerR - 4);
  }

  function drawPointer(x, y) {
    ctx.save();
    ctx.translate(x, y + 6);
    ctx.rotate(pointerAngle);

    ctx.shadowColor = 'rgba(250, 204, 21, 0.85)';
    ctx.shadowBlur = 16;

    ctx.beginPath();
    ctx.moveTo(0, 32);
    ctx.lineTo(-16, -4);
    ctx.quadraticCurveTo(0, -12, 16, -4);
    ctx.closePath();

    var grad = ctx.createLinearGradient(0, -10, 0, 32);
    grad.addColorStop(0, '#FEF9C3');
    grad.addColorStop(0.5, '#FACC15');
    grad.addColorStop(1, '#EA580C');
    ctx.fillStyle = grad;
    ctx.fill();

    ctx.lineWidth = 2.2;
    ctx.strokeStyle = '#050A10';
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, 2, 5, 0, Math.PI * 2);
    ctx.fillStyle = '#0F172A';
    ctx.fill();
    ctx.strokeStyle = '#FEF08A';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.restore();
  }

  function drawFxOverlay() {
    if (!fxCtx || !fxCanvas || confetti.length === 0) return;
    var rect = stageSize;
    fxCtx.clearRect(0, 0, rect.width, rect.height);
    for (var i = confetti.length - 1; i >= 0; i--) {
      var p = confetti[i];
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.2;
      p.vx *= 0.99;
      p.rot += p.vrot;
      p.life -= 0.012;
      if (p.life <= 0) {
        confetti.splice(i, 1);
      } else {
        fxCtx.save();
        fxCtx.globalAlpha = p.life;
        fxCtx.translate(p.x, p.y);
        fxCtx.rotate(p.rot);
        fxCtx.fillStyle = p.color;
        fxCtx.fillRect(-p.size / 2, -p.size * 0.35, p.size, p.size * 0.7);
        fxCtx.restore();
      }
    }
    if (confetti.length === 0) {
      fxCtx.clearRect(0, 0, rect.width, rect.height);
    }
  }

  function getIndexUnderPointer(angle, count) {
    if (count <= 0) return -1;
    var sliceArc = (Math.PI * 2) / count;
    var rel = (-Math.PI / 2 - angle) % (Math.PI * 2);
    if (rel < 0) rel += Math.PI * 2;
    return Math.floor(rel / sliceArc) % count;
  }

  function easeOutQuart(t) {
    return 1 - Math.pow(1 - t, 4);
  }

  var frameId = 0;
  var pendingFrame = null;
  var spinningPool = null;

  function scheduleFrame(callback) {
    if (frameId) cancelAnimationFrame(frameId);
    pendingFrame = callback;
    if (!document.hidden) frameId = requestAnimationFrame(function (now) {
      frameId = 0;
      pendingFrame = null;
      callback(now);
    });
  }

  document.addEventListener('visibilitychange', function () {
    if (document.hidden) {
      cancelAnimationFrame(frameId);
      frameId = 0;
    } else if (pendingFrame) scheduleFrame(pendingFrame);
  });

  function celebrate(now) {
    if (document.documentElement.classList.contains('reduced-motion')) {
      confetti.length = sparks.length = 0;
      if (fxCtx) fxCtx.clearRect(0, 0, stageSize.width, stageSize.height);
      return;
    }
    drawFxOverlay();
    draw(now);
    if (confetti.length || sparks.length || now < winCelebrationUntil) scheduleFrame(celebrate);
  }

  function spin() {
    if (spinning) return;
    window.KiberArena.Audio.unlock();

    var pool = getActivePool();
    if (pool.length === 0) {
      window.KiberArena.Storage.resetExcludedStudents();
      pool = getActivePool();
      updateControls();
      if (pool.length === 0) {
        if (window.KiberArena.App && window.KiberArena.App.toast) {
          window.KiberArena.App.toast('В группе нет присутствующих учеников - отметь их в панели «Группы»');
        }
        return;
      }
    }

    hideOverlay();
    spinning = true;
    spinningPool = pool;
    window.KiberArena.Audio.prepareWin('WHEEL');
    if (stageEl) stageEl.classList.add('is-spinning');
    updateControls();

    var count = pool.length;
    var sliceArc = (Math.PI * 2) / count;
    var winnerIdx = Math.floor(Math.random() * count);

    var randomOffset = (0.18 + Math.random() * 0.64) * sliceArc;
    var targetBase = -Math.PI / 2 - (winnerIdx * sliceArc + randomOffset);
    var fullTurns = (7 + Math.floor(Math.random() * 3)) * Math.PI * 2;

    var startAngle = currentAngle;
    var normalizedDelta = ((targetBase - startAngle) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
    var totalRotation = fullTurns + normalizedDelta;

    var duration = 4500 + Math.random() * 600;
    var startTime = performance.now();
    var lastPegIndex = Math.floor((startAngle + Math.PI / 2) / sliceArc);

    function frame(now) {
      var elapsed = now - startTime;
      var t = document.documentElement.classList.contains('reduced-motion') ? 1 : Math.min(1, elapsed / duration);
      var eased = easeOutQuart(t);

      currentAngle = startAngle + totalRotation * eased;

      var curIdx = getIndexUnderPointer(currentAngle, count);
      if (tickerNameEl && pool[curIdx] && tickerNameEl.textContent !== pool[curIdx].name) {
        tickerNameEl.textContent = pool[curIdx].name;
      }

      var pegIndex = Math.floor((currentAngle + Math.PI / 2) / sliceArc);
      if (pegIndex !== lastPegIndex) {
        lastPegIndex = pegIndex;
        var speedRatio = Math.max(0.08, Math.pow(1 - t, 2.2));
        pointerAngle = -0.48 - speedRatio * 0.26;
        pointerVel = 0;
        window.KiberArena.Audio.playWheelTick(speedRatio);
        if (speedRatio > 0.14 && !document.documentElement.classList.contains('reduced-motion')) {
          spawnPegSparks(canvasSize / 2, 26);
        }
      }

      var springK = 0.26;
      var damping = 0.72;
      pointerVel = (pointerVel + (-pointerAngle) * springK) * damping;
      pointerAngle += pointerVel;

      ledPhase = now * 0.0022;
      drawFxOverlay();
      draw(now);

      if (t < 1) {
        scheduleFrame(frame);
      } else {
        spinning = false;
        spinningPool = null;
        if (stageEl) stageEl.classList.remove('is-spinning');
        pointerAngle = 0;
        pointerVel = 0;
        winCelebrationUntil = performance.now() + 2600;
        draw(performance.now());

        var finalIdx = getIndexUnderPointer(currentAngle, count);
        var winner = pool[finalIdx >= 0 ? finalIdx : winnerIdx];
        onSpinFinished(winner);
        if (!document.documentElement.classList.contains('reduced-motion')) scheduleFrame(celebrate);
      }
    }

    scheduleFrame(frame);
  }

  function onSpinFinished(winner) {
    if (!winner) {
      updateControls();
      return;
    }
    lastWinner = winner;
    if (window.KiberArena.Audio.playWheelWin) {
      window.KiberArena.Audio.playWheelWin();
    } else {
      window.KiberArena.Audio.playWin('RARE');
    }
    spawnWheelConfetti();

    var settings = window.KiberArena.Storage.getSettings();
    if (settings.excludeWheelWinners) {
      window.KiberArena.Storage.addExcludedStudent(winner.id);
    }
    window.KiberArena.Storage.recordWheelWin(winner.name);

    if (tickerNameEl) tickerNameEl.textContent = winner.name;
    if (winnerNameEl) winnerNameEl.textContent = winner.name;
    if (winnerBtnNameEl) winnerBtnNameEl.textContent = winner.name;

    /* Кнопка прямой отправки кейса победителю в активной комнате тьютора */
    var sendWrap = document.getElementById('wheel-room-send-wrap');
    var sendBtnName = document.getElementById('wheel-send-btn-name');
    var inRoom = Boolean(window.KiberArena.Room && window.KiberArena.Room.isTutorInActiveRoom && window.KiberArena.Room.isTutorInActiveRoom() && winner.isRoomPlayer);
    if (sendWrap) sendWrap.hidden = !inRoom;
    if (sendBtnName) sendBtnName.textContent = winner.name;

    /* Зеркалируем результат барабана на Экран Проектора */
    if (window.KiberArena.Room && window.KiberArena.Room.syncStage) {
      window.KiberArena.Room.syncStage({
        mode: 'wheel',
        winnerName: winner.name,
        poolNames: getActivePool().map(function (s) { return s.name; })
      });
    }

    if (overlayEl) overlayEl.hidden = false;
    updateControls();
  }

  function hideOverlay() {
    if (overlayEl) overlayEl.hidden = true;
    if (window.KiberArena.Audio && window.KiberArena.Audio.stopWinMusic) {
      window.KiberArena.Audio.stopWinMusic();
    }
  }

  function renderSidebar() {
    var storage = window.KiberArena.Storage;
    var present = getSourceStudents();
    var excluded = storage.getLesson().excludedStudentIds || [];

    var rosterKey = JSON.stringify([present, excluded]);
    if (rosterChipsEl && rosterChipsEl.rosterKey !== rosterKey) {
      rosterChipsEl.rosterKey = rosterKey;
      if (present.length === 0) {
        rosterChipsEl.innerHTML = '<div class="wheel-empty-mini">Отметь учеников в панели «Группы»</div>';
      } else {
        rosterChipsEl.innerHTML = present.map(function (st) {
          var isEx = excluded.indexOf(st.id) !== -1;
          return '<button type="button" class="roster-chip' + (isEx ? ' is-out' : '') + '" data-toggle-st="' + escapeHtml(st.id) + '" title="Клик - вернуть или исключить из круга">' +
            '<span class="roster-chip-dot"></span>' +
            '<span>' + escapeHtml(st.name) + '</span>' +
          '</button>';
        }).join('');


      }
    }

    if (recentListEl) {
      var hist = (storage.getLesson().history || []).filter(function (ev) { return ev.type === 'wheel'; }).slice(0, 4);
      var historyKey = JSON.stringify(hist);
      if (recentListEl.historyKey === historyKey) return;
      recentListEl.historyKey = historyKey;
      if (hist.length === 0) {
        recentListEl.innerHTML = '<div class="wheel-empty-mini">Здесь появятся имена после первого вращения.</div>';
      } else {
        recentListEl.innerHTML = hist.map(function (ev, idx) {
          return '<div class="recent-pick-row">' +
            '<span class="recent-rank mono">#' + (idx + 1) + '</span>' +
            '<span class="recent-name">' + escapeHtml(ev.studentName) + '</span>' +
            '<button type="button" class="btn-ghost-sm recent-case-btn" data-go-case="' + escapeHtml(ev.studentName) + '">Выбрать кейс</button>' +
          '</div>';
        }).join('');


      }
    }
  }

  function updateControls() {
    var pool = getActivePool();
    var presentCount = getSourceStudents().length;
    var settings = window.KiberArena.Storage.getSettings();

    if (chkExclude) chkExclude.checked = Boolean(settings.excludeWheelWinners);
    if (remainingBadge) {
      remainingBadge.textContent = 'Осталось: ' + pool.length + ' / ' + presentCount;
    }
    if (btnSpin) {
      btnSpin.disabled = spinning || presentCount === 0;
      btnSpin.textContent = spinning ? 'Крутится...' : 'Крутить барабан';
    }
    if (tickerNameEl && !spinning && pool.length > 0 && !lastWinner) {
      var idx = getIndexUnderPointer(currentAngle, pool.length);
      tickerNameEl.textContent = pool[idx] ? pool[idx].name : 'Готов к запуску';
    }
    renderSidebar();
    draw(performance.now());
  }

  function init() {
    canvas = document.getElementById('wheel-canvas');
    fxCanvas = document.getElementById('wheel-fx-canvas');
    stageEl = document.getElementById('wheel-stage');
    if (!canvas || !stageEl) return;
    ctx = canvas.getContext('2d');
    if (fxCanvas) fxCtx = fxCanvas.getContext('2d');

    btnSpin = document.getElementById('btn-spin-wheel');
    chkExclude = document.getElementById('chk-wheel-exclude');
    remainingBadge = document.getElementById('wheel-remaining-badge');
    btnReset = document.getElementById('btn-wheel-reset');
    overlayEl = document.getElementById('wheel-winner-overlay');
    winnerNameEl = document.getElementById('wheel-winner-name');
    winnerBtnNameEl = document.getElementById('wheel-winner-btn-name');
    btnOpenCase = document.getElementById('btn-wheel-open-case');
    btnSpinAgain = document.getElementById('btn-wheel-spin-again');
    tickerNameEl = document.getElementById('wheel-ticker-name');
    rosterChipsEl = document.getElementById('wheel-roster-chips');
    recentListEl = document.getElementById('wheel-recent-list');

    btnSpin.addEventListener('click', spin);
    rosterChipsEl.addEventListener('click', function (event) {
      var btn = event.target.closest('[data-toggle-st]');
      if (!btn || spinning) return;
      window.KiberArena.Storage.toggleWheelExclusion(btn.dataset.toggleSt);
      window.KiberArena.Audio.playSwap();
    });
    recentListEl.addEventListener('click', function (event) {
      var btn = event.target.closest('[data-go-case]');
      if (!btn) return;
      window.KiberArena.Cases.setRecipient(btn.dataset.goCase);
      window.KiberArena.App.switchTab('cases');
    });

    chkExclude.addEventListener('change', function () {
      window.KiberArena.Storage.updateSetting('excludeWheelWinners', this.checked);
      updateControls();
    });

    btnReset.addEventListener('click', function () {
      window.KiberArena.Storage.resetExcludedStudents();
      lastWinner = null;
      hideOverlay();
      updateControls();
      if (window.KiberArena.App && window.KiberArena.App.toast) {
        window.KiberArena.App.toast('Круг сброшен - все присутствующие снова на барабане');
      }
    });

    btnSpinAgain.addEventListener('click', function () {
      hideOverlay();
      spin();
    });

    btnOpenCase.addEventListener('click', function () {
      hideOverlay();
      var name = lastWinner ? lastWinner.name : '';
      if (window.KiberArena.Cases && window.KiberArena.Cases.setRecipient) {
        window.KiberArena.Cases.setRecipient(name);
      }
      if (window.KiberArena.App && window.KiberArena.App.switchTab) {
        window.KiberArena.App.switchTab('cases');
      }
    });

    var btnSendGrant = document.getElementById('btn-wheel-send-grant');
    if (btnSendGrant) {
      btnSendGrant.addEventListener('click', function () {
        if (!lastWinner || !lastWinner.id) return;
        var sel = document.getElementById('wheel-send-case-select');
        var caseId = sel ? sel.value : 'basic';
        if (window.KiberArena.Room && window.KiberArena.Room.grantCaseToPlayer) {
          window.KiberArena.Room.grantCaseToPlayer(lastWinner.id, caseId, lastWinner.name, this);
        }
        hideOverlay();
      });
    }

    window.KiberArena.Storage.subscribe(function (topic) {
      if (topic === 'groups' || topic === 'lesson' || topic === 'settings') {
        updateControls();
      }
    });

    window.addEventListener('resize', resizeCanvas);
    resizeCanvas();
    updateControls();
  }

  window.KiberArena.Wheel = {
    init: init,
    spin: spin,
    resize: resizeCanvas,
    refresh: updateControls,
    hideOverlay: hideOverlay,
    isSpinning: function () { return spinning; }
  };
})();
