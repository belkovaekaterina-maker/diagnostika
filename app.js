/* Truma · интерфейс цифровой диагностики. Логика решения — в engine.js, рынок — в market.js. */
(function () {
  "use strict";
  const E = window.TrumaEngine, M = window.TrumaMarket;
  const CFG = Object.assign({ price_rub: null, checkout_enabled: false, lead_email: "ai@truma.pro", booking_title: "Записаться на личный разбор" }, window.TRUMA_CONFIG || {});
  const KEY = "truma-digital-v1";
  const app = document.getElementById("app");
  const esc = x => String(x == null ? "" : x).replace(/\u0451/g, "\u0435").replace(/\u0401/g, "\u0415").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const $ = (sel, el) => (el || document).querySelector(sel);
  const SCREENS = [["welcome", "Начало"], ["market", "1. Рынок"], ["company", "2. Компания"], ["talk", "3. Разговор"], ["report", "4. Что проверить"]];

  // ---------- хранение ----------
  const store = {
    load() { try { return JSON.parse(localStorage.getItem(KEY)); } catch (e) { return null; } },
    save(v) { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch (e) {} },
    clear() { try { localStorage.removeItem(KEY); } catch (e) {} }
  };
  let ui = store.load() || { screen: "welcome", eng: E.newState(), started: false, intro: "" };
  if (!ui.eng || ui.eng.v !== E.VERSION) ui = { screen: "welcome", eng: E.newState(), started: false, intro: "" };
  const save = () => store.save(ui);

  // ---------- сервер и модель ----------
  const server = { ok: false, model: false, modelName: "" };
  async function detectServer() {
    if (!/^https?:/.test(location.protocol) || CFG.server_api === false) return;
    try {
      const r = await fetch("api/health", { cache: "no-store" });
      if (!r.ok) return;
      const j = await r.json();
      if (j.service !== "truma-digital") return;
      server.ok = true; server.model = !!j.model; server.modelName = j.modelName || "";
      setStatus();
    } catch (e) {}
  }
  function setStatus() {
    $("#dot").classList.toggle("on", server.model);
    $("#statusText").textContent = server.model ? "Подключена модель " + server.modelName + " · правила Truma проверяют каждый ход" : (server.ok ? "Сервер Truma · правила Truma" : "Правила Truma · ответы остаются в браузере");
  }

  function toast(t) { const el = $("#toast"); el.textContent = t; el.classList.add("on"); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove("on"), 1900); }

  // ---------- навигация ----------
  function canOpen(id) {
    const p = ui.eng.profile;
    if (id === "welcome" || id === "market") return true;
    if (id === "company") return !!(p.market || p.marketTitle);
    if (id === "talk") return !!(p.market || p.marketTitle);
    if (id === "report") return ui.started && Object.keys(ui.eng.facts).length > 0;
    return false;
  }
  function renderSteps() {
    const nav = $("#steps");
    if (ui.screen === "welcome") { nav.innerHTML = ""; return; }
    nav.innerHTML = SCREENS.slice(1).map(([id, t]) => `<button type="button" data-go="${id}" ${ui.screen === id ? 'aria-current="step"' : ""} ${canOpen(id) ? "" : "disabled"}>${t}</button>`).join("");
  }
  function go(id) { if (!canOpen(id)) return; ui.screen = id; save(); render(); window.scrollTo({ top: 0 }); }
  document.addEventListener("click", e => {
    const b = e.target.closest("[data-go]");
    if (b) { e.preventDefault(); go(b.dataset.go); }
  });
  $("#home").addEventListener("click", e => { e.preventDefault(); go("welcome"); });

  function render() {
    renderSteps();
    ({ welcome, market, company, talk, report })[ui.screen]();
  }

  // ---------- 0. начало ----------
  function welcome() {
    const resume = ui.started || ui.eng.profile.marketTitle;
    app.innerHTML = `
    <section class="hero">
      <div>
        <p class="eyebrow">Цифровая диагностика для собственника</p>
        <h1>С чего начать изменения в вашей компании?</h1>
        <p class="lead">Расскажите, что продаете, кому и где. Truma сопоставит ваши ответы с доступными данными рынка, поможет оценить до трех проблем в деньгах и покажет, что проверить в первую очередь.</p>
        <label class="field" style="max-width:620px;margin-top:22px"><span>Что сейчас беспокоит больше всего · можно пропустить</span>
          <textarea id="intro" rows="2" placeholder="Например: у меня не настроены продажи">${esc(ui.intro)}</textarea></label>
        <div class="row" style="margin-top:16px">
          <button class="btn big" id="begin">${resume ? "Продолжить диагностику" : "Начать диагностику"}</button>
          ${resume ? '<button class="btn ghost" id="restart">Начать заново</button>' : ""}
        </div>
      </div>
      <img src="img/ekaterina.png" alt="Екатерина Ковалева, основатель Truma" width="260" height="260">
    </section>
    <div class="facts">
      <div><b>Одно решение на неделю</b>Не список советов, а одна проверка: что сделать, кто сделает и какой результат изменит план.</div>
      <div><b>Видно, откуда каждая цифра</b>Что сказали вы, что взято из Росстата и ФНС, что посчитано и что пока гипотеза.</div>
      <div><b>Без данных клиентов</b>Достаточно ваших оценок и диапазонов. Можно ответить «не знаю» или пропустить вопрос.</div>
    </div>`;
    $("#begin").onclick = () => {
      const intro = $("#intro").value.trim();
      if (intro && intro !== ui.intro) { ui.intro = intro; ui.eng = E.seedGoal(ui.eng, intro); }
      go("market");
    };
    const rs = $("#restart");
    if (rs) rs.onclick = () => { if (confirm("Начать заново? Ответы в этом браузере будут удалены.")) { store.clear(); ui = { screen: "welcome", eng: E.newState(), started: false, intro: "" }; render(); } };
  }

  // ---------- 1. рынок ----------
  function marketLabel(id) {
    const c = M.catalog.codes[id];
    return (c || M.catalog.sections[id] ? id + " · " : "") + (M.labels[id] || id);
  }
  function market() {
    const p = ui.eng.profile;
    const bands = E.REVENUE_BANDS.map((b, i) => `<option value="${i}" ${p.revenueBand === i ? "selected" : ""}>${b[2]}</option>`).join("");
    app.innerHTML = `
    <section class="card stack">
      <div><p class="eyebrow">Шаг 1 из 4</p><h2>На каком рынке вы работаете?</h2><p class="muted">Пишите бытовыми словами: «кофейня», «стоматология», «поставка зерна». Можно указать код ОКВЭД.</p></div>
      <label class="field"><span>Ваша деятельность</span><input id="q" type="search" autocomplete="off" placeholder="Например, общепит или 86.23" value="${esc(p.marketQuery || "")}"></label>
      <div class="picks" id="picks"></div>
      <div id="chosen"></div>
      <div id="activityBox"></div>
      <div class="grid2">
        <label class="field"><span>Что вы продаете</span><input id="product" maxlength="160" placeholder="Например, кофейное зерно" value="${esc(p.product)}"></label>
        <label class="field"><span>Кому</span><input id="buyers" maxlength="160" placeholder="Например, владельцы кофеен" value="${esc(p.buyers)}"></label>
        <label class="field"><span>Где</span><input id="territory" maxlength="120" placeholder="Например, Москва и область" value="${esc(p.territory)}"></label>
        <label class="field"><span>Год, за который даете цифры</span><select id="year">${[2026, 2025, 2024].map(y => `<option ${+p.year === y ? "selected" : ""}>${y}</option>`).join("")}</select></label>
        <label class="field"><span>Выручка за этот год</span><select id="band"><option value="">Выберите диапазон</option>${bands}</select><div class="hint">Сумму на границе относите к меньшему диапазону: 100 млн ₽ — это «10–100 млн ₽».</div></label>
        <label class="field"><span>Или точная выручка, млн ₽ · необязательно</span><input id="revExact" inputmode="decimal" placeholder="Например, 100" value="${p.revenueExact == null ? "" : esc(p.revenueExact)}"></label>
      </div>
      <div id="marketReview"></div>
      <div class="row between noprint"><button class="btn ghost" data-go="welcome">Назад</button><button class="btn" id="next1">Дальше: компания</button></div>
      <p class="small note err" id="err1" hidden></p>
    </section>`;
    const q = $("#q");
    const showPicks = () => {
      const hits = q.value.trim() ? M.searchMarkets(q.value).slice(0, 10) : Object.keys(M.markets).slice(0, 10).map(id => ({ id }));
      $("#picks").innerHTML = hits.length ? hits.map(h => `<button type="button" class="pick" data-id="${esc(h.id)}" aria-pressed="${p.market === h.id}">${esc(marketLabel(h.id))}</button>`).join("") + `<button type="button" class="pick" data-id="other" aria-pressed="${p.market === "other"}">Моей ниши нет в списке</button>` : `<span class="small muted">Ничего не нашлось. Попробуйте другое слово или выберите «Моей ниши нет в списке».</span> <button type="button" class="pick" data-id="other">Моей ниши нет в списке</button>`;
    };
    q.addEventListener("input", () => { ui.eng.profile.marketQuery = q.value; save(); showPicks(); });
    $("#picks").addEventListener("click", e => {
      const b = e.target.closest(".pick"); if (!b) return;
      const id = b.dataset.id;
      ui.eng = E.setProfile(ui.eng, { market: id, marketTitle: id === "other" ? (q.value.trim() || "Своя ниша") : M.labels[id] || id, activity: "" });
      save(); market(); renderSteps();
    });
    showPicks();
    if (p.market) {
      $("#chosen").innerHTML = `<p class="small">Выбрано: <b>${esc(p.market === "other" ? p.marketTitle + " · своя ниша" : marketLabel(p.market))}</b></p>`;
      const acts = p.market !== "other" ? M.activityChoices(p.market) : [];
      if (acts.length) {
        $("#activityBox").innerHTML = `<label class="field"><span>Уточните основную деятельность · необязательно</span><select id="activity"><option value="">По выбранному рынку</option>${acts.slice(0, 200).map(a => `<option value="${esc(a)}" ${p.activity === a ? "selected" : ""}>${esc(marketLabel(a))}</option>`).join("")}</select></label>`;
        $("#activity").onchange = e => { ui.eng = E.setProfile(ui.eng, { activity: e.target.value }); save(); reviewMarket(); };
      }
    }
    for (const id of ["product", "buyers", "territory"]) $("#" + id).addEventListener("change", e => { ui.eng = E.setProfile(ui.eng, { [id]: e.target.value.trim() }); save(); reviewMarket(); });
    $("#year").onchange = e => { ui.eng = E.setProfile(ui.eng, { year: +e.target.value }); save(); };
    $("#band").onchange = e => { ui.eng = E.setProfile(ui.eng, { revenueBand: e.target.value === "" ? null : +e.target.value, revenueExact: null }); $("#revExact").value = ""; save(); };
    $("#revExact").addEventListener("change", e => {
      const v = parseFloat(e.target.value.replace(",", "."));
      if (isFinite(v) && v >= 0) { ui.eng = E.setProfile(ui.eng, { revenueExact: v }); $("#band").value = ui.eng.profile.revenueBand; } else ui.eng = E.setProfile(ui.eng, { revenueExact: null });
      save();
    });
    $("#next1").onclick = () => {
      const pp = ui.eng.profile, miss = [];
      if (!pp.market) miss.push("рынок");
      if (pp.revenueBand == null) miss.push("диапазон выручки");
      if (miss.length) { const el = $("#err1"); el.hidden = false; el.textContent = "Не хватает: " + miss.join(", ") + "."; return; }
      go("company");
    };
    reviewMarket();
  }

  function reviewMarket() {
    const p = ui.eng.profile, box = $("#marketReview");
    if (!box || !p.market) { if (box) box.innerHTML = ""; return; }
    const id = p.activity || p.market;
    const card = M.card(p.market);
    const bm = p.market === "other" ? [] : M.benchmarks(id);
    let html = `<div class="stack"><h3>Что происходит на вашем рынке</h3>`;
    if (card) {
      html += `<div class="grid3"><div class="metric"><b>${esc(card.amount)}</b><small>${esc(card.name)} · ${esc(card.year)}</small></div>
      <div class="metric"><b>${esc(card.change)}</b><small>Динамика к прошлому году, ${esc(card.basis)}</small></div>
      <div class="metric"><b style="font-size:16px">${esc(card.source)}</b><small><a href="${esc(card.url)}" target="_blank" rel="noopener">Открыть источник</a></small></div></div>
      <p class="note small">Это объем всего рынка «${esc(card.name)}», а не спрос на ваш продукт${p.territory ? " в регионе «" + esc(p.territory) + "»" : ""}. Отраслевой ориентир помогает понять фон, но не заменяет оценку вашей ниши.</p>`;
    } else {
      html += `<p class="note warn small"><b>Нет прямой оценки этой ниши.</b> Чтобы оценить ее, не хватает трех цифр для одной территории: числа подходящих поставщиков, продаж на одного поставщика за год и средней цены продажи. Ниже можно посчитать сценарий.</p>`;
    }
    html += `<details ${p.scenario ? "open" : ""}><summary class="small"><b>Посчитать сценарий емкости ниши</b></summary>
      <div class="grid3" style="margin-top:10px">
        <label class="field"><span>Поставщиков на вашей территории</span><input id="sc1" inputmode="decimal" placeholder="Например, 40–60" value="${esc((p.scenario || {}).a || "")}"></label>
        <label class="field"><span>Продаж у одного за год</span><input id="sc2" inputmode="decimal" placeholder="Например, 300–500" value="${esc((p.scenario || {}).b || "")}"></label>
        <label class="field"><span>Средняя цена продажи, ₽</span><input id="sc3" inputmode="decimal" placeholder="Например, 15000" value="${esc((p.scenario || {}).c || "")}"></label>
      </div><p class="small" id="scOut"></p></details>`;
    if (bm.length) html += `<div class="grid2">${bm.map(g => `<div class="metric"><small>${esc(g.group)} · 2025 · ${esc(g.scope)}</small>${g.items.map(([n, v]) => `<div class="row between small" style="margin-top:6px"><span>${esc(n)}</span><b style="font-size:17px">${/отр/i.test(v) ? "убыточность" : esc(v) + "%"}</b></div>`).join("")}</div>`).join("")}</div><p class="hint">Источник: таблицы ФНС для оценки налоговых рисков за 2025 год. Это средние по отрасли, а не норма для вашей компании.</p>`;
    html += `</div>`;
    box.innerHTML = html;
    const calc = () => {
      const r = v => { const m = String(v).replace(/\s/g, "").replace(/,/g, ".").match(/^(\d+(?:\.\d+)?)(?:[-–—](\d+(?:\.\d+)?))?$/); return m ? [+m[1], +(m[2] || m[1])] : null; };
      const a = r($("#sc1").value), b = r($("#sc2").value), c = r($("#sc3").value);
      const out = $("#scOut");
      if (!a || !b || !c) { out.textContent = "Введите три числа или диапазона."; ui.eng.profile.scenario = null; save(); return; }
      const lo = a[0] * b[0] * c[0], hi = a[1] * b[1] * c[1];
      const f = n => new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 1 }).format(n / 1e6);
      out.innerHTML = `<b>Сценарий: ${lo === hi ? f(lo) : f(lo) + "–" + f(hi)} млн ₽ в год.</b> Поставщики × продажи на поставщика × цена. Это допущения, а не наблюдаемая статистика.`;
      ui.eng.profile.scenario = { a: $("#sc1").value, b: $("#sc2").value, c: $("#sc3").value, lo, hi }; save();
    };
    for (const i of ["sc1", "sc2", "sc3"]) $("#" + i).addEventListener("input", calc);
    if (p.scenario) calc();
  }

  // ---------- 2. компания ----------
  function company() {
    const p = ui.eng.profile;
    const a = p.automation || {};
    app.innerHTML = `
    <section class="card stack">
      <div><p class="eyebrow">Шаг 2 из 4</p><h2>Как устроена компания?</h2><p class="muted">Численность за тот же год, что и выручка. Можно диапазоном.</p></div>
      <div class="grid2">
        <label class="field"><span>Средняя численность, человек</span><input id="staff" inputmode="numeric" placeholder="Например, 20 или 10–25" value="${esc(p.staffText)}"></label>
        <div class="metric" id="rpp"></div>
      </div>
      <div><h3>Как выполняется работа по направлениям</h3><p class="small muted">Ручная работа сама по себе не доказывает потерь. Высокая автоматизация не подтверждает эффективность. Это нужно, чтобы понять, где искать.</p>
      <div class="auto">${M.functions.map(f => `<label>${esc(f)}<select data-fn="${esc(f)}"><option value="">—</option>${M.levels.map(l => `<option ${a[f] === l ? "selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div></div>
      <div class="row between noprint"><button class="btn ghost" data-go="market">Назад</button><button class="btn" id="next2">Дальше: разговор</button></div>
    </section>`;
    const upd = () => {
      const e = E.economics(ui.eng);
      const f = n => new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 2 }).format(n);
      $("#rpp").innerHTML = e.rpp ? `<b>${e.rpp.openTop ? "от " + f(e.rpp.lo) : f(e.rpp.lo) + "–" + f(e.rpp.hi)} млн ₽</b><small>Выручка на человека в год. Диапазон из категории выручки ${esc(e.band[2])} и численности: без ложной точности.</small>` : `<b style="font-size:16px">Выручка на человека</b><small>${ui.eng.profile.revenueBand == null ? "Укажите выручку на шаге 1." : "Укажите численность больше нуля — тогда покажем диапазон."}</small>`;
    };
    $("#staff").addEventListener("input", e => { ui.eng = E.setProfile(ui.eng, { staffText: e.target.value.trim() }); save(); upd(); });
    app.querySelectorAll("select[data-fn]").forEach(s => s.onchange = () => { ui.eng.profile.automation = Object.assign({}, ui.eng.profile.automation, { [s.dataset.fn]: s.value }); save(); });
    $("#next2").onclick = () => go("talk");
    upd();
  }

  // ---------- 3. разговор ----------
  let busy = false, lastError = null;
  function talk() {
    if (!ui.started) {
      const r = E.start(ui.eng);
      ui.eng = r.state; ui.started = true; save();
    }
    const s = ui.eng;
    app.innerHTML = `
    <div class="chatgrid">
      <section class="card chat">
        <div class="msgs" id="msgs"></div>
        <div class="typing" id="typing" hidden>Truma думает…</div>
        <div class="composer noprint">
          <p class="note err small" id="modelErr" hidden></p>
          <textarea id="say" rows="2" placeholder="Ответьте своими словами. Можно «не знаю» или «пропустим»."></textarea>
          <div class="row between" style="margin-top:10px">
            <div class="row">
              <button class="chip" data-say="Не знаю">Не знаю</button>
              <button class="chip" data-say="Пропустим">Пропустим</button>
              <button class="chip" data-say="Что вы имеете в виду?">Поясните вопрос</button>
            </div>
            <div class="row"><button class="btn ghost" id="toReport" ${Object.keys(s.facts).length ? "" : "disabled"}>К результату</button><button class="btn" id="send">Ответить</button></div>
          </div>
        </div>
      </section>
      <aside class="card trace" id="trace"></aside>
    </div>`;
    drawMsgs(); drawTrace();
    const say = $("#say");
    if (lastError) { say.value = lastError.text; showModelErr(lastError.msg); }
    say.addEventListener("keydown", e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } });
    $("#send").onclick = send;
    $("#toReport").onclick = () => go("report");
    app.querySelectorAll("[data-say]").forEach(b => b.onclick = () => { say.value = b.dataset.say; send(); });
    say.focus({ preventScroll: true });
  }
  function drawMsgs() {
    const box = $("#msgs");
    box.innerHTML = ui.eng.history.map(m => `<div class="msg ${m.who}"><span class="who">${m.who === "truma" ? "Truma" : "Вы"}</span>${esc(m.text)}</div>`).join("") +
      (ui.eng.done ? `<div class="msg truma"><span class="who">Truma</span>Результат готов. <a href="#" data-go="report">Открыть «Что проверить первым»</a></div>` : "");
    box.scrollTop = box.scrollHeight;
  }
  function drawTrace() {
    const s = ui.eng, t = s.trace[s.trace.length - 1];
    const facts = Object.entries(s.facts).filter(([k, f]) => !k.startsWith("skip:") && k !== "goal_words" && f.value !== "skipped" && f.value !== "unknown");
    const gaps = Object.entries(s.facts).filter(([k, f]) => k.startsWith("skip:") || f.value === "skipped" || f.value === "unknown");
    const goal = s.goal && E.GOALS[s.goal] ? E.GOALS[s.goal].title : "Пока не определена";
    $("#trace").innerHTML = `
      <h3>Что услышала Truma</h3>
      <p class="small"><span class="eyebrow">Цель</span><br><b>${esc(goal)}</b></p>
      ${t ? `<p class="small"><span class="eyebrow">Последняя реплика</span><br>${t.intents.map(i => `<span class="tag">${esc(INTENT[i] || i)}</span>`).join("")}</p><ul class="small">${t.heard.map(h => `<li>${esc(h)}</li>`).join("") || "<li>Новых фактов нет</li>"}</ul>` : ""}
      ${t && t.why ? `<p class="small"><span class="eyebrow">Почему этот вопрос</span><br>${esc(t.why)}</p>` : ""}
      <p class="small"><span class="eyebrow">Известно</span></p><ul class="small">${facts.map(([, f]) => `<li><b>${esc(f.label)}:</b> ${esc(String(f.text).slice(0, 90))} <span class="src">${esc(f.source)}</span></li>`).join("") || "<li class='muted'>Пока ничего</li>"}</ul>
      ${s.rejected.length ? `<p class="small"><span class="eyebrow">Снятые предположения</span><br>${s.rejected.map(r => `<span class="tag x">${esc(r.text)}</span>`).join("")}</p>` : ""}
      ${gaps.length ? `<p class="small muted">Пробелов: ${gaps.length}. В отчете будет способ их измерить.</p>` : ""}`;
  }
  const INTENT = { start: "начало", answer: "ответ", correction: "поправка", clarify: "просьба пояснить", counter: "встречный вопрос", switch_goal: "смена цели", goal_found: "тема найдена", unknown: "не знаю", skip: "пропуск", already: "уже говорил", empty: "пусто" };
  function showModelErr(msg) {
    const el = $("#modelErr"); if (!el) return;
    el.hidden = false;
    el.innerHTML = esc(msg) + ' <button class="chip" id="retry">Повторить</button> <button class="chip" id="rules">Продолжить на правилах Truma</button>';
    $("#retry").onclick = () => { el.hidden = true; send(); };
    $("#rules").onclick = () => { el.hidden = true; server.model = false; setStatus(); send(); };
  }
  async function send() {
    if (busy) return;
    const say = $("#say"), text = say.value.trim();
    if (!text) { say.focus(); return; }
    busy = true; $("#typing").hidden = false; $("#send").disabled = true;
    let res = null;
    try {
      if (server.model) {
        const r = await fetch("api/turn", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ state: ui.eng, text }) });
        const j = await r.json().catch(() => ({}));
        if (!r.ok || !j.state) throw new Error(j.error || "Модель не ответила");
        res = j;
      } else {
        res = E.turn(ui.eng, text);
      }
    } catch (e) {
      // Ответ не теряем и не переходим к следующему вопросу сами.
      lastError = { text, msg: "Модель не ответила (" + (e.message || "ошибка") + "). Ваш ответ сохранен, шаг не изменился." };
      busy = false; $("#typing").hidden = true; $("#send").disabled = false;
      showModelErr(lastError.msg);
      return;
    }
    lastError = null;
    ui.eng = res.state; save();
    say.value = "";
    busy = false; $("#typing").hidden = true; $("#send").disabled = false;
    $("#toReport").disabled = !Object.keys(ui.eng.facts).length;
    drawMsgs(); drawTrace(); renderSteps();
    say.focus({ preventScroll: true });
  }

  // ---------- 4. результат ----------
  function report() {
    const r = E.report(ui.eng);
    ui.lastReport = r; save();
    const p = ui.eng.profile;
    const card = p.market && p.market !== "other" ? M.card(p.market) : null;
    const rub = n => new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 0 }).format(Math.round(n)) + " ₽";
    const sp = (a, b, f) => (Math.round(a) === Math.round(b) ? f(a) : f(a) + "–" + f(b));
    const moneyHtml = m => m.missing
      ? `<div class="money"><b>Деньги: посчитать пока нельзя.</b> Не хватает: ${esc(m.missing.join(", "))}.<br><span class="muted">Как получить цифру:</span> ${esc(m.howTo)}${m.noBuy ? `<br><b>${esc(m.noBuy)}</b>` : ""}</div>`
      : `<div class="money"><span class="eyebrow">${esc(m.label)}</span><br><b class="sum">${m.hoursOnly ? sp(m.lo, m.hi, n => new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 0 }).format(n)) + " ч в месяц" : sp(m.lo, m.hi, rub) + " в месяц"}</b><br><span class="small">Формула: ${esc(m.formula)}. Уверенность: ${esc(m.confidence)}.</span><br><span class="small muted">${esc(m.note)}</span></div>`;
    app.innerHTML = `
    <article class="report stack">
      <section class="first">
        <p class="eyebrow">Цифровая диагностика Truma · ${new Date(r.createdAt).toLocaleDateString("ru-RU")}</p>
        <h1>${esc(r.decision)}</h1>
        <p>${esc(r.context)}</p>
        <div class="row noprint" style="margin-top:18px">
          <button class="btn" style="background:#fff;color:var(--ink);border-color:#fff" id="book">${esc(CFG.booking_title)}</button>
          <button class="btn ghost" style="color:#fff;border-color:#fff" id="print">Сохранить PDF</button>
          <button class="btn ghost" style="color:#fff;border-color:#fff" id="copy">Скопировать текст</button>
        </div>
      </section>

      <section class="card">
        <p class="eyebrow">План на 7 дней · до ${esc(r.plan.deadline)}</p>
        <div class="plan">
          <div class="wide"><b>Что сделать</b>${esc(r.plan.action)}</div>
          <div><b>Кто</b>${esc(r.plan.owner)}</div>
          <div><b>Источник</b>${esc(r.plan.source)}</div>
          <div><b>Показатель</b>${esc(r.plan.metric)}</div>
          <div><b>Нежелательный эффект</b>${esc(r.plan.side)}</div>
          <div class="wide"><b>Как принять решение</b>${esc(r.plan.rule)}</div>
          <div class="wide" style="background:var(--amber-bg)"><b>Какое решение пока рано принимать</b>${esc(r.plan.early)}</div>
        </div>
      </section>

      <section class="card">
        <p class="eyebrow">Почему именно это</p>
        <h2>Две возможные причины</h2>
        <div class="causes"><div>${esc(r.priority.causes[0])}</div><div>${esc(r.priority.causes[1])}</div></div>
        <p class="small"><b>Что поможет выбрать между ними:</b> ${esc(r.priority.observe)}. Если данных мало, вывод остается предварительным.</p>
        ${r.rejected.length ? `<p class="small muted">Снятые предположения: ${r.rejected.map(esc).join("; ")}.</p>` : ""}
      </section>

      <section class="card stack">
        <p class="eyebrow">Трудности и цена вопроса</p>
        ${r.problems.map(pb => `<div class="prob ${pb.active ? "active" : ""}"><h3>${esc(pb.title)}${pb.active ? ' <span class="tag">приоритет</span>' : ""}</h3>
          ${pb.facts.length ? `<dl>${pb.facts.map(f => `<dt>${esc(f.label)}</dt><dd>${esc(f.text)} <span class="src">со слов собственника · ${esc(f.source)}</span></dd>`).join("")}</dl>` : '<p class="small muted">Фактов пока нет.</p>'}
          ${pb.gaps.length ? `<p class="small muted" style="margin-top:8px">Пробелы: ${pb.gaps.map(esc).join(", ")}.</p>` : ""}
          ${moneyHtml(pb.money)}</div>`).join("")}
        <p class="hint">Пересекающиеся потери не складываем: итоговой суммы «по всем проблемам» нет намеренно.</p>
      </section>

      <section class="card stack">
        <p class="eyebrow">Рынок и компания</p>
        <div class="grid2">
          <div class="metric"><small>Рынок</small><b style="font-size:18px">${esc(r.company.market)}</b><small>${esc([r.company.product, r.company.buyers, r.company.territory].filter(Boolean).join(" · ") || "Продукт, покупатели и территория не указаны")}</small></div>
          <div class="metric"><small>Выручка на человека · ${esc(r.company.revenue)}, ${esc(r.company.staff)} чел.</small><b style="font-size:18px">${esc(r.company.rpp)}</b><small>${esc(r.company.rppNote)}</small></div>
        </div>
        ${card ? `<p class="small">Фон рынка: ${esc(card.name)} — ${esc(card.amount)}, ${esc(card.change)} за ${esc(card.year)} (${esc(card.basis)}). <a href="${esc(card.url)}" target="_blank" rel="noopener">${esc(card.source)}</a>. Это отраслевой ориентир, а не спрос на ваш продукт.</p>` : `<p class="small muted">Прямой оценки вашей ниши нет.${p.scenario && p.scenario.lo ? " Ваш сценарий емкости: " + esc(sp(p.scenario.lo / 1e6, p.scenario.hi / 1e6, n => new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 1 }).format(n))) + " млн ₽ в год — допущения, а не статистика." : ""}</p>`}
        <h3>Сильные стороны</h3>
        <ul>${r.strengths.map(s => `<li>${esc(s.text)} <span class="src">${esc(s.basis)}</span>${s.note ? `<br><span class="small muted">${esc(s.note)}</span>` : ""}</li>`).join("")}</ul>
      </section>

      <section class="card cta noprint">
        <img src="img/ekaterina.png" alt="" width="96" height="96">
        <div><h3>Хотите разобрать результат вместе?</h3><p class="muted">Екатерина Ковалева, основатель Truma, 10 лет совладелица инженерной компании. На личном разборе выберете, с чего начать, и договоритесь, как проверить результат. Результат диагностики полноценный и без этой встречи.</p>
        <div class="row"><button class="btn" id="book2">${esc(CFG.booking_title)}</button><button class="btn ghost" data-go="talk">Вернуться к ответам</button></div></div>
      </section>
      <p class="small muted">${esc(r.usefulness)} Если вместо этого получился только общий совет — напишите нам, это ошибка диагностики.</p>
    </article>`;
    $("#print").onclick = () => window.print();
    $("#copy").onclick = async () => { const t = E.reportText(r); try { await navigator.clipboard.writeText(t); toast("Текст отчета скопирован"); } catch (e) { const ta = document.createElement("textarea"); ta.value = t; document.body.appendChild(ta); ta.select(); try { document.execCommand("copy"); toast("Текст отчета скопирован"); } catch (_) { toast("Не удалось скопировать"); } ta.remove(); } };
    $("#book").onclick = $("#book2").onclick = openLead;
  }

  // ---------- заявка на разбор ----------
  function openLead() {
    const d = $("#leadDialog");
    $("#leadNote").hidden = true;
    if (typeof d.showModal === "function") d.showModal(); else d.setAttribute("open", "");
  }
  $("#leadForm").addEventListener("submit", async e => {
    const f = e.target, btn = e.submitter;
    if (!btn || btn.value !== "send") return;
    e.preventDefault();
    if (!f.reportValidity()) return;
    const lead = { name: f.name.value.trim(), contact: f.contact.value.trim(), comment: f.comment.value.trim(), goal: ui.eng.goal, market: ui.eng.profile.marketTitle, createdAt: new Date().toISOString() };
    const text = f.attach.checked && ui.lastReport ? E.reportText(ui.lastReport) : "";
    const note = $("#leadNote");
    const endpoint = server.ok ? "api/lead" : (CFG.lead_endpoint || "");
    if (endpoint) {
      try {
        btn.disabled = true;
        const r = await fetch(endpoint, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ lead, report: text, consent: f.consent.checked, website: f.website ? f.website.value : "" }) });
        btn.disabled = false;
        if (!r.ok) throw new Error();
        note.hidden = false; note.className = "small note"; note.textContent = "Заявка отправлена. Екатерина свяжется с вами по указанному контакту.";
        btn.disabled = true; setTimeout(() => { $("#leadDialog").close(); btn.disabled = false; }, 1800);
        return;
      } catch (err) { /* ниже письмо */ }
    }
    const body = "Здравствуйте! Хочу записаться на личный разбор.\n\nИмя: " + lead.name + "\nКонтакт: " + lead.contact + (lead.comment ? "\nВопрос: " + lead.comment : "") + (text ? "\n\n" + text : "");
    const href = "mailto:" + CFG.lead_email + "?subject=" + encodeURIComponent("Личный разбор после цифровой диагностики") + "&body=" + encodeURIComponent(body.slice(0, 1800));
    note.hidden = false; note.className = "small note warn";
    btn.disabled = false;
    note.innerHTML = 'Отправьте заявку удобным способом: <a href="' + href + '">письмом Екатерине</a>' + (CFG.telegram ? ' или <a href="' + CFG.telegram + '" target="_blank" rel="noopener">в Telegram</a>' : '') + '. Сообщение отправляете вы сами. Полный текст отчета можно скопировать кнопкой «Скопировать текст».';
  });

  detectServer();
  render();
})();
