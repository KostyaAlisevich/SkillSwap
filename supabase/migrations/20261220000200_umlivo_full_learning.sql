begin;

-- Umlivo 3.0 learning expansion. Additive only: legacy exchange data is untouched.

create table if not exists public.quizzes (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses(id) on delete cascade,
  title text not null check (char_length(title) between 3 and 160),
  description text not null default '',
  passing_score integer not null default 70 check (passing_score between 1 and 100),
  is_published boolean not null default false,
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.quiz_questions (
  id uuid primary key default gen_random_uuid(),
  quiz_id uuid not null references public.quizzes(id) on delete cascade,
  prompt text not null check (char_length(prompt) between 2 and 2000),
  explanation text not null default '',
  points integer not null default 1 check (points between 1 and 100),
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);
create table if not exists public.quiz_options (
  id uuid primary key default gen_random_uuid(),
  question_id uuid not null references public.quiz_questions(id) on delete cascade,
  label text not null check (char_length(label) between 1 and 800),
  is_correct boolean not null default false,
  sort_order integer not null default 0
);
create table if not exists public.quiz_attempts (
  id uuid primary key default gen_random_uuid(),
  quiz_id uuid not null references public.quizzes(id) on delete cascade,
  learner_id uuid not null references auth.users(id) on delete cascade,
  started_at timestamptz not null default now(),
  submitted_at timestamptz,
  score_percent integer check (score_percent between 0 and 100),
  passed boolean,
  unique (id, learner_id)
);
create table if not exists public.quiz_answers (
  attempt_id uuid not null references public.quiz_attempts(id) on delete cascade,
  question_id uuid not null references public.quiz_questions(id) on delete cascade,
  selected_option_id uuid references public.quiz_options(id) on delete set null,
  is_correct boolean not null default false,
  primary key (attempt_id, question_id)
);

create table if not exists public.course_certificates (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses(id) on delete restrict,
  learner_id uuid not null references auth.users(id) on delete restrict,
  certificate_code text not null unique default replace(gen_random_uuid()::text, '-', ''),
  issued_at timestamptz not null default now(),
  revoked_at timestamptz,
  unique(course_id, learner_id)
);

create table if not exists public.learning_communities (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 3 and 80),
  description text not null default '',
  category text not null default 'Общее',
  owner_id uuid not null references auth.users(id) on delete restrict,
  is_public boolean not null default true,
  created_at timestamptz not null default now()
);
create table if not exists public.learning_community_members (
  community_id uuid not null references public.learning_communities(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'member' check (role in ('owner','moderator','member')),
  joined_at timestamptz not null default now(),
  primary key(community_id,user_id)
);
create table if not exists public.learning_community_posts (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references public.learning_communities(id) on delete cascade,
  author_id uuid not null references auth.users(id) on delete restrict,
  body text not null check (char_length(body) between 1 and 5000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.learning_community_comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.learning_community_posts(id) on delete cascade,
  author_id uuid not null references auth.users(id) on delete restrict,
  body text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now()
);

create table if not exists public.live_sessions (
  id uuid primary key default gen_random_uuid(),
  course_id uuid references public.courses(id) on delete set null,
  teacher_id uuid not null references auth.users(id) on delete restrict,
  title text not null check (char_length(title) between 3 and 160),
  description text not null default '',
  starts_at timestamptz not null,
  duration_minutes integer not null default 45 check (duration_minutes between 10 and 240),
  meeting_url text check (meeting_url is null or meeting_url like 'https://%'),
  status text not null default 'scheduled' check (status in ('scheduled','live','completed','cancelled')),
  created_at timestamptz not null default now()
);
create table if not exists public.live_session_participants (
  session_id uuid not null references public.live_sessions(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key(session_id,user_id)
);
create table if not exists public.live_session_messages (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.live_sessions(id) on delete cascade,
  author_id uuid not null references auth.users(id) on delete restrict,
  body text not null check (char_length(body) between 1 and 1500),
  created_at timestamptz not null default now()
);

create table if not exists public.ai_tutor_conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  course_id uuid references public.courses(id) on delete set null,
  title text not null default 'Новый диалог',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.ai_tutor_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.ai_tutor_conversations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('user','assistant')),
  content text not null check (char_length(content) between 1 and 12000),
  created_at timestamptz not null default now()
);

create index if not exists quizzes_course_idx on public.quizzes(course_id, is_published);
create index if not exists quiz_questions_order_idx on public.quiz_questions(quiz_id, sort_order);
create index if not exists quiz_attempts_learner_idx on public.quiz_attempts(learner_id, started_at desc);
create index if not exists certificates_learner_idx on public.course_certificates(learner_id, issued_at desc);
create index if not exists communities_created_idx on public.learning_communities(created_at desc);
create index if not exists community_posts_idx on public.learning_community_posts(community_id, created_at desc);
create index if not exists live_sessions_start_idx on public.live_sessions(starts_at) where status in ('scheduled','live');
create index if not exists ai_conversations_user_idx on public.ai_tutor_conversations(user_id, updated_at desc);
create index if not exists ai_messages_conversation_idx on public.ai_tutor_messages(conversation_id, created_at);
create index if not exists live_messages_session_idx on public.live_session_messages(session_id, created_at);

-- Keep quiz answer keys private: clients may read option labels, never is_correct.
alter table public.quizzes enable row level security;
alter table public.quiz_questions enable row level security;
alter table public.quiz_options enable row level security;
alter table public.quiz_attempts enable row level security;
alter table public.quiz_answers enable row level security;
alter table public.course_certificates enable row level security;
alter table public.learning_communities enable row level security;
alter table public.learning_community_members enable row level security;
alter table public.learning_community_posts enable row level security;
alter table public.learning_community_comments enable row level security;
alter table public.live_sessions enable row level security;
alter table public.live_session_participants enable row level security;
alter table public.live_session_messages enable row level security;
alter table public.ai_tutor_conversations enable row level security;
alter table public.ai_tutor_messages enable row level security;

-- Quizzes: visible to enrolled learners and course authors; authors manage drafts.
drop policy if exists umlivo_quizzes_read on public.quizzes;
create policy umlivo_quizzes_read on public.quizzes for select to authenticated using (
  exists(select 1 from public.courses c where c.id=course_id and (c.author_id=auth.uid() or (c.status='published' and is_published and exists(select 1 from public.course_enrollments e where e.course_id=c.id and e.learner_id=auth.uid() and e.status in ('active','completed')))))
);
drop policy if exists umlivo_quizzes_author_insert on public.quizzes;
create policy umlivo_quizzes_author_insert on public.quizzes for insert to authenticated with check (
  created_by=auth.uid() and exists(select 1 from public.courses c join public.teachers t on t.user_id=c.author_id where c.id=course_id and c.author_id=auth.uid())
);
drop policy if exists umlivo_quizzes_author_update on public.quizzes;
create policy umlivo_quizzes_author_update on public.quizzes for update to authenticated using (
  created_by=auth.uid() and exists(select 1 from public.courses c join public.teachers t on t.user_id=c.author_id where c.id=course_id and c.author_id=auth.uid())
) with check (created_by=auth.uid() and exists(select 1 from public.courses c join public.teachers t on t.user_id=c.author_id where c.id=course_id and c.author_id=auth.uid()));

drop policy if exists umlivo_quiz_questions_read on public.quiz_questions;
create policy umlivo_quiz_questions_read on public.quiz_questions for select to authenticated using (
  exists(select 1 from public.quizzes q join public.courses c on c.id=q.course_id where q.id=quiz_id and (c.author_id=auth.uid() or (q.is_published and c.status='published' and exists(select 1 from public.course_enrollments e where e.course_id=c.id and e.learner_id=auth.uid() and e.status in ('active','completed')))))
);
drop policy if exists umlivo_quiz_questions_author_write on public.quiz_questions;
create policy umlivo_quiz_questions_author_write on public.quiz_questions for all to authenticated using (
  exists(select 1 from public.quizzes q join public.courses c on c.id=q.course_id where q.id=quiz_id and q.created_by=auth.uid() and exists(select 1 from public.teachers t where t.user_id=c.author_id))
) with check (
  exists(select 1 from public.quizzes q join public.courses c on c.id=q.course_id where q.id=quiz_id and q.created_by=auth.uid() and exists(select 1 from public.teachers t where t.user_id=c.author_id))
);

drop policy if exists umlivo_quiz_options_read on public.quiz_options;
create policy umlivo_quiz_options_read on public.quiz_options for select to authenticated using (
  exists(select 1 from public.quiz_questions x join public.quizzes q on q.id=x.quiz_id join public.courses c on c.id=q.course_id where x.id=question_id and (c.author_id=auth.uid() or (q.is_published and c.status='published' and exists(select 1 from public.course_enrollments e where e.course_id=c.id and e.learner_id=auth.uid() and e.status in ('active','completed')))))
);
drop policy if exists umlivo_quiz_options_author_write on public.quiz_options;
create policy umlivo_quiz_options_author_write on public.quiz_options for all to authenticated using (
  exists(select 1 from public.quiz_questions x join public.quizzes q on q.id=x.quiz_id join public.courses c on c.id=q.course_id where x.id=question_id and q.created_by=auth.uid() and exists(select 1 from public.teachers t where t.user_id=c.author_id))
) with check (
  exists(select 1 from public.quiz_questions x join public.quizzes q on q.id=x.quiz_id join public.courses c on c.id=q.course_id where x.id=question_id and q.created_by=auth.uid() and exists(select 1 from public.teachers t where t.user_id=c.author_id))
);

-- Only the learner can see their attempts/answers; course authors can see attempt summaries.
drop policy if exists umlivo_quiz_attempts_read on public.quiz_attempts;
create policy umlivo_quiz_attempts_read on public.quiz_attempts for select to authenticated using (
  learner_id=auth.uid() or exists(select 1 from public.quizzes q join public.courses c on c.id=q.course_id where q.id=quiz_id and c.author_id=auth.uid())
);
drop policy if exists umlivo_quiz_attempts_insert on public.quiz_attempts;
create policy umlivo_quiz_attempts_insert on public.quiz_attempts for insert to authenticated with check (
  learner_id=auth.uid() and exists(select 1 from public.quizzes q join public.courses c on c.id=q.course_id where q.id=quiz_id and q.is_published and c.status='published' and exists(select 1 from public.course_enrollments e where e.course_id=c.id and e.learner_id=auth.uid() and e.status in ('active','completed')))
);
drop policy if exists umlivo_quiz_answers_read on public.quiz_answers;
create policy umlivo_quiz_answers_read on public.quiz_answers for select to authenticated using (
  exists(select 1 from public.quiz_attempts a where a.id=attempt_id and a.learner_id=auth.uid())
);

-- Certificates are private to the learner and course author. Verification uses a minimal RPC below.
drop policy if exists umlivo_certificates_read on public.course_certificates;
create policy umlivo_certificates_read on public.course_certificates for select to authenticated using (
  learner_id=auth.uid() or exists(select 1 from public.courses c where c.id=course_id and c.author_id=auth.uid())
);

-- SECURITY DEFINER membership check prevents circular RLS evaluation between communities and members.
create or replace function public.umlivo_is_community_member(p_community_id uuid)
returns boolean language sql stable security definer set search_path='' as $fn$
 select exists(select 1 from public.learning_community_members m where m.community_id=p_community_id and m.user_id=auth.uid());
$fn$;
revoke all on function public.umlivo_is_community_member(uuid) from public,anon;
grant execute on function public.umlivo_is_community_member(uuid) to authenticated;

-- Communities are discoverable when public; only members can post/comment.
drop policy if exists umlivo_communities_read on public.learning_communities;
create policy umlivo_communities_read on public.learning_communities for select to authenticated using (
  is_public or owner_id=auth.uid() or public.umlivo_is_community_member(id)
);
drop policy if exists umlivo_communities_create on public.learning_communities;
create policy umlivo_communities_create on public.learning_communities for insert to authenticated with check(owner_id=auth.uid());
drop policy if exists umlivo_communities_owner_update on public.learning_communities;
create policy umlivo_communities_owner_update on public.learning_communities for update to authenticated using(owner_id=auth.uid()) with check(owner_id=auth.uid());
drop policy if exists umlivo_community_members_read on public.learning_community_members;
create policy umlivo_community_members_read on public.learning_community_members for select to authenticated using (
  user_id=auth.uid()
);
drop policy if exists umlivo_community_posts_read on public.learning_community_posts;
create policy umlivo_community_posts_read on public.learning_community_posts for select to authenticated using (
  exists(select 1 from public.learning_communities c where c.id=community_id and (c.is_public or public.umlivo_is_community_member(c.id)))
);
drop policy if exists umlivo_community_posts_insert on public.learning_community_posts;
create policy umlivo_community_posts_insert on public.learning_community_posts for insert to authenticated with check (
  author_id=auth.uid() and public.umlivo_is_community_member(learning_community_posts.community_id)
);
drop policy if exists umlivo_community_comments_read on public.learning_community_comments;
create policy umlivo_community_comments_read on public.learning_community_comments for select to authenticated using (
  exists(select 1 from public.learning_community_posts p join public.learning_communities c on c.id=p.community_id where p.id=post_id and (c.is_public or public.umlivo_is_community_member(c.id)))
);
drop policy if exists umlivo_community_comments_insert on public.learning_community_comments;
create policy umlivo_community_comments_insert on public.learning_community_comments for insert to authenticated with check (
  author_id=auth.uid() and exists(select 1 from public.learning_community_posts p where p.id=post_id and public.umlivo_is_community_member(p.community_id))
);

-- Live session schedules are visible to authenticated users; joining/chatting requires enrollment.
drop policy if exists umlivo_live_sessions_read on public.live_sessions;
create policy umlivo_live_sessions_read on public.live_sessions for select to authenticated using(status<>'cancelled' or teacher_id=auth.uid());
drop policy if exists umlivo_live_sessions_teacher_insert on public.live_sessions;
create policy umlivo_live_sessions_teacher_insert on public.live_sessions for insert to authenticated with check(
  teacher_id=auth.uid() and exists(select 1 from public.teachers t where t.user_id=auth.uid())
);
drop policy if exists umlivo_live_sessions_teacher_update on public.live_sessions;
create policy umlivo_live_sessions_teacher_update on public.live_sessions for update to authenticated using(teacher_id=auth.uid() and exists(select 1 from public.teachers t where t.user_id=auth.uid())) with check(teacher_id=auth.uid() and exists(select 1 from public.teachers t where t.user_id=auth.uid()));
drop policy if exists umlivo_live_participants_read on public.live_session_participants;
create policy umlivo_live_participants_read on public.live_session_participants for select to authenticated using(user_id=auth.uid() or exists(select 1 from public.live_sessions s where s.id=session_id and s.teacher_id=auth.uid()));
drop policy if exists umlivo_live_messages_read on public.live_session_messages;
create policy umlivo_live_messages_read on public.live_session_messages for select to authenticated using(exists(select 1 from public.live_session_participants p where p.session_id=live_session_messages.session_id and p.user_id=auth.uid()));
drop policy if exists umlivo_live_messages_insert on public.live_session_messages;
create policy umlivo_live_messages_insert on public.live_session_messages for insert to authenticated with check(author_id=auth.uid() and exists(select 1 from public.live_session_participants p where p.session_id=live_session_messages.session_id and p.user_id=auth.uid()));

-- AI history is private. The Edge Function is the only place that holds provider credentials.
drop policy if exists umlivo_ai_conversations_read on public.ai_tutor_conversations;
create policy umlivo_ai_conversations_read on public.ai_tutor_conversations for select to authenticated using(user_id=auth.uid());
drop policy if exists umlivo_ai_conversations_insert on public.ai_tutor_conversations;
create policy umlivo_ai_conversations_insert on public.ai_tutor_conversations for insert to authenticated with check(
  user_id=auth.uid() and (
    course_id is null or exists(
      select 1 from public.courses c
      where c.id=course_id and c.status='published'
        and (
          c.author_id=auth.uid() or exists(
            select 1 from public.course_enrollments e
            where e.course_id=c.id and e.learner_id=auth.uid() and e.status in ('active','completed')
          )
        )
    )
  )
);
drop policy if exists umlivo_ai_messages_read on public.ai_tutor_messages;
create policy umlivo_ai_messages_read on public.ai_tutor_messages for select to authenticated using(user_id=auth.uid());

-- Limit grants and hide quiz answer keys from browser queries.
revoke all on public.quizzes, public.quiz_questions, public.quiz_options, public.quiz_attempts, public.quiz_answers,
 public.course_certificates, public.learning_communities, public.learning_community_members,
 public.learning_community_posts, public.learning_community_comments, public.live_sessions,
 public.live_session_participants, public.live_session_messages, public.ai_tutor_conversations,
 public.ai_tutor_messages from anon, authenticated;
grant select on public.quizzes to authenticated;
grant insert (course_id,title,description,passing_score,is_published,created_by), update (title,description,passing_score,is_published) on public.quizzes to authenticated;
grant select, insert, update, delete on public.quiz_questions to authenticated;
grant select (id,question_id,label,sort_order), insert (question_id,label,is_correct,sort_order), update (label,is_correct,sort_order), delete on public.quiz_options to authenticated;
grant select on public.quiz_attempts to authenticated;
grant insert (quiz_id, learner_id) on public.quiz_attempts to authenticated;
grant select on public.quiz_answers, public.course_certificates to authenticated;
grant select, insert, update on public.learning_communities to authenticated;
grant select on public.learning_community_members to authenticated;
grant select, insert on public.learning_community_posts, public.learning_community_comments to authenticated;
grant select (id,course_id,teacher_id,title,description,starts_at,duration_minutes,status,created_at), insert, update on public.live_sessions to authenticated;
grant select on public.live_session_participants to authenticated;
grant select, insert on public.live_session_messages to authenticated;
grant select, insert on public.ai_tutor_conversations, public.ai_tutor_messages to authenticated;

-- Mark the enrollment complete once every lesson in the course is completed.
create or replace function public.umlivo_complete_course_lesson(p_lesson_id uuid)
returns uuid language plpgsql security definer set search_path='' as $fn$
declare v_learner uuid:=auth.uid(); v_course_id uuid; v_progress_id uuid;
begin
 if v_learner is null then raise exception 'Необходимо войти в аккаунт'; end if;
 select c.id into v_course_id from public.course_lessons l
 join public.course_modules m on m.id=l.module_id join public.courses c on c.id=m.course_id
 where l.id=p_lesson_id and c.status='published';
 if v_course_id is null then raise exception 'Урок не найден или курс не опубликован'; end if;
 if not exists(select 1 from public.course_enrollments e where e.course_id=v_course_id and e.learner_id=v_learner and e.status in ('active','completed')) then
   raise exception 'Сначала запишитесь на курс';
 end if;
 insert into public.course_lesson_progress(lesson_id,learner_id) values(p_lesson_id,v_learner)
 on conflict(lesson_id,learner_id) do nothing returning id into v_progress_id;
 if v_progress_id is null then select p.id into v_progress_id from public.course_lesson_progress p where p.lesson_id=p_lesson_id and p.learner_id=v_learner; end if;
 if not exists(
   select 1 from public.course_lessons l join public.course_modules m on m.id=l.module_id
   where m.course_id=v_course_id and not exists(select 1 from public.course_lesson_progress p where p.lesson_id=l.id and p.learner_id=v_learner)
 ) then
   update public.course_enrollments set status='completed',completed_at=coalesce(completed_at,now())
   where course_id=v_course_id and learner_id=v_learner and status='active';
 end if;
 return v_progress_id;
end;$fn$;
revoke all on function public.umlivo_complete_course_lesson(uuid) from public,anon;
grant execute on function public.umlivo_complete_course_lesson(uuid) to authenticated;

-- Require at least one complete learning unit before course moderation.
create or replace function public.umlivo_submit_course_for_review(p_course_id uuid)
returns void language plpgsql security definer set search_path='' as $fn$
begin
 if auth.uid() is null then raise exception 'Необходимо войти в аккаунт'; end if;
 if not exists(select 1 from public.teachers t where t.user_id=auth.uid()) then raise exception 'Отправлять курсы могут только одобренные преподаватели'; end if;
 if not exists(
   select 1 from public.courses c join public.course_modules m on m.course_id=c.id
   join public.course_lessons l on l.module_id=m.id
   where c.id=p_course_id and c.author_id=auth.uid() and c.status in ('draft','rejected')
 ) then raise exception 'Добавь хотя бы один раздел и один урок перед отправкой'; end if;
 update public.courses set status='pending_review',updated_at=now()
 where id=p_course_id and author_id=auth.uid() and status in ('draft','rejected');
 if not found then raise exception 'Курс не найден или сейчас его нельзя отправить на проверку'; end if;
end;$fn$;
revoke all on function public.umlivo_submit_course_for_review(uuid) from public,anon;
grant execute on function public.umlivo_submit_course_for_review(uuid) to authenticated;

-- Owner membership and course completion certificates are created only by server-side functions.
create or replace function public.umlivo_create_community(p_name text,p_description text default '',p_category text default 'Общее')
returns uuid language plpgsql security definer set search_path='' as $fn$
declare v_id uuid;
begin
 if auth.uid() is null then raise exception 'Необходимо войти'; end if;
 insert into public.learning_communities(name,description,category,owner_id) values(trim(p_name),coalesce(p_description,''),coalesce(p_category,'Общее'),auth.uid()) returning id into v_id;
 insert into public.learning_community_members(community_id,user_id,role) values(v_id,auth.uid(),'owner');
 return v_id;
end;$fn$;
create or replace function public.umlivo_join_community(p_community_id uuid)
returns void language plpgsql security definer set search_path='' as $fn$
begin
 if auth.uid() is null then raise exception 'Необходимо войти'; end if;
 if not exists(select 1 from public.learning_communities c where c.id=p_community_id and c.is_public) then raise exception 'Сообщество недоступно'; end if;
 insert into public.learning_community_members(community_id,user_id) values(p_community_id,auth.uid()) on conflict do nothing;
end;$fn$;
create or replace function public.umlivo_get_live_meeting_url(p_session_id uuid)
returns text language plpgsql security definer set search_path='' as $fn$
declare v_url text;
begin
 if auth.uid() is null then raise exception 'Необходимо войти'; end if;
 select s.meeting_url into v_url from public.live_sessions s where s.id=p_session_id and (s.teacher_id=auth.uid() or exists(select 1 from public.live_session_participants p where p.session_id=s.id and p.user_id=auth.uid()));
 if not found then raise exception 'Сначала зарегистрируйся на занятие'; end if;
 return v_url;
end;$fn$;

create or replace function public.umlivo_join_live_session(p_session_id uuid)
returns void language plpgsql security definer set search_path='' as $fn$
declare v_course uuid; v_teacher uuid;
begin
 if auth.uid() is null then raise exception 'Необходимо войти'; end if;
 select course_id,teacher_id into v_course,v_teacher from public.live_sessions where id=p_session_id and status in ('scheduled','live');
 if not found then raise exception 'Занятие недоступно'; end if;
 if v_teacher<>auth.uid() and v_course is not null and not exists(select 1 from public.course_enrollments e where e.course_id=v_course and e.learner_id=auth.uid() and e.status in ('active','completed')) then raise exception 'Для участия нужна запись на курс'; end if;
 insert into public.live_session_participants(session_id,user_id) values(p_session_id,auth.uid()) on conflict do nothing;
end;$fn$;
create or replace function public.umlivo_issue_course_certificate(p_course_id uuid)
returns text language plpgsql security definer set search_path='' as $fn$
declare v_code text; v_total integer; v_done integer; v_quiz_count integer; v_passed integer;
begin
 if auth.uid() is null then raise exception 'Необходимо войти'; end if;
 if not exists(select 1 from public.course_enrollments e where e.course_id=p_course_id and e.learner_id=auth.uid() and e.status in ('active','completed')) then raise exception 'Нет активной записи на курс'; end if;
 select count(*) into v_total from public.course_lessons l join public.course_modules m on m.id=l.module_id where m.course_id=p_course_id;
 select count(*) into v_done from public.course_lesson_progress p join public.course_lessons l on l.id=p.lesson_id join public.course_modules m on m.id=l.module_id where m.course_id=p_course_id and p.learner_id=auth.uid();
 if v_total=0 or v_done<v_total then raise exception 'Сначала завершите все уроки курса'; end if;
 select count(*) into v_quiz_count from public.quizzes q where q.course_id=p_course_id and q.is_published;
 select count(distinct q.id) into v_passed from public.quiz_attempts a join public.quizzes q on q.id=a.quiz_id where q.course_id=p_course_id and q.is_published and a.learner_id=auth.uid() and a.passed=true;
 if v_quiz_count>0 and v_passed<v_quiz_count then raise exception 'Сначала успешно пройдите все тесты курса'; end if;
 insert into public.course_certificates(course_id,learner_id) values(p_course_id,auth.uid()) on conflict(course_id,learner_id) do update set revoked_at=null returning certificate_code into v_code;
 return v_code;
end;$fn$;
create or replace function public.umlivo_verify_certificate(p_code text)
returns table(is_valid boolean,course_title text,issued_at timestamptz)
language sql security definer set search_path='' as $fn$
 select (c.revoked_at is null),co.title,c.issued_at from public.course_certificates c join public.courses co on co.id=c.course_id where c.certificate_code=p_code limit 1;
$fn$;
create or replace function public.umlivo_submit_quiz_attempt(p_attempt_id uuid,p_answers jsonb)
returns table(score_percent integer,passed boolean)
language plpgsql security definer set search_path='' as $fn$
declare v_quiz uuid; v_total integer; v_question_count integer; v_earned integer; v_pass integer; v_score integer;
begin
 select a.quiz_id into v_quiz from public.quiz_attempts a where a.id=p_attempt_id and a.learner_id=auth.uid() and a.submitted_at is null for update;
 if v_quiz is null then raise exception 'Попытка не найдена или уже отправлена'; end if;
 if jsonb_typeof(p_answers)<>'array' then raise exception 'Неверный формат ответов'; end if;
 select q.passing_score into v_pass from public.quizzes q where q.id=v_quiz and q.is_published;
 if v_pass is null then raise exception 'Тест не опубликован'; end if;
 select count(*),coalesce(sum(x.points),0) into v_question_count,v_total from public.quiz_questions x where x.quiz_id=v_quiz;
 if v_total=0 or v_question_count=0 then raise exception 'В тесте пока нет вопросов'; end if;
 if jsonb_array_length(p_answers)<>v_question_count then raise exception 'Ответь на каждый вопрос'; end if;
 if (select count(distinct (a->>'question_id')::uuid) from jsonb_array_elements(p_answers) a)<>v_question_count then raise exception 'Каждый вопрос должен иметь ровно один ответ'; end if;
 if exists(
   select 1 from jsonb_array_elements(p_answers) a
   where not exists(select 1 from public.quiz_questions x where x.id=(a->>'question_id')::uuid and x.quiz_id=v_quiz)
      or not exists(select 1 from public.quiz_options o where o.id=(a->>'option_id')::uuid and o.question_id=(a->>'question_id')::uuid)
 ) then raise exception 'В ответах обнаружены недопустимые варианты'; end if;
 insert into public.quiz_answers(attempt_id,question_id,selected_option_id,is_correct)
 select p_attempt_id,(a->>'question_id')::uuid,(a->>'option_id')::uuid,
   exists(select 1 from public.quiz_options o where o.id=(a->>'option_id')::uuid and o.question_id=(a->>'question_id')::uuid and o.is_correct)
 from jsonb_array_elements(p_answers) a
 on conflict(attempt_id,question_id) do update set selected_option_id=excluded.selected_option_id,is_correct=excluded.is_correct;
 select coalesce(sum(x.points),0) into v_earned from public.quiz_answers a join public.quiz_questions x on x.id=a.question_id where a.attempt_id=p_attempt_id and a.is_correct;
 v_score=round((v_earned::numeric/greatest(v_total,1))*100)::integer;
 update public.quiz_attempts set submitted_at=now(),score_percent=v_score,passed=(v_score>=v_pass) where id=p_attempt_id;
 return query select v_score,(v_score>=v_pass);
end;$fn$;

revoke all on function public.umlivo_create_community(text,text,text) from public,anon;
revoke all on function public.umlivo_join_community(uuid) from public,anon;
revoke all on function public.umlivo_join_live_session(uuid) from public,anon;
revoke all on function public.umlivo_get_live_meeting_url(uuid) from public,anon;
revoke all on function public.umlivo_issue_course_certificate(uuid) from public,anon;
revoke all on function public.umlivo_verify_certificate(text) from public,anon;
revoke all on function public.umlivo_submit_quiz_attempt(uuid,jsonb) from public,anon;
grant execute on function public.umlivo_create_community(text,text,text), public.umlivo_join_community(uuid), public.umlivo_join_live_session(uuid), public.umlivo_get_live_meeting_url(uuid), public.umlivo_issue_course_certificate(uuid), public.umlivo_verify_certificate(text), public.umlivo_submit_quiz_attempt(uuid,jsonb) to authenticated;
grant execute on function public.umlivo_verify_certificate(text) to anon;

notify pgrst, 'reload schema';
commit;
