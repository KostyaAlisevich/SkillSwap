import { supabase } from "../../lib/supabase.js";

function db() {
  if (!supabase) throw new Error("Нет подключения к Supabase. Проверь переменные окружения Vercel.");
  return supabase;
}

export async function listMyCourses() {
  const { data: auth, error: authError } = await db().auth.getUser();
  if (authError) throw authError;
  if (!auth.user) throw new Error("Войди в аккаунт.");
  const { data, error } = await db().from("courses")
    .select("id,title,summary,status,access_type,price,created_at,updated_at")
    .eq("author_id", auth.user.id).order("updated_at", { ascending: false });
  if (error) throw error;
  return data || [];
}

export async function listMyLearning() {
  const { data, error } = await db().from("course_enrollments")
    .select("id,course_id,status,enrolled_at,courses(id,title,summary,category,level,access_type)")
    .order("enrolled_at", { ascending: false });
  if (error) throw error;
  return data || [];
}

export async function listCourseQuizzes(courseId) {
  const { data: quizzes, error } = await db().from("quizzes")
    .select("id,course_id,title,description,passing_score,is_published,created_at")
    .eq("course_id", courseId).eq("is_published", true).order("created_at");
  if (error) throw error;
  const rows = quizzes || [];
  if (!rows.length) return [];
  const { data: questions, error: questionError } = await db().from("quiz_questions")
    .select("id,quiz_id,prompt,explanation,points,sort_order")
    .in("quiz_id", rows.map(q => q.id)).order("sort_order");
  if (questionError) throw questionError;
  const questionRows = questions || [];
  if (!questionRows.length) return rows.map(q => ({ ...q, questions: [] }));
  const { data: options, error: optionError } = await db().from("quiz_options")
    .select("id,question_id,label,sort_order").in("question_id", questionRows.map(q => q.id)).order("sort_order");
  if (optionError) throw optionError;
  return rows.map(q => ({ ...q, questions: questionRows.filter(x => x.quiz_id === q.id).map(x => ({ ...x, options: (options || []).filter(o => o.question_id === x.id) })) }));
}

export async function startQuizAttempt(quizId) {
  const { data: auth, error: authError } = await db().auth.getUser();
  if (authError) throw authError;
  if (!auth.user) throw new Error("Войди в аккаунт.");
  const { data, error } = await db().from("quiz_attempts")
    .insert({ quiz_id: quizId, learner_id: auth.user.id }).select("id").single();
  if (error) throw error;
  return data.id;
}

export async function submitQuizAttempt(attemptId, answers) {
  const { data, error } = await db().rpc("umlivo_submit_quiz_attempt", {
    p_attempt_id: attemptId,
    p_answers: answers.map(item => ({ question_id: item.questionId, option_id: item.optionId }))
  });
  if (error) throw error;
  return Array.isArray(data) ? data[0] : data;
}

export async function createQuiz(courseId, title, description, passingScore) {
  const { data: auth, error: authError } = await db().auth.getUser();
  if (authError) throw authError;
  if (!auth.user) throw new Error("Войди в аккаунт.");
  const { data, error } = await db().from("quizzes").insert({
    course_id: courseId, title: title.trim(), description: description.trim(),
    passing_score: Number(passingScore), created_by: auth.user.id, is_published: false
  }).select("id").single();
  if (error) throw error;
  return data.id;
}

export async function addQuizQuestion(quizId, prompt, options, correctIndex) {
  const { data: question, error } = await db().from("quiz_questions")
    .insert({ quiz_id: quizId, prompt: prompt.trim(), sort_order: 0 }).select("id").single();
  if (error) throw error;
  const rows = options.map((label, index) => ({ question_id: question.id, label: label.trim(), is_correct: index === correctIndex, sort_order: index }));
  const { error: optionError } = await db().from("quiz_options").insert(rows);
  if (optionError) throw optionError;
  return true;
}

export async function publishQuiz(quizId) {
  const { data: questions, error: qError } = await db().from("quiz_questions").select("id").eq("quiz_id", quizId);
  if (qError) throw qError;
  if (!questions?.length) throw new Error("Добавь хотя бы один вопрос.");
  for (const question of questions) {
    const { data: options, error } = await db().from("quiz_options").select("id,is_correct").eq("question_id", question.id);
    if (error) throw error;
    if ((options || []).length < 2) throw new Error("В каждом вопросе должно быть не менее двух вариантов.");
    if ((options || []).filter(option => option.is_correct).length !== 1) throw new Error("В каждом вопросе должен быть ровно один правильный вариант.");
  }
  const { error } = await db().from("quizzes").update({ is_published: true }).eq("id", quizId);
  if (error) throw error;
  return true;
}

export async function listMyCertificates() {
  const { data, error } = await db().from("course_certificates")
    .select("id,certificate_code,issued_at,revoked_at,courses(title,category)")
    .order("issued_at", { ascending: false });
  if (error) throw error;
  return data || [];
}

