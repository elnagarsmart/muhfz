const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const app = () => $('#app');
const ICON = {
  play: '<path d="M8 5.2v13.6L19 12 8 5.2Z" fill="currentColor" stroke="none"/>',
  pause: '<rect x="6.6" y="5" width="3.8" height="14" rx="1.7" fill="currentColor" stroke="none"/><rect x="13.6" y="5" width="3.8" height="14" rx="1.7" fill="currentColor" stroke="none"/>',
  next: '<path d="M6 5.6v12.8L14.2 12 6 5.6Z" fill="currentColor" stroke="none"/><path d="M18 5.6v12.8"/>',
  prev: '<path d="M18 5.6v12.8L9.8 12 18 5.6Z" fill="currentColor" stroke="none"/><path d="M6 5.6v12.8"/>',
  close: '<path d="M6.6 6.6l10.8 10.8M17.4 6.6L6.6 17.4"/>'
};
function icon(n) {
  return `<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${ICON[n] || ''}</svg>`;
}
function codeErrText(e) {
  return e === 'used' ? 'الكود ده اتستخدم قبل كده — اطلب كود جديد من الأستاذ'
    : e === 'expired' ? 'الكود انتهت صلاحيته — اطلب كود جديد'
    : e === 'revoked' ? 'الكود ده ملغي — اطلب كود جديد'
    : e === 'throttled' ? 'محاولات كتير — استنى شوية'
    : 'الكود غلط';
}

const REC = [
  { n: 'الحصري المعلم', f: 'Husary_Muallim_128kbps' },
  { n: 'المنشاوي المعلم', f: 'Minshawy_Teacher_128kbps' },
  { n: 'الحصري مرتل', f: 'Husary_128kbps' },
  { n: 'عبد الباسط', f: 'Abdul_Basit_Murattal_192kbps' },
];

const SEED = [
  { n: 'عبد الرحمن', juz: 5, st: 'new', d: 'اليوم' },
  { n: 'مريم', juz: 3, st: 'wait', d: 'أمس' },
  { n: 'يوسف', juz: 2, st: 'new', d: 'من ٣ أيام' },
  { n: 'آية', juz: 6, st: 'wait', d: 'من ٥ أيام' },
  { n: 'خالد', juz: 1, st: 'new', d: 'من ٦ أيام' },
  { n: 'سلمى', juz: 8, st: 'done', d: 'من ٨ أيام' },
  { n: 'هدى', juz: 4, st: 'new', d: 'من ٩ أيام' },
  { n: 'عمر', juz: 2, st: 'wait', d: 'من ١٠ أيام' },
  { n: 'زينب', juz: 7, st: 'new', d: 'من ١١ يوم' },
  { n: 'علي', juz: 1, st: 'new', d: 'من ١٢ يوم' },
  { n: 'فاطمة', juz: 9, st: 'done', d: 'من ١٤ يوم' },
  { n: 'مصطفى', juz: 3, st: 'new', d: 'من ١٥ يوم' },
];

const S = {
  role: null,
  phone: '',
  route: 'login',
  student: 0,
  forStudent: false,
  ward: { s: 67, f: 1, t: 5, rec: 0, rep: 3 },
  wardDay: null, wardTarget: 'all', wardNote: '',
  font: 'cairo',
  editSt: null, halaqas: [],
  cur: 1,
  juz: 29,
  playing: false,
};

let META = null, FALLBACK = [], cache = {};

const API = window.MUHFZ_API || { url: '', key: '' };
const serverOn = () => !!API.url;
const T = { token: null, role: null, name: null, students: [] };
let STU = null;

function fetchT(url, opts, ms) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), ms || 12000);
  return fetch(url, Object.assign({}, opts || {}, { signal: ctl.signal })).finally(() => clearTimeout(t));
}

function signOut() {
  try { store.del('token'); store.del('sbat'); store.del('role'); store.del('pos'); } catch (e) {}
  T.token = null; T.name = null; T.students = []; S.role = null; STU = null;
  location.href = location.pathname + '?r=login';
}

async function rpc(fn, body, userToken) {
  try {
    const r = await fetchT(`${API.url}/rest/v1/rpc/${fn}`, {
      method: 'POST',
      headers: { apikey: API.key, Authorization: 'Bearer ' + (userToken || API.key), 'Content-Type': 'application/json' },
      body: JSON.stringify(body || {}),
    }, 12000);
    return await r.json();
  } catch (e) {
    return { ok: false, error: 'net' };
  }
}

/* ---- Supabase Auth: كود على الإيميل ---- */
async function sbSendCode(email) {
  const r = await fetch(`${API.url}/auth/v1/otp`, {
    method: 'POST',
    headers: { apikey: API.key, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, create_user: true }),
  });
  if (r.ok) return { ok: true };
  let e = ''; try { e = (await r.json()).msg || (await r.json()).error_description || ''; } catch (_) {}
  return { ok: false, error: e || 'send' };
}
async function sbVerifyCode(email, code) {
  const r = await fetch(`${API.url}/auth/v1/verify`, {
    method: 'POST',
    headers: { apikey: API.key, 'Content-Type': 'application/json' },
    body: JSON.stringify({ type: 'email', email, token: code }),
  });
  const j = await r.json().catch(() => ({}));
  if (r.ok && j.access_token) return { ok: true, token: j.access_token, user: j.user || {} };
  return { ok: false, error: j.error_description || j.msg || 'code' };
}
function saveSession(res) {
  T.token = res.token; T.role = res.role; T.name = res.name;
  store.set('token', T.token); store.set('trole', T.role); store.set('tname', T.name);
}
function link(code) { return location.origin + location.pathname + '#/c/' + code; }
function shareLink(code, name) {
  const url = link(code);
  if (navigator.share) return navigator.share({ title: name, url }).catch(() => {});
  return navigator.clipboard.writeText(url).catch(() => {});
}

const STORE = [
  { id: 'muhfz', name: 'المُحَفِّظ', tag: 'صندوق الحفظ والتلاوات', kind: 'self', icon: 'م' },
  { id: 'golden', name: 'المصحف الذهبي', tag: 'مصحف رقمي — ادخل من رابط الدعوة', kind: 'link',
    url: 'https://goldenquran.org/app?ref=P3ADA7', icon: 'ذ' },
];

const FONTS = [
  { id: 'cairo',  name: 'القاهرة',   ui: 'Cairo',           note: 'واجهة عصرية' },
  { id: 'tajawal',name: 'تجوّل',     ui: 'Tajawal',         note: 'واجهة خفيفة' },
  { id: 'naskh',  name: 'نسخ',       ui: 'NotoNaskhArabic', note: 'نسخ واضح' },
  { id: 'amiri',  name: 'أميري',     ui: 'Amiri',           note: 'مصحفي' },
  { id: 'reem',   name: 'ريم كوفي',  ui: 'ReemKufi',        note: 'كوفي' },
  { id: 'aref',   name: 'عارف رقعة', ui: 'ArefRuqaa',       note: 'رقعة' },
];

