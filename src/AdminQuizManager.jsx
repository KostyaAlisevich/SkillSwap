import React, { useEffect, useState } from "react";
import { supabase } from "./lib/supabase.js";
import { ClipboardList, Edit3, Save, Plus, Trash2, RefreshCw, CheckCircle, Lock } from "lucide-react";

const clone = value => JSON.parse(JSON.stringify(value));
const emptyQuestion = order => ({
  prompt: "",
  explanation: "",
  points: 1,
  sort_order: order,
  options: [
    { label: "", is_correct: true, sort_order: 0 },
    { label: "", is_correct: false, sort_order: 1 }
  ]
});

export default function AdminQuizManager({ onToast }) {
  const [quizzes, setQuizzes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [draft, setDraft] = useState(null);
  const [search, setSearch] = useState("");

  const load = async () => {
    setLoading(true);
    const { data, error } = await supabase.rpc("admin_list_all_quizzes");
    setLoading(false);
    if (error) return onToast?.("Не удалось загрузить тесты: " + error.message);
    setQuizzes(Array.isArray(data) ? data : []);
  };

  useEffect(() => { load(); }, []);

  const openEditor = quiz => setDraft(clone(quiz));
  const updateQuestion = (index, patch) => setDraft(current => ({
    ...current,
    questions: current.questions.map((question, i) => i === index ? { ...question, ...patch } : question)
  }));
  const updateOption = (qi, oi, patch) => setDraft(current => ({
    ...current,
    questions: current.questions.map((question, i) => i !== qi ? question : ({
      ...question,
      options: question.options.map((option, j) => j === oi ? { ...option, ...patch } : option)
    }))
  }));
  const markCorrect = (qi, oi) => setDraft(current => ({
    ...current,
    questions: current.questions.map((question, i) => i !== qi ? question : ({
      ...question,
      options: question.options.map((option, j) => ({ ...option, is_correct: j === oi }))
    }))
  }));
  const addQuestion = () => setDraft(current => ({
    ...current, questions: [...current.questions, emptyQuestion(current.questions.length)]
  }));
  const removeQuestion = index => setDraft(current => ({
    ...current, questions: current.questions.filter((_, i) => i !== index)
      .map((question, i) => ({ ...question, sort_order: i }))
  }));
  const addOption = qi => setDraft(current => ({
    ...current,
    questions: current.questions.map((question, i) => i === qi
      ? { ...question, options: [...question.options, { label: "", is_correct: false, sort_order: question.options.length }] }
      : question)
  }));
  const removeOption = (qi, oi) => setDraft(current => ({
    ...current,
    questions: current.questions.map((question, i) => i !== qi ? question : ({
      ...question, options: question.options.filter((_, j) => j !== oi)
        .map((option, j) => ({ ...option, sort_order: j }))
    }))
  }));

  const save = async () => {
    if (!draft) return;
    for (let i = 0; i < draft.questions.length; i++) {
      const question = draft.questions[i];
      if (!question.prompt.trim()) return onToast?.(`Заполни текст вопроса №${i + 1}.`);
      if (question.options.length < 2) return onToast?.(`В вопросе №${i + 1} должно быть минимум 2 варианта.`);
      if (question.options.some(option => !option.label.trim())) return onToast?.(`Заполни все варианты ответа в вопросе №${i + 1}.`);
      if (question.options.filter(option => option.is_correct).length !== 1) return onToast?.(`В вопросе №${i + 1} должен быть ровно один правильный ответ.`);
    }
    if (!draft.questions.length) return onToast?.("В тесте должен остаться хотя бы один вопрос.");
    setSaving(true);
    const { error } = await supabase.rpc("admin_save_quiz_content", {
      p_quiz_id: draft.id,
      p_title: draft.title,
      p_description: draft.description || "",
      p_passing_score: Number(draft.passing_score),
      p_questions: draft.questions.map((question, index) => ({
        ...question,
        sort_order: index,
        options: question.options.map((option, optionIndex) => ({ ...option, sort_order: optionIndex }))
      }))
    });
    setSaving(false);
    if (error) return onToast?.("Не удалось сохранить тест: " + error.message);
    onToast?.("Тест и вопросы успешно сохранены.");
    setDraft(null);
    await load();
  };

  const filtered = quizzes.filter(quiz =>
    [quiz.title, quiz.course_title, quiz.description].join(" ").toLowerCase().includes(search.toLowerCase())
  );

  if (draft) return <section className="panel admin-quiz-editor">
    <div className="admin-section-heading">
      <div><small>РЕДАКТИРОВАНИЕ ТЕСТА</small><h2>{draft.title}</h2><p className="muted">{draft.course_title}</p></div>
      <button className="secondary" onClick={() => setDraft(null)} disabled={saving}>Назад к тестам</button>
    </div>
    <label>Название теста<input value={draft.title} maxLength="160" onChange={e => setDraft(v => ({ ...v, title: e.target.value }))}/></label>
    <label>Описание<textarea rows="2" value={draft.description || ""} onChange={e => setDraft(v => ({ ...v, description: e.target.value }))}/></label>
    <label>Проходной балл (%)<input type="number" min="1" max="100" value={draft.passing_score} onChange={e => setDraft(v => ({ ...v, passing_score: e.target.value }))}/></label>
    {draft.attempts_count > 0 && <div className="admin-quiz-warning"><Lock/> У этого теста уже есть {draft.attempts_count} попыток. Существующие вопросы и варианты можно редактировать, но удалять их нельзя — история результатов должна сохраниться.</div>}
    <div className="admin-quiz-question-list">
      {draft.questions.map((question, qi) => <article className="admin-quiz-question" key={question.id || `new-${qi}`}>
        <header><b>Вопрос {qi + 1}</b><button className="danger" disabled={saving || draft.questions.length <= 1 || draft.attempts_count > 0} onClick={() => removeQuestion(qi)}><Trash2/> Удалить вопрос</button></header>
        <label>Текст вопроса<textarea rows="2" value={question.prompt} onChange={e => updateQuestion(qi, { prompt: e.target.value })}/></label>
        <label>Объяснение правильного ответа<textarea rows="2" value={question.explanation || ""} onChange={e => updateQuestion(qi, { explanation: e.target.value })}/></label>
        <label>Баллы за вопрос<input type="number" min="1" max="100" value={question.points} onChange={e => updateQuestion(qi, { points: e.target.value })}/></label>
        <div className="admin-quiz-options"><b>Варианты ответов</b><small>Отметь кружком один правильный вариант.</small>
          {question.options.map((option, oi) => <div className="admin-quiz-option" key={option.id || `new-${qi}-${oi}`}>
            <input type="radio" name={`correct-${qi}`} checked={Boolean(option.is_correct)} onChange={() => markCorrect(qi, oi)} aria-label="Правильный ответ"/>
            <input value={option.label} maxLength="800" onChange={e => updateOption(qi, oi, { label: e.target.value })} placeholder={`Вариант ${oi + 1}`}/>
            <button className="icon-button" disabled={saving || question.options.length <= 2 || draft.attempts_count > 0} onClick={() => removeOption(qi, oi)} title="Удалить вариант"><Trash2/></button>
          </div>)}
          <button className="secondary" disabled={saving || question.options.length >= 8} onClick={() => addOption(qi)}><Plus/> Добавить вариант</button>
        </div>
      </article>)}
    </div>
    <div className="admin-quiz-footer"><button className="secondary" disabled={saving || draft.questions.length >= 100} onClick={addQuestion}><Plus/> Добавить вопрос</button><button className="primary" disabled={saving} onClick={save}><Save/> {saving ? "Сохраняем…" : "Сохранить изменения"}</button></div>
  </section>;

  return <section className="panel admin-quizzes">
    <div className="admin-section-heading"><div><h2><ClipboardList/> Все тесты ({quizzes.length})</h2><p className="muted">Тесты всех курсов, в том числе ожидающие публикации.</p></div><button className="secondary" onClick={load} disabled={loading}><RefreshCw/> Обновить</button></div>
    <input className="admin-quiz-search" value={search} onChange={e => setSearch(e.target.value)} placeholder="Поиск по названию теста или курса…"/>
    {loading ? <div className="empty">Загружаем тесты…</div> : filtered.length ? <div className="admin-quiz-list">
      {filtered.map(quiz => <article className="admin-quiz-card" key={quiz.id}>
        <div className="admin-quiz-card-info"><small>{quiz.course_title}</small><h3>{quiz.title}</h3><p>{quiz.description || "Описание не добавлено."}</p><div><span>{quiz.questions?.length || 0} вопросов</span><span>{quiz.attempts_count || 0} попыток</span><span>{quiz.passing_score}% для прохождения</span><span className={quiz.is_published ? "published" : "unpublished"}>{quiz.is_published ? "Опубликован" : "Черновик"}</span></div></div>
        <button className="primary" onClick={() => openEditor(quiz)}><Edit3/> Редактировать</button>
      </article>)}
    </div> : <div className="empty">Тесты не найдены.</div>}
  </section>;
}
