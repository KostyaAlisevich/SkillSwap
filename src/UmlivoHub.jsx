import React, { useEffect, useMemo, useState } from "react";
import { supabase } from "./lib/supabase.js";
import { Bell, BookOpen, CalendarDays, GraduationCap, Search, Star, Check, X, Send, ShieldAlert, UserPlus, Clock3, Award, RefreshCw } from "lucide-react";

const dateLabel = value => value ? new Date(value).toLocaleString("ru-RU", { dateStyle:"medium", timeStyle:"short" }) : "—";
const errorText = error => error?.message || "Не удалось выполнить действие.";
const dateKey = value => { const d=new Date(value); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`; };

export default function UmlivoHub({ userId, isFounder, teacherApproved, initialTab = "teachers", onToast, onBalanceChanged }) {
  const [tab,setTab]=useState("teachers");
  useEffect(()=>{ if(initialTab) setTab(initialTab); },[initialTab]);
  const [teachers,setTeachers]=useState([]);
  const [people,setPeople]=useState([]);
  const [followedIds,setFollowedIds]=useState([]);
  const [blockedIds,setBlockedIds]=useState([]);
  const [applications,setApplications]=useState([]);
  const [myApplication,setMyApplication]=useState(null);
  const [reviewedLessonIds,setReviewedLessonIds]=useState([]);
  const [lessons,setLessons]=useState([]);
  const [notifications,setNotifications]=useState([]);
  const [resources,setResources]=useState([]);
  const [query,setQuery]=useState("");
  const [selectedTeacher,setSelectedTeacher]=useState(null);
  const [busy,setBusy]=useState(false);
  const [application,setApplication]=useState({first_name:"",last_name:"",age:"",specialty:"",about:"",strengths:"",experience:"",sample_lesson:"",contact_email:""});
  const [lessonForm,setLessonForm]=useState({first_name:"",last_name:"",email:"",learning_goal:""});
  const [scheduleDrafts,setScheduleDrafts]=useState({});
  const [reviewing,setReviewing]=useState(null);
  const [reviewRating,setReviewRating]=useState(5);
  const [reviewComment,setReviewComment]=useState("");
  const [chatLesson,setChatLesson]=useState(null);
  const [lessonMessages,setLessonMessages]=useState([]);
  const [lessonMessageDraft,setLessonMessageDraft]=useState("");
  const [chatLoading,setChatLoading]=useState(false);
  const [academyForm,setAcademyForm]=useState({title:"",description:"",category:"Общее",resource_url:""});
  const [reportForm,setReportForm]=useState({reported_user_id:"",reason:""});
  const [rejectReasons,setRejectReasons]=useState({});
  const [assignments,setAssignments]=useState([]);
  const [rescheduleRequests,setRescheduleRequests]=useState([]);
  const [assignmentDrafts,setAssignmentDrafts]=useState({});
  const [submissionDrafts,setSubmissionDrafts]=useState({});
  const [gradingDrafts,setGradingDrafts]=useState({});
  const [rescheduleDrafts,setRescheduleDrafts]=useState({});
  const [expandedAssignments,setExpandedAssignments]=useState({});
  const [teacherProfile,setTeacherProfile]=useState(null);
  const [teacherProfileReviews,setTeacherProfileReviews]=useState([]);
  const [teacherProfileExtra,setTeacherProfileExtra]=useState(null);
  const [teacherProfileLoading,setTeacherProfileLoading]=useState(false);
  const [lessonNotes,setLessonNotes]=useState([]);
  const [noteDrafts,setNoteDrafts]=useState({});
  const [selectedCalendarDay,setSelectedCalendarDay]=useState(dateKey(new Date()));
  const [calendarWeekOffset,setCalendarWeekOffset]=useState(0);

  const load=async()=>{
    setBusy(true);
    const jobs=[
      supabase.rpc("umlivo_teacher_directory"),
      supabase.from("teacher_applications").select("*").eq("user_id",userId).order("created_at",{ascending:false}).limit(1),
      supabase.from("teacher_lessons").select("*").or("teacher_id.eq."+userId+",learner_id.eq."+userId).order("starts_at",{ascending:true}),
      supabase.from("teacher_lesson_reviews").select("lesson_id").eq("learner_id",userId),
      supabase.from("notifications").select("*").eq("user_id",userId).order("created_at",{ascending:false}).limit(40),
      supabase.from("academy_resources").select("*").eq("is_published",true).order("created_at",{ascending:false}),
      supabase.from("profiles").select("user_id,display_name,skills_offered,avatar_url,level,xp").eq("profile_public",true).limit(100),
      supabase.from("user_follows").select("followed_id").eq("follower_id",userId),
      supabase.from("user_blocks").select("blocked_id").eq("blocker_id",userId)
    ];
    if(isFounder)jobs.push(supabase.from("teacher_applications").select("*").eq("status","pending").order("created_at",{ascending:true}));
    const results=await Promise.all(jobs);
    const [directory,ownApp,lessonRows,learnerReviews,notes,academy,profiles,follows,blocks,founderApps]=results;
    const failed=results.find(x=>x.error);
    if(failed)onToast?.("Не удалось загрузить раздел: "+errorText(failed.error));
    setTeachers(directory.data||[]);
    setMyApplication(ownApp.data?.[0]||null);
    setLessons(lessonRows.data||[]);
    setReviewedLessonIds((learnerReviews.data||[]).map(r=>r.lesson_id));
    setNotifications(notes.data||[]);
    const lessonIds=(lessonRows.data||[]).map(l=>l.id);
    if(lessonIds.length){
      const [assignmentRows,rescheduleRows,noteRows]=await Promise.all([
        supabase.from("teacher_lesson_assignments").select("*").in("lesson_id",lessonIds).order("created_at",{ascending:false}),
        supabase.from("teacher_lesson_reschedule_requests").select("*").in("lesson_id",lessonIds).order("created_at",{ascending:false}),
        supabase.from("teacher_lesson_notes").select("*").in("lesson_id",lessonIds).eq("author_id",userId)
      ]);
      const assignmentData=assignmentRows.data||[];
      setAssignments(assignmentData);
      setRescheduleRequests(rescheduleRows.data||[]);
      setLessonNotes(noteRows.data||[]);
      setNoteDrafts(Object.fromEntries((noteRows.data||[]).map(n=>[n.lesson_id,n.body])));
      const assignmentIds=assignmentData.map(a=>a.id);
      if(assignmentIds.length){
        const {data:submissionRows}=await supabase.from("teacher_lesson_submissions").select("*").in("assignment_id",assignmentIds);
        setAssignments(assignmentData.map(a=>({...a,submission:(submissionRows||[]).find(s=>s.assignment_id===a.id)||null})));
      }
    } else { setAssignments([]); setRescheduleRequests([]); setLessonNotes([]); setNoteDrafts({}); }
    setResources(academy.data||[]);
    setPeople(profiles.data||[]);
    setFollowedIds((follows.data||[]).map(x=>x.followed_id));
    setBlockedIds((blocks.data||[]).map(x=>x.blocked_id));
    if(isFounder)setApplications(founderApps?.data||[]);
    setBusy(false);
  };
  useEffect(()=>{load()},[userId,isFounder]);
  useEffect(()=>{
    const channel=supabase.channel("umlivo-hub-"+userId)
      .on("postgres_changes",{event:"INSERT",schema:"public",table:"notifications",filter:"user_id=eq."+userId},payload=>{
        setNotifications(old=>[payload.new,...old.filter(n=>n.id!==payload.new.id)]);
      })
      .on("postgres_changes",{event:"UPDATE",schema:"public",table:"teacher_lessons"},()=>load())
      .on("postgres_changes",{event:"INSERT",schema:"public",table:"teacher_lesson_reschedule_requests"},()=>load())
      .on("postgres_changes",{event:"UPDATE",schema:"public",table:"teacher_lesson_reschedule_requests"},()=>load())
      .on("postgres_changes",{event:"INSERT",schema:"public",table:"teacher_lesson_assignments"},()=>load())
      .on("postgres_changes",{event:"INSERT",schema:"public",table:"teacher_lesson_submissions"},()=>load())
      .on("postgres_changes",{event:"UPDATE",schema:"public",table:"teacher_lesson_submissions"},()=>load())
      .on("postgres_changes",{event:"INSERT",schema:"public",table:"teacher_lesson_notes",filter:"author_id=eq."+userId},()=>load())
      .on("postgres_changes",{event:"UPDATE",schema:"public",table:"teacher_lesson_notes",filter:"author_id=eq."+userId},()=>load())
      .on("postgres_changes",{event:"INSERT",schema:"public",table:"teacher_lesson_reviews"},()=>load())
      .on("postgres_changes",{event:"INSERT",schema:"public",table:"request_reviews",filter:"recipient_id=eq."+userId},()=>load())
      .subscribe();
    return()=>{supabase.removeChannel(channel)};
  },[userId,isFounder]);

  useEffect(()=>{
    if(!chatLesson?.id)return;
    let active=true;
    const loadMessages=async()=>{
      setChatLoading(true);
      const {data,error}=await supabase.from("teacher_lesson_messages").select("*").eq("lesson_id",chatLesson.id).order("created_at",{ascending:true});
      if(!active)return;
      if(error)onToast?.("Не удалось загрузить переписку: "+errorText(error));
      setLessonMessages(data||[]);setChatLoading(false);
    };
    loadMessages();
    const channel=supabase.channel("teacher-lesson-chat-"+chatLesson.id)
      .on("postgres_changes",{event:"INSERT",schema:"public",table:"teacher_lesson_messages",filter:"lesson_id=eq."+chatLesson.id},payload=>setLessonMessages(old=>old.some(m=>m.id===payload.new.id)?old:[...old,payload.new]))
      .subscribe();
    return()=>{active=false;supabase.removeChannel(channel)};
  },[chatLesson?.id]);
  const openTeacherProfile=async teacher=>{
    setTeacherProfile(teacher);setTeacherProfileReviews([]);setTeacherProfileExtra(null);setTeacherProfileLoading(true);
    const [reviewsResult,profileResult]=await Promise.all([
      supabase.from("teacher_lesson_reviews").select("rating,comment,created_at,learner_id").eq("teacher_id",teacher.user_id).order("created_at",{ascending:false}).limit(20),
      supabase.rpc("umlivo_public_teacher_profile",{p_teacher_id:teacher.user_id})
    ]);
    if(reviewsResult.error)onToast?.("Не удалось загрузить отзывы: "+errorText(reviewsResult.error));
    if(profileResult.error)onToast?.("Не удалось загрузить профиль: "+errorText(profileResult.error));
    setTeacherProfileReviews(reviewsResult.data||[]);setTeacherProfileExtra(profileResult.data?.[0]||null);setTeacherProfileLoading(false);
  };
  const openLessonChat=async lesson=>{
    if(lesson.status!=="confirmed"&&lesson.status!=="completed")return onToast?.("Чат доступен после подтверждения занятия.");
    const otherId=lesson.teacher_id===userId?lesson.learner_id:lesson.teacher_id;
    const {data:profile}=await supabase.from("profiles").select("display_name").eq("user_id",otherId).maybeSingle();
    setLessonMessages([]);setLessonMessageDraft("");setChatLesson({...lesson,otherName:profile?.display_name||"Участник"});
  };
  const sendLessonMessage=async e=>{
    e.preventDefault();const body=lessonMessageDraft.trim();if(!body||!chatLesson)return;
    setChatLoading(true);
    const {data,error}=await supabase.from("teacher_lesson_messages").insert({lesson_id:chatLesson.id,sender_id:userId,body}).select("*").single();
    setChatLoading(false);
    if(error)return onToast?.("Не удалось отправить сообщение: "+errorText(error));
    setLessonMessages(old=>old.some(m=>m.id===data.id)?old:[...old,data]);setLessonMessageDraft("");
  };

  const filteredTeachers=useMemo(()=>teachers.filter(t=>t.user_id!==userId&&!blockedIds.includes(t.user_id)&&[t.display_name,t.specialty,t.about].join(" ").toLowerCase().includes(query.toLowerCase())),[teachers,query,blockedIds,userId]);
  const filteredPeople=useMemo(()=>people.filter(p=>p.user_id!==userId&&!blockedIds.includes(p.user_id)&&((p.skills_offered||[]).join(" ").toLowerCase().includes(query.toLowerCase())||p.display_name.toLowerCase().includes(query.toLowerCase()))),[people,query,blockedIds,userId]);
  const toggleFollow=async id=>{const next=!followedIds.includes(id);const {error}=await supabase.rpc("umlivo_follow_user",{p_target:id,p_follow:next});if(error)return onToast?.(errorText(error));setFollowedIds(old=>next?[...old,id]:old.filter(x=>x!==id));};
  const canApply=myApplication?.status!=="pending"&&myApplication?.status!=="approved";

  const submitApplication=async e=>{
    e.preventDefault();
    if(Number(application.age)<18)return onToast?.("Подать заявку могут только пользователи от 18 лет.");
    setBusy(true);
    const {error}=await supabase.rpc("umlivo_apply_teacher_v2",{
      p_first_name:application.first_name,p_last_name:application.last_name,p_age:Number(application.age),
      p_specialty:application.specialty,p_about:application.about,p_strengths:application.strengths,
      p_experience:application.experience,p_sample_lesson:application.sample_lesson,p_contact_email:application.contact_email
    });
    setBusy(false);
    if(error)return onToast?.(errorText(error));
    onToast?.("Заявка отправлена основателю Umlivo.");
    await load();
  };
  const decideApplication=async(app,approve)=>{
    setBusy(true);
    const {error}=await supabase.rpc("umlivo_founder_decide_teacher",{
      p_application_id:app.id,p_approve:approve,p_reason:rejectReasons[app.id]||""
    });
    setBusy(false);
    if(error)return onToast?.(errorText(error));
    onToast?.(approve?"Заявка одобрена. Статус «Учитель» выдан.":"Заявка отклонена.");
    await load();
  };
  const scheduleLesson=async e=>{
    e.preventDefault();if(!selectedTeacher)return;
    setBusy(true);
    const {error}=await supabase.rpc("umlivo_request_teacher_lesson",{
      p_teacher_id:selectedTeacher.user_id,p_first_name:lessonForm.first_name,p_last_name:lessonForm.last_name,
      p_email:lessonForm.email,p_learning_goal:lessonForm.learning_goal
    });
    setBusy(false);if(error)return onToast?.(errorText(error));
    setSelectedTeacher(null);setLessonForm({first_name:"",last_name:"",email:"",learning_goal:""});
    onToast?.("Заявка отправлена учителю. Он свяжется с тобой через Umlivo.");
    await load();
  };
  const decideLesson=async(lesson,approve)=>{
    const draft=scheduleDrafts[lesson.id]||{starts_at:"",duration_minutes:30};
    if(approve&&!draft.starts_at)return onToast?.("Сначала укажи дату и время занятия.");
    setBusy(true);
    const {error}=await supabase.rpc("umlivo_teacher_decide_lesson",{
      p_lesson_id:lesson.id,p_approve:approve,
      p_starts_at:approve?new Date(draft.starts_at).toISOString():null,
      p_duration:approve?Number(draft.duration_minutes):30
    });
    setBusy(false);if(error)return onToast?.(errorText(error));
    onToast?.(approve?"Заявка одобрена, расписание отправлено ученику.":"Заявка отклонена.");
    await load();
  };
  const updateLesson=async(lesson,status)=>{
    setBusy(true);
    const reason=status==="cancelled"?(window.prompt("Причина отмены (необязательно):","")||""):"";
    const {error}=await supabase.rpc("umlivo_update_teacher_lesson",{p_lesson_id:lesson.id,p_status:status,p_reason:reason});
    setBusy(false);
    if(error)return onToast?.(errorText(error));
    onToast?.("Статус занятия обновлён.");
    await load();
  };
  const saveLessonNote=async lesson=>{
    setBusy(true);
    const {error}=await supabase.rpc("umlivo_save_teacher_lesson_note",{p_lesson_id:lesson.id,p_note:noteDrafts[lesson.id]||""});
    setBusy(false);if(error)return onToast?.(errorText(error));
    onToast?.("Личная заметка сохранена.");
  };
  const createAssignment=async(lesson)=>{
    const draft=assignmentDrafts[lesson.id]||{};
    if(!draft.title?.trim())return onToast?.("Укажи название задания.");
    setBusy(true);
    const {error}=await supabase.rpc("umlivo_create_lesson_assignment",{p_lesson_id:lesson.id,p_title:draft.title,p_description:draft.description||"",p_due_at:draft.due_at?new Date(draft.due_at).toISOString():null});
    setBusy(false);if(error)return onToast?.(errorText(error));
    setAssignmentDrafts(v=>({...v,[lesson.id]:{title:"",description:"",due_at:""}}));
    onToast?.("Домашнее задание отправлено ученику.");await load();
  };
  const submitAssignment=async assignment=>{
    const body=submissionDrafts[assignment.id]?.trim();
    if(!body)return onToast?.("Добавь ответ или ссылку на выполненную работу.");
    setBusy(true);
    const {error}=await supabase.rpc("umlivo_submit_lesson_assignment",{p_assignment_id:assignment.id,p_submission_text:body});
    setBusy(false);if(error)return onToast?.(errorText(error));
    onToast?.("Работа отправлена учителю.");await load();
  };
  const reviewAssignment=async assignment=>{
    const draft=gradingDrafts[assignment.id]||{};
    setBusy(true);
    const {error}=await supabase.rpc("umlivo_review_lesson_assignment",{p_assignment_id:assignment.id,p_grade:draft.grade||"",p_feedback:draft.feedback||"",p_return:Boolean(draft.returned)});
    setBusy(false);if(error)return onToast?.(errorText(error));
    onToast?.("Проверка сохранена, ученик получил уведомление.");await load();
  };
  const requestReschedule=async lesson=>{
    const draft=rescheduleDrafts[lesson.id]||{};
    if(!draft.starts_at)return onToast?.("Выбери новое время.");
    setBusy(true);
    const {error}=await supabase.rpc("umlivo_request_lesson_reschedule",{p_lesson_id:lesson.id,p_proposed_start:new Date(draft.starts_at).toISOString(),p_duration:Number(draft.duration_minutes||lesson.duration_minutes||30),p_reason:draft.reason||""});
    setBusy(false);if(error)return onToast?.(errorText(error));
    onToast?.("Предложение о переносе отправлено второй стороне.");await load();
  };
  const decideReschedule=async(request,approve)=>{
    setBusy(true);
    const {error}=await supabase.rpc("umlivo_decide_lesson_reschedule",{p_request_id:request.id,p_approve:approve});
    setBusy(false);if(error)return onToast?.(errorText(error));
    onToast?.(approve?"Новое время подтверждено.":"Предложение о переносе отклонено.");await load();
  };
  const submitReview=async e=>{
    e.preventDefault();
    setBusy(true);
    const {error}=await supabase.rpc("umlivo_review_teacher_lesson",{p_lesson_id:reviewing.id,p_rating:reviewRating,p_comment:reviewComment});
    setBusy(false);
    if(error)return onToast?.(errorText(error));
    setReviewing(null);setReviewComment("");
    onToast?.(reviewRating>=4?"Отзыв сохранён. Учителю начислено 15 Time Coins.":"Спасибо за честную оценку.");
    onBalanceChanged?.();await load();
  };
  const markAllRead=async()=>{
    const unreadRows=notifications.filter(n=>!n.is_read);
    if(!unreadRows.length)return;
    setBusy(true);
    const results=await Promise.all(unreadRows.map(n=>supabase.rpc("umlivo_mark_notification_read",{p_notification:n.id})));
    setBusy(false);
    const failed=results.find(r=>r.error);
    if(failed)return onToast?.(errorText(failed.error));
    setNotifications(old=>old.map(n=>({...n,is_read:true})));
  };
  const markRead=async note=>{
    const {error}=await supabase.rpc("umlivo_mark_notification_read",{p_notification:note.id});
    if(error)return onToast?.(errorText(error));
    setNotifications(old=>old.map(n=>n.id===note.id?{...n,is_read:true}:n));
  };
  const publishResource=async e=>{
    e.preventDefault();setBusy(true);
    const {error}=await supabase.from("academy_resources").insert({...academyForm,author_id:userId,is_published:true});
    setBusy(false);
    if(error)return onToast?.(errorText(error));
    setAcademyForm({title:"",description:"",category:"Общее",resource_url:""});
    onToast?.("Материал опубликован в разделе «Материалы».");await load();
  };
  const reportUser=async e=>{
    e.preventDefault();setBusy(true);
    const {error}=await supabase.rpc("umlivo_create_report",{p_reported_user:reportForm.reported_user_id,p_request:null,p_reason:reportForm.reason});
    setBusy(false);
    if(error)return onToast?.(errorText(error));
    setReportForm({reported_user_id:"",reason:""});onToast?.("Жалоба отправлена на рассмотрение.");
  };
  const blockUser=async id=>{
    const {error}=await supabase.rpc("umlivo_block_user",{p_target:id,p_block:true});
    if(error)return onToast?.(errorText(error));
    setBlockedIds(old=>old.includes(id)?old:[...old,id]);onToast?.("Пользователь заблокирован.");
  };
  const unblockUser=async id=>{const {error}=await supabase.rpc("umlivo_block_user",{p_target:id,p_block:false});if(error)return onToast?.(errorText(error));setBlockedIds(old=>old.filter(x=>x!==id));};
  const isTeacher=Boolean(teacherApproved)||teachers.some(t=>t.user_id===userId);
  const nav=[["teachers",GraduationCap,"Учителя"],...(isTeacher?[["dashboard",GraduationCap,"Кабинет учителя"]]:[]),["skills",Search,"Навыки"],["leaderboard",Award,"Рейтинг"],["calendar",CalendarDays,"Занятия"],["academy",BookOpen,"Материалы"],["notifications",Bell,"Уведомления"],["safety",ShieldAlert,"Безопасность"],...(isFounder?[["applications",Award,"Заявки"]]:[])];
  const leaveTeacherRole=async()=>{
    if(!window.confirm("Снять с себя роль учителя? Профиль исчезнет из каталога, доступ к кабинету и созданию материалов будет закрыт. История занятий и переписка сохранятся."))return;
    setBusy(true);
    const {error}=await supabase.rpc("umlivo_leave_teacher_role");
    setBusy(false);
    if(error)return onToast?.("Не удалось снять роль учителя: "+errorText(error));
    setTab("teachers");
    onToast?.("Роль учителя снята. История занятий сохранена.");
    await load();
    onBalanceChanged?.();
  };
  const unread=notifications.filter(n=>!n.is_read).length;
  const calendarWeekStart=new Date();
  calendarWeekStart.setDate(calendarWeekStart.getDate()-((calendarWeekStart.getDay()+6)%7)+calendarWeekOffset*7);
  const calendarWeekDays=Array.from({length:7},(_,i)=>{const d=new Date(calendarWeekStart);d.setDate(d.getDate()+i);return d;});

  return <main className="container umlivo-hub">
    {chatLesson ? <section className="lesson-chat-page">
      <header className="lesson-chat-top">
        <button className="lesson-chat-back" onClick={()=>setChatLesson(null)} aria-label="Вернуться к занятиям"><span>‹</span></button>
        <div className="lesson-chat-person"><div className="lesson-chat-avatar">{chatLesson.otherName?.[0]||"У"}</div><div><h1>{chatLesson.otherName}</h1><p>Переписка по занятию</p></div></div>
        <span className="lesson-chat-live">Чат</span>
      </header>
      <div className="lesson-chat-context"><b>{chatLesson.title}</b><span>{dateLabel(chatLesson.starts_at)}</span></div>
      <div className="lesson-chat-messages">
        {chatLoading&&lessonMessages.length===0?<p className="lesson-chat-empty">Загружаем переписку…</p>:lessonMessages.length===0?<div className="lesson-chat-empty"><span>✦</span><b>Начните общение</b><p>Здесь можно обсудить тему занятия, задать вопросы и договориться о деталях.</p></div>:lessonMessages.map(m=><article className={"lesson-chat-message "+(m.sender_id===userId?"mine":"theirs")} key={m.id}><p>{m.body}</p><small>{m.sender_id===userId?"Вы":chatLesson.otherName} · {dateLabel(m.created_at)}</small></article>)}
      </div>
      <form className="lesson-chat-compose" onSubmit={sendLessonMessage}>
        <input value={lessonMessageDraft} onChange={e=>setLessonMessageDraft(e.target.value)} maxLength="2000" placeholder="Напишите сообщение…" required aria-label="Текст сообщения"/>
        <button className="primary" disabled={chatLoading||!lessonMessageDraft.trim()} aria-label="Отправить сообщение"><Send/></button>
      </form>
      <p className="lesson-chat-safety">Для безопасности не отправляйте пароли, точный адрес и другие личные данные. Если собеседник просит такую информацию или предлагает встретиться, обсудите это с родителем или опекуном.</p>
    </section> : <>
    <div className="page-title"><small>СООБЩЕСТВО UMLIVO</small><h1>Наставники и занятия</h1><p>Находи преподавателей, записывайся на занятия и следи за уведомлениями.</p></div>
    <div className="hub-tabs">{nav.map(([id,Icon,label])=><button key={id} className={tab===id?"active":""} onClick={()=>setTab(id)}><Icon/>{label}{id==="notifications"&&unread>0?<b className="hub-count">{unread}</b>:null}</button>)}<button className="hub-refresh" onClick={load} disabled={busy}><RefreshCw/></button></div>

    {tab==="teachers"&&<section className="hub-section">
      <div className="hub-intro"><div><h2>Учителя Umlivo</h2><p>Проверенные наставники, готовые делиться знаниями.</p></div><span><GraduationCap/> Только одобренные учителя</span></div>
      <label className="search"><Search/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Поиск по имени и специальности…"/></label>
      <div className="teacher-grid">{filteredTeachers.map(t=><article className="panel teacher-card" key={t.user_id}>
        <div className="teacher-avatar">{t.display_name?.[0]||"У"}{t.avatar_url?<img src={t.avatar_url} alt=""/>:null}</div>
        <div className="teacher-card-title"><h3>{t.display_name}</h3><span className="teacher-badge"><Award/> Учитель</span></div>
        <b>{t.specialty}</b><p>{t.about}</p>
        <div className="teacher-rating"><Star fill="currentColor"/><strong>{Number(t.rating).toFixed(2)}</strong><span>{t.review_count} отзывов · уровень {t.level}</span></div>
        <div className="teacher-actions"><button className="secondary" onClick={()=>openTeacherProfile(t)}>Профиль</button><button className="primary" onClick={()=>setSelectedTeacher(t)}><CalendarDays/> Записаться</button><button className="secondary" onClick={()=>toggleFollow(t.user_id)}>{followedIds.includes(t.user_id)?"★ В избранном":"☆ В избранное"}</button><button className="secondary" onClick={()=>blockUser(t.user_id)} title="Заблокировать"><ShieldAlert/></button></div>
      </article>)}</div>
      {!filteredTeachers.length&&<div className="empty">Пока нет учителей по этому запросу.</div>}
      <section className="panel teacher-apply"><h3>Стать учителем Umlivo</h3>
        {myApplication&&myApplication.status!=="rejected"?<p className="muted">Последняя заявка: <b>{myApplication.status==="pending"?"На рассмотрении":"Одобрена"}</b>{myApplication.decision_reason?" · "+myApplication.decision_reason:""}</p>
        :canApply?<form className="hub-form" onSubmit={submitApplication}>
          <p className="muted">Подать заявку может любой пользователь от 18 лет. Отзывы, рейтинг, стаж преподавания и экзамены не требуются. Основатель рассмотрит описание знаний и пример учебного материала.</p>
          <div className="hub-form-grid"><label>Имя<input required maxLength="60" value={application.first_name} onChange={e=>setApplication(v=>({...v,first_name:e.target.value}))}/></label><label>Фамилия<input required maxLength="60" value={application.last_name} onChange={e=>setApplication(v=>({...v,last_name:e.target.value}))}/></label><label>Возраст (от 18 лет)<input required type="number" min="18" max="100" value={application.age} onChange={e=>setApplication(v=>({...v,age:e.target.value}))}/></label><label>Направление преподавания<input required maxLength="100" value={application.specialty} onChange={e=>setApplication(v=>({...v,specialty:e.target.value}))}/></label></div>
          <label>Расскажи о себе и почему хочешь преподавать<textarea required minLength="20" maxLength="1200" value={application.about} onChange={e=>setApplication(v=>({...v,about:e.target.value}))}/></label>
          <label>Какие знания и навыки ты будешь преподавать?<textarea required minLength="20" maxLength="1200" value={application.strengths} onChange={e=>setApplication(v=>({...v,strengths:e.target.value}))}/></label>
          <label>Опыт в этой области (необязательно)<textarea maxLength="1200" value={application.experience} onChange={e=>setApplication(v=>({...v,experience:e.target.value}))} placeholder="Можно указать личные проекты, обучение или практику. Если опыта нет — оставь поле пустым."/></label>
          <label>Пример собственного урока (обязательно)<textarea required minLength="80" maxLength="6000" value={application.sample_lesson} onChange={e=>setApplication(v=>({...v,sample_lesson:e.target.value}))} placeholder="Напиши небольшой учебный материал: объяснение темы, пример и небольшое практическое задание."/></label>
          <label>Контактная почта<input required type="email" value={application.contact_email} onChange={e=>setApplication(v=>({...v,contact_email:e.target.value}))}/></label>
          <label className="guardian-ack"><input required type="checkbox"/> Подтверждаю, что мне исполнилось 18 лет.</label>
          <button className="primary" disabled={busy}>Отправить заявку</button>
        </form>:<p className="muted">Подать заявку может любой пользователь от 18 лет. Если предыдущая заявка отклонена, можно отправить новую.</p>}
      </section>
    </section>}

    {tab==="dashboard"&&isTeacher&&<section className="hub-section teacher-dashboard">
      <div className="hub-intro"><div><h2>Кабинет учителя</h2><p>Управляй учениками, занятиями и домашними заданиями в одном месте.</p></div><GraduationCap/></div>
      <div className="panel teacher-dashboard-panel" style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:16,flexWrap:"wrap"}}>
        <div><b>Больше не хочешь преподавать?</b><p className="muted">Ты можешь самостоятельно снять роль. История занятий и переписка останутся в аккаунте.</p></div>
        <button type="button" className="secondary" disabled={busy} onClick={leaveTeacherRole}><X/> Снять роль учителя</button>
      </div>
      <div className="teacher-metrics">
        <article><small>Всего занятий</small><b>{lessons.filter(l=>l.teacher_id===userId).length}</b></article>
        <article><small>Новые заявки</small><b>{lessons.filter(l=>l.teacher_id===userId&&l.status==="requested").length}</b></article>
        <article><small>Предстоящие</small><b>{lessons.filter(l=>l.teacher_id===userId&&l.status==="confirmed"&&l.starts_at&&new Date(l.starts_at)>new Date()).length}</b></article>
        <article><small>Ученики</small><b>{new Set(lessons.filter(l=>l.teacher_id===userId).map(l=>l.learner_id)).size}</b></article><article><small>Завершено</small><b>{lessons.filter(l=>l.teacher_id===userId&&l.status==="completed").length}</b></article>
      </div>
      <div className="panel teacher-dashboard-panel teacher-performance-panel">
        <h3>Статистика преподавания</h3>
        <div className="teacher-performance-grid" style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(140px,1fr))",gap:12}}>
          <div><small>Домашних заданий выдано</small><b>{assignments.filter(a=>a.teacher_id===userId).length}</b></div>
          <div><small>Ожидают проверки</small><b>{assignments.filter(a=>a.teacher_id===userId&&a.submission?.status==="submitted").length}</b></div>
          <div><small>Проверено</small><b>{assignments.filter(a=>a.teacher_id===userId&&a.submission?.status==="reviewed").length}</b></div>
          <div><small>Возвращено на доработку</small><b>{assignments.filter(a=>a.teacher_id===userId&&a.submission?.status==="returned").length}</b></div>
        </div>
        <div className="teacher-performance-progress">
          <div><b>Доля завершённых занятий</b><strong>{lessons.filter(l=>l.teacher_id===userId&&["completed","cancelled","declined"].includes(l.status)).length?Math.round(lessons.filter(l=>l.teacher_id===userId&&l.status==="completed").length/lessons.filter(l=>l.teacher_id===userId&&["completed","cancelled","declined"].includes(l.status)).length*100):0}%</strong></div>
          <div className="teacher-performance-track" style={{height:9,background:"var(--border,#e7e7ef)",borderRadius:99,overflow:"hidden",marginTop:8}}><i style={{display:"block",height:"100%",background:"var(--accent,#7655d9)",borderRadius:99,width:(lessons.filter(l=>l.teacher_id===userId&&["completed","cancelled","declined"].includes(l.status)).length?Math.round(lessons.filter(l=>l.teacher_id===userId&&l.status==="completed").length/lessons.filter(l=>l.teacher_id===userId&&["completed","cancelled","declined"].includes(l.status)).length*100):0)+"%"}}/></div>
          <small>Расчёт учитывает только завершённые и отменённые занятия; активные заявки не влияют на процент.</small>
        </div>
      </div>
      <div className="panel teacher-dashboard-panel"><h3>Ближайшие занятия</h3>
        {lessons.filter(l=>l.teacher_id===userId&&l.status==="confirmed"&&l.starts_at&&new Date(l.starts_at)>new Date()).sort((a,b)=>new Date(a.starts_at)-new Date(b.starts_at)).slice(0,5).map(l=><div className="teacher-agenda-row" key={l.id}><span><CalendarDays/>{dateLabel(l.starts_at)}</span><b>{l.learner_first_name} {l.learner_last_name}</b><small>{l.title}</small></div>)}
        {!lessons.some(l=>l.teacher_id===userId&&l.status==="confirmed"&&l.starts_at&&new Date(l.starts_at)>new Date())&&<p className="muted">Предстоящих занятий пока нет.</p>}
      </div>
      <div className="panel teacher-dashboard-panel"><h3>Мои ученики</h3>
        {[...new Map(lessons.filter(l=>l.teacher_id===userId).map(l=>[l.learner_id,l])).values()].map(l=><div className="teacher-student-row" key={l.learner_id}><div><b>{l.learner_first_name} {l.learner_last_name}</b><small>{l.learner_email||"Почта не указана"} · {l.title}</small></div><button className="secondary" onClick={()=>openLessonChat({...l,status:l.status==="completed"?"completed":"confirmed"})} disabled={!["confirmed","completed"].includes(l.status)}>Написать</button></div>)}
        {!lessons.some(l=>l.teacher_id===userId)&&<p className="muted">Когда появятся ученики, они будут отображаться здесь.</p>}
      </div>
      <div className="panel teacher-dashboard-panel"><h3>Мои учебные материалы</h3>
        {resources.filter(r=>r.author_id===userId).map(r=><div className="teacher-student-row" key={r.id}><div><b>{r.title}</b><small>{r.category} · {dateLabel(r.created_at)}</small></div><a href={r.resource_url} target="_blank" rel="noreferrer">Открыть ↗</a></div>)}
        {!resources.some(r=>r.author_id===userId)&&<p className="muted">Опубликуй первый материал в разделе «Материалы».</p>}
      </div>
      <div className="panel teacher-dashboard-panel"><h3>Последние уведомления</h3>
        {notifications.slice(0,4).map(n=><div className="teacher-student-row" key={n.id}><div><b>{n.title}</b><small>{n.body}</small></div><small>{dateLabel(n.created_at)}</small></div>)}
        {!notifications.length&&<p className="muted">Новых событий пока нет.</p>}
      </div>
      <div className="panel teacher-dashboard-panel"><h3>Работы на проверку</h3>
        {assignments.filter(a=>a.teacher_id===userId&&a.submission?.status==="submitted").map(a=><div className="teacher-student-row" key={a.id}><div><b>{a.title}</b><small>Ученик · {dateLabel(a.submission.submitted_at)}</small></div><button className="secondary" onClick={()=>{setTab("calendar");setExpandedAssignments(v=>({...v,[a.lesson_id]:true}))}}>Проверить в занятиях</button></div>)}
        {!assignments.some(a=>a.teacher_id===userId&&a.submission?.status==="submitted")&&<p className="muted">Новых работ на проверку нет.</p>}
      </div>
    </section>}
    {tab==="skills"&&<section className="hub-section"><h2>Каталог навыков</h2><p className="muted">Ищи людей по тому, чем они готовы поделиться.</p><label className="search"><Search/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Имя или навык…"/></label><div className="skill-directory">{filteredPeople.map(p=><article className="panel skill-person" key={p.user_id}><div><b>{p.display_name}</b><small>Уровень {p.level} · {p.xp} XP</small><div className="tags">{(p.skills_offered||[]).map(skill=><span key={skill}>{skill}</span>)}</div></div><button className="secondary" onClick={()=>toggleFollow(p.user_id)}>{followedIds.includes(p.user_id)?"★ В избранном":"☆ В избранное"}</button></article>)}</div>{!filteredPeople.length&&<div className="empty">По этому запросу никого не найдено.</div>}</section>}
    {tab==="leaderboard"&&<section className="panel hub-section"><h2>Рейтинг участников</h2><p className="muted">Опыт начисляется за завершённую помощь и обучение.</p><div className="leaderboard-list">{[...people].sort((a,b)=>Number(b.xp||0)-Number(a.xp||0)).slice(0,20).map((p,i)=><article className="leaderboard-row" key={p.user_id}><strong>{i+1}</strong><span>{p.display_name}</span><small>Уровень {p.level}</small><b>{p.xp} XP</b></article>)}</div></section>}
    {tab==="applications"&&isFounder&&<section className="panel hub-section"><h2>Заявки на статус учителя</h2>{applications.map(app=><article className="application-card" key={app.id}><div><b>{app.first_name} {app.last_name} · {app.age} лет</b><small>{app.specialty} · {app.contact_email}</small><p>{app.about}</p><p><b>Знания и навыки:</b> {app.strengths}</p><p><b>Опыт:</b> {app.experience||"Не указан"}</p><p><b>Пример урока:</b></p><div className="application-sample">{app.sample_lesson||"Не приложен"}</div><small>Подана: {dateLabel(app.created_at)}</small></div><div className="application-actions"><input value={rejectReasons[app.id]||""} onChange={e=>setRejectReasons(v=>({...v,[app.id]:e.target.value}))} placeholder="Причина отказа (если нужен отказ)"/><button className="primary" disabled={busy} onClick={()=>decideApplication(app,true)}><Check/> Одобрить</button><button className="secondary" disabled={busy} onClick={()=>decideApplication(app,false)}><X/> Отклонить</button></div></article>)}{!applications.length&&<div className="empty">Новых заявок нет.</div>}</section>}

    {tab==="calendar"&&<section className="hub-section"><h2>Расписание и занятия</h2><p className="muted">Заявки, календарь, переносы, домашние задания и история обучения.</p>
      <div className="calendar-overview"><div><small>Ожидают ответа</small><b>{lessons.filter(l=>l.status==="requested"&&l.teacher_id===userId).length}</b></div><div><small>Назначено</small><b>{lessons.filter(l=>l.status==="confirmed").length}</b></div><div><small>Завершено</small><b>{lessons.filter(l=>l.status==="completed").length}</b></div><div><small>Домашние задания</small><b>{assignments.length}</b></div></div>
      <div className="calendar-week"><div className="calendar-week-heading"><b>Неделя</b><div className="calendar-week-controls"><button type="button" onClick={()=>{setCalendarWeekOffset(v=>v-1);const d=new Date(calendarWeekStart);d.setDate(d.getDate()-7);setSelectedCalendarDay(dateKey(d));}}>‹</button><small>{calendarWeekStart.toLocaleDateString("ru-RU",{day:"numeric",month:"long"})} — {calendarWeekDays[6].toLocaleDateString("ru-RU",{day:"numeric",month:"long"})}</small><button type="button" onClick={()=>{setCalendarWeekOffset(v=>v+1);const d=new Date(calendarWeekStart);d.setDate(d.getDate()+7);setSelectedCalendarDay(dateKey(d));}}>›</button></div></div><div className="calendar-week-days">{calendarWeekDays.map(d=>{const key=dateKey(d);const count=lessons.filter(l=>l.starts_at&&dateKey(l.starts_at)===key&&l.status==="confirmed").length;return <button type="button" key={key} className={selectedCalendarDay===key?"active":""} onClick={()=>setSelectedCalendarDay(key)}><small>{d.toLocaleDateString("ru-RU",{weekday:"short"})}</small><b>{d.getDate()}</b>{count>0&&<i>{count}</i>}</button>})}</div><div className="calendar-day-agenda"><b>{new Date(selectedCalendarDay+"T12:00:00").toLocaleDateString("ru-RU",{day:"numeric",month:"long"})}</b>{lessons.filter(l=>l.starts_at&&dateKey(l.starts_at)===selectedCalendarDay&&l.status==="confirmed").map(l=><span key={l.id}>{new Date(l.starts_at).toLocaleTimeString("ru-RU",{hour:"2-digit",minute:"2-digit"})} · {l.title}</span>)}{!lessons.some(l=>l.starts_at&&dateKey(l.starts_at)===selectedCalendarDay&&l.status==="confirmed")&&<small>На этот день занятий нет.</small>}</div></div>
      <div className="lesson-list">{lessons.map(l=><article className="panel lesson-card" key={l.id}><div><small>{l.teacher_id===userId?"Ты — учитель":"Ты — ученик"}</small><h3>{l.title}</h3><p>{l.details}</p>{l.starts_at?<b>{dateLabel(l.starts_at)} · {l.duration_minutes} минут</b>:<b>Учитель ещё не назначил время</b>}<span className={"lesson-status "+l.status}>{({requested:"Ожидает ответа учителя",confirmed:"Подтверждено и назначено",completed:"Завершено",cancelled:"Отменено",declined:"Отклонено"})[l.status]}</span></div><div className="lesson-actions">
        {l.teacher_id===userId&&l.status==="requested"&&<div className="teacher-request-review">
          <div className="student-contact"><b>{l.learner_first_name} {l.learner_last_name}</b><a href={"mailto:"+l.learner_email}>{l.learner_email}</a><p><strong>Хочет изучить:</strong> {l.learning_goal||l.details}</p></div>
          <label>Дата и время занятия<input type="datetime-local" min={new Date(Date.now()+60000).toISOString().slice(0,16)} value={(scheduleDrafts[l.id]||{}).starts_at||""} onChange={e=>setScheduleDrafts(v=>({...v,[l.id]:{...(v[l.id]||{}),starts_at:e.target.value}}))}/></label>
          <label>Длительность<select value={(scheduleDrafts[l.id]||{}).duration_minutes||30} onChange={e=>setScheduleDrafts(v=>({...v,[l.id]:{...(v[l.id]||{}),duration_minutes:e.target.value}}))}><option value="15">15 минут</option><option value="30">30 минут</option><option value="45">45 минут</option><option value="60">1 час</option><option value="90">1,5 часа</option></select></label>
          <div className="lesson-actions"><button className="primary" disabled={busy} onClick={()=>decideLesson(l,true)}><Check/> Одобрить и назначить</button><button className="secondary" disabled={busy} onClick={()=>decideLesson(l,false)}><X/> Отклонить</button></div>
        </div>}
        {(l.teacher_id===userId||l.learner_id===userId)&&l.status==="confirmed"&&<button className="primary" onClick={()=>openLessonChat(l)}><Send/> Написать {l.teacher_id===userId?"ученику":"учителю"}</button>}{l.teacher_id===userId&&l.status==="confirmed"&&<button className="secondary" disabled={busy} onClick={()=>updateLesson(l,"completed")}>Завершить</button>}{(l.teacher_id===userId||l.learner_id===userId)&&l.status==="completed"&&<button className="secondary" onClick={()=>openLessonChat(l)}><Send/> Переписка</button>}
        {l.learner_id===userId&&l.status==="completed"&&!reviewedLessonIds.includes(l.id)&&<button className="secondary" onClick={()=>setReviewing(l)}><Star/> Оценить</button>}
        {reviewedLessonIds.includes(l.id)&&<span className="lesson-status completed">Отзыв оставлен</span>}{(l.status==="requested"||l.status==="confirmed")&&<button className="secondary" disabled={busy} onClick={()=>updateLesson(l,"cancelled")}>Отменить</button>}
        {l.status==="cancelled"&&l.cancellation_reason&&<p className="lesson-cancel-reason">Причина отмены: {l.cancellation_reason}</p>}
        {l.status==="confirmed"&&<div className="lesson-reschedule">
          <label>Предложить новое время<input type="datetime-local" min={new Date(Date.now()+60000).toISOString().slice(0,16)} value={(rescheduleDrafts[l.id]||{}).starts_at||""} onChange={e=>setRescheduleDrafts(v=>({...v,[l.id]:{...(v[l.id]||{}),starts_at:e.target.value}}))}/></label>
          <label>Причина (необязательно)<input maxLength="500" value={(rescheduleDrafts[l.id]||{}).reason||""} onChange={e=>setRescheduleDrafts(v=>({...v,[l.id]:{...(v[l.id]||{}),reason:e.target.value}}))} placeholder="Почему нужно перенести?"/></label>
          <button className="secondary" disabled={busy||rescheduleRequests.some(r=>r.lesson_id===l.id&&r.status==="pending")} onClick={()=>requestReschedule(l)}>Предложить перенос</button>
        </div>}
        {rescheduleRequests.filter(r=>r.lesson_id===l.id&&r.status==="pending").map(r=><div className="reschedule-card" key={r.id}><b>Предложение о переносе</b><span>{dateLabel(r.proposed_start)} · {r.duration_minutes} мин.</span>{r.reason&&<small>{r.reason}</small>}{r.requested_by!==userId&&<div><button className="primary" disabled={busy} onClick={()=>decideReschedule(r,true)}>Подтвердить</button><button className="secondary" disabled={busy} onClick={()=>decideReschedule(r,false)}>Отклонить</button></div>}</div>)}
        {["confirmed","completed"].includes(l.status)&&<div className="lesson-private-note"><label>Моя личная заметка по занятию<textarea maxLength="10000" value={noteDrafts[l.id]||""} onChange={e=>setNoteDrafts(v=>({...v,[l.id]:e.target.value}))} placeholder="Запиши, что нужно повторить, вопросы учителю и важные выводы…"/></label><button className="secondary" disabled={busy} onClick={()=>saveLessonNote(l)}>Сохранить заметку</button></div>}
        {["confirmed","completed"].includes(l.status)&&<div className="lesson-assignment-area">
          <button className="secondary" onClick={()=>setExpandedAssignments(v=>({...v,[l.id]:!v[l.id]}))}><BookOpen/> Домашние задания ({assignments.filter(a=>a.lesson_id===l.id).length})</button>
          {expandedAssignments[l.id]&&<div className="lesson-assignment-list">
            {assignments.filter(a=>a.lesson_id===l.id).map(a=><article className="lesson-assignment" key={a.id}><b>{a.title}</b><p>{a.description}</p>{a.due_at&&<small>Сдать до: {dateLabel(a.due_at)}</small>}
              {a.submission?<div className="assignment-submission"><b>Ответ ученика</b><p>{a.submission.submission_text}</p><small>Отправлено: {dateLabel(a.submission.submitted_at)}</small>
                {l.teacher_id===userId&&a.submission.status==="submitted"?<div className="assignment-grade"><input placeholder="Оценка (например, 5/5)" value={(gradingDrafts[a.id]||{}).grade||""} onChange={e=>setGradingDrafts(v=>({...v,[a.id]:{...(v[a.id]||{}),grade:e.target.value}}))}/><textarea placeholder="Комментарий учителя" value={(gradingDrafts[a.id]||{}).feedback||""} onChange={e=>setGradingDrafts(v=>({...v,[a.id]:{...(v[a.id]||{}),feedback:e.target.value}}))}/><label><input type="checkbox" checked={Boolean((gradingDrafts[a.id]||{}).returned)} onChange={e=>setGradingDrafts(v=>({...v,[a.id]:{...(v[a.id]||{}),returned:e.target.checked}}))}/> Вернуть на доработку</label><button className="primary" onClick={()=>reviewAssignment(a)}>Сохранить проверку</button></div>:<div className="assignment-feedback"><b>{a.submission.status==="submitted"?"Ожидает проверки":a.submission.status==="returned"?"Нужно доработать":"Проверено"}</b>{a.submission.grade&&<span>Оценка: {a.submission.grade}</span>}{a.submission.feedback&&<p>{a.submission.feedback}</p>}</div>}
              </div>:l.learner_id===userId?<div className="assignment-submit"><textarea placeholder="Напиши ответ или добавь ссылку на работу…" maxLength="10000" value={submissionDrafts[a.id]||""} onChange={e=>setSubmissionDrafts(v=>({...v,[a.id]:e.target.value}))}/><button className="primary" disabled={busy} onClick={()=>submitAssignment(a)}>Отправить работу</button></div>:<small>Ожидается выполнение учеником.</small>}
            </article>)}
            {l.teacher_id===userId&&<div className="assignment-create"><h4>Выдать задание ученику</h4><input placeholder="Название задания" maxLength="120" value={(assignmentDrafts[l.id]||{}).title||""} onChange={e=>setAssignmentDrafts(v=>({...v,[l.id]:{...(v[l.id]||{}),title:e.target.value}}))}/><textarea placeholder="Инструкция и критерии выполнения" maxLength="5000" value={(assignmentDrafts[l.id]||{}).description||""} onChange={e=>setAssignmentDrafts(v=>({...v,[l.id]:{...(v[l.id]||{}),description:e.target.value}}))}/><label>Срок сдачи<input type="datetime-local" value={(assignmentDrafts[l.id]||{}).due_at||""} onChange={e=>setAssignmentDrafts(v=>({...v,[l.id]:{...(v[l.id]||{}),due_at:e.target.value}}))}/></label><button className="primary" disabled={busy} onClick={()=>createAssignment(l)}>Выдать задание</button></div>}
          </div>}
        </div>}
      </div></article>)}</div>{!lessons.length&&<div className="empty">Занятий пока нет. Выбери учителя в каталоге.</div>}</section>}

    {tab==="academy"&&<section className="hub-section"><div className="hub-intro"><div><h2>Учебные материалы</h2><p>Подборка полезных материалов для самостоятельного обучения.</p></div><BookOpen/></div><div className="academy-grid">{resources.map(r=><article className="panel academy-card" key={r.id}><span>{r.category}</span><h3>{r.title}</h3><p>{r.description}</p><a href={r.resource_url} target="_blank" rel="noreferrer">Открыть материал ↗</a></article>)}</div>{!resources.length&&<div className="empty">Материалы скоро появятся.</div>}
      {(isFounder||isTeacher)&&<form className="panel hub-form academy-publish" onSubmit={publishResource}><h3>Добавить учебный материал</h3><p className="muted">Одобренные учителя и основатель могут публиковать полезные материалы для сообщества.</p><label>Название<input required value={academyForm.title} onChange={e=>setAcademyForm(v=>({...v,title:e.target.value}))}/></label><label>Описание<textarea value={academyForm.description} onChange={e=>setAcademyForm(v=>({...v,description:e.target.value}))}/></label><label>Категория<input value={academyForm.category} onChange={e=>setAcademyForm(v=>({...v,category:e.target.value}))}/></label><label>Ссылка на материал<input required type="url" value={academyForm.resource_url} onChange={e=>setAcademyForm(v=>({...v,resource_url:e.target.value}))}/></label><button className="primary" disabled={busy}>Опубликовать</button></form>}
    </section>}

    {tab==="notifications"&&<section className="panel hub-section"><div className="hub-intro"><div><h2>Уведомления</h2><p>{unread?unread+" непрочитанных":"Все уведомления прочитаны"}</p></div>{unread>0&&<button className="secondary" disabled={busy} onClick={markAllRead}>Прочитать все</button>}</div>{notifications.map(n=><article className={"hub-notification "+(n.is_read?"read":"unread")} key={n.id}><div><b>{n.title}</b><p>{n.body}</p><small>{dateLabel(n.created_at)}</small></div>{!n.is_read&&<button className="secondary" onClick={()=>markRead(n)}>Прочитано</button>}</article>)}{!notifications.length&&<div className="empty">Уведомлений пока нет.</div>}</section>}

    {tab==="safety"&&<section className="hub-section"><div className="panel safety-panel"><ShieldAlert/><h2>Безопасность сообщества</h2><p>Если кто-то нарушает правила, сообщи об этом. Жалобы рассматриваются администрацией.</p><h3>Заблокированные пользователи</h3>{blockedIds.map(id=><div className="blocked-user" key={id}><code>{id}</code><button className="secondary" onClick={()=>unblockUser(id)}>Разблокировать</button></div>)}{!blockedIds.length&&<small className="muted">Список пуст.</small>}<form className="hub-form" onSubmit={reportUser}><label>ID пользователя, на которого жалуешься<input required value={reportForm.reported_user_id} onChange={e=>setReportForm(v=>({...v,reported_user_id:e.target.value}))} placeholder="UUID профиля"/></label><label>Что произошло?<textarea required minLength="5" maxLength="1000" value={reportForm.reason} onChange={e=>setReportForm(v=>({...v,reason:e.target.value}))}/></label><button className="primary" disabled={busy}>Отправить жалобу</button></form></div></section>}

    {teacherProfile&&<div className="overlay" onMouseDown={e=>e.target===e.currentTarget&&setTeacherProfile(null)}><section className="modal teacher-profile-modal"><header className="modal-head"><div><small>ПРОФИЛЬ НАСТАВНИКА</small><h2>{teacherProfile.display_name}</h2><p>{teacherProfile.specialty}</p></div><button className="close" onClick={()=>setTeacherProfile(null)}><X/></button></header><div className="teacher-profile-content"><div className="teacher-profile-rating"><Star fill="currentColor"/><b>{Number(teacherProfile.rating||0).toFixed(2)}</b><span>{teacherProfile.review_count||0} отзывов</span></div><h3>О преподавателе</h3><p>{teacherProfile.about||"Учитель Umlivo."}</p><div className="teacher-profile-stats"><span><b>{teacherProfileExtra?.student_count??"—"}</b><small>учеников</small></span><span><b>{teacherProfileExtra?.lesson_count??"—"}</b><small>занятий проведено</small></span></div>{teacherProfileExtra?.strengths&&<><h3>Что преподаёт</h3><p>{teacherProfileExtra.strengths}</p></>}{teacherProfileExtra?.sample_lesson&&<><h3>Пример урока</h3><div className="teacher-sample-lesson">{teacherProfileExtra.sample_lesson}</div></>}<h3>Отзывы учеников</h3>{teacherProfileLoading?<p className="muted">Загружаем отзывы…</p>:teacherProfileReviews.length?teacherProfileReviews.map((r,i)=><article className="teacher-profile-review" key={i}><b>{"★".repeat(Number(r.rating||0))}</b><p>{r.comment||"Без комментария"}</p><small>{dateLabel(r.created_at)}</small></article>):<p className="muted">Отзывов пока нет. После завершения занятия ученик сможет оценить урок.</p>}<button className="primary" onClick={()=>{setSelectedTeacher(teacherProfile);setTeacherProfile(null)}}>Записаться к учителю</button></div></section></div>}
    {selectedTeacher&&<div className="overlay" onMouseDown={e=>e.target===e.currentTarget&&setSelectedTeacher(null)}><section className="modal"><header className="modal-head"><div><small>ЗАПИСЬ НА ОБУЧЕНИЕ</small><h2>Заявка к {selectedTeacher.display_name}</h2><p>Предмет: <b>{selectedTeacher.specialty}</b></p></div><button className="close" onClick={()=>setSelectedTeacher(null)}><X/></button></header><form onSubmit={scheduleLesson}><div className="notice">Учитель получит твои контакты и цель обучения. Если он одобрит заявку, то сам назначит дату и время занятия.</div><label>Имя<input required maxLength="60" value={lessonForm.first_name} onChange={e=>setLessonForm(v=>({...v,first_name:e.target.value}))}/></label><label>Фамилия<input required maxLength="60" value={lessonForm.last_name} onChange={e=>setLessonForm(v=>({...v,last_name:e.target.value}))}/></label><label>Почта<input required type="email" maxLength="254" value={lessonForm.email} onChange={e=>setLessonForm(v=>({...v,email:e.target.value}))}/></label><label>Чему хочешь научиться?<textarea required minLength="3" maxLength="1000" value={lessonForm.learning_goal} onChange={e=>setLessonForm(v=>({...v,learning_goal:e.target.value}))} placeholder="Например: хочу изучить основы Python…"/></label><button className="primary" disabled={busy}>Отправить заявку</button></form></section></div>}
    {reviewing&&<div className="overlay"><section className="modal"><header className="modal-head"><div><small>ОТЗЫВ ОБ УЧИТЕЛЕ</small><h2>{reviewing.title}</h2></div><button className="close" onClick={()=>setReviewing(null)}><X/></button></header><form onSubmit={submitReview}><div className="star-picker">{[1,2,3,4,5].map(n=><button type="button" key={n} className={n<=reviewRating?"on":""} onClick={()=>setReviewRating(n)}>★</button>)}</div><label>Комментарий<textarea maxLength="600" value={reviewComment} onChange={e=>setReviewComment(e.target.value)}/></label><button className="primary" disabled={busy}>Отправить отзыв</button></form></section></div>}
    </>}
  </main>;
}
