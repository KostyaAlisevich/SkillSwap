import React from "react";
import { createRoot } from "react-dom/client";
import App from "./App.jsx";
import "./styles.css";
import "./styles/tokens.css";

class AppErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }
  static getDerivedStateFromError(error) {
    return { error };
  }
  componentDidCatch(error, info) {
    console.error("Umlivo render error:", error, info);
  }
  render() {
    if (this.state.error) {
      return (
        <main style={{minHeight:"100vh",display:"grid",placeItems:"center",padding:24,background:"#f5f8fc",fontFamily:"system-ui,sans-serif",color:"#203750"}}>
          <section style={{width:"min(100%,520px)",background:"#fff",padding:24,borderRadius:18,border:"1px solid #e2eaf2"}}>
            <h1 style={{fontSize:22}}>Не удалось открыть Umlivo</h1>
            <p style={{fontSize:14,lineHeight:1.6,color:"#63758a"}}>Приложение обнаружило ошибку при запуске. Отправь этот текст разработчику:</p>
            <pre style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere",fontSize:12,background:"#f3f6fa",padding:12,borderRadius:10}}>{String(this.state.error?.message || this.state.error)}</pre>
            <p style={{fontSize:14,lineHeight:1.6,color:"#63758a",margin:"0 0 16px"}}>Если ошибка повторяется, напиши разработчику: <a href="mailto:alisevickonstantin@gmail.com" style={{color:"#287ee8",fontWeight:700}}>alisevickonstantin@gmail.com</a></p>
            <button onClick={() => window.location.reload()} style={{border:0,borderRadius:9,padding:"12px 16px",background:"#287ee8",color:"#fff",fontWeight:700}}>Перезагрузить</button>
          </section>
        </main>
      );
    }
    return this.props.children;
  }
}

createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <AppErrorBoundary><App /></AppErrorBoundary>
  </React.StrictMode>
);