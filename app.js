'use strict';
{
const KEY = 'hawkama:v1', MAXB = Math.max(...TERMS.map(t => t.b));
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const day = (add = 0) => { const d = new Date(); d.setDate(d.getDate() + add); return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(x => String(x).padStart(2, '0')).join('-'); };
/* العدد مع المعدود: 1 بطاقة، 2 بطاقتان، 3-10 بطاقات، 11+ بطاقة */
const count = (n, one, two, few, many) => n === 1 ? one : n === 2 ? two : `${n} ${n % 100 >= 3 && n % 100 <= 10 ? few : many}`;
const nTerms = n => n === 0 ? 'لا توجد مصطلحات' : count(n, 'مصطلح واحد', 'مصطلحان', 'مصطلحات', 'مصطلحاً');
const nCards = n => count(n, 'بطاقة واحدة', 'بطاقتان', 'بطاقات', 'بطاقة');

const SKINS = { classic: 'كلاسيكي', soft: 'ناعم', energy: 'حيوي' };
/* حالة المصطلح: من أين جاء وهل يحتاج إلى مراجعة. منفصلة عن التصنيف وعن الحفظ. */
const KIND = {
  off: ['موثّق', 'له مصدر محدد مذكور في البطاقة.'],
  gen: ['عام', 'مصطلح إداري شائع، دون مصدر رسمي محدد.'],
  upd: ['محدّث', 'تغيّر اسمه، والاسم الظاهر هو الأحدث.'],
  rev: ['يحتاج مراجعة', 'يُفضّل التأكد منه قبل استخدامه رسمياً.'],
  ok: ['تمت مراجعته', 'راجعه مستخدم التطبيق واعتمده.']
};

/* ---------- البيانات ---------- */
const fresh = () => ({ v: 1, n: 5, front: 'en', src: 'all', skin: '', mode: '', batches: 1, sound: 'on', top: 0, st: {}, mark: {}, fav: [], custom: [], day: null, lists: [{ id: 'meeting', name: 'قبل الاجتماع', ids: [] }] });
const tens = n => Math.floor(n / 10) * 10;
function clean(o) {
  if (!o || typeof o !== 'object' || o.v !== 1) return null;
  const f = fresh(), strs = a => Array.isArray(a) ? [...new Set(a.filter(x => typeof x === 'string'))] : [];
  f.n = [5, 10, 15].includes(o.n) ? o.n : 5; f.front = o.front === 'ar' ? 'ar' : 'en';
  f.skin = Object.hasOwn(SKINS, o.skin) ? o.skin : ''; f.mode = o.mode === 'day' || o.mode === 'night' ? o.mode : ''; f.src = typeof o.src === 'string' ? o.src : 'all'; f.batches = Math.min(MAXB, Math.max(1, o.batches | 0)); f.fav = strs(o.fav);
  if (Array.isArray(o.custom)) f.custom = o.custom.filter(t => t && t.en && t.ar && /^[\w-]+$/.test(t.id)).map(t => ({ id: t.id, c: 'mine', en: String(t.en), ar: String(t.ar), ex: String(t.ex || ''), xa: String(t.xa || ''), d: String(t.d || ''), s: '', a: String(t.a || '') }));
  if (Array.isArray(o.lists)) f.lists = o.lists.filter(l => l && /^[\w-]+$/.test(l.id)).map(l => ({ id: l.id, name: String(l.name || 'قائمة'), ids: strs(l.ids) }));
  for (const [id, x] of Object.entries(o.st || {})) if (x && (x.s === 'm' || x.s === 'l')) f.st[id] = { s: x.s };
  for (const [id, k] of Object.entries(o.mark || {})) if (Object.hasOwn(KIND, k)) f.mark[id] = k;
  if (o.day && Array.isArray(o.day.ids)) f.day = { date: String(o.day.date), ids: strs(o.day.ids), ans: { ...o.day.ans }, extra: Math.max(0, o.day.extra | 0) };
  f.sound = o.sound === 'off' ? 'off' : 'on';
  // نسخة سابقة للمكافآت: تبدأ المكافأة من العشرة التالية
  f.top = Number.isInteger(o.top) && o.top >= 0 ? o.top : tens(Object.values(f.st).filter(x => x.s === 'm').length);
  return f;
}
let S = fresh(), stored = true;
try { S = clean(JSON.parse(localStorage.getItem(KEY))) || S; } catch { }
function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); stored = true; } catch { stored = false; } }

const shown = t => t.u || t.b <= S.batches;
const terms = () => [...S.custom, ...TERMS.filter(shown)];
const get = id => S.custom.find(t => t.id === id) || TERMS.find(t => t.id === id && shown(t));
const known = ids => ids.filter(get);
const isM = id => S.st[id]?.s === 'm', isL = id => S.st[id]?.s === 'l';
const kind = t => S.mark[t.id] || (t.rv ? 'rev' : t.old ? 'upd' : t.c === 'mine' ? (t.a ? 'off' : 'rev') : t.s ? 'off' : 'gen');
const pool = () => { const l = S.lists.find(x => x.id === S.src); return S.src === 'fav' ? known(S.fav) : S.src === 'gov' ? terms().filter(t => GOV.includes(t.c)).map(t => t.id) : S.src === 'up' ? terms().filter(t => t.u).map(t => t.id) : l ? known(l.ids) : terms().map(t => t.id); };