export async function issueCourseCertificate(courseId) {
  const { data, error } = await db().rpc("umlivo_issue_course_certificate", { p_course_id: courseId });
  if (error) throw error;
  return data;
}

export async function listCommunities() {
  const { data, error } = await db().from("learning_communities")
    .select("id,name,description,category,owner_id,created_at")
    .order("created_at", { ascending: false }).limit(50);
  if (error) throw error;
  return data || [];
}

export async function createCommunity(name, description, category) {
  const { data, error } = await db().rpc("umlivo_create_community", {
    p_name: name, p_description: description, p_category: category
  });
  if (error) throw error;
  return data;
}

export async function joinCommunity(communityId) {
  const { error } = await db().rpc("umlivo_join_community", { p_community_id: communityId });
  if (error) throw error;
  return true;
}

export async function listCommunityPosts(communityId) {
  const { data, error } = await db().from("learning_community_posts")
    .select("id,community_id,author_id,body,created_at")
    .eq("community_id", communityId).order("created_at", { ascending: false }).limit(40);
  if (error) throw error;
  return data || [];
}

export async function createCommunityPost(communityId, body) {
  const { data: auth, error: authError } = await db().auth.getUser();
  if (authError) throw authError;
  if (!auth.user) throw new Error("Войди в аккаунт.");
  const { error } = await db().from("learning_community_posts").insert({ community_id: communityId, author_id: auth.user.id, body });
  if (error) throw error;
  return true;
}

export async function listLiveSessions() {
  const { data, error } = await db().from("live_sessions")
    .select("id,course_id,teacher_id,title,description,starts_at,duration_minutes,status")
    .in("status", ["scheduled", "live"]).order("starts_at").limit(50);
  if (error) throw error;
  return data || [];
}

export async function createLiveSession(input) {
  const { data: auth, error: authError } = await db().auth.getUser();
  if (authError) throw authError;
  if (!auth.user) throw new Error("Войди в аккаунт.");
  const { data, error } = await db().from("live_sessions").insert({
    ...input, teacher_id: auth.user.id, status: "scheduled"
  }).select("id").single();
  if (error) throw error;
  return data.id;
}

export async function joinLiveSession(sessionId) {
  const { error } = await db().rpc("umlivo_join_live_session", { p_session_id: sessionId });
  if (error) throw error;
  const { data, error: urlError } = await db().rpc("umlivo_get_live_meeting_url", { p_session_id: sessionId });
  if (urlError) throw urlError;
  return { meetingUrl: data || null };
}

export async function createAiConversation(courseId = null) {
  const { data: auth, error: authError } = await db().auth.getUser();
  if (authError) throw authError;
  if (!auth.user) throw new Error("Войди в аккаунт.");
  const { data, error } = await db().from("ai_tutor_conversations")
    .insert({ user_id: auth.user.id, course_id: courseId, title: "Новый диалог" }).select("id").single();
  if (error) throw error;
  return data.id;
}

export async function listAiMessages(conversationId) {
  const { data, error } = await db().from("ai_tutor_messages")
    .select("id,role,content,created_at").eq("conversation_id", conversationId).order("created_at");
  if (error) throw error;
  return data || [];
}

export async function askAiTutor(conversationId, message) {
  const { data, error } = await db().functions.invoke("umlivo-ai", { body: { conversation_id: conversationId, message } });
  if (error) throw error;
  if (data?.error) throw new Error(data.error);
  return data;
}


export async function verifyCourseCertificate(code) {
  const { data, error } = await db().rpc("umlivo_verify_certificate", { p_code: String(code || "").trim() });
  if (error) throw error;
  return Array.isArray(data) ? data[0] || null : data;
}

export async function listLiveMessages(sessionId) {
  const { data, error } = await db().from("live_session_messages")
    .select("id,author_id,body,created_at").eq("session_id", sessionId)
    .order("created_at", { ascending: true }).limit(100);
  if (error) throw error;
  return data || [];
}

export async function updateLiveSessionStatus(sessionId, status) {
  if (!["live", "completed", "cancelled"].includes(status)) throw new Error("Недопустимый статус занятия.");
  const { data, error } = await db().from("live_sessions").update({ status }).eq("id", sessionId).select("id").maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("Изменять статус занятия может только его одобренный преподаватель.");
  return true;
}

export async function sendLiveMessage(sessionId, body) {
  const { data: auth, error: authError } = await db().auth.getUser();
  if (authError) throw authError;
  if (!auth.user) throw new Error("Войди в аккаунт.");
  const { error } = await db().from("live_session_messages").insert({
    session_id: sessionId, author_id: auth.user.id, body: String(body || "").trim()
  });
  if (error) throw error;
  return true;
}


export async function listAiConversations() {
  const { data, error } = await db().from("ai_tutor_conversations")
    .select("id,title,course_id,updated_at").order("updated_at", { ascending: false }).limit(30);
  if (error) throw error;
  return data || [];
}
