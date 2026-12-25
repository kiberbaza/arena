/* KiberБАЗА | Арена - Вкладка 3: Генератор рандом-команд и 2-клик обмен учеников */
(function () {
  'use strict';

  window.KiberArena = window.KiberArena || {};

  var mode = 'pairs'; /* 'pairs' | 'trios' | 'count' */
  var teamCountN = 2;
  var currentTeams = [];
  var selectedSlot = null; /* { teamIdx, memberIdx } */
  var swappedPair = null; /* [id1, id2] для подсветки обмена */

  var gridEl = null;
  var stepperEl = null;
  var countValEl = null;

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function shuffleArray(arr) {
    var copy = arr.slice();
    for (var i = copy.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var tmp = copy[i];
      copy[i] = copy[j];
      copy[j] = tmp;
    }
    return copy;
  }

  function getSourceStudents() {
    if (window.KiberArena.Room && window.KiberArena.Room.shouldUseRoomRoster && window.KiberArena.Room.shouldUseRoomRoster()) {
      return window.KiberArena.Room.getRoomStudents();
    }
    return window.KiberArena.Storage.getPresentStudents();
  }

  function syncTeamsToRoom() {
    if (window.KiberArena.Room && window.KiberArena.Room.syncStage) {
      window.KiberArena.Room.syncStage({
        mode: 'teams',
        teams: currentTeams
      });
    }
  }

  function generate() {
    window.KiberArena.Audio.unlock();
    var present = getSourceStudents();
    selectedSlot = null;
    swappedPair = null;

    if (present.length < 2) {
      currentTeams = [];
      render();
      if (window.KiberArena.App && window.KiberArena.App.toast) {
        window.KiberArena.App.toast('Нужно минимум 2 присутствующих ученика для создания команд');
      }
      return;
    }

    var shuffled = shuffleArray(present);
    var numTeams = 2;
    if (mode === 'pairs') {
      numTeams = Math.max(1, Math.floor(shuffled.length / 2));
    } else if (mode === 'trios') {
      numTeams = Math.max(1, Math.round(shuffled.length / 3));
    } else {
      numTeams = Math.min(shuffled.length, Math.max(2, Math.min(6, teamCountN)));
    }

    var themes = shuffleArray(window.KiberArena.PRESETS.TEAM_THEMES);
    var teams = [];
    for (var t = 0; t < numTeams; t++) {
      var th = themes[t % themes.length];
      teams.push({
        name: th.name,
        color: th.color,
        tag: th.tag,
        members: []
      });
    }

    /* Равномерное распределение змейкой */
    for (var i = 0; i < shuffled.length; i++) {
      var bucket = i % numTeams;
      teams[bucket].members.push({
        id: shuffled[i].id,
        name: shuffled[i].name
      });
    }

    currentTeams = teams;
    window.KiberArena.Audio.playShuffle();
    render(true);
    syncTeamsToRoom();
  }

  function handleMemberClick(teamIdx, memberIdx) {
    window.KiberArena.Audio.unlock();

    if (!selectedSlot) {
      selectedSlot = { teamIdx: teamIdx, memberIdx: memberIdx };
      swappedPair = null;
      render(false);
      return;
    }

    /* Повторный клик по тому же ученику снимает выделение */
    if (selectedSlot.teamIdx === teamIdx && selectedSlot.memberIdx === memberIdx) {
      selectedSlot = null;
      render(false);
      return;
    }

    /* Клик внутри той же команды - просто переносим выделение */
    if (selectedSlot.teamIdx === teamIdx) {
      selectedSlot = { teamIdx: teamIdx, memberIdx: memberIdx };
      render(false);
      return;
    }

    /* Обмен между двумя командами */
    var teamA = currentTeams[selectedSlot.teamIdx];
    var teamB = currentTeams[teamIdx];
    if (!teamA || !teamB) {
      selectedSlot = null;
      return;
    }

    var memberA = teamA.members[selectedSlot.memberIdx];
    var memberB = teamB.members[memberIdx];
    if (!memberA || !memberB) {
      selectedSlot = null;
      return;
    }

    teamA.members[selectedSlot.memberIdx] = memberB;
    teamB.members[memberIdx] = memberA;
    swappedPair = [memberA.id, memberB.id];
    selectedSlot = null;

    window.KiberArena.Audio.playSwap();
    render(false);
    syncTeamsToRoom();
  }

  function render(animateCascade) {
    if (!gridEl) return;

    if (currentTeams.length === 0) {
      gridEl.innerHTML = '<div class="team-empty-state">Выбери формат и нажми <strong>«Собрать команды»</strong> - ученики автоматически распределятся по игровым отрядам.</div>';
      return;
    }

    var html = '';
    for (var t = 0; t < currentTeams.length; t++) {
      var team = currentTeams[t];
      var delay = animateCascade ? 'animation-delay:' + (t * 65) + 'ms;' : 'animation:none;';
      html += '<article class="team-card" style="--team-color:' + escapeHtml(team.color) + ';' + delay + '">' +
        '<div class="team-card-head">' +
          '<div class="team-name">' + escapeHtml(team.name) + '</div>' +
          '<span class="team-tag mono">' + escapeHtml(team.tag) + ' · ' + team.members.length + '</span>' +
        '</div>' +
        '<div class="team-members">';

      for (var m = 0; m < team.members.length; m++) {
        var mem = team.members[m];
        var isSel = selectedSlot && selectedSlot.teamIdx === t && selectedSlot.memberIdx === m;
        var isSwapped = swappedPair && (swappedPair[0] === mem.id || swappedPair[1] === mem.id);
        var cls = 'team-member-btn' + (isSel ? ' is-selected' : '') + (isSwapped ? ' just-swapped' : '');
        html += '<button type="button" class="' + cls + '" data-t-idx="' + t + '" data-m-idx="' + m + '">' +
          '<span>' + escapeHtml(mem.name) + '</span>' +
          '<span class="mono" style="font-size:11px;opacity:0.55">' + (isSel ? 'выбран' : 'обмен') + '</span>' +
        '</button>';
      }

      html += '</div></article>';
    }

    gridEl.innerHTML = html;

    var btns = gridEl.querySelectorAll('.team-member-btn');
    for (var b = 0; b < btns.length; b++) {
      btns[b].addEventListener('click', function () {
        var ti = parseInt(this.getAttribute('data-t-idx'), 10);
        var mi = parseInt(this.getAttribute('data-m-idx'), 10);
        handleMemberClick(ti, mi);
      });
    }
  }

  function setMode(nextMode) {
    mode = nextMode;
    var btns = document.querySelectorAll('[data-team-mode]');
    for (var i = 0; i < btns.length; i++) {
      btns[i].classList.toggle('active', btns[i].getAttribute('data-team-mode') === mode);
    }
    if (stepperEl) {
      stepperEl.hidden = (mode !== 'count');
    }
  }

  function init() {
    gridEl = document.getElementById('teams-grid');
    stepperEl = document.getElementById('team-count-stepper');
    countValEl = document.getElementById('team-n-value');

    var modeBtns = document.querySelectorAll('[data-team-mode]');
    for (var i = 0; i < modeBtns.length; i++) {
      modeBtns[i].addEventListener('click', function () {
        setMode(this.getAttribute('data-team-mode'));
      });
    }

    document.getElementById('btn-team-n-minus').addEventListener('click', function () {
      teamCountN = Math.max(2, teamCountN - 1);
      if (countValEl) countValEl.textContent = String(teamCountN);
    });

    document.getElementById('btn-team-n-plus').addEventListener('click', function () {
      teamCountN = Math.min(6, teamCountN + 1);
      if (countValEl) countValEl.textContent = String(teamCountN);
    });

    document.getElementById('btn-generate-teams').addEventListener('click', generate);

    render(false);
  }

  window.KiberArena.Teams = {
    init: init,
    generate: generate
  };
})();
