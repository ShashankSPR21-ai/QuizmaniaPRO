import React, { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Sparkles, Sun, Moon, LogOut, Type, MessageSquare, LogIn, GraduationCap, Presentation, ShieldCheck, Bot } from "lucide-react";
import styles from "./Navbar.module.css";

function initials(name = "") {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0].toUpperCase()).join("") || "Q";
}

export default function Navbar({ user, theme, onToggleTheme, dyslexiaMode, onToggleDyslexia, onOpenAi, onLogout }) {
  const isLecturer = user?.role === "lecturer";
  const isAdmin = user?.role === "admin";
  const navigate = useNavigate();
  const home = user ? (isAdmin ? "/admin" : isLecturer ? "/lecturer" : "/student") : "/";
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 6);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const roleLabel = isAdmin ? "Admin" : isLecturer ? "Lecturer" : "Student";
  return (
    <header className={`${styles.header} ${scrolled ? styles.scrolled : ""}`}>
      <div className={`container ${styles.inner}`}>
        <div className={styles.brand}>
          <Link to={home} className={styles.brandLink} aria-label="Quizmania home">
            <div className={styles.logoMark}><Sparkles size={19} /></div>
            <span className={styles.brandName}>Quizmania</span>
          </Link>
          {user && (
            <span className={`badge ${styles.roleBadge} ${isLecturer ? styles.roleBadgeLecturer : styles.roleBadgeStudent}`}>
              {isAdmin ? <ShieldCheck size={12} /> : isLecturer ? <Presentation size={12} /> : <GraduationCap size={12} />}
              {roleLabel}
            </span>
          )}
        </div>

        <div className={styles.controls}>
          <button className={styles.iconBtn} onClick={onToggleDyslexia} aria-pressed={dyslexiaMode} title={dyslexiaMode ? "Switch to standard text spacing" : "Switch to readable text spacing"} aria-label="Toggle readable text spacing">
            <Type size={16} />
          </button>
          <button className={styles.iconBtn} onClick={onToggleTheme} title={theme === "light" ? "Switch to dark theme" : "Switch to light theme"} aria-label="Toggle theme">
            {theme === "light" ? <Moon size={16} /> : <Sun size={16} />}
          </button>

          {!user && (
            <button className="primaryBtn btnSm" onClick={() => navigate("/login")}><LogIn size={15} /> Sign in</button>
          )}

          {user && (
            <>
              <button className={`primaryBtn btnSm ${styles.aiBtn}`} onClick={onOpenAi}>
                <Bot size={16} /> <span className={styles.aiLabel}>AI Assistant</span>
              </button>
              <Link to="/feedback" className={styles.iconBtn} title="Send or view feedback" aria-label="Feedback">
                <MessageSquare size={16} />
              </Link>
              <div className={styles.userChip} title={user.email}>
                <span className={`${styles.avatar} ${isLecturer ? styles.avatarL : styles.avatarS}`}>{initials(user.name)}</span>
                <span className={styles.userName}>{user.name}</span>
              </div>
              <button className={styles.iconBtn} onClick={onLogout} title="Sign out" aria-label="Sign out">
                <LogOut size={16} />
              </button>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
