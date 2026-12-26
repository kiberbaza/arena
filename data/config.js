/* KiberБАЗА | Арена - Конфигурация портала */
(function () {
  'use strict';

  window.KiberArena = window.KiberArena || {};

  window.KiberArena.CONFIG = {
    /* URL Yandex Cloud Function для общей LIVE-ленты и комнат урока.
       При пустом значении и ENABLE_LOCAL_ROOM_DEMO: true включается локальный демо-сервер комнат
       поверх localStorage + BroadcastChannel для тестирования всех ролей в одном браузере. */
    LIVE_API_URL: 'https://functions.yandexcloud.net/d4e64n65g5qolcfp2kd0',
    ROOM_API_URL: 'https://functions.yandexcloud.net/d4e64n65g5qolcfp2kd0',
    ENABLE_LOCAL_ROOM_DEMO: true,
    TUTOR_POLL_MS: 3000,
    ROOM_POLL_MS: 3750,
    HEARTBEAT_MS: 25000,
    ACTION_TIMEOUT_MS: 15000,

    /* Числовой ID счетчика Яндекс Метрики (например, '98765432').
       Подключается только при валидном числовом ID и протоколе http/https (никогда на file://). */
    METRIKA_ID: '115580233',

    /* Путь к логотипу шапки. При пустом значении или ошибке загрузки рендерится встроенный SVG-логотип KiberБАЗА. */
    LOGO_SRC: 'assets/brand/logo.png',

    /* Палитра 5 редкостей дропа (едина для LIVE-ленты, витрины, рулетки и карточек выигрыша) */
    RARITIES: {
      COMMON: {
        key: 'COMMON',
        label: 'Обычный',
        color: '#3B82F6',
        rgb: '59, 130, 246',
        rank: 1
      },
      RARE: {
        key: 'RARE',
        label: 'Редкий',
        color: '#A855F7',
        rgb: '168, 85, 247',
        rank: 2
      },
      EPIC: {
        key: 'EPIC',
        label: 'Эпик',
        color: '#EC4899',
        rgb: '236, 72, 153',
        rank: 3
      },
      MYTHIC: {
        key: 'MYTHIC',
        label: 'Мифик',
        color: '#EF4444',
        rgb: '239, 68, 68',
        rank: 4
      },
      LEGENDARY: {
        key: 'LEGENDARY',
        label: 'Легендарка',
        color: '#F59E0B',
        rgb: '245, 158, 11',
        rank: 5
      }
    },

    RARITY_ORDER: ['COMMON', 'RARE', 'EPIC', 'MYTHIC', 'LEGENDARY'],
    TOP_RARITIES: ['EPIC', 'MYTHIC', 'LEGENDARY'],

    /* Настройки LIVE-ленты и механик */
    LIVE_POLL_MS: 5000,
    LIVE_TIMEOUT_MS: 7000,
    LIVE_MAX_ITEMS: 40,
    DEFAULT_LEGENDARY_LIMIT: 1,
    ROULETTE_TOTAL_CARDS: 55,
    ROULETTE_WIN_INDEX: 44
  };
})();
