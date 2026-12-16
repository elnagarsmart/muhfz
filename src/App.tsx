import { useEffect, useMemo, useRef, useState } from "react";
import { RECITERS, SURAHS, ayahAudio, ayahsBetween, juzStart, surahOf } from "./data";

type Student = {
  id: string;
  name: string;
  fromJuz: number;
  toJuz: number;
  suggestion: string;
  updatedAt: number;
  reciterId: string;
};

type ShareData = { n: string; f: number; t: number; g: string; r: string };

const KEY = "mihfaz.v1";
const APP = { name: "المُحَفِّظ", mark: "م", tagline: "صندوق الحفظ · اقتراح الأستاذ · تلاوات القراء" };
const uid = () => Math.random().toString(36).slice(2, 9);
const load = (): Student[] => {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || "[]");
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
};
const persist = (list: Student[]) => {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    /* private mode */
  }
};

const enc = (o: unknown) =>
  btoa(unescape(encodeURIComponent(JSON.stringify(o)))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const dec = <T,>(s: string): T | null => {
  try {
    return JSON.parse(decodeURIComponent(escape(atob(s.replace(/-/g, "+").replace(/_/g, "/"))))) as T;
  } catch {
    return null;
  }
};

const ar = (n: number) => n.toLocaleString("ar-EG");
const juzWord = (n: number) => (n === 1 ? "جزء واحد" : n === 2 ? "جزآن" : n <= 10 ? `${ar(n)} أجزاء` : `${ar(n)} جزءًا`);
const ayahWord = (n: number) => (n === 1 ? "آية واحدة" : n === 2 ? "آيتان" : n <= 10 ? `${ar(n)} آيات` : `${ar(n)} آية`);

const arDate = (t: number) =>
  new Intl.DateTimeFormat("ar-EG", { day: "numeric", month: "long" }).format(new Date(t));

function useHash() {
  const [hash, setHash] = useState(() => window.location.hash.replace(/^#/, ""));
  useEffect(() => {
    const on = () => setHash(window.location.hash.replace(/^#/, ""));
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  const go = (to: string) => {
    window.location.hash = to;
    window.scrollTo({ top: 0 });
  };
  return { hash, go };
}

export default function App() {
  const [students, setStudents] = useState<Student[]>(load);
  const { hash, go } = useHash();
  const [toast, setToast] = useState("");

  useEffect(() => persist(students), [students]);
  const flash = (m: string) => {
    setToast(m);
    window.setTimeout(() => setToast(""), 2400);
  };

  const upsert = (s: Student) =>
    setStudents((list) => (list.some((x) => x.id === s.id) ? list.map((x) => (x.id === s.id ? s : x)) : [s, ...list]));

  const parts = hash.split("/").filter(Boolean); // e.g. ["s","id"] or ["p","code"]
  let page = <Home students={students} onOpen={(id) => go(`/s/${id}`)} onAdd={upsert} />;
  if (parts[0] === "s") {
    const st = students.find((x) => x.id === parts[1]);
    if (st) {
      page = (
        <StudentPage
          key={st.id}
          student={st}
          onSave={upsert}
          onBack={() => go("")}
          flash={flash}
        />
      );
    }
  } else if (parts[0] === "p") {
    const data = dec<ShareData>(parts[1] || "");
    if (data) page = <ParentPage data={data} onHome={() => go("")} />;
  }

  return (
    <div className="wrap">
      <header className="top">
        <div className="mark">{APP.mark}</div>
        <div className="brand">
          <b>{APP.name}</b>
          <span>{APP.tagline}</span>
        </div>
      </header>
      {page}
      {toast ? <div className="toast">{toast}</div> : null}
    </div>
  );
}

/* ---------------------------------------------------------------- home */

function Home({
  students,
  onOpen,
  onAdd,
}: {
  students: Student[];
  onOpen: (id: string) => void;
  onAdd: (s: Student) => void;
}) {
  const [adding, setAdding] = useState(false);
  return (
    <>
      <h1>الصناديق</h1>
      <p className="sub">كل طالب له صندوق واضح: من جزء لكام جزء، وجنبه خطوة الأستاذ الجاية.</p>

      {students.length === 0 && !adding ? (
        <div className="card empty-state">
          لسه مفيش طلاب.
          <br />
          ابدأ بإضافة أول طالب وصندوقه.
        </div>
      ) : null}

      {students.map((s) => (
        <div key={s.id} className="stu" onClick={() => onOpen(s.id)}>
          <div className="avatar">{s.name.trim().charAt(0) || "؟"}</div>
          <div className="who">
            <b>{s.name}</b>
            <span>
              من الجزء {ar(s.fromJuz)} إلى الجزء {ar(s.toJuz)}
              {s.suggestion ? " · فيه اقتراح" : " · مستني اقتراح"}
            </span>
          </div>
          <span className="pill">{juzWord(s.toJuz - s.fromJuz + 1)}</span>
        </div>
      ))}

      {adding ? (
        <NewStudent
          onCancel={() => setAdding(false)}
          onSave={(s) => {
            onAdd(s);
            setAdding(false);
          }}
        />
      ) : (
        <button className="btn primary block" style={{ marginTop: 6 }} onClick={() => setAdding(true)}>
          + طالب جديد
        </button>
      )}
    </>
  );
}

function NewStudent({ onCancel, onSave }: { onCancel: () => void; onSave: (s: Student) => void }) {
  const [name, setName] = useState("");
  const [from, setFrom] = useState(1);
  const [to, setTo] = useState(1);
  const ok = name.trim().length > 0 && from >= 1 && to >= from && to <= 30;
  return (
    <div className="card">
      <h2>
        <span className="dot" />
        طالب جديد
      </h2>
      <label className="field">
        <span>اسم الطالب</span>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="مثال: عبد الرحمن" />
      </label>
      <div className="row">
        <label className="field">
          <span>من الجزء</span>
          <select value={from} onChange={(e) => setFrom(Number(e.target.value))}>
            {Array.from({ length: 30 }, (_, i) => i + 1).map((j) => (
              <option key={j} value={j}>
                {ar(j)}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>إلى الجزء</span>
          <select value={to} onChange={(e) => setTo(Number(e.target.value))}>
            {Array.from({ length: 30 }, (_, i) => i + 1).map((j) => (
              <option key={j} value={j}>
                {ar(j)}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="row">
        <button className="btn ghost" onClick={onCancel}>
          إلغاء
        </button>
        <button
          className="btn primary"
          disabled={!ok}
          onClick={() =>
            onSave({
              id: uid(),
              name: name.trim(),
              fromJuz: from,
              toJuz: Math.max(from, to),
              suggestion: "",
              updatedAt: 0,
              reciterId: RECITERS[0].id,
            })
          }
        >
          احفظ
        </button>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------- student */

function StudentPage({
  student,
  onSave,
  onBack,
  flash,
}: {
  student: Student;
  onSave: (s: Student) => void;
  onBack: () => void;
  flash: (m: string) => void;
}) {
  const [editingBox, setEditingBox] = useState(false);
  const [editingSugg, setEditingSugg] = useState(false);
  const [draft, setDraft] = useState(student.suggestion);

  const share = () => {
    const payload: ShareData = {
      n: student.name,
      f: student.fromJuz,
      t: student.toJuz,
      g: student.suggestion,
      r: student.reciterId,
    };
    const url = `${location.origin}${location.pathname}#/p/${enc(payload)}`;
    navigator.clipboard?.writeText(url).then(
      () => flash("اتنسخ لينك ولي الأمر"),
      () => flash(url)
    );
  };

  return (
    <>
      <div className="bar">
        <button className="back" onClick={onBack} aria-label="رجوع">
          ›
        </button>
        <div>
          <h1 style={{ marginBottom: 0 }}>{student.name}</h1>
          <span style={{ color: "var(--muted)", fontSize: 12.5 }}>صندوق الحفظ</span>
        </div>
      </div>

      <div className="card">
        <Box fromJuz={student.fromJuz} toJuz={student.toJuz} />
        <button className="btn ghost block" style={{ marginTop: 12 }} onClick={() => setEditingBox((v) => !v)}>
          {editingBox ? "إغلاق" : "تعديل الصندوق"}
        </button>
        {editingBox ? (
          <BoxEditor
            fromJuz={student.fromJuz}
            toJuz={student.toJuz}
            onSave={(f, t) => {
              onSave({ ...student, fromJuz: f, toJuz: t });
              setEditingBox(false);
              flash("اتحفظ الصندوق");
            }}
          />
        ) : null}
      </div>

      <div className="card">
        <h2>
          <span className="dot" />
          اقتراح الأستاذ
        </h2>
        {editingSugg ? (
          <>
            <textarea
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="مثال: اسمع صفحة كاملة من سورة الملك ٣ مرات، وبعدها احفظ أول ٥ آيات."
            />
            <div className="row" style={{ marginTop: 8 }}>
              <button className="btn ghost" onClick={() => setEditingSugg(false)}>
                إلغاء
              </button>
              <button
                className="btn primary"
                onClick={() => {
                  onSave({ ...student, suggestion: draft.trim(), updatedAt: Date.now() });
                  setEditingSugg(false);
                  flash("اتحفظ الاقتراح");
                }}
              >
                احفظ الاقتراح
              </button>
            </div>
          </>
        ) : (
          <>
            {student.suggestion ? (
              <div className="sugg">
                {student.suggestion}
                {student.updatedAt ? <time>آخر تحديث {arDate(student.updatedAt)}</time> : null}
              </div>
            ) : (
              <div className="sugg empty">لسه مفيش اقتراح — اكتب الخطوة الجاية للطالب.</div>
            )}
            <button className="btn gold block" style={{ marginTop: 10 }} onClick={() => setEditingSugg(true)}>
              {student.suggestion ? "تعديل الاقتراح" : "اكتب اقتراح"}
            </button>
          </>
        )}
      </div>

      <div className="card">
        <h2>
          <span className="dot" />
          استمع وكرّر
        </h2>
        <Player
          defaultSurah={juzStart(student.toJuz).surah}
          reciterId={student.reciterId}
          onReciter={(id) => onSave({ ...student, reciterId: id })}
        />
      </div>

      <button className="btn ghost block" onClick={share}>
        مشاركة الصندوق مع ولي الأمر
      </button>
      <p className="note">اللينك يفتح عند ولي الأمر الصندوق والاقتراح والاستماع — من غير حساب.</p>
    </>
  );
}

/* -------------------------------------------------------------- parent */

function ParentPage({ data, onHome }: { data: ShareData; onHome: () => void }) {
  return (
    <>
      <div className="bar">
        <button className="back" onClick={onHome} aria-label="الرئيسية">
          ›
        </button>
        <div>
          <h1 style={{ marginBottom: 0 }}>{data.n}</h1>
          <span style={{ color: "var(--muted)", fontSize: 12.5 }}>صندوق الحفظ — لولي الأمر</span>
        </div>
      </div>

      <div className="card">
        <Box fromJuz={data.f} toJuz={data.t} />
      </div>

      <div className="card">
        <h2>
          <span className="dot" />
          اقتراح الأستاذ
        </h2>
        {data.g ? <div className="sugg">{data.g}</div> : <div className="sugg empty">مفيش اقتراح مكتوب لحد دلوقتي.</div>}
      </div>

      <div className="card">
        <h2>
          <span className="dot" />
          استمع وكرّر
        </h2>
        <Player defaultSurah={juzStart(data.t).surah} reciterId={data.r} />
      </div>
      <p className="note">{APP.name} — من غير حساب، والصوت من تلاوات مجانية.</p>
    </>
  );
}

/* ----------------------------------------------------------------- box */

function Box({ fromJuz, toJuz }: { fromJuz: number; toJuz: number }) {
  const ayahs = ayahsBetween(fromJuz, toJuz);
  const start = juzStart(fromJuz);
  return (
    <div className="box">
      <div className="box-head">
        <span className="range">
          من الجزء {ar(fromJuz)} إلى الجزء {ar(toJuz)}
        </span>
        <span className="cnt">
          {juzWord(toJuz - fromJuz + 1)} · {ayahWord(ayahs)}
        </span>
      </div>
      <div className="juzgrid">
        {Array.from({ length: 30 }, (_, i) => i + 1).map((j) => {
          const done = j >= fromJuz && j <= toJuz;
          const edge = j === toJuz;
          return (
            <div key={j} className={"cell" + (done ? " done" : "") + (edge ? " edge" : "")}>
              {ar(j)}
            </div>
          );
        })}
      </div>
      <div className="legend">
        <span>
          <i style={{ background: "var(--green)" }} />
          محفوظ
        </span>
        <span>
          <i style={{ background: "var(--gold)" }} />
          آخر جزء وصله
        </span>
        <span>
          <i style={{ background: "#efeade" }} />
          لسه
        </span>
      </div>
      <p className="note" style={{ textAlign: "start", marginTop: 8 }}>
        يبدأ من {surahOf(start.surah).name} · الآية {ar(start.ayah)}
      </p>
    </div>
  );
}

function BoxEditor({
  fromJuz,
  toJuz,
  onSave,
}: {
  fromJuz: number;
  toJuz: number;
  onSave: (f: number, t: number) => void;
}) {
  const [f, setF] = useState(fromJuz);
  const [t, setT] = useState(toJuz);
  return (
    <div style={{ marginTop: 10 }}>
      <div className="row">
        <label className="field">
          <span>من الجزء</span>
          <select value={f} onChange={(e) => setF(Number(e.target.value))}>
            {Array.from({ length: 30 }, (_, i) => i + 1).map((j) => (
              <option key={j} value={j}>
                {ar(j)}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>إلى الجزء</span>
          <select value={t} onChange={(e) => setT(Number(e.target.value))}>
            {Array.from({ length: 30 }, (_, i) => i + 1).map((j) => (
              <option key={j} value={j}>
                {ar(j)}
              </option>
            ))}
          </select>
        </label>
      </div>
      <button className="btn primary block" disabled={t < f} onClick={() => onSave(f, Math.max(f, t))}>
        احفظ الصندوق
      </button>
    </div>
  );
}

/* -------------------------------------------------------------- player */

const REPS = [1, 3, 5, 10, 0];

function Player({
  defaultSurah,
  reciterId,
  onReciter,
}: {
  defaultSurah: number;
  reciterId: string;
  onReciter?: (id: string) => void;
}) {
  const [reciter, setReciter] = useState(reciterId);
  const [surahNo, setSurahNo] = useState(defaultSurah);
  const [fromAyah, setFromAyah] = useState(1);
  const [toAyah, setToAyah] = useState(surahOf(defaultSurah).ayahs);
  const [rep, setRep] = useState(3);
  const [cur, setCur] = useState(1);
  const [left, setLeft] = useState(3);
  const [playing, setPlaying] = useState(false);
  const audio = useRef<HTMLAudioElement | null>(null);

  const folder = useMemo(() => RECITERS.find((r) => r.id === reciter)?.folder ?? RECITERS[0].folder, [reciter]);
  const surah = surahOf(surahNo);

  useEffect(() => {
    setFromAyah(1);
    setToAyah(surah.ayahs);
    setCur(1);
  }, [surahNo, surah.ayahs]);

  const play = (ayah: number) => {
    const a = audio.current;
    if (!a) return;
    a.src = ayahAudio(folder, surahNo, ayah);
    a.play().then(
      () => setPlaying(true),
      () => setPlaying(false)
    );
  };

  const start = () => {
    setCur(fromAyah);
    setLeft(rep || 1);
    play(fromAyah);
  };

  const toggle = () => {
    const a = audio.current;
    if (!a) return;
    if (playing) {
      a.pause();
      setPlaying(false);
    } else if (a.src) {
      a.play().then(() => setPlaying(true), () => {});
    } else {
      start();
    }
  };

  const onEnded = () => {
    if (rep === 0) {
      play(cur);
      return;
    }
    if (left > 1) {
      setLeft(left - 1);
      play(cur);
      return;
    }
    if (cur < toAyah) {
      const n = cur + 1;
      setCur(n);
      setLeft(rep);
      play(n);
      return;
    }
    setPlaying(false);
  };

  return (
    <>
      <div className="chips">
        {RECITERS.map((r) => (
          <button
            key={r.id}
            className={"chip" + (r.id === reciter ? " on" : "")}
            onClick={() => {
              setReciter(r.id);
              onReciter?.(r.id);
              setPlaying(false);
              if (audio.current) audio.current.pause();
            }}
          >
            {r.name}
            {r.note ? <small>{r.note}</small> : null}
          </button>
        ))}
      </div>

      <div className="row">
        <label className="field">
          <span>السورة</span>
          <select value={surahNo} onChange={(e) => setSurahNo(Number(e.target.value))}>
            {SURAHS.map((s) => (
              <option key={s.n} value={s.n}>
                {ar(s.n)}. {s.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="row">
        <label className="field">
          <span>من آية</span>
          <select value={fromAyah} onChange={(e) => setFromAyah(Number(e.target.value))}>
            {Array.from({ length: surah.ayahs }, (_, i) => i + 1).map((a) => (
              <option key={a} value={a}>
                {ar(a)}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>إلى آية</span>
          <select value={toAyah} onChange={(e) => setToAyah(Number(e.target.value))}>
            {Array.from({ length: surah.ayahs }, (_, i) => i + 1)
              .filter((a) => a >= fromAyah)
              .map((a) => (
                <option key={a} value={a}>
                  {ar(a)}
                </option>
              ))}
          </select>
        </label>
      </div>

      <div className="now">
        <div className="ayah">
          {surah.name} · الآية {ar(cur)}
        </div>
        <div className="where">
          من {ar(fromAyah)} إلى {ar(toAyah)} · {rep === 0 ? "تكرار لا نهائي" : `تكرار ${ar(rep)} مرات`}
        </div>
        <button className="play" onClick={toggle} aria-label={playing ? "إيقاف" : "تشغيل"}>
          {playing ? "❚❚" : "▶"}
        </button>
        <div className="reps">
          {REPS.map((r) => (
            <button
              key={r}
              className={rep === r ? "on" : ""}
              onClick={() => {
                setRep(r);
                setLeft(r || 1);
              }}
            >
              {r === 0 ? "∞" : ar(r)}
            </button>
          ))}
        </div>
      </div>

      <audio
        ref={audio}
        onEnded={onEnded}
        onPause={() => setPlaying(false)}
        onPlay={() => setPlaying(true)}
        preload="none"
      />
    </>
  );
}
