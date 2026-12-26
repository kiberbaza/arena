/* Словари ru/en - LDNOOBW, naughty-words 1.2.0, CC BY 4.0.
   https://github.com/LDNOOBW/List-of-Dirty-Naughty-Obscene-and-Otherwise-Bad-Words
   https://creativecommons.org/licenses/by/4.0/ */
(function () {
  'use strict';
  var FUNNY_REPLACEMENTS = Object.freeze([
    'Пирожок', 'Пельмешка', 'Капибара', 'Огурчик', 'Бублик', 'Пончик', 'Енотик', 'Блинчик',
    'Сырник', 'Карасик', 'Батончик', 'Тюлень', 'Вареник', 'Пушистик', 'Бобер', 'Котлетка',
    'Мармелад', 'Чебурек', 'Жабка', 'Пряник', 'Барсук', 'Кекс', 'Суслик', 'Пингвин',
    'Колобок', 'Зефирка', 'Лисичка', 'Ежик', 'Уточка', 'Бананчик', 'Клубничка', 'Картошка',
    'Котик-кодер', 'Хомяк-хакер', 'Панда', 'Сова', 'Пиксель', 'Лапка', 'Чайник', 'Коржик'
  ]);
  var SAFE_WHITELIST = new Set(FUNNY_REPLACEMENTS.concat([
    'Рома', 'Артем', 'Глеб', 'Антон', 'Семен', 'Алиса', 'Костя', 'Кирилл', 'Максим',
    'Даня', 'Ваня', 'Саша', 'Миша', 'Леша', 'Ребенок', 'Команда', 'Космос',
    'Систематик', 'Система', 'Ассистент', 'Скипидар', 'Мандарин', 'София', 'Маша',
    'Алексей', 'Никита', 'Олег', 'Егор', 'Анастасия', 'Светлана', 'Писатель', 'Письмо',
    'Системный', 'Сисадмин', 'Класс', 'Кибербаза', 'Программирование', 'Робототехника'
  ]).map(compact));

  function replacement(seed) {
    var key = String(seed || '');
    var hash = 2166136261;
    for (var i = 0; i < key.length; i++) hash = Math.imul(hash ^ key.charCodeAt(i), 16777619);
    return FUNNY_REPLACEMENTS[(hash >>> 0) % FUNNY_REPLACEMENTS.length];
  }

  var lookalikes = { a:'а', b:'в', c:'с', e:'е', k:'к', m:'м', o:'о', p:'р', t:'т', y:'у',
    x:'х', 0:'о', 3:'з', 4:'ч', 6:'б', '@':'а', 'қ':'к', 'і':'и', 'ң':'н', 'ї':'и' };
  function compact(text) {
    return text.normalize('NFKC').toLowerCase().replace(/ё/g, 'е').replace(/[^\p{L}\p{N}@]/gu, '');
  }
  function fold(text) {
    return text.replace(/[abcekmoptyx0346@қіңї]/g, function (ch) { return lookalikes[ch]; }).replace(/(.)\1+/gu, '$1');
  }
  var roots = [
    'хуй', 'хуя', 'хуе', 'хуи', 'пизд', 'еба', 'ебл', 'ебн',
    'бляд', 'блят', 'сука', 'сучк', 'мудак', 'мудил', 'пидор', 'пидар',
    'гандон', 'шлюх', 'залуп', 'дроч', 'херн', 'наху', 'поху',
    'fuck', 'shit', 'bitch', 'dick', 'cunt', 'nigg', 'porn', 'slut', 'whore',
    'жоп', 'письк', 'писюн', 'писалк', 'писечк', 'говн', 'перд', 'какаш', 'каках', 'дрис',
    'котак', 'kotak', 'сиктим', 'сигил', 'шешен', 'щещен', 'амс', 'малбас', 'калбит',
    'далбаеб', 'долбаеб', 'долбоеб', 'хуесос', 'пиздабол', 'пиздюк', 'еблан', 'конча',
    'кончен', 'сперм', 'шмар', 'шалав', 'гондон', 'пидр', 'чмошн', 'лошар', 'уебан', 'уебок',
    'уебищ', 'сучар', 'zhop', 'govn', 'k0tak', 'qotaq', 'siktim', 'sigil', 'malbas', 'dalbaeb',
    'dolboeb', 'eblan', 'huesos', 'pidor', 'gandon', 'shlyuh', 'sheshen'
  ];
  var rootForms = new Set(roots.map(fold));
  var dictionary;
  function blocked(key) {
    if (!key || SAFE_WHITELIST.has(key)) return false;
    var normalized = fold(key);
    if (dictionary.has(key) || dictionary.has(normalized)) return true;
    for (var root of rootForms) if (normalized.includes(root)) return true;
    return /(?:^сис(?!тем|админ)|сиськ|^сра(?!вн|зу|бот)|^кибер(?:герой)$)/u.test(normalized)
      || /(?:[xh]u[iyj]|p[i1]zd|blya|suka|f[u4]ck|sh[i1]t)/.test(key);
  }

  function inappropriate(input) {
    var text = String(input || '').slice(0, 160);
    var raw = compact(text);
    if (SAFE_WHITELIST.has(raw)) return false;
    if (!dictionary) {
      dictionary = new Set();
      var words = ["bychara","byk","chernozhopyi","dolboy'eb","ebalnik","ebalo","ebalom sch'elkat","gol","mudack","opizdenet","osto'eblo","ostokhuitel'no","ot'ebis","otmudohat","otpizdit","otsosi","padlo","pedik","perdet","petuh","pidar gnoinyj","pizda","pizdato","pizdatyi","piz'det","pizdetc","pizdoi nakryt'sja","pizd'uk","piz`dyulina","podi ku'evo","poeben","po'imat' na konchik","po'iti posrat","po khuy","poluchit pizdy","pososi moyu konfetku","prissat","proebat","promudobl'adsksya pizdopro'ebina","propezdoloch","prosrat","raspeezdeyi","raspizdatyi","raz'yebuy","raz'yoba","s'ebat'sya","shalava","styervo","sukin syn","svodit posrat","svoloch","trakhat'sya","trimandoblydskiy pizdoproyob","ubl'yudok","uboy","u'ebitsche","vafl'a","vafli lovit","v pizdu","vyperdysh","vzdrochennyi","yeb vas","za'ebat","zaebis","zalupa","zalupat","zasranetc","zassat","zlo'ebuchy","бздёнок","блядки","блядовать","блядство","блядь","бугор","во пизду","встать раком","выёбываться","гандон","говно","говнюк","голый","дать пизды","дерьмо","дрочить","другой дразнится","ёбарь","ебать","ебать-копать","ебло","ебнуть","ёб твою мать","жопа","жополиз","играть на кожаной флейте","измудохать","каждый дрочит как он хочет","какая разница","как два пальца обоссать","курите мою трубку","лысого в кулаке гонять","малофья","манда","мандавошка","мент","муда","мудило","мудозвон","наебать","наебениться","наебнуться","на фиг","на хуй","на хую вертеть","на хуя","нахуячиться","невебенный","не ебет","ни за хуй собачу","ни хуя","обнаженный","обоссаться можно","один ебётся","опесдол","офигеть","охуеть","охуительно","половое сношение","секс","сиськи","спиздить","срать","ссать","траxать","ты мне ваньку не валяй","фига","хапать","хер с ней","хер с ним","хохол","хрен","хуёво","хуёвый","хуем груши околачивать","хуеплет","хуило","хуиней страдать","хуиня","хуй","хуйнуть","хуй пинать","2g1c","2 girls 1 cup","acrotomophilia","alabama hot pocket","alaskan pipeline","anal","anilingus","anus","apeshit","arsehole","ass","asshole","assmunch","auto erotic","autoerotic","babeland","baby batter","baby juice","ball gag","ball gravy","ball kicking","ball licking","ball sack","ball sucking","bangbros","bangbus","bareback","barely legal","barenaked","bastard","bastardo","bastinado","bbw","bdsm","beaner","beaners","beaver cleaver","beaver lips","beastiality","bestiality","big black","big breasts","big knockers","big tits","bimbos","birdlock","bitch","bitches","black cock","blonde action","blonde on blonde action","blowjob","blow job","blow your load","blue waffle","blumpkin","bollocks","bondage","boner","boob","boobs","booty call","brown showers","brunette action","bukkake","bulldyke","bullet vibe","bullshit","bung hole","bunghole","busty","butt","buttcheeks","butthole","camel toe","camgirl","camslut","camwhore","carpet muncher","carpetmuncher","chocolate rosebuds","cialis","circlejerk","cleveland steamer","clit","clitoris","clover clamps","clusterfuck","cock","cocks","coprolagnia","coprophilia","cornhole","coon","coons","creampie","cum","cumming","cumshot","cumshots","cunnilingus","cunt","darkie","date rape","daterape","deep throat","deepthroat","dendrophilia","dick","dildo","dingleberry","dingleberries","dirty pillows","dirty sanchez","doggie style","doggiestyle","doggy style","doggystyle","dog style","dolcett","domination","dominatrix","dommes","donkey punch","double dong","double penetration","dp action","dry hump","dvda","eat my ass","ecchi","ejaculation","erotic","erotism","escort","eunuch","fag","faggot","fecal","felch","fellatio","feltch","female squirting","femdom","figging","fingerbang","fingering","fisting","foot fetish","footjob","frotting","fuck","fuck buttons","fuckin","fucking","fucktards","fudge packer","fudgepacker","futanari","gangbang","gang bang","gay sex","genitals","giant cock","girl on","girl on top","girls gone wild","goatcx","goatse","god damn","gokkun","golden shower","goodpoop","goo girl","goregasm","grope","group sex","g-spot","guro","hand job","handjob","hard core","hardcore","hentai","homoerotic","honkey","hooker","horny","hot carl","hot chick","how to kill","how to murder","huge fat","humping","incest","intercourse","jack off","jail bait","jailbait","jelly donut","jerk off","jigaboo","jiggaboo","jiggerboo","jizz","juggs","kike","kinbaku","kinkster","kinky","knobbing","leather restraint","leather straight jacket","lemon party","livesex","lolita","lovemaking","make me come","male squirting","masturbate","masturbating","masturbation","menage a trois","milf","missionary position","mong","motherfucker","mound of venus","mr hands","muff diver","muffdiving","nambla","nawashi","negro","neonazi","nigga","nigger","nig nog","nimphomania","nipple","nipples","nsfw","nsfw images","nude","nudity","nutten","nympho","nymphomania","octopussy","omorashi","one cup two girls","one guy one jar","orgasm","orgy","paedophile","paki","panties","panty","pedobear","pedophile","pegging","penis","phone sex","piece of shit","pikey","pissing","piss pig","pisspig","playboy","pleasure chest","pole smoker","ponyplay","poof","poon","poontang","punany","poop chute","poopchute","porn","porno","pornography","prince albert piercing","pthc","pubes","pussy","queaf","queef","quim","raghead","raging boner","rape","raping","rapist","rectum","reverse cowgirl","rimjob","rimming","rosy palm","rosy palm and her 5 sisters","rusty trombone","sadism","santorum","scat","schlong","scissoring","semen","sex","sexcam","sexo","sexy","sexual","sexually","sexuality","shaved beaver","shaved pussy","shemale","shibari","shit","shitblimp","shitty","shota","shrimping","skeet","slanteye","slut","s&m","smut","snatch","snowballing","sodomize","sodomy","spastic","spic","splooge","splooge moose","spooge","spread legs","spunk","strap on","strapon","strappado","strip club","style doggy","suck","sucks","suicide girls","sultry women","swastika","swinger","tainted love","taste my","tea bagging","threesome","throating","thumbzilla","tied up","tight white","tit","tits","titties","titty","tongue in a","topless","tosser","towelhead","tranny","tribadism","tub girl","tubgirl","tushy","twat","twink","twinkie","two girls one cup","undressing","upskirt","urethra play","urophilia","vagina","venus mound","viagra","vibrator","violet wand","vorarephilia","voyeur","voyeurweb","voyuer","vulva","wank","wetback","wet dream","white power","whore","worldsex","wrapping men","wrinkled starfish","xx","xxx","yaoi","yellow showers","yiffy","zoophilia","🖕"];
      words.forEach(function (word) {
        var key = compact(word);
        if (key.length >= 3) {
          dictionary.add(key);
          dictionary.add(fold(key));
        }
      });
    }
    // Словарь, склейка разделителей, похожие буквы и повторы, корни и транслит.
    if (blocked(raw)) return true;
    var parts = text.split(/[^\p{L}\p{N}@]+/u);
    return parts.length > 1 && parts.some(function (part) { return blocked(compact(part)); });
  }

  function sanitizeDisplayName(raw, fallback, seed) {
    var text = String(raw || '').normalize('NFKC').slice(0, 100);
    var cleaned = text.replace(/[^\p{L}\p{N}\s_-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 20);
    if (!cleaned && !text.trim() && fallback !== undefined) return fallback;
    if (!compact(cleaned) || inappropriate(text) || (text !== cleaned && inappropriate(cleaned))) {
      return replacement(seed || compact(text));
    }
    return cleaned;
  }

  function firstWord(raw, seed) {
    var text = String(raw || '').trim().slice(0, 100);
    return sanitizeDisplayName(inappropriate(text) ? text : text.split(/\s+/)[0], undefined, seed);
  }

  function cleanLiveDrop(drop) {
    drop.studentName = sanitizeDisplayName(drop.studentName || drop.student_name, undefined, drop.id);
    if ('student_name' in drop) drop.student_name = drop.studentName;
    if (inappropriate(drop.itemTitle)) drop.itemTitle = 'Награда';
    if (inappropriate(drop.caseName)) drop.caseName = 'Кейс';
    return drop;
  }

  // Старые комнаты и резервные снимки очищаем только для показа.
  function cleanRoomView(data) {
    function player(p) {
      if (p.realName) p.realName = sanitizeDisplayName(p.realName);
      if (p.nickname) p.nickname = sanitizeDisplayName(p.nickname);
      if (p.shortDisplayName) p.shortDisplayName = sanitizeDisplayName(p.shortDisplayName);
      if (p.shortDisplayName && p.realName) {
        p.displayName = p.shortDisplayName === p.realName ? p.realName : p.shortDisplayName + ' (' + p.realName + ')';
      } else if (p.displayName) p.displayName = sanitizeDisplayName(p.displayName);
    }
    if (data.room) {
      data.room.tutorName = sanitizeDisplayName(data.room.tutorName, 'Тьютор');
      data.room.city = sanitizeDisplayName(data.room.city, '');
    }
    if (data.me) player(data.me);
    (data.players || []).forEach(player);
    (data.drops || data.recentDrops || data.myDrops || []).forEach(player);
    (data.summary || []).forEach(function (row) { row.name = sanitizeDisplayName(row.name); });
    var stage = data.stage || {};
    if (stage.winnerName) stage.winnerName = sanitizeDisplayName(stage.winnerName);
    if (Array.isArray(stage.poolNames)) stage.poolNames = stage.poolNames.map(function (n) { return sanitizeDisplayName(n); });
    if (Array.isArray(stage.teams)) stage.teams.forEach(function (team) {
      if (team && team.name && inappropriate(team.name)) team.name = replacement(team.name);
      if (team && Array.isArray(team.members)) team.members.forEach(function (member) {
        if (member && typeof member === 'object' && member.name) member.name = sanitizeDisplayName(member.name);
      });
    });
    return data;
  }

  var api = { sanitizeDisplayName: sanitizeDisplayName, inappropriate: inappropriate, firstWord: firstWord,
    cleanRoomView: cleanRoomView, cleanLiveDrop: cleanLiveDrop, replacement: replacement, FUNNY_REPLACEMENTS: FUNNY_REPLACEMENTS };
  window.KiberArena.Profanity = api;
})();
