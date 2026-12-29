/* KiberБАЗА | Арена - Звуковой движок на студийных сэмплах и праздничных фанфарах (Kenney CC0 + Mixkit) */
(function () {
  'use strict';

  window.KiberArena = window.KiberArena || {};

  var SOUND_FILES = {
    wheelTick: { src: 'assets/sounds/wheel-tick.wav', poolSize: 8, gain: 0.72 },
    caseTick: { src: 'assets/sounds/case-tick.wav', poolSize: 8, gain: 0.68 },
    timerTick: { src: 'assets/sounds/timer-tick.wav', poolSize: 3, gain: 0.78 },
    shuffle: { src: 'assets/sounds/shuffle.mp3', poolSize: 3, gain: 0.85 },
    swap: { src: 'assets/sounds/swap.mp3', poolSize: 3, gain: 0.75 },
    livePing: { src: 'assets/sounds/live-ping.mp3', poolSize: 2, gain: 0.40 },
    timerEnd: { src: 'assets/sounds/timer-end.mp3', poolSize: 2, gain: 0.92 },
    winWheel: { src: 'assets/sounds/win-wheel-reveal.mp3', poolSize: 2, gain: 0.90 },
    winCommon: { src: 'assets/sounds/win-common.mp3', poolSize: 2, gain: 0.78 },
    winRare: { src: 'assets/sounds/win-rare.mp3', poolSize: 2, gain: 0.86 },
    winEpic: { src: 'assets/sounds/win-epic.mp3', poolSize: 2, gain: 0.9 },
    winMythic: { src: 'assets/sounds/win-mythic.mp3', poolSize: 2, gain: 0.9 },
    winLegendary: { src: 'assets/sounds/win-legendary.mp3', poolSize: 2, gain: 0.9 },
    fxMagicWhoosh: { src: 'assets/sounds/fx-magic-whoosh.mp3', poolSize: 2, gain: 0.72 },
    fxGlitter: { src: 'assets/sounds/fx-glitter.mp3', poolSize: 2, gain: 0.75 },
    winEpicMusic: { src: 'assets/sounds/win-epic-music.mp3', poolSize: 2, gain: 0.92 },
    winMythicFanfare: { src: 'assets/sounds/win-mythic-fanfare.mp3', poolSize: 2, gain: 0.95 },
    fxFireworkPop: { src: 'assets/sounds/fx-firework-pop.mp3', poolSize: 2, gain: 0.76 },
    winLegendaryBrass: { src: 'assets/sounds/win-legendary-brass.mp3', poolSize: 2, gain: 0.96 },
    winLegendaryMusic: { src: 'assets/sounds/win-legendary-music.mp3', poolSize: 2, gain: 0.88 },
    fxFireworksSky: { src: 'assets/sounds/fx-fireworks-sky.mp3', poolSize: 2, gain: 0.74 },
    winHolidayBell: { src: 'assets/sounds/win-holiday-bell.mp3', poolSize: 2, gain: 0.80 }
  };

  var pools = {};
  var activeWinNodes = new Set();
  var winTimers = [];
  var muted = false;
  var volume = 0.75;
  var unlocked = false;

  function loadSettings() {
    try {
      var savedMute = localStorage.getItem('kiberarena_muted');
      var savedVol = localStorage.getItem('kiberarena_volume');
      if (savedMute === '1') muted = true;
      if (savedVol !== null) {
        var parsed = parseFloat(savedVol);
        if (!isNaN(parsed) && parsed >= 0 && parsed <= 1) {
          volume = parsed;
        }
      }
    } catch (e) {}
  }

  var context = null;
  var buffers = new Map();
  var winGeneration = 0;
  var sources = new Set();

  function decode(key) {
    if (!buffers.has(key)) {
      buffers.set(key, fetch(SOUND_FILES[key].src)
        .then(function (res) {
          if (!res.ok) throw new Error('Audio HTTP ' + res.status);
          return res.arrayBuffer();
        })
        .then(function (bytes) { return context.decodeAudioData(bytes); })
        .catch(function () { buffers.delete(key); return null; }));
    }
    return buffers.get(key);
  }

  function warm(key) {
    if (context) return decode(key);
    var cfg = SOUND_FILES[key];
    if (!pools[key]) pools[key] = { nodes: [new Audio(cfg.src)], cursor: 0, gain: cfg.gain };
  }

  var compactWins = { EPIC: 'winEpic', MYTHIC: 'winMythic', LEGENDARY: 'winLegendary' };
  var winSounds = {
    WHEEL: ['winWheel', 'fxGlitter'],
    COMMON: ['winCommon'],
    RARE: ['fxMagicWhoosh', 'winRare'],
    EPIC: ['fxGlitter', 'winEpicMusic'],
    MYTHIC: ['fxFireworkPop', 'winMythicFanfare', 'winHolidayBell'],
    LEGENDARY: ['winHolidayBell', 'winLegendaryBrass', 'fxFireworksSky', 'winLegendaryMusic']
  };

  function prepareWin(rarity) {
    if (muted || !unlocked || !Object.hasOwn(winSounds, rarity)) return;
    if (compactWins[rarity] && document.documentElement.classList.contains('reduced-motion')) warm(compactWins[rarity]);
    else winSounds[rarity].forEach(warm);
  }

  function unlock() {
    var AudioContext = window.AudioContext || window.webkitAudioContext;
    if (context && context.state === 'suspended') context.resume().catch(function () {});
    if (unlocked) return;
    unlocked = true;
    if (location.protocol !== 'file:' && AudioContext) {
      try {
        context = new AudioContext();
        context.resume().catch(function () {});
      } catch (error) { context = null; }
    }
    warm('wheelTick');
    warm('caseTick');
  }

  function stopWinMusic() {
    winGeneration++;
    sources.forEach(function (source) {
      if (source.isWin) source.stop();
    });
    for (var t = 0; t < winTimers.length; t++) {
      clearTimeout(winTimers[t]);
    }
    winTimers = [];
    activeWinNodes.forEach(function (node) { node.pause(); node.currentTime = 0; });
    activeWinNodes.clear();
  }

  function playSample(key, playbackRate, extraGain, trackAsWin) {
    if (muted || document.hidden || volume <= 0.001) return;
    if (!context || context.state !== 'running') return playFallback(key, playbackRate, extraGain, trackAsWin);
    var generation = winGeneration;
    var start = performance.now();
    decode(key).then(function (buffer) {
      if (muted || document.hidden || (trackAsWin && generation !== winGeneration)) return;
      if (!buffer) return playFallback(key, playbackRate, extraGain, trackAsWin);
      if (key.endsWith('Tick') && performance.now() - start > 250) return;
      var voices = 0;
      for (var playing of sources) {
        if (playing.key === key && ++voices >= SOUND_FILES[key].poolSize) return;
      }
      var source = context.createBufferSource();
      var gain = context.createGain();
      source.key = key;
      source.buffer = buffer;
      source.playbackRate.value = playbackRate;
      source.isWin = trackAsWin;
      gain.gain.value = Math.min(1, volume * SOUND_FILES[key].gain * extraGain);
      source.connect(gain);
      gain.connect(context.destination);
      sources.add(source);
      source.onended = function () {
        sources.delete(source);
        source.disconnect();
        gain.disconnect();
      };
      source.start();
    });
  }

  function playFallback(key, playbackRate, extraGain, trackAsWin) {
    var cfg = SOUND_FILES[key];
    var pool = pools[key] || (pools[key] = { nodes: [], cursor: 0, gain: cfg.gain });
    var limit = Math.min(4, cfg.poolSize);
    var node = pool.nodes.find(function (item) { return item.paused || item.ended; });
    if (!node && pool.nodes.length < limit) {
      node = new Audio(cfg.src);
      pool.nodes.push(node);
    }
    if (!node) {
      node = pool.nodes[pool.cursor];
      pool.cursor = (pool.cursor + 1) % limit;
    }

    try {
      node.pause();
      node.currentTime = 0;
      var effVol = Math.max(0, Math.min(1, volume * pool.gain * (extraGain || 1)));
      node.volume = effVol;
      node.playbackRate = (typeof playbackRate === 'number' && playbackRate > 0.5 && playbackRate < 2.0) ? playbackRate : 1.0;
      var pr = node.play();
      node.onended = function () { activeWinNodes.delete(node); };
      if (trackAsWin) activeWinNodes.add(node);
      if (pr && pr.catch) pr.catch(function () { if (node.paused) activeWinNodes.delete(node); });
      return node;
    } catch (e) {
      return null;
    }
  }

  function playWheelTick(speedRatio) {
    var ratio = Math.max(0, Math.min(1, typeof speedRatio === 'number' ? speedRatio : 0.7));
    playSample('wheelTick', 0.86 + ratio * 0.30, 1.0, false);
  }

  function playCaseTick() {
    playSample('caseTick', 0.96 + Math.random() * 0.08, 1.0, false);
  }

  function playShuffle() {
    playSample('shuffle', 1.0, 1.0, false);
  }

  function playSwap() {
    playSample('swap', 1.0, 1.0, false);
  }

  function playTimerTick() {
    playSample('timerTick', 1.08, 1.0, false);
  }

  function playTimerEnd() {
    playSample('timerEnd', 1.0, 1.0, false);
  }

  function playLivePing() {
    playSample('livePing', 1.0, 1.0, false);
  }

  function playWheelWin() {
    stopWinMusic();
    playSample('winWheel', 1.0, 1.0, true);
    winTimers.push(setTimeout(function () {
      playSample('fxGlitter', 1.0, 0.7, true);
    }, 120));
  }

  /* 5 уникальных звуковых и музыкальных сценариев под каждую редкость */
  function playWin(rarity) {
    stopWinMusic();
    var r = String(rarity || 'COMMON').toUpperCase();

    var shortWin = compactWins[r];
    if (shortWin && document.documentElement.classList.contains('reduced-motion')) {
      playSample(shortWin, 1, 1, true);
    } else if (r === 'COMMON') {
      playSample('winCommon', 1.0, 0.9, true);
    } else if (r === 'RARE') {
      playSample('fxMagicWhoosh', 1.05, 0.8, true);
      winTimers.push(setTimeout(function () {
        playSample('winRare', 1.0, 1.0, true);
      }, 90));
    } else if (r === 'EPIC') {
      playSample('fxGlitter', 1.0, 0.85, true);
      playSample('winEpicMusic', 1.0, 1.0, true);
    } else if (r === 'MYTHIC') {
      playSample('fxFireworkPop', 1.0, 0.85, true);
      playSample('winMythicFanfare', 1.0, 1.0, true);
      winTimers.push(setTimeout(function () {
        playSample('winHolidayBell', 1.04, 0.7, true);
      }, 240));
    } else {
      /* LEGENDARY: грандиозные духовые фанфары + салют + короткая новогодняя оркестровая музыка */
      playSample('winHolidayBell', 1.0, 0.95, true);
      playSample('winLegendaryBrass', 1.0, 0.98, true);
      winTimers.push(setTimeout(function () {
        playSample('fxFireworksSky', 1.0, 0.8, true);
      }, 260));
      winTimers.push(setTimeout(function () {
        playSample('winLegendaryMusic', 1.0, 0.85, true);
      }, 520));
    }
  }

  function setMuted(val) {
    muted = Boolean(val);
    if (muted) {
      stopWinMusic();
      sources.forEach(function (source) { source.stop(); });
      Object.values(pools).forEach(function (pool) { pool.nodes.forEach(function (node) { node.pause(); }); });
    }
    try { localStorage.setItem('kiberarena_muted', muted ? '1' : '0'); } catch (e) {}
    return muted;
  }

  function isMuted() {
    return muted;
  }

  function setVolume(val) {
    var v = Math.max(0, Math.min(1, Number(val)));
    if (isNaN(v)) v = 0.75;
    volume = v;
    if (volume > 0 && muted) {
      muted = false;
      try { localStorage.setItem('kiberarena_muted', '0'); } catch (e) {}
    }
    try { localStorage.setItem('kiberarena_volume', String(volume)); } catch (e) {}
    return volume;
  }

  function getVolume() {
    return volume;
  }

  loadSettings();

  window.KiberArena.Audio = {
    unlock: unlock,
    prepareWin: prepareWin,
    stopWinMusic: stopWinMusic,
    playWheelTick: playWheelTick,
    playWheelWin: playWheelWin,
    playCaseTick: playCaseTick,
    playShuffle: playShuffle,
    playWin: playWin,
    playTimerTick: playTimerTick,
    playTimerEnd: playTimerEnd,
    playLivePing: playLivePing,
    playSwap: playSwap,
    setMuted: setMuted,
    isMuted: isMuted,
    setVolume: setVolume,
    getVolume: getVolume
  };
})();