const store = {
  get(k, d) { try { const v = localStorage.getItem('muhfz:' + k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('muhfz:' + k, JSON.stringify(v)); } catch (e) {} },
  del(k) { try { localStorage.removeItem('muhfz:' + k); } catch (e) {} },
};
try { S.font = store.get('font', 'cairo') || 'cairo'; } catch (e) {}
function bindLinks() {
  $$('.linkish[data-go]').forEach(el => el.onclick = () => go(el.dataset.go));
}

T.token = store.get('token', null);
T.role = store.get('trole', null);
T.name = store.get('tname', null);

let students = store.get('students', null) || SEED.map(s => ({ ...s, sugg: null }));

const ar = n => String(n).replace(/\d/g, d => '٠١٢٣٤٥٣٦٤٥٦٧٨٩'[d] || d);
/* نوع الأرقام: lat (افتراضي) أو ar — بيتغيّر من اللينك ?d=ar، وسطر واحد يثبّته */
const DIGITS = (new URLSearchParams(location.search).get('d') || 'ar');
function esc(v) {
  return String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function arPlural(n, one, two, few, many) {
  const k = Math.abs(Math.round(+n || 0));
  if (k === 0) return `مفيش ${few}`;
  if (k === 1) return one;
  if (k === 2) return two;
  if (k >= 3 && k <= 10) return `${num(k)} ${few}`;
  return `${num(k)} ${many}`;
}
function numAr(n) { return String(n).split('').map(c => '٠١٢٣٤٥٦٧٨٩'[+c] ?? c).join(''); }
function num(n) { return DIGITS === 'ar' ? numAr(n) : String(n); }

const audio = new Audio();
audio.preload = 'auto';
let repLeft = 0;

function ayahUrl(s, a) {
  const r = REC[S.ward.rec];
  return `https://everyayah.com/data/${r.f}/${String(s).padStart(3, '0')}${String(a).padStart(3, '0')}.mp3`;
}

function wardCount() { return S.ward.t - S.ward.f + 1; }
function savePos() { store.set('pos', { s: S.ward.s, f: S.ward.f, t: S.ward.t, cur: S.cur, rec: S.ward.rec, rep: S.ward.rep, juz: S.juz }); }
function nextSurah() {
  const list = (META && META.juzSurahs[String(S.juz)]) || [];
  const i = list.indexOf(S.ward.s);
  if (i >= 0 && i < list.length - 1) { S.ward.s = list[i + 1]; S.ward.f = 1; S.ward.t = Math.min(5, surahAyahs(S.ward.s)); S.cur = 1; return true; }
  if (S.juz < 30) {
    S.juz += 1;
    const l2 = (META && META.juzSurahs[String(S.juz)]) || [];
    if (l2.length) { S.ward.s = l2[0]; S.ward.f = 1; S.ward.t = Math.min(5, surahAyahs(S.ward.s)); S.cur = 1; return true; }
  }
  return false;
}
function ayahHtml(t, n) {
  const parts = String(t).trim().split(/\s+/);
  const tail = parts.length > 2 ? parts.splice(-2).join(' ') : parts.join(' ');
  const head = parts.length > 2 ? parts.join(' ') + ' ' : '';
  return `<p class="ayah">${head}<span class="tail">${tail} <span class="num">${num(n)}</span></span></p>`;
}
function surahName(n) { const s = META && META.surahs.find(x => x[0] === n); return s ? s[1] : ''; }
function surahAyahs(n) { const s = META && META.surahs.find(x => x[0] === n); return s ? s[2] : 0; }

async function text(s) {
  if (cache[s] && cache[s].length) return cache[s];
  if (s === 67 && FALLBACK.length) { cache[s] = FALLBACK; return cache[s]; }
  try {
    const r = await fetchT(`https://api.alquran.cloud/v1/surah/${s}/quran-uthmani`, null, 9000);
    const j = await r.json();
    const list = (j && j.data && j.data.ayahs) ? j.data.ayahs.map((a, i) => {
      let t = a.text;
      if (i === 0 && s !== 1 && s !== 9) t = stripBasmala(t);
      return t.trim();
    }) : [];
    if (list.length) { cache[s] = list; S.textErr = false; }
    else { S.textErr = true; if (s === 67 && FALLBACK.length) cache[s] = FALLBACK; }
  } catch (e) {
    S.textErr = true;
    if (s === 67 && FALLBACK.length) cache[s] = FALLBACK;
  }
  return cache[s] || [];
}


const HARAKAT = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g;
const HARAKAT1 = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/;
function norm(t) { return t.replace(HARAKAT, '').replace(/[ٱأإآ]/g, 'ا').replace(/\s+/g, ''); }
function stripBasmala(t) {
  const target = 'بسماللهالرحمنالرحيم';
  if (!norm(t).startsWith(target)) return t;
  let letters = 0, i = 0;
  for (; i < t.length && letters < target.length; i++) {
    const ch = t[i];
    if (ch.trim() && !HARAKAT1.test(ch)) letters++;
  }
  while (i < t.length && (t[i].trim() === '' || HARAKAT1.test(t[i]))) i++;
  return t.slice(i).trim();
}

function tabbar(active) {
  const tabs = [
    ['box', 'الصناديق', '<path d="M12 3 3 8l9 5 9-5-9-5Z"/><path d="m3 13 9 5 9-5"/>'],
    ['ward', 'الورد', '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H19v16H6.5A2.5 2.5 0 0 0 4 21V5.5Z"/><path d="M8 7h7M8 11h7"/>'],
    ['listen', 'الاستماع', '<path d="M4 14v-2a8 8 0 0 1 16 0v2"/><path d="M4 14h3v6H6a2 2 0 0 1-2-2v-4Zm16 0h-3v6h1a2 2 0 0 0 2-2v-4Z"/>'],
  ];
  return '<div class="tabbar">' + tabs.map(([k, label, p]) =>
    `<div class="tap ${active === k ? 'on' : ''}" data-go="${k}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${p}</svg><span>${label}</span></div>`
  ).join('') + '</div>';
}

function appbar(sub, name, initial) {
  return `<div class="appbar"><div class="logo">م</div><div class="title">المُحَفِّظ<small>${sub}</small></div>
  <div class="avatar"><span class="nm">${name}</span><div class="av">${initial}</div></div></div>`;
}

/* ---------------- screens ---------------- */

function screenLogin() {
  if (serverOn()) {
    return `<div class="screen"><div class="hero">
    <div class="big-logo">م</div>
    <h1>ادخل وافتح صندوقك</h1>
    <p>اكتب الكود اللي وصلك من أستاذ الحلقة. كل كود بيفتح حساب واحد بس: الأستاذ، الطالب، أو ولي الأمر.</p>
    <div class="field"><span class="cc">#</span><div class="cur"></div><input id="lcode" inputmode="text" autocapitalize="characters" autocomplete="off" placeholder="كود الدخول" maxlength="6" value=""></div>
    <div class="btn primary sm tap" id="lgo">دخول</div>
    <div class="err" id="err">${S.linkErr ? codeErrText(S.linkErr) : ''}</div>
    <p style="text-align:center;font-size:11px;color:#98a2b3;margin:14px 0 0">مفيش كود؟ اطلبه من أستاذ الحلقة.</p>
    <p style="text-align:center;font-size:11.5px;color:#98a2b3;margin:10px 0 0">أستاذ؟ <b class="linkish" data-go="signin">دخول بالإيميل</b> · <b class="linkish" data-go="signup">حساب جديد</b></p>
    <p style="text-align:center;font-size:11.5px;color:#98a2b3;margin:8px 0 0"><b class="linkish" data-go="store">متجر النجار</b></p>
    </div>
    <div style="text-align:center;padding:0 26px 26px"><div style="font-family:'Amiri Quran',serif;font-size:16px;color:#c3cbd9;line-height:1.9">وَرَتِّلِ ٱلْقُرْءَانَ تَرْتِيلًا</div></div>
    <div class="foot2">بالمتابعة أنت توافق على شروط الاستخدام وسياسة الخصوصية</div></div>`;
  }
  return `<div class="screen"><div class="hero">
    <div class="big-logo">م</div>
    <h1>ادخل وافتح صندوقك</h1>
    <p>حساب واحد لكل واحد في الحلقة: الأستاذ يكتب الاقتراح، الطالب يسمع ويحفظ، وولي الأمر يتابع.</p>
    <div class="field"><span class="cc">+٢٠</span><div class="cur"></div><input id="phone" inputmode="tel" placeholder="رقم الموبايل" value=""></div>
    <div class="btn primary sm tap" id="send">أرسل كود الدخول</div>
    <div id="step2" style="display:none">
      <div class="field" style="margin-top:10px"><span class="cc">#</span><div class="cur"></div><input id="code" inputmode="numeric" placeholder="كود الدخول" maxlength="4"></div>
      <div class="btn primary sm tap" id="verify" style="margin-top:10px">دخول</div>
      <p style="font-size:10.5px;color:#98a2b3;text-align:center;margin:8px 0 0">نسخة تجريبية — الكود ١٢٣٤</p>
    </div>
    <div class="err" id="err"></div>
    <div class="or">أو</div>
    <div class="btn ghost sm tap" id="google" style="display:flex;align-items:center;justify-content:center;gap:9px">
      <svg width="17" height="17" viewBox="0 0 48 48"><path fill="#4285F4" d="M45.12 24.5c0-1.56-.14-3.06-.4-4.5H24v8.51h11.84c-.51 2.75-2.06 5.08-4.39 6.64v5.52h7.11c4.16-3.83 6.56-9.47 6.56-16.17z"/><path fill="#34A853" d="M24 46c5.94 0 10.92-1.97 14.56-5.33l-7.11-5.52c-1.97 1.32-4.49 2.1-7.45 2.1-5.73 0-10.58-3.87-12.31-9.07H4.34v5.7C7.96 41.07 15.4 46 24 46z"/><path fill="#FBBC05" d="M11.69 28.18C11.25 26.86 11 25.45 11 24s.25-2.86.69-4.18v-5.7H4.34A21.99 21.99 0 0 0 2 24c0 3.55.85 6.91 2.34 9.88l7.35-5.7z"/><path fill="#EA4335" d="M24 10.75c3.23 0 6.13 1.11 8.41 3.29l6.31-6.31C34.91 4.18 29.93 2 24 2 15.4 2 7.96 6.93 4.34 14.12l7.35 5.7c1.73-5.2 6.58-9.07 12.31-9.07z"/></svg>
      الدخول بحساب جوجل</div>
    <p style="text-align:center;font-size:11px;color:#98a2b3;margin:16px 0 0">لأستاذ · طالب · ولي أمر — كل واحد بيشوف اللي يخصه</p>
  </div>
  <div style="text-align:center;padding:0 26px 26px"><div style="font-family:'Amiri Quran',serif;font-size:16px;color:#c3cbd9;line-height:1.9">وَرَتِّلِ ٱلْقُرْءَانَ تَرْتِيلًا</div></div>
  <div class="foot2">بالمتابعة أنت توافق على شروط الاستخدام وسياسة الخصوصية</div></div>`;
}

function screenRoles() {
  const r = [['teacher', 'أستاذ', 'أ', 'بتكتب الاقتراح وتتابع الحلقة'], ['student', 'طالب', 'ط', 'بتسمع وتحفظ وتعلّم اللي خلّصته'], ['parent', 'ولي أمر', 'و', 'بتشوف صندوق ابنك والتزامه']];
  return `<div class="screen"><div class="hero" style="margin-top:-20px">
    <h1 style="font-size:24px;margin-bottom:6px">إنت مين؟</h1>
    <p>اختار دورك، والصندوق هيفتح على اللي يخصك بس.</p>
    ${r.map(([k, t, i, d]) => `<div class="role tap" data-role="${k}"><div class="ic">${i}</div><div><b>${t}</b><span>${d}</span></div><div class="go">‹</div></div>`).join('')}
  </div></div>`;
}

function screenTeacher() {
  const waiting = students.filter(s => s.st === 'wait').length;
  const counter = `${arPlural(students.length, 'طالب واحد', 'طالبين', 'طلاب', 'طالب')} · ${arPlural(waiting, 'مستني واحد', 'مستنيين', 'مستنيين الاقتراح', 'مستني الاقتراح')}`;
  return `<div class="screen">${appbar('حلقة الشيخ مروان', 'أستاذ', 'أ')}
  <div class="body">
    <div class="hdr"><h1>طلابي</h1><span class="cnt mono">${counter}</span></div>
    <div class="search">ابحث باسم الطالب…</div>
    <div class="scroll" style="max-height:calc(100% - 200px);padding-bottom:6px">
    ${students.map((s, i) => `<div class="stu tap" data-student="${i}" data-st="${s.st || 'new'}"><div class="av">${s.n[0]}</div>
      <div class="inf"><b>${esc(s.n)}</b><div class="rail3">${Array.from({ length: 15 }, (_, k) => `<i class="${k < Math.min(15, Math.round(s.juz / 30 * 15)) ? 'on' : ''}"></i>`).join('')}</div></div>
      <div class="rt"><b class="${s.st === 'wait' ? 'wait' : s.st === 'done' ? 'done' : ''}">${s.st === 'new' ? 'اقتراح جديد' : s.st === 'wait' ? 'مستني اقتراح' : 'خلص الجزء'}</b><span>${s.d}</span></div></div>`).join('')}
    </div>
    <div class="addbar"><div class="btn ghost tap" id="addstu">+ طالب جديد</div><div class="btn primary tap" data-pick="1">اقتراح جماعي</div></div>
  </div>${tabbar('box')}</div>`;
}

function screenPick() {
  const juz = S.juz;
  const list = (META.juzSurahs[String(juz)] || []);
  const sel = S.ward.s && list.includes(S.ward.s) ? S.ward.s : list[0];
  if (sel !== S.ward.s) { S.ward.s = sel; S.ward.f = 1; S.ward.t = Math.min(5, surahAyahs(sel)); }
  const max = surahAyahs(S.ward.s) || 1;
  const sName = surahName(S.ward.s);
  return `<div class="screen">${appbar('اختيار الورد', 'عبد الرحمن', 'ع')}
  <div class="body scroll-body" style="padding-bottom:130px">
    <h1 style="font-size:21px;margin-top:6px">اختار الجزء والسورة والآيات</h1>
    <p class="lede" style="margin-bottom:14px">ثلاث خطوات بس، وبعدها الورد يبقى محفوظ في صندوق الطالب.</p>
    <div class="card pad" style="margin-bottom:10px;padding:15px">
      <div class="spread"><div style="font-size:12.5px;font-weight:600">الورد لمين؟</div><span class="mono" style="font-size:10.5px;color:var(--muted)">النهاردة</span></div>
      <div class="rchips wt-chips" style="margin-top:10px">
        <div class="rc tap ${S.wardTarget === 'all' ? 'on' : ''}" data-wt="all">الحلقة كلها</div>
        ${((T.students && T.students.length) ? T.students : students).map((st, i) => `<div class="rc tap ${S.wardTarget === String(i) ? 'on' : ''}" data-wt="${i}">${st.name || st.n}</div>`).join('')}
      </div>
      <input id="wardnote" class="wnoteinput" placeholder="ملاحظة للطالب (اختياري)" value="${S.wardNote || ''}">
    </div>
    <div class="card pad" style="margin-bottom:10px;padding:15px">
      <div class="spread"><div style="font-size:12.5px;font-weight:600">الجزء <span class="chip" style="margin-inline-start:6px">${num(juz)}</span></div>
      <span class="mono" style="font-size:10.5px;color:var(--muted)">${num(30)} جزء</span></div>
      <div class="juzgrid">${Array.from({ length: 30 }, (_, k) => `<div class="jz tap ${k + 1 === juz ? 'sel' : ''}" data-juz="${k + 1}">${num(k + 1)}</div>`).join('')}</div>
    </div>
    <div class="card pad" style="margin-bottom:10px;padding:15px">
      <div class="spread"><div style="font-size:12.5px;font-weight:600">السورة <span class="chip" style="margin-inline-start:6px">${num(2)}</span></div>
      <span class="mono" style="font-size:10.5px;color:var(--muted)">سور الجزء ${num(juz)}</span></div>
      <div class="rchips" style="margin-top:10px">${list.map(n => `<div class="rc tap ${n === S.ward.s ? 'on' : ''}" data-surah="${n}">${surahName(n)}</div>`).join('')}</div>
    </div>
    <div class="card pad" style="padding:15px">
      <div class="spread"><div style="font-size:12.5px;font-weight:600">الآيات <span class="chip" style="margin-inline-start:6px">${num(3)}</span></div>
      <span class="mono" style="font-size:10.5px;color:var(--muted)">${num(max)} آية في السورة</span></div>
      <div class="stepper"><span class="lb">من الآية</span><div class="ctl2"><div class="tap" data-step="f-">−</div><b class="mono">${num(S.ward.f)}</b><div class="tap" data-step="f+">+</div></div></div>
      <div class="stepper"><span class="lb">إلى الآية</span><div class="ctl2"><div class="tap" data-step="t-">−</div><b class="mono">${num(S.ward.t)}</b><div class="tap" data-step="t+">+</div></div></div>
      <div style="text-align:center;font-size:11px;color:var(--muted);margin-top:10px" class="mono">${num(wardCount())} آيات · الجزء ${num(juz)} · ${sName}</div>
    </div>
  </div>
  <div style="padding:10px 18px 12px"><div class="btn primary tap" id="wardset">حدد ورد اليوم</div><div class="btn ghost tap" id="start" style="margin-top:8px">اقرأ الورد بنفسي</div><div id="wardmsg" class="wmsg"></div></div>
  ${tabbar('ward')}</div>`;
}

function screenRead(ayahs) {
  const c = S.cur;
  if (!ayahs || !ayahs.length) {
    const failed = !!S.textErr;
    return `<div class="screen">${appbar(`${surahName(S.ward.s)} · الجزء ${num(S.juz)}`, 'عبد الرحمن', 'ع')}
    <div class="body"><div class="card pad" style="padding:22px;text-align:center;margin-top:20px">
      <b style="font-size:13.5px">${failed ? 'النص مش محمّل' : 'بحمّل النص…'}</b>
      <p class="lede" style="margin:8px 0 14px;font-size:12px">${failed ? 'مفيش اتصال بالإنترنت. جرّب تاني أول ما الشبكة ترجع.' : 'لحظة واحدة.'}</p>
      ${failed ? '<div class="btn primary tap" id="retrytext">جرّب تاني</div>' : ''}
    </div></div>${tabbar('ward')}</div>`;
  }
  const from = Math.max(S.ward.f, c - 1), to = Math.min(S.ward.t, c + 1);
  const body = (ayahs || []).map((t, i) => ({ t, n: S.ward.f + i })).filter(x => x.n >= from && x.n <= to)
    .map(x => ayahHtml(x.t, x.n)).join('');
  const rec = REC[S.ward.rec].n;
  return `<div class="screen">${appbar(`${surahName(S.ward.s)} · الجزء ${num(S.juz)}`, 'عبد الرحمن', 'ع')}
  <div class="body">
    <div class="note"><p><b>اقتراح الأستاذ:</b> اسمع الآيات ${num(S.ward.f)}–${num(S.ward.t)} ${num(S.ward.rep)} مرات مع ${rec}، وبعدها احفظ الآيتين الأولى والثانية.</p></div>
    <div class="page quran">
      ${S.ward.s !== 1 && S.ward.s !== 9 ? '<div class="basmala">بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ</div>' : ''}
      ${body || '<div class="basmala" style="margin-top:40px">بنجهّز النص…</div>'}
      <div class="fade"></div>
    </div>
    <div class="navrow">
      <div class="navbtn tap ${c <= S.ward.f ? 'off' : ''}" id="preva">‹ السابقة</div>
      ${c >= S.ward.t
        ? `<div class="navbtn primary tap" id="nexts">السورة اللي بعدها ›</div>`
        : `<div class="navbtn tap" id="nexta">الآية اللي بعدها ›</div>`}
    </div>
    <a class="promo" href="https://goldenquran.org/app?ref=P3ADA7" target="_blank" rel="noopener noreferrer">
      <b>المصحف الذهبي</b><span>مصحف رقمي من النجار سمارت · افتح ↗</span></a>
    <div class="mini tap" id="openplay"><div class="pb" style="--p:${Math.round((c - S.ward.f + 1) / wardCount() * 100)}">${icon(S.playing ? 'pause' : 'play')}</div><div><div class="m1">${rec}</div><div class="m2">الآية ${num(c - S.ward.f + 1)} من ${num(wardCount())} · تكرار ${num(S.ward.rep)} مرات</div></div><div class="rr">تكرار ${num(S.ward.rep)}</div></div>
  </div>${tabbar('ward')}</div>`;
}

function screenPlay(ayahs) {
  const c = S.cur, i = c - S.ward.f;
  const t = (ayahs || [])[i] || '';
  return `<div class="screen"><div class="pltop"><div class="x tap" id="closeplay">${icon('close')}</div><div class="t"><b>سورة ${surahName(S.ward.s)}</b><span>الجزء ${num(S.juz)} · عبد الرحمن</span></div><div style="width:34px"></div></div>
  <div class="stage">
    <p class="big">${(()=>{const w=String(t).trim().split(/\s+/);const tail=w.length>2?w.splice(-2).join(' '):w.join(' ');const head=w.length>2?w.join(' ')+' ':'';return head+'<span class="tail">'+tail+' <span class="num" style="display:inline-grid;place-items:center;min-width:25px;height:25px;padding:0 4px;border-radius:999px;background:rgba(42,79,224,.10);color:#2a4fe0;font-family:\'IBM Plex Sans Arabic\',sans-serif;font-size:10.5px;font-weight:600;vertical-align:middle">'+num(c)+'</span></span>'})()}</p>
    <div class="count mono">الآية ${num(c - S.ward.f + 1)} من ${num(wardCount())} · <span style="color:#8b94a6">${c < S.ward.t ? 'التالي: الآية ' + num(c + 1) : 'آخر آية في الورد'}</span></div>
    <div class="wave">${Array.from({ length: 23 }, (_, k) => `<i class="${k < 15 ? 'on' : ''}" style="height:${[8,14,22,11,18,28,15,34,20,26,38,22,30,16,24,12,18,9,14,7,11,6,13][k]}px"></i>`).join('')}</div>
    <div class="scrub"><span id="t0">٠:٠٠</span><div class="bar" id="bar"><b id="fill" style="width:0%"></b><i id="knob" style="inset-inline-start:0%"></i></div><span id="t1">٠:٠٠</span></div>
    <div class="ctrl"><div class="s tap" id="prev">${icon('prev')}</div><div class="p tap" id="play">${icon(S.playing ? 'pause' : 'play')}</div><div class="s tap" id="next">${icon('next')}</div></div>
  </div>
  <div class="sect"><p class="lb">القارئ</p><div class="rchips">${REC.map((r, k) => `<div class="rc tap ${k === S.ward.rec ? 'on' : ''}" data-rec="${k}">${r.n}</div>`).join('')}</div></div>
  <div class="sect"><p class="lb">التكرار</p><div class="reps">${[1, 2, 3, 5, 10].map(n => `<div class="tap ${n === S.ward.rep ? 'on' : ''}" data-rep="${n}">${num(n)}</div>`).join('')}</div></div>
  ${tabbar('listen')}</div>`;
}

const AYAT_TOTAL = 6236;
function memorizedJuz(juz) {
  const at = Math.max(1, Math.min(30, Math.round(juz || 1)));
  return Math.max(0, at - 1);
}
function boxCard(juz) {
  const at = Math.max(1, Math.min(30, Math.round(juz || 1)));
  const done = memorizedJuz(juz);
  // مصدر واحد للحقيقة: نسبة الأجزاء، ومنها الآيات والنسبة — مفيش رقمين متضاربين
  const pct = Math.round(done / 30 * 100);
  const ayat = Math.round(pct / 100 * AYAT_TOTAL);
  return `<div class="boxc">
    <div class="spread"><div style="font-size:12.5px;font-weight:600">صندوق الحفظ</div><div class="chip">في الجزء ${num(at)}</div></div>
    <div class="rail">${Array.from({ length: 30 }, (_, k) => `<div class="c ${k + 1 <= done ? 'done' : k + 1 === at ? 'last' : ''}">${num(k + 1)}</div>`).join('')}</div>
    <div class="legend"><span><i style="background:#e9eeff"></i>محفوظ</span><span><i style="background:#3b62ff"></i>آخر جزء وصله</span><span><i style="background:#f4f6fb"></i>لسه</span></div>
    <div class="stat">
      <div><b class="mono">${num(ayat)}</b><span>آية من ${num(AYAT_TOTAL)}</span></div>
      <div><b class="mono">${num(done)}</b><span>أجزاء من ${num(30)}</span></div>
      <div><b class="mono">${num(pct)}٪</b><span>من المصحف</span></div>
    </div>
  </div>`;
}

function wardCard(s) {
  const w = S.wardDay;
  if (!w) return suggCard(s);
  return `<div class="wcard">
    <div class="wtop"><span class="dot"></span><b>ورد اليوم</b><span class="wtag">${S.route === 'parent' ? (w.for_student ? 'ورد ابنك' : 'ورد الحلقة') : (w.for_student ? 'خاص بيك' : 'للحلقة كلها')}</span></div>
    <div class="wmain"><b>${surahName(w.surah)}</b><span class="mono">الآيات ${num(w.from)}–${num(w.to)}</span></div>
    <div class="wmeta"><span>تكرار ${arPlural(w.repeat, 'مرة واحدة', 'مرتين', 'مرات', 'مرة')}</span><span>${REC[w.reciter] ? REC[w.reciter].n : 'المعلم'}</span></div>
    ${w.note ? `<p class="wnote">«${esc(w.note)}</p>` : ''}
    <div class="btn primary tap" id="wardopen" style="margin-top:10px">افتح ورد اليوم</div>
  </div>`;
}

function suggCard(s) {
  const w = S.ward;
  const txt = (serverOn() && STU && STU.student.suggestion) ? STU.student.suggestion : (s && s.sugg ? s.sugg : `اسمع الآيات ${num(w.f)}–${num(w.t)} ${num(w.rep)} مرات مع ${REC[w.rec].n}، وبعدها احفظ الآيتين الأولى والثانية.`);
  return `<div class="sg"><div class="top"><span class="dot"></span><b>اقتراح الأستاذ</b><span>آخر تحديث اليوم</span></div><p>${txt}</p></div>`;
}

function screenBox() {
  const s = (serverOn() && STU) ? { n: STU.student.name, juz: STU.student.juz } : (students[S.student] || students[0]);
  return `<div class="screen">${appbar('صندوق الحفظ', s.n, s.n[0])}
  <div class="body scroll-body">
    <div class="hdr"><h1>${esc(s.n)}</h1><div class="sub">ورد اليوم جاهز · الجزء ${num(S.juz)}</div></div>
    ${boxCard(s.juz)}
    ${wardCard(s)}
    <div class="recbox">
      <div class="spread"><b style="font-size:13px">تلاوتك</b><span class="mono recct">${arPlural((S.recs || []).length, 'تسجيل واحد', 'تسجيلين', 'تسجيلات', 'تسجيل')}</span></div>
      <div class="btn primary tap" id="recopen" style="margin-top:10px">● سجّل تلاوتك</div>
      <div class="reclist">${recListHtml((S.recs || []).slice(0, 3), 'student')}</div>
    </div>
    <div class="actions"><div class="btn primary tap" id="openward">افتح الورد</div><div class="btn ghost tap" data-go="listen">استمع</div></div>
    <div class="btn ghost sm tap" data-out style="margin-top:10px">خروج من الحساب</div>
  </div>${tabbar('box')}</div>`;
}

function screenParent() {
  const s = (serverOn() && STU) ? { n: STU.student.name, juz: STU.student.juz } : (students[S.student] || students[0]);
  const WD = ['الأحد', 'الاتنين', 'التلات', 'الأربع', 'الخميس', 'الجمعة', 'السبت'];
  const wk = S.week;
  const days = (wk && wk.days ? wk.days : []).map(x => {
    const dt = new Date(x.d + 'T00:00:00');
    return [WD[dt.getDay()] || '', (x.recs || 0) > 0, x.recs || 0];
  });
  const weekCard = wk
    ? `<div class="week"><div class="wtop"><b>التزام آخر ٧ أيام</b><span class="mono">${num(wk.days_done || 0)} من ${num(7)}</span></div>
        <div class="wdays">${days.map(([d, ok]) => `<div class="${ok ? 'ok' : 'miss'}"><i>${ok ? '✓' : '!'}</i>${d}</div>`).join('')}</div>
        <div class="wsum">
          <span>${arPlural(wk.recs_total || 0, 'تسجيل واحد', 'تسجيلين', 'تسجيلات', 'تسجيل')} الأسبوع ده</span>
          <span>${arPlural(wk.ok_total || 0, 'واحد مقبول', 'اتنين مقبولين', 'مقبولين', 'مقبول')}</span>
          <span>${wk.streak ? arPlural(wk.streak, 'يوم متصل', 'يومين متصلين', 'أيام متصلة', 'يوم متصل') : 'مفيش سلسلة لسه'}</span>
        </div></div>`
    : `<div class="week"><div class="wtop"><b>التزام آخر ٧ أيام</b></div>
        <p class="lede" style="margin:6px 0 0;font-size:11.5px">مفيش بيانات لسه — أول ما يبعت تلاوة هتظهر هنا.</p></div>`;
  return `<div class="screen">${appbar('متابعة ولي الأمر', 'ولي الأمر', 'و')}
  <div class="body scroll-body" style="padding-bottom:120px">
    <div class="who"><div class="av2">${esc(s.n[0])}</div><div><b>${esc(s.n)}</b><span>صندوق الحفظ · الجزء ${num(S.juz)}</span></div><div class="tag">ولي الأمر</div></div>
    ${boxCard(s.juz)}
    ${wardCard(s)}
    ${weekCard}
    <div class="actions"><div class="btn primary tap" data-go="listen">استمع للورد</div><div class="btn ghost tap" id="share">شارك</div></div>
    <div class="btn ghost sm tap" data-out style="margin-top:10px">خروج من الحساب</div>
    <p style="text-align:center;font-size:10.5px;color:#98a2b3;margin:12px 0 0">الصندوق والاقتراح من الأستاذ — بيتحدّثوا لوحدهم</p>
  </div>${tabbar('box')}</div>`;
}


function stuSheet() {
  const h = S.halaqas || [];
  return `<div class="sheet" id="stusheet"><div class="sheetcard">
    <div class="sheet-h"><b>طالب جديد</b><div class="x tap" id="stux">✕</div></div>
    <input id="stuname" class="wnoteinput" placeholder="اسم الطالب" style="margin-top:8px">
    ${h.length ? `<div class="rchips wt-chips" style="margin-top:10px">${h.map(x => `<div class="rc tap" data-sh="${x.id}">${esc(x.name)}</div>`).join('')}</div>` : ''}
    <div class="btn primary tap" id="stusave" style="margin-top:12px">أضف الطالب</div>
    <div class="wmsg" id="stuerr"></div>
  </div></div>`;
}

function screenStore() {
  const card = (a) => a.kind === 'link'
    ? `<a class="scard tap" href="${a.url}" target="_blank" rel="noopener noreferrer">
        <div class="sic">${a.icon}</div>
        <div class="sinf"><b>${a.name}</b><span>${a.tag}</span></div>
        <div class="sgo">افتح ↗</div></a>`
    : `<div class="scard">
        <div class="sic">${a.icon}</div>
        <div class="sinf"><b>${a.name}</b><span>${a.tag}</span></div>
        <div class="sgo done">انت جواه</div></div>`;
  return `<div class="screen">${appbar('متجر النجار', 'النجار سمارت', 'ن')}
  <div class="body scroll-body" style="padding-bottom:110px">
    <div class="hdr"><h1>متجر النجار</h1><div class="sub">${arPlural(STORE.length, 'تطبيق واحد', 'تطبيقين', 'تطبيقات', 'تطبيق')} من عندنا</div></div>
    ${STORE.map(card).join('')}
    <div class="btn primary tap" id="installapp" style="margin-top:6px">ثبّت التطبيق على الشاشة الرئيسية</div>
    <p class="lede" style="margin:10px 2px 0;font-size:11px">على الآيفون: زرار المشاركة ← «إضافة إلى الشاشة الرئيسية». روابط التنزيل بتتضاف أول ما الأستاذ يبعتها.</p>
  </div>${tabbar('box')}</div>`;
}

function screenStudentEdit() {
  const st = S.editSt || {};
  const juz = st.juz || 29;
  const list = META.juzSurahs[String(juz)] || [];
  const sName = surahName(st.surah || list[0] || 67);
  const max = surahAyahs(st.surah || list[0] || 67) || 1;
  const h = S.halaqas || [];
  return `<div class="screen">${appbar('بيانات الطالب', T.name || 'أستاذ', 'أ')}
  <div class="body scroll-body" style="padding-bottom:120px">
    <div class="hdr"><h1>${st.name || 'طالب'}</h1><div class="sub">${st.student_code ? 'كود الطالب ' + st.student_code : 'تعديل الاسم وموضع الحفظ'}</div></div>
    <div class="card pad" style="padding:15px;margin-bottom:10px">
      <div class="spread"><div style="font-size:12.5px;font-weight:600">الاسم</div></div>
      <input id="edname" class="wnoteinput" value="${esc(st.name || '')}" style="margin-top:9px">
    </div>
    <div class="card pad" style="padding:15px;margin-bottom:10px">
      <div class="spread"><div style="font-size:12.5px;font-weight:600">الحلقة</div></div>
      <div class="rchips wt-chips" style="margin-top:10px">
        <div class="rc tap ${!st.halaqa_id ? 'on' : ''}" data-eh="">بدون حلقة</div>
        ${h.map(x => `<div class="rc tap ${st.halaqa_id === x.id ? 'on' : ''}" data-eh="${x.id}">${esc(x.name)}</div>`).join('')}
        <div class="rc tap" id="newh">+ حلقة</div>
      </div>
    </div>
    <div class="card pad" style="padding:15px">
      <div class="spread"><div style="font-size:12.5px;font-weight:600">موضع الحفظ</div><span class="chip">${sName}</span></div>
      <div class="juzgrid" style="margin-top:10px">${Array.from({ length: 30 }, (_, k) => `<div class="jz tap ${k + 1 === juz ? 'sel' : ''}" data-ej="${k + 1}">${num(k + 1)}</div>`).join('')}</div>
      <div class="rchips" style="margin-top:12px">${list.map(n => `<div class="rc tap ${n === (st.surah || list[0]) ? 'on' : ''}" data-es="${n}">${surahName(n)}</div>`).join('')}</div>
      <div class="stepper"><span class="lb">من الآية</span><div class="ctl2"><div class="tap" data-estep="f-">−</div><b class="mono">${num(st.ayah_from || 1)}</b><div class="tap" data-estep="f+">+</div></div></div>
      <div class="stepper"><span class="lb">إلى الآية</span><div class="ctl2"><div class="tap" data-estep="t-">−</div><b class="mono">${num(st.ayah_to || 5)}</b><div class="tap" data-estep="t+">+</div></div></div>
      <div style="text-align:center;font-size:11px;color:var(--muted);margin-top:10px" class="mono">${num(max)} آية في السورة</div>
    </div>
    <div class="btn primary tap" id="edsave" style="margin-top:12px">حفظ</div>
    <div class="btn ghost tap" id="edward" style="margin-top:8px">حدد ورد النهاردة للطالب ده</div>
    <div class="btn ghost tap" id="edarch" style="margin-top:8px;color:#FF9E8F">${st.archived_at ? 'رجّعه للقائمة' : 'أرشف الطالب'}</div>
    <div class="wmsg" id="edmsg"></div>
  </div>${tabbar('box')}</div>`;
}

function screenTeacherServer() {
  const wait = T.students.filter(s => !s.suggestion).length;
  const rows = T.students.map((s, i) => `<div class="stu tap" data-ss="${i}" data-st="${s.suggestion ? 'new' : 'wait'}"><div class="av">${s.name[0] || 'ط'}</div>
    <div class="inf"><b>${esc(s.name)}</b><div class="rail3">${Array.from({ length: 15 }, (_, k) => `<i class="${k < Math.min(15, Math.round((s.juz || 0) / 30 * 15)) ? 'on' : ''}"></i>`).join('')}</div></div>
    <div class="rt"><b class="${s.suggestion ? '' : 'wait'}">${s.suggestion ? 'اقتراح جديد' : 'مستني اقتراح'}</b><span>${s.student_code || ''}</span></div></div>`).join('');
  return `<div class="screen">${appbar(T.name || 'أستاذ', 'أستاذ', 'أ')}
  <div class="body">
    <div class="hdr"><h1>طلابي</h1><span class="cnt mono">${arPlural(T.students.length, 'طالب واحد', 'طالبين', 'طلاب', 'طالب')} · ${arPlural(wait, 'مستني واحد', 'مستنيين', 'مستنيين الاقتراح', 'مستني الاقتراح')}</span></div>
    <div class="btn ghost sm tap" data-out style="margin:0 0 10px">خروج من الحساب</div>
    <div class="addbar" style="margin:2px 0 12px"><div class="btn primary tap" id="recsbtn">التلاوات${(S.recs || []).filter(r => r.status === 'new').length ? ' · ' + num((S.recs || []).filter(r => r.status === 'new').length) : ''}</div><div class="btn ghost tap" id="codes">الأكواد</div><div class="btn ghost tap" id="addstu2">+ طالب</div></div>
    <div class="scroll" style="max-height:calc(100% - 210px);padding-bottom:6px">${rows || '<p class="lede" style="margin-top:30px">مفيش طلاب لسه — دوس «+ طالب».</p>'}</div>
  </div>${tabbar('box')}</div>`;
}

function screenCodes() {
  const expTxt = (d) => {
    if (!d) return 'منتهي';
    const days = Math.max(0, Math.round((new Date(d) - Date.now()) / 86400000));
    return days > 1 ? `باقي ${arPlural(days, 'يوم', 'يومين', 'أيام', 'يوم')}` : 'باقي أقل من يوم';
  };
  const row = (s, role, code, exp) => `
    <div class="row" style="margin-top:10px;gap:7px;align-items:center">
      <div class="codebox"><span>${role === 'student' ? 'كود الطالب' : 'كود ولي الأمر'}</span>
        <b class="mono">${code || '—'}</b>
        <em style="font-size:9.5px;color:var(--muted);font-style:normal">${code ? expTxt(exp) : 'مفيش كود شغّال'}</em></div>
      <div class="tap btn ghost" style="height:38px;flex:0 0 auto;padding:0 10px;font-size:11px;border-radius:12px" data-share="${code || ''}" data-who="${esc(s.name)}">شارك</div>
      <div class="tap btn ghost" style="height:38px;flex:0 0 auto;padding:0 10px;font-size:11px;border-radius:12px" data-new="${s.id}|${role}">جديد</div>
      <div class="tap btn ghost" style="height:38px;flex:0 0 auto;padding:0 10px;font-size:11px;border-radius:12px" data-revoke="${code || ''}">إلغاء</div>
    </div>
    ${code ? `<div class="mono" style="font-size:9.5px;color:#98a2b3;margin-top:6px;word-break:break-all;direction:ltr;text-align:left">${link(code)}</div>` : ''}`;
  const card = (s) => `<div class="card pad" style="margin-bottom:10px">
    <div class="spread"><b style="font-size:14px">${esc(s.name)}</b><span class="mono" style="font-size:11px;color:var(--muted)">${arPlural(s.juz || 0, 'جزء واحد', 'جزءين', 'أجزاء', 'جزءًا')}</span></div>
    ${row(s, 'student', s.student_code, s.student_expires)}
    ${row(s, 'guardian', s.guardian_code, s.guardian_expires)}</div>`;
  return `<div class="screen">${appbar('الأكواد واللينكات', 'أستاذ', 'أ')}
  <div class="body">
    <h1 style="font-size:21px;margin-top:6px">أكواد الطلاب</h1>
    <p class="lede" style="margin-bottom:14px">كل طالب ليه كودين: واحد ليه وواحد لولي أمره. «شارك» يبعت اللينك، و«جديد» يلغي القديم ويمنح كود جديد.</p>
    <div class="scroll" style="max-height:calc(100% - 220px);padding-bottom:6px">${T.students.map(card).join('') || '<p class="lede">مفيش طلاب لسه.</p>'}</div>
  </div>${tabbar('box')}</div>`;
}

/* ---------------- router ---------------- */

function go(route) {
  S.route = route;
  history.replaceState(null, '', '#' + route);
  render();
}


async function loadTeacher() {
  const res = await rpc('teacher_data', { p_token: T.token });
  if (res && res.ok) { T.name = res.teacher; T.students = res.students || []; return true; }
  return false;
}
async function loadStudent() {
  const res = await rpc('student_data', { p_token: T.token });
  if (res && res.ok) {
    STU = res;
    S.ward = { s: res.student.surah, f: res.student.from, t: res.student.to, rec: res.student.reciter, rep: res.student.repeat };
    S.juz = res.student.juz || 29;
    return true;
  }
  return false;
}


/* ================= تسجيل الأستاذ بالإيميل + مركز التحكم ================= */
function screenSignup() {
  return `<div class="screen">${appbar('تسجيل أستاذ جديد', 'أستاذ', 'أ')}
  <div class="body">
    <h1 class="disp">اعمل حسابك</h1>
    <p class="lede" style="margin-bottom:18px">اكتب اسمك وإيميلك، وهنبعتلك كود ٦ أرقام. مفيش باسورد خالص.</p>
    <div class="field"><span class="cc">✎</span><input id="su-name" placeholder="اسمك زي ما الطلاب يعرفوه" value=""></div>
    <div class="field" style="margin-top:10px"><span class="cc">@</span><input id="su-mail" inputmode="email" autocomplete="email" placeholder="الإيميل" value=""></div>
    <div class="btn primary tap" id="su-go" style="margin-top:14px">ابعتلي الكود</div>
    <div class="err" id="err"></div>
    <p class="hint">لما توافق الإدارة على حسابك، هتقدر تصدر أكواد لطلابك.</p>
  </div>${tabbar('box')}</div>`;
}

function screenSignin() {
  return `<div class="screen">${appbar('دخول بالإيميل', 'أستاذ', 'أ')}
  <div class="body">
    <h1 class="disp">ادخل بحسابك</h1>
    <p class="lede" style="margin-bottom:18px">اكتب إيميلك وهنبعتلك كود دخول.</p>
    <div class="field"><span class="cc">@</span><input id="si-mail" inputmode="email" autocomplete="email" placeholder="الإيميل" value=""></div>
    <div class="btn primary tap" id="si-go" style="margin-top:14px">ابعتلي كود الدخول</div>
    <div class="err" id="err"></div>
    <p class="hint">أول مرة؟ <b class="linkish" data-go="signup">سجّل حساب جديد</b></p>
  </div>${tabbar('box')}</div>`;
}

function screenOtp() {
  const to = (S.pending && S.pending.email) || '';
  return `<div class="screen">${appbar('كود الإيميل', 'أستاذ', 'أ')}
  <div class="body">
    <h1 class="disp">الكود في إيميلك</h1>
    <p class="lede" style="margin-bottom:18px">بعتنا ٦ أرقام على <b dir="ltr" style="color:#F0D194">${to}</b>. اكتبهم هنا.</p>
    <div class="field otp"><input id="otp-code" inputmode="numeric" maxlength="6" placeholder="——————" value=""></div>
    <div class="btn primary tap" id="otp-go" style="margin-top:14px">تأكيد</div>
    <div class="err" id="err"></div>
    <p class="hint"><b class="linkish" id="otp-again">ابعتهولي تاني</b> · <b class="linkish" data-go="login">رجوع</b></p>
  </div>${tabbar('box')}</div>`;
}

function screenPending() {
  const st = (S.pending && S.pending.status) || 'pending';
  const txt = st === 'disabled' ? 'حسابك متوقف. كلّم الإدارة.' : 'حسابك مستني موافقة الإدارة. أول ما يتوافق عليه هتقدر تدخل وتصدر أكواد لطلابك.';
  return `<div class="screen">${appbar('حسابك', 'أستاذ', 'أ')}
  <div class="body">
    <div class="wait-card">
      <div class="wait-ring"><i></i></div>
      <h1>${st === 'disabled' ? 'الحساب متوقف' : 'مستني الموافقة'}</h1>
      <p>${txt}</p>
      <div class="wait-meta mono" dir="ltr">${(S.pending && S.pending.email) || ''}</div>
    </div>
    <div class="btn ghost tap" id="signout" style="margin-top:14px">خروج</div>
  </div>${tabbar('box')}</div>`;
}

function screenOwner() {
  const rows = (S.ownerList || []).map(t => `<div class="card pad trow">
    <div class="spread"><b>${esc(t.name || 'أستاذ')}</b>
      <span class="st ${t.status}">${t.status === 'approved' ? 'معتمد' : t.status === 'pending' ? 'مستني' : 'متوقف'}</span></div>
    <div class="mono tmeta" dir="ltr">${t.email || ''}</div>
    <div class="trow2">
      <span class="mono">${arPlural(t.students || 0, 'طالب واحد', 'طالبين', 'طلاب', 'طالب')}</span>
      ${t.is_owner ? '<span class="tag">أنت</span>' : `
      <div class="tactions">
        ${t.status === 'approved'
          ? `<div class="btn ghost sm tap" data-dis="${t.id}">إيقاف</div>`
          : `<div class="btn primary sm tap" data-appr="${t.id}">${t.status === 'disabled' ? 'تشغيل' : 'موافقة'}</div>`}
        ${t.status === 'pending' ? `<div class="btn ghost sm tap" data-rej="${t.id}">رفض</div>` : ''}
      </div>`}
    </div></div>`).join('');
  const log = (S.ownerLog || []).map(e => `<div class="lrow"><span class="mono">${(e.at || '').slice(11, 16)}</span>
    <b>${e.kind === 'signup' ? 'تسجيل' : e.kind === 'approved' ? 'موافقة' : e.kind === 'disabled' ? 'إيقاف' : e.kind === 'pending' ? 'رفض' : e.kind}</b>
    <span class="mono" dir="ltr">${e.email || ''}</span></div>`).join('');
  const cur = FONTS.find(f => f.id === S.font) || FONTS[0];
  const fontCard = `<div class="card pad" style="margin-bottom:12px">
    <div class="spread"><b style="font-size:12.5px">خط التطبيق</b>
      <span class="mono" style="font-size:10.5px;color:var(--muted)">${cur.name}</span></div>
    <p class="lede" style="margin:6px 0 0;font-size:11px">الخط بيتطبق على كل الشاشات وبيتحفظ على الجهاز.</p>
    <div class="fontgrid">${FONTS.map(f => `<div class="fchip tap ${f.id === S.font ? 'on' : ''}" data-font="${f.id}" style="font-family:'${f.ui}',serif">
      <b>${f.name}</b><span>بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ</span><i>${f.note}</i></div>`).join('')}</div>
  </div>`;
  return `<div class="screen">${appbar('مركز التحكم', 'المالك', 'م')}
  <div class="body">
    <div class="hdr"><h1>الأساتذة</h1><span class="cnt mono">${arPlural((S.ownerList || []).length, 'حساب واحد', 'حسابين', 'حسابات', 'حساب')}</span></div>
    <div class="scroll" style="padding-bottom:26px">
      <div class="btn ghost sm tap" data-out style="margin-bottom:12px">خروج من الحساب</div>
      ${fontCard}
      ${rows || '<p class="lede">مفيش أساتذة لسه.</p>'}
      <h2 class="sect2">آخر الأحداث</h2>
      ${log || '<p class="lede">مفيش أحداث.</p>'}
    </div>
  </div>${tabbar('box')}</div>`;
}

function bindPending() {
  bindLinks();
  bindTabbar();
  const out = $('#signout');
  if (out) out.onclick = () => { store.del('token'); store.del('sbat'); location.reload(); };
}

function bindSignup() {
  bindLinks();
  const goBtn = $('#su-go'), err = $('#err');
  goBtn.onclick = async () => {
    const name = ($('#su-name').value || '').trim();
    const email = ($('#su-mail').value || '').trim().toLowerCase();
    if (name.length < 2) { err.textContent = 'اكتب اسمك'; return; }
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { err.textContent = 'اكتب إيميل صحيح'; return; }
    goBtn.textContent = 'بنبعت…';
    const r = await sbSendCode(email);
    goBtn.textContent = 'ابعتلي الكود';
    if (!r.ok) { err.textContent = 'مقدرناش نبعت الكود — جرّب تاني'; return; }
    S.pending = { mode: 'signup', name, email };
    go('otp');
  };
}

function bindSignin() {
  bindLinks();
  const goBtn = $('#si-go'), err = $('#err');
  goBtn.onclick = async () => {
    const email = ($('#si-mail').value || '').trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { err.textContent = 'اكتب إيميل صحيح'; return; }
    goBtn.textContent = 'بنبعت…';
    const r = await sbSendCode(email);
    goBtn.textContent = 'ابعتلي كود الدخول';
    if (!r.ok) { err.textContent = 'مقدرناش نبعت الكود — جرّب تاني'; return; }
    S.pending = { mode: 'signin', email };
    go('otp');
  };
}

function bindOtp() {
  bindLinks();
  const goBtn = $('#otp-go'), err = $('#err');
  const submit = async () => {
    const code = ($('#otp-code').value || '').trim();
    if (code.length < 6) { err.textContent = 'الكود ٦ أرقام'; return; }
    goBtn.textContent = 'بنتأكد…';
    const v = await sbVerifyCode(S.pending.email, code);
    if (!v.ok) { goBtn.textContent = 'تأكيد'; err.textContent = 'الكود غلط أو انتهت مدته'; return; }
    store.set('sbat', v.token);
    let res;
    // أي إيميل في قائمة المالكين بياخد صفة المالك على طول
    const cl = await rpc('owner_claim', {}, v.token);
    if (cl && cl.ok) {
      store.del('role');
      res = await rpc('teacher_session_from_auth', {}, v.token);
      if (res && res.ok) {
        saveSession(res); S.role = 'teacher';
        history.replaceState(null, '', location.pathname);
        await loadTeacher(); S.route = 'owner'; render(); return;
      }
    }
    if (S.pending.mode === 'signup') {
      res = await rpc('teacher_signup', { p_name: S.pending.name }, v.token);
      if (res && res.ok && res.status !== 'approved') { S.pending.status = res.status; go('pending'); return; }
    }
    res = await rpc('teacher_session_from_auth', {}, v.token);
    if (!res || !res.ok) {
      S.pending.status = (res && res.error) || 'pending';
      if (cl && cl.email) S.pending.email = cl.email;
      go('pending'); return;
    }
    saveSession(res);
    S.role = 'teacher';
    history.replaceState(null, '', location.pathname);
    await loadTeacher();
    S.route = res.is_owner ? 'owner' : 'teacher';
    render();
  };
  goBtn.onclick = submit;
  $('#otp-code').onkeydown = (e) => { if (e.key === 'Enter') submit(); };
  $('#otp-code').focus();
  const again = $('#otp-again');
  if (again) again.onclick = async () => { await sbSendCode(S.pending.email); err.textContent = 'بعتناه تاني'; };
}

async function loadOwner() {
  const res = T.token
    ? await rpc('owner_teachers_t', { p_token: T.token })
    : await rpc('owner_teachers', {}, store.get('sbat', null));
  if (res && res.ok) { S.ownerList = res.teachers || []; S.ownerLog = res.log || []; return true; }
  if (new URLSearchParams(location.search).get('preview') === '1') {
    S.ownerList = [
      { id: 'p0', name: 'الشيخ مروان', email: 'alnagarsmartsystem@gmail.com', status: 'approved', is_owner: true, students: 12 },
      { id: 'p1', name: 'أ. أحمد سيد', email: 'ahmed.sayed@example.com', status: 'pending', is_owner: false, students: 0 },
      { id: 'p2', name: 'أ. فاطمة علي', email: 'fatma.ali@example.com', status: 'approved', is_owner: false, students: 8 },
      { id: 'p3', name: 'أ. يوسف حسن', email: 'youssef.h@example.com', status: 'disabled', is_owner: false, students: 3 }
    ];
    S.ownerLog = [
      { at: '2026-12-17T06:40:00Z', kind: 'signup', email: 'ahmed.sayed@example.com', note: 'أ. أحمد سيد' },
      { at: '2026-12-16T21:12:00Z', kind: 'approved', email: 'fatma.ali@example.com', note: 'أ. فاطمة علي' },
      { at: '2026-12-16T19:03:00Z', kind: 'disabled', email: 'youssef.h@example.com', note: 'أ. يوسف حسن' }
    ];
    return true;
  }
  return false;
}

function bindOwner() {
  bindLinks();
  bindTabbar();
  const set = async (id, status) => {
    if (T.token) await rpc('owner_set_status_t', { p_token: T.token, p_teacher: id, p_status: status });
    else await rpc('owner_set_status', { p_teacher: id, p_status: status }, store.get('sbat', null));
    await loadOwner();
    app().innerHTML = screenOwner(); bindOwner();
  };
  $$('[data-font]').forEach(el => el.onclick = () => { S.font = el.dataset.font; store.set('font', S.font); render(); });
  $$('[data-appr]').forEach(el => el.onclick = () => set(el.dataset.appr, 'approved'));
  $$('[data-dis]').forEach(el => el.onclick = () => set(el.dataset.dis, 'disabled'));
  $$('[data-rej]').forEach(el => el.onclick = () => set(el.dataset.rej, 'pending'));
  const out = $('#signout'); if (out) out.onclick = () => { store.del('token'); store.del('sbat'); location.reload(); };
}


/* ================= التلاوات ================= */
let REC_MR = null, REC_CHUNKS = [], REC_START = 0, REC_TIMER = null, REC_BLOB = null;

function recStatusChip(st) {
  return st === 'ok' ? '<span class="rchip ok">اتقبلت</span>'
    : st === 'redo' ? '<span class="rchip redo">محتاجة إعادة</span>'
    : '<span class="rchip new">مستنية المراجعة</span>';
}

function recListHtml(items, role) {
  if (!items || !items.length) return '<p class="lede" style="margin:8px 2px">مفيش تلاوات لسه.</p>';
  return items.map(r => `<div class="reccard">
    <div class="recrow"><b>${role === 'teacher' ? esc(r.student || '') : surahName(r.surah)}</b>
      ${recStatusChip(r.status)}</div>
    <div class="recmeta mono">${surahName(r.surah)} · ${num(r.ayah_from)}–${num(r.ayah_to)} · ${fmt(r.seconds || 0)}</div>
    ${r.note ? `<div class="recnote">«${esc(r.note)}»</div>` : ''}
    <div class="recact">
      <div class="btn ghost sm tap" data-play="${r.id}">▶ اسمع</div>
      ${role === 'teacher' && r.status !== 'ok' ? `<div class="btn primary sm tap" data-ok="${r.id}">صح</div>` : ''}
      ${role === 'teacher' && r.status !== 'redo' ? `<div class="btn ghost sm tap" data-redo="${r.id}">محتاج إعادة</div>` : ''}
    </div></div>`).join('');
}

function recSheet() {
  return `<div class="sheet" id="recsheet">
    <div class="sheetcard">
      <div class="sheet-h"><b>سجّل تلاوتك</b><div class="x tap" id="recclose">✕</div></div>
      <div class="reclab">الوقت</div>
      <div class="rectimer mono" id="rectimer">0:00</div>
      <div class="recwave" id="recwave">${Array.from({ length: 21 }, () => '<i></i>').join('')}</div>
      <div class="recbtns">
        <div class="recbtn tap" id="recstart">●</div>
      </div>
      <div class="rechint" id="rechint">دوس الزرار الأحمر وابدأ تلاوتك</div>
      <div class="btn primary tap" id="recsend" style="display:none;margin-top:14px">ابعت للأستاذ</div>
      <div class="err" id="recerr"></div>
    </div></div>`;
}

function bindRecorder() {
  const sheet = $('#recsheet'); if (!sheet) return;
  const start = $('#recstart'), timerEl = $('#rectimer'), hint = $('#rechint'), send = $('#recsend'), err = $('#recerr');
  const close = $('#recclose');
  if (close) close.onclick = () => { stopTracks(); sheet.remove(); };
  let audioEl = null;
  function stopTracks() { if (REC_MR && REC_MR.state !== 'inactive') { try { REC_MR.stop(); } catch (e) {} } if (REC_TIMER) clearInterval(REC_TIMER); }
  start.onclick = async () => {
    if (REC_MR && REC_MR.state === 'recording') {
      REC_MR.stop(); clearInterval(REC_TIMER);
      start.textContent = '●'; start.classList.remove('on');
      return;
    }
    err.textContent = '';
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      REC_CHUNKS = [];
      REC_MR = new MediaRecorder(stream, { mimeType: MediaRecorder.isTypeSupported('audio/webm;codecs=opus') ? 'audio/webm;codecs=opus' : 'audio/webm', audioBitsPerSecond: 24000 });
      REC_MR.ondataavailable = (e) => { if (e.data && e.data.size) REC_CHUNKS.push(e.data); };
      REC_MR.onstop = () => {
        stream.getTracks().forEach(t => t.stop());
        REC_BLOB = new Blob(REC_CHUNKS, { type: 'audio/webm' });
        hint.textContent = `سجلت ${fmt(Math.round((Date.now() - REC_START) / 1000))} — اسمعها الأول`;
        send.style.display = 'block';
        if (audioEl) { audioEl.pause(); }
        audioEl = new Audio(URL.createObjectURL(REC_BLOB));
      };
      REC_MR.start();
      REC_START = Date.now();
      start.textContent = '■'; start.classList.add('on');
      hint.textContent = 'بنسجل… دوس ■ لما تخلص';
      REC_TIMER = setInterval(() => { timerEl.textContent = fmt(Math.round((Date.now() - REC_START) / 1000)); }, 250);
    } catch (e) {
      err.textContent = 'محتاجين إذن المايك من المتصفح';
    }
  };
  send.onclick = async () => {
    if (!REC_BLOB) return;
    send.textContent = 'بنبعت…';
    const b64 = await blobToB64(REC_BLOB);
    const secs = Math.round((Date.now() - REC_START) / 1000);
    const res = await rpc('rec_submit', {
      p_token: T.token, p_surah: S.ward.s, p_from: S.ward.f, p_to: S.ward.t,
      p_mime: REC_BLOB.type || 'audio/webm', p_seconds: secs, p_audio: b64
    });
    if (res && res.ok) {
      sheet.remove();
      S.toast = 'وصلت للأستاذ';
      await loadRecs();
      render();
    } else {
      send.textContent = 'ابعت للأستاذ';
      err.textContent = (res && res.error === 'big') ? 'التسجيل طويل — خليه أقل من دقيقة' : 'مقدرناش نبعت، جرّب تاني';
    }
  };
}

function blobToB64(blob) {
  return new Promise((res, rej) => {
    const fr = new FileReader();
    fr.onload = () => res(String(fr.result).split(',')[1] || '');
    fr.onerror = rej;
    fr.readAsDataURL(blob);
  });
}

async function loadWeek() {
  const res = await rpc('week_view', { p_token: T.token });
  if (res && res.ok) { S.week = res; return true; }
  S.week = null; return false;
}

async function loadWard() {
  const res = await rpc('ward_today', { p_token: T.token });
  if (res && res.ok) { S.wardDay = res.ward || null; return true; }
  if (new URLSearchParams(location.search).get('preview') === '1') {
    S.wardDay = { surah: 67, from: 1, to: 5, repeat: 3, reciter: 0, note: 'سمّع من غير ما تبص في المصحف', for_student: true };
    return true;
  }
  return false;
}

async function loadRecs() {
  const res = await rpc('rec_list', { p_token: T.token, p_limit: 30 });
  if (res && res.ok) { S.recs = res.items || []; S.recRole = res.role; return true; }
  if (new URLSearchParams(location.search).get('preview') === '1') {
    S.recs = [
      { id: 'r1', student: 'عبد الرحمن', surah: 67, ayah_from: 1, ayah_to: 2, status: 'new', seconds: 34, created_at: '' },
      { id: 'r2', student: 'مريم', surah: 67, ayah_from: 1, ayah_to: 5, status: 'ok', seconds: 61, created_at: '', note: 'ممتاز، ركّز على المد' },
      { id: 'r3', student: 'يوسف', surah: 67, ayah_from: 3, ayah_to: 4, status: 'redo', seconds: 28, created_at: '', note: 'أعد الآية ٣' }
    ];
    S.recRole = 'teacher';
    return true;
  }
  return false;
}

async function playRec(id, btn) {
  if (btn) btn.textContent = '…';
  const res = await rpc('rec_audio', { p_token: T.token, p_id: id });
  if (btn) btn.textContent = '▶ اسمع';
  if (!res || !res.ok) return;
  const a = new Audio('data:' + (res.mime || 'audio/webm') + ';base64,' + res.audio);
  a.play();
}

function screenRecs() {
  const items = S.recs || [];
  const fresh = items.filter(r => r.status === 'new').length;
  return `<div class="screen">${appbar('تلاوات الطلاب', 'أستاذ', 'أ')}
  <div class="body">
    <div class="hdr"><h1>التلاوات</h1><span class="cnt mono">${arPlural(fresh, 'واحدة مستنية', 'اتنين مستنيين', 'مستنية المراجعة', 'مستنية المراجعة')}</span></div>
    <div class="scroll" style="padding-bottom:26px">${recListHtml(items, 'teacher')}</div>
  </div>${tabbar('box')}</div>`;
}

function bindRecs() {
  bindTabbar();
  bindLinks();
  $$('[data-play]').forEach(el => el.onclick = () => playRec(el.dataset.play, el));
  $$('[data-ok]').forEach(el => el.onclick = async () => { await rpc('rec_review', { p_token: T.token, p_id: el.dataset.ok, p_status: 'ok', p_note: '' }); await loadRecs(); render(); });
  $$('[data-redo]').forEach(el => el.onclick = async () => {
    const note = prompt('ملاحظة للطالب (اختياري)') || '';
    await rpc('rec_review', { p_token: T.token, p_id: el.dataset.redo, p_status: 'redo', p_note: note });
    await loadRecs(); render();
  });
}

async function render() {
  document.body.dataset.v = S.v || 'a';
  document.body.dataset.d = DIGITS;
  const pv = new URLSearchParams(location.search).get('preview') === '1';
  let badge = document.getElementById('pvbadge');
  if (pv && !badge) { badge = document.createElement('div'); badge.id = 'pvbadge'; badge.className = 'pvbadge'; badge.textContent = 'معاينة — بيانات تجريبية'; document.body.appendChild(badge); }
  if (!pv && badge) badge.remove();
  const fq = new URLSearchParams(location.search).get('font');
  if (fq && FONTS.some(f => f.id === fq)) S.font = fq;
  document.body.dataset.font = S.font || 'cairo';
  const r = S.route;
  if (r === 'login') { app().innerHTML = screenLogin(); bindLogin(); return; }
  const needsAuth = ['box', 'parent', 'read', 'play', 'recs', 'pick', 'codes', 'teacher', 'owner'].includes(r);
  if (needsAuth && serverOn() && !T.token && !store.get('sbat', null) && new URLSearchParams(location.search).get('preview') !== '1') {
    app().innerHTML = screenLogin(); bindLogin(); return;
  }
  if (r === 'recs') { app().innerHTML = screenRecs(); bindRecs(); if (await loadRecs()) { app().innerHTML = screenRecs(); bindRecs(); } return; }
  if (r === 'signup') { app().innerHTML = screenSignup(); bindSignup(); return; }
  if (r === 'signin') { app().innerHTML = screenSignin(); bindSignin(); return; }
  if (r === 'otp') { app().innerHTML = screenOtp(); bindOtp(); return; }
  if (r === 'pending') { app().innerHTML = screenPending(); bindPending(); return; }
  if (r === 'owner') {
    app().innerHTML = screenOwner(); bindOwner();
    if (await loadOwner()) { app().innerHTML = screenOwner(); bindOwner(); }
    return;
  }
  if (r === 'roles') { app().innerHTML = screenRoles(); bindRoles(); return; }
  if (r === 'teacher') {
    if (serverOn() && T.token) {
      app().innerHTML = screenTeacherServer(); bindTeacherServer();
      if (await loadTeacher()) { app().innerHTML = screenTeacherServer(); bindTeacherServer(); }
      return;
    }
    app().innerHTML = screenTeacher(); bindTeacher(); return;
  }
  if (r === 'store') {
    app().innerHTML = screenStore(); bindTabbar(); bindLinks();
    const ib = document.getElementById('installapp');
    if (ib) ib.onclick = async () => {
      if (!INSTALL_EVT) { ib.textContent = 'من قائمة المتصفح: تثبيت التطبيق'; return; }
      INSTALL_EVT.prompt(); await INSTALL_EVT.userChoice; INSTALL_EVT = null;
    };
    return;
  }
  if (r === 'student') { app().innerHTML = screenStudentEdit(); bindStudentEdit(); return; }
  if (r === 'codes') { app().innerHTML = screenCodes(); bindCodes(); return; }
  if (r === 'pick') { app().innerHTML = screenPick(); bindPick(); return; }
  if (r === 'box') {
    app().innerHTML = screenBox(); bindBox();
    if (serverOn() && !STU && T.token) { if (await loadStudent()) { app().innerHTML = screenBox(); bindBox(); } }
    if (await loadRecs()) { app().innerHTML = screenBox(); bindBox(); }
    if (await loadWard()) { app().innerHTML = screenBox(); bindBox(); }
    return;
  }
  if (r === 'parent') {
    app().innerHTML = screenParent(); bindParent();
    if (serverOn() && !STU && T.token) { if (await loadStudent()) { app().innerHTML = screenParent(); bindParent(); } }
    if (await loadWard()) { app().innerHTML = screenParent(); bindParent(); }
    if (await loadWeek()) { app().innerHTML = screenParent(); bindParent(); }
    return;
  }
  if (r === 'read') {
    app().innerHTML = screenRead(cache[S.ward.s]);
    bindRead();
    const a = await text(S.ward.s);
    if (S.route === 'read') { app().innerHTML = screenRead(a); bindRead(); }
    return;
  }
  if (r === 'play') {
    app().innerHTML = screenPlay(cache[S.ward.s]);
    bindPlay();
    const a = await text(S.ward.s);
    if (S.route === 'play') { app().innerHTML = screenPlay(a); bindPlay(); }
    return;
  }
  go('login');
}

/* ---------------- binders ---------------- */

function bindTabbar() {
  $$('[data-go]').forEach(el => el.onclick = () => {
    const k = el.dataset.go;
    if (k === 'box') go(S.role === 'guardian' ? 'parent' : S.role === 'teacher' ? 'teacher' : 'box');
    else if (k === 'ward') go(S.role === 'teacher' ? 'pick' : 'read');
    else go('play');
  });
}

function bindLogin() {
  if (serverOn()) {
    const btn = $('#lgo');
    const err = $('#err');
    const submit = async () => {
      const code = ($('#lcode').value || '').trim().toUpperCase();
      if (code.length < 4) { err.textContent = 'اكتب الكود اللي وصلك'; return; }
      btn.textContent = 'بندخّل…';
      let client = store.get('client', null);
      if (!client) { client = 'c' + Math.random().toString(36).slice(2, 10); store.set('client', client); }
      const res = await rpc('redeem_code', { p_code: code, p_client: client });
      if (!res || !res.ok) {
        btn.textContent = 'دخول';
        err.textContent = codeErrText(res && res.error);
        return;
      }
      saveSession(res);
      S.role = res.role;
      history.replaceState(null, '', location.pathname);
      if (res.role === 'teacher') { await loadTeacher(); S.route = (await loadOwner()) ? 'owner' : 'teacher'; }
      else { await loadStudent(); S.route = res.role === 'guardian' ? 'parent' : 'box'; }
      render();
    };
    btn.onclick = submit;
    $('#lcode').onkeydown = (e) => { if (e.key === 'Enter') submit(); };
    $('#lcode').focus();
    bindLinks();
    return;
  }
  const send = $('#send');
  send.onclick = () => {
    const p = $('#phone').value.trim();
    if (p.length < 8) { $('#err').textContent = 'اكتب رقم موبايل صحيح'; return; }
    S.phone = p;
    $('#step2').style.display = 'block';
    $('#err').textContent = '';
    send.textContent = 'أعد إرسال الكود';
  };
  $('#verify').onclick = () => {
    const c = $('#code').value.trim();
    if (c !== '1234' && c !== '١٢٣٤') { $('#err').textContent = 'الكود غلط — جرّب ١٢٣٤'; return; }
    store.set('phone', S.phone);
    go('roles');
  };
  $('#google').onclick = () => go('roles');
}

function bindRoles() {
  $$('[data-role]').forEach(el => el.onclick = () => {
    S.role = el.dataset.role;
    store.set('role', S.role);
    go(S.role === 'teacher' ? 'teacher' : S.role === 'guardian' ? 'parent' : 'box');
  });
}

function bindTeacher() {
  bindTabbar();
  $$('[data-student]').forEach(el => el.onclick = () => {
    S.student = +el.dataset.student; S.forStudent = true; go('pick');
  });
  $$('[data-pick]').forEach(el => el.onclick = () => { S.forStudent = true; go('pick'); });
  const add = $('#addstu');
  if (add) add.onclick = () => { students.push({ n: 'طالب جديد', juz: 0, st: 'new', d: 'النهاردة', sugg: null }); store.set('students', students); render(); };
}


function bindTeacherServer() {
  bindTabbar();
  $$('[data-ss]').forEach(el => el.onclick = () => { const st = T.students[+el.dataset.ss]; S.editSt = Object.assign({}, st); go('student'); });
  const c = $('#codes'); if (c) c.onclick = () => go('codes');
  const rb = $('#recsbtn'); if (rb) rb.onclick = () => go('recs');
  const a = $('#addstu2');
  if (a) a.onclick = () => {
    app().insertAdjacentHTML('beforeend', stuSheet());
    const close = () => { const el = $('#stusheet'); if (el) el.remove(); };
    $('#stux').onclick = close;
    $$('[data-sh]').forEach(el => el.onclick = () => { S.newHalaqa = el.dataset.sh; $$('[data-sh]').forEach(x => x.classList.toggle('on', x === el)); });
    $('#stusave').onclick = async () => {
      const name = ($('#stuname').value || '').trim();
      const err = $('#stuerr');
      if (!name) { err.textContent = 'اكتب اسم الطالب'; return; }
      const r = await rpc('new_student', { p_token: T.token, p_name: name });
      if (!r || r.ok === false) { err.textContent = 'ماحصلش — جرّب تاني'; return; }
      if (S.newHalaqa && r.id) await rpc('student_move', { p_token: T.token, p_id: r.id, p_halaqa: S.newHalaqa });
      S.newHalaqa = null; close();
      if (await loadTeacher()) { app().innerHTML = screenTeacherServer(); bindTeacherServer(); }
    };
  };
}

function bindStudentEdit() {
  bindTabbar();
  const st = S.editSt || {};
  const max = () => surahAyahs(st.surah || 67) || 1;
  $$('[data-ej]').forEach(el => el.onclick = () => {
    st.juz = +el.dataset.ej;
    const l = META.juzSurahs[String(st.juz)] || [];
    if (!l.includes(st.surah)) { st.surah = l[0] || st.surah; st.ayah_from = 1; st.ayah_to = Math.min(5, surahAyahs(st.surah)); }
    render();
  });
  $$('[data-es]').forEach(el => el.onclick = () => { st.surah = +el.dataset.es; st.ayah_from = 1; st.ayah_to = Math.min(5, surahAyahs(st.surah)); render(); });
  $$('[data-estep]').forEach(el => el.onclick = () => {
    const k = el.dataset.estep, m = max();
    if (k === 'f+') st.ayah_from = Math.min(st.ayah_to || 1, (st.ayah_from || 1) + 1);
    if (k === 'f-') st.ayah_from = Math.max(1, (st.ayah_from || 1) - 1);
    if (k === 't+') st.ayah_to = Math.min(m, (st.ayah_to || 1) + 1);
    if (k === 't-') st.ayah_to = Math.max(st.ayah_from || 1, (st.ayah_to || 1) - 1);
    render();
  });
  $$('[data-eh]').forEach(el => el.onclick = () => { st.halaqa_id = el.dataset.eh || null; render(); });
  const nh = $('#newh');
  if (nh) nh.onclick = async () => {
    const name = prompt2('اسم الحلقة');
    if (!name) return;
    const r = await rpc('halaqa_new', { p_token: T.token, p_name: name });
    if (r && r.ok) { S.halaqas = (S.halaqas || []).concat([{ id: r.id, name: r.name }]); st.halaqa_id = r.id; render(); }
  };
  const sv = $('#edsave');
  if (sv) sv.onclick = async () => {
    const msg = $('#edmsg'); sv.textContent = 'بحفظ…';
    const r = await rpc('student_update', { p_token: T.token, p_id: st.id, p_name: ($('#edname').value || '').trim(),
      p_juz: st.juz, p_surah: st.surah, p_from: st.ayah_from, p_to: st.ayah_to });
    sv.textContent = 'حفظ';
    if (!r || r.ok === false) { msg.textContent = 'ماحصلش — جرّب تاني'; return; }
    if (st.halaqa_id !== undefined) await rpc('student_move', { p_token: T.token, p_id: st.id, p_halaqa: st.halaqa_id });
    if (await loadTeacher()) { app().innerHTML = screenTeacherServer(); bindTeacherServer(); }
  };
  const ar = $('#edarch');
  if (ar) ar.onclick = async () => {
    const on = !st.archived_at;
    const r = await rpc('student_archive', { p_token: T.token, p_id: st.id, p_on: on });
    if (r && r.ok) { if (await loadTeacher()) { app().innerHTML = screenTeacherServer(); bindTeacherServer(); } }
    else { $('#edmsg').textContent = 'ماحصلش — جرّب تاني'; }
  };
  const wd = $('#edward');
  if (wd) wd.onclick = () => { const i = T.students.findIndex(x => x.id === st.id); if (i >= 0) { S.student = i; S.forStudent = true; go('pick'); } };
}
function bindCodes() {
  bindTabbar();
  const reload = async () => { if (await loadTeacher()) { app().innerHTML = screenCodes(); bindCodes(); } };
  $$('[data-share]').forEach(el => el.onclick = () => {
    const code = el.dataset.share; if (!code) return;
    el.textContent = 'اتنسخ ✓';
    shareLink(code, el.dataset.who);
  });
  $$('[data-new]').forEach(el => el.onclick = async () => {
    const [id, role] = el.dataset.new.split('|');
    el.textContent = '…';
    const res = await rpc('teacher_issue', { p_token: T.token, p_student: id, p_role: role });
    if (res && res.ok) await reload(); else el.textContent = 'فشل';
  });
  $$('[data-revoke]').forEach(el => el.onclick = async () => {
    const code = el.dataset.revoke; if (!code) return;
    el.textContent = '…';
    const res = await rpc('teacher_revoke', { p_token: T.token, p_code: code });
    if (res && res.ok) await reload(); else el.textContent = 'فشل';
  });
}

function bindPick() {
  bindTabbar();
  $$('[data-juz]').forEach(el => el.onclick = () => { S.juz = +el.dataset.juz; S.ward.f = 1; S.ward.t = 5; render(); });
  $$('[data-surah]').forEach(el => el.onclick = () => {
    S.ward.s = +el.dataset.surah; S.ward.f = 1;
    S.ward.t = Math.min(5, surahAyahs(S.ward.s)); render();
  });
  $$('[data-wt]').forEach(el => el.onclick = () => { S.wardTarget = el.dataset.wt; render(); });
  const wn = $('#wardnote');
  if (wn) wn.oninput = () => { S.wardNote = wn.value; };
  const ws = $('#wardset');
  if (ws) ws.onclick = async () => {
    const list = (T.students && T.students.length) ? T.students : students;
    const target = S.wardTarget === 'all' ? null : list[+S.wardTarget];
    const note = (S.wardNote || '').trim();
    const msg = $('#wardmsg');
    if (serverOn() && T.role === 'teacher') {
      ws.textContent = 'بحدد…';
      const res = await rpc('ward_set', { p_token: T.token, p_student: target ? target.id : null,
        p_surah: S.ward.s, p_from: S.ward.f, p_to: S.ward.t, p_repeat: S.ward.rep, p_reciter: S.ward.rec, p_note: note });
      ws.textContent = 'حدد ورد اليوم';
      if (res && res.ok) { S.wardNote = ''; S.forStudent = false; go('teacher'); return; }
      if (msg) msg.textContent = 'ماحصلش — جرّب تاني';
      return;
    }
    if (target) { target.sugg = `اسمع الآيات ${num(S.ward.f)}–${num(S.ward.t)} ${num(S.ward.rep)} مرات مع ${REC[S.ward.rec].n}، وبعدها احفظها.`; target.st = 'wait'; target.d = 'النهاردة'; }
    else students.forEach(x => { x.sugg = `اسمع الآيات ${num(S.ward.f)}–${num(S.ward.t)} ${num(S.ward.rep)} مرات مع ${REC[S.ward.rec].n}، وبعدها احفظها.`; x.st = 'wait'; x.d = 'النهاردة'; });
    store.set('students', students);
    S.wardNote = ''; S.forStudent = false; go('teacher');
  };
  $$('[data-step]').forEach(el => el.onclick = () => {
    const k = el.dataset.step, max = surahAyahs(S.ward.s);
    if (k === 'f+') S.ward.f = Math.min(S.ward.t, S.ward.f + 1);
    if (k === 'f-') S.ward.f = Math.max(1, S.ward.f - 1);
    if (k === 't+') S.ward.t = Math.min(max, S.ward.t + 1);
    if (k === 't-') S.ward.t = Math.max(S.ward.f, S.ward.t - 1);
    render();
  });
  $('#start').onclick = () => { S.cur = S.ward.f; savePos(); go('read'); };
}

function bindWardOpen() {
  const b = $('#wardopen');
  if (!b || !S.wardDay) return;
  b.onclick = () => {
    const w = S.wardDay;
    S.ward = { s: w.surah, f: w.from, t: w.to, rec: w.reciter || 0, rep: w.repeat || 3 };
    S.cur = w.from; savePos(); go('read');
  };
}

function bindBox() {
  bindTabbar();
  bindLinks();
  bindWardOpen();
  $('#openward').onclick = () => { S.cur = S.ward.f; go('read'); };
  const ro = $('#recopen');
  if (ro) ro.onclick = () => {
    app().insertAdjacentHTML('beforeend', recSheet());
    bindRecorder();
  };
  $$('[data-play]').forEach(el => el.onclick = () => playRec(el.dataset.play, el));
}

function bindParent() {
  bindTabbar();
  bindWardOpen();
  const sh = $('#share');
  if (sh) sh.onclick = async () => {
    const url = location.origin + location.pathname + '#parent';
    try { if (navigator.share) await navigator.share({ title: 'صندوق ' + students[S.student].n, url }); else { await navigator.clipboard.writeText(url); sh.textContent = 'اتنسخ ✓'; } }
    catch (e) { sh.textContent = 'اتنسخ ✓'; }
  };
}

function bindRead() {
  bindTabbar();
  const rt = $('#retrytext');
  if (rt) rt.onclick = async () => { rt.textContent = 'بحمّل…'; delete cache[S.ward.s]; S.textErr = false; await text(S.ward.s); render(); };
  const op = $('#openplay'); if (op) op.onclick = () => go('play');
  const pa = $('#preva'), na = $('#nexta'), ns = $('#nexts');
  if (pa) pa.onclick = () => { if (S.cur > S.ward.f) { S.cur--; savePos(); render(); } };
  if (na) na.onclick = () => { if (S.cur < S.ward.t) { S.cur++; savePos(); render(); } };
  if (ns) ns.onclick = () => { if (nextSurah()) { savePos(); render(); } };
}

function bindPlay() {
  bindTabbar();
  $('#closeplay').onclick = () => go('read');
  $$('[data-rec]').forEach(el => el.onclick = () => { S.ward.rec = +el.dataset.rec; stop(); render(); });
  $$('[data-rep]').forEach(el => el.onclick = () => { S.ward.rep = +el.dataset.rep; render(); });
  $('#prev').onclick = () => { S.cur = Math.max(S.ward.f, S.cur - 1); stop(); savePos(); render(); };
  $('#next').onclick = () => { S.cur = Math.min(S.ward.t, S.cur + 1); stop(); savePos(); render(); };
  $('#play').onclick = () => S.playing ? pause() : play();
  const bar = $('#bar');
  if (bar) bar.onclick = e => {
    const r = bar.getBoundingClientRect();
    const p = 1 - (e.clientX - r.left) / r.width;
    if (audio.duration) audio.currentTime = Math.min(audio.duration, Math.max(0, p * audio.duration));
  };
  if (audio.src && !audio.paused) $('#play').textContent = '❚❚';
  tick();
}

function play() {
  if (!audio.src || !audio.src.includes(String(S.ward.s).padStart(3, '0') + String(S.cur).padStart(3, '0'))) {
    audio.src = ayahUrl(S.ward.s, S.cur);
  }
  repLeft = S.ward.rep;
  audio.play().catch(() => {});
  S.playing = true;
  const b = $('#play'); if (b) b.textContent = '❚❚';
}
function pause() { audio.pause(); S.playing = false; const b = $('#play'); if (b) b.textContent = '▶'; }
function stop() { audio.pause(); S.playing = false; }

audio.addEventListener('ended', () => {
  if (repLeft > 1) { repLeft--; audio.currentTime = 0; audio.play().catch(() => {}); return; }
  if (S.cur < S.ward.t) { S.cur++; repLeft = S.ward.rep; audio.src = ayahUrl(S.ward.s, S.cur); audio.play().catch(() => {}); render(); return; }
  S.playing = false; render();
});

function fmt(t) {
  if (!isFinite(t)) t = 0;
  const m = Math.floor(t / 60), s = Math.floor(t % 60);
  return m + ':' + String(s).padStart(2, '0');
}
function tick() {
  const f = $('#fill'), k = $('#knob'), t0 = $('#t0'), t1 = $('#t1');
  if (!f) return;
  const d = audio.duration || 0, c = audio.currentTime || 0;
  const p = d ? (c / d) * 100 : 0;
  f.style.width = p + '%';
  if (k) k.style.insetInlineStart = p + '%';
  if (t0) t0.textContent = fmt(c);
  if (t1) t1.textContent = fmt(d);
}
audio.addEventListener('timeupdate', tick);
audio.addEventListener('loadedmetadata', tick);

/* ---------------- boot ---------------- */

let INSTALL_EVT = null;
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); INSTALL_EVT = e; });
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => { navigator.serviceWorker.register('sw.js').catch(() => {}); });
}

