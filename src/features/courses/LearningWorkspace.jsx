import React, { useEffect, useState } from "react";
import { Award, Bot, CalendarClock, CheckCircle2, CircleHelp, GraduationCap, Plus, Send, ShoppingBag, Users } from "lucide-react";
import { listPublishedCourses } from "./courseService.js";
import {
  addQuizQuestion, askAiTutor, createAiConversation, createCommunity, createCommunityPost,
  createLiveSession, createQuiz, issueCourseCertificate, joinCommunity, joinLiveSession,
  listAiMessages, listCommunities, listCommunityPosts, listCourseQuizzes, listLiveSessions,
  listMyCertificates, listMyCourses, listMyLearning, publishQuiz, startQuizAttempt,
  sendLiveMessage, submitQuizAttempt, updateLiveSessionStatus, verifyCourseCertificate
} from "./learningService.js";

const tabs = [
  ["my", "Моё обучение", GraduationCap], ["tests", "Тесты", CircleHelp],
  ["certificates", "Сертификаты", Award], ["community", "Сообщества", Users],
  ["live", "Live-занятия", CalendarClock], ["ai", "AI-репетитор", Bot],
  ["market", "Маркетплейс", ShoppingBag]
];
const friendlyError = (error) => error?.message || "Не удалось выполнить действие.";

