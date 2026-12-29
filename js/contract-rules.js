/* Единые правила журнала. Этот файл также входит в архив функции. */
(function (create) {
  'use strict';
  if (typeof module !== 'undefined' && module.exports) module.exports = create;
  else window.KiberArena.ContractRules = create(window.KiberArena.Profanity);
})(function (filter) {
  'use strict';
  const cases = [null, 'basic', 'gold', 'team', 'boss'];
  const bonus = { id: 'BNS-05', title: 'Босс-бонус за пять работ', tier: 4, caseType: 'boss' };
  const week = 7 * 86400000;
  const letters = 'абвгдежзийклмнопрстуфхцчшщъыьэюя';
  const latin = 'a b v g d e zh z i y k l m n o p r s t u f h ts ch sh sch - y - e yu ya'.split(' ');
  const clean = value => typeof value === 'string' ? value.normalize('NFKC').trim().replace(/\s+/gu, ' ') : '';
  const key = value => clean(value).toLowerCase().replace(/ё/g, 'е');
  const groupId = label => key(label).replace(/[а-я]/g, c => latin[letters.indexOf(c)])
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  const studentLabel = label => clean(label).replace(/ (\p{L})$/u, ' $1.');
  const studentKey = label => key(studentLabel(label));
  const privateData = value => /(?:https?:|www\.|@|[<>/\\]|[\p{L}\d-]+\.\p{L}{2,}|(?:\d[\s()+.-]*){7})/iu.test(value);
  const invalid = (error, status = 400) => ({ status, error });
  const month = now => new Date(now).toISOString().slice(0, 7);

  function validGroup(label) {
    const gid = groupId(label);
    return gid && gid.length <= 96 && label.length <= 48 && /^[а-яёa-z0-9 _·:-]+$/i.test(label)
      && !privateData(label) && !filter.inappropriate(label);
  }

  function validate(body, catalog) {
    const item = body.contractId === bonus.id ? bonus : catalog.find(c => c.id === body.contractId);
    if (!item || body.tier !== item.tier || body.caseType !== item.caseType || cases[body.tier] !== body.caseType) {
      return invalid('Код, тир и кейс должны совпадать с каталогом.');
    }
    const group_label = clean(body.groupLabel);
    const group_id = groupId(group_label);
    if (!validGroup(group_label)) return invalid('Укажи код группы, например Сб 12:00.');
    const students = body.students;
    if (!Array.isArray(students) || (body.tier === 3 ? ![2,3].includes(students.length) : students.length !== 1)) {
      return invalid(body.tier === 3 ? 'Для команды нужны 2 или 3 участника.' : 'Для этого задания нужен один ученик.');
    }
    const labels = students.map(studentLabel);
    if (labels.some(s => s.length > 32 || !/^\p{L}[\p{L}\d_-]*(?: \p{L}\.)?$/u.test(s) || privateData(s))) {
      return invalid('Введи имя и одну букву или ник без фамилии, до 32 символов.');
    }
    if (new Set(labels.map(studentKey)).size !== labels.length) return invalid('В команде должны быть разные участники.');
    const work_note = clean(body.workNote);
    const accepted_by = clean(body.acceptedBy);
    if (work_note.length < 5 || work_note.length > 120) return invalid('Опиши работу в пределах 5-120 символов.');
    if (!accepted_by || accepted_by.length > 32) return invalid('Укажи подпись тьютора до 32 символов.');
    if ([...labels, work_note, accepted_by].some(v => privateData(v) || filter.inappropriate(v))) {
      return invalid('Убери личные данные, ссылки и неподходящие слова из полей.');
    }
    if (body.checkSourceOpened !== true || body.checkLiveEditOk !== true) return invalid('Подтверди обе проверки работы.');
    const room_code = body.roomCode ?? '';
    const targets = body.targetPlayerIds ?? [];
    if (typeof room_code !== 'string' || !Array.isArray(targets) ||
        (room_code ? !/^\d{4}$/.test(room_code) || ![1, labels.length].includes(targets.length) : targets.length) ||
        targets.some(id => typeof id !== 'string' || !id || id.length > 96) || new Set(targets).size !== targets.length) {
      return invalid('Выбери одного получателя общего кейса или разных игроков для всех участников.');
    }
    return { labels, targets, fields: { group_id, group_label, contract_id: item.id, tier: item.tier,
      case_type: item.caseType, work_note, check_source_opened: true, check_live_edit_ok: true, accepted_by, room_code } };
  }

  function summarize(rows, now, max) {
    const students = new Map();
    const currentMonth = month(now);
    for (const row of rows) {
      let student = students.get(row.student_key);
      if (!student) {
        student = { student_key: row.student_key, student_label: row.student_label, closed_ids: [],
          closed_last_7_days: 0, progress: 0, defended_this_month: false };
        students.set(row.student_key, student);
      }
      if (!student.closed_ids.includes(row.contract_id)) {
        student.closed_ids.push(row.contract_id);
        if (row.contract_id !== bonus.id) student.progress++;
      }
      if (row.created_at > now - week) student.closed_last_7_days++;
      if (row.tier === 4 && row.contract_id !== bonus.id && month(row.created_at) === currentMonth) student.defended_this_month = true;
    }
    return { students: Array.from(students.values()), max_per_week: max };
  }

  function statuses(student, item, max) {
    const errors = [];
    if (student?.closed_ids.includes(item.id)) errors.push('Уже сдавал');
    if (student?.closed_last_7_days >= max) errors.push('Достигнут недельный лимит');
    if (item.id === bonus.id && !(student?.progress >= 5)) errors.push('Для бонуса нужно закрыть пять разных контрактов');
    if (item.tier === 4 && item.id !== bonus.id && student?.defended_this_month) errors.push('Защита в этом месяце уже была');
    return errors;
  }

  function check(plan, rows, now, max) {
    const { students } = summarize(rows, now, max);
    for (const label of plan.labels) {
      const student = students.find(s => s.student_key === studentKey(label));
      const problems = statuses(student, { id: plan.fields.contract_id, tier: plan.fields.tier }, max);
      if (problems.length) return invalid(label + '. ' + problems.join('. ') + '.', 409);
    }
  }

  function createRows(plan, grants, now, uuid) {
    const batch_id = uuid();
    return plan.labels.map((label, i) => ({
      ...plan.fields, completion_id: uuid(), batch_id, student_key: studentKey(label), student_label: label,
      grant_id: grants.length ? grants[grants.length === 1 ? 0 : i].grantId : '', created_at: now
    }));
  }

  return { bonus, cases, groupId, validGroup, studentKey, validate, summarize, statuses, check, createRows };
});
