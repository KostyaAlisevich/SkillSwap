import React, { useEffect, useMemo, useState } from "react";
import { ArrowLeft, BookOpen, CheckCircle2, Clock3, GraduationCap, Plus, Search, Sparkles, Users, X } from "lucide-react";
import { createCourseDraft, enrollInFreeCourse, getCourseById, listPublishedCourses, submitCourseForReview } from "./courseService.js";

const categories = ["all", "Языки", "Технологии", "Работа и учёба", "Творчество", "Другое"];
const categoryLabel = (value) => value === "all" ? "Все направления" : value;

export default function CourseCenter({ userId, teacherApproved, onToast }) {
  const [courses, setCourses] = useState([]);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState({ title: "", summary: "", description: "", category: "Технологии", level: "beginner", access_type: "free", price: "0" });

  const loadCourses = async () => {
    setLoading(true);
    setError("");
    try { setCourses(await listPublishedCourses({ search, category })); }
    catch (e) { setError(e.message || "Не удалось загрузить каталог."); }
    finally { setLoading(false); }
  };

  useEffect(() => { loadCourses(); }, [search, category]);

  const openCourse = async (course) => {
    setDetailLoading(true);
    setSelected({ ...course, modules: [] });
    try { setSelected(await getCourseById(course.id)); }
    catch (e) { onToast?.(e.message || "Не удалось открыть курс."); setSelected(null); }
    finally { setDetailLoading(false); }
  };

  const createDraft = async (event) => {
    event.preventDefault();
    setBusy(true);
    try {
      const created = await createCourseDraft(form);
      setShowCreate(false);
      setForm({ title: "", summary: "", description: "", category: "Технологии", level: "beginner", access_type: "free", price: "0" });
      onToast?.("Черновик курса создан. Добавление уроков — следующий этап редактора.");
      await loadCourses();
      setSelected({ ...created, modules: [] });
    } catch (e) { onToast?.(e.message || "Не удалось создать курс."); }
    finally { setBusy(false); }
  };

  const enroll = async () => {
    if (!selected) return;
    setBusy(true);
    try {
      await enrollInFreeCourse(selected.id);
      onToast?.("Ты записан на курс. Прогресс будет сохраняться в аккаунте.");
    } catch (e) { onToast?.(e.message || "Не удалось записаться на курс."); }
    finally { setBusy(false); }
  };

  const submitReview = async () => {
    if (!selected) return;
    setBusy(true);
    try {
      await submitCourseForReview(selected.id);
      onToast?.("Курс отправлен на модерацию.");
      setSelected({ ...selected, status: "pending_review" });
    } catch (e) { onToast?.(e.message || "Не удалось отправить курс."); }
    finally { setBusy(false); }
  };

  const levelName = (level) => ({ beginner: "Начальный", intermediate: "Средний", advanced: "Продвинутый" })[level] || level;
  const canEdit = Boolean(teacherApproved && selected?.author_id === userId && ["draft", "rejected"].includes(selected?.status));

  return <main className="container course-center">
    <div className="course-heading">
      <div><small>UM LIVO LEARNING</small><h1>Обучение без границ</h1><p>Изучай новое в удобном темпе, проходи уроки и развивай навыки.</p></div>
      <div className="course-heading-mark"><GraduationCap size={34}/></div>
    </div>
    <div className="course-feature-row">
      <article><span><BookOpen/></span><b>Курсы и уроки</b><small>Структурированные программы</small></article>
      <article><span><CheckCircle2/></span><b>Твой прогресс</b><small>Сохраняется в аккаунте</small></article>
      <article><span><Sparkles/></span><b>Новые навыки</b><small>От начального до продвинутого</small></article>
    </div>
    <section className="course-catalog">
      <div className="course-catalog-head"><div><h2>Каталог курсов</h2><p>Бесплатные и платные курсы. Оплата появится на следующем этапе.</p></div>
        {teacherApproved && <button className="primary" onClick={() => setShowCreate(true)}><Plus size={17}/> Создать курс</button>}
      </div>
      <label className="course-search"><Search size={18}/><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Найти курс или тему…"/></label>
      <div className="course-categories">{categories.map(item => <button key={item} className={category === item ? "selected" : ""} onClick={() => setCategory(item)}>{categoryLabel(item)}</button>)}</div>
      {loading ? <div className="course-empty">Загружаем каталог…</div> : error ? <div className="course-error">{error}<button className="secondary" onClick={loadCourses}>Повторить</button></div> : courses.length ? <div className="course-grid">{courses.map(course => <article className="course-card" key={course.id}>
        <div className="course-card-cover"><span>{course.category || "Обучение"}</span><BookOpen size={30}/></div>
        <div className="course-card-body"><div className="course-card-meta"><span>{levelName(course.level)}</span><span>{course.access_type === "paid" ? "Платный" : "Бесплатный"}</span></div><h3>{course.title}</h3><p>{course.summary || "Практический курс для развития новых навыков."}</p><button className="course-open" onClick={() => openCourse(course)}>Подробнее <span>→</span></button></div>
      </article>)}</div> : <div className="course-empty"><span><BookOpen size={28}/></span><b>Пока нет опубликованных курсов</b><p>Как только преподаватели опубликуют программы, они появятся здесь. Старые аккаунты и история обучения остаются без изменений.</p>{teacherApproved && <button className="primary" onClick={() => setShowCreate(true)}><Plus size={16}/> Создать первый курс</button>}</div>}
    </section>
    {selected && <div className="course-detail-backdrop" onMouseDown={e => e.target === e.currentTarget && setSelected(null)}><section className="course-detail">
      <button className="course-back" onClick={() => setSelected(null)}><ArrowLeft size={17}/> К каталогу</button>
      {detailLoading ? <div className="course-empty">Загружаем программу…</div> : <>
        <div className="course-detail-hero"><span>{selected.category || "Курс"}</span><h2>{selected.title}</h2><p>{selected.summary}</p><div><span>{levelName(selected.level)}</span><span>{selected.access_type === "paid" ? "Платный курс" : "Бесплатный курс"}</span></div></div>
        <div className="course-detail-content"><div><h3>О курсе</h3><p>{selected.description || selected.summary || "Описание курса пока не добавлено."}</p><h3>Программа</h3>
          {selected.modules?.length ? selected.modules.map(module => <article className="course-module" key={module.id}><b>{module.title}</b>{module.lessons?.map(lesson => <div className="course-lesson" key={lesson.id}><BookOpen size={15}/><span>{lesson.title}</span><small>{lesson.duration_minutes ? lesson.duration_minutes + " мин" : "Урок"}</small></div>)}</article>) : <div className="course-empty compact">Программа уроков пока не добавлена.</div>}
        </div><aside><div className="course-enroll-card"><b>{selected.access_type === "paid" ? "Платный курс" : "Бесплатный доступ"}</b><p>{selected.access_type === "paid" ? "Платежи пока не подключены. Запись на платные курсы станет доступна позднее." : "Запишись, чтобы сохранять прогресс обучения."}</p>{selected.access_type === "free" && <button className="primary" disabled={busy} onClick={enroll}>Записаться на курс</button>}{canEdit && <button className="secondary" disabled={busy} onClick={submitReview}>Отправить на проверку</button>}<small>Статус: {({draft:"Черновик",pending_review:"На модерации",published:"Опубликован",rejected:"Нужны исправления"})[selected.status] || selected.status}</small></div></aside></div>
      </>}
      <button className="course-close" onClick={() => setSelected(null)} aria-label="Закрыть"><X size={18}/></button>
    </section></div>}
    {showCreate && <div className="course-detail-backdrop" onMouseDown={e => e.target === e.currentTarget && setShowCreate(false)}><section className="course-create-modal"><header><div><small>КАБИНЕТ ПРЕПОДАВАТЕЛЯ</small><h2>Новый курс</h2><p>Сначала создаётся черновик. Публикация возможна после модерации.</p></div><button className="course-close" onClick={() => setShowCreate(false)}><X/></button></header>
      <form onSubmit={createDraft}><label>Название курса<input required minLength="3" maxLength="120" value={form.title} onChange={e => setForm(v => ({...v,title:e.target.value}))}/></label><label>Краткое описание<textarea maxLength="300" value={form.summary} onChange={e => setForm(v => ({...v,summary:e.target.value}))}/></label><label>Полное описание<textarea maxLength="5000" value={form.description} onChange={e => setForm(v => ({...v,description:e.target.value}))}/></label><div className="course-form-grid"><label>Категория<select value={form.category} onChange={e => setForm(v => ({...v,category:e.target.value}))}>{categories.slice(1).map(c => <option key={c}>{c}</option>)}</select></label><label>Уровень<select value={form.level} onChange={e => setForm(v => ({...v,level:e.target.value}))}><option value="beginner">Начальный</option><option value="intermediate">Средний</option><option value="advanced">Продвинутый</option></select></label></div><label>Доступ<select value={form.access_type} onChange={e => setForm(v => ({...v,access_type:e.target.value,price:e.target.value === "free" ? "0" : v.price}))}><option value="free">Бесплатный</option><option value="paid">Платный (оплата пока отключена)</option></select></label>{form.access_type === "paid" && <label>Планируемая цена<input type="number" min="1" step="0.01" value={form.price} onChange={e => setForm(v => ({...v,price:e.target.value}))}/></label>}<button className="primary" disabled={busy}>{busy ? "Создаём…" : "Сохранить черновик"}</button></form>
    </section></div>}
  </main>;
}
