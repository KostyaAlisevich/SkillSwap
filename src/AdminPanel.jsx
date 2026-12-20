import React, { useEffect, useMemo, useState } from "react";
import { supabase } from "./lib/supabase.js";
import { ShieldCheck, Users, Coins, Settings, Search, Save, RefreshCw, Plus, Minus, LayoutDashboard, ClipboardList, Star, History, Ban, CheckCircle, Trash2, RotateCcw } from "lucide-react";

const money = value => Number(value || 0).toLocaleString("ru-RU", { maximumFractionDigits: 2 });
const date = value => value ? new Date(value).toLocaleString("ru-RU") : "—";

export default function AdminPanel({ onToast }) {
  const [allowed,setAllowed]=useState(null),[users,setUsers]=useState([]),[requests,setRequests]=useState([]);
  const [settings,setSettings]=useState({app_name:"Umlivo",description:"Обменивайся навыками, помогай другим и развивайся вместе.",registration_enabled:true,maintenance_mode:false});
  const [stats,setStats]=useState({}),[logs,setLogs]=useState([]),[reports,setReports]=useState([]),[query,setQuery]=useState("");
  const [busy,setBusy]=useState(false),[tab,setTab]=useState("overview");
  const [coinAmounts,setCoinAmounts]=useState({}),[coinReasons,setCoinReasons]=useState({}),[profileEdits,setProfileEdits]=useState({});
  const [suspendReasons,setSuspendReasons]=useState({});

  const load=async()=>{
    setBusy(true);
    try{
      const access=await supabase.rpc("is_skill_swap_admin");
      if(access.error)throw access.error;
      setAllowed(Boolean(access.data));
      if(!access.data)return;
      const [u,r,c,s,l,p]=await Promise.all([
        supabase.rpc("admin_list_users"),supabase.rpc("admin_list_requests"),
        supabase.rpc("admin_get_stats"),supabase.rpc("admin_get_settings"),supabase.rpc("admin_list_logs",{p_limit:100}),
        supabase.rpc("admin_list_user_reports")
      ]);
      for(const result of [u,r,c,s,l,p])if(result.error)throw result.error;
      setUsers(u.data||[]);setRequests(r.data||[]);setStats(c.data||{});
      if(s.data)setSettings(s.data);setLogs(l.data||[]);setReports(p.data||[]);
    }catch(error){onToast?.("Ошибка панели администратора: "+error.message)}
    finally{setBusy(false)}
  };
  useEffect(()=>{load()},[]);

  const filteredUsers=useMemo(()=>users.filter(u=>[u.display_name,u.email,u.user_id].join(" ").toLowerCase().includes(query.toLowerCase())),[users,query]);
  const filteredRequests=useMemo(()=>requests.filter(r=>[r.title,r.description,r.owner_name,r.helper_name,r.category].join(" ").toLowerCase().includes(query.toLowerCase())),[requests,query]);

  const adjustCoins=async user=>{
    const amount=Number(coinAmounts[user.user_id]),reason=(coinReasons[user.user_id]||"").trim();
    if(!Number.isFinite(amount)||amount===0||Math.abs(amount)>100000)return onToast?.("Укажи корректное количество коинов.");
    if(!reason)return onToast?.("Укажи причину изменения баланса.");
    setBusy(true);const {error}=await supabase.rpc("admin_adjust_coins",{p_user_id:user.user_id,p_amount:amount,p_reason:reason});setBusy(false);
    if(error)return onToast?.("Не удалось изменить баланс: "+error.message);
    setCoinAmounts(v=>({...v,[user.user_id]:""}));setCoinReasons(v=>({...v,[user.user_id]:""}));onToast?.("Баланс обновлён.");await load();
  };
  const saveUserProfile=async user=>{
    const edit=profileEdits[user.user_id]||user;setBusy(true);
    const {error}=await supabase.rpc("admin_update_user_profile",{p_user_id:user.user_id,p_display_name:edit.display_name||"",p_bio:edit.bio||"",p_skills_offered:typeof edit.skills_offered==="string"?edit.skills_offered.split(",").map(x=>x.trim()).filter(Boolean):(edit.skills_offered||[]),p_skills_wanted:typeof edit.skills_wanted==="string"?edit.skills_wanted.split(",").map(x=>x.trim()).filter(Boolean):(edit.skills_wanted||[]),p_avatar_url:edit.avatar_url||"",p_profile_public:Boolean(edit.profile_public)});
    setBusy(false);if(error)return onToast?.("Ошибка профиля: "+error.message);onToast?.("Профиль сохранён.");await load();
  };
  const toggleSuspension=async user=>{
    const next=!user.is_suspended;const reason=(suspendReasons[user.user_id]||"").trim();
    if(next&&!reason)return onToast?.("Укажи причину блокировки.");
    if(!window.confirm(next?"Заблокировать этого пользователя?":"Разблокировать этого пользователя?"))return;
    setBusy(true);const {error}=await supabase.rpc("admin_set_user_suspension",{p_user_id:user.user_id,p_suspended:next,p_reason:reason});setBusy(false);
    if(error)return onToast?.("Не удалось изменить статус: "+error.message);onToast?.(next?"Пользователь заблокирован.":"Пользователь разблокирован.");await load();
  };
  const moderateRequest=async(request,action)=>{
    const labels={delete:"Удалить задание без возможности восстановления?",complete:"Завершить это задание?",reopen:"Вернуть задание в открытые?"};
    if(!window.confirm(labels[action]))return;
    setBusy(true);const {error}=await supabase.rpc("admin_moderate_request",{p_request_id:request.request_id,p_action:action});setBusy(false);
    if(error)return onToast?.("Ошибка модерации: "+error.message);onToast?.("Действие выполнено.");await load();
  };
  const reviewReport=async(report,status)=>{setBusy(true);const {error}=await supabase.rpc("admin_review_user_report",{p_report_id:report.report_id,p_status:status});setBusy(false);if(error)return onToast?.("Не удалось обновить жалобу: "+error.message);onToast?.("Статус жалобы обновлён.");await load();};
  const saveSettings=async()=>{
    setBusy(true);const {error}=await supabase.rpc("admin_update_settings",{p_app_name:settings.app_name,p_description:settings.description,p_registration_enabled:settings.registration_enabled,p_maintenance_mode:settings.maintenance_mode});setBusy(false);
    if(error)return onToast?.("Не удалось сохранить настройки: "+error.message);onToast?.("Настройки сохранены.");await load();
  };

  if(allowed===null)return <main className="container"><div className="empty">Проверяем права администратора…</div></main>;
  if(!allowed)return <main className="container"><section className="panel"><h2>Доступ запрещён</h2><p className="muted">Этот раздел доступен только администратору.</p></section></main>;
  const nav=[["overview",LayoutDashboard,"Обзор"],["users",Users,"Пользователи"],["requests",ClipboardList,"Задания"],["reports",Ban,"Жалобы"],["logs",History,"Журнал действий"],["settings",Settings,"Настройки"]];
  return <main className="container admin-page">
    <div className="page-title admin-title"><small>СИСТЕМНОЕ УПРАВЛЕНИЕ</small><h1><ShieldCheck/> Панель администратора</h1><p>Управление Umlivo, пользователями, заданиями и балансами.</p></div>
    <div className="admin-tabs">{nav.map(([id,Icon,label])=><button key={id} className={tab===id?"active":""} onClick={()=>{setTab(id);setQuery("")}}><Icon/>{label}</button>)}<button className="admin-refresh" onClick={load} disabled={busy}><RefreshCw/> Обновить</button></div>
    {tab==="overview"&&<><div className="admin-stats">
      <article><Users/><b>{stats.users??users.length}</b><small>Пользователей</small></article>
      <article><Coins/><b>{money(stats.coins)}</b><small>Time Coins на счетах</small></article>
      <article><ClipboardList/><b>{stats.requests??requests.length}</b><small>Всего заданий</small></article>
      <article><CheckCircle/><b>{stats.completed_requests??0}</b><small>Завершено</small></article>
      <article><Ban/><b>{stats.suspended??0}</b><small>Заблокировано</small></article>
      <article><Star/><b>{money(stats.average_rating)}</b><small>Средняя оценка</small></article>
    </div><section className="panel admin-overview"><h2>Активность платформы</h2><div className="admin-metrics"><span>Новые пользователи за 7 дней <b>{stats.new_users_7d??0}</b></span><span>Открытые задания <b>{stats.open_requests??0}</b></span><span>Активные сессии <b>{stats.active_requests??0}</b></span><span>Всего отзывов-оценок <b>{stats.reviews??0}</b></span></div><p className="muted">Статистика обновляется из базы данных Supabase.</p></section></>}
    {tab==="users"&&<section className="panel admin-users"><div className="admin-section-heading"><div><h2>Пользователи ({filteredUsers.length})</h2><p className="muted">Баланс поддерживает дробные значения, например 8,5.</p></div></div><label className="search admin-search"><Search/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Поиск по имени, email или ID…"/></label><div className="admin-user-list">
      {filteredUsers.map(user=><article className="admin-user" key={user.user_id}><div className="admin-user-main"><div className="admin-user-avatar">{(user.display_name||user.email||"U")[0].toUpperCase()}{user.avatar_url?<img src={user.avatar_url} alt="" onError={e=>{e.currentTarget.style.display="none"}}/>:null}</div><div className="admin-user-info"><b>{user.display_name||"Без имени"} {user.is_admin&&<em className="admin-role">{(user.email||"").toLowerCase()==="alisevickonstantin@gmail.com"?"Основатель":"Администратор"}</em>}</b><span>{user.email||"Email не указан"}</span><small>{user.user_id}</small><small>Регистрация: {date(user.created_at)}</small></div><div className="admin-user-balance"><Coins/><b>{money(user.coins)}</b></div></div>
      <div className="admin-user-actions"><label>Изменить баланс<input type="number" step="0.01" value={coinAmounts[user.user_id]??""} onChange={e=>setCoinAmounts(v=>({...v,[user.user_id]:e.target.value}))} placeholder="Например, 0.5 или -1"/></label><label>Причина<input value={coinReasons[user.user_id]??""} onChange={e=>setCoinReasons(v=>({...v,[user.user_id]:e.target.value}))} maxLength="160" placeholder="Причина начисления/списания"/></label><button className="primary" disabled={busy||user.is_admin} onClick={()=>adjustCoins(user)}><Coins/> Применить</button></div>
      {!user.is_admin&&<div className="admin-user-actions admin-suspension"><label>Причина блокировки<input value={suspendReasons[user.user_id]??""} onChange={e=>setSuspendReasons(v=>({...v,[user.user_id]:e.target.value}))} placeholder="Укажи причину"/></label><button className={user.is_suspended?"secondary":"danger"} disabled={busy} onClick={()=>toggleSuspension(user)}>{user.is_suspended?<><CheckCircle/> Разблокировать</>:<><Ban/> Заблокировать</>}</button></div>}
      <details className="admin-user-details"><summary>Редактировать профиль</summary>{(()=>{const edit=profileEdits[user.user_id]||user;const set=(key,value)=>setProfileEdits(v=>({...v,[user.user_id]:{...(v[user.user_id]||user),[key]:value}}));return <div className="admin-edit-profile"><label>Имя<input value={edit.display_name||""} onChange={e=>set("display_name",e.target.value)} maxLength="30"/></label><label>О себе<textarea rows="2" value={edit.bio||""} onChange={e=>set("bio",e.target.value)} maxLength="300"/></label><label>Может помочь<input value={Array.isArray(edit.skills_offered)?edit.skills_offered.join(", "):edit.skills_offered||""} onChange={e=>set("skills_offered",e.target.value)}/></label><label>Хочет научиться<input value={Array.isArray(edit.skills_wanted)?edit.skills_wanted.join(", "):edit.skills_wanted||""} onChange={e=>set("skills_wanted",e.target.value)}/></label><label>HTTPS-ссылка на аватар<input type="url" value={edit.avatar_url||""} onChange={e=>set("avatar_url",e.target.value)}/></label><label className="toggle-row"><span>Публичный профиль</span><input type="checkbox" checked={Boolean(edit.profile_public)} onChange={e=>set("profile_public",e.target.checked)}/></label><button className="secondary" disabled={busy} onClick={()=>saveUserProfile(user)}><Save/> Сохранить профиль</button></div>})()}</details></article>)}
      {!filteredUsers.length&&<div className="empty">Пользователи не найдены.</div>}</div></section>}
    {tab==="requests"&&<section className="panel admin-requests"><div className="admin-section-heading"><div><h2>Модерация заданий ({filteredRequests.length})</h2><p className="muted">Просмотр, завершение, повторное открытие и удаление заданий.</p></div></div><label className="search admin-search"><Search/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Поиск по заданию, категории или участнику…"/></label><div className="admin-request-list">{filteredRequests.map(r=><article className="admin-request" key={r.request_id}><div><span className="tag">{r.category}</span><b>{r.title}</b><p>{r.description}</p><small>Автор: {r.owner_name} · Исполнитель: {r.helper_name||"—"}</small><small>Статус: {r.status} · Оценка: {money(r.rating)} ({r.reviews} отзывов) · {date(r.created_at)}</small></div><div className="admin-request-actions">{r.status!=="completed"&&<button className="secondary" disabled={busy} onClick={()=>moderateRequest(r,"complete")}><CheckCircle/> Завершить</button>}{r.status!=="open"&&<button className="secondary" disabled={busy} onClick={()=>moderateRequest(r,"reopen")}><RotateCcw/> Открыть заново</button>}<button className="danger" disabled={busy} onClick={()=>moderateRequest(r,"delete")}><Trash2/> Удалить</button></div></article>)}{!filteredRequests.length&&<div className="empty">Задания не найдены.</div>}</div></section>}
    {tab==="reports"&&<section className="panel admin-logs"><h2>Жалобы пользователей ({reports.length})</h2><p className="muted">Сообщения о нарушениях и обращения на модерацию.</p>{reports.map(report=><article className="admin-log" key={report.report_id}><b>{report.reporter_name} → {report.reported_name||"объект"}</b><span>{report.reason}</span><small>Статус: {report.status} · {date(report.created_at)} · ID: {report.report_id}</small><div className="admin-request-actions"><button className="secondary" disabled={busy} onClick={()=>reviewReport(report,"reviewing")}>На проверке</button><button className="primary" disabled={busy} onClick={()=>reviewReport(report,"resolved")}>Решено</button><button className="danger" disabled={busy} onClick={()=>reviewReport(report,"rejected")}>Отклонить</button></div></article>)}{!reports.length&&<div className="empty">Жалоб пока нет.</div>}</section>}
    {tab==="logs"&&<section className="panel admin-logs"><h2>Журнал действий</h2><p className="muted">Последние 100 административных операций.</p>{logs.map(log=><article className="admin-log" key={log.id}><b>{log.action}</b><span>{log.actor_email||"Системная операция"} · {log.target_type}: {log.target_id||"—"}</span><small>{date(log.created_at)}</small>{log.details&&Object.keys(log.details).length>0&&<code>{JSON.stringify(log.details)}</code>}</article>)}{!logs.length&&<div className="empty">Записей пока нет.</div>}</section>}
    {tab==="settings"&&<section className="panel admin-settings"><h2><Settings/> Настройки приложения</h2><label>Название приложения<input value={settings.app_name||""} onChange={e=>setSettings(v=>({...v,app_name:e.target.value}))} maxLength="60"/></label><label>Описание приложения<textarea rows="3" value={settings.description||""} onChange={e=>setSettings(v=>({...v,description:e.target.value}))} maxLength="240"/></label><label className="toggle-row"><span><b>Регистрация новых пользователей</b><small>Запретит создание новых аккаунтов.</small></span><input type="checkbox" checked={Boolean(settings.registration_enabled)} onChange={e=>setSettings(v=>({...v,registration_enabled:e.target.checked}))}/></label><label className="toggle-row"><span><b>Режим технического обслуживания</b><small>Показывает предупреждение на экране входа.</small></span><input type="checkbox" checked={Boolean(settings.maintenance_mode)} onChange={e=>setSettings(v=>({...v,maintenance_mode:e.target.checked}))}/></label><button className="primary" onClick={saveSettings} disabled={busy}><Save/> Сохранить настройки</button></section>}
  </main>;
}