/* مجموعة اليوم: المكررة أولاً، ثم الجديدة. المحفوظة لا تعود إلا عند اختبارها. */
function build(force) {
  const t = day(), old = S.day?.date === t ? S.day : null;
  if (old && !force) { old.ids = known(old.ids); if (old.ids.length) return; }
  const keep = old ? old.ids.filter(id => old.ans[id] && get(id)) : [], extra = old?.extra || 0, need = S.n + extra - keep.length;
  const p = pool().filter(id => !keep.includes(id)), q = [...p.filter(isL), ...p.filter(id => !S.st[id])];
  S.day = { date: t, ids: [...keep, ...q.slice(0, Math.max(0, need))], ans: old?.ans || {}, extra };
  save();
}
const memorised = () => terms().map(t => t.id).filter(isM);
/* يسجّل الإجابة، ويشغّل المكافأة مرة واحدة عند كل عشرة مصطلحات محفوظة */
function answer(id, r) {
  S.st[id] = { s: r === 'r' ? 'l' : 'm' };
  if (S.day?.ans[id]) S.day.ans[id] = r;
  const n = tens(memorised().length);
  if (r !== 'm' || n <= S.top) return;
  S.top = n; close(); Reward.play({ skin: skin(), night: isNight(), sound: S.sound === 'on', count: n });
}

/* ---------- الحالة المؤقتة ---------- */
let tab = 'today', run = null, open = false, undo = null, page = null;
const lib = { q: '', f: 'all', c: '', k: '' };
const startDay = redo => {
  build();
  const ids = S.day.ids.filter(id => redo ? S.day.ans[id] === 'r' : !S.day.ans[id]);
  run = { day: true, ids, i: 0, res: {}, redo }; open = false; undo = null;
};

/* ---------- التثبيت على الشاشة الرئيسية ---------- */
const TIP = 'hawkama:tip';
const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
const installed = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
let tip = isIOS && !installed && !window.claude;
try { if (localStorage.getItem(TIP)) tip = false; } catch { }

/* ---------- الرسم ---------- */
const P = {
  today: '<path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z"/><path d="M5 17a3 3 0 0 1 3-3h11M9 8h6"/>', lib: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>',
  lists: '<path d="M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01"/>', set: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
  star: '<path d="m12 3.8 2.5 5.2 5.7.8-4.1 4 1 5.7-5.1-2.7-5.1 2.7 1-5.7-4.1-4 5.7-.8z"/>', say: '<path d="M4 10v4h3l5 4V6L7 10zM15.5 9a4 4 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11"/>',
  x: '<path d="m6 6 12 12M18 6 6 18"/>', go: '<path d="m14 6-6 6 6 6"/>', share: '<path d="M12 15V3.5M8 7l4-3.5L16 7M7.5 10.5H6V20h12v-9.5h-1.5"/>', back: '<path d="m10 6 6 6-6 6"/>', undo: '<path d="M9 7 5 11l4 4"/><path d="M5 11h9a5 5 0 0 1 0 10h-2"/>'
};
const ico = n => `<svg viewBox="0 0 24 24" aria-hidden="true">${P[n]}</svg>`;
const star = id => `<button class="star" data-a="fav" data-id="${id}" aria-pressed="${S.fav.includes(id)}" aria-label="المفضلة">${ico('star')}</button>`;
/* يظلّل المصطلح داخل الجملة: بين ** إن وُجدت، وإلا بالبحث عنه */
function marked(text, word) {
  if (/\*\*.+\*\*/.test(text)) return esc(text).replace(/\*\*(.+?)\*\*/g, '<mark>$1</mark>');
  const i = word ? text.toLowerCase().indexOf(word.toLowerCase()) : -1;
  return i < 0 ? esc(text) : esc(text.slice(0, i)) + '<mark>' + esc(text.slice(i, i + word.length)) + '</mark>' + esc(text.slice(i + word.length));
}
const sentence = t => t.ex ? `<p class="ex" lang="en">${marked(t.ex, t.en.replace(/\(.*?\)/g, '').trim())}</p>` : '';
const sentenceAr = t => t.xa ? `<p class="ex exa">${marked(t.xa, t.ar)}</p>` : '';
function source(t) {
  const s = SOURCES[t.s], iso = s && /^[A-Z]/.test(s.name) ? `<bdi>${s.name}</bdi>` : s?.name;
  return (s ? `<p class="src">المصدر: <a href="${s.url}" target="_blank" rel="noopener">${iso}</a>، ${t.a}` : t.a ? `<p class="src">المصدر: ${esc(t.a)}` : '<p class="src">') + (t.n ? '<br>الترجمة العربية شائعة، وليست من نص سعودي رسمي.' : '') + '</p>';
}
const badge = t => `<span class="kind ${kind(t)}">${KIND[kind(t)][0]}</span>`;
const why = t => { const k = kind(t); return k === 'rev' ? t.rv || (t.c === 'mine' ? 'أُضيف دون مصدر. ' : '') + KIND.rev[1] : KIND[k][1]; };
const en = (t, c = '') => `<p class="en ${c}" lang="en">${esc(t.en)}</p>`, ar = (t, c = '') => `<p class="ar ${c}">${esc(t.ar)}</p>`;
const say = t => 'speechSynthesis' in window ? `<button class="say" data-a="say" data-id="${t.id}" aria-label="نطق المصطلح بالإنجليزية">${ico('say')}</button>` : '';
const expl = t => (t.d ? `<p class="exp">${esc(t.d)}</p>` : '') + (t.old ? `<p class="src">الاسم السابق: <bdi>${t.old.split('، ').map(esc).join('</bdi>، <bdi>')}</bdi>${t.when ? ` (تغيّر في ${t.when})` : ''}</p>` : '') + (t.alt ? `<p class="src">يُسمّى أيضاً: <bdi>${t.alt.split('، ').map(esc).join('</bdi>، <bdi>')}</bdi></p>` : '');
const status = id => isM(id) ? '<span class="tag m">محفوظ</span>' : isL(id) ? '<span class="tag l">للتكرار</span>' : '<span class="tag">جديد</span>';
const more = () => S.batches < MAXB ? TERMS.filter(t => t.b === S.batches + 1 && !t.u).length : 0;

