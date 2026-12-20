import React, { useEffect, useMemo, useState } from "react";
import { supabase } from "./lib/supabase.js";
import { ShieldCheck, Users, Coins, Settings, Search, Save, RefreshCw, Plus, Minus } from "lucide-react";

export default function AdminPanel({ onToast }) {
  const [allowed, setAllowed] = useState(null);
  const [users, setUsers] = useState([]);
  const [settings, setSettings] = useState({ app_name: "SkillSwap 15", description: "Обмен знаниями за 15 минут", registration_enabled: true, maintenance_mode: false });
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const [coinAmounts, setCoinAmounts] = useState({});
  const [coinReasons, setCoinReasons] = useState({});
  const [tab, setTab] = useState("users");

  const load = async () => {
    setBusy(true);
    try {
      const [access, people, config] = await Promise.all([
        supabase.rpc("is_skill_swap_admin"),
        supabase.rpc("admin_list_users"),
        supabase.rpc("admin_get_settings")
      ]);
      if (access.error) throw access.error;
      setAllowed(Boolean(access.data));
      if (!access.data) return;
      if (people.error) throw people.error;
      if (config.error) throw config.error;
      setUsers(people.data || []);
      if (config.data) setSettings(config.data);
    } catch (error) {
      onToast?.("Ошибка панели администратора: " + error.message);
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => { load(); }, []);

  const filtered = useMemo(() => users.filter(user =>
    [user.display_name, user.email, user.user_id].join(" ").toLowerCase().includes(query.toLowerCase())
  ), [users, query]);

  const adjustCoins = async user => {
    const amount = Number(coinAmounts[user.user_id]);
    const reason = (coinReasons[user.user_id] || "").trim();
    if (!Number.isInteger(amount) || amount === 0) return onToast?.("Укажи целое число коинов, отличное от нуля.");
    if (!reason) return onToast?.("Укажи причину изменения баланса.");
    setBusy(true);
    const { error } = await supabase.rpc("admin_adjust_coins", {
      p_user_id: user.user_id, p_amount: amount, p_reason: reason
    });
    setBusy(false);
    if (error) return onToast?.("Не удалось изменить баланс: " + error.message);
    setCoinAmounts(current => ({ ...current, [user.user_id]: "" }));
    setCoinReasons(current => ({ ...current, [user.user_id]: "" }));
    onToast?.("Баланс пользователя обновлён.");
    await load();
  };

  const saveSettings = async () => {
    setBusy(true);
    const { error } = await supabase.rpc("admin_update_settings", {
      p_app_name: settings.app_name,
      p_description: settings.description,
      p_registration_enabled: settings.registration_enabled,
      p_maintenance_mode: settings.maintenance_mode
    });
    setBusy(false);
    if (error) return onToast?.("Не удалось сохранить настройки: " + error.message);
    onToast?.("Настройки приложения сохранены.");
    await load();
  };

  if (allowed === null) return <main className="container"><div className="empty">Проверяем права администратора…</div></main>;
  if (!allowed) return <main className="container"><section className="panel"><h2>Доступ запрещён</h2><p className="muted">Этот раздел доступен только администратору SkillSwap.</p></section></main>;

  return <main className="container admin-page">
    <div className="page-title admin-title"><small>СИСТЕМНОЕ УПРАВЛЕНИЕ</small><h1><ShieldCheck/> Панель администратора</h1><p>Управление участниками, Time Coins и параметрами приложения.</p></div>
    <div className="admin-stats">
      <article><Users/><b>{users.length}</b><small>Пользователей</small></article>
      <article><Coins/><b>{users.reduce((sum, user) => sum + Number(user.coins || 0), 0)}</b><small>Коинов на счетах</small></article>
    </div>
    <div className="admin-tabs">
      <button className={tab === "users" ? "active" : ""} onClick={() => setTab("users")}><Users/> Пользователи</button>
      <button className={tab === "settings" ? "active" : ""} onClick={() => setTab("settings")}><Settings/> Настройки приложения</button>
      <button className="admin-refresh" onClick={load} disabled={busy}><RefreshCw/> Обновить</button>
    </div>
    {tab === "users" ? <section className="panel admin-users">
      <div className="admin-section-heading"><div><h2>Все пользователи</h2><p className="muted">Поиск по имени, email или ID. Изменения баланса записываются в журнал.</p></div></div>
      <label className="search admin-search"><Search/><input value={query} onChange={event => setQuery(event.target.value)} placeholder="Найти пользователя…"/></label>
      <div className="admin-user-list">
        {filtered.map(user => <article className="admin-user" key={user.user_id}>
          <div className="admin-user-main">
            <div className="admin-user-avatar">{(user.display_name || user.email || "U")[0].toUpperCase()}</div>
            <div className="admin-user-info"><b>{user.display_name || "Без имени"}</b><span>{user.email || "Email не указан"}</span><small>{user.user_id}</small></div>
            <div className="admin-user-balance"><Coins/><b>{user.coins}</b></div>
          </div>
          <div className="admin-user-actions">
            <label>Количество коинов<input type="number" step="1" value={coinAmounts[user.user_id] ?? ""} onChange={event => setCoinAmounts(current => ({ ...current, [user.user_id]: event.target.value }))} placeholder="Например, 5 или -2"/></label>
            <label>Причина<input value={coinReasons[user.user_id] ?? ""} onChange={event => setCoinReasons(current => ({ ...current, [user.user_id]: event.target.value }))} maxLength="160" placeholder="Причина начисления или списания"/></label>
            <button className="primary" disabled={busy} onClick={() => adjustCoins(user)}><Coins/> Изменить баланс</button>
          </div>
          <details className="admin-user-details"><summary>Данные профиля</summary><div><p><b>О себе:</b> {user.bio || "Не заполнено"}</p><p><b>Может помочь:</b> {(user.skills_offered || []).join(", ") || "—"}</p><p><b>Хочет научиться:</b> {(user.skills_wanted || []).join(", ") || "—"}</p><p><b>Профиль:</b> {user.profile_public ? "Публичный" : "Скрытый"}</p><p><b>Регистрация:</b> {user.created_at ? new Date(user.created_at).toLocaleString() : "—"}</p></div></details>
        </article>)}
        {!filtered.length && <div className="empty">Пользователи не найдены.</div>}
      </div>
    </section> : <section className="panel admin-settings">
      <h2><Settings/> Настройки приложения</h2>
      <label>Название приложения<input value={settings.app_name || ""} onChange={event => setSettings(current => ({ ...current, app_name: event.target.value }))} maxLength="60"/></label>
      <label>Описание приложения<textarea rows="3" value={settings.description || ""} onChange={event => setSettings(current => ({ ...current, description: event.target.value }))} maxLength="240"/></label>
      <label className="toggle-row"><span><b>Регистрация новых пользователей</b><small>Настройка сохраняется в базе данных.</small></span><input type="checkbox" checked={Boolean(settings.registration_enabled)} onChange={event => setSettings(current => ({ ...current, registration_enabled: event.target.checked }))}/></label>
      <label className="toggle-row"><span><b>Режим обслуживания</b><small>Флаг режима обслуживания для будущих системных ограничений.</small></span><input type="checkbox" checked={Boolean(settings.maintenance_mode)} onChange={event => setSettings(current => ({ ...current, maintenance_mode: event.target.checked }))}/></label>
      <button className="primary" onClick={saveSettings} disabled={busy}><Save/> Сохранить настройки</button>
    </section>}
  </main>;
}
