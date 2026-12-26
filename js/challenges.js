/* KiberБАЗА | Арена - Вкладка 4: Генератор контрактов и встроенный цифровой таймер */
(function () {
  'use strict';

  window.KiberArena = window.KiberArena || {};

  var activeCategory = 'all';
  var activeAge = 'all';
  var lastChallengeId = '';
  var currentChallenge = null;

  /* Состояние таймера */
  var presetMinutes = 3;
  var remainingSeconds = 180;
  var timerRunning = false;
  var timerInterval = null;

  var cardEl = null;
  var catBadgeEl = null;
  var ageBadgeEl = null;
  var rewardBadgeEl = null;
  var titleEl = null;
  var descEl = null;
  var timerBoxEl = null;
  var timerDisplayEl = null;
  var timerProgressBar = null;
  var btnTimerToggle = null;

  function formatMMSS(sec) {
    var s = Math.max(0, Math.floor(sec));
    var mm = Math.floor(s / 60);
    var ss = s % 60;
    return (mm < 10 ? '0' : '') + mm + ':' + (ss < 10 ? '0' : '') + ss;
  }

  function updateTimerUi() {
    if (timerDisplayEl) {
      timerDisplayEl.textContent = formatMMSS(remainingSeconds);
    }
    if (timerProgressBar) {
      var totalSec = Math.max(1, presetMinutes * 60);
      var pct = Math.max(0, Math.min(100, (remainingSeconds / totalSec) * 100));
      timerProgressBar.style.width = pct.toFixed(2) + '%';
    }
    if (btnTimerToggle) {
      btnTimerToggle.textContent = timerRunning ? 'Пауза' : 'Старт';
    }
    if (timerBoxEl) {
      timerBoxEl.classList.toggle('is-running', timerRunning);
      timerBoxEl.classList.toggle('is-warning', timerRunning && remainingSeconds > 0 && remainingSeconds <= 10);
      timerBoxEl.classList.toggle('is-finished', remainingSeconds === 0);
    }
    var presetBtns = document.querySelectorAll('[data-timer-min]');
    for (var i = 0; i < presetBtns.length; i++) {
      var m = parseInt(presetBtns[i].getAttribute('data-timer-min'), 10);
      presetBtns[i].classList.toggle('active', m === presetMinutes);
    }
  }

  function syncChallengeToRoom() {
    if (!currentChallenge) return;
    if (window.KiberArena.Room && window.KiberArena.Room.syncStage) {
      window.KiberArena.Room.syncStage({
        mode: 'challenge',
        challenge: {
          title: currentChallenge.title,
          description: currentChallenge.description,
          categoryLabel: currentChallenge.categoryLabel,
          age: currentChallenge.age,
          reward: currentChallenge.reward
        },
        timer: {
          remainingSeconds: remainingSeconds,
          presetMinutes: presetMinutes,
          running: timerRunning,
          syncedAt: Date.now()
        }
      });
    }
  }

  function stopTimer(skipSync) {
    timerRunning = false;
    if (timerInterval) {
      clearInterval(timerInterval);
      timerInterval = null;
    }
    updateTimerUi();
    if (!skipSync) syncChallengeToRoom();
  }

  function setTimerMinutes(mins) {
    stopTimer(true);
    presetMinutes = mins;
    remainingSeconds = mins * 60;
    updateTimerUi();
    syncChallengeToRoom();
  }

  function toggleTimer() {
    window.KiberArena.Audio.unlock();
    if (timerRunning) {
      stopTimer();
      return;
    }
    if (remainingSeconds <= 0) {
      remainingSeconds = presetMinutes * 60;
    }
    timerRunning = true;
    updateTimerUi();
    syncChallengeToRoom();

    timerInterval = setInterval(function () {
      remainingSeconds -= 1;
      if (remainingSeconds <= 5 && remainingSeconds > 0) {
        window.KiberArena.Audio.playTimerTick();
      }
      if (remainingSeconds <= 0) {
        remainingSeconds = 0;
        stopTimer();
        window.KiberArena.Audio.playTimerEnd();
        return;
      }
      updateTimerUi();
    }, 1000);
  }

  function resetTimer() {
    stopTimer(true);
    remainingSeconds = presetMinutes * 60;
    updateTimerUi();
    syncChallengeToRoom();
  }

  function getFilteredChallenges() {
    var all = window.KiberArena.PRESETS.CHALLENGES || [];
    return all.filter(function (ch) {
      var okCat = activeCategory === 'all' || ch.category === activeCategory;
      var okAge = activeAge === 'all' || ch.age === activeAge;
      return okCat && okAge;
    });
  }

  function dealChallenge() {
    window.KiberArena.Audio.unlock();
    var pool = getFilteredChallenges();
    if (pool.length === 0) {
      pool = window.KiberArena.PRESETS.CHALLENGES || [];
    }
    if (pool.length === 0) return;

    var candidates = pool.length > 1
      ? pool.filter(function (ch) { return ch.id !== lastChallengeId; })
      : pool;
    var picked = candidates[Math.floor(Math.random() * candidates.length)];
    lastChallengeId = picked.id;
    currentChallenge = picked;

    window.KiberArena.Audio.playShuffle();

    if (cardEl) {
      cardEl.classList.remove('is-flipping');
      void cardEl.offsetWidth;
      cardEl.classList.add('is-flipping');
    }

    if (catBadgeEl) catBadgeEl.textContent = picked.categoryLabel;
    if (ageBadgeEl) ageBadgeEl.textContent = picked.age + ' лет';
    if (rewardBadgeEl) rewardBadgeEl.textContent = picked.reward;
    if (titleEl) titleEl.textContent = picked.title;
    if (descEl) descEl.textContent = picked.description;

    /* Автоподстановка рекомендованного пресета таймера */
    if (picked.minutes === 1 || picked.minutes === 3 || picked.minutes === 5) {
      setTimerMinutes(picked.minutes);
    } else {
      resetTimer();
    }
  }

  function init() {
    cardEl = document.getElementById('mission-card');
    catBadgeEl = document.getElementById('mission-cat-badge');
    ageBadgeEl = document.getElementById('mission-age-badge');
    rewardBadgeEl = document.getElementById('mission-reward-badge');
    titleEl = document.getElementById('mission-title');
    descEl = document.getElementById('mission-desc');
    timerBoxEl = document.getElementById('mission-timer-box');
    timerDisplayEl = document.getElementById('timer-display');
    timerProgressBar = document.getElementById('timer-progress-bar');
    btnTimerToggle = document.getElementById('btn-timer-toggle');

    var catBtns = document.querySelectorAll('[data-ch-cat]');
    for (var i = 0; i < catBtns.length; i++) {
      catBtns[i].addEventListener('click', function () {
        activeCategory = this.getAttribute('data-ch-cat');
        for (var k = 0; k < catBtns.length; k++) {
          catBtns[k].classList.toggle('active', catBtns[k] === this);
        }
      });
    }

    var ageBtns = document.querySelectorAll('[data-ch-age]');
    for (var j = 0; j < ageBtns.length; j++) {
      ageBtns[j].addEventListener('click', function () {
        activeAge = this.getAttribute('data-ch-age');
        for (var k = 0; k < ageBtns.length; k++) {
          ageBtns[k].classList.toggle('active', ageBtns[k] === this);
        }
      });
    }

    var presetBtns = document.querySelectorAll('[data-timer-min]');
    for (var p = 0; p < presetBtns.length; p++) {
      presetBtns[p].addEventListener('click', function () {
        var mins = parseInt(this.getAttribute('data-timer-min'), 10);
        if (!isNaN(mins)) setTimerMinutes(mins);
      });
    }

    btnTimerToggle.addEventListener('click', toggleTimer);
    document.getElementById('btn-timer-reset').addEventListener('click', resetTimer);
    document.getElementById('btn-deal-challenge').addEventListener('click', dealChallenge);

    updateTimerUi();
  }

  window.KiberArena.Challenges = {
    init: init,
    deal: dealChallenge
  };
})();