export default function LearningWorkspace({ userId, teacherApproved, contentCreator = false, onToast, onOpenCourse, activeTab, onTabChange, requestedTestCourseId }) {
  const [tab, setTab] = useState(activeTab || "my");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [myCourses, setMyCourses] = useState([]);
  const [enrollments, setEnrollments] = useState([]);
  const [certificates, setCertificates] = useState([]);
  const [certificateCode, setCertificateCode] = useState("");
  const [certificateCheck, setCertificateCheck] = useState(null);
  const [marketCourses, setMarketCourses] = useState([]);
  const [communities, setCommunities] = useState([]);
  const [communityId, setCommunityId] = useState("");
  const [posts, setPosts] = useState([]);
  const [communityForm, setCommunityForm] = useState({ name: "", description: "", category: "Общее" });
  const [postBody, setPostBody] = useState("");
  const [sessions, setSessions] = useState([]);
  const [joinedSessionLinks, setJoinedSessionLinks] = useState({});
  const [joinedSessions, setJoinedSessions] = useState({});
  const [activeLiveChat, setActiveLiveChat] = useState("");
  const [liveMessages, setLiveMessages] = useState([]);
  const [liveDraft, setLiveDraft] = useState("");
  const [sessionForm, setSessionForm] = useState({ title: "", description: "", starts_at: "", duration_minutes: 45, meeting_url: "", course_id: "" });
  const [testCourses, setTestCourses] = useState([]);
  const [testCourseId, setTestCourseId] = useState("");
  const [quizzes, setQuizzes] = useState([]);
  const [quizDraft, setQuizDraft] = useState({ title: "", description: "", passing_score: 70 });
  const [newQuizId, setNewQuizId] = useState("");
  const [questionDraft, setQuestionDraft] = useState({ prompt: "", options: ["", "", "", ""], correct: 0 });
  const [activeQuiz, setActiveQuiz] = useState(null);
  const [attemptId, setAttemptId] = useState("");
  const [answers, setAnswers] = useState({});
  const [quizResult, setQuizResult] = useState(null);
  const [aiConversationId, setAiConversationId] = useState("");
  const [aiCourseId, setAiCourseId] = useState("");
  const [aiMessages, setAiMessages] = useState([]);
  const [aiConversations, setAiConversations] = useState([]);
  const [aiDraft, setAiDraft] = useState("");
  const [aiLoading, setAiLoading] = useState(false);

  const notifyError = (e) => { const message = friendlyError(e); setError(message); onToast?.(message); };
  const loadTab = async () => {
    setError("");
    try {
      if (tab === "my") {
        const [owned, enrolled] = await Promise.all([teacherApproved ? listMyCourses() : Promise.resolve([]), listMyLearning()]);
        setMyCourses(owned); setEnrollments(enrolled);
      }
      if (tab === "certificates") { const [items, enrolled] = await Promise.all([listMyCertificates(), listMyLearning()]); setCertificates(items); setEnrollments(enrolled); }
      if (tab === "community") setCommunities(await listCommunities());
      if (tab === "live") { const [scheduled, owned] = await Promise.all([listLiveSessions(), teacherApproved ? listMyCourses() : Promise.resolve([])]); setSessions(scheduled); setMyCourses(owned); }
      if (tab === "ai") { const [enrolled, conversations] = await Promise.all([listMyLearning(), listAiConversations()]); setEnrollments(enrolled); setAiConversations(conversations); if (!aiConversationId && conversations.length) setAiConversationId(conversations[0].id); }
      if (tab === "market") setMarketCourses(await listPublishedCourses({ limit: 60 }));
      if (tab === "tests") {
        const owned = teacherApproved ? await listMyCourses() : [];
        const enrolled = await listMyLearning();
        const courseMap = new Map();
        [...owned.filter(c => c.status === "published").map(c => ({ ...c, isAuthor: true })), ...enrolled.map(e => e.courses).filter(Boolean).map(c => ({ ...c, isAuthor: false }))].forEach(c => { if (!courseMap.has(c.id)) courseMap.set(c.id, c); });
        setTestCourses([...courseMap.values()]);
        if (requestedTestCourseId && courseMap.has(requestedTestCourseId)) setTestCourseId(requestedTestCourseId);
        else if (!testCourseId && courseMap.size) setTestCourseId([...courseMap.keys()][0]);
      }
    } catch (e) { setError(friendlyError(e)); }
  };
  useEffect(() => { loadTab(); }, [tab, userId]);
  useEffect(() => { if (activeTab && activeTab !== tab) setTab(activeTab); }, [activeTab]);
  useEffect(() => { if (requestedTestCourseId) setTestCourseId(requestedTestCourseId); }, [requestedTestCourseId]);
  useEffect(() => { if (tab === "community" && communityId) { listCommunityPosts(communityId).then(setPosts).catch(notifyError); const timer = setInterval(() => listCommunityPosts(communityId).then(setPosts).catch(() => {}), 7000); return () => clearInterval(timer); } }, [communityId, tab]);
  useEffect(() => { if (aiConversationId) listAiMessages(aiConversationId).then(setAiMessages).catch(notifyError); }, [aiConversationId]);
  useEffect(() => { if (tab === "live" && activeLiveChat) { listLiveMessages(activeLiveChat).then(setLiveMessages).catch(notifyError); const timer = setInterval(() => listLiveMessages(activeLiveChat).then(setLiveMessages).catch(() => {}), 3000); return () => clearInterval(timer); } }, [activeLiveChat, tab]);
  useEffect(() => {
    if (!testCourseId) { setQuizzes([]); return; }
    listCourseQuizzes(testCourseId).then(setQuizzes).catch(notifyError);
  }, [testCourseId]);

  const doBusy = async (fn, success) => {
    setBusy(true); setError("");
    try { const result = await fn(); if (success) onToast?.(success); return result; }
    catch (e) { notifyError(e); return null; }
    finally { setBusy(false); }
  };

  const createCommunityAction = async (event) => {
    event.preventDefault();
    const id = await doBusy(() => createCommunity(communityForm.name, communityForm.description, communityForm.category), "Сообщество создано.");
    if (id) { setCommunityForm({ name: "", description: "", category: "Общее" }); await loadTab(); setCommunityId(id); }
  };
  const joinCommunityAction = async (id) => {
    const joined = await doBusy(() => joinCommunity(id), "Ты вступил в сообщество.");
    if (!joined) return;
    setCommunityId(id); await listCommunityPosts(id).then(setPosts).catch(notifyError);
  };
  const publishPost = async (event) => {
    event.preventDefault();
    if (!communityId || !postBody.trim()) return;
    const posted = await doBusy(() => createCommunityPost(communityId, postBody.trim()), "Публикация добавлена.");
    if (!posted) return;
    setPostBody(""); await listCommunityPosts(communityId).then(setPosts).catch(notifyError);
  };
  const createSessionAction = async (event) => {
    event.preventDefault();
    const startsAt = new Date(sessionForm.starts_at);
    if (!sessionForm.title.trim() || Number.isNaN(startsAt.getTime()) || startsAt <= new Date()) { notifyError(new Error("Укажи название и время в будущем.")); return; }
    const input = { ...sessionForm, starts_at: startsAt.toISOString(), duration_minutes: Number(sessionForm.duration_minutes), course_id: sessionForm.course_id || null, meeting_url: sessionForm.meeting_url.trim() || null };
    const id = await doBusy(() => createLiveSession(input), "Live-занятие запланировано.");
    if (id) { setSessionForm({ title: "", description: "", starts_at: "", duration_minutes: 45, meeting_url: "", course_id: "" }); setSessions(await listLiveSessions()); }
  };
  const createQuizAction = async (event) => {
    event.preventDefault();
    const id = await doBusy(() => createQuiz(testCourseId, quizDraft.title, quizDraft.description, quizDraft.passing_score), "Черновик теста создан. Добавь вопросы.");
    if (id) setNewQuizId(id);
  };
  const addQuestionAction = async (event) => {
    event.preventDefault();
    if (questionDraft.options.some(x => !x.trim())) { notifyError(new Error("Заполни все четыре варианта ответа.")); return; }
    const added = await doBusy(() => addQuizQuestion(newQuizId, questionDraft.prompt, questionDraft.options, Number(questionDraft.correct)), "Вопрос добавлен.");
    if (!added) return;
    setQuestionDraft({ prompt: "", options: ["", "", "", ""], correct: 0 });
  };
  const publishQuizAction = async () => {
    const published = await doBusy(() => publishQuiz(newQuizId), "Тест опубликован.");
    if (!published) return;
    setNewQuizId(""); setQuizDraft({ title: "", description: "", passing_score: 70 });
    if (testCourseId) setQuizzes(await listCourseQuizzes(testCourseId));
  };
  const startQuiz = async (quiz) => {
    const id = await doBusy(() => startQuizAttempt(quiz.id));
    if (id) { setActiveQuiz(quiz); setAttemptId(id); setAnswers({}); setQuizResult(null); }
  };
  const finishQuiz = async (event) => {
    event.preventDefault();
    const payload = activeQuiz.questions.map(q => ({ questionId: q.id, optionId: answers[q.id] || null })).filter(x => x.optionId);
    if (payload.length !== activeQuiz.questions.length) { notifyError(new Error("Ответь на каждый вопрос перед отправкой.")); return; }
    const result = await doBusy(() => submitQuizAttempt(attemptId, payload));
    if (result) { setQuizResult(result); setActiveQuiz(null); setAttemptId(""); }
  };
  const checkCertificate = async (event) => {
    event.preventDefault();
    const result = await doBusy(() => verifyCourseCertificate(certificateCode));
    setCertificateCheck(result || { is_valid: false });
  };
  const issueCertificate = async (courseId) => {
    const code = await doBusy(() => issueCourseCertificate(courseId), "Сертификат выдан!");
    if (code) setCertificates(await listMyCertificates());
  };
  const startAi = async () => {
    const id = await doBusy(() => createAiConversation(aiCourseId || null));
    if (id) { setAiConversationId(id); setAiMessages([]); setAiConversations(await listAiConversations()); }
  };
  const sendLiveChat = async (event) => {
    event.preventDefault();
    if (!liveDraft.trim() || !activeLiveChat) return;
    const sent = await doBusy(() => sendLiveMessage(activeLiveChat, liveDraft.trim()));
    if (!sent) return;
    setLiveDraft("");
    await listLiveMessages(activeLiveChat).then(setLiveMessages).catch(notifyError);
  };
  const sendAi = async (event) => {
    event.preventDefault();
    const message = aiDraft.trim(); if (!message) return;
    let conversation = aiConversationId;
    if (!conversation) { conversation = await doBusy(() => createAiConversation(aiCourseId || null)); if (!conversation) return; setAiConversationId(conversation); }
    setAiDraft(""); setAiLoading(true);
    try { await askAiTutor(conversation, message); setAiMessages(await listAiMessages(conversation)); }
    catch (e) { notifyError(e); }
    finally { setAiLoading(false); }
  };

  return <section id="learning-workspace" className="learning-workspace">
    <div className="learning-workspace-head"><div><small>ТВОЯ УЧЕБНАЯ СРЕДА</small><h2>Центр обучения</h2><p>Обучение, проверка знаний, общение и развитие в одном месте.</p></div><span><GraduationCap size={28}/></span></div>
    <div className="learning-tabs" role="tablist">{tabs.map(([id, label, Icon]) => <button key={id} role="tab" aria-selected={tab === id} className={tab === id ? "active" : ""} onClick={() => { setTab(id); onTabChange?.(id); }}><Icon size={16}/>{label}</button>)}</div>
    {error && <div className="learning-error" role="alert">{error}<button onClick={() => loadTab()}>Повторить</button></div>}

    {tab === "my" && <div className="learning-panel-grid">
      <section className="learning-panel"><div className="learning-panel-title"><div><h3>Мои курсы</h3><p>Черновики и программы, созданные тобой.</p></div><span>{myCourses.length}</span></div>
        {teacherApproved ? myCourses.length ? myCourses.map(course => <article className="learning-row" key={course.id}><div><b>{course.title}</b><small>{({draft:"Черновик",pending_review:"На модерации",published:"Опубликован",rejected:"Нужны исправления"})[course.status] || course.status} · {course.access_type === "paid" ? "Платный" : "Бесплатный"}</small></div><button className="secondary" onClick={() => onOpenCourse?.(course)}>Открыть</button></article>) : <p className="learning-empty">У тебя пока нет созданных курсов. Одобренные преподаватели могут создать курс в каталоге.</p> : <p className="learning-empty">Кабинет преподавателя доступен после одобрения заявки. Курсы и история ученика доступны ниже.</p>}
      </section>
      <section className="learning-panel"><div className="learning-panel-title"><div><h3>Я изучаю</h3><p>Курсы, на которые ты записался.</p></div><span>{enrollments.length}</span></div>
        {enrollments.length ? enrollments.map(item => <article className="learning-row" key={item.id}><div><b>{item.courses?.title || "Курс"}</b><small>{item.status === "completed" ? "Завершён" : "В процессе"} · {item.courses?.category || "Обучение"}</small></div><div className="learning-row-actions"><button className="primary" onClick={() => item.courses && onOpenCourse?.(item.courses)}>Перейти в курс</button><span className="learning-status"><CheckCircle2 size={15}/></span></div></article>) : <p className="learning-empty">Здесь появятся курсы после записи из каталога.</p>}
      </section>
    </div>}

    {tab === "tests" && <div className="learning-panel"><div className="learning-panel-title"><div><h3>Проверка знаний</h3><p>Проходи тесты по курсам и проверяй результат.</p></div><CircleHelp/></div>
      <label className="learning-field">Курс<select value={testCourseId} onChange={e => { setTestCourseId(e.target.value); setQuizResult(null); }}><option value="">Выбери курс</option>{testCourses.map(course => <option key={course.id} value={course.id}>{course.title}</option>)}</select></label>
      {quizzes.length ? quizzes.map(quiz => <article className="learning-row" key={quiz.id}><div><b>{quiz.title}</b><small>{quiz.questions.length} вопросов · проходной балл {quiz.passing_score}%</small></div>{testCourses.find(c => c.id === testCourseId)?.isAuthor ? <small>Тест опубликован для учеников</small> : <button className="primary" onClick={() => startQuiz(quiz)} disabled={busy}>Начать тест</button>}</article>) : <p className="learning-empty">Для этого курса пока нет опубликованных тестов.</p>}
      {quizResult && <div className="learning-result"><b>{quizResult.passed ? "Тест пройден!" : "Попробуй ещё раз"}</b><span>Результат: {quizResult.score_percent}%</span></div>}
      {contentCreator && testCourses.find(c => c.id === testCourseId)?.isAuthor && <div className="learning-quiz-create"><h4>Создать тест для курса</h4>{!newQuizId ? <form onSubmit={createQuizAction}><input required minLength="3" maxLength="160" placeholder="Название теста" value={quizDraft.title} onChange={e => setQuizDraft(v => ({ ...v, title: e.target.value }))}/><textarea placeholder="Описание теста" value={quizDraft.description} onChange={e => setQuizDraft(v => ({ ...v, description: e.target.value }))}/><label>Проходной балл <input type="number" min="1" max="100" value={quizDraft.passing_score} onChange={e => setQuizDraft(v => ({ ...v, passing_score: e.target.value }))}/></label><button className="primary" disabled={busy}>Создать тест</button></form> : <><form onSubmit={addQuestionAction}><textarea required minLength="2" placeholder="Текст вопроса" value={questionDraft.prompt} onChange={e => setQuestionDraft(v => ({ ...v, prompt: e.target.value }))}/>{questionDraft.options.map((option, index) => <label className="learning-option-edit" key={index}><input type="radio" name="correct-option" checked={Number(questionDraft.correct) === index} onChange={() => setQuestionDraft(v => ({ ...v, correct: index }))}/><input required value={option} placeholder={`Вариант ${index + 1}`} onChange={e => setQuestionDraft(v => ({ ...v, options: v.options.map((item, i) => i === index ? e.target.value : item) }))}/></label>)}<small>Отметь кружком правильный вариант.</small><button className="secondary" disabled={busy}>Добавить вопрос</button></form><button className="primary" disabled={busy} onClick={publishQuizAction}>Опубликовать тест</button></>}</div>}
    </div>}

    {activeQuiz && <div className="learning-modal-backdrop"><form className="learning-quiz-modal" onSubmit={finishQuiz}><div className="learning-panel-title"><div><small>ТЕСТ</small><h3>{activeQuiz.title}</h3></div><button type="button" className="secondary" onClick={() => { setActiveQuiz(null); setAttemptId(""); }}>Закрыть</button></div>{activeQuiz.questions.map((question, index) => <fieldset key={question.id}><legend>{index + 1}. {question.prompt}</legend>{question.options.map(option => <label key={option.id}><input type="radio" name={question.id} checked={answers[question.id] === option.id} onChange={() => setAnswers(v => ({ ...v, [question.id]: option.id }))}/>{option.label}</label>)}</fieldset>)}<button className="primary" disabled={busy}>Отправить ответы</button></form></div>}

    {tab === "certificates" && <div className="learning-panel"><div className="learning-panel-title"><div><h3>Мои сертификаты</h3><p>Сертификат выдаётся после завершения всех уроков и опубликованных тестов.</p></div><Award/></div>
      {certificates.length ? certificates.map(certificate => <article className="learning-certificate" key={certificate.id}><Award size={24}/><div><b>{certificate.courses?.title || "Курс Umlivo"}</b><small>Выдан {new Date(certificate.issued_at).toLocaleDateString("ru-RU")} · код {certificate.certificate_code}</small><small>{certificate.revoked_at ? "Отозван" : "Действителен"}</small></div><button className="secondary" onClick={async () => { try { await navigator.clipboard.writeText(certificate.certificate_code); onToast?.("Код сертификата скопирован."); } catch { onToast?.("Не удалось скопировать. Код можно выделить вручную."); } }}>Копировать код</button></article>) : <p className="learning-empty">Сертификатов пока нет. Заверши курс и пройди его тесты.</p>}
      {enrollments.length > 0 && <div className="learning-issue-list"><h4>Получить сертификат</h4>{enrollments.map(item => <article className="learning-row" key={item.id}><b>{item.courses?.title || "Курс"}</b><button className="primary" disabled={busy} onClick={() => issueCertificate(item.course_id)}>Проверить условия</button></article>)}</div>}
      <form className="learning-inline-form learning-verify-form" onSubmit={checkCertificate}><input required placeholder="Код сертификата для проверки" value={certificateCode} onChange={e => setCertificateCode(e.target.value)}/><button className="secondary" disabled={busy}>Проверить код</button></form>
      {certificateCheck && <div className="learning-result"><b>{certificateCheck.is_valid ? `Сертификат действителен: ${certificateCheck.course_title}` : "Сертификат не найден или отозван"}</b>{certificateCheck.issued_at && <span>{new Date(certificateCheck.issued_at).toLocaleDateString("ru-RU")}</span>}</div>}
    </div>}

    {tab === "community" && <div className="learning-panel"><div className="learning-panel-title"><div><h3>Учебные сообщества</h3><p>Обсуждай темы, задавай вопросы и делись материалами.</p></div><Users/></div>
      <form className="learning-inline-form" onSubmit={createCommunityAction}><input required minLength="3" maxLength="80" placeholder="Название нового сообщества" value={communityForm.name} onChange={e => setCommunityForm(v => ({ ...v, name: e.target.value }))}/><input placeholder="Краткое описание" maxLength="500" value={communityForm.description} onChange={e => setCommunityForm(v => ({ ...v, description: e.target.value }))}/><button className="primary" disabled={busy}><Plus size={15}/> Создать</button></form>
      <div className="learning-community-layout"><div className="learning-community-list">{communities.length ? communities.map(c => <button key={c.id} className={communityId === c.id ? "selected" : ""} onClick={() => joinCommunityAction(c.id)}><b>{c.name}</b><small>{c.category}</small></button>) : <p className="learning-empty">Пока нет сообществ. Создай первое!</p>}</div>
        <div className="learning-community-feed">{communityId ? <><form onSubmit={publishPost}><textarea required maxLength="5000" placeholder="Поделись идеей или задай вопрос…" value={postBody} onChange={e => setPostBody(e.target.value)}/><button className="primary" disabled={busy}>Опубликовать</button></form>{posts.length ? posts.map(post => <article className="learning-post" key={post.id}><small>Участник · {new Date(post.created_at).toLocaleString("ru-RU")}</small><p>{post.body}</p></article>) : <p className="learning-empty">Пока нет публикаций.</p>}</> : <p className="learning-empty">Выбери сообщество слева, чтобы читать и публиковать сообщения.</p>}</div>
      </div>
      <div className="learning-community-discover">{communities.filter(c => c.id !== communityId).map(c => <article key={c.id}><div><b>{c.name}</b><small>{c.description || c.category}</small></div><button className="secondary" onClick={() => joinCommunityAction(c.id)}>Вступить</button></article>)}</div>
    </div>}

    {tab === "live" && <div className="learning-panel"><div className="learning-panel-title"><div><h3>Расписание Live</h3><p>Запланированные занятия и ссылки на внешние видеокомнаты.</p></div><CalendarClock/></div>
      {sessions.length ? sessions.map(session => <article className="learning-row" key={session.id}><div><b>{session.title}</b><small>{new Date(session.starts_at).toLocaleString("ru-RU")} · {session.duration_minutes} мин · {session.status === "live" ? "Идёт" : "Запланировано"}</small><small>{session.description}</small></div><div className="learning-row-actions"><button className="secondary" disabled={busy} onClick={async () => { const result = await doBusy(() => joinLiveSession(session.id), "Ты зарегистрирован на занятие."); if (result) { setJoinedSessions(v => ({ ...v, [session.id]: true })); if (result.meetingUrl) setJoinedSessionLinks(v => ({ ...v, [session.id]: result.meetingUrl })); } }}>Участвовать</button>{session.teacher_id === userId && <button className="secondary" onClick={async () => { const status = session.status === "live" ? "completed" : "live"; const changed = await doBusy(() => updateLiveSessionStatus(session.id, status), status === "live" ? "Занятие началось." : "Занятие завершено."); if (changed) setSessions(await listLiveSessions()); }}>{session.status === "live" ? "Завершить" : "Начать"}</button>}{joinedSessions[session.id] && <>{joinedSessionLinks[session.id] && <a className="learning-link" href={joinedSessionLinks[session.id]} target="_blank" rel="noreferrer">Открыть комнату ↗</a>}<button className="secondary" onClick={() => setActiveLiveChat(session.id)}>Чат занятия</button></>}</div></article>) : <p className="learning-empty">Пока нет запланированных занятий.</p>}
      {activeLiveChat && <section className="learning-live-chat"><div className="learning-panel-title"><h3>Чат занятия</h3><button className="secondary" onClick={() => setActiveLiveChat("")}>Закрыть</button></div><div className="learning-ai-messages">{liveMessages.map(message => <article className={message.author_id === userId ? "user" : "assistant"} key={message.id}><small>{message.author_id === userId ? "Ты" : "Участник"}</small><p>{message.body}</p></article>)}</div><form className="learning-ai-form" onSubmit={sendLiveChat}><textarea required maxLength="1500" rows="2" placeholder="Сообщение в чат занятия" value={liveDraft} onChange={e => setLiveDraft(e.target.value)}/><button className="primary" disabled={busy}><Send size={15}/> Отправить</button></form></section>}
      {teacherApproved && <div className="learning-quiz-create"><h4>Запланировать занятие</h4><form onSubmit={createSessionAction}><input required minLength="3" maxLength="160" placeholder="Название занятия" value={sessionForm.title} onChange={e => setSessionForm(v => ({ ...v, title: e.target.value }))}/><textarea placeholder="Описание и план" value={sessionForm.description} onChange={e => setSessionForm(v => ({ ...v, description: e.target.value }))}/><label>Дата и время<input type="datetime-local" required value={sessionForm.starts_at} onChange={e => setSessionForm(v => ({ ...v, starts_at: e.target.value }))}/></label><label>Длительность, минут<input type="number" min="10" max="240" value={sessionForm.duration_minutes} onChange={e => setSessionForm(v => ({ ...v, duration_minutes: e.target.value }))}/></label><label>Курс (необязательно)<select value={sessionForm.course_id} onChange={e => setSessionForm(v => ({ ...v, course_id: e.target.value }))}><option value="">Открытое занятие</option>{myCourses.filter(course => course.status === "published").map(course => <option key={course.id} value={course.id}>{course.title}</option>)}</select></label><label>Ссылка на видеокомнату (необязательно)<input type="url" placeholder="https://…" value={sessionForm.meeting_url} onChange={e => setSessionForm(v => ({ ...v, meeting_url: e.target.value }))}/></label><button className="primary" disabled={busy}>Сохранить расписание</button></form><small>Встроенная видеотрансляция пока не подключена. Используй проверенную внешнюю комнату; не публикуй личные ссылки открыто.</small></div>}
    </div>}

    {tab === "ai" && <div className="learning-panel learning-ai-panel"><div className="learning-panel-title"><div><h3>AI-репетитор Umlivo</h3><p>Помогает разбирать темы, объясняет шаги и предлагает упражнения.</p></div><Bot/></div>
      <label className="learning-field">Сохранённый диалог<select value={aiConversationId} onChange={e => setAiConversationId(e.target.value)}><option value="">Новый диалог</option>{aiConversations.map(conversation => <option key={conversation.id} value={conversation.id}>{conversation.title}</option>)}</select></label>
      <label className="learning-field">Контекст курса (необязательно)<select value={aiCourseId} onChange={e => setAiCourseId(e.target.value)}><option value="">Общие вопросы</option>{enrollments.map(item => item.courses && <option key={item.course_id} value={item.course_id}>{item.courses.title}</option>)}</select></label>
      <div className="learning-ai-messages">{aiMessages.length ? aiMessages.map(message => <article className={message.role === "user" ? "user" : "assistant"} key={message.id}><small>{message.role === "user" ? "Ты" : "AI-репетитор"}</small><p>{message.content}</p></article>) : <div className="learning-empty">Начни новый диалог и задай вопрос по теме, которую изучаешь.</div>}</div>
      <form className="learning-ai-form" onSubmit={sendAi}><textarea required maxLength="4000" rows="2" placeholder="Например: объясни дроби на простом примере…" value={aiDraft} onChange={e => setAiDraft(e.target.value)}/><button className="primary" disabled={aiLoading || busy}>{aiLoading ? "Думаю…" : <><Send size={16}/> Отправить</>}</button></form>
      <button className="secondary" onClick={startAi} disabled={busy}>Новый диалог</button>
      <small className="learning-note">AI может ошибаться. Проверяй важные сведения по учебным материалам и у преподавателя.</small>
    </div>}

    {tab === "market" && <div className="learning-panel"><div className="learning-panel-title"><div><h3>Маркетплейс курсов</h3><p>Выбирай учебные программы. Бесплатные курсы доступны для записи.</p></div><ShoppingBag/></div>
      <div className="learning-market-grid">{marketCourses.map(course => <article key={course.id}><span>{course.category}</span><h4>{course.title}</h4><p>{course.summary || "Курс для развития новых навыков."}</p><b>{course.access_type === "paid" ? `${course.price} ${course.currency || "EUR"}` : "Бесплатно"}</b>{course.access_type === "paid" ? <small>Оплата ещё не подключена — покупка недоступна.</small> : <button className="secondary" onClick={() => onOpenCourse?.(course)}>Посмотреть курс</button>}</article>)}</div>
      {!marketCourses.length && <p className="learning-empty">В маркетплейсе пока нет опубликованных курсов.</p>}
    </div>}
  </section>;
}