const tipView = () => tip ? `<aside class="tip">${ico('share')}<div><p><b>لحفظ التقدّم، يُضاف التطبيق إلى الشاشة الرئيسية قبل البدء.</b></p><p>زر المشاركة، ثم «إضافة إلى الشاشة الرئيسية»، ثم الفتح من الأيقونة.</p></div><button data-a="tip" aria-label="إخفاء التنبيه">${ico('x')}</button></aside>` : '';
const installView = () => installed || window.claude ? '' : `<div class="set"><h3>إضافة إلى الشاشة الرئيسية</h3>
  <p class="soft"><b>آيفون وآيباد:</b> زر المشاركة في Safari (قد يكون داخل زر ⋯)، ثم «إضافة إلى الشاشة الرئيسية».<br><b>أندرويد:</b> قائمة المتصفح ⋮، ثم «إضافة إلى الشاشة الرئيسية».</p>
  <p class="soft">على آيفون وآيباد، تقدّم الأيقونة منفصل عن تقدّم المتصفح. لنقل تقدّم سابق: تصدير من المتصفح، ثم استعادة داخل الأيقونة.</p></div>`;

function cardView() {
  const id = run.ids[run.i], t = get(id), first = S.front;
  const bar = run.ids.length > 30 ? '' : `<div class="bar" aria-hidden="true">${run.ids.map((x, i) => `<i class="${run.res[x] || (i === run.i ? 'now' : '')}"></i>`).join('')}</div>`;
  return `<div class="today"><header><div class="top"><div><h1>${esc(run.title || (run.redo ? 'تكرار اليوم' : 'مصطلحات اليوم'))}</h1></div>
    ${run.day ? '' : `<button data-a="quit" aria-label="إغلاق">${ico('x')}</button>`}</div><p>${run.i + 1} من ${run.ids.length}</p>${bar}</header>${tipView()}
  <section class="card"><div class="top">${status(id)}<span class="top">${undo ? `<button data-a="undo" aria-label="تراجع عن آخر إجابة">${ico('undo')}</button>` : ''}${star(id)}</span></div>
    <div class="spread"><div class="leaf"><div class="face">${first === 'en' ? en(t) + say(t) : ar(t)}</div>${first === 'en' ? sentence(t) : sentenceAr(t)}</div>
    <div class="leaf ${open ? 'reveal' : 'shut'}">${open ? `<div class="face">${first === 'en' ? ar(t, 'sec') : en(t, 'sec') + say(t)}</div>${first === 'en' ? sentenceAr(t) : sentence(t)}${expl(t)}${source(t)}<p class="src">${badge(t)}${kind(t) === 'rev' ? ' ' + esc(why(t)) : ''}</p>` : '<p class="soft">المعنى مخفي</p>'}</div></div></section>
  <div class="acts">${open ? `<div class="two"><button class="btn alt" data-a="ans" data-r="r">كرّرها</button><button class="btn" data-a="ans" data-r="m">حفظتها</button></div>` : `<button class="btn" data-a="open">إظهار المعنى</button>`}</div></div>`;
}
function doneView() {
  if (!run.day) {
    const m = Object.values(run.res).filter(x => x === 'm').length, r = run.ids.filter(x => run.res[x] === 'r');
    return `<div class="today"><header><h1>${esc(run.title)}</h1></header><section class="card"><div class="done"><b>${m}/${run.ids.length}</b><h2>انتهت البطاقات</h2><p class="soft">${r.length ? `للتكرار: ${nTerms(r.length)}` : 'كلها محفوظة.'}</p></div></section>
      <div class="acts pad">${r.length ? '<button class="btn" data-a="again">تكرار ما لم يُحفظ</button>' : ''}<button class="btn alt" data-a="quit">رجوع</button></div></div>`;
  }
  const all = terms(), m = all.filter(t => isM(t.id)).length, r = S.day.ids.filter(id => S.day.ans[id] === 'r').length;
  const left = pool().some(id => !S.day.ids.includes(id) && !isM(id)), full = m === all.length;
  const none = !S.day.ids.length;
  const msg = none ? (S.src !== 'all' && !pool().length ? 'القائمة المختارة لليوم فارغة. يمكن إضافة مصطلحات إليها أو تغيير المصدر من الإعدادات.' : 'كل المصطلحات هنا محفوظة.') : r ? `بقي للتكرار: ${nTerms(r)}. ستظهر حتى تُحفظ.` : 'كل بطاقات اليوم محفوظة. يمكن اختبارها في أي وقت.';
  return `<div class="today"><header><div class="top"><h1>مصطلحات اليوم</h1></div><p>${none ? '' : 'انتهت بطاقات اليوم'}</p></header><section class="card"><div class="done"><b>${m}</b><h2>${full ? 'اكتمل حفظ كل المصطلحات' : `محفوظ من أصل ${all.length}`}</h2><div class="meter"><i style="width:${m / all.length * 100}%"></i></div><p class="soft">${msg}</p></div></section>
    <div class="acts pad">${r ? '<button class="btn" data-a="redo">مراجعة المكررة الآن</button>' : ''}${left ? `<button class="btn ${r ? 'alt' : ''}" data-a="extra">${S.n} بطاقات إضافية</button>`.replace('15 بطاقات', '15 بطاقة') : ''}${!left && S.src === 'all' && more() ? `<button class="btn ${r ? 'alt' : ''}" data-a="batch">إضافة ${more()} مصطلحاً جديداً</button>` : ''}${testBtn(r || left ? 'alt' : '')}</div></div>`;
}
const testBtn = c => memorised().length ? `<button class="btn ${c}" data-a="test">اختبر المحفوظ (${memorised().length})</button>` : '';
const li = t => `<li><button class="row" data-a="term" data-id="${t.id}"><span lang="en">${esc(t.en)}</span><span>${esc(t.ar)}</span>${['rev', 'upd', 'ok'].includes(kind(t)) ? `<span class="line">${badge(t)}</span>` : ''}</button>${status(t.id)}${star(t.id)}</li>`;
const fold = s => s.toLowerCase().replace(/[\u064B-\u0652\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي');
const match = (t, q) => !q || fold(t.en + ' ' + t.ar + ' ' + t.d + ' ' + (t.alt || '') + ' ' + (t.old || '')).includes(fold(q.trim()));
const FILT = { all: ['الكل', () => 1], new: ['جديدة', id => !S.st[id]], l: ['للتكرار', isL], m: ['محفوظة', isM], fav: ['المفضلة', id => S.fav.includes(id)] };
function libRows() {
  const r = terms().filter(t => FILT[lib.f][1](t.id) && (!lib.c || t.c === lib.c) && (!lib.k || kind(t) === lib.k) && match(t, lib.q));
  return r.length ? `<p class="soft">${nTerms(r.length)}</p><ul class="rows">${r.map(li).join('')}</ul>` : '<p class="empty">لا توجد نتائج. جرّب كلمة أخرى أو تصنيفاً آخر.</p>';
}
const libView = () => `<header><div class="top"><h1>المكتبة</h1></div></header><div class="find"><input type="search" id="q" value="${esc(lib.q)}" placeholder="بحث بالعربي أو الإنجليزي" aria-label="بحث">
  <div class="chips">${Object.entries(FILT).map(([k, f]) => `<button data-a="filt" data-k="${k}" aria-pressed="${lib.f === k}">${f[0]}</button>`).join('')}</div>
  <select id="cat" aria-label="التصنيف"><option value="">كل التصنيفات</option>${Object.entries(CATS).filter(([k]) => k !== 'mine' || S.custom.length).map(([k, v]) => `<option value="${k}" ${lib.c === k ? 'selected' : ''}>${v}</option>`).join('')}</select>
  <select id="kind" aria-label="حالة المصطلح"><option value="">كل الحالات</option>${Object.entries(KIND).map(([k, v]) => `<option value="${k}" ${lib.k === k ? 'selected' : ''}>${v[0]}</option>`).join('')}</select></div>
  <div class="pad"><div id="rows">${libRows()}</div>${more() ? `<button class="btn" data-a="batch">إضافة ${more()} مصطلحاً جديداً</button>` : '<p class="soft">أُضيفت كل المصطلحات الجاهزة. يمكن إضافة غيرها يدوياً أو من Excel.</p>'}
  <div class="two"><button class="btn alt" data-a="add">إضافة مصطلح</button><button class="btn alt" data-a="imp">استيراد Excel</button></div></div>`;
const AUTO = { rev: ['تحتاج مراجعة', () => terms().filter(t => kind(t) === 'rev').map(t => t.id)], up: ['القائمة المجمّعة', () => terms().filter(t => t.u).map(t => t.id)], fav: ['المفضلة', () => known(S.fav)], l: ['للتكرار', () => terms().map(t => t.id).filter(isL)], m: ['المحفوظة', () => terms().map(t => t.id).filter(isM)] };
const listOf = k => AUTO[k] ? { id: k, name: AUTO[k][0], ids: AUTO[k][1](), auto: 1 } : (l => l && { ...l, ids: known(l.ids) })(S.lists.find(l => l.id === k));
const nav = l => `<li><button class="row nav" data-a="list" data-id="${l.id}">${esc(l.name)}<span>${l.ids.length}</span>${ico('go')}</button></li>`;
function listsView() {
  if (page) {
    const l = listOf(page.id); if (!l) { page = null; return listsView(); }
    const head = `<header><div class="top"><h1>${esc(l.name)}</h1><button data-a="up" aria-label="رجوع">${ico('go')}</button></div><p>${page.quick ? 'مراجعة سريعة' : nTerms(l.ids.length)}</p></header>`;
    if (page.quick) return head + `<div class="pad quick">${l.ids.map(get).map(t => `<article>${en(t)}${ar(t)}<p class="soft">${esc(t.d)}</p></article>`).join('')}</div>`;
    return head + `<div class="pad">${l.ids.length ? `<div class="two"><button class="btn" data-a="cards">بطاقات</button><button class="btn alt" data-a="quick">مراجعة سريعة</button></div>` : `<p class="empty">${l.auto ? 'لا توجد مصطلحات هنا بعد.' : 'القائمة فارغة. ابدأ باختيار المصطلحات.'}</p>`}
      ${l.auto ? '' : `<div class="two"><button class="btn ${l.ids.length ? 'alt' : ''}" data-a="pick">اختيار المصطلحات</button><button class="btn alt" data-a="name" data-id="${l.id}">الاسم والحذف</button></div>`}
      <ul class="rows terms">${l.ids.map(id => li(get(id))).join('')}</ul></div>`;
  }
  return `<header><h1>قوائمي</h1></header><div class="pad"><ul class="rows">${S.lists.map(l => nav(listOf(l.id))).join('')}</ul><button class="btn" data-a="name">قائمة جديدة</button>${testBtn('alt')}
    <h2>قوائم تلقائية</h2><ul class="rows">${Object.keys(AUTO).map(k => nav(listOf(k))).join('')}</ul></div>`;
}
const skin = () => S.skin || 'classic';
/* نهاري أو ليلي. بلا اختيار: يتبع الجهاز. */
const night = matchMedia('(prefers-color-scheme:dark)');
// قبل أن يختار المستخدم، يبدأ التطبيق بوضع الجهاز.
const isNight = () => S.mode ? S.mode === 'night' : night.matches;
const variant = k => isNight() ? k + '-night' : k;
function paint() {
  const h = document.documentElement;
  h.dataset.skin = variant(skin());
  $('meta[name=theme-color]').content = getComputedStyle(h).getPropertyValue('--strip').trim();
}
const skinsView = () => `<div class="pick"><h3>اختيار الثيم</h3><div class="strips" role="group" aria-label="اختيار الثيم">${Object.entries(SKINS).map(([k, v]) => `<button data-a="skin" data-k="${k}" aria-label="${v}" aria-pressed="${skin() === k}"><i data-skin="${k}" aria-hidden="true"><u></u><u></u><u></u><u></u></i></button>`).join('')}</div></div>
  <div class="mode"><div class="seg">${[['day', 'نهاري'], ['night', 'ليلي']].map(([k, v]) => `<button data-a="mode" data-k="${k}" aria-pressed="${isNight() === (k === 'night')}">${v}</button>`).join('')}</div></div>`;
const seg = (k, o) => `<div class="seg">${o.map(([v, t]) => `<button data-a="opt" data-k="${k}" data-v="${v}" aria-pressed="${String(S[k]) === String(v)}">${t}</button>`).join('')}</div>`;
const setView = () => `<header><h1>الإعدادات</h1></header><div class="pad">${stored ? '' : '<p class="tag l">تعذّر الحفظ في هذا المتصفح. لن يُحفظ التقدّم بعد الإغلاق.</p>'}
  <div class="set">${skinsView()}</div>
  <div class="set"><h3>عدد المصطلحات كل يوم</h3>${seg('n', [[5, 5], [10, 10], [15, 15]])}</div>
  <div class="set"><h3>وجه البطاقة</h3>${seg('front', [['en', 'الإنجليزي أولاً'], ['ar', 'العربي أولاً']])}</div>
  <div class="set"><h3>صوت المكافأة</h3>${seg('sound', [['on', 'بصوت'], ['off', 'صامت']])}<p class="soft">تظهر المكافأة بعد كل 10 مصطلحات محفوظة.</p></div>
  <div class="set"><label class="f">مصدر بطاقات اليوم<select id="src"><option value="all">كل المصطلحات</option><option value="gov" ${S.src === 'gov' ? 'selected' : ''}>مصطلحات الحوكمة فقط</option><option value="up" ${S.src === 'up' ? 'selected' : ''}>القائمة المجمّعة</option><option value="fav" ${S.src === 'fav' ? 'selected' : ''}>المفضلة</option>${S.lists.map(l => `<option value="${l.id}" ${S.src === l.id ? 'selected' : ''}>${esc(l.name)}</option>`).join('')}</select></label></div>
  <div class="set"><h3>إضافة مصطلحات</h3>${more() ? `<button class="btn" data-a="batch">إضافة ${more()} مصطلحاً جديداً</button>` : ''}<div class="two"><button class="btn alt" data-a="add">إضافة مصطلح</button><button class="btn alt" data-a="imp">استيراد Excel</button></div></div>
  ${installView()}<div class="set"><h3>نسخة احتياطية</h3><p class="soft">التقدّم والقوائم محفوظة في هذا الجهاز فقط. النسخة الاحتياطية تنقلها إلى جهاز آخر.</p><div class="two"><button class="btn alt" data-a="exp">تصدير</button><button class="btn alt" data-a="res">استعادة</button></div></div>
  <div class="set"><h3>المصادر</h3><ul class="rows">${Object.values(SOURCES).map(s => `<li><a class="row" style="color:inherit;text-decoration:none" href="${s.url}" target="_blank" rel="noopener"><bdi>${s.name}</bdi><span>${s.by}</span></a></li>`).join('')}</ul>
  <p class="soft">الشروح مبسّطة لغرض التعلّم وليست نصاً نظامياً. لائحة هيئة السوق المالية موجّهة أساساً للشركات المدرجة، وتُستخدم هنا مرجعاً للمصطلحات. عند العمل الرسمي يُرجع إلى النص الأصلي ولوائح الشركة.</p></div>
  <button class="btn bad" data-a="reset">مسح كل البيانات</button></div>`;

function draw(top) {
  if (tab === 'today' && !run) startDay();
  const m = $('#view'), y = m.scrollTop;
  if (run) { const ids = run.ids; if (run.i < ids.length && !get(ids[run.i])) { run.ids = known(ids); run.i = Math.min(run.i, run.ids.length); } }
  m.innerHTML = run ? (run.i < run.ids.length ? cardView() : doneView()) : { lib: libView, lists: listsView, set: setView }[tab]();
  m.scrollTop = top ? 0 : y;
  $('#tabs').innerHTML = [['today', 'اليوم'], ['lib', 'المكتبة'], ['lists', 'قوائمي'], ['set', 'الإعدادات']].map(([k, t]) => `<button data-a="tab" data-k="${k}" ${tab === k ? 'aria-current="page"' : ''}>${ico(k)}${t}</button>`).join('');
}
let tt; const toast = s => { const e = $('#toast'); e.textContent = s; e.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => e.classList.remove('on'), 2800); if ($('#sheet').open) $('#sheet').append(e); else document.body.append(e); };
const sheet = (title, html) => { const d = $('#sheet'); document.body.append($('#toast')); d.innerHTML = `<div class="top"><h2>${title}</h2><button data-a="close" aria-label="إغلاق">${ico('x')}</button></div>${html}`; if (!d.open) d.showModal(); d.scrollTop = 0; };
const close = () => { const d = $('#sheet'); document.body.append($('#toast')); if (d.open) d.close(); };
const ask = (title, text, yes, a) => sheet(title, `<div class="stack"><p>${text}</p><button class="btn bad" data-a="${a}">${yes}</button><button class="btn alt" data-a="close">إلغاء</button></div>`);

function termSheet(id) {
  const t = get(id), m = isM(id);
  sheet(esc(CATS[t.c] || ''), `<div class="face">${en(t)}${say(t)}${ar(t, 'sec')}</div>${sentence(t)}${sentenceAr(t)}${expl(t)}${source(t)}
   <div class="state"><p>${badge(t)} <span class="soft">${esc(why(t))}</span></p>${kind(t) === 'rev' ? `<button class="btn alt" data-a="okd" data-id="${id}">تمت مراجعته</button>` : ''}
    <label class="f">تغيير الحالة<select data-kind="${id}">${Object.entries(KIND).map(([k, v]) => `<option value="${k}" ${kind(t) === k ? 'selected' : ''}>${v[0]}</option>`).join('')}</select></label></div>
   <div class="stack" style="margin-top:18px"><div class="two"><button class="btn ${m ? 'alt' : ''}" data-a="mark" data-id="${id}" data-r="${m ? 'r' : 'm'}">${m ? 'إعادة للتكرار' : 'حفظتها'}</button><button class="btn alt" data-a="fav2" data-id="${id}">${S.fav.includes(id) ? 'إزالة من المفضلة' : 'إلى المفضلة'}</button></div>
   ${S.lists.length ? `<div><h3>القوائم</h3>${S.lists.map(l => `<label class="pick"><input type="checkbox" data-in="${l.id}" data-id="${id}" ${l.ids.includes(id) ? 'checked' : ''}>${esc(l.name)}</label>`).join('')}</div>` : ''}
   ${t.c === 'mine' ? `<div class="two"><button class="btn alt" data-a="add" data-id="${id}">تعديل</button><button class="btn bad" data-a="del" data-id="${id}">حذف</button></div>` : ''}</div>`);
}
function formSheet(id) {
  const t = id ? get(id) : { en: '', ar: '', ex: '', xa: '', d: '', a: '' };
  sheet(id ? 'تعديل المصطلح' : 'إضافة مصطلح', `<form id="tf" data-id="${id || ''}"><label class="f">المصطلح بالإنجليزي<input name="en" lang="en" dir="ltr" required maxlength="120" autocapitalize="sentences" value="${esc(t.en)}"></label>
   <label class="f">المصطلح بالعربي<input name="ar" required maxlength="120" value="${esc(t.ar)}"></label><label class="f">جملة مثال بالإنجليزي (اختياري)<textarea name="ex" lang="en" dir="ltr" maxlength="600">${esc(t.ex)}</textarea></label><label class="f">ترجمة الجملة بالعربي (اختياري)<textarea name="xa" maxlength="600">${esc(t.xa)}</textarea></label>
   <label class="f">الشرح بالعربي (اختياري)<textarea name="d" maxlength="1500">${esc(t.d)}</textarea></label><label class="f">المصدر (اختياري)<input name="a" maxlength="200" value="${esc(t.a)}"></label><button class="btn">حفظ</button></form>`);
}
let pq = '';
const pickRows = () => { const l = S.lists.find(x => x.id === page.id); return terms().filter(t => match(t, pq)).map(t => `<label class="pick"><input type="checkbox" data-in="${l.id}" data-id="${t.id}" ${l.ids.includes(t.id) ? 'checked' : ''}><span class="row" style="padding:0"><span lang="en">${esc(t.en)}</span><span>${esc(t.ar)}</span></span></label>`).join('') || '<p class="empty">لا توجد نتائج.</p>'; };
const pickN = () => nTerms(known(S.lists.find(x => x.id === page.id).ids).length);

let pend = null;
const norm = s => s.trim().toLowerCase().replace(/\s+/g, ' ');
/* كل صيغ الاسم لفحص التكرار: مع الاختصار وبدونه، والاختصار وحده، والأسماء الأخرى */
const names = t => { const n = norm(t.en), m = n.match(/^(.*?)\s*\((.+)\)$/); return [n, ...(m ? [m[1], m[2]] : []), ...((t.alt || '') + '، ' + (t.old || '')).split('، ').map(norm)].filter(Boolean); };
const impSheet = (msg = '') => sheet('استيراد Excel', `<div class="stack"><p>تنزيل القالب، ثم تعبئته، ثم رفعه هنا. يكفي المصطلح بالإنجليزي والعربي، والبقية اختيارية.</p>${msg ? `<p class="tag l" style="white-space:normal;font-size:15px" role="alert">${msg}</p>` : ''}
   <button class="btn alt" data-a="tpl">تنزيل القالب</button><button class="btn" data-a="file">اختيار ملف</button><p class="soft">الصيغ المقبولة: Excel ‏(xlsx) و CSV. تُحفظ المصطلحات في هذا الجهاز.</p></div>`);
function chooseFile(accept, fn) { const i = document.createElement('input'); i.type = 'file'; i.accept = accept; i.onchange = () => i.files[0] && fn(i.files[0]); i.click(); }
async function onImport(f) {
  try {
    const { items, skipped } = await Importer.read(f), have = new Set(terms().flatMap(names)), add = []; let dup = 0;
    for (const o of items) { const k = names(o); if (k.some(x => have.has(x))) dup++; else { k.forEach(x => have.add(x)); add.push(o); } }
    if (!add.length) return impSheet(items.length ? 'كل المصطلحات في الملف موجودة في التطبيق.' : 'لم أجد مصطلحات مكتملة في الملف.');
    pend = add;
    sheet('مراجعة قبل الإضافة', `<div class="stack"><p>جاهز للإضافة: ${nTerms(add.length)}.${dup ? `<br>مكرر ولن يُضاف: ${dup}.` : ''}${skipped ? `<br>ناقص ولن يُضاف: ${skipped}.` : ''}</p>
     <ul class="rows">${add.slice(0, 5).map(o => `<li><span class="row"><span lang="en">${esc(o.en)}</span><span>${esc(o.ar)}</span></span></li>`).join('')}</ul>
     <label class="pick"><input type="checkbox" id="aslist" checked>إنشاء قائمة بهذه المصطلحات</label><button class="btn" data-a="impok">إضافة</button></div>`);
  } catch (e) { impSheet(esc(e.message)); }
}
async function saveFile(name, blob) {
  if (window.claude?.use) {
    const d = await window.claude.use('downloads').catch(() => null);
    if (!d) return toast('التنزيل غير متاح في نسخة المعاينة.');
    return d.save({ filename: name, data: blob }).catch(() => { });
  }
  const file = new File([blob], name, { type: blob.type });
  if (matchMedia('(pointer:coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try { return await navigator.share({ files: [file] }); } catch (e) { if (e.name === 'AbortError') return; }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 9e3);
}
async function onRestore(f) {
  let o = null; try { o = clean(JSON.parse(await f.text())); } catch { }
  if (!o) return sheet('استعادة نسخة', '<p>هذا الملف ليس نسخة احتياطية من التطبيق.</p>');
  pend = o; ask('استعادة نسخة', 'ستحل النسخة محل كل البيانات الحالية في هذا الجهاز.', 'استعادة', 'resok');
}
const rebuild = () => { build(true); if (run?.day) run = null; };

const setKind = (id, k) => { delete S.mark[id]; if (kind(get(id)) !== k) S.mark[id] = k; save(); draw(); const y = $('#sheet').scrollTop; termSheet(id); $('#sheet').scrollTop = y; toast(`الحالة: ${KIND[k][0]}`); };

/* ---------- الأوامر ---------- */
const A = {
  tab(b) { tab = b.dataset.k; run = null; page = null; draw(1); },
  skin(b) { S.skin = b.dataset.k; save(); paint(); draw(); },
  mode(b) { S.mode = b.dataset.k; save(); paint(); draw(); },
  tip() { tip = false; try { localStorage.setItem(TIP, '1'); } catch { } draw(); },
  open() { open = true; draw(); },
  ans(b) {
    const id = run.ids[run.i], r = b.dataset.r;
    undo = { id, st: S.st[id], day: S.day?.ans[id] };
    if (run.day) S.day.ans[id] = r;
    answer(id, r); run.res[id] = r; run.i++; open = false; save(); draw(1);
  },
  undo() {
    if (undo.st) S.st[undo.id] = undo.st; else delete S.st[undo.id];
    if (undo.day) S.day.ans[undo.id] = undo.day; else if (S.day) delete S.day.ans[undo.id];
    delete run.res[undo.id]; run.i--; open = true; undo = null; save(); draw(1);
  },
  redo() { startDay(true); draw(1); },
  extra() { S.day.extra = S.day.ids.length; build(true); startDay(); draw(1); },
  again() { run = { ...run, ids: run.ids.filter(x => run.res[x] === 'r'), i: 0, res: {} }; open = false; undo = null; draw(1); },
  quit() { run = null; draw(1); },
  fav(b) { const id = b.dataset.id; S.fav = S.fav.includes(id) ? S.fav.filter(x => x !== id) : [...S.fav, id]; save(); draw(); },
  fav2(b) { A.fav(b); termSheet(b.dataset.id); },
  say(b) { try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(get(b.dataset.id).en.replace(/\(.*?\)/g, '')); u.lang = 'en-US'; u.rate = .9; speechSynthesis.speak(u); } catch { } },
  term(b) { termSheet(b.dataset.id); },
  okd(b) { setKind(b.dataset.id, 'ok'); },
  mark(b) { const id = b.dataset.id; const top = S.top; answer(id, b.dataset.r); save(); draw(); if (S.top === top) termSheet(id); },
  filt(b) { lib.f = b.dataset.k; draw(); },
  batch() { const n = more(); S.batches++; build(true); if (run?.day) run = null; save(); draw(1); toast(`أُضيف ${n} مصطلحاً جديداً`); },
  add(b) { formSheet(b.dataset.id); },
  del(b) { pend = b.dataset.id; ask('حذف المصطلح', 'سيُحذف المصطلح من المكتبة والقوائم.', 'حذف', 'delok'); },
  delok() { S.custom = S.custom.filter(t => t.id !== pend); delete S.st[pend]; delete S.mark[pend]; S.fav = S.fav.filter(x => x !== pend); S.lists.forEach(l => l.ids = l.ids.filter(x => x !== pend)); save(); close(); draw(); },
  close,
  list(b) { page = { id: b.dataset.id }; draw(1); },
  up() { if (page.quick) page.quick = 0; else page = null; draw(1); },
  quick() { page.quick = 1; draw(1); },
  test() { const ids = memorised(); for (let i = ids.length; i > 1;) { const j = Math.floor(Math.random() * i--); [ids[i], ids[j]] = [ids[j], ids[i]]; } run = { title: 'اختبار المحفوظ', ids, i: 0, res: {} }; open = false; undo = null; draw(1); },
  cards() { const l = listOf(page.id); run = { title: l.name, ids: l.ids, i: 0, res: {} }; open = false; undo = null; draw(1); },
  pick() { pq = ''; sheet('اختيار المصطلحات', `<div class="stack"><p class="soft" id="pn">${pickN()}</p><input type="search" id="pq" placeholder="بحث" aria-label="بحث"><div id="pr">${pickRows()}</div><button class="btn" data-a="close">تم</button></div>`); },
  name(b) {
    const l = S.lists.find(x => x.id === b.dataset.id);
    sheet(l ? 'تعديل القائمة' : 'قائمة جديدة', `<form id="lf" data-id="${l?.id || ''}"><label class="f">اسم القائمة<input name="name" required maxlength="60" value="${esc(l?.name)}"></label><button class="btn">حفظ</button>${l ? '<button type="button" class="btn bad" data-a="ldel">حذف القائمة</button><p class="soft">حذف القائمة لا يحذف المصطلحات.</p>' : ''}</form>`);
  },
  ldel() { S.lists = S.lists.filter(l => l.id !== page.id); if (S.src === page.id) { S.src = 'all'; build(true); } page = null; save(); close(); draw(1); },
  opt(b) { const k = b.dataset.k; S[k] = k === 'n' ? +b.dataset.v : b.dataset.v; if (k === 'n') { if (S.day) S.day.extra = 0; build(true); } save(); draw(); },
  imp() { impSheet(); },
  async tpl() { try { const r = await fetch('template.xlsx'); if (!r.ok) throw 0; saveFile('governance-terms-template.xlsx', new Blob([await r.arrayBuffer()], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })); } catch { toast('تعذّر تنزيل القالب.'); } },
  file() { chooseFile('.xlsx,.csv', onImport); },
  impok() {
    const t = pend.map(o => ({ id: 'u' + uid(), c: 'mine', s: '', ...o })); S.custom.push(...t);
    if ($('#aslist').checked) S.lists.push({ id: 'l' + uid(), name: `مستورد ${day()}`, ids: t.map(x => x.id) });
    pend = null; rebuild(); save(); close(); draw(); toast(`تمت الإضافة: ${nTerms(t.length)}`);
  },
  exp() { saveFile(`governance-backup-${day()}.json`, new Blob([JSON.stringify(S)], { type: 'application/json' })); },
  res() { chooseFile('.json,application/json', onRestore); },
  resok() { S = pend; pend = null; run = null; page = null; build(); save(); paint(); close(); draw(1); toast('تمت الاستعادة'); },
  reset() { ask('مسح كل البيانات', 'سيُمسح التقدّم والقوائم والمصطلحات المضافة من هذا الجهاز. لا يمكن التراجع.', 'مسح', 'resetok'); },
  resetok() { S = fresh(); run = null; page = null; save(); paint(); close(); draw(1); toast('تم المسح'); }
};
document.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b) A[b.dataset.a](b); else if (e.target === $('#sheet')) close(); });
document.addEventListener('input', e => {
  const t = e.target;
  if (t.id === 'q') { lib.q = t.value; $('#rows').innerHTML = libRows(); }
  if (t.id === 'pq') { pq = t.value; $('#pr').innerHTML = pickRows(); }
});
document.addEventListener('change', e => {
  const t = e.target;
  if (t.id === 'cat') { lib.c = t.value; $('#rows').innerHTML = libRows(); }
  if (t.id === 'kind') { lib.k = t.value; $('#rows').innerHTML = libRows(); }
  if (t.dataset.kind) setKind(t.dataset.kind, t.value);
  if (t.id === 'src') { S.src = t.value; if (S.day) S.day.extra = 0; build(true); save(); }
  if (t.dataset.in) { const l = S.lists.find(x => x.id === t.dataset.in), id = t.dataset.id; l.ids = t.checked ? [...l.ids, id] : l.ids.filter(x => x !== id); if (S.src === l.id) build(true); save(); if ($('#pn')) $('#pn').textContent = pickN(); draw(); }
});
document.addEventListener('submit', e => {
  e.preventDefault(); const f = e.target, o = Object.fromEntries([...new FormData(f)].map(([k, v]) => [k, v.trim()]));
  if (f.id === 'lf') { if (!o.name) return; const l = S.lists.find(x => x.id === f.dataset.id); if (l) l.name = o.name; else { const id = 'l' + uid(); S.lists.push({ id, name: o.name, ids: [] }); page = { id }; } }
  if (f.id === 'tf') {
    if (!o.en || !o.ar) return; const id = f.dataset.id;
    if (terms().some(t => t.id !== id && names(t).some(x => names(o).includes(x)))) return toast('هذا المصطلح موجود في المكتبة.');
    if (id) Object.assign(S.custom.find(t => t.id === id), o); else { S.custom.push({ id: 'u' + uid(), c: 'mine', s: '', ...o }); if (!run) build(true); }
    toast('تم الحفظ');
  }
  save(); close(); draw();
});
/* يوم جديد والتطبيق مفتوح في الخلفية */
document.addEventListener('visibilitychange', () => { if (!document.hidden && S.day?.date !== day() && (!run || run.day) && !$('#sheet').open) { run = null; build(); draw(); } });
paint(); night.addEventListener?.('change', () => { paint(); draw(); });
build(); draw(1);
if ('serviceWorker' in navigator && !window.claude && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => { });
navigator.storage?.persist?.().catch(() => { });
}
