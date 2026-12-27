/* Truma · движок цифровой диагностики.
   Состояние хранится отдельно от текста переписки. Каждая реплика собственника
   разбирается на действия (ответ, поправка, просьба пояснить, встречный вопрос,
   смена цели, «не знаю», «пропустим», «я уже сказал»). Переход к следующему вопросу
   решает движок по заполненности поля, а не по наличию текста.
   Деньги, диапазоны и выручка на человека считаются программно и всегда заново
   из текущих фактов, поэтому снятая цифра исчезает из всех выводов сразу. */
(function (root) {
  "use strict";

  const VERSION = "truma-digital-2026.12.27";

  // ---------- текст ----------
  const norm = s => String(s == null ? "" : s).toLowerCase().replace(/ё/g, "е").replace(/[«»"“”]/g, "").replace(/\s+/g, " ").trim();
  const clone = o => JSON.parse(JSON.stringify(o));
  const fmt = n => new Intl.NumberFormat("ru-RU", { maximumFractionDigits: n < 10 ? 2 : 0 }).format(n).replace(/[\u202f\u00a0]/g, "\u00a0");
  const rub = n => fmt(Math.round(n)) + " ₽";
  const span = (a, b, f = fmt) => (a === b ? f(a) : f(a) + "–" + f(b));

  // ---------- числа ----------
  const WORDNUM = { "один": 1, "одна": 1, "два": 2, "две": 2, "три": 3, "четыре": 4, "пять": 5, "шесть": 6, "семь": 7, "восемь": 8, "девять": 9, "десять": 10, "пятнадцать": 15, "двадцать": 20, "тридцать": 30, "сорок": 40, "пятьдесят": 50, "сто": 100, "полтора": 1.5, "пара": 2, "пару": 2 };
  function num(raw) {
    const t = String(raw).replace(/\s/g, "").replace(",", ".");
    const v = parseFloat(t);
    return isFinite(v) ? v : null;
  }
  function scale(word) {
    if (!word) return 1;
    if (/^(тыс|тысяч|к$|k$|т$)/.test(word)) return 1e3;
    if (/^(млн|миллион|м$)/.test(word)) return 1e6;
    if (/^(млрд|миллиард)/.test(word)) return 1e9;
    return 1;
  }
  // Диапазон или число с необязательным множителем: «20», «10-15», «около 30», «40 тыс», «1,5 млн»
  function rangeIn(text, unitRe) {
    const t = norm(text);
    const re = new RegExp("(\\d[\\d\\s]*(?:[.,]\\d+)?)\\s*(?:[-–—]|до)\\s*(\\d[\\d\\s]*(?:[.,]\\d+)?)?\\s*(тыс[а-яa-z0-9_]*|млн[а-яa-z0-9_]*|млрд[а-яa-z0-9_]*|к(?:(?<![а-яa-z0-9])(?=[а-яa-z0-9])|(?<=[а-яa-z0-9])(?![а-яa-z0-9]))|т\\.)?\\s*" + (unitRe ? "(?:" + unitRe + ")" : ""), "i");
    const single = new RegExp("(\\d[\\d\\s]*(?:[.,]\\d+)?)\\s*(тыс[а-яa-z0-9_]*|млн[а-яa-z0-9_]*|млрд[а-яa-z0-9_]*|к(?:(?<![а-яa-z0-9])(?=[а-яa-z0-9])|(?<=[а-яa-z0-9])(?![а-яa-z0-9]))|т\\.)?\\s*" + (unitRe ? "(?:" + unitRe + ")" : ""), "i");
    let m = t.match(re);
    if (m && m[2]) {
      const k = scale(m[3]);
      const a = num(m[1]) * k, b = num(m[2]) * k;
      if (a != null && b != null && b >= a) return { lo: a, hi: b };
    }
    m = t.match(single);
    if (m) {
      const v = num(m[1]);
      if (v != null) return { lo: v * scale(m[2]), hi: v * scale(m[2]) };
    }
    if (unitRe) {
      const w = t.match(new RegExp("(" + Object.keys(WORDNUM).join("|") + ")\\s*(?:" + unitRe + ")"));
      if (w) return { lo: WORDNUM[w[1]], hi: WORDNUM[w[1]] };
    }
    return null;
  }
  const RUB = "₽|руб[а-яa-z0-9_]*|р\\.|р(?:(?<![а-яa-z0-9])(?=[а-яa-z0-9])|(?<=[а-яa-z0-9])(?![а-яa-z0-9]))";
  function parseRub(text) {
    const r = rangeIn(text, RUB);
    if (r) return r;
    const t = norm(text);
    if (/(тыс|млн)/.test(t)) return rangeIn(text, "");
    return null;
  }
  function parseCount(text) {
    const t = norm(text);
    const r = rangeIn(t, "раз[а-яa-z0-9_]*|случа[а-яa-z0-9_]*|шт[а-яa-z0-9_]*|заказ[а-яa-z0-9_]*|заяв[а-яa-z0-9_]*|обращен[а-яa-z0-9_]*|клиент[а-яa-z0-9_]*|сделок|сделк[а-яa-z0-9_]*|в месяц|в неделю|за месяц|за неделю") || rangeIn(t, "");
    if (!r) {
      const w = t.match(new RegExp("(?:(?<![а-яa-z0-9])(?=[а-яa-z0-9])|(?<=[а-яa-z0-9])(?![а-яa-z0-9]))(" + Object.keys(WORDNUM).join("|") + ")(?:(?<![а-яa-z0-9])(?=[а-яa-z0-9])|(?<=[а-яa-z0-9])(?![а-яa-z0-9]))"));
      if (w) return { lo: WORDNUM[w[1]], hi: WORDNUM[w[1]], per: perOf(t) };
      return null;
    }
    return { ...r, per: perOf(t) };
  }
  function perOf(t) {
    if (/(в|за) недел|еженедельно/.test(t)) return "week";
    if (/(в|за) день|ежедневно|каждый день/.test(t)) return "day";
    return "month";
  }
  const perMonth = r => {
    if (!r) return null;
    const k = r.per === "week" ? 4.3 : r.per === "day" ? 21 : 1;
    return { lo: r.lo * k, hi: r.hi * k };
  };
  function parseHours(text) {
    const t = norm(text);
    const r = rangeIn(t, "ч(?:(?<![а-яa-z0-9])(?=[а-яa-z0-9])|(?<=[а-яa-z0-9])(?![а-яa-z0-9]))|ч\\.|час[а-яa-z0-9_]*");
    if (!r) return null;
    if (/(ставк|за час|в час|руб|₽).{0,12}$/.test(t) && !/час[а-яa-z0-9_]* в (месяц|недел)/.test(t) && !/\d\s*(ч|час)/.test(t)) return null;
    return { ...r, per: perOf(t) };
  }
  function parseRate(text) {
    const t = norm(text);
    let m = t.match(/(\d[\d\s]*(?:[.,]\d+)?)\s*(?:₽|руб[а-яa-z0-9_]*|р\.?)\s*(?:\/|в|за)\s*час/);
    if (m) return { lo: num(m[1]), hi: num(m[1]) };
    m = t.match(/ставк[а-яa-z0-9_]*\s*(?:—|-|:)?\s*(?:около|примерно)?\s*(\d[\d\s]*(?:[.,]\d+)?)/);
    if (m) return { lo: num(m[1]), hi: num(m[1]) };
    m = t.match(/час[а-яa-z0-9_]*\s*(?:стоит|обходится)\s*(\d[\d\s]*)/);
    if (m) return { lo: num(m[1]), hi: num(m[1]) };
    return null;
  }

  // ---------- профиль и экономика ----------
  const REVENUE_BANDS = [[0, 10, "0–10 млн ₽"], [10, 100, "10–100 млн ₽"], [100, 500, "100–500 млн ₽"], [500, 1000, "500 млн – 1 млрд ₽"], [1000, 5000, "1–5 млрд ₽"], [5000, 15000, "5–15 млрд ₽"], [15000, null, "свыше 15 млрд ₽"]];
  // Общая граница входит в меньшую категорию: 100 млн → «10–100».
  function bandFor(millions) {
    if (!(millions >= 0)) return null;
    if (millions === 0) return 0;
    const i = REVENUE_BANDS.findIndex(([lo, hi]) => millions > lo && (hi == null || millions <= hi));
    return i < 0 ? null : i;
  }
  function parseStaff(text) {
    const t = String(text || "").replace(/\s/g, "");
    const m = t.match(/^(\d+)(?:[-–—](\d+))?$/);
    if (!m) return null;
    const a = +m[1], b = +(m[2] || m[1]);
    if (!(a > 0) || b < a) return null;
    return { min: a, max: b };
  }
  // Нижний предел = минимум выручки / максимум численности; верхний = максимум выручки / минимум численности.
  function revenuePerPerson(bandIndex, staff) {
    const band = REVENUE_BANDS[bandIndex];
    if (!band || !staff || !(staff.min > 0)) return null;
    const [lo, hi] = band;
    return { lo: lo / staff.max, hi: hi == null ? null : hi / staff.min, openTop: hi == null };
  }

  // ---------- цели ----------
  const GOALS = {
    sales: { title: "Наладить продажи", short: "продажи" },
    leads: { title: "Не терять обращения", short: "обращения" },
    rework: { title: "Сократить переделки", short: "переделки" },
    manual: { title: "Снять лишнюю ручную работу", short: "ручная работа" },
    owner: { title: "Разгрузить собственника", short: "решения на собственнике" },
    cash: { title: "Убрать кассовые разрывы", short: "деньги и оплаты" },
    margin: { title: "Вернуть маржу", short: "маржа" },
    general: { title: "Найти главное слабое место", short: "главная трудность" }
  };
  const GOAL_PATTERNS = [
    ["rework", /(переделк|переделок|переделыва|брак(?:(?<![а-яa-z0-9])(?=[а-яa-z0-9])|(?<=[а-яa-z0-9])(?![а-яa-z0-9]))|брака|браком|рекламаци|возврат[а-яa-z0-9_]* (товар|издели|продукц)|ошибк[а-яa-z0-9_]* в заказ|исправля[а-яa-z0-9_]* за)/],
    ["manual", /(вручную|ручн[а-яa-z0-9_]* (работ|ввод|сверк|перенос)|рутин|сверк|переносят|перенос[а-яa-z0-9_]* данн|копиру|эксел|excel|руками)/],
    ["owner", /(все на мне|держится на (мне|собственник)|согласован|без меня|делегир|не могу уйти в отпуск|все решаю сам)/],
    ["cash", /(кассов[а-яa-z0-9_]* разрыв|не хватает денег|денег не хватает|дебитор|не платят|задерживают оплат|на зарплат)/],
    ["margin", /(мало оста|ничего не оста|прибыль (упала|снизил|маленьк)|марж|закупк[а-яa-z0-9_]* дорожа|себестоимост|прибыли нет|без прибыли|рентабельн)/],
    ["leads", /(заявки есть|обращения есть|часть (заявок |обращений )?теря|заявки (теряются|пропадают)|теря[а-яa-z0-9_]* (заявк|клиент|обращен|звонк|лид)|заявки теряются|не перезван|пропущенн[а-яa-z0-9_]* звонк|долго отвеча|забывают перезвон)/],
    ["sales", /(продаж|клиентов нет|нет клиентов|мало клиентов|мало заявок|нет заявок|не покупают|реклам[а-яa-z0-9_]* (не работает|перестала|не приводит)|лид[а-яa-z0-9_]* (нет|дорог)|не продается|выручка пада|первых клиент)/]
  ];
  const KIND = [["leads", /(заявк|обращен|лид)/], ["sales", /(продаж|клиент|покупател)/], ["rework", /(передел|брак|ошибк)/], ["manual", /(ручн|рутин|вручную)/], ["owner", /(решени|согласов|на мне|жду меня|ждут меня)/], ["cash", /(деньг|оплат|разрыв|платеж)/], ["margin", /(марж|прибыл|остается)/]];
  function detectKind(t) { const g = detectGoal(t); if (g) return g; for (const [k, re] of KIND) if (re.test(t)) return k; return null; }
  function detectGoal(t) {
    for (const [g, re] of GOAL_PATTERNS) if (re.test(t)) return g;
    return null;
  }

  // ---------- действия в реплике ----------
  const RE = {
    skip: /^(пропуст[а-яa-z0-9_]*|пропущу|дальше|следующ[а-яa-z0-9_]*|не хочу отвечать|пас)(?:(?<![а-яa-z0-9])(?=[а-яa-z0-9])|(?<=[а-яa-z0-9])(?![а-яa-z0-9]))/,
    already: /(я (же )?(уже )?(сказал|сказала|говорил|говорила|писал|писала|ответил|ответила))|уже (сказал|говорил|ответил)|я же говорю/,
    unknown: /^(не знаю|не знаем|без понятия|сложно сказать|понятия не имею|не считал[а-яa-z0-9_]*|нет данных|не помню)(?:(?<![а-яa-z0-9])(?=[а-яa-z0-9])|(?<=[а-яa-z0-9])(?![а-яa-z0-9]))|^(хз|х\.з\.)(?:(?<![а-яa-z0-9])(?=[а-яa-z0-9])|(?<=[а-яa-z0-9])(?![а-яa-z0-9]))/,
    clarify: /(что произошло|не понял|не поняла|к чему (вы|это)|в смысле|что вы имеете в виду|что имеете в виду|поясните|о чем вы|о чем речь|что значит|переформулируйте|не очень понятно|не ясно|что вы спрашиваете)/,
    counter: /(зачем (вам|это|спрашива|нужно)|почему (это )?важно|а почему|какая разница|для чего (это|вам)|чем это поможет)/,
    switchGoal: /(забуд[а-яa-z0-9_]* (про|о)|не про (это|продаж)|давайте (лучше )?(про|о|поговорим)|меня (больше )?(волну|беспоко)[а-яa-z0-9_]*|на самом деле (важнее|главное|проблема)|главная проблема|важнее другое)/,
    correctionWords: /(на самом деле|я ошиб|ошибся|ошиблась|не так|исправ[а-яa-z0-9_]*|поправ[а-яa-z0-9_]*|точнее|вернее)/
  };

  // ---------- ветки ----------
  // Каждое поле: вопрос, пояснение «зачем», извлечение, подпись для отчета.
  const FILLER = new Set(["ну", "такое", "так", "это", "вот", "как-то", "всякое", "норм", "нормально", "по-разному", "разное", "бывает", "всегда", "иногда", "типа", "короче", "в", "общем", "и", "да", "нет", "ок", "ладно", "все", "плохо", "хорошо"]);
  const textAnswer = min => t => { const w = norm(t).replace(/[.,!?…]/g, "").split(" ").filter(Boolean); return w.length >= (min || 2) && w.some(x => !FILLER.has(x)) ? t.trim() : null; };
  const SOURCE_RE = /(crm|срм|амо|amo|битрикс|bitrix|1с|1c|таблиц|эксел|excel|журнал|тетрад|блокнот|почт|телеграм|telegram|whatsapp|ватсап|вотсап|чат|мессенджер|трекер|яндекс|сервис|программ|систем|отчет|бумаг)/;
  const parseSource = t => (SOURCE_RE.test(norm(t)) || /нигде|никак|не ведем|не фиксир/.test(norm(t)) ? t.trim() : null);

  // Число из чужого поля принимаем только с явной единицей, чтобы «заказ на 40 порций» не стал «40 случаев в месяц».
  const PER = /(в|за) (месяц|недел|день)|ежедневно|еженедельно|ежемесячно/;
  const HINT = {
    rework_count: PER, rework_cost: /(₽|руб|тыс|млн)/, manual_hours: /(час|ч\.|ч )/, manual_rate: /(₽|руб).{0,10}час|ставк/,
    cash_amount: /(₽|руб|тыс|млн)/, cash_days: /(дн|день|дня|недел)/, margin_volume: /(₽|руб|тыс|млн)/, margin_drop: /(%|процент|п\.п|пункт)/,
    lead_volume: PER, lead_lost: /((в|за) (месяц|недел).*(без ответа|остаются без|без следующего))|((без ответа|остаются без|без следующего).*(в|за) (месяц|недел))/, lead_margin: /(маржин|₽|руб)/
  };
  const BRANCHES = {
    rework: [
      { key: "rework_example", label: "Последний случай переделки", q: "Вспомните последний случай переделки. Что пришлось переделывать и на каком шаге это заметили?", why: "Один реальный случай показывает, где возникает ошибка: при приеме заказа, в работе или при сдаче.", parse: textAnswer(3) },
      { key: "rework_count", label: "Случаев в месяц", q: "Сколько таких случаев бывает за месяц? Подойдет примерная цифра или диапазон.", why: "Частота нужна, чтобы оценить расходы и через неделю понять, изменилось ли что-то.", parse: t => perMonth(parseCount(t)), money: true },
      { key: "rework_cost", unit: "₽", label: "Прямые расходы на случай", q: "Во что обходится один случай: материалы, часы людей, скидка клиенту? Достаточно суммы в рублях.", why: "Без цены одного случая мы не сможем сказать, стоит ли проблема усилий.", parse: parseRub, money: true },
      { key: "rework_record", label: "Где фиксируются переделки", q: "Где остается запись о переделке: в CRM, журнале, чате? По ней мы сравним «до» и «после».", why: "Проверка через неделю возможна, только если случаи где-то записаны.", parse: parseSource }
    ],
    manual: [
      { key: "manual_task", label: "Ручная операция", q: "Какую ручную работу вы хотите убрать в первую очередь? Опишите ее одним предложением.", why: "Нужна одна конкретная операция, а не «рутина вообще».", parse: textAnswer(2) },
      { key: "manual_hours", unit: "ч", label: "Человеко-часы в месяц", q: "Сколько часов в месяц на нее уходит у всех сотрудников вместе?", why: "Часы — основа расчета. Без них можно только предложить, как их посчитать.", parse: t => { const h = parseHours(t); return h ? perMonth(h) : null; }, money: true },
      { key: "manual_rate", unit: "₽", label: "Стоимость часа для компании", q: "Сколько стоит час этих сотрудников для компании, включая налоги? Подойдет примерная ставка в рублях.", why: "Ставка переводит часы в деньги.", parse: t => parseRate(t) || parseRub(t), money: true },
      { key: "manual_record", label: "Где видно эту работу", q: "Где эта работа оставляет след: в таблице, CRM, почте? Так мы сможем измерить ее до и после.", why: "Нужен источник, по которому видно, сколько раз в неделю операция повторяется.", parse: parseSource }
    ],
    owner: [
      { key: "owner_example", label: "Решение, которое ждет собственника", q: "Какое решение на этой неделе ждало именно вас? Например, согласование цены, закупки или скидки.", why: "По одному примеру видно, какой тип решений можно передать по правилу.", parse: textAnswer(2) },
      { key: "owner_count", label: "Таких решений в неделю", q: "Сколько похожих решений проходит через вас за неделю?", why: "Частота показывает, сколько вашего времени это занимает и сколько ждет команда.", parse: t => { const c = parseCount(t); return c ? { ...c, per: c.per === "month" && !/месяц/.test(norm(t)) ? "week" : c.per } : null; } },
      { key: "owner_wait", unit: "ч", label: "Сколько ждет команда", q: "Сколько обычно ждет команда, пока вы ответите: час, день, несколько дней?", why: "Ожидание — это цена, которую платит компания, пока решение на вас.", parse: t => { const t2 = norm(t); const h = rangeIn(t2, "ч(?:(?<![а-яa-z0-9])(?=[а-яa-z0-9])|(?<=[а-яa-z0-9])(?![а-яa-z0-9]))|час[а-яa-z0-9_]*"); if (h) return { ...h, unit: "ч" }; const d = rangeIn(t2, "дн[а-яa-z0-9_]*|день|дня"); if (d) return { lo: d.lo * 8, hi: d.hi * 8, unit: "ч" }; if (/час/.test(t2)) return { lo: 1, hi: 1, unit: "ч" }; if (/день|сутк/.test(t2)) return { lo: 8, hi: 8, unit: "ч" }; return null; } },
      { key: "owner_delegate", label: "Кто мог бы решать", q: "Кто в команде мог бы принимать такие решения, если бы было понятное правило?", why: "Делегирование работает, когда есть конкретный человек и граница его полномочий.", parse: textAnswer(1) }
    ],
    cash: [
      { key: "cash_example", label: "Где возникает разрыв", q: "Когда в последний раз не хватило денег на платеж? Что нужно было оплатить и почему деньги не пришли вовремя?", why: "Разрыв бывает от задержки оплат клиентов, от предоплат поставщикам или от сезонности. Пример покажет, какой случай у вас.", parse: textAnswer(3) },
      { key: "cash_amount", unit: "₽", label: "Сумма, которая задерживается", q: "Какая сумма обычно задерживается или не хватает? Можно диапазоном.", why: "Сумма и срок показывают, сколько стоит разрыв.", parse: parseRub, money: true },
      { key: "cash_days", unit: "дн.", label: "На сколько дней", q: "На сколько дней обычно задерживаются эти деньги?", why: "Срок задержки нужен для расчета стоимости денег.", parse: t => rangeIn(norm(t), "дн[а-яa-z0-9_]*|день|дня|сут[а-яa-z0-9_]*") || rangeIn(norm(t), "недел[а-яa-z0-9_]*") && { lo: rangeIn(norm(t), "недел[а-яa-z0-9_]*").lo * 7, hi: rangeIn(norm(t), "недел[а-яa-z0-9_]*").hi * 7 }, money: true },
      { key: "cash_record", label: "Где видны поступления", q: "Где видно, кто и когда должен заплатить: в 1С, банке, таблице?", why: "Платежный календарь строится по реальным датам.", parse: parseSource }
    ],
    margin: [
      { key: "margin_example", label: "Где тает маржа", q: "На каком товаре или услуге маржа снизилась сильнее всего? Что изменилось: закупка, цена, скидки?", why: "Маржа редко падает везде одинаково. Нужно найти, где именно.", parse: textAnswer(2) },
      { key: "margin_volume", unit: "₽", label: "Продажи этой позиции в месяц", q: "Сколько выручки в месяц приходится на эту позицию?", why: "Объем показывает, сколько стоит каждый процент маржи.", parse: parseRub, money: true },
      { key: "margin_drop", unit: "п.п.", label: "Падение маржи, п.п.", q: "На сколько процентных пунктов снизилась маржа по ней, примерно?", why: "Разница в процентах переводится в рубли.", parse: t => rangeIn(norm(t), "%|процент[а-яa-z0-9_]*|п\\.п\\.|пункт[а-яa-z0-9_]*"), money: true },
      { key: "margin_record", label: "Где видна маржа", q: "Где вы видите себестоимость и цену по позициям: в 1С, таблице, учетной системе?", why: "Чтобы сравнить позиции, нужен один источник.", parse: parseSource }
    ],
    leads: [
      { key: "lead_stage", label: "Где остановилась заявка", assumes: ["lead_exists", "lead_delayed"], q: "Вспомните последнюю заявку, которая задержалась или потерялась. На каком шаге она остановилась?", why: "Один случай показывает, где обращение ждет: до первого ответа, на расчете или после предложения.", parse: textAnswer(2) },
      { key: "lead_volume", label: "Обращений в месяц", q: "Сколько обращений приходит за месяц, примерно?", why: "Объем нужен для базы сравнения.", parse: t => perMonth(parseCount(t)), money: true },
      { key: "lead_source", label: "Где видны обращения", q: "Где можно увидеть обращения и ответы на них за один и тот же период?", why: "Без источника нельзя посчитать, сколько обращений осталось без ответа.", parse: parseSource },
      { key: "lead_lost", label: "Потерянных обращений в месяц", q: "Сколько из них, по вашей оценке, остаются без ответа или без следующего шага?", why: "Только подтвержденные потерянные обращения можно переводить в деньги.", parse: t => perMonth(parseCount(t)), money: true },
      { key: "lead_margin", unit: "₽", label: "Маржинальный доход со сделки", q: "Сколько маржинального дохода приносит одна сделка, примерно в рублях?", why: "Так можно оценить сценарий упущенного дохода.", parse: parseRub, money: true }
    ],
    general: [
      { key: "general_kind", label: "К чему ближе трудность", q: "К чему это ближе всего: продажи и заявки, переделки, ручная работа, решения, которые ждут вас, деньги и оплаты или маржа?", why: "От темы зависит, какие вопросы помогут найти причину, а какие будут лишними.", explain: "Мне нужно понять тему трудности, чтобы не задавать лишних вопросов. Можно ответить одним словом, например «продажи» или «маржа».", parse: t => detectKind(norm(t)) },
      { key: "general_problem", label: "Главная трудность", q: "Что сейчас обходится компании дороже всего? Опишите своими словами, как рассказали бы партнеру.", why: "С одной реальной трудности начинается разбор: от нее зависит, какие вопросы задавать дальше.", parse: textAnswer(2) }
    ]
  };

  // Продажи с нуля — отдельная адаптивная ветка.
  const SALES_Q = {
    leads_exist: { label: "Есть ли обращения", q: "Сейчас к вам приходят обращения от покупателей: звонки, заявки, сообщения?", why: "Если обращения есть, разбираем их обработку. Если нет — как вы выходите на покупателей." },
    first_contact_method: { label: "Как вы выходите на покупателей", q: "Как вы сейчас выходите на покупателей?", why: "От способа первого контакта зависит, что проверять: доступ к покупателю или само предложение.", explain: "Я имела в виду, что вы уже пробовали, чтобы покупатели узнали о вашем предложении. Подойдет даже один пример. Если пока ничего не пробовали, так и скажите." },
    first_segment: { label: "Первый сегмент", q: "Кому было бы проще всего показать предложение первым?", why: "Первые продажи легче получить в сегменте, где вас уже знают или где проблема острее всего.", explain: "Я спрашиваю, с какой группы покупателей разумно начать: кто быстрее всего поймет, зачем вам отвечать." },
    buyer_reaction: { label: "Реакция покупателей", q: "Что они обычно отвечают?", why: "От их реакции зависит, что проверять первым — сам способ связи или предложение.", explain: "Мне важно, что происходит после вашего сообщения: молчат, отказываются, задают вопросы или соглашаются на разговор." },
    first_message: { label: "Первое сообщение", q: "Как звучит ваше первое сообщение, без имен и контактов?", why: "Когда никто не отвечает, причина бывает либо в том, кто читает сообщение, либо в том, что в нем написано.", explain: "Пришлите текст или пересказ первого сообщения, которое вы отправляете покупателю. Имена и контакты не нужны." },
    recipient_role: { label: "Кто читает сообщение", q: "Кто обычно читает ваше сообщение — сам владелец или сотрудник, например администратор?", why: "Если сообщение читает человек, который не выбирает поставщика, текст может быть ни при чем.", explain: "Я спрашиваю, доходит ли сообщение до человека, который принимает решение о закупке." },
    next_step_offer: { label: "Следующий шаг в разговоре", q: "Какой следующий шаг вы предлагаете в конце разговора?", why: "Если интерес есть, а встреч нет, часто не хватает понятного следующего шага.", explain: "Я спрашиваю, о чем вы договариваетесь в конце разговора: встреча, пробная поставка, расчет, звонок." },
    lead_episode: { label: "Что известно об обращении", q: "Что известно об этом обращении?", why: "Одна заявка еще не подтверждает задержку. Сначала поймем, что с ней произошло.", explain: "Расскажите, откуда пришло обращение и что было дальше." }
  };

  // ---------- состояние ----------
  function newState() {
    return {
      v: VERSION,
      profile: { market: null, marketTitle: "", activity: "", product: "", buyers: "", territory: "", year: 2025, revenueBand: null, revenueExact: null, staffText: "", automation: {} },
      goal: null, goalsSeen: [], facts: {}, rejected: [], assumptions: {},
      sales: {}, pending: null, askedCount: 0, done: false,
      turn: 0, history: [], trace: [], unknownStreak: 0
    };
  }

  function setProfile(state, patch) {
    const s = clone(state);
    const marketChanged = patch.market !== undefined && patch.market !== s.profile.market;
    const territoryChanged = patch.territory !== undefined && norm(patch.territory) !== norm(s.profile.territory);
    Object.assign(s.profile, patch);
    if (patch.revenueExact != null && patch.revenueExact !== "") {
      const b = bandFor(+patch.revenueExact);
      if (b != null) s.profile.revenueBand = b;
    }
    // При смене рынка или территории сбрасываем несовместимые оценки ниши.
    if (marketChanged || territoryChanged) delete s.profile.scenario;
    return s;
  }

  function economics(state) {
    const p = state.profile;
    const staff = parseStaff(p.staffText);
    const rpp = p.revenueBand == null ? null : revenuePerPerson(p.revenueBand, staff);
    return { staff, rpp, band: p.revenueBand == null ? null : REVENUE_BANDS[p.revenueBand] };
  }

  // ---------- факты ----------
  // В факт попадает только сказанное утвердительно: встречные вопросы из реплики не сохраняем.
  function stripQuestions(t) {
    const parts = String(t).split(/(?<=[.!?…])\s+/).filter(x => !/\?\s*$/.test(x.trim()));
    return (parts.join(" ").trim() || String(t).trim()).replace(/[,;]\s*(а|но)?\s*(зачем|почему|для чего)[^.!]*$/i, "").trim();
  }
  function setFact(s, key, value, text, label) {
    if (typeof text === "string") text = stripQuestions(text);
    if (typeof value === "string" && value.length > 40) value = stripQuestions(value);
    s.facts[key] = { value, text: text || String(value), label: label || key, source: "Реплика " + s.turn, turn: s.turn };
  }
  function dropFact(s, key) { if (s.facts[key]) { delete s.facts[key]; return true; } return false; }
  const known = (s, key) => !!s.facts[key];

  function fieldDef(goal, key) {
    if (goal === "sales") return SALES_Q[key] ? { key, ...SALES_Q[key] } : null;
    return (BRANCHES[goal] || []).find(f => f.key === key) || null;
  }

  // ---------- продажи: извлечение ----------
  const CHANNELS = [
    [/(пишу|пишем|написал[а-яa-z0-9_]*|сообщени|в директ|в личк|в телеграм|в ватсап|рассылк)/, "личные сообщения"],
    [/(звоню|звоним|обзвон|холодн[а-яa-z0-9_]* звон)/, "звонки"],
    [/(реклам|таргет|директ(?:(?<![а-яa-z0-9])(?=[а-яa-z0-9])|(?<=[а-яa-z0-9])(?![а-яa-z0-9]))|яндекс\.?директ|авито)/, "реклама"],
    [/(сарафан|рекомендац|знакомы|по знакомств)/, "рекомендации"],
    [/(выставк|мероприяти|нетворкинг|конференц)/, "мероприятия"],
    [/(инстаграм|рилс|ютуб|контент|блог|соцсет)/, "контент в соцсетях"],
    [/(хожу|приезжаю|лично|захожу|встречаюсь)/, "личные визиты"],
    [/(маркетплейс|wildberries|вайлдберриз|ozon|озон)/, "маркетплейсы"]
  ];
  function extractSales(s, raw, t, out) {
    const sa = s.sales;
    // обращения
    if (/(заявк[а-яa-z0-9_]*|обращени[а-яa-z0-9_]*|клиент[а-яa-z0-9_]*) (не было|нет)|не было (ни одной )?(заявк|обращ)|заявок не было|заявок нет|нет (ни одной )?заявк|обращений нет|продажи не настроены|никто не обращ/.test(t)) {
      if (sa.leads !== "no") { sa.leads = "no"; setFact(s, "leads_exist", "no", "Обращений от покупателей пока нет", SALES_Q.leads_exist.label); out.push("Факт: обращений от покупателей пока нет"); }
    } else if (/одна заявка (все-?таки |всетаки )?была|все-?таки была (одна )?заявк|была одна заявк/.test(t)) {
      sa.leads = "one"; setFact(s, "leads_exist", "one", "Была одна заявка", SALES_Q.leads_exist.label); out.push("Факт обновлен: была одна заявка");
    } else if (/(заявки|обращения|звонки|клиенты) (есть|приходят|идут|поступают)|приходят (заявки|обращения)|получаем (заявки|обращения)/.test(t)) {
      if (sa.leads !== "yes") { sa.leads = "yes"; setFact(s, "leads_exist", "yes", "Обращения поступают", SALES_Q.leads_exist.label); out.push("Факт: обращения поступают"); }
    }
    // никому не предлагали
    if (/(никому|ни разу|пока не) (не )?(предлагал|предлагали|продавал|выходил|писал|звонил|показывал)|ничего не пробовал|еще не пробовал|пока никому/.test(t)) {
      sa.contacted = "none"; setFact(s, "first_contact_method", "none", "Пока никому не предлагали", SALES_Q.first_contact_method.label); out.push("Факт: предложение пока никому не показывали");
    }
    // канал
    if (sa.contacted !== "none") {
      for (const [re, name] of CHANNELS) {
        if (re.test(t) && !known(s, "first_contact_method")) {
          sa.channel = name; sa.contacted = "some";
          setFact(s, "first_contact_method", name, raw.trim(), SALES_Q.first_contact_method.label);
          out.push("Факт: канал — " + name);
          break;
        }
      }
    }
    // аудитория
    const aud = t.match(/(?:пишу|пишем|звоню|звоним|предлагаю|предлагаем|выхожу на|продаю|продаем|работаю с|обращаюсь к)\s+(?:напрямую\s+)?((?:владельц|директор|закупщик|руководител|собственник|управляющ|администратор|маркетолог|hr|эйчар|бухгалтер|менеджер|магазин|кофейн|ресторан|клиник|салон|застройщик|компани|производител|дистрибьютор|сет)[а-яa-z0-9_-]*(?:\s+[а-яa-z0-9_-]+){0,2})/);
    if (aud && !known(s, "audience")) {
      const a = aud[1].replace(/\s+(напрямую|сам|сама|лично|по|в|а|и|но)$/, "").replace(/\s+(напрямую|сам|сама|лично)(?:(?<![а-яa-z0-9])(?=[а-яa-z0-9])|(?<=[а-яa-z0-9])(?![а-яa-z0-9])).*$/, "");
      sa.audience = a; setFact(s, "audience", a, a, "Кому вы предлагаете"); out.push("Факт: аудитория — " + a);
    }
    if (/(?:(?<![а-яa-z0-9])(?=[а-яa-z0-9])|(?<=[а-яa-z0-9])(?![а-яa-z0-9]))я (сам|сама)(?:(?<![а-яa-z0-9])(?=[а-яa-z0-9])|(?<=[а-яa-z0-9])(?![а-яa-z0-9]))|сам(а)? пишу|сам(а)? звоню|^пишу|^звоню|лично пишу/.test(t) && !known(s, "outreach_by")) {
      setFact(s, "outreach_by", "owner", "Собственник сам ведет первые контакты", "Кто выходит на покупателей"); out.push("Факт: первые контакты ведет сам собственник");
    }
    // реакция
    if (/(никто не отвечает|не отвечают|молчат|игнор|без ответа|отвечают редко|редко отвечают|ответы редкие|почти не отвечают|тишина|не читают)/.test(t)) {
      sa.reaction = "silence"; setFact(s, "buyer_reaction", "silence", "Ответы редкие или их нет", SALES_Q.buyer_reaction.label); out.push("Факт: покупатели отвечают редко");
    } else if (/(отвечают,? но|интересуются,? но|до встреч[а-яa-z0-9_]* не доход|встреч[а-яa-z0-9_]* не (назнача|получа)|не договариваемся|говорят подумаем|пропадают после)/.test(t)) {
      sa.reaction = "interest_no_step"; setFact(s, "buyer_reaction", "interest_no_step", "Отвечают, но до встречи не доходит", SALES_Q.buyer_reaction.label); out.push("Факт: интерес есть, до встречи не доходит");
    } else if (/(отказыва|говорят,? что (не надо|не нужно|уже есть)|не интересно|дорого)/.test(t)) {
      sa.reaction = "decline"; setFact(s, "buyer_reaction", "decline", raw.trim(), SALES_Q.buyer_reaction.label); out.push("Факт: покупатели отказываются");
    } else if (/(соглаша[а-яa-z0-9_]* на встреч|встреча[а-яa-z0-9_]* (есть|получа)|договарива[а-яa-z0-9_]* о встреч|покупают|заказывают)/.test(t) && s.pending && s.pending.field === "buyer_reaction") {
      sa.reaction = "meetings"; setFact(s, "buyer_reaction", "meetings", raw.trim(), SALES_Q.buyer_reaction.label); out.push("Факт: встречи случаются");
    }
    // получатель
    if (/(администратор|секретар|сотрудник|менеджер|бариста|не (сам )?владел)/.test(t) && s.pending && s.pending.field === "recipient_role") {
      setFact(s, "recipient_role", "staff", raw.trim(), SALES_Q.recipient_role.label); out.push("Факт: сообщение часто читает сотрудник, а не владелец");
    } else if (/(сам владел|владелец|директор|собственник|лично он|лично она|напрямую владел)/.test(t) && s.pending && s.pending.field === "recipient_role") {
      setFact(s, "recipient_role", "owner", raw.trim(), SALES_Q.recipient_role.label); out.push("Факт: сообщение читает сам владелец");
    }
  }

  function salesNext(s) {
    const sa = s.sales;
    if (sa.leads === "one" && !known(s, "lead_episode")) return "lead_episode";
    if (sa.leads === "yes") return null; // переход в ветку обращений
    if (!sa.leads && !known(s, "first_contact_method")) return "leads_exist";
    if (!known(s, "first_contact_method")) return "first_contact_method";
    if (sa.contacted === "none") return known(s, "first_segment") ? null : "first_segment";
    if (!known(s, "buyer_reaction")) return "buyer_reaction";
    if (sa.reaction === "silence") {
      if (!known(s, "first_message")) return "first_message";
      if (!known(s, "recipient_role")) return "recipient_role";
      return null;
    }
    if (sa.reaction === "interest_no_step") return known(s, "next_step_offer") ? null : "next_step_offer";
    if (sa.reaction === "decline") return known(s, "first_message") ? null : "first_message";
    return null;
  }

  // ---------- выбор следующего шага ----------
  function nextField(s) {
    const g = s.goal || "general";
    if (g === "sales") {
      const f = salesNext(s);
      if (!f && s.sales.leads === "yes") { switchTo(s, "leads", true); return nextField(s); }
      return f;
    }
    if (g === "general") {
      if (!known(s, "general_problem") && !s.facts["skip:general_problem"]) return "general_problem";
      if (!known(s, "general_kind") && !s.facts["skip:general_kind"]) return "general_kind";
      return null;
    }
    for (const f of BRANCHES[g] || []) {
      if (known(s, f.key) || (s.facts["skip:" + f.key])) continue;
      if (f.assumes && f.assumes.some(a => s.assumptions[a] === "rejected")) continue;
      return f.key;
    }
    return null;
  }

  function switchTo(s, goal, silent) {
    if (s.goal && s.goal !== goal && !s.goalsSeen.includes(s.goal)) s.goalsSeen.push(s.goal);
    s.goal = goal;
    if (!silent) s.askedCount = 0;
    if (goal === "leads") { s.assumptions.lead_exists = s.assumptions.lead_exists || "assumed"; s.assumptions.lead_delayed = s.assumptions.lead_delayed || "assumed"; }
  }

  function questionFor(s, key) {
    const f = fieldDef(s.goal || "general", key);
    return f ? f.q : "";
  }
  function explainFor(s, key) {
    const f = fieldDef(s.goal || "general", key);
    if (!f) return "Я спрашиваю, чтобы понять, что проверять первым.";
    return f.explain || ("Я спрашиваю: " + lowerFirst(f.q) + " " + f.why);
  }
  const lowerFirst = t => t ? t[0].toLowerCase() + t.slice(1) : t;

  // ---------- основной ход ----------
  function start(state) {
    const s = clone(state);
    if (!s.goal) s.goal = "general";
    const key = nextField(s);
    s.pending = key ? { field: key, question: questionFor(s, key) } : null;
    const reply = s.pending ? s.pending.question : readyText(s);
    s.history.push({ who: "truma", text: reply });
    return { state: s, reply, trace: { heard: [], intents: ["start"], why: "Начинаем с одной реальной трудности.", advanced: true } };
  }

  // Предварительная цель из первого экрана: «у меня не настроены продажи» не надо спрашивать заново.
  function seedGoal(state, text) {
    const s = clone(state);
    const t = norm(text);
    const g = detectGoal(t);
    if (g) {
      switchTo(s, g);
      setFact(s, "goal_words", text.trim(), text.trim(), "Как вы описали задачу");
      const out = [];
      if (g === "sales") extractSales(s, text, t, out);
    }
    return s;
  }

  function turn(state, rawText, opts) {
    opts = opts || {};
    const s = clone(state);
    const raw = String(rawText || "").trim();
    const t = norm(raw);
    s.turn += 1;
    s.history.push({ who: "owner", text: raw });
    const heard = [], intents = [];
    let reply = [], why = "";
    const pendingBefore = s.pending ? s.pending.field : null;

    if (!t) return finish(s, ["Пустая реплика"], ["empty"], "Напишите ответ или «пропустим».", "Ответа нет — шаг сохранен.", false);

    // 1. Поправки идут первыми.
    const leadDenied = /(заявк[а-яa-z0-9_]*|обращени[а-яa-z0-9_]*) (не было|нет)|не было (ни одной )?(заявк|обращ)|заявок не было|заявок нет|нет (ни одной )?заявк|продажи не настроены/.test(t);
    if (leadDenied && (s.goal === "leads" || s.assumptions.lead_exists === "assumed" || s.assumptions.lead_delayed === "assumed")) {
      intents.push("correction");
      s.assumptions.lead_exists = "rejected"; s.assumptions.lead_delayed = "rejected";
      s.rejected.push({ text: "Заявка задержалась", turn: s.turn });
      for (const k of ["lead_stage", "lead_volume", "lead_lost", "lead_margin", "lead_source"]) if (dropFact(s, k)) heard.push("Снят зависимый факт: " + (fieldDef("leads", k) || {}).label);
      heard.push("Снято предположение: заявка задержалась");
      switchTo(s, "sales");
      reply.push("Я ошиблась, когда предположила, что заявка задержалась.");
      why = "Предпосылка опровергнута: вопросы о сроках и просрочках сняты, цель сменилась на «" + GOALS.sales.title + "».";
    }
    // «я ошиблась» про часы и другие числа
    if (/(час[а-яa-z0-9_]*|время)\s+(неизвестн[а-яa-z0-9_]*|не знаю|не знаем|не считал[а-яa-z0-9_]*)|не знаю,? сколько час/.test(t) && known(s, "manual_hours")) {
      intents.push("correction"); dropFact(s, "manual_hours"); heard.push("Снят факт: человеко-часы. Сумма убрана из всех выводов");
      reply.push("Хорошо, часы убираю. Сумму тоже снимаю везде, пока часы не посчитаны.");
      why = "Расчет зависел от часов. Без них оставляем способ их измерить.";
    }
    // 2. Смена цели.
    const kindAnswer = s.goal === "general" && s.pending && s.pending.field === "general_kind";
    const goalHere = detectGoal(t) || (kindAnswer ? detectKind(t) : null);
    if ((RE.switchGoal.test(t) || (!s.pending && s.goal !== "general")) && goalHere && goalHere !== s.goal && !(s.goal === "sales" && goalHere === "leads")) {
      intents.push("switch_goal");
      const prev = s.goal;
      switchTo(s, goalHere);
      heard.push("Цель сменилась: " + (GOALS[prev] ? GOALS[prev].short : "—") + " → " + GOALS[goalHere].short + ". Факты о компании сохранены");
      reply.push(RE.switchGoal.test(t) ? "Поняла, переключаемся на тему «" + GOALS[goalHere].short + "». То, что вы рассказали о компании, сохранила." : "Добавляю трудность «" + GOALS[goalHere].short + "». Предыдущие ответы сохранены.");
      why = "Новая цель меняет вопросы, формулу и приоритет. Профиль компании остается.";
    } else if (s.goal === "general" && goalHere) {
      intents.push("goal_found");
      if (!known(s, "general_problem")) setFact(s, "general_problem", raw, raw, "Главная трудность");
      if (kindAnswer) setFact(s, "general_kind", goalHere, GOALS[goalHere].short, "К чему ближе трудность");
      switchTo(s, goalHere);
      heard.push("Трудность относится к теме «" + GOALS[goalHere].short + "»");
      const first = (BRANCHES[goalHere] || [])[0];
      if (first && !first.assumes && !first.money && norm(raw).split(" ").length >= 6) {
        setFact(s, first.key, raw, raw, first.label); heard.push("Факт: " + first.label.toLowerCase() + " — " + short(raw));
      }
      why = "Тема определена — задаю вопросы этой ветки.";
    } else if (!s.goal && goalHere) {
      switchTo(s, goalHere);
    }

    // 3. Тип реплики.
    const isClarify = RE.clarify.test(t);
    const isCounter = RE.counter.test(t);
    const isAlready = RE.already.test(t);
    const isUnknown = RE.unknown.test(t);
    const isSkip = RE.skip.test(t);

    // 4. Извлечение фактов из реплики (только явно сказанное).
    const factsBefore = Object.keys(s.facts).length;
    const allowOverwrite = RE.correctionWords.test(t);
    if (s.goal === "sales") extractSales(s, raw, t, heard);
    else if (BRANCHES[s.goal]) {
      for (const f of BRANCHES[s.goal]) {
        if (f.assumes && f.assumes.some(a => s.assumptions[a] === "rejected")) continue;
        if (known(s, f.key) && !allowOverwrite) continue;
        const isPending = s.pending && s.pending.field === f.key;
        // свободный текст принимаем только для текущего поля
        if (!isPending && (f.parse.length === 1 && f.parse.toString().includes("split"))) continue;
        if (isPending && (isClarify || isCounter || isAlready || isUnknown || isSkip) && !hasNumbers(t) && !SOURCE_RE.test(t)) continue;
        if (!isPending && !f.money && f.key.indexOf("record") < 0) continue;
        if (!isPending && f.money && !HINT[f.key].test(t)) continue;
        if (!isPending && f.key.indexOf("record") >= 0 && !SOURCE_RE.test(t)) continue;
        if (f.key === "general_problem" || f.key === "general_kind") continue;
        let v = f.parse(raw);
        // Голое число в ответ на числовой вопрос: «дней 30», «штук 15».
        if (v == null && isPending && f.money) { const b = rangeIn(norm(raw).replace(/[а-я]+/g, " "), ""); if (b && !(f.unit === "₽" && (b.lo < 100 || /(штук|случа|заяв|обращ|раз)/.test(norm(raw))))) v = f.key.match(/count|volume|lost/) && !f.unit ? { ...b, per: perOf(norm(raw)) } : b; }
        if (v != null) {
          setFact(s, f.key, v, typeof v === "string" ? v : describe(v, f), f.label);
          heard.push("Факт: " + f.label.toLowerCase() + " — " + (typeof v === "string" ? short(v) : describe(v, f)));
        }
      }
      if (s.goal === "general" && !goalHere && !known(s, "general_problem") && !isClarify && !isCounter && !isUnknown && !isSkip && !isAlready && raw.length >= 3) {
        setFact(s, "general_problem", raw, raw, "Главная трудность");
        heard.push("Записала трудность своими словами");
      }
    }
    // поле для «что известно об обращении»
    if (s.pending && s.pending.field === "lead_episode" && !isClarify && !isCounter && textAnswer(2)(raw)) {
      setFact(s, "lead_episode", raw, raw, SALES_Q.lead_episode.label); heard.push("Факт: подробности единственной заявки");
    }
    if (s.pending && ["first_segment", "first_message", "next_step_offer"].includes(s.pending.field) && !isClarify && !isCounter && !isUnknown && !isSkip && textAnswer(2)(raw) && !known(s, s.pending.field)) {
      setFact(s, s.pending.field, raw, raw, SALES_Q[s.pending.field].label); heard.push("Факт: " + SALES_Q[s.pending.field].label.toLowerCase());
    }
    const gotFacts = Object.keys(s.facts).length > factsBefore || heard.some(h => h.startsWith("Факт"));

    // 5. Обработка «не знаю», «пропустим», «я уже сказал».
    if (isSkip && s.pending) {
      intents.push("skip");
      s.facts["skip:" + s.pending.field] = { value: true, label: "Пропущено", text: "Пропущено", turn: s.turn };
      if (s.goal === "sales") setFact(s, s.pending.field, "skipped", "Пропущено собственником", (SALES_Q[s.pending.field] || {}).label);
      heard.push("Пропуск отмечен: «" + ((fieldDef(s.goal, s.pending.field) || {}).label || s.pending.field) + "». Поле не заполняю предположением");
      reply.push("Хорошо, пропускаем.");
      why = why || "Поле оставлено пустым, переходим к следующему полезному вопросу.";
    } else if (isUnknown && s.pending && !gotFacts) {
      intents.push("unknown");
      s.unknownStreak += 1;
      const f = fieldDef(s.goal, s.pending.field);
      if (s.unknownStreak >= 2 || /нигде|нет записи|нет источника/.test(t) || !f || !f.money) {
        s.facts["skip:" + s.pending.field] = { value: true, label: "Нет данных", text: "Нет данных", turn: s.turn, gap: true };
        if (s.goal === "sales") setFact(s, s.pending.field, "unknown", "Неизвестно", f && f.label);
        heard.push("Пробел оставлен: «" + (f ? f.label : s.pending.field) + "». В плане будет способ это измерить");
        reply.push(f && f.money ? "Тогда оставим это пробелом, а в плане я покажу, как получить цифру." : "Хорошо, оставим это открытым.");
        s.unknownStreak = 0;
        why = why || "Источника нет — не выдумываем значение, а переносим измерение в план.";
      } else {
        heard.push("Ответ «не знаю» — спрашиваю про источник, шаг сохранен");
        const q = "Есть ли запись, по которой это можно проверить, например CRM, таблица или переписка?";
        return finish(s, heard, intents, q, "Если источник есть, цифру можно получить. Если нет — оставим пробел.", false, s.pending.field);
      }
    } else if (isAlready && s.pending) {
      intents.push("already");
      const recap = recapFor(s);
      if (known(s, s.pending.field)) {
        heard.push("Поле уже заполнено ранее — не повторяю вопрос");
        reply.push("Вы правы, вы уже сказали: " + recap + ".");
      } else {
        const f = fieldDef(s.goal, s.pending.field);
        const q = remaining(s, f);
        return finish(s, heard.concat(["Повтор вопроса — коротко возвращаю известное"]), intents, (recap ? "Вы правы, я помню: " + recap + ". " : "") + "Не хватает только одного: " + lowerFirst(q), "Не повторяю то, что уже известно, уточняю только пробел.", false, s.pending.field);
      }
    }

    // 6. Встречный вопрос или просьба пояснить: отвечаем и сохраняем шаг, если поле не закрыто.
    const pendingNow = s.pending ? s.pending.field : null;
    const pendingFilled = pendingNow && known(s, pendingNow);
    if ((isClarify || isCounter) && pendingNow && !pendingFilled && !intents.includes("correction") && !intents.includes("switch_goal")) {
      intents.push(isClarify ? "clarify" : "counter");
      heard.push(isClarify ? "Просьба пояснить вопрос. Поле «" + ((fieldDef(s.goal, pendingNow) || {}).label || pendingNow) + "» остается пустым" : "Встречный вопрос — отвечаю, шаг сохранен");
      const text = isClarify ? explainFor(s, pendingNow) : (fieldDef(s.goal, pendingNow) || {}).why + " " + questionFor(s, pendingNow);
      return finish(s, heard, intents, text, "Шаг не меняется, пока нет ответа по существу.", false, pendingNow);
    }
    if (isCounter && gotFacts) intents.push("counter");

    if (gotFacts) intents.push("answer");
    if (!intents.length) intents.push("answer");
    if (!gotFacts && intents.length === 1 && intents[0] === "answer" && s.pending) {
      // Ответ не распознан как значение текущего поля.
      const f = fieldDef(s.goal, s.pending.field);
      if (f && f.parse && f.parse(raw) == null) {
        heard.push("Ответ не похож на значение поля — уточняю");
        return finish(s, heard, intents, "Не уверена, что правильно поняла. " + f.q, "Поле остается открытым, пока не будет ответа по существу.", false, s.pending.field);
      }
      if (s.goal !== "sales" && f && f.money) {
        heard.push("Нужна цифра — уточняю");
        return finish(s, heard, intents, "Подойдет примерная цифра или диапазон. " + f.q, "Для расчета нужно число; если его нет, скажите «не знаю».", false, s.pending.field);
      }

    }
    if (!isUnknown) s.unknownStreak = 0;

    // 7. Ответ на встречный вопрос внутри смешанной реплики.
    if (intents.includes("counter")) {
      const prevField = pendingBefore && fieldDef(s.goal, pendingBefore);
      const ack = ackFacts(s);
      const nk = nextField(s);
      const nf = nk && fieldDef(s.goal, nk);
      reply.push((ack ? ack + " " : "") + (nf ? nf.why : (prevField ? prevField.why : "")));
    } else if (gotFacts && !intents.includes("correction")) {
      const ack = ackFacts(s);
      if (ack) reply.push(ack);
    }

    // 8. Следующий вопрос: один пробел, который меняет действие.
    const key = nextField(s);
    if (key) {
      const f = fieldDef(s.goal, key);
      if (intents.includes("correction") && s.goal === "sales" && key === "first_contact_method") {
        reply.push("Давайте разберем, как у вас появляются первые разговоры с покупателями. Как вы сейчас выходите на них?");
      } else if (!intents.includes("counter") || !reply.join(" ").includes(f.q)) {
        reply.push(f.q);
      }
      why = why || ("Следующий вопрос — «" + f.label.toLowerCase() + "»: " + f.why);
      return finish(s, heard, intents, reply.join(" "), why, key !== pendingBefore, key);
    }
    s.done = true;
    reply.push(readyText(s));
    return finish(s, heard, intents, reply.join(" "), why || "Данных достаточно, чтобы выбрать первую проверку.", true, null);
  }

  const hasNumbers = t => /\d/.test(t) || new RegExp("(?:(?<![а-яa-z0-9])(?=[а-яa-z0-9])|(?<=[а-яa-z0-9])(?![а-яa-z0-9]))(" + Object.keys(WORDNUM).join("|") + ")(?:(?<![а-яa-z0-9])(?=[а-яa-z0-9])|(?<=[а-яa-z0-9])(?![а-яa-z0-9]))").test(t);
  const short = t => (t.length > 70 ? t.slice(0, 67).trim() + "…" : t);
  function describe(v, f) {
    if (v && typeof v === "object" && "lo" in v) {
      if (f.unit) return span(v.lo, v.hi) + " " + f.unit;
      const isRub = /(расход|сумм|выручк|маржин|стоимость|ставк)/i.test(f.label) && !/п\.п\./.test(f.label);
      const unit = isRub ? " ₽" : /час/i.test(f.label) ? " ч" : /п\.п\./.test(f.label) ? " п.п." : /дн/i.test(f.label) ? " дн." : "";
      return span(v.lo, v.hi) + unit;
    }
    return String(v);
  }
  function recapFor(s) {
    const items = Object.entries(s.facts).filter(([k, f]) => !k.startsWith("skip:") && f.value !== "skipped" && f.value !== "unknown" && k !== "goal_words").slice(-3).map(([, f]) => f.label.toLowerCase() + " — " + short(String(f.text)));
    return items.join("; ");
  }
  function remaining(s, f) { return f ? f.q : "что для вас главное сейчас?"; }
  function ackFacts(s) {
    if (s.goal === "sales") {
      const sa = s.sales, parts = [];
      if (sa.audience && s.facts.audience && s.facts.audience.turn === s.turn) parts.push(sa.audience);
      if (sa.channel && s.facts.first_contact_method && s.facts.first_contact_method.turn === s.turn) {
        const who = known(s, "outreach_by") ? "Вы уже обращаетесь" : "Вы выходите";
        return who + (sa.audience ? " к " + datIve(sa.audience) : " на покупателей") + " через " + sa.channel + ".";
      }
      if (s.facts.buyer_reaction && s.facts.buyer_reaction.turn === s.turn) return "Поняла: " + lowerFirst(s.facts.buyer_reaction.text) + ".";
      return parts.length ? "Записала: " + parts.join(", ") + "." : "";
    }
    const fresh = Object.entries(s.facts).filter(([k, f]) => f.turn === s.turn && !k.startsWith("skip:") && k !== "general_problem");
    if (!fresh.length) return "";
    return ("Записала: " + fresh.map(([k, f]) => f.label.toLowerCase() + " — " + (typeof f.value === "string" ? short(f.value) : f.text)).join("; ")).replace(/\.+$/, "") + (/…$/.test(fresh[fresh.length - 1][1].text) ? "" : ".");
  }
  function datIve(a) {
    if (/^[а-яa-z]+(ам|ям)( |$)/.test(a)) return a;
    return a.replace(/^владельц[а-яa-z0-9_]*/, "владельцам").replace(/^закупщик[а-яa-z0-9_]*/, "закупщикам").replace(/^директор[а-яa-z0-9_]*/, "директорам").replace(/^руководител[а-яa-z0-9_]*/, "руководителям").replace(/^собственник[а-яa-z0-9_]*/, "собственникам").replace(/^кофейн[а-яa-z0-9_]*/, "кофейням").replace(/^магазин[а-яa-z0-9_]*/, "магазинам").replace(/^ресторан[а-яa-z0-9_]*/, "ресторанам").replace(/^клиник[а-яa-z0-9_]*/, "клиникам").replace(/^компани[а-яa-z0-9_]*/, "компаниям").replace(/^застройщик[а-яa-z0-9_]*/, "застройщикам");
  }
  function readyText(s) {
    return "Этого достаточно, чтобы выбрать, что проверить первым. Откройте результат или добавьте еще одну трудность.";
  }
  function finish(s, heard, intents, reply, why, advanced, pendingKey) {
    if (pendingKey !== undefined) s.pending = pendingKey ? { field: pendingKey, question: questionFor(s, pendingKey) } : null;
    if (s.pending) s.done = false;
    if (advanced) s.askedCount += 1;
    s.history.push({ who: "truma", text: reply });
    const trace = { turn: s.turn, heard, intents, why, advanced: !!advanced, pending: s.pending ? s.pending.field : null, goal: s.goal };
    s.trace.push(trace);
    return { state: s, reply, trace };
  }

  // ---------- деньги ----------
  const mid = r => r && (r.lo + r.hi) / 2;
  function money(s, goal) {
    const F = k => (s.facts[k] && typeof s.facts[k].value === "object") ? s.facts[k].value : null;
    if (goal === "manual") {
      const h = F("manual_hours"), r = F("manual_rate");
      if (h && r) return { lo: h.lo * r.lo, hi: h.hi * r.hi, formula: "Человеко-часы в месяц × стоимость часа: " + span(h.lo, h.hi) + " ч × " + span(r.lo, r.hi, rub), label: "Стоимость занятого времени", note: "Это не экономия. Деньги появятся, только если подтвердится способ сократить расход.", confidence: "средняя: со слов собственника" };
      return { missing: [!h && "человеко-часы в месяц", !r && "стоимость часа"].filter(Boolean), howTo: "Неделю отмечать время на эту операцию у каждого сотрудника, затем умножить на ставку." };
    }
    if (goal === "rework") {
      const c = F("rework_count"), u = F("rework_cost");
      if (c && u) return { lo: c.lo * u.lo, hi: c.hi * u.hi, formula: "Случаи в месяц × прямые расходы на случай: " + span(c.lo, c.hi) + " × " + span(u.lo, u.hi, rub), label: "Оценка прямых расходов", note: "Уточните, входит ли в сумму труд сотрудников, чтобы не посчитать его дважды.", confidence: "средняя: со слов собственника" };
      return { missing: [!c && "число случаев в месяц", !u && "расходы на один случай"].filter(Boolean), howTo: "Неделю записывать каждую переделку: что, на каком шаге заметили, сколько стоило исправить." };
    }
    if (goal === "leads") {
      const l = F("lead_lost"), m = F("lead_margin");
      if (l && m) return { lo: l.lo * m.lo, hi: l.hi * m.hi, formula: "Обоснованное число упущенных сделок × маржинальный доход: " + span(l.lo, l.hi) + " × " + span(m.lo, m.hi, rub), label: "Сценарий упущенного маржинального дохода", note: "Не каждое потерянное обращение стало бы сделкой. Это верхняя граница сценария до проверки конверсии.", confidence: "низкая: оценка собственника без выгрузки" };
      return { missing: [!l && "число обращений без ответа", !m && "маржинальный доход со сделки"].filter(Boolean), howTo: "Выгрузить обращения за 4 недели и отметить, на какие был ответ и следующий шаг." };
    }
    if (goal === "cash") {
      const a = F("cash_amount"), d = F("cash_days");
      if (a && d) { const rate = 0.21; return { lo: a.lo * d.lo / 365 * rate, hi: a.hi * d.hi / 365 * rate, formula: "Сумма × дни задержки / 365 × стоимость денег 21% годовых: " + span(a.lo, a.hi, rub) + " × " + span(d.lo, d.hi) + " дн.", label: "Стоимость денег на один разрыв", note: "Ставка 21% — допущение для примера, замените на свою ставку кредита. Штрафы и упущенные закупки не учтены.", confidence: "средняя: допущение по ставке" }; }
      return { missing: [!a && "сумма разрыва", !d && "срок задержки"].filter(Boolean), howTo: "Составить платежный календарь на 4 недели по реальным датам оплат." };
    }
    if (goal === "margin") {
      const v = F("margin_volume"), p = F("margin_drop");
      if (v && p) return { lo: v.lo * p.lo / 100, hi: v.hi * p.hi / 100, formula: "Выручка позиции в месяц × падение маржи: " + span(v.lo, v.hi, rub) + " × " + span(p.lo, p.hi) + " п.п.", label: "Недополученная маржа в месяц", note: "Сравнение с прошлым уровнем маржи. Рыночные причины проверяются отдельно.", confidence: "средняя: со слов собственника" };
      return { missing: [!v && "выручка позиции", !p && "падение маржи"].filter(Boolean), howTo: "Выгрузить себестоимость и цену по топ-10 позициям за два периода." };
    }
    if (goal === "owner") {
      const c = F("owner_count"), w = F("owner_wait");
      if (c && w) { const perWeek = c.per === "month" ? 1 / 4.3 : c.per === "day" ? 5 : 1; return { hoursOnly: true, lo: c.lo * perWeek * w.lo * 4.3, hi: c.hi * perWeek * w.hi * 4.3, formula: "Решений в неделю × ожидание × 4,3 недели", label: "Часы ожидания команды в месяц", note: "Это часы ожидания, а не деньги. В рубли их можно перевести, если известно, что именно стоит в это время.", confidence: "средняя: со слов собственника" }; }
      return { missing: [!c && "число решений в неделю", !w && "время ожидания"].filter(Boolean), howTo: "Неделю записывать каждое решение, которое ждало вас, и сколько оно ждало." };
    }
    if (goal === "sales") return { missing: ["подтвержденная конверсия в заказ", "маржинальный доход с заказа"], howTo: "Сначала посчитать доли: сколько контактов дошли до нужного человека, сколько ответили, сколько договорились о следующем шаге.", noBuy: "Оснований покупать автоматизацию обработки заявок пока недостаточно." };
    return { missing: ["описание трудности"], howTo: "Назвать одну трудность и как часто она повторяется." };
  }

  // ---------- отчет ----------
  function addDays(d, n) { const x = new Date(d); x.setDate(x.getDate() + n); return x; }
  const dateRu = d => d.toLocaleDateString("ru-RU", { day: "numeric", month: "long" });

  function salesPlan(s) {
    const sa = s.sales, aud = sa.audience ? datIve(sa.audience) : "покупателям";
    if (sa.leads === "one") return {
      decision: "Что проверить первым — что произошло с единственной заявкой и откуда она пришла",
      context: "Одна заявка не подтверждает ни задержку, ни устойчивый спрос. Важно понять источник и что ее остановило.",
      causes: ["Заявка пришла из канала, который можно повторить", "Заявка случайная, и регулярного источника обращений пока нет"],
      observe: "Откуда пришло обращение и повторяется ли этот источник",
      action: "Восстановить путь заявки: источник, первый ответ, следующий шаг. Затем сделать 10 похожих касаний в том же канале.",
      metric: "Сколько из 10 касаний дали ответ по существу",
      rule: "Если 2 и более ответа — канал рабочий, проверяем предложение. Если ответов нет — первая заявка была случайной, ищем другой канал.",
      side: "Не обещать новым покупателям условия, которые были у первой заявки, пока не ясно, почему она пришла.",
      early: "Рано решать про CRM и автоматизацию обработки заявок."
    };
    if (sa.contacted === "none") return {
      decision: "Что проверить первым — кому показать предложение и поймут ли его с первого сообщения",
      context: "Предложение пока никому не показывали. Сначала нужны первые 10–20 реакций реальных покупателей.",
      causes: ["Выбранный сегмент не видит проблемы, которую вы решаете", "Сегмент видит проблему, но предложение не объясняет, почему говорить именно с вами"],
      observe: "Сколько людей из первого сегмента ответили по существу и какой вопрос задали",
      action: "Составить список из 20 компаний первого сегмента" + (known(s, "first_segment") && s.facts.first_segment.value !== "skipped" ? " (" + short(String(s.facts.first_segment.text)) + ")" : "") + ", отправить 10 первых сообщений и записать по каждому: кто прочитал, ответил ли, какой следующий шаг.",
      metric: "Доля содержательных ответов из 10 контактов",
      rule: "Меньше 2 ответов — меняем сегмент или канал. Отвечают, но не договариваются — переписываем предложение. Договариваются о разговоре — готовим первую продажу.",
      side: "Не рассылать массово: при неудачной формулировке можно испортить первое впечатление у лучших компаний сегмента.",
      early: "Рано решать про рекламу и найм продавца."
    };
    if (sa.reaction === "interest_no_step") return {
      decision: "Что проверить первым — какой следующий шаг вы предлагаете в конце разговора",
      context: "Интерес у " + aud.replace(/ам$/, "ов") + " есть, но до встречи не доходит. Значит, доступ к покупателю уже работает.",
      causes: ["В конце разговора нет конкретного следующего шага", "Следующий шаг слишком большой для первого раза: покупателю проще отказаться"],
      observe: "Чем заканчивается каждый разговор: предложен ли конкретный шаг с датой",
      action: "В следующих 10 разговорах предлагать один маленький шаг с датой: короткий звонок, пробную поставку или расчет. Записывать, на что соглашаются.",
      metric: "Доля разговоров, закончившихся согласованным шагом с датой",
      rule: "Если доля выросла — закрепляем формулировку. Если нет — разбираем, на каком возражении разговор останавливается.",
      side: "Следить, чтобы маленький шаг не превратился в бесплатную работу без продолжения.",
      early: "Рано решать про скидки и смену цены."
    };
    // молчание / по умолчанию: образец из передаточного документа
    const staff = s.facts.recipient_role && s.facts.recipient_role.value === "staff";
    return {
      decision: "Что проверить первым — доходят ли предложения до человека, который выбирает поставщика",
      context: (known(s, "outreach_by") ? "У вас уже есть конкретная аудитория и прямой канал связи. Вы пишете " : "Вы обращаетесь ") + aud + (sa.channel ? " (" + sa.channel + ")" : "") + ". По вашим словам, ответы редкие. Пока неизвестно, сколько сообщений дошло до нужного человека и что он понял из предложения." + (staff ? " Вы отметили, что сообщения часто читает сотрудник, а не владелец." : ""),
      causes: ["Сообщения читает сотрудник, который не выбирает поставщика", "Сам владелец видит предложение, но не понимает, зачем обсуждать его сейчас"],
      observe: "Роль получателя и подтверждение получения по каждому первому контакту",
      action: "По каждому первому контакту отмечать канал, роль получателя, подтверждение получения, ответ и согласованный следующий шаг. Личные данные в отчет не нужны.",
      metric: "Доля контактов с подтвержденным получателем и доля содержательных ответов среди них",
      rule: "Если роль получателя неизвестна — сначала проверяем путь к нему. Если владельцы получают предложение, но не видят повода для разговора — проверяем новую формулировку на сопоставимой группе. Если отвечают, но не договариваются о встрече — разбираем приглашение. При единичных наблюдениях вывод остается предварительным.",
      side: "Отдельно следить за отказами от повторного контакта.",
      early: "Рано решать про покупку автоматизации обработки заявок и рекламу."
    };
  }

  const PLANS = {
    leads: s => ({
      decision: "Что проверить первым — сколько обращений остается без ответа и следующего шага",
      context: "Обращения поступают. Прежде чем покупать решение, нужна база: сколько обращений пришло и сколько получили ответ за один и тот же период.",
      causes: ["Обращения теряются до первого ответа: никто не отвечает вовремя", "Ответ есть, но после него нет следующего шага"],
      observe: "Где останавливается обращение: до первого ответа или после него",
      action: "Выгрузить обращения за последние 4 недели" + (known(s, "lead_source") ? " из источника «" + short(String(s.facts.lead_source.text)) + "»" : "") + " и отметить по каждому: время первого ответа, был ли следующий шаг, чем закончилось.",
      metric: "Доля обращений без ответа и доля без следующего шага",
      rule: "Если основная потеря до ответа — проверяем дежурство и скорость ответа. Если после ответа — разбираем, что предлагает менеджер в конце разговора.",
      side: "Не наказывать сотрудников по первой выгрузке: сначала проверить, все ли обращения туда попадают.",
      early: "Рано решать про новую CRM: сначала понять, где именно теряются обращения."
    }),
    rework: s => ({
      decision: "Что проверить первым — на каком шаге появляются ошибки, из-за которых приходится переделывать",
      context: known(s, "rework_example") ? "Последний случай: «" + short(String(s.facts.rework_example.text)) + "»." : "Переделки повторяются, но причина пока не подтверждена.",
      causes: ["Ошибка закладывается на входе: неполное задание или заказ", "Ошибка возникает в исполнении: нет проверки перед следующим шагом"],
      observe: "На каком шаге заметили ошибку и на каком она появилась",
      action: "Неделю записывать каждую переделку" + (known(s, "rework_record") ? " (" + short(String(s.facts.rework_record.text)) + ")" : "") + ": что переделали, где заметили, где появилась ошибка, сколько стоило исправить.",
      metric: "Число переделок за неделю и доля с ошибкой на входе",
      rule: "Если большинство ошибок на входе — вводим проверку комплектности задания. Если в исполнении — контрольную точку перед передачей дальше.",
      side: "Следить, чтобы новая проверка не удлинила срок выполнения заказа.",
      early: "Рано решать про замену сотрудников или оборудования."
    }),
    manual: s => ({
      decision: "Что проверить первым — сколько времени на самом деле занимает " + (known(s, "manual_task") ? "«" + short(String(s.facts.manual_task.text)) + "»" : "ручная операция") + " и какой шаг можно убрать",
      context: "Ручная операция сама по себе не доказывает потерь. Нужно увидеть, какие шаги в ней повторяются и зачем.",
      causes: ["Операция ручная, потому что данные приходят в неудобном виде", "Операция дублирует работу, которую уже делает система или другой сотрудник"],
      observe: "Какие шаги операции повторяются и откуда приходят исходные данные",
      action: "Неделю отмечать время на операцию у каждого сотрудника и записывать шаги. Выбрать один шаг, который можно убрать правилом или шаблоном без покупки софта.",
      metric: "Часы на операцию в неделю до и после изменения",
      rule: "Если один шаг дает больше половины времени — меняем его первым. Если время размазано — рассматриваем автоматизацию после второй недели замера.",
      side: "Следить за ошибками: ускорение не должно добавить исправлений.",
      early: "Рано покупать автоматизацию: сначала проверить, что операция вообще нужна в нынешнем виде."
    }),
    owner: s => ({
      decision: "Что проверить первым — какие решения можно передать команде по понятному правилу",
      context: known(s, "owner_example") ? "Пример решения, которое ждало вас: «" + short(String(s.facts.owner_example.text)) + "»." : "Часть решений ждет собственника, и команда простаивает.",
      causes: ["Нет правила: команда не знает, где граница ее полномочий", "Правило есть, но вы не доверяете результату и перепроверяете"],
      observe: "Какие типы решений повторяются чаще всего и сколько они ждут",
      action: "Неделю записывать каждое решение, которое ждало вас: тип, сколько ждало, кто мог бы решить. В конце недели выбрать два типа и написать для них правило с границей суммы или условий.",
      metric: "Число решений, ушедших через вас, и среднее ожидание",
      rule: "Если два типа решений дают больше половины ожидания — делегируем их по правилу на две недели и сверяем ошибки.",
      side: "Следить за ошибками в делегированных решениях: первые две недели проверять выборочно, а не все.",
      early: "Рано решать про найм операционного директора."
    }),
    cash: s => ({
      decision: "Что проверить первым — откуда берется разрыв: задержки оплат клиентов или ранние платежи поставщикам",
      context: known(s, "cash_example") ? "Последний случай: «" + short(String(s.facts.cash_example.text)) + "»." : "Деньги приходят позже, чем нужны.",
      causes: ["Клиенты платят позже договорного срока, и никто не напоминает", "Предоплаты поставщикам и зарплата приходятся на дни до поступлений"],
      observe: "Даты поступлений и платежей на 4 недели вперед",
      action: "Составить платежный календарь на 4 недели по реальным датам: кто должен заплатить и когда, какие платежи обязательны. Отметить дни с минусом.",
      metric: "Число дней с отрицательным остатком в календаре",
      rule: "Если минус из-за просрочек клиентов — вводим напоминания и правило отгрузки. Если из-за графика платежей — переносим платежи или договариваемся об отсрочке.",
      side: "Следить, чтобы жесткие напоминания не испортили отношения с ключевыми клиентами.",
      early: "Рано решать про кредит, пока не ясна причина разрыва."
    }),
    margin: s => ({
      decision: "Что проверить первым — на каких позициях и из-за чего снизилась маржа",
      context: known(s, "margin_example") ? "Вы назвали: «" + short(String(s.facts.margin_example.text)) + "»." : "Маржа снижается, но причина не разложена по позициям.",
      causes: ["Выросла закупочная цена, а цена продажи не пересмотрена", "Выросла доля скидок или низкомаржинальных позиций в продажах"],
      observe: "Маржа по топ-10 позициям за два периода и доля скидок",
      action: "Выгрузить цену, себестоимость и скидки по топ-10 позициям за этот и прошлый квартал. Найти позиции, где маржа упала больше всего.",
      metric: "Маржа по позициям до и после пересмотра цены или скидок",
      rule: "Если падение из-за закупки — пересматриваем цену на 2–3 позициях и смотрим спрос две недели. Если из-за скидок — вводим правило скидок.",
      side: "Следить за объемом продаж после изменения цены.",
      early: "Рано менять поставщика, пока не сравнили позиции."
    }),
    general: s => ({
      decision: "Что проверить первым — какую одну трудность разобрать",
      context: "Трудность пока не названа достаточно конкретно, чтобы выбрать проверку.",
      causes: ["—", "—"], observe: "Одна трудность и как часто она повторяется",
      action: "Записать три случая за неделю, когда бизнес потерял деньги или время, и вернуться к диагностике.",
      metric: "Число случаев за неделю", rule: "Самый частый случай становится темой следующей диагностики.", side: "—", early: "Рано решать про внедрения."
    })
  };

  function strengthsOf(s) {
    const out = [];
    const a = s.profile.automation || {};
    const auto = Object.entries(a).filter(([, v]) => v === "Автоматизировано").map(([k]) => k);
    if (auto.length) out.push({ text: "Автоматизированы: " + auto.join(", ").toLowerCase(), basis: "со слов собственника", note: "Высокая автоматизация не подтверждает эффективность." });
    if (s.sales.audience && s.sales.channel) out.push({ text: "Есть конкретная аудитория и прямой канал к ней", basis: "со слов собственника" });
    if (known(s, "outreach_by")) out.push({ text: "Собственник сам слышит реакцию покупателей", basis: "со слов собственника" });
    for (const k of ["rework_record", "manual_record", "lead_source", "cash_record", "margin_record"]) if (known(s, k) && !/нигде|никак|не ведем/.test(norm(s.facts[k].text))) out.push({ text: "Есть источник для проверки: " + short(String(s.facts[k].text)), basis: "со слов собственника" });
    if (!out.length) out.push({ text: "Вы готовы назвать трудность своими словами — это первое условие проверки", basis: "по ходу разговора" });
    return out.slice(0, 3);
  }

  function report(state, today) {
    const s = state;
    const now = today ? new Date(today) : new Date();
    const goal = s.goal || "general";
    const plan = goal === "sales" ? salesPlan(s) : (PLANS[goal] || PLANS.general)(s);
    const eco = economics(s);
    const goalsAll = [...s.goalsSeen.filter(g => g !== goal && g !== "general"), goal].filter(g => g !== "general" || goal === "general");
    const problems = goalsAll.slice(-3).reverse().map(g => {
      const facts = Object.entries(s.facts).filter(([k, f]) => !k.startsWith("skip:") && belongs(k, g) && f.value !== "skipped" && f.value !== "unknown").map(([k, f]) => ({ label: f.label, text: String(f.text), source: f.source }));
      const gaps = Object.entries(s.facts).filter(([k, f]) => (k.startsWith("skip:") && belongs(k.slice(5), g)) || (belongs(k, g) && (f.value === "skipped" || f.value === "unknown"))).map(([k, f]) => (fieldDef(g, k.replace("skip:", "")) || { label: k }).label);
      return { goal: g, title: GOALS[g].title, active: g === goal, facts, gaps: [...new Set(gaps)], money: money(s, g), hypothesis: g === goal ? plan.causes : null };
    });
    const deadline = addDays(now, 7);
    return {
      version: VERSION,
      createdAt: now.toISOString(),
      decision: plan.decision,
      context: plan.context,
      goal: GOALS[goal].title,
      company: {
        market: s.profile.marketTitle || "не выбран", activity: s.profile.activity, product: s.profile.product, buyers: s.profile.buyers, territory: s.profile.territory, year: s.profile.year,
        revenue: eco.band ? eco.band[2] : "не указана", staff: eco.staff ? (eco.staff.min === eco.staff.max ? eco.staff.min : eco.staff.min + "–" + eco.staff.max) : "не указана",
        rpp: eco.rpp ? (eco.rpp.openTop ? "от " + fmt(eco.rpp.lo) + " млн ₽ на человека (верхней границы нет)" : span(eco.rpp.lo, eco.rpp.hi) + " млн ₽ на человека") : "расчет недоступен: нужна выручка и численность больше нуля",
        rppNote: eco.rpp ? "Диапазон: минимум выручки категории / максимум численности — максимум выручки / минимум численности. Ориентир, не точная цифра." : ""
      },
      strengths: strengthsOf(s),
      problems,
      priority: { causes: plan.causes, observe: plan.observe },
      plan: { action: plan.action, owner: goal === "sales" && known(s, "outreach_by") ? "Вы лично" : "Вы или ответственный, которого вы назначите", source: sourceFor(s, goal), deadline: dateRu(deadline), metric: plan.metric, rule: plan.rule, side: plan.side, early: plan.early },
      rejected: s.rejected.map(r => r.text),
      usefulness: "После чтения вы можете своими словами назвать, что проверите, кто это сделает и какой результат изменит решение."
    };
  }
  function belongs(key, g) {
    if (g === "sales") return Object.keys(SALES_Q).includes(key) || ["audience", "outreach_by"].includes(key);
    return (BRANCHES[g] || []).some(f => f.key === key);
  }
  function sourceFor(s, g) {
    const k = { rework: "rework_record", manual: "manual_record", leads: "lead_source", cash: "cash_record", margin: "margin_record" }[g];
    if (k && known(s, k)) return String(s.facts[k].text);
    if (g === "sales") return "Таблица первых контактов: канал, роль получателя, ответ, следующий шаг";
    return "Таблица, которую вы заведете на эту неделю";
  }

  function reportText(r) {
    const L = [];
    L.push("TRUMA · ЦИФРОВАЯ ДИАГНОСТИКА · " + new Date(r.createdAt).toLocaleDateString("ru-RU"));
    L.push("", r.decision.toUpperCase(), r.context);
    L.push("", "РЫНОК И КОМПАНИЯ", "Рынок: " + r.company.market, "Продукт: " + (r.company.product || "—") + " · Покупатели: " + (r.company.buyers || "—") + " · Территория: " + (r.company.territory || "—"), "Выручка: " + r.company.revenue + " · Численность: " + r.company.staff, "Выручка на человека: " + r.company.rpp);
    L.push("", "СИЛЬНЫЕ СТОРОНЫ", ...r.strengths.map(x => "· " + x.text + " (" + x.basis + ")"));
    L.push("", "ТРУДНОСТИ");
    for (const p of r.problems) {
      L.push("· " + p.title + (p.active ? " — приоритет" : ""));
      for (const f of p.facts) L.push("   " + f.label + ": " + f.text + " [" + f.source + "]");
      if (p.money.missing) L.push("   Деньги: посчитать пока нельзя. Не хватает: " + p.money.missing.join(", ") + ". Как получить: " + p.money.howTo + (p.money.noBuy ? " " + p.money.noBuy : ""));
      else L.push("   " + p.money.label + ": " + (p.money.hoursOnly ? span(p.money.lo, p.money.hi) + " ч в месяц" : span(p.money.lo, p.money.hi, rub) + " в месяц") + ". Формула: " + p.money.formula + ". Уверенность: " + p.money.confidence + ". " + p.money.note);
    }
    L.push("", "ДВЕ ВОЗМОЖНЫЕ ПРИЧИНЫ", "1. " + r.priority.causes[0], "2. " + r.priority.causes[1], "Что поможет выбрать: " + r.priority.observe);
    L.push("", "ПЛАН НА 7 ДНЕЙ (до " + r.plan.deadline + ")", "Действие: " + r.plan.action, "Ответственный: " + r.plan.owner, "Источник: " + r.plan.source, "Показатель: " + r.plan.metric, "Как принять решение: " + r.plan.rule, "Нежелательный эффект: " + r.plan.side, "Пока рано: " + r.plan.early);
    if (r.rejected.length) L.push("", "СНЯТЫЕ ПРЕДПОЛОЖЕНИЯ", ...r.rejected.map(x => "· " + x));
    return L.join("\n");
  }

  const API = { VERSION, newState, setProfile, economics, seedGoal, start, turn, report, reportText, money, bandFor, parseStaff, revenuePerPerson, REVENUE_BANDS, GOALS, detectGoal, norm, _parse: { parseRub, parseCount, parseHours, parseRate } };
  if (typeof module !== "undefined" && module.exports) module.exports = API; else root.TrumaEngine = API;
})(typeof globalThis !== "undefined" ? globalThis : this);
