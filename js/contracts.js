/* Доска контрактов. Каталог читается один раз, журнал только по действию тьютора. */
(function (arena) {
  'use strict';
  const rules = arena.ContractRules;
  const $ = id => document.getElementById('cb-' + id);
  const categories = { all: 'Все', design: 'Дизайн', programming: 'Программирование',
    games: 'Игры и 3D', web: 'Веб', creative_ai: 'Креатив и ИИ' };
  const icons = {
    all: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
    design: 'M4 20l2-7L17 2l5 5-11 11zM14 5l5 5M6 13l5 5',
    programming: 'M7 6l-5 6 5 6m10-12 5 6-5 6M14 3l-4 18',
    games: 'M3 7l9-5 9 5v10l-9 5-9-5zM3 7l9 5 9-5M12 12v10',
    web: 'M2 5h20v15H2zM2 10h20M6 7.5h.2M9 7.5h.2',
    creative_ai: 'M10 3l2.4 6.6L19 12l-6.6 2.4L10 21l-2.4-6.6L1 12l6.6-2.4zM19 1v6m-3-3h6m-3 13v5m-2.5-2.5h5',
    time: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7v5l3 2',
    people: 'M15 7a3 3 0 1 1-6 0 3 3 0 1 1 6 0M5 20v-1a7 6 0 0 1 14 0v1'
  };
  const svg = name => '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + icons[name] + '"/></svg>';
  const escape = value => String(value ?? '').replace(/[&<>"']/g, c =>
    ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' })[c]);
  const pinKey = 'kiberarena_contract_pin';
  const groupKey = 'kiberarena_contract_group';
  const detail = $('detail');
  const desk = $('desk');
  const people = [1,2,3].map(n => $('student-' + n));
  let catalog;
  let catalogPromise;
  let category = 'all';
  let role;
  let current;
  let revision = 0;
  let history;
  let room;
  let pending;
  let retry;
  let saving = false;

  function script(src) {
    return new Promise((resolve,reject) => {
      const tag = document.createElement('script');
      tag.src = src;
      tag.onload = resolve;
      tag.onerror = () => reject(new Error('Не удалось прочитать локальный файл. Проверь папку проекта.'));
      document.head.appendChild(tag);
    });
  }

  async function loadCatalog() {
    if (location.protocol === 'file:') {
      await script('data/contracts-offline.js?v=18');
      return arena.OfflineContracts;
    }
    const result = await fetch('data/contracts.json?v=18', { signal: AbortSignal.timeout(10000) });
    if (!result.ok) throw new Error('Каталог недоступен');
    return result.json();
  }

  function ensureCatalog() {
    if (!catalogPromise) {
      catalogPromise = loadCatalog().then(items => {
        if (!Array.isArray(items) || !items.length || items.some(c => !categories[c.category] ||
            !c.id || !c.title || !Array.isArray(c.tools) || rules.cases[c.tier] !== c.caseType)) {
          throw new Error('Неверные данные каталога');
        }
        catalog = items;
        listTools();
        $('codes').innerHTML = [...catalog, rules.bonus].map(c => '<option value="' + escape(c.id) + '">' +
          escape(c.title) + '</option>').join('');
        return items;
      }).catch(error => { catalogPromise = null; throw error; });
    }
    return catalogPromise;
  }

  function listTools() {
    if (!catalog) return;
    const select = $('tool');
    const previous = select.value;
    select.replaceChildren(new Option('Все программы', ''));
    for (const [key, label] of Object.entries(categories)) {
      if (key === 'all' || (category !== 'all' && category !== key)) continue;
      const group = document.createElement('optgroup');
      group.label = label;
      const tools = catalog.filter(item => item.category === key).flatMap(item => item.tools);
      for (const name of [...new Set(tools)].sort((a,b) => a.localeCompare(b, 'ru'))) {
        group.append(new Option(name, name));
      }
      if (group.childElementCount) select.append(group);
    }
    if ([...select.options].some(o => o.value === previous)) select.value = previous;
  }

  const aliases = {
    'Python': 'питон пайтон jupyter notebook google colab колаб коллаб',
    'Электронные таблицы': 'excel эксель google sheets гугл таблицы',
    'Unreal Engine 4': 'ue4 анриал', 'Roblox Studio': 'роблокс', 'Unity 2D': 'юнити',
    'Tilda': 'тильда', 'Scratch': 'скретч скрэтч', 'Aseprite': 'асепрайт асеприт',
    'Figma': 'фигма', 'Godot': 'годот', 'Photoshop': 'фотошоп', 'Blender': 'блендер',
    'Construct 3': 'констракт', 'PowerPoint': 'презентации', 'Нейросети': 'ии ai',
    'Kodu Game Lab': 'коду', 'Tinkercad': 'тинкеркад', 'Spline': 'сплайн', 'Thunkable': 'танкабл'
  };
  const normalize = s => s.toLowerCase().replace(/ё/g, 'е').replace(/[\s+()-]/g, '');
  function matches() {
    const query = normalize($('query').value);
    const tool = $('tool').value;
    const tier = Number($('tier').value);
    return catalog.filter(item => (category === 'all' || category === item.category) &&
      (!tool || item.tools.includes(tool)) && (!tier || item.tier === tier) &&
      (!query || [item.id, item.title, ...item.tools, ...item.tools.map(t => aliases[t] || '')]
        .some(value => normalize(value).includes(query))));
  }

  const reward = item => arena.PRESETS.DEFAULT_CASES.find(c => c.id === item.caseType);
  function meta(item) {
    const time = item.estMinutes < 120 ? item.estMinutes + ' мин' : Math.round(item.estMinutes / 60) + ' ч';
    return '<span class="cb-meta"><span>' + svg('time') + escape(time) + '</span><span>' +
      escape(item.ageRange) + ' лет</span><span>' + svg('people') +
      (item.tier === 3 ? '2-3 участника' : 'Соло') + '</span></span>';
  }
  function card(item) {
    const c = reward(item);
    return '<button class="cb-card" type="button" data-contract="' + escape(item.id) +
      '" data-case="' + c.id + '" data-subject="' + escape(item.category) + '" aria-haspopup="dialog">' +
      '<span class="cb-overline"><b class="mono">' + escape(item.id) + '</b>' + escape(item.tools.join(' / ')) + '</span>' +
      '<strong>' + escape(item.title) + '</strong>' + meta(item) +
      '<span class="cb-reward"><span aria-hidden="true" class="cb-art">' + arena.PRESETS.renderCaseVisual(c, true) +
      '</span><span class="cb-payoff"><small>Награда за контракт · Тир ' + item.tier + '</small>' + escape(c.name) + '</span></span></button>';
  }
  function render() {
    if (!catalog) return;
    const items = matches();
    if ($('tool').value) items.sort((a,b) => a.tier - b.tier || a.estMinutes - b.estMinutes);
    $('count').textContent = 'Показано ' + items.length + ' из ' + catalog.length;
    $('reset').hidden = category === 'all' && !$('tool').value && !$('tier').value && !$('query').value;
    $('results').innerHTML = items.length ? items.map(card).join('') :
      '<div class="cb-empty"><h2>Подходящих контрактов нет</h2><p>Попробуй другую программу или сбрось фильтры.</p>' +
      '<button class="cb-btn" type="button" data-reset>Сбросить фильтры</button></div>';
  }

  async function open() {
    if (role !== 'entry' && matchMedia('(max-width: 760px)').matches) {
      requestAnimationFrame(() => document.getElementById('contract-board').scrollIntoView({ block: 'start' }));
    }
    if (catalog) {
      $('review').disabled = false;
      return render();
    }
    $('results').setAttribute('aria-busy','true');
    $('count').textContent = 'Загружаем задания';
    $('results').innerHTML = '<div class="cb-skeleton"></div>'.repeat(6);
    try {
      await ensureCatalog();
      $('review').disabled = false;
      render();
    } catch {
      $('count').textContent = '';
      $('results').innerHTML = '<div class="cb-empty" role="alert"><h2>Не удалось открыть каталог</h2>' +
        '<p>Проверь подключение или наличие файлов каталога.</p><button class="cb-btn" type="button" data-reload>Повторить</button></div>';
    } finally { $('results').removeAttribute('aria-busy'); }
  }

  function setCategory(next) {
    category = next;
    listTools();
    $('categories').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.category === next)));
    render();
  }

  function reset() {
    $('query').value = $('tool').value = $('tier').value = '';
    setCategory('all');
    $('query').focus();
  }

  function canReview() {
    return (role === 'tutor' || role === 'local') && !document.body.classList.contains('projector-mode');
  }

  function instructions(item) {
    const steps = [...item.task.split('\n'), item.twist];
    return '<ol class="cb-steps">' + steps.map(step => '<li>' + escape(step) + '</li>').join('') + '</ol>';
  }

  function describe(item) {
    current = item;
    detail.dataset.case = item.caseType;
    $('description').innerHTML = '<div class="cb-overline"><b class="mono">' + escape(item.id) + '</b>' +
      escape(item.tools.join(' / ')) + (item.draft ? ' · Черновик' : '') + '</div>' +
      '<h2 id="cb-title">' + escape(item.title) + '</h2>' + meta(item) +
      '<p class="cb-prize">Награда за контракт · Тир ' + item.tier + ' · ' + escape(reward(item).name) +
      (item.tier === 3 ? ' на команду' : item.tier === 4 ? ' · Защита проекта раз в месяц' : '') + '</p>' +
      '<h3>Что сделать</h3>' + instructions(item) +
      '<h3>Что показать</h3><p>' + escape(item.deliverable) + '</p>' +
      '<details><summary>Как проверит тьютор</summary><p>' + escape(item.tutorCheck) + '</p></details>';
    $('take').hidden = !canReview();
    $('present').hidden = !canReview() || !arena.Room.isTutorInActiveRoom();
    detail.showModal();
    detail.scrollTop = 0;
  }

  function showGuestBoard() {
    if (role !== 'entry') return;
    const visible = location.hash === '#contracts';
    const panel = document.getElementById('entry-catalog');
    if (panel.hidden === !visible) return;
    if (detail.open) detail.close();
    panel.hidden = !visible;
    document.getElementById('entry-login').hidden = visible;
    document.querySelector('#entry-shell .entry-top-bar').hidden = visible;
    if (visible) open();
    document.getElementById(visible ? 'btn-catalog-back' : 'btn-entry-contracts').focus({preventScroll:true});
    window.scrollTo(0,0);
  }

  function setRole(mode) {
    role = mode;
    if (role === 'student' || role === 'projector' || role === 'entry') {
      try { sessionStorage.removeItem(pinKey); } catch {}
    }
    closePrivate();
    $('review').hidden = mode !== 'tutor' && mode !== 'local';
    const parent = document.getElementById(mode === 'entry' ? 'entry-contracts' :
      mode === 'student' ? 'student-contracts' : 'panel-challenges');
    parent.appendChild(document.getElementById('contract-board'));
    showGuestBoard();
  }

  async function showStage(el, id) {
    el.dataset.contractStage = id || '';
    if (!id) {
      el.innerHTML = '<div class="empty-note">Выбери проект на вкладке «Контракты».</div>';
      return;
    }
    try {
      const items = await ensureCatalog();
      if (el.dataset.contractStage !== id || !el.isConnected) return;
      const item = items.find(c => c.id === id);
      if (!item) throw new Error();
      el.innerHTML = '<div class="cb cb-stage"><div class="cb-overline">' + escape(item.id) + ' · ' +
        escape(item.tools.join(' / ')) + ' · Награда за контракт · ' +
        escape(reward(item).name) + '</div><h2>' + escape(item.title) + '</h2>' +
        instructions(item) + '</div>';
    } catch {
      if (el.dataset.contractStage === id) el.textContent = 'Не удалось прочитать задание. Код ' + id;
    }
  }

  function localReview() {
    return arena.Room.isLocalDemoEnabled() &&
      (location.protocol === 'file:' || ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname));
  }

  async function api(action, body, pin) {
    if (localReview()) {
      if (!arena.ContractsMock) await script('js/contracts-mock.js?v=17');
      return arena.RoomMock.handle(action, 'POST', { body, pin, catalog });
    }
    if (!arena.Room.isRoomApiEnabled()) throw new Error('Не задан адрес сервера приёмки.');
    const url = new URL(arena.CONFIG.ROOM_API_URL || arena.CONFIG.LIVE_API_URL);
    if (url.protocol !== 'https:') throw new Error('Для отправки PIN нужен защищённый адрес HTTPS.');
    url.searchParams.set('action', action);
    const opts = { headers: { 'X-Tutor-Pin': pin }, cache: 'no-store', redirect: 'error',
      signal: AbortSignal.timeout(15000) };
    if (action === 'contracts-history') url.searchParams.set('group_id', body.group_id);
    else {
      opts.method = 'POST';
      opts.headers['Content-Type'] = 'application/json';
      opts.body = JSON.stringify(body);
    }
    try {
      const res = await fetch(url, opts);
      const data = await res.json();
      return { ...data, ok: res.ok && data.ok, _httpStatus: res.status };
    } catch {
      throw new Error('Нет ответа сервера. Проверь сеть и повтори запрос.');
    }
  }

  function message(text, again, ok = false) {
    retry = again;
    $('retry').hidden = !again;
    $('message').textContent = text;
    $('message').className = ok ? 'cb-good' : 'cb-error';
    if (text) $('message').focus();
  }

  function clearPrivate() {
    revision++;
    history = pending = room = retry = null;
    $('pin').value = '';
    $('form').reset();
    $('current').textContent = $('outcome').textContent = '';
    $('history').replaceChildren();
    $('names').replaceChildren();
    $('progress').replaceChildren();
    $('targets').replaceChildren();
    delete $('targets').dataset.signature;
    $('workspace').hidden = $('session').hidden = $('loading').hidden = true;
    $('lock').hidden = false;
    $('fields').disabled = false;
    $('lock').querySelector('button').disabled = false;
    message('');
  }
  function closePrivate() {
    if (desk.open) desk.close();
    clearPrivate();
  }
  function logout() {
    try { sessionStorage.removeItem(pinKey); } catch {}
    clearPrivate();
    $('pin').focus();
  }
  function cachedPin() {
    try { return sessionStorage.getItem(pinKey); } catch { return null; }
  }

  function openDesk(id) {
    if (!canReview() || !catalog || saving) return;
    clearPrivate();
    $('id').value = id || '';
    const groups = arena.Storage.getGroups();
    $('groups').innerHTML = groups.map(g => '<option value="' + escape(g.name) + '"></option>').join('');
    let label;
    try { label = localStorage.getItem(groupKey); } catch {}
    $('group').value = label || arena.Storage.getActiveGroup()?.name || 'Сб 12:00';
    $('pin-hint').textContent = localReview()
      ? 'Локальная проверка. Тестовый PIN указан в инструкции к проекту.'
      : 'PIN хранится только до выхода или закрытия вкладки.';
    desk.showModal();
    if (cachedPin()) loadHistory();
    else $('pin').focus();
  }

  function drawHistory() {
    $('names').innerHTML = history.students.map(s => '<option value="' + escape(s.student_label) + '"></option>').join('');
    if (!history.history.length) {
      $('history').innerHTML = '<p>В этой группе пока нет принятых работ.</p>';
      return;
    }
    const rows = history.history.map(row => {
      const date = new Date(row.created_at).toLocaleString('ru-RU', {day:'2-digit', month:'2-digit', year:'2-digit', hour:'2-digit', minute:'2-digit'});
      return '<tr><td><strong>' + escape(row.student_label) + '</strong><br>' + escape(date) + '</td><td>' +
        '<b>' + escape(row.contract_id) + '</b> · ' + escape(row.work_note) + '<br>' +
        escape(row.accepted_by) + ' · ' + (row.grant_id ? 'Кейс в комнате ' + escape(row.room_code) : 'Без выдачи') + '</td></tr>';
    });
    $('history').innerHTML = '<table><thead><tr><th>Ученик</th><th>Работа и тьютор</th></tr></thead><tbody>' + rows.join('') + '</tbody></table>';
  }

  function rejectAccess(result) {
    if (![401,429].includes(result._httpStatus)) return false;
    const id = $('id').value;
    logout();
    $('id').value = id;
    message(result.error, () => $('pin').focus());
    $('pin').focus();
    return true;
  }

  async function loadHistory(success = '') {
    if (!desk.open || !canReview() || saving) return;
    const ticket = ++revision;
    const pin = $('pin').value || cachedPin();
    const label = $('group').value.trim();
    const gid = rules.groupId(label);
    history = null;
    $('workspace').hidden = true;
    $('session').hidden = !cachedPin();
    $('lock').hidden = !$('session').hidden;
    if (!pin) return logout();
    if (!rules.validGroup(label)) {
      $('session').hidden = false;
      $('loading').hidden = true;
      return message('Укажи название группы, например Сб 12:00.', () => $('group').focus());
    }
    message(success, null, true);
    $('loading').hidden = false;
    $('lock').querySelector('button').disabled = true;
    try {
      const result = await api('contracts-history', { group_id: gid }, pin);
      if (ticket !== revision) return;
      if (!result.ok) {
        if (rejectAccess(result)) return;
        throw new Error(result.error || 'Не удалось прочитать журнал.');
      }
      try { sessionStorage.setItem(pinKey, pin); }
      catch { throw new Error('Включи хранилище сеанса в браузере для работы с PIN.'); }
      $('pin').value = '';
      try { localStorage.setItem(groupKey, label); } catch {}
      history = { ...result, gid };
      $('lock').hidden = true;
      $('session').hidden = $('workspace').hidden = false;
      $('by').value ||= arena.Room.contractSignature();
      drawHistory();
      updateRoom();
      updateForm();
      if (!success && document.activeElement !== $('group')) $('id').focus();
    } catch (error) {
      if (ticket === revision) message([success, error.message].filter(Boolean).join(' '), () => loadHistory(success));
    } finally {
      if (ticket === revision) {
        $('loading').hidden = true;
        $('lock').querySelector('button').disabled = false;
      }
    }
  }

  const itemByCode = () => [...catalog, rules.bonus].find(c => c.id === $('id').value.trim().toUpperCase());
  const participants = () => people.slice(0, itemByCode()?.tier === 3 ? 3 : 1)
    .map(input => input.value.trim()).filter(Boolean);

  function updateRoom() {
    if (!history || !desk.open || saving) return;
    const next = arena.Room.contractRoom();
    if (JSON.stringify(next) === JSON.stringify(room)) return;
    if (room?.code !== next?.code) $('issue').checked = false;
    room = next;
    updateForm();
  }

  function updateForm() {
    if (!history || saving) return;
    const item = itemByCode();
    const team = item?.tier === 3;
    $('team').hidden = !team;
    people[1].required = team;
    people[1].disabled = people[2].disabled = !team;
    $('current').textContent = item ? (item.tools ? item.tools.join(' / ') + ' · ' : '') + item.title + ' · ' + reward(item).name +
      (team ? ' · 2-3 участника' : item.tier === 4 && item.id !== rules.bonus.id ? ' · Защита раз в месяц' : '') :
      'Введи код с доски. Для бонуса за пять работ выбери BNS-05.';
    if (item?.tutorCheck) {
      const check = document.createElement('span');
      check.className = 'cb-tutor-check';
      check.textContent = item.tutorCheck;
      $('current').append(check);
    }
    $('progress').innerHTML = participants().map(label => {
      const student = history.students.find(s => s.student_key === rules.studentKey(label));
      const problems = item ? rules.statuses(student, item, history.max_per_week) : [];
      const status = student?.closed_ids.includes(rules.bonus.id) ? 'Босс-бонус получен' :
        'Прогресс до Босс-бонуса: ' + Math.min(5, student?.progress || 0) + '/5';
      return '<div><strong>' + escape(label) + '</strong><span>' + status + '</span>' +
        problems.map(p => '<b class="cb-bad">' + escape(p) + '</b>').join('') + '</div>';
    }).join('');
    $('live').hidden = !room;
    const issuing = room && $('issue').checked;
    $('targets').hidden = !issuing;
    if (issuing) {
      const selects = [...$('targets').querySelectorAll('select')];
      const individual = team && $('each')?.checked;
      const count = individual ? Math.max(2, participants().length) : 1;
      const options = room.players.map(p => '<option value="' + escape(p.id) + '">' +
        escape(p.name === p.realName ? p.name : p.name + ' (' + p.realName + ')') + '</option>').join('');
      const signature = JSON.stringify([room, team, individual, count]);
      if ($('targets').dataset.signature !== signature) {
        $('targets').dataset.signature = signature;
        $('targets').innerHTML = (team ? '<label class="cb-check"><input id="cb-each" type="checkbox"' +
          (individual ? ' checked' : '') + '>По кейсу каждому участнику</label>' : '') +
          Array.from({length:count}, (_,i) => '<label>' + (individual ? 'Участник ' + (i+1) : team ? 'Кому придёт общий кейс' : 'Получатель') +
          '<select required><option value="">Выбери игрока</option>' + options + '</select></label>').join('');
        $('targets').querySelectorAll('select').forEach((el,i) => {
          if (selects[i]?.value && room.players.some(p => p.id === selects[i].value)) el.value = selects[i].value;
        });
      }
    } else {
      $('targets').replaceChildren();
      delete $('targets').dataset.signature;
    }
    $('outcome').textContent = issuing ? 'Комната ' + room.code + ' · ' +
      (team && !$('each')?.checked ? 'Один кейс на команду' : 'Кейс каждому получателю') :
      'Только запись в журнале. Кейс не отправится.';
  }

  async function submit() {
    if (saving || !history || !canReview() || !desk.open) return;
    const pin = cachedPin();
    if (!pin) return logout();
    const item = itemByCode();
    if (!item) return message('Выбери контракт из списка или проверь код.', () => $('id').focus());
    const body = { groupLabel: $('group').value, students: participants(), contractId: item.id,
      tier: item.tier, caseType: item.caseType, workNote: $('note').value, acceptedBy: $('by').value,
      checkSourceOpened: $('source').checked, checkLiveEditOk: $('edit').checked };
    if (history.gid !== rules.groupId(body.groupLabel)) return loadHistory();
    if (room && $('issue').checked) {
      body.roomCode = room.code;
      body.targetPlayerIds = [...$('targets').querySelectorAll('select')].map(sel => sel.value);
    }
    const plan = rules.validate(body, catalog);
    if (plan.error) return message(plan.error, () => $('id').focus());
    const input = JSON.stringify(body);
    if (pending?.input !== input) pending = { input, requestId: crypto.randomUUID() };
    body.requestId = pending.requestId;
    const ticket = ++revision;
    saving = true;
    message('Сохраняем работу...', null, true);
    $('fields').disabled = $('group').disabled = true;
    $('submit').setAttribute('aria-busy','true');
    try {
      const result = await api('contract-complete', body, pin);
      if (result.ok && body.roomCode) arena.Room.refreshRoom();
      if (ticket !== revision) return;
      if (!result.ok) {
        if (rejectAccess(result)) return;
        if (result._httpStatus === 409) {
          saving = false;
          await loadHistory();
          if (history) message(result.error, () => $('id').focus());
          return;
        }
        throw new Error(result.error || 'Не получилось сохранить работу.');
      }
      arena.Live.recordContract(item, result.completions?.[0]);
      const signature = $('by').value;
      $('form').reset();
      $('by').value = signature;
      pending = null;
      saving = false;
      const count = result.grants.length;
      await loadHistory(item.id + ' принят. ' + (count ? 'Отправлено кейсов: ' + count + '.' : 'В журнале, без выдачи кейса.'));
    } catch (error) {
      if (ticket === revision) message(error.message, () => $('form').requestSubmit());
    } finally {
      saving = false;
      $('fields').disabled = $('group').disabled = false;
      $('submit').removeAttribute('aria-busy');
      updateRoom();
    }
  }

  function init() {
    window.addEventListener('hashchange', showGuestBoard);
    $('categories').innerHTML = Object.entries(categories).map(([id,title]) =>
      '<button type="button" data-category="' + id + '" aria-pressed="' + (id === 'all') + '">' + svg(id) + title + '</button>').join('');
    $('categories').onclick = event => {
      const button = event.target.closest('button');
      if (button) setCategory(button.dataset.category);
    };
    $('query').oninput = $('tool').onchange = $('tier').onchange = render;
    $('reset').onclick = reset;
    if ('IntersectionObserver' in window) {
      const up = $('up');
      const filters = $('categories');
      const observer = new IntersectionObserver(([entry]) => {
        up.hidden = entry.isIntersecting || entry.boundingClientRect.bottom >= 0;
      }, { rootMargin: '220px 0px 0px' });
      observer.observe(filters);
      up.onclick = () => {
        filters.querySelector('[aria-pressed="true"]').focus({ preventScroll: true });
        filters.scrollIntoView({ block: 'start' });
      };
    }
    $('results').onclick = event => {
      const button = event.target.closest('button');
      if (!button) return;
      if (button.hasAttribute('data-reload')) return open();
      if (button.hasAttribute('data-reset')) return reset();
      describe(catalog.find(c => c.id === button.dataset.contract));
    };
    document.querySelectorAll('.cb-close').forEach(b => b.onclick = () => b.closest('dialog').close());
    $('present').onclick = () => {
      if (canReview() && arena.Room.isTutorInActiveRoom()) {
        arena.Room.syncStage({ mode: 'contract', contractId: current.id });
        detail.close();
      }
    };
    $('take').onclick = () => { detail.close(); openDesk(current.id); };
    $('review').onclick = () => openDesk();
    desk.onclose = () => { if (!desk.open) clearPrivate(); };
    $('exit').onclick = logout;
    $('retry').onclick = () => { if (retry) retry(); };
    $('lock').onsubmit = event => { event.preventDefault(); loadHistory(); };
    $('group').onchange = () => {
      people.forEach(el => { el.value = ''; });
      $('source').checked = $('edit').checked = $('issue').checked = false;
      $('note').value = '';
      loadHistory();
    };
    $('group').onkeydown = event => {
      if (event.key === 'Enter') { event.preventDefault(); $('group').blur(); }
    };
    $('form').oninput = event => {
      if (!saving && $('message').textContent) message('');
      if (event.target === $('each')) {
        updateForm();
        $('each')?.focus();
      } else updateForm();
    };
    $('form').onsubmit = event => { event.preventDefault(); submit(); };
  }

  arena.Contracts = { init, open, setRole, closePrivate, showStage, updateRoom };
})(window.KiberArena);
