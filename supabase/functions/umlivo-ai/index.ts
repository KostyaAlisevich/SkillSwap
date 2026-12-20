import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const aiKey = Deno.env.get("AI_API_KEY");
    if (!aiKey) return json({ error: "AI-репетитор ещё не настроен. Администратору нужно добавить AI_API_KEY в секреты Supabase." }, 503);

    const authHeader = req.headers.get("Authorization") || "";
    const token = authHeader.replace(/^Bearer\s+/i, "");
    if (!token) return json({ error: "Требуется авторизация." }, 401);
    const authClient = createClient(supabaseUrl, anonKey, { global: { headers: { Authorization: `Bearer ${token}` } } });
    const { data: authData, error: authError } = await authClient.auth.getUser(token);
    if (authError || !authData.user) return json({ error: "Сессия недействительна. Войди снова." }, 401);

    const { conversation_id, message } = await req.json();
    const prompt = String(message || "").trim();
    if (!conversation_id || prompt.length < 1 || prompt.length > 4000) return json({ error: "Сообщение должно содержать от 1 до 4000 символов." }, 400);

    const admin = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } });
    const { data: conversation, error: conversationError } = await admin.from("ai_tutor_conversations")
      .select("id,user_id,course_id").eq("id", conversation_id).eq("user_id", authData.user.id).maybeSingle();
    if (conversationError || !conversation) return json({ error: "Диалог не найден." }, 404);

    const since = new Date(Date.now() - 60_000).toISOString();
    const { count } = await admin.from("ai_tutor_messages").select("id", { count: "exact", head: true })
      .eq("user_id", authData.user.id).eq("role", "user").gte("created_at", since);
    if ((count || 0) >= 12) return json({ error: "Слишком много сообщений за минуту. Сделай небольшую паузу." }, 429);

    const { error: saveUserError } = await admin.from("ai_tutor_messages").insert({
      conversation_id, user_id: authData.user.id, role: "user", content: prompt,
    });
    if (saveUserError) throw saveUserError;

    const { data: history, error: historyError } = await admin.from("ai_tutor_messages")
      .select("role,content").eq("conversation_id", conversation_id).order("created_at", { ascending: false }).limit(14);
    if (historyError) throw historyError;

    let courseContext = "";
    if (conversation.course_id) {
      const { data: course, error: courseError } = await admin.from("courses")
        .select("id,title,summary,description,author_id,status")
        .eq("id", conversation.course_id).maybeSingle();
      if (courseError) throw courseError;
      if (!course || course.status !== "published") {
        return json({ error: "Этот курс больше недоступен для контекста AI-репетитора." }, 403);
      }
      if (course.author_id !== authData.user.id) {
        const { data: enrollment, error: enrollmentError } = await admin.from("course_enrollments")
          .select("id").eq("course_id", course.id).eq("learner_id", authData.user.id)
          .in("status", ["active", "completed"]).maybeSingle();
        if (enrollmentError) throw enrollmentError;
        if (!enrollment) return json({ error: "Сначала запишись на этот курс, чтобы использовать его материалы в AI-репетиторе." }, 403);
      }
      courseContext = `\nКонтекст курса: ${course.title}. ${course.summary || ""} ${(course.description || "").slice(0, 5000)}`;
    }

    const baseUrl = (Deno.env.get("AI_BASE_URL") || "https://api.openai.com/v1").replace(/\/$/, "");
    const model = Deno.env.get("AI_MODEL") || "gpt-4o-mini";
    const providerController = new AbortController();
    const providerTimeout = setTimeout(() => providerController.abort(), 30_000);
    let aiResponse: Response;
    try {
      aiResponse = await fetch(`${baseUrl}/chat/completions`, {
        method: "POST",
        headers: { "Authorization": `Bearer ${aiKey}`, "Content-Type": "application/json" },
        signal: providerController.signal,
        body: JSON.stringify({
          model,
          temperature: 0.45,
          max_tokens: 900,
          messages: [
            { role: "system", content: `Ты — учебный AI-репетитор платформы Umlivo. Объясняй понятным русским языком, по шагам, поддерживай самостоятельное обучение, задавай уточняющие вопросы при необходимости. Не выдавай себя за человека или преподавателя. Не помогай с опасными действиями, нарушением закона, обманом на экзаменах или раскрытием персональных данных. Для несовершеннолетних используй возрастно-подходящий, безопасный тон. Отвечай обычным текстом без Markdown-разметки. Если не уверен — прямо скажи об этом.${courseContext}` },
            ...(history || []).reverse().map((item) => ({ role: item.role, content: item.content })),
          ],
        }),
      });
    } catch (error) {
      if (providerController.signal.aborted) throw new Error("AI-репетитор не ответил за 30 секунд. Попробуй ещё раз.");
      throw new Error("Не удалось связаться с AI-провайдером. Проверь подключение и настройки.");
    } finally {
      clearTimeout(providerTimeout);
    }
    if (!aiResponse.ok) {
      const detail = await aiResponse.text();
      console.error("AI provider error", aiResponse.status, detail.slice(0, 500));
      throw new Error("AI-провайдер временно недоступен. Проверь AI_BASE_URL и AI_MODEL в секретах.");
    }
    const payload = await aiResponse.json();
    const answer = String(payload.choices?.[0]?.message?.content || "Не удалось сформировать ответ.").trim().slice(0, 12000);
    const { error: saveAssistantError } = await admin.from("ai_tutor_messages").insert({
      conversation_id, user_id: authData.user.id, role: "assistant", content: answer,
    });
    if (saveAssistantError) throw saveAssistantError;
    await admin.from("ai_tutor_conversations").update({ updated_at: new Date().toISOString() }).eq("id", conversation_id);
    return json({ answer });
  } catch (error) {
    console.error("umlivo-ai error", error);
    return json({ error: error?.message || "Не удалось выполнить запрос." }, 500);
  }
});

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}