document.addEventListener('click', (e) => {
  const o = e.target.closest && e.target.closest('[data-out]');
  if (o) { e.preventDefault(); signOut(); }
});

(async function boot() {
  S.v = new URLSearchParams(location.search).get('v');
  const q = new URLSearchParams(location.search).get('r');
  const route = q || (location.hash || '').replace('#', '');
  try { META = await (await fetchT('meta.json', null, 6000)).json(); } catch (e) { META = { surahs: [[67, 'الملك', 30]], juzSurahs: { '29': [67] } }; }
  try { FALLBACK = await (await fetchT('mulk.json', null, 6000)).json(); } catch (e) { FALLBACK = []; }
  const pathCode = (location.hash.match(/#\/c\/([A-Za-z0-9]+)/) || [])[1] || new URLSearchParams(location.search).get('c');
  if (serverOn() && pathCode) {
    const res = await rpc('redeem_code', { p_code: pathCode });
    if (res && res.ok) {
      saveSession(res);
      S.role = res.role;
      if (res.role === 'teacher') { await loadTeacher(); S.route = (await loadOwner()) ? 'owner' : 'teacher'; render(); return; }
      await loadStudent(); S.route = res.role === 'guardian' ? 'parent' : 'box'; render(); return;
    }
    S.linkErr = (res && res.error) || 'code';
  }
  if (serverOn() && T.token) {
    S.role = T.role;
    if (T.role === 'teacher') { await loadTeacher(); S.route = (await loadOwner()) ? 'owner' : 'teacher'; render(); return; }
    await loadStudent(); S.route = T.role === 'guardian' ? 'parent' : 'box'; render(); return;
  }
  const pos = store.get('pos', null);
  if (pos && pos.s) { S.ward = { s: pos.s, f: pos.f, t: pos.t, rec: pos.rec ?? 0, rep: pos.rep ?? 3 }; S.cur = pos.cur || pos.f; S.juz = pos.juz || 29; }
  S.role = store.get('role', null);
  if (['login', 'roles', 'teacher', 'codes', 'recs', 'pick', 'read', 'play', 'box', 'parent', 'signup', 'signin', 'otp', 'pending', 'owner', 'store', 'student'].includes(route)) {
    S.route = route;
  } else {
    S.route = S.role ? (S.role === 'teacher' ? 'teacher' : S.role === 'guardian' ? 'parent' : 'box') : 'login';
  }
  if (S.route === 'box' || S.route === 'parent') S.juz = (students[S.student] || students[0]).juz || 29;
  render();
})();
