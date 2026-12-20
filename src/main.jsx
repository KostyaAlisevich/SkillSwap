import React from "react";
import { createRoot } from "react-dom/client";
import App from "./App.jsx";
import "./styles.css";
import "./styles/tokens.css";
import "./styles/redesign.css";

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
        <main className="app-error-screen">
          <section className="app-error-card">
            <div className="app-error-mark">u</div>
            <small>UMLIVO</small>
            <h1>Не удалось открыть приложение</h1>
            <p>Произошла ошибка при запуске. Скопируй текст ниже и отправь разработчику:</p>
            <pre>{String(this.state.error?.message || this.state.error)}</pre>
            <p>Если ошибка повторяется, напиши на почту: <a href="mailto:alisevickonstantin@gmail.com">alisevickonstantin@gmail.com</a></p>
            <button onClick={() => window.location.reload()}>Перезагрузить</button>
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