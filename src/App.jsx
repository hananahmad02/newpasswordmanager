import { useCallback, useEffect, useState } from "react";
import { api } from "./api.js";
import Analyzer from "./components/Analyzer.jsx";
import Generator from "./components/Generator.jsx";
import AuthModal from "./components/AuthModal.jsx";

export default function App() {
  const [user, setUser] = useState(null);
  const [preferences, setPreferences] = useState(null);
  const [authOpen, setAuthOpen] = useState(false);
  const [toast, setToast] = useState(null);

  const showToast = useCallback((message, type = "info") => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 2600);
  }, []);

  useEffect(() => {
    let active = true;
    api("/api/auth/me")
      .then((data) => {
        if (!active) return;
        if (data.user) {
          setUser(data.user);
          setPreferences(data.user.preferences || null);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const handleAuthSuccess = (nextUser) => {
    setUser(nextUser);
    setPreferences(nextUser?.preferences || null);
  };

  const handleLogout = async () => {
    try {
      await api("/api/auth/logout", { method: "POST" });
      setUser(null);
      setPreferences(null);
      showToast("Signed out", "success");
    } catch (err) {
      showToast(err.message, "error");
    }
  };

  return (
    <div className="app">
      <header className="header">
        <div className="container header-inner">
          <div className="brand">
            <span className="shield" aria-hidden="true">🛡️</span>
            <span>Password Security Analyzer</span>
          </div>
          <div className="auth-area">
            {user ? (
              <>
                <span className="user-email">{user.email}</span>
                <button type="button" className="ghost small" onClick={handleLogout}>
                  Sign out
                </button>
              </>
            ) : (
              <button type="button" className="primary small" onClick={() => setAuthOpen(true)}>
                Sign in
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="container main">
        <section className="hero">
          <h1>Build passwords that hold up.</h1>
          <p>
            Analyze password strength, generate secure random passwords, and save your
            generator preferences to your account.
          </p>
        </section>

        <div className="grid">
          <Analyzer />
          <Generator
            user={user}
            preferences={preferences}
            onSaved={setPreferences}
            onNeedAuth={() => setAuthOpen(true)}
            onToast={showToast}
          />
        </div>
      </main>

      <footer className="footer">
        <div className="container">
          Passwords are analyzed in memory and never stored. Account passwords are hashed with scrypt.
        </div>
      </footer>

      <AuthModal
        open={authOpen}
        onClose={() => setAuthOpen(false)}
        onSuccess={handleAuthSuccess}
      />

      {toast ? <div className={`toast ${toast.type}`}>{toast.message}</div> : null}
    </div>
  );
}
