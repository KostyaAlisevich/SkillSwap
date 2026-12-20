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
  const term = String(search || "").trim().replace(/[(),%]/g, " ").replace(/\s+/g, " ").trim();
  if (term) query = query.or(`title.ilike.%${term}%,summary.ilike.%${term}%,description.ilike.%${term}%,category.ilike.%${term}%`);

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
      .select("id,module_id,title,lesson_type,content,video_url,duration_minutes,sort_order,is_preview")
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


export async function createCourseModule(courseId, input) {
  const title = String(input?.title || "").trim();
  if (!courseId || !title) throw new Error("Укажи название раздела.");
  const { data, error } = await client()
    .from("course_modules")
    .insert({
      course_id: courseId,
      title,
      description: String(input?.description || "").trim(),
      sort_order: Number(input?.sort_order || 0)
    })
    .select("id,course_id,title,description,sort_order")
    .single();
  if (error) throw error;
  return data;
}

export async function createCourseLesson(moduleId, input) {
  const title = String(input?.title || "").trim();
  if (!moduleId || !title) throw new Error("Укажи название урока.");
  const lessonType = input?.lesson_type || "text";
  if (!["text", "video", "resource", "practice"].includes(lessonType)) {
    throw new Error("Неизвестный тип урока.");
  }
  const { data, error } = await client()
    .from("course_lessons")
    .insert({
      module_id: moduleId,
      title,
      lesson_type: lessonType,
      content: String(input?.content || ""),
      video_url: input?.video_url ? String(input.video_url).trim() : null,
      duration_minutes: Math.min(Math.max(Number(input?.duration_minutes || 0), 0), 600),
      sort_order: Number(input?.sort_order || 0),
      is_preview: Boolean(input?.is_preview)
    })
    .select("id,module_id,title,lesson_type,content,video_url,duration_minutes,sort_order,is_preview")
    .single();
  if (error) throw error;
  return data;
}

export async function getCourseLearningState(courseId) {
  const { data: enrollment, error: enrollmentError } = await client()
    .from("course_enrollments")
    .select("id,status")
    .eq("course_id", courseId)
    .maybeSingle();
  if (enrollmentError) throw enrollmentError;
  const { data: modules, error: moduleError } = await client()
    .from("course_modules")
    .select("id")
    .eq("course_id", courseId);
  if (moduleError) throw moduleError;
  const moduleIds = (modules || []).map((item) => item.id);
  if (!moduleIds.length) return { isEnrolled: Boolean(enrollment), completedLessonIds: [] };
  const { data: lessons, error: lessonError } = await client()
    .from("course_lessons")
    .select("id")
    .in("module_id", moduleIds);
  if (lessonError) throw lessonError;
  const lessonIds = (lessons || []).map((item) => item.id);
  if (!lessonIds.length) return { isEnrolled: Boolean(enrollment), completedLessonIds: [] };
  const { data: progress, error: progressError } = await client()
    .from("course_lesson_progress")
    .select("lesson_id")
    .in("lesson_id", lessonIds);
  if (progressError) throw progressError;
  return {
    isEnrolled: Boolean(enrollment && ["active", "completed"].includes(enrollment.status)),
    completedLessonIds: (progress || []).map((item) => item.lesson_id)
  };
}
