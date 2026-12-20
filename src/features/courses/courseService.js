import { supabase } from "../../lib/supabase.js";

const COURSE_FIELDS = [
  "id", "slug", "title", "summary", "description", "cover_url",
  "category", "level", "language", "author_id", "status",
  "access_type", "price", "currency", "published_at", "created_at"
].join(",");

function client() {
  if (!supabase) {
    throw new Error("Supabase не настроен. Проверь VITE_SUPABASE_URL и VITE_SUPABASE_PUBLISHABLE_KEY.");
  }
  return supabase;
}

async function currentUserId() {
  const { data, error } = await client().auth.getUser();
  if (error) throw error;
  if (!data?.user?.id) throw new Error("Необходимо войти в аккаунт.");
  return data.user.id;
}

export async function listPublishedCourses({ search = "", category = "all", limit = 24 } = {}) {
  let query = client()
    .from("courses")
    .select(COURSE_FIELDS)
    .eq("status", "published")
    .order("published_at", { ascending: false })
    .limit(Math.min(Math.max(Number(limit) || 24, 1), 60));

  if (category && category !== "all") query = query.eq("category", category);
  if (search.trim()) query = query.ilike("title", `%${search.trim()}%`);

  const { data, error } = await query;
  if (error) throw error;
  return data || [];
}

export async function getCourseById(courseId) {
  if (!courseId) throw new Error("Не указан идентификатор курса.");
  const { data, error } = await client()
    .from("courses")
    .select(COURSE_FIELDS)
    .eq("id", courseId)
    .maybeSingle();

  if (error) throw error;
  if (!data) throw new Error("Курс не найден или пока не опубликован.");
  return loadCourseOutline(data);
}

async function loadCourseOutline(data) {
  const { data: modules, error: modulesError } = await client()
    .from("course_modules")
    .select("id,course_id,title,description,sort_order")
    .eq("course_id", data.id)
    .order("sort_order", { ascending: true });

  if (modulesError) throw modulesError;
  const moduleRows = modules || [];
  const moduleIds = moduleRows.map((module) => module.id);
  let lessons = [];

  if (moduleIds.length) {
    const result = await client()
      .from("course_lessons")
      .select("id,module_id,title,lesson_type,duration_minutes,sort_order,is_preview")
      .in("module_id", moduleIds)
      .order("sort_order", { ascending: true });
    if (result.error) throw result.error;
    lessons = result.data || [];
  }

  return {
    ...data,
    modules: moduleRows.map((module) => ({
      ...module,
      lessons: lessons.filter((lesson) => lesson.module_id === module.id)
    }))
  };
}

export async function getCourseBySlug(slug) {
  if (!slug) throw new Error("Не указан адрес курса.");
  const { data, error } = await client()
    .from("courses")
    .select(COURSE_FIELDS)
    .eq("slug", slug)
    .maybeSingle();

  if (error) throw error;
  if (!data) throw new Error("Курс не найден или пока не опубликован.");
  return loadCourseOutline(data);
}


export async function createCourseDraft(input) {
  const authorId = await currentUserId();
  const payload = {
    title: String(input?.title || "").trim(),
    slug: input?.slug ? String(input.slug).trim().toLowerCase() : null,
    summary: String(input?.summary || "").trim(),
    description: String(input?.description || "").trim(),
    cover_url: input?.cover_url || null,
    category: String(input?.category || "Общее").trim(),
    level: input?.level || "beginner",
    language: input?.language || "ru",
    author_id: authorId,
    access_type: input?.access_type || "free",
    price: Number(input?.price || 0),
    currency: input?.currency || "EUR"
  };

  if (payload.title.length < 3) throw new Error("Название курса должно содержать не менее 3 символов.");
  if (payload.access_type === "free") payload.price = 0;
  if (payload.access_type === "paid" && payload.price <= 0) {
    throw new Error("Для платного курса укажи цену больше нуля.");
  }

  const { data, error } = await client()
    .from("courses")
    .insert(payload)
    .select(COURSE_FIELDS)
    .single();

  if (error) throw error;
  return data;
}

export async function submitCourseForReview(courseId) {
  if (!courseId) throw new Error("Не выбран курс.");
  const { error } = await client().rpc("umlivo_submit_course_for_review", {
    p_course_id: courseId
  });
  if (error) throw error;
}

export async function enrollInFreeCourse(courseId) {
  if (!courseId) throw new Error("Не выбран курс.");
  const { data, error } = await client().rpc("umlivo_enroll_free_course", {
    p_course_id: courseId
  });
  if (error) throw error;
  return data;
}

export async function completeCourseLesson(lessonId) {
  if (!lessonId) throw new Error("Не выбран урок.");
  const { data, error } = await client().rpc("umlivo_complete_course_lesson", {
    p_lesson_id: lessonId
  });
  if (error) throw error;
  return data;
}
