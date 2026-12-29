/* Загружается только в локальном режиме. PIN для проверки интерфейса на этом устройстве. */
(function (arena) {
  'use strict';
  if (!arena.Room.isLocalDemoEnabled() ||
      (location.protocol !== 'file:' && !['localhost', '127.0.0.1', '[::1]'].includes(location.hostname))) return;
  const rules = arena.ContractRules;
  const limit = 2;
  const failed = (error, status, changed = false) => ({ changed, response: { ok: false, error, _httpStatus: status } });

  function handle(store, action, { pin, body, catalog }, grant) {
    const now = Date.now();
    const attempts = (store.contractAttempts || []).filter(t => t > now - 600000);
    if (attempts.length >= 5) return failed('Слишком много попыток. Попробуй через 10 минут.', 429);
    if (pin !== '123456') {
      store.contractAttempts = [...attempts, now];
      return failed('Неверный PIN тьютора.', 401, true);
    }
    const journal = store.contracts ||= [];
    if (action === 'contracts-history') {
      const rows = journal.filter(r => r.group_id === body.group_id);
      return { response: { ok: true, history: rows.slice(0, 200), ...rules.summarize(rows, now, limit) } };
    }
    const plan = rules.validate(body, catalog);
    if (plan.error) return failed(plan.error, plan.status);
    const saved = store.contractReceipts?.find(r => r.id === body.requestId);
    if (saved && body.requestId) return saved.input === JSON.stringify(plan)
      ? { response: saved.response } : failed('Параметры запроса изменились.', 409);
    const problem = rules.check(plan, journal.filter(r => r.group_id === plan.fields.group_id), now, limit);
    if (problem) return failed(problem.error, problem.status);
    const roomCode = plan.fields.room_code;
    const grants = [];
    // RoomMock сохраняет журнал и гранты одной транзакцией только после успеха всех проверок.
    for (const id of plan.targets) {
      const result = grant(roomCode, id, plan.fields.case_type);
      if (!result.ok) return failed('Комната закрыта или ученик вышел. Изменения не сохранены.', 409);
      grants.push(result.grants[0]);
    }
    const completions = rules.createRows(plan, grants, now, () => crypto.randomUUID());
    journal.unshift(...completions);
    const response = { ok: true, completions, grants };
    if (body.requestId) {
      const receipts = store.contractReceipts ||= [];
      receipts.unshift({ id: body.requestId, input: JSON.stringify(plan), response });
      if (receipts.length > 50) receipts.length = 50;
    }
    return { changed: true, broadcast: !!roomCode, roomCode, response };
  }
  arena.ContractsMock = { handle };
})(window.KiberArena);
