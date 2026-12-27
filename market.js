/* Truma · рыночный справочник. Перенесено из декабрьского кабинета (studio/web/app.js, expressDiagnostic). */
(function(root){
"use strict";
const catalog = (typeof module!=="undefined" && module.exports) ? require("./market-data.json") : root.TRUMA_CATALOG;
  const markets = {
    online: ["Интернет-торговля", "11,5 трлн ₽", "+28%", "2025", "в текущих ценах", "АКИТ", "https://akit.ru/news/11-5-trln-rublej-akit-podvela-itogi-internet-torgovli-za-2025-god"],
    ads: ["Реклама в медиа", "981,6 млрд ₽", "+8,5%", "2025", "в текущих ценах", "АКАР", "https://akarussia.ru/volumes/obem-rynka-marketingovyh-kommunikacij-v-2025-godu/"],
    retail: ["Розничная торговля", "55,79 трлн ₽", "+7,7%", "2024", "в сопоставимых ценах", "Росстат", "https://rosstat.gov.ru/storage/mediabank/Torgov_2025.pdf#page=34"]
  };
  const functions = ["Маркетинг и привлечение", "Продажи", "Производство или оказание услуги", "Закупки и снабжение", "Склад и доставка", "Поддержка и удержание клиентов", "Финансы и учет", "Персонал и найм", "Управление и аналитика"];
  const levels = ["Вручную", "Частично автоматизировано", "Автоматизировано", "Не знаю", "Не применимо"];
  const kinds = [
    ["Ручная работа", "Человеко-часы в месяц", "Стоимость часа для компании, ₽", "стоимость занятого времени"],
    ["Брак или переделки", "Случаи в месяц", "Прямые расходы на случай, ₽", "прямые расходы"],
    ["Упущенные сделки", "Упущенные сделки в месяц", "Маржинальный доход со сделки, ₽", "потенциально упущенный маржинальный доход"]
  ];
  const esc = x => String(x ?? "").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const options = arr => arr.map((v,i)=>`<option value="${i}">${esc(v)}</option>`).join("");
  const input = (name,label,hint="",required=false,list="")=>`<label class="field">${label}<input name="${name}" maxlength="180" placeholder="${hint}" ${required?"required":""} ${list?'list="'+list+'"':""}></label>`;
  const select = (name,label,opts,required=true)=>`<label class="field">${label}<select name="${name}" ${required?"required":""}><option value="">Выберите</option>${opts}</select></label>`;
  const list = (name,values)=>`<datalist id="${name}">${values.map(v=>`<option value="${v}"></option>`).join("")}</datalist>`;
  const headings = ["На каком рынке вы работаете?", "Что происходит на вашем рынке", "Как устроена ваша компания", "Что сейчас обходится дороже всего?", "Ваша экспресс-диагностика"];
  const money = n=>new Intl.NumberFormat("ru-RU",{maximumFractionDigits:2}).format(n);
  function range(value) {
    const m=value.trim().replace(/\s/g,"").replace(/,/g,".").match(/^(\d+(?:\.\d+)?)(?:[-–—](\d+(?:\.\d+)?))?$/);
    if(!m) return null;
    const a=Number(m[1]), b=Number(m[2]??m[1]);
    return b>=a && b<=1e12 ? [a,b] : null;
  }
  const span=(a,b)=>a===b?money(a):money(a)+"–"+money(b);
  
  const yearbook="https://rosstat.gov.ru/storage/mediabank/Ejegodnik_2025.pdf";
  const fns="https://www.nalog.gov.ru/rn77/taxation/reference_work/conception_vnp/";
  const link=(url,title)=>`<a href="${url}" target="_blank" rel="noopener">${title}</a>`;
  for(const [key,[name,amount,index]] of Object.entries(catalog.services)){
    const change=Number((index-100).toFixed(1));
    markets[key]=[name,money(amount/1000)+" млрд ₽",(change>0?"+":"")+money(change)+"%","2024","в сопоставимых ценах","Росстат · табл. 19.24–19.25",yearbook+"#page=431"];
  }
  markets.cars=["Новые легковые автомобили","4,38 трлн ₽","−10,6%","2025","в текущих ценах, по оценке агентства","Автостат","https://www.autostat.ru/infographics/61663/"];
  markets.insure=["Страхование · страховые премии","4,0 трлн ₽","+6,9%","2025","в текущих ценах","Банк России","https://www.cbr.ru/Collection/Collection/File/59732/review_insure_25Q4.pdf#page=6"];
  const pharmaSource="https://dsm.ru/upload/medialibrary/5f7/2zcz3tg123l3tp791b3idbm7aldioc92/DSM-Group-Annual-report-2025-rus.pdf#page=137";
  markets.pharma=["Фармацевтический рынок","3,3 трлн ₽","+17%","2025","в текущих ценах, по оценке агентства","DSM Group",pharmaSource];
  markets.pharmacy=["Аптечный рынок","2,3 трлн ₽","+14%","2025","в текущих ценах, по оценке агентства","DSM Group",pharmaSource];
  markets.catering=["Общественное питание","3 532,3 млрд ₽","+11,9%","2024","в сопоставимых ценах","Росстат · табл. 19.19",yearbook+"#page=427"];
  markets.wholesale=["Оптовая торговля","158 539,2 млрд ₽","+6,9%","2024","в сопоставимых ценах","Росстат · табл. 19.21",yearbook+"#page=428"];
  for(const [key,[name,amount,index]] of Object.entries(catalog.goods)){
    const delta=Number((index-100).toFixed(1));
    markets[key]=[name+" · розничные продажи",money(amount)+" млрд ₽",(delta>0?"+":"")+money(delta)+"%","2024","в сопоставимых ценах","Росстат · табл. 19.16–19.17",yearbook+"#page=425"];
  }
  const closest={pharmacy:"47.73",wholesale:"46",catering:"56",online:"47",retail:"47",ads:"73",dom:"S",transport:"H",post:"53",courier:"53.20",tele:"61",housing:"68",culture:"R",travel:"79",hotels:"55",sport:"93",fitness:"93.13",med:"86",resort:"86.90",vet:"75",law:"69.10",edu:"85",care:"Q",digital:"J",cars:"45",insure:"65"};
  for(const key of Object.keys(catalog.goods))closest[key]="47";
  const labels={...Object.fromEntries(Object.entries(markets).map(([k,v])=>[k,v[0]])),...catalog.sections,
    ...Object.fromEntries(Object.entries(catalog.codes).map(([k,v])=>[k,v[1]])),other:"Моей ниши нет в списке"};
  const dentalServices={
    ortho:"Ортодонтия", implant:"Имплантация зубов", pediatricDent:"Детская стоматология",
    prosthetic:"Ортопедическая стоматология", hygiene:"Профессиональная гигиена зубов"
  };
  Object.assign(labels,dentalServices);
  for(const key of Object.keys(dentalServices))closest[key]="86.23";
  const terms={
    "86.23":"стоматология стоматологическая клиника стоматолог дантист зубной врач лечение зубов прием пациентов стоматологические услуги",
    ortho:"ортодонтия ортодонт ортодонтическое лечение прием ортодонта исправление прикуса брекеты элайнеры выравнивание зубов",
    implant:"имплантация импланты имплантолог установка зубного импланта", pediatricDent:"детский стоматолог лечение зубов у детей",
    prosthetic:"протезирование зубов коронки виниры зубные протезы",hygiene:"чистка зубов гигиенист гигиена полости рта",
    vet:"ветеринария ветклиника ветеринар лечение животных", catering:"общепит ресторан кафе кофейня питание",
    fitness:"фитнес спортзал тренажерный зал", edu:"обучение школа образование курсы",
    "62.01":"программирование разработка приложений разработка софта", "96.02":"парикмахерская салон красоты стрижка",
    "95.11":"починка компьютеров компьютерный сервис ремонт ноутбуков",law:"юрист адвокат юридические услуги",
    "47.73":"аптека продажа лекарств", "86.21":"поликлиника терапевт общая врачебная практика прием пациентов", "86.22":"врач специалист специализированный прием пациентов",
    online:"интернет магазин маркетплейс электронная коммерция", goods43:"мебель диваны шкафы столы"
  };
  const norm=s=>s.toLocaleLowerCase("ru").replace(/е/g,"е").replace(/(?<=\d),(?=\d)/g,".").trim();
  const tokens=s=>norm(s).match(/[а-яa-z0-9.]+/g)||[];
  const filler=new Set(["рынок","услуги","услуг","услуга","оквэд","оквед","аквет","код","по","для","и","в"]);
  const stem=w=>w.length>4?w.replace(/(?:иями|ами|ого|ями|ии|ия|ие|ов|ей|ые|ая|ку|ую|ы|а|у)$/,""):w;
  const searchRows=Object.entries(labels).map(([id,title])=>({id,title,words:tokens(title+" "+(terms[id]||"")).map(stem)}));
  function searchMarkets(query){
    const words=tokens(query).filter(w=>!filler.has(w)).map(stem);
    if(!words.length)return [];
    return searchRows.map(row=>{
      let score=0;
      for(const word of words){
        const points=row.id===word?20:row.id.startsWith(word)?9:row.words.includes(word)?8:row.words.some(t=>t.startsWith(word))?4:0;
        if(!points)return null;
        score+=points;
      }
      return {id:row.id,score:score+(terms[row.id]?1:0)};
    }).filter(Boolean).sort((a,b)=>b.score-a.score||a.id.localeCompare(b.id,"ru"));
  }
  const opt=(key)=>`<option value="${esc(key)}">${esc((catalog.codes[key]||catalog.sections[key]?key+" · ":"")+labels[key])}</option>`;
  const group=(title,keys)=>`<optgroup label="${title}">${keys.map(opt).join("")}</optgroup>`;
  const initialOptions=group("Рынки с оценкой объема",Object.keys(markets))+group("Все разделы ОКВЭД",Object.keys(catalog.sections))+group("Классы ОКВЭД",Object.keys(catalog.codes).filter(k=>k.length===2).sort())+opt("other");
  const revenueBands = [
    [0,10,"0–10 млн ₽"], [10,100,"10–100 млн ₽"], [100,500,"100–500 млн ₽"],
    [500,1000,"500 млн–1 млрд ₽"], [1000,5000,"1–5 млрд ₽"],
    [5000,15000,"5–15 млрд ₽"], [15000,null,"Свыше 15 млрд ₽"]
  ];
  const marketBranches = {
    online:"47.91", ads:"73.1", dom:"95 96", transport:"49.1 49.3 50.1 50.3 51.1",
    courier:"53.20.3", housing:"68.32", culture:"90 91", sport:"93.1", care:"87 88.10",
    resort:"86.90.4", digital:"58.2 62 63", cars:"45.11 29.10", insure:"65.1 65.2",
    utility:"35.1 35.2 35.3 36 37 38.1", pharma:"21 46.46 47.73",
    med:"86", fitness:"93.13", vet:"75"
  };
  const goodsBranches = [
    "10 11 12 46.3 47.2","10.11 10.12 46.32 47.22","10.13 46.32 47.22","10.13 46.32 47.22",
    "03 10.20 46.38.1 47.23","10.51 46.33 47.29.1","10.41 46.33 47.29.2","10.42 46.33 47.29.2",
    "10.51 46.33 47.29.1","10.51.1 46.33 47.29.1","10.51.3 46.33 47.29.1","01.47 46.33.2 47.29.1",
    "10.81 46.36 47.29","10.72 10.82 46.36 47.24","10.61 46.38 47.29","10.61 46.38 47.29",
    "10.73 46.38 47.29","10.71 47.24","01.13 46.31 47.21","01.13 46.31 47.21","01.2 46.31 47.21",
    "10.83 46.37 47.29","11.0 46.34 47.25","12 46.35 47.26","47.4 47.5 47.6 47.7","13.2 46.41 47.51",
    "14 46.42 47.71","14.2 46.42 47.71","14.31 46.42 47.71","15.2 46.42 47.72","20.41 46.44 47.75",
    "20.42 46.45 47.75","26.52 46.48 47.77","26.20 46.51 47.41","26.30 46.52 47.42",
    "26.40 46.43 47.43","26.40 46.43 47.43","27.51 46.43 47.54","27.51 46.43 47.54",
    "30.92 46.49 47.64","30.91 45.40","29.10 45.11","31 46.47.1 46.65 47.59.1",
    "32.40 46.49.4 47.65","23 46.73 47.52","32.12 46.48 47.77","32.50 46.46 47.74","21 46.46 47.73"
  ];
  goodsBranches.forEach((branches,i)=>marketBranches["goods"+(i+1)]=branches);
  function activityChoices(id) {
    if(dentalServices[id]) return [];
    if (!id || id==="other") return [];
    const roots=(marketBranches[id]||closest[id]||id).split(" ");
    const choices=Object.keys(catalog.codes).filter(code=>roots.some(root=>
      catalog.sections[root] ? catalog.codes[code][0]===root : code.startsWith(root)));
    const titles=new Set([labels[id]]);
    return choices.sort().filter(code=>{
      const title=labels[code];
      if(titles.has(title)) return false;
      titles.add(title);
      return true;
    });
  }
  function sectorContext(id){
    const code=closest[id]||id;
    const section=catalog.codes[code]?.[0]||(catalog.sections[code]?code:null);
    const path=[code];
    if(section){
      let part=code;
      while(part.length>2){part=part.slice(0,-1).replace(/\.$/,"");path.push(part);}
      path.push(section);
    }
    const nearest=table=>path.find(k=>Object.prototype.hasOwnProperty.call(table,k));
    return {section,turn:nearest(catalog.turn),tax:nearest(catalog.tax),profit:nearest(catalog.profit)};
  }
  function benchmarks(id){
    const c=sectorContext(id), out=[];
    if(c.profit){const [scope,a,b]=catalog.profit[c.profit];out.push({group:"Рентабельность · ФНС",scope,items:[["Рентабельность продаж",a],["Рентабельность активов",b]]});}
    if(c.tax){const [scope,a,b]=catalog.tax[c.tax];out.push({group:"Нагрузка · ФНС",scope,items:[["Налоговая нагрузка",a],["Страховые взносы",b]]});}
    return out;
  }
  function card(id){
    const m=markets[id];
    if(!m) return null;
    return {name:m[0],amount:m[1],change:m[2],year:m[3],basis:m[4],source:m[5],url:m[6]};
  }
  const API={catalog,markets,labels,searchMarkets,activityChoices,sectorContext,benchmarks,card,revenueBands,closest,functions,levels};
  if(typeof module!=="undefined" && module.exports) module.exports=API; else root.TrumaMarket=API;
})(typeof globalThis!=="undefined"?globalThis:this);
