import { useEffect, useMemo, useState } from "react";
import { ArrowRight, Clock3, Coins, Compass, HeartHandshake, Plus, Search, Send, Star, UserRound, X } from "lucide-react";

const KEY = "skillswap15.app.v1";
const categories = ["Все", "Работа и учёба", "Языки", "Дом и хобби", "Технологии", "Творчество", "Другое"];
const examples = [
  {id:"a1",title:"Помогите разобраться со сводной таблицей в Excel",description:"Хочу научиться группировать данные и строить сводную таблицу.",category:"Работа и учёба",author:"Алина",initials:"А",rating:4.9,reviews:18,createdAt:Date.now()-300000},
  {id:"a2",title:"Проверить короткое резюме на английском",description:"Нужен взгляд со стороны и несколько советов по формулировкам.",category:"Языки",author:"Марк",initials:"М",rating:4.8,reviews:12,createdAt:Date.now()-700000},
  {id:"a3",title:"Как ухаживать за комнатным растением?",description:"Подскажите, как выбрать место и как часто поливать монстеру.",category:"Дом и хобби",author:"София",initials:"С",rating:5,reviews:7,createdAt:Date.now()-1200000},
  {id:"a4",title:"Помогите выбрать ноутбук для учёбы",description:"Нужен ноутбук для браузера и документов. На что смотреть?",category:"Технологии",author:"Даниил",initials:"Д",rating:4.7,reviews:23,createdAt:Date.now()-2000000}
];
function readSaved(){try{return JSON.parse(localStorage.getItem(KEY)||"null")}catch{return null}}
function Avatar({letter}){return <span className="avatar">{letter}</span>}
function Modal({title,subtitle,onClose,children}){return <div className="overlay" onMouseDown={e=>e.target===e.currentTarget&&onClose()}><section className="modal"><header className="modal-head"><div><small>SKILLSWAP 15</small><h2>{title}</h2><p>{subtitle}</p></div><button className="close" onClick={onClose}><X/></button></header>{children}</section></div>}
export default function App(){
 const saved=useMemo(readSaved,[]);
 const [balance,setBalance]=useState(saved?.balance??2);
 const [requests,setRequests]=useState(saved?.requests??examples);
 const [name,setName]=useState(saved?.name??"Участник SkillSwap");
 const [offers,setOffers]=useState(saved?.offers??[]);
 const [wants,setWants]=useState(saved?.wants??[]);
 const [page,setPage]=useState("feed");
 const [filter,setFilter]=useState("Все");
 const [query,setQuery]=useState("");
 const [showCreate,setShowCreate]=useState(false);
 const [toast,setToast]=useState("");
 const [session,setSession]=useState(null);
 const [seconds,setSeconds]=useState(900);
 const [running,setRunning]=useState(false);
 const [messages,setMessages]=useState([]);
 const [draft,setDraft]=useState("");
 const [review,setReview]=useState(false);
 const [stars,setStars]=useState(5);
 useEffect(()=>{localStorage.setItem(KEY,JSON.stringify({balance,requests,name,offers,wants}))},[balance,requests,name,offers,wants]);
 useEffect(()=>{if(!toast)return;const t=setTimeout(()=>setToast(""),2500);return()=>clearTimeout(t)},[toast]);
 useEffect(()=>{if(!running)return;const t=setInterval(()=>setSeconds(s=>Math.max(0,s-1)),1000);return()=>clearInterval(t)},[running]);
 useEffect(()=>{if(seconds===0)setRunning(false)},[seconds]);
 const visible=useMemo(()=>requests.filter(r=>(filter==="Все"||r.category===filter)&&[r.title,r.description,r.author].join(" ").toLowerCase().includes(query.toLowerCase())).sort((a,b)=>b.createdAt-a.createdAt),[requests,filter,query]);
 const addRequest=e=>{e.preventDefault();if(balance<1){setToast("Для публикации нужен 1 коин.");return}const f=new FormData(e.currentTarget);setBalance(x=>x-1);setRequests(xs=>[{id:crypto.randomUUID(),title:f.get("title"),description:f.get("description"),category:f.get("category"),author:name,initials:name[0]||"Я",rating:5,reviews:0,createdAt:Date.now()},...xs]);setShowCreate(false);setToast("Запрос опубликован. 1 коин зарезервирован.")};
 const begin=r=>{if(balance<1){setToast("Недостаточно коинов.");return}setSession(r);setSeconds(900);setMessages([{id:crypto.randomUUID(),text:"Привет! Давай разберёмся с твоей задачей.",mine:false}]);setRunning(true);setPage("session")};
 const send=e=>{e.preventDefault();if(!draft.trim())return;setMessages(xs=>[...xs,{id:crypto.randomUUID(),text:draft.trim(),mine:true}]);setDraft("")};
 const finish=()=>{setRunning(false);setReview(true)};
 const complete=()=>{setBalance(x=>x+1);setRequests(xs=>xs.map(r=>r.id===session.id?{...r,reviews:r.reviews+1,rating:Number(((r.rating*r.reviews+stars)/(r.reviews+1)).toFixed(1))}:r));setReview(false);setSession(null);setPage("feed");setSeconds(900);setToast("Сессия завершена. В демо начислен 1 коин.")};
 const addTag=(type,value)=>{const v=value.trim();if(!v)return;const setter=type==="offer"?setOffers:setWants;setter(xs=>xs.includes(v)?xs:[...xs,v])};
 const time=String(Math.floor(seconds/60)).padStart(2,"0")+":"+String(seconds%60).padStart(2,"0");
 return <div className="app">
  <header className="topbar"><button className="brand" onClick={()=>setPage("feed")}><span className="brand-icon"><HeartHandshake/></span>SkillSwap <b>15</b></button><nav><button className={page==="feed"?"active":""} onClick={()=>setPage("feed")}><Compass/>Лента</button><button className={page==="profile"?"active":""} onClick={()=>setPage("profile")}><UserRound/>Профиль</button></nav><div className="top-right"><span className="coins"><Coins/> <b>{balance}</b> коинов</span><Avatar letter={name[0]||"Я"}/></div></header>
  {page==="feed"&&<main className="container"><section className="hero"><div><small>ОБМЕН ЗНАНИЯМИ · 15 МИНУТ</small><h1>У каждого есть чему<br/>научить другого.</h1><p>Попроси о небольшой помощи или поделись тем, что умеешь. 15 минут — один шаг к новому навыку.</p><button className="primary" onClick={()=>setShowCreate(true)}><Plus/>Создать запрос</button></div><div className="hero-art">🤝<span>💡</span><span>🎨</span></div></section>
   <div className="stats"><article><Coins/><b>{balance}</b><small>Твой баланс</small></article><article><HeartHandshake/><b>{requests.length}</b><small>Запросов в ленте</small></article><article><Clock3/><b>15 мин</b><small>Длительность помощи</small></article></div>
   <section><div className="section-title"><div><h2>Кому нужна помощь?</h2><p>Выбери запрос и поделись своими знаниями.</p></div><button className="primary desktop" onClick={()=>setShowCreate(true)}><Plus/>Новый запрос</button></div>
    <label className="search"><Search/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Поиск по запросам и навыкам..."/></label>
    <div className="filters">{categories.map(c=><button key={c} className={filter===c?"selected":""} onClick={()=>setFilter(c)}>{c}</button>)}</div>
    <div className="requests">{visible.length?visible.map(r=><article className="request" key={r.id}><div className="request-info"><small className="tag">{r.category}</small><h3>{r.title}</h3><p>{r.description}</p><div className="author"><Avatar letter={r.initials}/>{r.author}<span><Star fill="currentColor"/> {Number(r.rating).toFixed(1)}</span><small>· {r.reviews} отзывов</small></div></div><div className="request-action"><small><Clock3/> 15 минут · 1 коин</small><button className="primary" onClick={()=>begin(r)}>Помочь за 15 минут <ArrowRight/></button></div></article>):<div className="empty">Ничего не найдено. Попробуй изменить поиск.</div>}</div>
   </section><footer>Каждая сессия длится 15 минут · Делись знаниями 💙</footer></main>}
  {page==="profile"&&<main className="container"><div className="page-title"><small>ТВОЯ СТРАНИЦА</small><h1>Мой профиль</h1><p>Расскажи сообществу, чем можешь помочь и чему хочешь научиться.</p></div><div className="profile-grid"><section className="panel"><Avatar letter={name[0]||"Я"}/><h2>{name}</h2><label>Имя<input value={name} onChange={e=>setName(e.target.value)} maxLength="30"/></label><p className="muted">Имя сохраняется в этом браузере.</p></section><section className="panel"><h3>Баланс Time Coins</h3><strong className="balance-large">🪙 {balance}</strong><p className="muted">1 коин — одна 15-минутная помощь.</p></section><SkillBox title="Могу помочь с" values={offers} add={v=>addTag("offer",v)} remove={v=>setOffers(xs=>xs.filter(x=>x!==v))}/><SkillBox title="Хочу научиться" values={wants} add={v=>addTag("want",v)} remove={v=>setWants(xs=>xs.filter(x=>x!==v))}/></div></main>}
  {page==="session"&&session&&<main className="session container"><button className="back" onClick={()=>{setRunning(false);setPage("feed")}}>← Назад к запросам</button><div className="session-grid"><section className="panel timer-panel"><small>15-МИНУТНАЯ СЕССИЯ</small><h2>Время помогать!</h2><div className="timer">{time}</div><p className="muted">Помощь для пользователя {session.author}</p><button className="secondary full" disabled={seconds===0} onClick={()=>setRunning(v=>!v)}>{running?"Пауза":"Продолжить"}</button><button className="primary full" onClick={finish}>Завершить сессию</button></section><section className="panel chat"><header><Avatar letter={session.initials}/><b>{session.author}</b></header><div className="messages">{messages.map(m=><div className={m.mine?"message mine":"message"} key={m.id}>{m.text}</div>)}</div><form onSubmit={send}><input value={draft} onChange={e=>setDraft(e.target.value)} placeholder="Напишите сообщение..."/><button className="primary"><Send/></button></form><small className="muted">Демо-чат хранится только в этом браузере.</small></section></div></main>}
  {showCreate&&<Modal title="Создать запрос" subtitle="Опиши задачу — сообщество найдёт решение." onClose={()=>setShowCreate(false)}><form onSubmit={addRequest}><label>Заголовок<input name="title" required maxLength="90" placeholder="Например, помогите с Excel"/></label><label>Описание<textarea name="description" required rows="4" maxLength="500" placeholder="Что нужно сделать?"/></label><label>Категория<select name="category">{categories.slice(1).map(c=><option key={c}>{c}</option>)}</select></label><p className="notice">🪙 При публикации резервируется 1 коин. Баланс: {balance}</p><div className="modal-actions"><button type="button" className="secondary" onClick={()=>setShowCreate(false)}>Отмена</button><button className="primary" disabled={balance<1}>Опубликовать</button></div></form></Modal>}
  {review&&<Modal title="Как прошла помощь?" subtitle="Оцени совместную работу." onClose={()=>setReview(false)}><div className="star-picker">{[1,2,3,4,5].map(n=><button key={n} className={n<=stars?"on":""} onClick={()=>setStars(n)}>★</button>)}</div><div className="modal-actions"><button className="secondary" onClick={complete}>Позже</button><button className="primary" onClick={complete}>Отправить отзыв</button></div></Modal>}
  {toast&&<div className="toast">{toast}</div>}
  <button className="mobile-add" onClick={()=>setShowCreate(true)} aria-label="Создать запрос"><Plus/></button>
 </div>
}
function SkillBox({title,values,add,remove}){const [value,setValue]=useState("");return <section className="panel skill-box"><h3>{title}</h3><div className="tags">{values.map(v=><span key={v}>{v}<button onClick={()=>remove(v)}>×</button></span>)}</div><form onSubmit={e=>{e.preventDefault();add(value);setValue("")}}><input value={value} onChange={e=>setValue(e.target.value)} placeholder="Добавить навык" maxLength="24"/><button className="secondary">Добавить</button></form></section>}
