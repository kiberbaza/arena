/* KiberБАЗА | Арена - Пресеты v3: группы, 4 кейса с единым пулом наград, команды, контракты и SVG-графика */
(function () {
  'use strict';

  window.KiberArena = window.KiberArena || {};

  var PRESETS_VERSION = 5;

  function makeBanknoteSvg(val, c1, c2) {
    return '<svg viewBox="0 0 160 88" fill="none" xmlns="http://www.w3.org/2000/svg">' +
      '<rect x="4" y="8" width="152" height="72" rx="12" fill="#0F172A" stroke="' + c1 + '" stroke-width="4"/>' +
      '<rect x="12" y="16" width="136" height="56" rx="8" fill="' + c2 + '" fill-opacity="0.22" stroke="' + c2 + '" stroke-width="2"/>' +
      '<text x="80" y="54" text-anchor="middle" fill="' + c1 + '" font-family="JetBrains Mono, monospace" font-weight="900" font-size="30">' + val + 'K</text></svg>';
  }

  /* Полный набор иконок дропа: локальные PNG + встроенный детализированный SVG-фоллбэк */
  var DROP_ICONS = {
    'reroll': {
      label: 'Реролл / Апгрейд',
      imageUrl: 'assets/drops/reroll.png',
      svg: '<svg viewBox="0 0 128 128" fill="none" xmlns="http://www.w3.org/2000/svg">' +
        '<defs><linearGradient id="rr_g" x1="16" y1="16" x2="112" y2="112" gradientUnits="userSpaceOnUse"><stop stop-color="#38BDF8"/><stop offset="0.5" stop-color="#06B6D4"/><stop offset="1" stop-color="#3B82F6"/></linearGradient></defs>' +
        '<circle cx="64" cy="64" r="48" fill="#0F172A" stroke="url(#rr_g)" stroke-width="4"/>' +
        '<path d="M90 52A28 28 0 0 0 39 48" stroke="#38BDF8" stroke-width="8" stroke-linecap="round"/>' +
        '<polygon points="96,34 96,58 74,52" fill="#FACC15"/>' +
        '<path d="M38 76A28 28 0 0 0 89 80" stroke="#A855F7" stroke-width="8" stroke-linecap="round"/>' +
        '<polygon points="32,94 32,70 54,76" fill="#22D3EE"/>' +
        '<circle cx="64" cy="64" r="10" fill="#FACC15"/></svg>'
    },
    'nick': {
      label: 'Ник / Арт',
      imageUrl: 'assets/drops/nick.png',
      svg: '<svg viewBox="0 0 128 128" fill="none" xmlns="http://www.w3.org/2000/svg">' +
        '<defs><linearGradient id="nk_g" x1="14" y1="22" x2="114" y2="106" gradientUnits="userSpaceOnUse"><stop stop-color="#38BDF8"/><stop offset="1" stop-color="#8B5CF6"/></linearGradient></defs>' +
        '<rect x="14" y="26" width="100" height="76" rx="16" fill="#0F172A" stroke="url(#nk_g)" stroke-width="4.5"/>' +
        '<rect x="26" y="38" width="26" height="26" rx="8" fill="#1E293B" stroke="#22D3EE" stroke-width="3"/>' +
        '<circle cx="39" cy="48" r="5" fill="#FACC15"/><path d="M31 60C33 55 45 55 47 60" stroke="#FACC15" stroke-width="3" stroke-linecap="round"/>' +
        '<rect x="62" y="42" width="40" height="8" rx="4" fill="#38BDF8"/>' +
        '<rect x="62" y="56" width="28" height="7" rx="3.5" fill="#A855F7"/>' +
        '<rect x="26" y="76" width="76" height="12" rx="6" fill="#1E293B" stroke="#FACC15" stroke-width="2.5"/></svg>'
    },
    'break-first': {
      label: 'Первым на перемену',
      imageUrl: 'assets/drops/break-first.png',
      svg: '<svg viewBox="0 0 128 128" fill="none" xmlns="http://www.w3.org/2000/svg">' +
        '<defs><linearGradient id="bf_g" x1="20" y1="16" x2="108" y2="112" gradientUnits="userSpaceOnUse"><stop stop-color="#FDE047"/><stop offset="0.5" stop-color="#06B6D4"/><stop offset="1" stop-color="#2563EB"/></linearGradient></defs>' +
        '<circle cx="66" cy="68" r="42" fill="#0F172A" stroke="url(#bf_g)" stroke-width="5"/>' +
        '<rect x="56" y="14" width="20" height="10" rx="5" fill="#FACC15"/>' +
        '<path d="M66 42V68L84 78" stroke="#FACC15" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>' +
        '<path d="M14 54H32M10 68H28M16 82H34" stroke="#22D3EE" stroke-width="5" stroke-linecap="round"/></svg>'
    },
    'chair': {
      label: 'Кресло / Пересадка',
      imageUrl: 'assets/drops/chair.png',
      svg: '<svg viewBox="0 0 128 128" fill="none" xmlns="http://www.w3.org/2000/svg">' +
        '<defs><linearGradient id="ch_g" x1="26" y1="14" x2="102" y2="114" gradientUnits="userSpaceOnUse"><stop stop-color="#06B6D4"/><stop offset="1" stop-color="#A855F7"/></linearGradient></defs>' +
        '<path d="M40 22C40 16 46 14 64 14C82 14 88 16 88 22L92 72H36L40 22Z" fill="#0F172A" stroke="url(#ch_g)" stroke-width="4.5"/>' +
        '<rect x="48" y="28" width="32" height="12" rx="6" fill="#FACC15"/>' +
        '<rect x="28" y="70" width="72" height="18" rx="9" fill="#1E293B" stroke="#38BDF8" stroke-width="4"/>' +
        '<path d="M64 88V108M40 112H88" stroke="#94A3B8" stroke-width="6" stroke-linecap="round"/>' +
        '<circle cx="40" cy="114" r="5" fill="#22D3EE"/><circle cx="88" cy="114" r="5" fill="#22D3EE"/></svg>'
    },
    'rps': {
      label: 'Дуэль на КНБ',
      imageUrl: 'assets/drops/rps.png',
      svg: '<svg viewBox="0 0 128 128" fill="none" xmlns="http://www.w3.org/2000/svg">' +
        '<defs><linearGradient id="rps_g" x1="16" y1="16" x2="112" y2="112" gradientUnits="userSpaceOnUse"><stop stop-color="#A855F7"/><stop offset="0.5" stop-color="#EC4899"/><stop offset="1" stop-color="#FACC15"/></linearGradient></defs>' +
        '<polygon points="64,10 112,38 112,90 64,118 16,90 16,38" fill="#0F172A" stroke="url(#rps_g)" stroke-width="4.5"/>' +
        '<path d="M44 40L84 88M84 40L44 88" stroke="#FACC15" stroke-width="7" stroke-linecap="round"/>' +
        '<circle cx="40" cy="40" r="10" fill="#22D3EE" stroke="#0F172A" stroke-width="3"/>' +
        '<circle cx="88" cy="40" r="10" fill="#EC4899" stroke="#0F172A" stroke-width="3"/>' +
        '<rect x="52" y="52" width="24" height="24" rx="6" fill="#1E293B" stroke="#FACC15" stroke-width="3"/>' +
        '<text x="64" y="69" text-anchor="middle" fill="#FACC15" font-family="Onest, sans-serif" font-weight="900" font-size="14">VS</text></svg>'
    },
    'tea': {
      label: 'Чай на перемене',
      imageUrl: 'assets/drops/tea.png',
      svg: '<svg viewBox="0 0 128 128" fill="none" xmlns="http://www.w3.org/2000/svg">' +
        '<defs><linearGradient id="te_g" x1="22" y1="42" x2="96" y2="110" gradientUnits="userSpaceOnUse"><stop stop-color="#38BDF8"/><stop offset="1" stop-color="#0284C7"/></linearGradient></defs>' +
        '<path d="M44 20C40 28 48 32 44 40M64 16C60 24 68 28 64 38M82 22C78 29 86 33 82 40" stroke="#FDE047" stroke-width="4.5" stroke-linecap="round"/>' +
        '<path d="M24 48H92V84C92 98 80 108 66 108H50C36 108 24 98 24 84V48Z" fill="#0F172A" stroke="url(#te_g)" stroke-width="5"/>' +
        '<path d="M92 56H102C110 56 114 62 114 70C114 78 110 84 102 84H92" stroke="#38BDF8" stroke-width="6" stroke-linecap="round"/>' +
        '<path d="M32 62H84" stroke="#FACC15" stroke-width="4" stroke-linecap="round"/>' +
        '<rect x="20" y="108" width="76" height="8" rx="4" fill="#22D3EE"/></svg>'
    },
    'music': {
      label: 'DJ на перемене',
      imageUrl: 'assets/drops/music.png',
      svg: '<svg viewBox="0 0 128 128" fill="none" xmlns="http://www.w3.org/2000/svg">' +
        '<defs><linearGradient id="ms_band" x1="22" y1="20" x2="106" y2="80" gradientUnits="userSpaceOnUse"><stop stop-color="#EC4899"/><stop offset="0.5" stop-color="#A855F7"/><stop offset="1" stop-color="#06B6D4"/></linearGradient></defs>' +
        '<path d="M24 72V62C24 38 42 20 64 20C86 20 104 38 104 62V72" stroke="url(#ms_band)" stroke-width="11" stroke-linecap="round"/>' +
        '<rect x="16" y="64" width="26" height="44" rx="12" fill="#0F172A" stroke="#EC4899" stroke-width="4"/>' +
        '<rect x="86" y="64" width="26" height="44" rx="12" fill="#0F172A" stroke="#06B6D4" stroke-width="4"/>' +
        '<path d="M58 84V54L78 48V78" stroke="#FACC15" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/>' +
        '<circle cx="53" cy="84" r="7" fill="#FACC15"/><circle cx="73" cy="78" r="7" fill="#FACC15"/></svg>'
    },
    'gift': {
      label: 'Подарок другу',
      imageUrl: 'assets/drops/gift.png',
      svg: '<svg viewBox="0 0 128 128" fill="none" xmlns="http://www.w3.org/2000/svg">' +
        '<defs><linearGradient id="gf_b" x1="22" y1="44" x2="106" y2="112" gradientUnits="userSpaceOnUse"><stop stop-color="#EC4899"/><stop offset="1" stop-color="#7E22CE"/></linearGradient></defs>' +
        '<rect x="24" y="54" width="80" height="58" rx="12" fill="#0F172A" stroke="url(#gf_b)" stroke-width="4.5"/>' +
        '<rect x="18" y="38" width="92" height="20" rx="8" fill="#1E293B" stroke="#FACC15" stroke-width="4"/>' +
        '<rect x="57" y="38" width="14" height="74" fill="#FACC15"/>' +
        '<path d="M64 38C50 20 34 22 38 34C41 40 54 38 64 38ZM64 38C78 20 94 22 90 34C87 40 74 38 64 38Z" stroke="#FACC15" stroke-width="5" stroke-linejoin="round"/></svg>'
    },
    'cookies': {
      label: 'Пачка печенек',
      imageUrl: 'assets/drops/cookies.png',
      svg: '<svg viewBox="0 0 128 128" fill="none" xmlns="http://www.w3.org/2000/svg">' +
        '<defs><radialGradient id="ck_g" cx="0.38" cy="0.35" r="0.65"><stop stop-color="#FDE68A"/><stop offset="0.6" stop-color="#D97706"/><stop offset="1" stop-color="#92400E"/></radialGradient></defs>' +
        '<circle cx="78" cy="52" r="32" fill="#B45309" stroke="#FDE68A" stroke-width="3"/>' +
        '<circle cx="56" cy="70" r="38" fill="url(#ck_g)" stroke="#FEF3C7" stroke-width="4"/>' +
        '<circle cx="42" cy="58" r="5" fill="#451A03"/><circle cx="64" cy="54" r="4.5" fill="#451A03"/>' +
        '<circle cx="52" cy="76" r="5.5" fill="#451A03"/><circle cx="72" cy="74" r="4.5" fill="#451A03"/>' +
        '<circle cx="40" cy="84" r="4" fill="#451A03"/>' +
        '<path d="M94 18L97 12L100 18L106 21L100 24L97 30L94 24L88 21L94 18Z" fill="#FEF08A"/></svg>'
    },
    'crown': {
      label: 'Корона лидера',
      imageUrl: 'assets/drops/crown.png',
      svg: '<svg viewBox="0 0 128 128" fill="none" xmlns="http://www.w3.org/2000/svg">' +
        '<defs><linearGradient id="cr_g" x1="16" y1="24" x2="112" y2="104" gradientUnits="userSpaceOnUse"><stop stop-color="#FEF08A"/><stop offset="0.45" stop-color="#FACC15"/><stop offset="1" stop-color="#D97706"/></linearGradient></defs>' +
        '<path d="M18 88L14 40L44 62L64 26L84 62L114 40L110 88H18Z" fill="url(#cr_g)" stroke="#FEF9C3" stroke-width="4" stroke-linejoin="round"/>' +
        '<rect x="18" y="88" width="92" height="18" rx="7" fill="#0F172A" stroke="#FACC15" stroke-width="4"/>' +
        '<polygon points="64,54 73,67 64,80 55,67" fill="#22D3EE" stroke="#ECFEFF" stroke-width="2"/></svg>'
    },
    'time-free': {
      label: '+5 мин свободного времени',
      imageUrl: 'assets/drops/time-free.png',
      svg: '<svg viewBox="0 0 128 128" fill="none" xmlns="http://www.w3.org/2000/svg">' +
        '<path d="M34 40H94C106 40 114 52 116 70L118 86C119 98 110 106 100 106C92 106 86 100 82 92H46C42 100 36 106 28 106C18 106 9 98 10 86L12 70C14 52 22 40 34 40Z" fill="#0F172A" stroke="#06B6D4" stroke-width="4" stroke-linejoin="round"/>' +
        '<path d="M36 58V76M27 67H45" stroke="#22D3EE" stroke-width="6" stroke-linecap="round"/>' +
        '<circle cx="92" cy="60" r="5" fill="#FACC15"/><circle cx="101" cy="69" r="5" fill="#EC4899"/>' +
        '<circle cx="83" cy="69" r="5" fill="#A855F7"/><circle cx="92" cy="78" r="5" fill="#22D3EE"/>' +
        '<circle cx="64" cy="40" r="18" fill="#0B1324" stroke="#FACC15" stroke-width="3.5"/>' +
        '<path d="M64 31V41L71 45" stroke="#FACC15" stroke-width="3.5" stroke-linecap="round"/></svg>'
    },
    'play-all-day': {
      label: 'Играть все занятие',
      imageUrl: 'assets/drops/play-all-day.png',
      svg: '<svg viewBox="0 0 128 128" fill="none" xmlns="http://www.w3.org/2000/svg">' +
        '<defs><linearGradient id="pa_g" x1="12" y1="16" x2="116" y2="112" gradientUnits="userSpaceOnUse"><stop stop-color="#FEF08A"/><stop offset="0.45" stop-color="#F59E0B"/><stop offset="1" stop-color="#EC4899"/></linearGradient></defs>' +
        '<polygon points="64,10 78,44 116,48 86,72 95,110 64,90 33,110 42,72 12,48 50,44" fill="url(#pa_g)" stroke="#FEF9C3" stroke-width="4" stroke-linejoin="round"/>' +
        '<circle cx="64" cy="64" r="18" fill="#0F172A" stroke="#22D3EE" stroke-width="3.5"/>' +
        '<polygon points="59,55 75,64 59,73" fill="#FACC15"/></svg>'
    },
    'kiberon-5': {
      label: 'Купюра 5 киберонов',
      imageUrl: 'assets/drops/kiberon-5.png',
      isBanknote: true,
      svg: makeBanknoteSvg('5', '#F87171', '#EF4444')
    },
    'kiberon-10': {
      label: 'Купюра 10 киберонов',
      imageUrl: 'assets/drops/kiberon-10.png',
      isBanknote: true,
      svg: makeBanknoteSvg('10', '#38BDF8', '#0284C7')
    },
    'kiberon-20': {
      label: 'Купюра 20 киберонов',
      imageUrl: 'assets/drops/kiberon-20.png',
      isBanknote: true,
      svg: makeBanknoteSvg('20', '#4ADE80', '#16A34A')
    },
    'kiberon-50': {
      label: 'Купюра 50 киберонов',
      imageUrl: 'assets/drops/kiberon-50.png',
      isBanknote: true,
      svg: makeBanknoteSvg('50', '#C084FC', '#9333EA')
    },
    'kiberon-100': {
      label: 'Купюра 100 киберонов',
      imageUrl: 'assets/drops/kiberon-100.png',
      isBanknote: true,
      svg: makeBanknoteSvg('100', '#FACC15', '#06B6D4')
    },
    'kiberon-jackpot': {
      label: 'Джекпот киберонов',
      imageUrl: 'assets/drops/kiberon-jackpot.png',
      svg: '<svg viewBox="0 0 128 128" fill="none" xmlns="http://www.w3.org/2000/svg">' +
        '<defs><linearGradient id="kj_gold" x1="16" y1="16" x2="112" y2="112" gradientUnits="userSpaceOnUse"><stop stop-color="#FEF9C3"/><stop offset="0.4" stop-color="#FACC15"/><stop offset="1" stop-color="#EA580C"/></linearGradient></defs>' +
        '<polygon points="64,12 80,34 64,54 48,34" fill="#38BDF8" stroke="#ECFEFF" stroke-width="2.5"/>' +
        '<circle cx="44" cy="54" r="18" fill="url(#kj_gold)" stroke="#FEF9C3" stroke-width="2.5"/>' +
        '<circle cx="84" cy="54" r="18" fill="url(#kj_gold)" stroke="#FEF9C3" stroke-width="2.5"/>' +
        '<circle cx="64" cy="64" r="22" fill="url(#kj_gold)" stroke="#FEF9C3" stroke-width="3"/>' +
        '<path d="M56 53V75M56 64L72 53M62 60L73 75" stroke="#0F172A" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/></svg>'
    }
  };

  /* Встроенные 3D-векторные кейсы (фоллбэк, если PNG-файл не задан) */
  var CASE_SVGS = {
    basic: '<svg viewBox="0 0 220 180" fill="none" xmlns="http://www.w3.org/2000/svg">' +
      '<rect x="74" y="18" width="72" height="18" rx="9" stroke="#38BDF8" stroke-width="6"/>' +
      '<rect x="26" y="34" width="168" height="122" rx="18" fill="#0F172A" stroke="#38BDF8" stroke-width="4"/>' +
      '<rect x="24" y="74" width="172" height="10" rx="4" fill="#06B6D4"/>' +
      '<rect x="86" y="64" width="48" height="44" rx="10" fill="#071020" stroke="#22D3EE" stroke-width="3.5"/>' +
      '<text x="110" y="92" text-anchor="middle" fill="#22D3EE" font-family="JetBrains Mono, monospace" font-weight="800" font-size="18">&lt;/&gt;</text></svg>',
    gold: '<svg viewBox="0 0 220 180" fill="none" xmlns="http://www.w3.org/2000/svg">' +
      '<rect x="74" y="18" width="72" height="18" rx="9" stroke="#FACC15" stroke-width="6"/>' +
      '<rect x="26" y="34" width="168" height="122" rx="18" fill="#451A03" stroke="#FACC15" stroke-width="5"/>' +
      '<rect x="24" y="74" width="172" height="12" rx="4" fill="#FACC15"/>' +
      '<rect x="86" y="62" width="48" height="48" rx="12" fill="#1C1917" stroke="#FEF08A" stroke-width="4"/>' +
      '<polygon points="110,70 116,82 128,86 116,90 110,102 104,90 92,86 104,82" fill="#FACC15"/></svg>',
    team: '<svg viewBox="0 0 220 180" fill="none" xmlns="http://www.w3.org/2000/svg">' +
      '<rect x="74" y="18" width="72" height="18" rx="9" stroke="#A855F7" stroke-width="6"/>' +
      '<rect x="26" y="34" width="168" height="122" rx="18" fill="#2E1065" stroke="#EC4899" stroke-width="4.5"/>' +
      '<rect x="24" y="74" width="172" height="10" rx="4" fill="#A855F7"/>' +
      '<rect x="82" y="64" width="56" height="44" rx="11" fill="#13082A" stroke="#F472B6" stroke-width="3.5"/>' +
      '<circle cx="101" cy="86" r="10" stroke="#C084FC" stroke-width="3.5"/>' +
      '<circle cx="119" cy="86" r="10" stroke="#EC4899" stroke-width="3.5"/></svg>',
    boss: '<svg viewBox="0 0 220 180" fill="none" xmlns="http://www.w3.org/2000/svg">' +
      '<path d="M62 34L78 14L110 26L142 14L158 34" stroke="#EF4444" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>' +
      '<rect x="24" y="34" width="172" height="124" rx="18" fill="#271015" stroke="#FF6B00" stroke-width="5"/>' +
      '<rect x="22" y="74" width="176" height="12" rx="4" fill="#EF4444"/>' +
      '<polygon points="110,58 134,82 110,114 86,82" fill="#18080B" stroke="#FACC15" stroke-width="4"/>' +
      '<polygon points="110,70 120,84 110,98 100,84" fill="#FF6B00"/></svg>'
  };

  /* Демо-группы из коробки */
  var DEFAULT_GROUPS = [
    {
      id: 'grp-demo-1',
      name: 'Пн 16:00 · Python Start',
      ageTag: '10-14',
      students: [
        { id: 's1', name: 'Артем', present: true },
        { id: 's2', name: 'София', present: true },
        { id: 's3', name: 'Максим', present: true },
        { id: 's4', name: 'Алиса', present: true },
        { id: 's5', name: 'Даниил', present: true },
        { id: 's6', name: 'Полина', present: true },
        { id: 's7', name: 'Тимофей', present: true },
        { id: 's8', name: 'Варвара', present: true },
        { id: 's9', name: 'Егор', present: true },
        { id: 's10', name: 'Милана', present: true }
      ]
    },
    {
      id: 'grp-demo-2',
      name: 'Ср 15:00 · Scratch Юниор',
      ageTag: '6-9',
      students: [
        { id: 's11', name: 'Лев', present: true },
        { id: 's12', name: 'Кира', present: true },
        { id: 's13', name: 'Матвей', present: true },
        { id: 's14', name: 'Ева', present: true },
        { id: 's15', name: 'Роман', present: true },
        { id: 's16', name: 'Арина', present: true },
        { id: 's17', name: 'Илья', present: true },
        { id: 's18', name: 'Вероника', present: true }
      ]
    }
  ];

  /* 4 кейса: строгая пирамида редкостей (сумма весов = 100), гарантированные кибероны только в MYTHIC и LEGENDARY */
  var DEFAULT_CASES = [
    {
      id: 'basic',
      name: 'Базовый кейс',
      shortName: 'Базовый',
      badge: 'УРОК',
      description: 'За активность, аккуратный код и помощь группе на занятии',
      accent: '#06B6D4',
      svgKey: 'basic',
      imageUrl: 'assets/cases/case-basic.png',
      items: [
        /* COMMON: 62% */
        { id: 'b-c1', title: 'Реролл', description: 'Мгновенное повторное открытие этого кейса', rarity: 'COMMON', weight: 13, kiberons: 0, iconKey: 'reroll', image: 'assets/drops/reroll.png' },
        { id: 'b-c2', title: 'Свой ник на Арене', description: 'Вписываешь себе любое игровое прозвище в барабан и LIVE-ленту на урок', rarity: 'COMMON', weight: 13, kiberons: 0, iconKey: 'nick', image: 'assets/drops/nick.png' },
        { id: 'b-c3', title: 'Арт на проектор', description: 'Выбираешь фон или мем на заставку на перемене (с одобрения тьютора)', rarity: 'COMMON', weight: 12, kiberons: 0, iconKey: 'nick', image: 'assets/drops/nick.png' },
        { id: 'b-c4', title: 'Первым на перемену', description: 'Выходишь на перерыв на минуту раньше остальных', rarity: 'COMMON', weight: 12, kiberons: 0, iconKey: 'break-first', image: 'assets/drops/break-first.png' },
        { id: 'b-c5', title: 'Право на пересадку', description: 'Можно пересесть на любое свободное место или поближе к другу', rarity: 'COMMON', weight: 12, kiberons: 0, iconKey: 'chair', image: 'assets/drops/chair.png' },
        /* RARE: 27% */
        { id: 'b-r1', title: 'Дуэль на КНБ', description: 'Раунд с тьютором в Камень-ножницы-бумага: победа +5 киберонов, проигрыш - ничего', rarity: 'RARE', weight: 6, kiberons: 0, iconKey: 'rps', image: 'assets/drops/rps.png' },
        { id: 'b-r2', title: 'Попить чай на перемене', description: 'Идешь пить чай на перерыве', rarity: 'RARE', weight: 6, kiberons: 0, iconKey: 'tea', image: 'assets/drops/tea.png' },
        { id: 'b-r3', title: 'DJ на перемене', description: 'Выбираешь трек на колонку на перерыве', rarity: 'RARE', weight: 5, kiberons: 0, iconKey: 'music', image: 'assets/drops/music.png' },
        { id: 'b-r4', title: 'Подарок другу', description: 'Выбираешь любого ученика - он бесплатно крутит Базовый кейс', rarity: 'RARE', weight: 5, kiberons: 0, iconKey: 'gift', image: 'assets/drops/gift.png' },
        { id: 'b-r5', title: 'Трон тьютора', description: 'Сидишь в кресле преподавателя на перемене или разминке', rarity: 'RARE', weight: 5, kiberons: 0, iconKey: 'chair', image: 'assets/drops/chair.png' },
        /* EPIC: 8% */
        { id: 'b-e1', title: 'Дополнительная пачка печенек', description: 'Забираешь экстра-пачку печенек на перемене', rarity: 'EPIC', weight: 2.0, kiberons: 0, iconKey: 'cookies', image: 'assets/drops/cookies.png' },
        { id: 'b-e2', title: 'Повелитель Арены', description: 'Жмешь запуск барабана и кейсов за весь класс до конца урока', rarity: 'EPIC', weight: 2.0, kiberons: 0, iconKey: 'crown', image: 'assets/drops/crown.png' },
        { id: 'b-e3', title: 'Апгрейд кейса', description: 'Вместо приза сразу открываешь кейс на уровень выше', rarity: 'EPIC', weight: 2.0, kiberons: 0, iconKey: 'reroll', image: 'assets/drops/reroll.png' },
        { id: 'b-e4', title: '+5 минут свободного времени', description: 'Личные 5 минут игры в конце урока', rarity: 'EPIC', weight: 2.0, kiberons: 0, iconKey: 'time-free', image: 'assets/drops/time-free.png' },
        /* MYTHIC: 2.2% */
        { id: 'b-m1', title: '+5 киберонов', description: 'Редкая валютная награда Кибербанка', rarity: 'MYTHIC', weight: 1.2, kiberons: 5, iconKey: 'kiberon-5', image: 'assets/drops/kiberon-5.png' },
        { id: 'b-m2', title: '+5 минут свободного времени всей группе', description: 'Весь класс получает +5 минут отдыха в конце урока', rarity: 'MYTHIC', weight: 1.0, kiberons: 0, iconKey: 'time-free', image: 'assets/drops/time-free.png' },
        /* LEGENDARY: 0.8% */
        { id: 'b-l1', title: 'Джекпот +10 киберонов', description: 'Главный валютный приз Базового кейса', rarity: 'LEGENDARY', weight: 0.3, kiberons: 10, iconKey: 'kiberon-10', image: 'assets/drops/kiberon-10.png' },
        { id: 'b-l2', title: 'Выбор финальной активности', description: 'Последние 10 минут вся группа играет во что выберешь', rarity: 'LEGENDARY', weight: 0.2, kiberons: 0, iconKey: 'crown', image: 'assets/drops/crown.png' },
        { id: 'b-l3', title: 'Играть все занятие', description: 'Ультра-редкий дроп: свободная игра на весь урок', rarity: 'LEGENDARY', weight: 0.3, kiberons: 0, iconKey: 'play-all-day', image: 'assets/drops/play-all-day.png' }
      ]
    },
    {
      id: 'gold',
      name: 'Золотой кейс',
      shortName: 'Золотой',
      badge: 'БОНУС',
      description: 'За доп-задание, сложную фичу или лучший результат на уроке',
      accent: '#F59E0B',
      svgKey: 'gold',
      imageUrl: 'assets/cases/case-gold.png',
      items: [
        /* COMMON: 52% */
        { id: 'g-c1', title: 'Реролл', description: 'Мгновенное повторное открытие этого кейса', rarity: 'COMMON', weight: 11, kiberons: 0, iconKey: 'reroll', image: 'assets/drops/reroll.png' },
        { id: 'g-c2', title: 'Свой ник на Арене', description: 'Вписываешь себе любое игровое прозвище в барабан и LIVE-ленту на урок', rarity: 'COMMON', weight: 11, kiberons: 0, iconKey: 'nick', image: 'assets/drops/nick.png' },
        { id: 'g-c3', title: 'Арт на проектор', description: 'Выбираешь фон или мем на заставку на перемене (с одобрения тьютора)', rarity: 'COMMON', weight: 10, kiberons: 0, iconKey: 'nick', image: 'assets/drops/nick.png' },
        { id: 'g-c4', title: 'Первым на перемену', description: 'Выходишь на перерыв на минуту раньше остальных', rarity: 'COMMON', weight: 10, kiberons: 0, iconKey: 'break-first', image: 'assets/drops/break-first.png' },
        { id: 'g-c5', title: 'Право на пересадку', description: 'Можно пересесть на любое свободное место или поближе к другу', rarity: 'COMMON', weight: 10, kiberons: 0, iconKey: 'chair', image: 'assets/drops/chair.png' },
        /* RARE: 31% */
        { id: 'g-r1', title: 'Дуэль на КНБ', description: 'Раунд с тьютором в Камень-ножницы-бумага: победа +5 киберонов, проигрыш - ничего', rarity: 'RARE', weight: 7, kiberons: 0, iconKey: 'rps', image: 'assets/drops/rps.png' },
        { id: 'g-r2', title: 'Попить чай на перемене', description: 'Идешь пить чай на перерыве', rarity: 'RARE', weight: 6, kiberons: 0, iconKey: 'tea', image: 'assets/drops/tea.png' },
        { id: 'g-r3', title: 'DJ на перемене', description: 'Выбираешь трек на колонку на перерыве', rarity: 'RARE', weight: 6, kiberons: 0, iconKey: 'music', image: 'assets/drops/music.png' },
        { id: 'g-r4', title: 'Подарок другу', description: 'Выбираешь любого ученика - он бесплатно крутит Базовый кейс', rarity: 'RARE', weight: 6, kiberons: 0, iconKey: 'gift', image: 'assets/drops/gift.png' },
        { id: 'g-r5', title: 'Трон тьютора', description: 'Сидишь в кресле преподавателя на перемене или разминке', rarity: 'RARE', weight: 6, kiberons: 0, iconKey: 'chair', image: 'assets/drops/chair.png' },
        /* EPIC: 12% */
        { id: 'g-e1', title: 'Дополнительная пачка печенек', description: 'Забираешь экстра-пачку печенек на перемене', rarity: 'EPIC', weight: 3.0, kiberons: 0, iconKey: 'cookies', image: 'assets/drops/cookies.png' },
        { id: 'g-e2', title: 'Повелитель Арены', description: 'Жмешь запуск барабана и кейсов за весь класс до конца урока', rarity: 'EPIC', weight: 3.0, kiberons: 0, iconKey: 'crown', image: 'assets/drops/crown.png' },
        { id: 'g-e3', title: 'Апгрейд кейса', description: 'Вместо приза сразу открываешь Босс-кейс', rarity: 'EPIC', weight: 3.0, kiberons: 0, iconKey: 'reroll', image: 'assets/drops/reroll.png' },
        { id: 'g-e4', title: '+5 минут свободного времени', description: 'Личные 5 минут игры в конце урока', rarity: 'EPIC', weight: 3.0, kiberons: 0, iconKey: 'time-free', image: 'assets/drops/time-free.png' },
        /* MYTHIC: 3.8% */
        { id: 'g-m1', title: '+10 киберонов', description: 'Ценная валютная награда Золотого кейса', rarity: 'MYTHIC', weight: 2.0, kiberons: 10, iconKey: 'kiberon-10', image: 'assets/drops/kiberon-10.png' },
        { id: 'g-m2', title: '+5 минут свободного времени всей группе', description: 'Весь класс получает +5 минут отдыха в конце урока', rarity: 'MYTHIC', weight: 1.8, kiberons: 0, iconKey: 'time-free', image: 'assets/drops/time-free.png' },
        /* LEGENDARY: 1.2% */
        { id: 'g-l1', title: 'Джекпот +20 киберонов', description: 'Главный валютный приз Золотого кейса', rarity: 'LEGENDARY', weight: 0.5, kiberons: 20, iconKey: 'kiberon-20', image: 'assets/drops/kiberon-20.png' },
        { id: 'g-l2', title: 'Выбор финальной активности', description: 'Последние 10 минут вся группа играет во что выберешь', rarity: 'LEGENDARY', weight: 0.3, kiberons: 0, iconKey: 'crown', image: 'assets/drops/crown.png' },
        { id: 'g-l3', title: 'Играть все занятие', description: 'Ультра-редкий дроп: свободная игра на весь урок', rarity: 'LEGENDARY', weight: 0.4, kiberons: 0, iconKey: 'play-all-day', image: 'assets/drops/play-all-day.png' }
      ]
    },
    {
      id: 'team',
      name: 'Командный кейс',
      shortName: 'Командный',
      badge: 'КОМАНДА',
      description: 'Награда для победителей командного баттла или парного спринта',
      accent: '#A855F7',
      svgKey: 'team',
      imageUrl: 'assets/cases/case-team.png',
      items: [
        /* COMMON: 52% */
        { id: 't-c1', title: 'Реролл', description: 'Мгновенное повторное открытие этого кейса для команды', rarity: 'COMMON', weight: 18, kiberons: 0, iconKey: 'reroll', image: 'assets/drops/reroll.png' },
        { id: 't-c2', title: 'Арт на проектор', description: 'Команда выбирает фон или мем на заставку на перемене (с одобрения тьютора)', rarity: 'COMMON', weight: 17, kiberons: 0, iconKey: 'nick', image: 'assets/drops/nick.png' },
        { id: 't-c3', title: 'Первым на перемену', description: 'Команда выходит на перерыв на минуту раньше остальных', rarity: 'COMMON', weight: 17, kiberons: 0, iconKey: 'break-first', image: 'assets/drops/break-first.png' },
        /* RARE: 32% */
        { id: 't-r1', title: 'Дуэль на КНБ', description: 'Раунд с тьютором в Камень-ножницы-бумага: победа +5 киберонов, проигрыш - ничего', rarity: 'RARE', weight: 11, kiberons: 0, iconKey: 'rps', image: 'assets/drops/rps.png' },
        { id: 't-r2', title: 'Попить чай на перемене', description: 'Команда идет пить чай на перерыве', rarity: 'RARE', weight: 11, kiberons: 0, iconKey: 'tea', image: 'assets/drops/tea.png' },
        { id: 't-r3', title: 'DJ на перемене', description: 'Команда выбирает трек на колонку на перерыве', rarity: 'RARE', weight: 10, kiberons: 0, iconKey: 'music', image: 'assets/drops/music.png' },
        /* EPIC: 11% */
        { id: 't-e1', title: 'Дополнительная пачка печенек', description: 'Забираете экстра-пачку печенек на перемене', rarity: 'EPIC', weight: 5.5, kiberons: 0, iconKey: 'cookies', image: 'assets/drops/cookies.png' },
        { id: 't-e2', title: 'Повелитель Арены', description: 'Команда жмет запуск барабана и кейсов за весь класс до конца урока', rarity: 'EPIC', weight: 5.5, kiberons: 0, iconKey: 'crown', image: 'assets/drops/crown.png' },
        /* MYTHIC: 3.8% */
        { id: 't-m1', title: '+25 киберонов команде', description: 'Крупный командный банк киберонов', rarity: 'MYTHIC', weight: 2.0, kiberons: 25, iconKey: 'kiberon-20', image: 'assets/drops/kiberon-20.png' },
        { id: 't-m2', title: '+5 минут свободного времени всей группе', description: 'Весь класс получает +5 минут отдыха в конце урока', rarity: 'MYTHIC', weight: 1.8, kiberons: 0, iconKey: 'time-free', image: 'assets/drops/time-free.png' },
        /* LEGENDARY: 1.2% */
        { id: 't-l1', title: 'Джекпот +50 киберонов команде', description: 'Легендарный командный джекпот Кибербанка', rarity: 'LEGENDARY', weight: 0.55, kiberons: 50, iconKey: 'kiberon-50', image: 'assets/drops/kiberon-50.png' },
        { id: 't-l2', title: 'Выбор финальной активности', description: 'Последние 10 минут вся группа играет во что выберет команда', rarity: 'LEGENDARY', weight: 0.35, kiberons: 0, iconKey: 'crown', image: 'assets/drops/crown.png' },
        { id: 't-l3', title: 'Играть все занятие', description: 'Ультра-редкий дроп: свободная игра на весь урок', rarity: 'LEGENDARY', weight: 0.3, kiberons: 0, iconKey: 'play-all-day', image: 'assets/drops/play-all-day.png' }
      ]
    },
    {
      id: 'boss',
      name: 'Босс-кейс',
      shortName: 'Босс-кейс',
      badge: 'БОСС',
      description: 'Финал модуля, завершение главного проекта или победа в турнире',
      accent: '#EF4444',
      svgKey: 'boss',
      imageUrl: 'assets/cases/case-boss.png',
      items: [
        /* COMMON: 44% */
        { id: 'bs-c1', title: 'Реролл', description: 'Мгновенное повторное открытие Босс-кейса', rarity: 'COMMON', weight: 9, kiberons: 0, iconKey: 'reroll', image: 'assets/drops/reroll.png' },
        { id: 'bs-c2', title: 'Свой ник на Арене', description: 'Вписываешь себе любое игровое прозвище в барабан и LIVE-ленту на урок', rarity: 'COMMON', weight: 9, kiberons: 0, iconKey: 'nick', image: 'assets/drops/nick.png' },
        { id: 'bs-c3', title: 'Арт на проектор', description: 'Выбираешь фон или мем на заставку на перемене (с одобрения тьютора)', rarity: 'COMMON', weight: 9, kiberons: 0, iconKey: 'nick', image: 'assets/drops/nick.png' },
        { id: 'bs-c4', title: 'Первым на перемену', description: 'Выходишь на перерыв на минуту раньше остальных', rarity: 'COMMON', weight: 9, kiberons: 0, iconKey: 'break-first', image: 'assets/drops/break-first.png' },
        { id: 'bs-c5', title: 'Право на пересадку', description: 'Можно пересесть на любое свободное место или поближе к другу', rarity: 'COMMON', weight: 8, kiberons: 0, iconKey: 'chair', image: 'assets/drops/chair.png' },
        /* RARE: 34% */
        { id: 'bs-r1', title: 'Дуэль на КНБ', description: 'Раунд с тьютором в Камень-ножницы-бумага: победа +5 киберонов, проигрыш - ничего', rarity: 'RARE', weight: 7, kiberons: 0, iconKey: 'rps', image: 'assets/drops/rps.png' },
        { id: 'bs-r2', title: 'Попить чай на перемене', description: 'Идешь пить чай на перерыве', rarity: 'RARE', weight: 7, kiberons: 0, iconKey: 'tea', image: 'assets/drops/tea.png' },
        { id: 'bs-r3', title: 'DJ на перемене', description: 'Выбираешь трек на колонку на перерыве', rarity: 'RARE', weight: 7, kiberons: 0, iconKey: 'music', image: 'assets/drops/music.png' },
        { id: 'bs-r4', title: 'Подарок другу', description: 'Выбираешь любого ученика - он бесплатно крутит Базовый кейс', rarity: 'RARE', weight: 7, kiberons: 0, iconKey: 'gift', image: 'assets/drops/gift.png' },
        { id: 'bs-r5', title: 'Трон тьютора', description: 'Сидишь в кресле преподавателя на перемене или разминке', rarity: 'RARE', weight: 6, kiberons: 0, iconKey: 'chair', image: 'assets/drops/chair.png' },
        /* EPIC: 14.5% */
        { id: 'bs-e1', title: 'Дополнительная пачка печенек', description: 'Забираешь экстра-пачку печенек на перемене', rarity: 'EPIC', weight: 5.0, kiberons: 0, iconKey: 'cookies', image: 'assets/drops/cookies.png' },
        { id: 'bs-e2', title: 'Повелитель Арены', description: 'Жмешь запуск барабана и кейсов за весь класс до конца урока', rarity: 'EPIC', weight: 5.0, kiberons: 0, iconKey: 'crown', image: 'assets/drops/crown.png' },
        { id: 'bs-e3', title: '+5 минут свободного времени', description: 'Личные 5 минут игры в конце урока', rarity: 'EPIC', weight: 4.5, kiberons: 0, iconKey: 'time-free', image: 'assets/drops/time-free.png' },
        /* MYTHIC: 5.5% */
        { id: 'bs-m1', title: '+50 киберонов', description: 'Мощный валютный дроп Босс-кейса', rarity: 'MYTHIC', weight: 3.0, kiberons: 50, iconKey: 'kiberon-50', image: 'assets/drops/kiberon-50.png' },
        { id: 'bs-m2', title: '+5 минут свободного времени всей группе', description: 'Весь класс получает +5 минут отдыха в конце урока', rarity: 'MYTHIC', weight: 2.5, kiberons: 0, iconKey: 'time-free', image: 'assets/drops/time-free.png' },
        /* LEGENDARY: 2.0% */
        { id: 'bs-l1', title: 'Джекпот +100 киберонов', description: 'Абсолютный главный куш KiberБАЗА | Арена', rarity: 'LEGENDARY', weight: 0.9, kiberons: 100, iconKey: 'kiberon-100', image: 'assets/drops/kiberon-100.png' },
        { id: 'bs-l2', title: 'Выбор финальной активности', description: 'Последние 10 минут вся группа играет во что выберешь', rarity: 'LEGENDARY', weight: 0.6, kiberons: 0, iconKey: 'crown', image: 'assets/drops/crown.png' },
        { id: 'bs-l3', title: 'Играть все занятие', description: 'Ультра-редкий дроп: свободная игра на весь урок', rarity: 'LEGENDARY', weight: 0.5, kiberons: 0, iconKey: 'play-all-day', image: 'assets/drops/play-all-day.png' }
      ]
    }
  ];

  /* IT-названия и цвета команд для вкладки Сражения */
  var TEAM_THEMES = [
    { name: 'Кибер-Лисы', color: '#FF6B00', tag: 'FOX' },
    { name: 'Байт-Ниндзя', color: '#06B6D4', tag: 'BYTE' },
    { name: 'Пиксель-Тигры', color: '#FACC15', tag: 'PXL' },
    { name: 'Квантовые Еноты', color: '#A855F7', tag: 'QNT' },
    { name: 'Код-Драконы', color: '#EF4444', tag: 'DRG' },
    { name: 'Неон-Панды', color: '#EC4899', tag: 'NEO' },
    { name: 'Глитч-Волки', color: '#3B82F6', tag: 'GLT' },
    { name: 'Турбо-Совы', color: '#10B981', tag: 'OWL' }
  ];

  /* 24 игровых контракта (чистые школьные IT-миссии с таймером) */
  var CHALLENGES = [
    /* Разминка */
    {
      id: 'ch-1',
      category: 'warmup',
      categoryLabel: 'Разминка',
      age: '6-9',
      minutes: 3,
      title: 'Робот на пульте',
      description: 'Один ученик изображает робота, а класс диктует точные команды: шаг вперед, поворот направо, взять предмет. Ошибаться в команде нельзя!',
      reward: 'Базовый кейс группе'
    },
    {
      id: 'ch-2',
      category: 'warmup',
      categoryLabel: 'Разминка',
      age: '6-9',
      minutes: 1,
      title: 'Охота за горячей клавишей',
      description: 'Тьютор называет действие (копировать, вставить, отменить), а группа хором отвечает комбинацию клавиш на скорость.',
      reward: 'Базовый кейс лучшему'
    },
    {
      id: 'ch-3',
      category: 'warmup',
      categoryLabel: 'Разминка',
      age: '10-14',
      minutes: 3,
      title: 'Алгоритм за 60 секунд',
      description: 'Опиши алгоритм приготовления бутерброда или сборов в школу так, чтобы в нем были условие if/else и один цикл while.',
      reward: 'Базовый кейс'
    },
    {
      id: 'ch-4',
      category: 'warmup',
      categoryLabel: 'Разминка',
      age: '10-14',
      minutes: 3,
      title: 'Дебаг-блиц',
      description: 'Найди 3 типичные ошибки в коде на доске быстрее всех и объясни классу, почему программа не запускалась.',
      reward: 'Золотой кейс'
    },
    {
      id: 'ch-5',
      category: 'warmup',
      categoryLabel: 'Разминка',
      age: '6-9',
      minutes: 3,
      title: 'Шифр из эмодзи',
      description: 'Загадай известную игру или мультик с помощью 3 символов на доске, а класс должен расшифровать идею за минуту.',
      reward: 'Базовый кейс'
    },
    {
      id: 'ch-6',
      category: 'warmup',
      categoryLabel: 'Разминка',
      age: '10-14',
      minutes: 3,
      title: 'Слепая печать: спринт',
      description: 'Набери строчку кода или фразу урока максимально аккуратно без единого Backspace. Кто справится чище всех?',
      reward: 'Золотой кейс победителю'
    },

    /* Идея проекта */
    {
      id: 'ch-7',
      category: 'idea',
      categoryLabel: 'Идея проекта',
      age: '6-9',
      minutes: 5,
      title: 'Секретный уровень',
      description: 'Придумай и добавь в свой проект скрытый бонус или секретную дверь, которую найдет только самый внимательный игрок.',
      reward: 'Золотой кейс'
    },
    {
      id: 'ch-8',
      category: 'idea',
      categoryLabel: 'Идея проекта',
      age: '6-9',
      minutes: 5,
      title: 'Новый супер-персонаж',
      description: 'Создай необычного помощника для главного героя и дай ему 1 уникальную способность или звуковой эффект.',
      reward: 'Базовый кейс'
    },
    {
      id: 'ch-9',
      category: 'idea',
      categoryLabel: 'Идея проекта',
      age: '10-14',
      minutes: 5,
      title: 'Питч за 60 секунд',
      description: 'Расскажи про свою идею за минуту: для кого твой проект, какая главная фишка и что ты улучшишь к следующему уроку.',
      reward: 'Золотой кейс'
    },
    {
      id: 'ch-10',
      category: 'idea',
      categoryLabel: 'Идея проекта',
      age: '10-14',
      minutes: 5,
      title: 'Пасхалка от разработчика',
      description: 'Спрячь в интерфейсе или игре пасхалку, которая активируется необычным кликом, кодом или секретной клавишей.',
      reward: 'Золотой кейс'
    },
    {
      id: 'ch-11',
      category: 'idea',
      categoryLabel: 'Идея проекта',
      age: '6-9',
      minutes: 5,
      title: 'Босс в финале',
      description: 'Придумай финального босса для своей игры: как он двигается, сколько у него жизней и как его победить смекалкой.',
      reward: 'Золотой кейс'
    },
    {
      id: 'ch-12',
      category: 'idea',
      categoryLabel: 'Идея проекта',
      age: '10-14',
      minutes: 5,
      title: 'Режим сложности PRO',
      description: 'Добавь переключатель сложности или ускорение геймплея, чтобы игра становилась интереснее каждые 15 секунд.',
      reward: 'Босс-кейс за лучший проект'
    },

    /* Бонус-задача */
    {
      id: 'ch-13',
      category: 'bonus',
      categoryLabel: 'Бонус-задача',
      age: '6-9',
      minutes: 3,
      title: 'Озвучка сцены',
      description: 'Добавь минимум 2 подходящих звука в свой проект: на старт действия и на победу, чтобы сцена ожила.',
      reward: 'Базовый кейс'
    },
    {
      id: 'ch-14',
      category: 'bonus',
      categoryLabel: 'Бонус-задача',
      age: '6-9',
      minutes: 5,
      title: 'Счетчик рекордов',
      description: 'Сделай так, чтобы проект считал очки игрока и ярко поздравлял его при наборе нужной суммы.',
      reward: 'Золотой кейс'
    },
    {
      id: 'ch-15',
      category: 'bonus',
      categoryLabel: 'Бонус-задача',
      age: '10-14',
      minutes: 5,
      title: 'Чистый рефакторинг',
      description: 'Наведи порядок в коде или блоках: дай понятные имена переменным и убери повторяющиеся куски в функцию.',
      reward: 'Золотой кейс'
    },
    {
      id: 'ch-16',
      category: 'bonus',
      categoryLabel: 'Бонус-задача',
      age: '10-14',
      minutes: 5,
      title: 'Тестировщик соседа',
      description: 'Поменяйся местами с напарником на 3 минуты, протестируй его проект и предложи 1 классное улучшение без критики.',
      reward: 'Командный кейс паре'
    },
    {
      id: 'ch-17',
      category: 'bonus',
      categoryLabel: 'Бонус-задача',
      age: '6-9',
      minutes: 3,
      title: 'Анимация победы',
      description: 'Сделай яркий победный эффект: смену цвета, вращение, салют или победный танец героя.',
      reward: 'Базовый кейс'
    },
    {
      id: 'ch-18',
      category: 'bonus',
      categoryLabel: 'Бонус-задача',
      age: '10-14',
      minutes: 5,
      title: 'Проверка на прочность',
      description: 'Сделай так, чтобы твой проект не ломался, даже если пользователь нажмет все кнопки подряд или введет пустую строку.',
      reward: 'Золотой кейс'
    },

    /* Квиз */
    {
      id: 'ch-19',
      category: 'quiz',
      categoryLabel: 'Квиз',
      age: '6-9',
      minutes: 1,
      title: 'Правда или баг?',
      description: 'Тьютор называет 3 факта о компьютерах и играх. Поднимите руку, если это правда, и сложите крестик руками, если это баг!',
      reward: 'Базовый кейс за 3/3'
    },
    {
      id: 'ch-20',
      category: 'quiz',
      categoryLabel: 'Квиз',
      age: '6-9',
      minutes: 3,
      title: 'Угадай IT-профессию',
      description: 'Опиши профессию (геймдизайнер, 3D-художник, программист, тестировщик) через 3 глагола, не называя само слово.',
      reward: 'Базовый кейс'
    },
    {
      id: 'ch-21',
      category: 'quiz',
      categoryLabel: 'Квиз',
      age: '10-14',
      minutes: 1,
      title: 'Блиц по кибербезопасности',
      description: 'Назови за 60 секунд 4 правила надежного пароля и 2 признака фишинговой ссылки, по которой нельзя кликать.',
      reward: 'Золотой кейс'
    },
    {
      id: 'ch-22',
      category: 'quiz',
      categoryLabel: 'Квиз',
      age: '10-14',
      minutes: 3,
      title: 'Двоичный код-баттл',
      description: 'Переведи число возраста или номер месяца в двоичную систему (нули и единицы) быстрее всех на доске!',
      reward: 'Золотой кейс'
    },
    {
      id: 'ch-23',
      category: 'quiz',
      categoryLabel: 'Квиз',
      age: '6-9',
      minutes: 1,
      title: 'Собери компьютер по памяти',
      description: 'Назови 5 главных деталей компьютера и объясни за минуту, за что отвечает процессор и оперативная память.',
      reward: 'Базовый кейс'
    },
    {
      id: 'ch-24',
      category: 'quiz',
      categoryLabel: 'Квиз',
      age: '10-14',
      minutes: 3,
      title: 'Объясни другу за 30 секунд',
      description: 'Объясни простыми словами, что такое переменная, массив или API так, чтобы понял даже ученик младшей группы.',
      reward: 'Золотой кейс'
    }
  ];

  /* Встроенный SVG-логотип KiberБАЗА */
  var DEFAULT_LOGO_SVG =
    '<svg class="brand-svg-fallback" viewBox="0 0 240 44" fill="none" xmlns="http://www.w3.org/2000/svg">' +
    '<g transform="translate(2, 4)">' +
    '<path d="M18 2L34 10L18 18L2 10L18 2Z" fill="#06B6D4"/>' +
    '<path d="M2 15L18 23L34 15V21L18 29L2 21V15Z" fill="#0891B2"/>' +
    '<path d="M2 24L18 32L34 24V29L18 37L2 29V24Z" fill="#22D3EE"/>' +
    '<text x="18" y="13" text-anchor="middle" fill="#050A10" font-family="JetBrains Mono, monospace" font-weight="800" font-size="8.5">&lt;/&gt;</text>' +
    '</g>' +
    '<text x="44" y="29" fill="#F8FAFC" font-family="Onest, system-ui, sans-serif" font-weight="800" font-size="18">Kiber</text>' +
    '<text x="93" y="29" fill="#06B6D4" font-family="Onest, system-ui, sans-serif" font-weight="900" font-size="18">БАЗА</text>' +
    '<text x="148" y="29" fill="#334155" font-family="Onest, system-ui, sans-serif" font-weight="700" font-size="18">|</text>' +
    '<text x="160" y="29" fill="#FACC15" font-family="Onest, system-ui, sans-serif" font-weight="900" font-size="18">АРЕНА</text>' +
    '</svg>';

  var failedImages = {};

  function escapeAttr(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/"/g, '&quot;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  /* Глобальный обработчик фоллбэка отсутствующего PNG на встроенный SVG */
  window.KiberArena.handleAssetError = function (imgEl) {
    if (!imgEl) return;
    var src = imgEl.getAttribute('data-src-key') || imgEl.getAttribute('src') || '';
    if (src) failedImages[src] = true;
    var kind = imgEl.getAttribute('data-fallback-kind');
    var key = imgEl.getAttribute('data-fallback-key');
    var wrap = imgEl.parentNode;
    if (!wrap) return;
    var svg = '';
    if (kind === 'case') {
      svg = CASE_SVGS[key] || CASE_SVGS.basic;
    } else if (kind === 'logo') {
      svg = DEFAULT_LOGO_SVG;
    } else {
      var iconObj = DROP_ICONS[key] || DROP_ICONS.reroll;
      svg = iconObj ? iconObj.svg : '';
    }
    if (svg) {
      var span = document.createElement('span');
      span.className = 'asset-svg-wrap' + (imgEl.classList.contains('is-banknote') ? ' is-banknote' : '');
      span.innerHTML = svg;
      wrap.replaceChild(span, imgEl);
    }
  };

  function isBanknoteImage(url, entry) {
    if (entry && entry.isBanknote) return true;
    return /kiberon-(5|10|20|50|100)\.png$/i.test(String(url || ''));
  }

  /* Рендер визуала дропа (поддерживает item.image + автоматический фоллбэк на SVG через onerror) */
  function renderDropVisual(iconKey, altText, customImage, lazy) {
    var key = DROP_ICONS[iconKey] ? iconKey : 'reroll';
    var entry = DROP_ICONS[key];
    var imgUrl = String(customImage || (entry && entry.imageUrl) || '').trim();
    var extraCls = isBanknoteImage(imgUrl, entry) ? ' is-banknote' : '';
    if (imgUrl && !failedImages[imgUrl]) {
      return '<img class="asset-img' + extraCls + '" src="' + escapeAttr(imgUrl) +
        '" data-src-key="' + escapeAttr(imgUrl) +
        '" data-fallback-kind="drop" data-fallback-key="' + escapeAttr(key) +
        '" alt="' + escapeAttr(altText || entry.label) +
        '" decoding="async"' + (lazy ? ' loading="lazy"' : '') + ' onerror="window.KiberArena.handleAssetError(this)">';
    }
    return '<span class="asset-svg-wrap' + extraCls + '">' + entry.svg + '</span>';
  }

  /* Рендер визуала кейса (PNG из imageUrl + мгновенный фоллбэк на SVG) */
  function renderCaseVisual(caseObj, lazy) {
    var svgKey = (caseObj && CASE_SVGS[caseObj.svgKey]) ? caseObj.svgKey : 'basic';
    var url = caseObj && caseObj.imageUrl ? String(caseObj.imageUrl).trim() : '';
    if (url && !failedImages[url]) {
      return '<img class="case-asset-img" src="' + escapeAttr(url) +
        '" data-src-key="' + escapeAttr(url) +
        '" data-fallback-kind="case" data-fallback-key="' + escapeAttr(svgKey) +
        '" alt="' + escapeAttr(caseObj.name || 'Кейс') +
        '" decoding="async"' + (lazy ? ' loading="lazy"' : '') + ' onerror="window.KiberArena.handleAssetError(this)">';
    }
    return '<span class="asset-svg-wrap case-svg-wrap">' + CASE_SVGS[svgKey] + '</span>';
  }

  window.KiberArena.PRESETS = {
    PRESETS_VERSION: PRESETS_VERSION,
    DROP_ICONS: DROP_ICONS,
    CASE_SVGS: CASE_SVGS,
    DEFAULT_GROUPS: DEFAULT_GROUPS,
    DEFAULT_CASES: DEFAULT_CASES,
    TEAM_THEMES: TEAM_THEMES,
    CHALLENGES: CHALLENGES,
    DEFAULT_LOGO_SVG: DEFAULT_LOGO_SVG,
    renderDropVisual: renderDropVisual,
    renderCaseVisual: renderCaseVisual
  };
})();
