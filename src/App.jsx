import React, { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, Clock3, Coins, Compass, HeartHandshake, Plus, Search, Send, Star, UserRound, X, Settings, LogOut, Mail, Lock, Camera, Save, Pause, Play, ShieldCheck, MoreHorizontal, Bell } from "lucide-react";
import { supabase } from "./lib/supabase.js";
const AdminPanel = lazy(() => import("./AdminPanel.jsx"));
const UmlivoHub = lazy(() => import("./UmlivoHub.jsx"));
import { GraduationCap, ShoppingBag } from "lucide-react";
const CourseCenter = lazy(() => import("./features/courses/CourseCenter.jsx"));

const categories = ["Все", "Работа и учёба", "Языки", "Дом и хобби", "Технологии", "Творчество", "Другое"];
function Avatar({letter,src}){return <span className="avatar">{letter}{src?<img src={src} alt="" onError={e=>{e.currentTarget.style.display="none"}}/>:null}</span>}
function Modal({title,subtitle,onClose,children}){return <div className="overlay" onMouseDown={e=>e.target===e.currentTarget&&onClose()}><section className="modal"><header className="modal-head"><div><small>UMLIVO</small><h2>{title}</h2><p>{subtitle}</p></div><button className="close" onClick={onClose}><X/></button></header>{children}</section></div>}
export default function App(){
 const [userId,setUserId]=useState(null);
 const [adminEnabled,setAdminEnabled]=useState(false);
 const [appTitle,setAppTitle]=useState("Umlivo");
 const [appDescription,setAppDescription]=useState("Обменивайся навыками, помогай другим и развивайся вместе.");
 const [maintenanceMode,setMaintenanceMode]=useState(false);
 const [recoveryMode,setRecoveryMode]=useState(false);
 const [recoveryPassword,setRecoveryPassword]=useState("");
 const [recoveryConfirm,setRecoveryConfirm]=useState("");
 const [authMode,setAuthMode]=useState("signup");
 const [email,setEmail]=useState("");
 const [password,setPassword]=useState("");
 const [authName,setAuthName]=useState("");
 const [authBusy,setAuthBusy]=useState(false);
 const [authMessage,setAuthMessage]=useState("");
 const [resetBusy,setResetBusy]=useState(false);
 const [balance,setBalance]=useState(2);
 const [requests,setRequests]=useState([]);
 const [name,setName]=useState("Участник Umlivo");
 const [offers,setOffers]=useState([]);
 const [wants,setWants]=useState([]);
 const [bio,setBio]=useState("");
 const [coverUrl,setCoverUrl]=useState("");
 const [xp,setXp]=useState(0);
 const [level,setLevel]=useState(1);
 const [achievements,setAchievements]=useState([]);
 const [teacherApproved,setTeacherApproved]=useState(false);
 const [hubUnreadCount,setHubUnreadCount]=useState(0);
 const [hubInitialTab,setHubInitialTab]=useState("teachers");
 const [profileReviews,setProfileReviews]=useState([]);
 const [profileRating,setProfileRating]=useState({average:0,count:0});
 const [avatarUrl,setAvatarUrl]=useState("");
 const [profilePublic,setProfilePublic]=useState(true);
 const [founderBadgeVisible,setFounderBadgeVisible]=useState(true);
 const [settingsEmail,setSettingsEmail]=useState("");
 const [emailDraft,setEmailDraft]=useState("");
 const isFounder=settingsEmail.toLowerCase()==="alisevickonstantin@gmail.com";
 // settingsEmail объявлен выше: это предотвращает обращение к переменной до инициализации.
 const [newPassword,setNewPassword]=useState("");
 const [loading,setLoading]=useState(true);
 const [page,setPage]=useState("feed");
 const [moreNavOpen,setMoreNavOpen]=useState(false);
 const [filter,setFilter]=useState("Все");
 const [query,setQuery]=useState("");
 const [showCreate,setShowCreate]=useState(false);
 const [toast,setToast]=useState("");
 const [session,setSession]=useState(null);
 const [seconds,setSeconds]=useState(900);
 const [timerBusy,setTimerBusy]=useState(false);
 const [messages,setMessages]=useState([]);
 const [activeChatId,setActiveChatId]=useState(null);
 const [draft,setDraft]=useState("");
 const [attachmentUrl,setAttachmentUrl]=useState("");
 const [replyTo,setReplyTo]=useState(null);
 const [typing,setTyping]=useState(false);
 const typingChannel=useRef(null);
 const [review,setReview]=useState(false);
 const [stars,setStars]=useState(5);
 const [profileReady,setProfileReady]=useState(false);
 const notifiedClosedSessions=useRef(new Set());
 const processingClosedSessions=useRef(new Set());
 const refreshProfile=async id=>{
  const {data,error}=await supabase.from("profiles").select("*").eq("user_id",id).single();
  if(error){setToast("Не удалось загрузить профиль: "+error.message);return}
  if(data.is_suspended){setAuthMessage("Доступ к аккаунту временно ограничен администратором Umlivo. Обратись в поддержку.");await supabase.auth.signOut();setUserId(null);setProfileReady(false);return}
  setBalance(data.coins);setName(data.display_name);setOffers(data.skills_offered||[]);setWants(data.skills_wanted||[]);setBio(data.bio||"");setAvatarUrl(data.avatar_url||"");setCoverUrl(data.cover_url||"");setXp(Number(data.xp||0));setLevel(Number(data.level||1));setAchievements(Array.isArray(data.achievements)?data.achievements:[]);const teacherStatus=await supabase.from("teachers").select("user_id").eq("user_id",id).maybeSingle();setTeacherApproved(Boolean(teacherStatus.data));const [legacyRatings,reviewRows,teacherReviewRows]=await Promise.all([supabase.from("requests").select("rating,reviews").eq("helper_id",id).eq("status","completed").gt("reviews",0),supabase.from("request_reviews").select("rating,comment,created_at,reviewer_id").eq("recipient_id",id).order("created_at",{ascending:false}),supabase.from("teacher_lesson_reviews").select("rating,comment,created_at,learner_id").eq("teacher_id",id).order("created_at",{ascending:false})]);const helpCount=(legacyRatings.data||[]).reduce((n,r)=>n+Number(r.reviews||0),0);const helpTotal=(legacyRatings.data||[]).reduce((n,r)=>n+Number(r.rating||0)*Number(r.reviews||0),0);const lessonTotal=(teacherReviewRows.data||[]).reduce((n,r)=>n+Number(r.rating||0),0);const totalCount=helpCount+(teacherReviewRows.data||[]).length;const totalRating=helpTotal+lessonTotal;const allReviews=[...(reviewRows.data||[]),...(teacherReviewRows.data||[])];setProfileRating({average:totalCount?totalRating/totalCount:0,count:totalCount});setProfileReviews(allReviews.sort((a,b)=>new Date(b.created_at)-new Date(a.created_at)).slice(0,20));setProfilePublic(data.profile_public!==false);setFounderBadgeVisible(data.founder_badge_visible!==false);setProfileReady(true);
 };
 const refreshRequests=async()=>{
  const {data,error}=await supabase.from("requests").select("*").in("status",["open","in_progress"]).order("created_at",{ascending:false});
  if(error){setToast("Не удалось загрузить ленту: "+error.message);return}
  const ids=[...new Set((data||[]).flatMap(r=>[r.owner_id,r.helper_id].filter(Boolean)))];
  let people=[];
  if(ids.length){const result=await supabase.from("profiles").select("user_id,display_name,skills_offered,avatar_url").in("user_id",ids);people=result.data||[]}
  const names=new Map(people.map(p=>[p.user_id,p.display_name]));
  const offeredSkills=new Map(people.map(p=>[p.user_id,p.skills_offered||[]]));
  const avatars=new Map(people.map(p=>[p.user_id,p.avatar_url||""]));
  const [requestRatings,teacherRatings]=ids.length?await Promise.all([supabase.from("requests").select("helper_id,rating,reviews").in("helper_id",ids).eq("status","completed").gt("reviews",0),supabase.from("teacher_lesson_reviews").select("teacher_id,rating").in("teacher_id",ids)]):[{data:[]},{data:[]}];
  const ratingTotals=new Map();
  (requestRatings.data||[]).forEach(x=>{const current=ratingTotals.get(x.helper_id)||{sum:0,count:0};const count=Number(x.reviews||0);current.sum+=Number(x.rating||0)*count;current.count+=count;ratingTotals.set(x.helper_id,current)});
  (teacherRatings.data||[]).forEach(x=>{const current=ratingTotals.get(x.teacher_id)||{sum:0,count:0};current.sum+=Number(x.rating||0);current.count+=1;ratingTotals.set(x.teacher_id,current)});
  setRequests((data||[]).map(r=>{const authorRating=ratingTotals.get(r.owner_id)||{sum:0,count:0};return {...r,author:names.get(r.owner_id)||"Участник",initials:(names.get(r.owner_id)||"У")[0],helperName:names.get(r.helper_id)||"Исполнитель",helperInitials:(names.get(r.helper_id)||"И")[0],authorSkills:offeredSkills.get(r.owner_id)||[],authorAvatarUrl:avatars.get(r.owner_id)||"",helperAvatarUrl:avatars.get(r.helper_id)||"",authorRating:authorRating.count?authorRating.sum/authorRating.count:0,authorReviewCount:authorRating.count,createdAt:new Date(r.created_at).getTime()}}));
 };
 useEffect(()=>{
  let alive=true;
  if(!supabase){setAuthMessage("Не настроено подключение к Supabase. Добавь переменные окружения Vercel.");setLoading(false);return()=>{alive=false}}
  (async()=>{
   try{
    const {data:{session},error}=await supabase.auth.getSession();
    if(error)throw error;
    const {data:publicSettings}=await supabase.rpc("get_public_app_settings");
    if(publicSettings){setAppTitle(publicSettings.app_name||"Umlivo");setAppDescription(publicSettings.description||"Обменивайся навыками, помогай другим и развивайся вместе.");setMaintenanceMode(Boolean(publicSettings.maintenance_mode));}
    if(!alive)return;
    if(session?.user){setProfileReady(false);setUserId(session.user.id);setSettingsEmail(session.user.email||"");setEmailDraft(session.user.email||"");if(new URLSearchParams(window.location.search).get("password-reset")==="1")setRecoveryMode(true);await refreshProfile(session.user.id);await refreshRequests()}
   }catch(error){if(alive)setAuthMessage("Ошибка подключения: "+(error.message||"Failed to fetch"))}
   finally{if(alive)setLoading(false)}
  })();
  const {data:{subscription}}=supabase.auth.onAuthStateChange((event,session)=>{
   if(!alive)return;
   const id=session?.user?.id||null;
   setUserId(id);
   if(event==="PASSWORD_RECOVERY")setRecoveryMode(true);
   else if(event==="SIGNED_OUT")setRecoveryMode(false);
   if(id){setSettingsEmail(session.user.email||"");if(event==="SIGNED_IN"||event==="INITIAL_SESSION")setEmailDraft(session.user.email||"");if(event==="SIGNED_IN")setProfileReady(false)}
   else{setProfileReady(false);setRequests([]);setBalance(0);setSession(null);setActiveChatId(null);setMessages([]);setDraft("");setReview(false)}
  });
  return()=>{alive=false;subscription.unsubscribe()};
 },[]);
 useEffect(()=>{
  if(!userId||!supabase){setHubUnreadCount(0);return}
  let alive=true;
  const refreshUnread=async()=>{
   const {count,error}=await supabase.from("notifications").select("id",{count:"exact",head:true}).eq("user_id",userId).eq("is_read",false);
   if(alive&&!error)setHubUnreadCount(count||0);
  };
  refreshUnread();
  const channel=supabase.channel("umlivo-header-notifications-"+userId)
   .on("postgres_changes",{event:"INSERT",schema:"public",table:"notifications",filter:"user_id=eq."+userId},refreshUnread)
   .on("postgres_changes",{event:"UPDATE",schema:"public",table:"notifications",filter:"user_id=eq."+userId},refreshUnread)
   .subscribe();
  return()=>{alive=false;supabase.removeChannel(channel)};
 },[userId]);
 useEffect(()=>{
  let alive=true;
  if(!userId||!supabase){setAdminEnabled(false);return()=>{alive=false}}
  supabase.rpc("is_skill_swap_admin").then(({data,error})=>{if(alive)setAdminEnabled(!error&&Boolean(data))});
  return()=>{alive=false};
 },[userId]);
 useEffect(()=>{if(!userId||!supabase)return;const channel=supabase.channel("user-rating-sync-"+userId).on("postgres_changes",{event:"UPDATE",schema:"public",table:"requests",filter:"helper_id=eq."+userId},()=>{refreshProfile(userId);refreshRequests()}).on("postgres_changes",{event:"INSERT",schema:"public",table:"request_reviews",filter:"recipient_id=eq."+userId},()=>refreshProfile(userId)).on("postgres_changes",{event:"INSERT",schema:"public",table:"teacher_lesson_reviews",filter:"teacher_id=eq."+userId},()=>refreshProfile(userId)).subscribe();return()=>{supabase.removeChannel(channel)}},[userId]);
 const submitPasswordRecovery=async e=>{
  e.preventDefault();
  if(recoveryPassword.length<6){setToast("Пароль должен содержать минимум 6 символов.");return}
  if(recoveryPassword!==recoveryConfirm){setToast("Пароли не совпадают.");return}
  const {error}=await supabase.auth.updateUser({password:recoveryPassword});
  if(error){setToast("Не удалось изменить пароль: "+error.message);return}
  setRecoveryPassword("");setRecoveryConfirm("");setRecoveryMode(false);
  window.history.replaceState({},document.title,window.location.pathname);
  setToast("Пароль успешно изменён. Теперь можно пользоваться Umlivo.");
 };
 const friendlyAuthError=error=>{const message=(error?.message||"").toLowerCase();if(message.includes("invalid login credentials"))return "Неверная электронная почта или пароль. Проверь данные или воспользуйся восстановлением пароля.";if(message.includes("email not confirmed"))return "Почта ещё не подтверждена. Открой письмо от Supabase и перейди по ссылке подтверждения.";if(message.includes("user already registered"))return "Этот адрес уже зарегистрирован. Переключись на вход в аккаунт.";if(message.includes("failed to fetch")||message.includes("fetch"))return "Не удалось связаться с Supabase. Проверь интернет и настройки проекта.";if(message.includes("rate limit"))return "Слишком много попыток. Подожди немного и попробуй снова.";return error?.message||"Не удалось выполнить запрос."};
 const sendPasswordReset=async()=>{setAuthMessage("");if(!email.trim()){setAuthMessage("Сначала введи электронную почту, на которую зарегистрирован аккаунт.");return}setResetBusy(true);try{if(!supabase)throw new Error("Нет настроек Supabase. Проверь переменные окружения Vercel.");const {error}=await supabase.auth.resetPasswordForEmail(email.trim(),{redirectTo:window.location.origin+"/?password-reset=1"});if(error)throw error;setAuthMessage("Если аккаунт с таким адресом существует, письмо для восстановления отправлено. Проверь входящие и папку «Спам».")}catch(error){setAuthMessage(friendlyAuthError(error))}finally{setResetBusy(false)}};
 const submitAuth=async e=>{
  e.preventDefault();setAuthBusy(true);setAuthMessage("");
  try{
   if(!supabase)throw new Error("Нет настроек Supabase. Проверь Vercel Environment Variables.");
   if(authMode==="signup"){
    const {data:publicSettings,error:settingsError}=await supabase.rpc("get_public_app_settings");
    if(!settingsError&&publicSettings?.registration_enabled===false)throw new Error("Регистрация новых пользователей временно отключена администратором.");
    const {data,error}=await supabase.auth.signUp({email:email.trim(),password,options:{data:{display_name:authName.trim()||"Участник Umlivo"}}});
    if(error)throw error;
    if(data.session){if(authName.trim()){const {error:profileError}=await supabase.from("profiles").update({display_name:authName.trim()}).eq("user_id",data.user.id);if(profileError)throw profileError;}setSettingsEmail(data.user.email||"");await refreshProfile(data.user.id);await refreshRequests();setAuthMessage("Аккаунт создан. Добро пожаловать!");}
    else{setAuthMessage("Supabase не выдал сессию после регистрации. Чтобы вход работал без подтверждения почты, отключи Confirm email в настройках Supabase: Authentication → Providers → Email.");setAuthMode("login")}
   }else{
    const {data,error}=await supabase.auth.signInWithPassword({email:email.trim(),password});
    if(error)throw error;
    if(data.user){setSettingsEmail(data.user.email||"");await refreshProfile(data.user.id);await refreshRequests();}
   }
  }catch(error){setAuthMessage(friendlyAuthError(error))}
  finally{setAuthBusy(false)}
 };
 useEffect(()=>{
  if(!userId||loading||!profileReady)return;
  const timer=setTimeout(async()=>{
   const {error}=await supabase.from("profiles").update({display_name:name.trim()||"Участник Umlivo",skills_offered:offers,skills_wanted:wants,bio,avatar_url:avatarUrl||null,cover_url:coverUrl||null,profile_public:profilePublic,founder_badge_visible:founderBadgeVisible}).eq("user_id",userId);
   if(error)setToast("Не удалось сохранить профиль: "+error.message);
  },600);
  return()=>clearTimeout(timer);
 },[userId,profileReady,name,offers,wants,bio,avatarUrl,coverUrl,profilePublic,founderBadgeVisible]);
 const syncClosedRequest=async requestId=>{
  if(!requestId||notifiedClosedSessions.current.has(requestId)||processingClosedSessions.current.has(requestId))return;
  processingClosedSessions.current.add(requestId);
  const {data,error}=await supabase.from("requests").select("*").eq("id",requestId).maybeSingle();
  if(error||!data||data.status!=="completed"||(data.owner_id!==userId&&data.helper_id!==userId)){
   processingClosedSessions.current.delete(requestId);
   return;
  }
  if(notifiedClosedSessions.current.has(requestId)){
   processingClosedSessions.current.delete(requestId);
   return;
  }
  notifiedClosedSessions.current.add(requestId);
  if(data.completion_reason==="inactive"){
   const earnedReward=data.last_activity_by===userId;
   setToast(earnedReward
    ?"⏰ Собеседник не ответил 2 минуты. Задание закрыто, тебе начислено 0,5 Time Coin."
    :data.last_activity_by
      ?"⏰ Задание закрыто: прошло 2 минуты без ответа. Награда 0,5 Time Coin начислена собеседнику."
       :"⏰ Задание закрыто: за 2 минуты никто не отправил сообщение. Награда не начислена.");
  }else if(data.completion_reason==="timer_expired"){
   setToast("⏱️ Время сессии — 15 минут — истекло. Задание автоматически завершено.");
  }else{
   setToast("Сессия завершена создателем задания.");
  }
  setSession(current=>{
   if(current?.id!==requestId)return current;
   setActiveChatId(null);setMessages([]);setReview(false);setPage("feed");
   return null;
  });
  await Promise.all([refreshRequests(),refreshProfile(userId)]);
  processingClosedSessions.current.delete(requestId);
 };
 // Обновляем список заданий в фоне, чтобы завершённые запросы
 // исчезали и на странице ленты без ручного обновления.
 useEffect(()=>{
  if(!userId)return;
  const interval=setInterval(()=>{refreshRequests()},5000);
  return()=>clearInterval(interval);
 },[userId]);
 useEffect(()=>{
  if(!userId)return;
  const channel=supabase.channel("umlivo-requests-"+userId)
   .on("postgres_changes",{event:"UPDATE",schema:"public",table:"requests"},payload=>{
    const changed=payload.new;
    refreshRequests();
    if(changed?.id&&changed?.status==="completed")syncClosedRequest(changed.id);
   })
   .subscribe();
  return()=>{supabase.removeChannel(channel)};
 },[userId]);
 // Дополнительная проверка открытой сессии: интерфейс закрывается даже если
 // Realtime-событие временно не доставилось на устройство участника.
 useEffect(()=>{
  if(!userId||!session?.id)return;
  let busy=false;
  const verify=async()=>{
   if(busy)return;
   busy=true;
   try{await syncClosedRequest(session.id)}finally{busy=false}
  };
  verify();
  const interval=setInterval(verify,3000);
  return()=>clearInterval(interval);
 },[userId,session?.id]);
 useEffect(()=>{if(!toast)return;const t=setTimeout(()=>setToast(""),2500);return()=>clearTimeout(t)},[toast]);
 useEffect(()=>{if(!activeChatId||!userId)return;const channel=supabase.channel("request-chat-"+activeChatId).on("postgres_changes",{event:"INSERT",schema:"public",table:"request_messages",filter:"request_id=eq."+activeChatId},payload=>{const m=payload.new;setMessages(xs=>xs.some(x=>x.id===m.id)?xs:[...xs,{...m,text:m.body,mine:m.sender_id===userId}]);if(m.sender_id!==userId)supabase.rpc("umlivo_mark_request_messages_read",{p_request_id:activeChatId})}).on("postgres_changes",{event:"UPDATE",schema:"public",table:"request_messages",filter:"request_id=eq."+activeChatId},payload=>{setMessages(xs=>xs.map(m=>m.id===payload.new.id?{...m,...payload.new,text:payload.new.body}:m))}).on("broadcast",{event:"typing"},({payload})=>{if(payload?.sender_id!==userId){setTyping(true);setTimeout(()=>setTyping(false),1800)}}).subscribe();typingChannel.current=channel;return()=>{typingChannel.current=null;supabase.removeChannel(channel)}},[activeChatId,userId]);
 const monitoredSessionIds=useMemo(
  ()=>requests.filter(r=>r.status==="in_progress"&&(r.owner_id===userId||r.helper_id===userId)).map(r=>r.id),
  [requests,userId]
 );
 useEffect(()=>{
  if(!userId||monitoredSessionIds.length===0)return;
  let checking=false;
  const checkInactiveSessions=async()=>{
   if(checking)return;
   checking=true;
   try{
    await Promise.all(monitoredSessionIds.map(async id=>{
     await supabase.rpc("check_help_session_inactivity",{p_request_id:id});
     await supabase.rpc("check_help_session_expiry",{p_request_id:id});
    }));
   }finally{checking=false}
  };
  checkInactiveSessions();
  const interval=setInterval(checkInactiveSessions,5000);
  return()=>clearInterval(interval);
 },[userId,monitoredSessionIds.join("|")]);
 useEffect(()=>{
  if(!session?.id)return;
  const update=()=>{
   if(session.session_paused_at){
    setSeconds(Math.max(0,Number(session.session_remaining_seconds??0)));
   }else if(session.session_ends_at){
    setSeconds(Math.max(0,Math.ceil((new Date(session.session_ends_at).getTime()-Date.now())/1000)));
   }
  };
  update();
  if(session.session_paused_at||!session.session_ends_at)return;
  const timer=setInterval(update,1000);
  return()=>clearInterval(timer);
 },[session?.id,session?.session_ends_at,session?.session_paused_at,session?.session_remaining_seconds]);
 useEffect(()=>{
  if(!session?.id)return;
  const latest=requests.find(r=>r.id===session.id);
  if(latest&&(
   latest.session_ends_at!==session.session_ends_at||
   latest.session_paused_at!==session.session_paused_at||
   latest.session_remaining_seconds!==session.session_remaining_seconds
  )){
   setSession(current=>current?.id===latest.id?{...current,...latest}:current);
  }
 },[requests,session?.id,session?.session_ends_at]);
 const visible=useMemo(()=>requests.filter(r=>r.status==="open"&&(filter==="Все"||r.category===filter)&&[r.title,r.description,r.author,(r.authorSkills||[]).join(" ")].join(" ").toLowerCase().includes(query.toLowerCase())).sort((a,b)=>b.createdAt-a.createdAt),[requests,filter,query]);
 const myActiveRequests=useMemo(()=>requests.filter(r=>r.owner_id===userId&&r.status==="in_progress"),[requests,userId]);
 const myAcceptedRequests=useMemo(()=>requests.filter(r=>r.helper_id===userId&&r.status==="in_progress"),[requests,userId]);
 const openRequestChat=async r=>{setSession({...r,role:r.owner_id===userId?"owner":"helper"});setActiveChatId(r.id);setMessages([]);setDraft("");setAttachmentUrl("");setReplyTo(null);setTyping(false);setPage("session");if(r.session_ends_at)setSeconds(Math.max(0,Math.ceil((new Date(r.session_ends_at).getTime()-Date.now())/1000)));const {data,error}=await supabase.from("request_messages").select("*").eq("request_id",r.id).order("created_at",{ascending:true});if(error){setToast("Не удалось открыть чат: "+error.message);return}setMessages((data||[]).map(m=>({...m,text:m.body,mine:m.sender_id===userId})));await supabase.rpc("umlivo_mark_request_messages_read",{p_request_id:r.id});};
 const addRequest=async e=>{e.preventDefault();if(!userId){setToast("Подключаем аккаунт, попробуй ещё раз.");return}const f=new FormData(e.currentTarget);const {error}=await supabase.rpc("create_help_request",{p_title:f.get("title"),p_description:f.get("description"),p_category:f.get("category")});if(error){setToast(error.message.includes("Недостаточно")?"Недостаточно Time Coins.":error.message);return}await refreshProfile(userId);await refreshRequests();setShowCreate(false);setToast("Запрос опубликован в общей ленте.")};
 const begin=async r=>{const {error}=await supabase.rpc("claim_help_request",{p_request_id:r.id});if(error){setToast(error.message);return}await refreshRequests();const {data:claimed,error:loadError}=await supabase.from("requests").select("*").eq("id",r.id).single();if(loadError){setToast("Задание принято, но таймер не загрузился: "+loadError.message);return}await openRequestChat({...r,...claimed,helper_id:userId,helperName:name,helperInitials:(name||"И")[0],role:"helper"})};
 const send=async e=>{e.preventDefault();if((!draft.trim()&&!attachmentUrl.trim())||!activeChatId)return;const body=draft.trim()||"Вложение";const {data,error}=await supabase.from("request_messages").insert({request_id:activeChatId,sender_id:userId,body,attachment_url:attachmentUrl.trim()||null,reply_to:replyTo?.id||null}).select("*").single();if(error){setToast("Не удалось отправить сообщение: "+error.message);return}setMessages(xs=>xs.some(x=>x.id===data.id)?xs:[...xs,{...data,text:data.body,mine:true}]);setDraft("");setAttachmentUrl("");setReplyTo(null)};
 const editChatMessage=async m=>{const body=window.prompt("Изменить сообщение",m.text);if(body===null||!body.trim())return;const {error}=await supabase.rpc("umlivo_edit_request_message",{p_message_id:m.id,p_body:body.trim()});if(error)setToast(error.message);else setMessages(xs=>xs.map(x=>x.id===m.id?{...x,text:body.trim(),body:body.trim(),edited_at:new Date().toISOString()}:x))};
 const deleteChatMessage=async m=>{if(!window.confirm("Удалить это сообщение?"))return;const {error}=await supabase.rpc("umlivo_delete_request_message",{p_message_id:m.id});if(error)setToast(error.message);else setMessages(xs=>xs.map(x=>x.id===m.id?{...x,text:"Сообщение удалено",body:"Сообщение удалено",is_deleted:true}:x))};
 const notifyTyping=()=>{typingChannel.current?.send({type:"broadcast",event:"typing",payload:{sender_id:userId}})};
 const toggleTimer=async()=>{
  if(!session?.id||timerBusy)return;
  setTimerBusy(true);
  try{
   const action=session.session_paused_at?"resume_help_session":"pause_help_session";
   const {error}=await supabase.rpc(action,{p_request_id:session.id});
   if(error)throw error;
   const {data,error:loadError}=await supabase.from("requests").select("*").eq("id",session.id).single();
   if(loadError)throw loadError;
   setSession(current=>({...current,...data}));
   await refreshRequests();
   setToast(action==="pause_help_session"?"Таймер остановлен у обоих участников.":"Таймер продолжен у обоих участников.");
  }catch(error){setToast("Не удалось изменить таймер: "+error.message)}
  finally{setTimerBusy(false)}
 };
 const finish=()=>{if(session?.role!=="owner"){setToast("Завершить сессию и оставить отзыв может только создатель задания.");return}setReview(true)};
 const complete=async shouldRate=>{if(session?.role!=="owner"){setToast("Только создатель задания может завершить сессию и оставить отзыв.");return}const result=await supabase.rpc("complete_help_request",{p_request_id:session.id});if(result.error){setToast(result.error.message);return}if(shouldRate){const rated=await supabase.rpc("rate_help_request",{p_request_id:session.id,p_stars:stars});if(rated.error)setToast("Сессия завершена, но отзыв не сохранился: "+rated.error.message);else setToast("Сессия завершена, отзыв сохранён. Исполнителю начислен 1 Time Coin.");}else setToast("Сессия завершена без отзыва. Исполнителю начислен 1 Time Coin.");await refreshProfile(userId);await refreshRequests();setReview(false);setSession(null);setPage("feed");setSeconds(900)};
 const addTag=(type,value)=>{const v=value.trim();if(!v)return;const setter=type==="offer"?setOffers:setWants;setter(xs=>xs.includes(v)?xs:[...xs,v])};
 const uploadProfileImage=async(file,kind)=>{
  if(!file)return;
  const allowed=["image/jpeg","image/png","image/webp","image/gif"];
  if(!allowed.includes(file.type)){setToast("Можно загрузить JPG, PNG, WEBP или GIF.");return}
  if(file.size>5*1024*1024){setToast("Размер изображения не должен превышать 5 МБ.");return}
  const extension=({ "image/jpeg":"jpg","image/png":"png","image/webp":"webp","image/gif":"gif"})[file.type];
  const path=userId+"/"+kind+"-"+Date.now()+"."+extension;
  setToast("Загружаем изображение…");
  const {error}=await supabase.storage.from("umlivo-media").upload(path,file,{cacheControl:"3600",upsert:false,contentType:file.type});
  if(error){setToast("Не удалось загрузить изображение: "+error.message);return}
  const {data}=supabase.storage.from("umlivo-media").getPublicUrl(path);
  if(kind==="avatar")setAvatarUrl(data.publicUrl);else setCoverUrl(data.publicUrl);
  setToast(kind==="avatar"?"Аватар загружен.":"Обложка загружена.");
 };
 const time=String(Math.floor(seconds/60)).padStart(2,"0")+":"+String(seconds%60).padStart(2,"0");
 return <div className="app">
  {!userId&&loading&&<main className="auth-screen"><section className="auth-card" role="status" aria-live="polite"><div className="auth-logo umlivo-auth-logo"><span>u</span></div><small>UMLIVO</small><h1>Загружаем приложение…</h1><p>Проверяем вход и подключаемся к аккаунту. Если загрузка затянется, обнови страницу.</p><div style={{height:4,background:"#e8eff7",borderRadius:8,overflow:"hidden"}}><div style={{height:"100%",width:"45%",background:"#287ee8",borderRadius:8,animation:"umlivo-loading 1.2s ease-in-out infinite alternate"}}/></div></section></main>}
  {!userId&&!loading?<main className="auth-screen"><section className="auth-card"><div className="auth-logo umlivo-auth-logo"><span>u</span></div><small>UMLIVO</small><h1>{authMode==="signup"?"Создать аккаунт":"С возвращением"}</h1><p>{authMode==="signup"?"Зарегистрируйся, чтобы обмениваться знаниями и находить помощь.":"Войди в свой аккаунт Umlivo."}</p><form onSubmit={submitAuth}>{authMode==="signup"&&<label>Как тебя зовут<input value={authName} onChange={e=>setAuthName(e.target.value)} maxLength="30" placeholder="Имя" required/></label>}<label>Электронная почта<input type="email" value={email} onChange={e=>setEmail(e.target.value)} placeholder="name@example.com" autoComplete="email" required/></label><label>Пароль<input type="password" value={password} onChange={e=>setPassword(e.target.value)} placeholder="Минимум 6 символов" minLength="6" autoComplete={authMode==="signup"?"new-password":"current-password"} required/></label><button className="primary auth-submit" disabled={authBusy}>{authBusy?"Подождите…":authMode==="signup"?"Зарегистрироваться":"Войти"}</button></form>{authMode==="login"&&<button type="button" className="forgot-password" onClick={sendPasswordReset} disabled={resetBusy}>{resetBusy?"Отправляем письмо…":"Забыли пароль?"}</button>}{authMessage&&<div className="auth-message">{authMessage}</div>}<button className="auth-switch" onClick={()=>{setAuthMode(authMode==="signup"?"login":"signup");setAuthMessage("")}}>{authMode==="signup"?"Уже есть аккаунт? Войти":"Нет аккаунта? Зарегистрироваться"}</button></section></main>:null}
  {userId&&recoveryMode&&<main className="auth-screen"><section className="auth-card"><div className="auth-logo"><Lock/></div><small>UMLIVO</small><h1>Создать новый пароль</h1><p>Придумай новый пароль для своего аккаунта. После сохранения ты вернёшься в приложение.</p><form onSubmit={submitPasswordRecovery}><label>Новый пароль<input type="password" minLength="6" autoComplete="new-password" value={recoveryPassword} onChange={e=>setRecoveryPassword(e.target.value)} required placeholder="Минимум 6 символов"/></label><label>Повтори новый пароль<input type="password" minLength="6" autoComplete="new-password" value={recoveryConfirm} onChange={e=>setRecoveryConfirm(e.target.value)} required placeholder="Повтори пароль"/></label><button className="primary auth-submit">Сохранить новый пароль</button></form></section></main>}
  {userId&&!recoveryMode&&<>
  {maintenanceMode&&<div className="maintenance-banner">⚙️ Администратор включил уведомление о техническом обслуживании. Некоторые функции могут быть временно недоступны.</div>}
  <header className="topbar"><button className="brand" onClick={()=>{setPage("feed");setMoreNavOpen(false)}}><span className="brand-icon umlivo-brand-icon"><span>u</span></span>{appTitle}</button><nav><button className={page==="feed"?"active":""} onClick={()=>{setPage("feed");setMoreNavOpen(false)}}><Compass/>Лента</button><button className={page==="courses"?"active":""} onClick={()=>{setPage("courses");setMoreNavOpen(false)}}><ShoppingBag/>Обучение</button><button className={page==="hub"?"active":""} onClick={()=>{setPage("hub");setMoreNavOpen(false)}}><GraduationCap/>Наставники</button>{adminEnabled&&<button className={page==="admin"?"active":""} onClick={()=>{setPage("admin");setMoreNavOpen(false)}}><ShieldCheck/>Администрирование</button>}</nav><div className="top-right"><button className={"header-notifications "+(page==="hub"?"active":"")} onClick={()=>{setHubInitialTab("notifications");setPage("hub");setMoreNavOpen(false);window.scrollTo({top:0,behavior:"smooth"});}} aria-label={"Уведомления: "+hubUnreadCount}><Bell/>{hubUnreadCount>0&&<b>{hubUnreadCount>99?"99+":hubUnreadCount}</b>}</button><span className="coins"><Coins/> <b>{balance}</b> коинов</span><button type="button" className={"profile-trigger "+(page==="profile"?"is-active":"")} onClick={(event)=>{event.preventDefault();event.stopPropagation();setPage("profile");setMoreNavOpen(false);window.scrollTo({top:0,behavior:"smooth"});}} aria-label="Открыть профиль"><Avatar letter={name[0]||"Я"} src={avatarUrl}/><span className="profile-trigger-label">Профиль</span></button><button type="button" className={"icon-button "+(page==="settings"?"is-active":"")} onClick={(event)=>{event.preventDefault();event.stopPropagation();setPage("settings");setMoreNavOpen(false);window.scrollTo({top:0,behavior:"smooth"});}} aria-label="Настройки"><Settings/></button></div></header>
  <div className="mobile-bottom-nav" aria-label="Основная навигация">
    <button type="button" className={page==="feed"?"active":""} onClick={()=>{setPage("feed");setMoreNavOpen(false)}}><Compass/><span>Лента</span></button>
    <button type="button" className={page==="courses"?"active":""} onClick={()=>{setPage("courses");setMoreNavOpen(false)}}><ShoppingBag/><span>Обучение</span></button>
    <button type="button" className={page==="hub"?"active":""} onClick={()=>{setPage("hub");setMoreNavOpen(false)}}><GraduationCap/><span>Наставники</span></button>
    <button type="button" className={page==="profile"?"active":""} onClick={()=>{setPage("profile");setMoreNavOpen(false)}}><UserRound/><span>Профиль</span></button>
    <button type="button" className={moreNavOpen||page==="settings"||page==="admin"?"active":""} aria-expanded={moreNavOpen} aria-haspopup="menu" onClick={()=>setMoreNavOpen(value=>!value)}><MoreHorizontal/><span>Ещё</span></button>
  </div>
  {moreNavOpen&&<div className="mobile-more-menu" role="menu">
    <button role="menuitem" onClick={()=>{setPage("settings");setMoreNavOpen(false)}}><Settings/>Настройки аккаунта</button>
    {adminEnabled&&<button role="menuitem" onClick={()=>{setPage("admin");setMoreNavOpen(false)}}><ShieldCheck/>Панель администратора</button>}
  </div>}
  {page==="feed"&&<main className="container">{loading&&<div className="empty">Подключаемся к Umlivo…</div>}<section className="hero"><div><small>ОБМЕН ЗНАНИЯМИ · 15 МИНУТ</small><h1>У каждого есть чему<br/>научить другого.</h1><p>{appDescription}</p><button className="primary" onClick={()=>setShowCreate(true)}><Plus/>Создать запрос</button></div><div className="hero-art">🤝<span>💡</span><span>🎨</span></div></section>
   <div className="stats"><article><Coins/><b>{balance}</b><small>Твой баланс</small></article><article><HeartHandshake/><b>{requests.filter(r=>r.status==="open").length}</b><small>Открытых запросов</small></article><article><Clock3/><b>15 мин</b><small>Длительность помощи</small></article></div>
   {myActiveRequests.length>0&&<section className="my-active-requests"><div className="active-heading"><span>В РАБОТЕ</span><b>Мои задания</b></div>{myActiveRequests.map(r=><article className="active-request-card" key={r.id}><div><small className="active-status">Исполнитель найден</small><h3>{r.title}</h3><p className="active-person"><Avatar letter={r.helperInitials} src={r.helperAvatarUrl}/>Выполняет: <b>{r.helperName}</b></p></div><button className="primary" onClick={()=>openRequestChat(r)}><Send/> Открыть чат</button></article>)}</section>}{myAcceptedRequests.length>0&&<section className="my-active-requests accepted-requests"><div className="active-heading"><span>ТЫ ПОМОГАЕШЬ</span><b>Принятые мной задания</b></div>{myAcceptedRequests.map(r=><article className="active-request-card" key={r.id}><div><small className="active-status">Ты исполнитель</small><h3>{r.title}</h3><p className="active-person"><Avatar letter={r.initials} src={r.authorAvatarUrl}/>Заказчик: <b>{r.author}</b></p></div><button className="primary" onClick={()=>openRequestChat(r)}><Send/> Открыть чат</button></article>)}</section>}<section><div className="section-title"><div><h2>Кому нужна помощь?</h2><p>Выбери запрос и поделись своими знаниями.</p></div><button className="primary desktop" onClick={()=>setShowCreate(true)}><Plus/>Новый запрос</button></div>
    <label className="search"><Search/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Поиск по запросам и навыкам..."/></label>
    <div className="filters">{categories.map(c=><button key={c} className={filter===c?"selected":""} onClick={()=>setFilter(c)}>{c}</button>)}</div>
    <div className="requests">{visible.length?visible.map(r=><article className="request" key={r.id}><div className="request-info"><small className="tag">{r.category}</small><h3>{r.title}</h3><p>{r.description}</p><div className="author"><Avatar letter={r.initials} src={r.authorAvatarUrl}/>{r.author}<span><Star fill="currentColor"/> {r.authorReviewCount>0?r.authorRating.toFixed(1):"Нет оценок"}</span><small>· {r.authorReviewCount} отзывов</small></div></div><div className="request-action"><small><Clock3/> 15 минут · 1 коин</small>{r.owner_id===userId?<button className="secondary" disabled>Ваш запрос</button>:<button className="primary" onClick={()=>begin(r)}>Помочь за 15 минут <ArrowRight/></button>}</div></article>):<div className="empty">Ничего не найдено. Попробуй изменить поиск.</div>}</div>
   </section><footer>Каждая сессия длится 15 минут · Делись знаниями 💙</footer></main>}
  {page==="profile"&&<main className="container"><div className="page-title"><small>ТВОЯ СТРАНИЦА</small><h1>Мой профиль</h1><p>Расскажи сообществу, чем можешь помочь и чему хочешь научиться.</p></div><div className="profile-grid"><section className="panel profile-main"><div className="profile-level"><span>Уровень {level}</span><b>{xp} XP</b><div><i style={{width:(xp%100)+"%"}}/></div><small>До следующего уровня: {100-(xp%100)} XP</small></div><div className="profile-cover-preview">{coverUrl&&<img src={coverUrl} alt="Обложка профиля"/>}</div><label>Загрузить обложку (до 5 МБ)<input type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={e=>uploadProfileImage(e.target.files?.[0],"cover")}/></label><label>Ссылка на обложку профиля<input type="url" value={coverUrl} onChange={e=>setCoverUrl(e.target.value)} placeholder="https://example.com/cover.jpg"/></label><div className="profile-avatar"><Avatar letter={name[0]||"Я"} src={avatarUrl}/><span><b>{name}{isFounder&&founderBadgeVisible&&<em className="founder-badge">Основатель</em>}{teacherApproved&&<em className="teacher-badge">Учитель</em>}</b><small>{isFounder?"Основатель Umlivo":teacherApproved?"Учитель Umlivo":"Участник Umlivo"}</small></span></div><section className="panel profile-achievement-collection"><div className="section-title"><div><h3>🏆 Коллекция достижений</h3><p className="muted">Открывай награды за активность в Umlivo.</p></div><strong>{achievements.length}/10</strong></div><div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(145px,1fr))",gap:12,marginTop:14}}>{[
{ id:"first_steps",icon:"🌱",name:"Первые шаги",desc:"Набрать 10 XP" },
{ id:"learning_streak",icon:"📚",name:"100 XP",desc:"Набрать 100 XP" },
{ id:"knowledge_sharer",icon:"💡",name:"500 XP",desc:"Набрать 500 XP" },
{ id:"first_request",icon:"📝",name:"Первый запрос",desc:"Создать первый запрос" },
{ id:"first_helper",icon:"🤝",name:"Первый помощник",desc:"Завершить первое задание как помощник" },
{ id:"five_star",icon:"⭐",name:"Отличная работа",desc:"Получить первый отзыв 5/5" },
{ id:"help_ten_people",icon:"🌍",name:"Помогаю другим",desc:"Помочь 10 разным участникам" },
{ id:"first_lesson",icon:"🎓",name:"Первый урок",desc:"Провести первое занятие" },
{ id:"teacher_mentor",icon:"🏆",name:"Наставник",desc:"Получить 10 отзывов за занятия" },
{ id:"twenty_tasks",icon:"🔥",name:"Активный участник",desc:"Завершить 20 заданий" }
].map(a=>{const earned=achievements.includes(a.id);return <article key={a.id} title={a.desc} style={{border:"1px solid var(--border,#e5e7eb)",borderRadius:14,padding:12,opacity:earned?1:.48,background:earned?"var(--surface,#fff)":"var(--surface-muted,#f5f6f8)"}}><div style={{fontSize:25,marginBottom:7}}>{a.icon}</div><b style={{display:"block",fontSize:13}}>{a.name}</b><small style={{display:"block",marginTop:5,color:"var(--muted,#737b89)"}}>{a.desc}</small><small style={{display:"block",marginTop:8,fontWeight:700,color:earned?"#16865b":"var(--muted,#737b89)"}}>{earned?"Получено":"Ещё не получено"}</small></article>})}</div></section><label>Имя<input value={name} onChange={e=>setName(e.target.value)} maxLength="30"/></label><label><Camera/> Загрузить аватар (до 5 МБ)<input type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={e=>uploadProfileImage(e.target.files?.[0],"avatar")}/></label><label><Camera/> Ссылка на фото профиля<input type="url" value={avatarUrl} onChange={e=>setAvatarUrl(e.target.value)} placeholder="https://example.com/avatar.jpg"/></label><label>О себе<textarea rows="4" value={bio} onChange={e=>setBio(e.target.value)} maxLength="300" placeholder="Расскажи о себе и своих интересах"/></label><p className="muted">Изменения профиля автоматически сохраняются в Supabase.</p></section><section className="panel"><h3>Баланс Time Coins</h3><strong className="balance-large">🪙 {balance}</strong><p className="muted">1 коин — одна 15-минутная помощь.</p></section><SkillBox title="Могу помочь с" values={offers} add={v=>addTag("offer",v)} remove={v=>setOffers(xs=>xs.filter(x=>x!==v))}/><SkillBox title="Хочу научиться" values={wants} add={v=>addTag("want",v)} remove={v=>setWants(xs=>xs.filter(x=>x!==v))}/></div><section className="panel profile-reviews"><h3>Рейтинг и отзывы</h3><div className="profile-rating-summary"><strong><Star fill="currentColor"/> {profileRating.count?profileRating.average.toFixed(1):"Нет оценок"}</strong><span>{profileRating.count} {profileRating.count===1?"отзыв":profileRating.count>=2&&profileRating.count<=4?"отзыва":"отзывов"}</span></div>{profileReviews.map((r,i)=><article key={i}><b>Оценка: {r.rating}/5</b><p>{r.comment||"Пользователь оставил оценку без комментария."}</p><small>{new Date(r.created_at).toLocaleDateString("ru-RU")}</small></article>)}{!profileReviews.length&&<p className="muted">Отзывы появятся после завершённых занятий и заданий.</p>}</section></main>}
  {page==="courses"&&<Suspense fallback={<main className="container"><div className="empty">Открываем учебный центр…</div></main>}><CourseCenter userId={userId} teacherApproved={teacherApproved} onToast={setToast}/></Suspense>}
  {page==="hub"&&<Suspense fallback={<main className="container"><div className="empty">Загружаем раздел наставников…</div></main>}><UmlivoHub userId={userId} isFounder={isFounder} teacherApproved={teacherApproved} initialTab={hubInitialTab} onToast={setToast} onBalanceChanged={()=>refreshProfile(userId)}/></Suspense>}
   {page==="settings"&&<main className="container"><div className="page-title"><small>УПРАВЛЕНИЕ АККАУНТОМ</small><h1>Настройки</h1><p>Настрой профиль и параметры входа в Umlivo.</p></div><div className="settings-grid"><section className="panel"><h3><UserRound/> Приватность профиля</h3><label className="toggle-row"><span><b>Публичный профиль</b><small>Другие участники могут видеть имя и навыки.</small></span><input type="checkbox" checked={profilePublic} onChange={e=>setProfilePublic(e.target.checked)}/></label>{isFounder&&<label className="toggle-row"><span><b>Показывать отметку «Основатель»</b><small>Отображать отметку рядом с именем в профиле.</small></span><input type="checkbox" checked={founderBadgeVisible} onChange={e=>setFounderBadgeVisible(e.target.checked)}/></label>}</section><section className="panel"><h3><Mail/> Электронная почта</h3><label>Новый адрес<input type="email" value={emailDraft} onChange={e=>setEmailDraft(e.target.value)} placeholder="name@example.com"/></label><button className="secondary" onClick={async()=>{const {error}=await supabase.auth.updateUser({email:emailDraft.trim()});setToast(error?error.message:"Проверь новую почту и подтверди изменение адреса.")}}><Save/> Изменить почту</button></section><section className="panel"><h3><Lock/> Изменить пароль</h3><label>Новый пароль<input type="password" minLength="6" value={newPassword} onChange={e=>setNewPassword(e.target.value)} placeholder="Минимум 6 символов"/></label><button className="secondary" disabled={newPassword.length<6} onClick={async()=>{const {error}=await supabase.auth.updateUser({password:newPassword});setToast(error?error.message:"Пароль успешно изменён.");if(!error)setNewPassword("")}}><Save/> Сохранить пароль</button></section><section className="panel danger-panel"><h3><LogOut/> Выход из аккаунта</h3><p className="muted">Ты сможешь войти снова с помощью электронной почты и пароля.</p><button className="danger-button" onClick={async()=>{const {error}=await supabase.auth.signOut();if(error)setToast(error.message);else{setPage("feed");setToast("Ты вышел из аккаунта.")}}}><LogOut/> Выйти</button></section></div></main>}
  {page==="admin"&&adminEnabled&&<Suspense fallback={<main className="container"><div className="empty">Открываем панель администратора…</div></main>}><AdminPanel onToast={setToast} isFounder={isFounder}/></Suspense>}
  {page==="session"&&session&&<main className="session container"><button className="back" onClick={()=>setPage("feed")}>← Назад к запросам</button><div className="session-grid"><section className="panel timer-panel"><small>15-МИНУТНАЯ СЕССИЯ</small><h2>Время помогать!</h2><div className="timer">{time}</div><p className="muted">{session.role==="owner"?`Исполнитель: ${session.helperName||"участник"}`:`Задание пользователя ${session.author}`}</p>{<button className="secondary full" disabled={timerBusy||seconds===0} onClick={toggleTimer}>{timerBusy?"Сохраняем…":session.session_paused_at?<><Play/> Продолжить таймер</>:<><Pause/> Пауза таймера</>}</button>}{session.role==="owner"?<button className="primary full" onClick={finish}>Завершить сессию и оценить</button>:<p className="notice">Завершить сессию и оставить отзыв может только создатель задания.</p>}</section><section className="panel chat"><header><Avatar letter={session.role==="owner"?session.helperInitials:session.initials} src={session.role==="owner"?session.helperAvatarUrl:session.authorAvatarUrl}/><b>{session.role==="owner"?session.helperName:session.author}</b></header><div className="messages">{messages.map(m=><div className={m.mine?"message mine":"message"} key={m.id}>{m.reply_to&&<small className="message-reply">Ответ на сообщение</small>}<span>{m.text}{m.edited_at&&!m.is_deleted?" · изменено":""}</span>{m.attachment_url&&<a href={m.attachment_url} target="_blank" rel="noreferrer"><img className="chat-attachment" src={m.attachment_url} alt="Вложение"/></a>}{m.mine&&m.read_at&&<small className="read-receipt">Прочитано</small>}<div className="message-tools"><button type="button" onClick={()=>setReplyTo(m)}>Ответить</button>{m.mine&&!m.is_deleted&&<><button type="button" onClick={()=>editChatMessage(m)}>Изменить</button><button type="button" onClick={()=>deleteChatMessage(m)}>Удалить</button></>}</div></div>)}</div>{typing&&<small className="typing-indicator">Собеседник печатает…</small>}{replyTo&&<div className="replying-to">Ответ на: {replyTo.text.slice(0,80)} <button type="button" onClick={()=>setReplyTo(null)}>×</button></div>}<form onSubmit={send}><input value={draft} onChange={e=>{setDraft(e.target.value);notifyTyping()}} maxLength="2000" placeholder="Напишите сообщение..."/><button className="primary"><Send/></button></form><label className="chat-attachment-input">Ссылка на изображение (HTTPS)<input type="url" value={attachmentUrl} onChange={e=>setAttachmentUrl(e.target.value)} placeholder="https://…"/></label><small className="muted">Сообщения, ответы, вложения и отметки о прочтении синхронизируются между участниками.</small></section></div></main>}
  {showCreate&&<Modal title="Создать запрос" subtitle="Опиши задачу — сообщество найдёт решение." onClose={()=>setShowCreate(false)}><form onSubmit={addRequest}><label>Заголовок<input name="title" required maxLength="90" placeholder="Например, помогите с Excel"/></label><label>Описание<textarea name="description" required rows="4" maxLength="500" placeholder="Что нужно сделать?"/></label><label>Категория<select name="category">{categories.slice(1).map(c=><option key={c}>{c}</option>)}</select></label><p className="notice">🪙 При публикации резервируется 1 коин. Баланс: {balance}</p><div className="modal-actions"><button type="button" className="secondary" onClick={()=>setShowCreate(false)}>Отмена</button><button className="primary" disabled={balance<1}>Опубликовать</button></div></form></Modal>}
  {review&&<Modal title="Как прошла помощь?" subtitle="Оцени совместную работу." onClose={()=>setReview(false)}><div className="star-picker">{[1,2,3,4,5].map(n=><button key={n} className={n<=stars?"on":""} onClick={()=>setStars(n)}>★</button>)}</div><div className="modal-actions"><button className="secondary" onClick={()=>complete(false)}>Завершить без отзыва</button><button className="primary" onClick={()=>complete(true)}>Отправить отзыв</button></div></Modal>}
  {toast&&<div className="toast">{toast}</div>}
  <button className="mobile-add" onClick={()=>setShowCreate(true)} aria-label="Создать запрос"><Plus/></button>
  </>}
 </div>
}
function SkillBox({title,values,add,remove}){const [value,setValue]=useState("");return <section className="panel skill-box"><h3>{title}</h3><div className="tags">{values.map(v=><span key={v}>{v}<button onClick={()=>remove(v)}>×</button></span>)}</div><form onSubmit={e=>{e.preventDefault();add(value);setValue("")}}><input value={value} onChange={e=>setValue(e.target.value)} placeholder="Добавить навык" maxLength="24"/><button className="secondary">Добавить</button></form></section>}
