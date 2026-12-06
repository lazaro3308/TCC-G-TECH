import React, { useEffect, useMemo, useState } from "react";
import { Bell, Menu, UserRound, ChevronRight, CheckCheck } from "lucide-react";
import { useLocation, useNavigate } from "react-router-dom";

const titles = {
  "/painel":["Visão geral","Acompanhe suas solicitações e o andamento dos atendimentos."],
  "/chamados":["Meus chamados","Consulte o histórico e acompanhe cada solicitação."],
  "/novo-chamado":["Abrir chamado","Conte para nossa equipe como podemos ajudar."],
  "/perfil":["Meu perfil","Gerencie as informações da sua conta."],
  "/tecnico":["Painel técnico","Acompanhe e gerencie os chamados de suporte."]
};

function readSeen(key) {
  try { return JSON.parse(localStorage.getItem(key) || "[]"); }
  catch { return []; }
}

export default function Topbar({ user, onMenu, tickets = [] }) {
  const location = useLocation();
  const navigate = useNavigate();
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const storageKey = `gtech_notifications_seen_${user?.id || "guest"}`;
  const [seen, setSeen] = useState(() => readSeen(storageKey));
  const [showAll, setShowAll] = useState(false);
  const [title, subtitle] = titles[location.pathname] || titles["/painel"];

  const notifications = useMemo(() => tickets.slice(0, 30).map(ticket => ({
    id: String(ticket.id || ticket.codigo) + ":" + String(ticket.status || "novo"),
    code: ticket.codigo || ticket.id,
    title: ticket.titulo || ticket.title || "Chamado atualizado",
    status: ticket.status || "Recebido",
    date: ticket.atualizado_em || ticket.criado_em || ticket.date,
  })), [tickets]);
  const unread = notifications.filter(item => !seen.includes(item.id));
  const visible = showAll ? notifications : notifications.slice(0, 6);

  useEffect(() => {
    const close = event => {
      if (!event.target.closest(".topbar-popover-wrap")) {
        setNotificationsOpen(false);
        setProfileOpen(false);
      }
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, []);

  function markAllRead() {
    const next = [...new Set([...seen, ...notifications.map(item => item.id)])];
    setSeen(next);
    localStorage.setItem(storageKey, JSON.stringify(next));
  }

  const avatar = user?.avatar_url;
  const name = user?.name || user?.nome || "Cliente";

  return <header className="topbar">
    <div className="topbar-heading">
      <button className="icon-button menu-toggle" onClick={onMenu} aria-label="Abrir menu"><Menu /></button>
      <div><h1>{title}</h1><p>{subtitle}</p></div>
    </div>
    <div className="topbar-actions">
      <div className="topbar-popover-wrap">
        <button className="icon-button notification-button" aria-label={`Notificações: ${unread.length} não lidas`} aria-expanded={notificationsOpen} onClick={() => { setNotificationsOpen(v => !v); setProfileOpen(false); }}>
          <Bell size={19} />{unread.length > 0 && <i />}
        </button>
        {notificationsOpen && <section className="topbar-popover notification-popover" aria-label="Notificações">
          <div className="popover-heading"><div><strong>Notificações</strong><small>{unread.length} não lida(s)</small></div><button type="button" onClick={markAllRead} disabled={!unread.length}><CheckCheck size={15}/> Marcar lidas</button></div>
          {visible.length ? <div className="notification-list">{visible.map(item => <button type="button" className={`notification-item ${seen.includes(item.id) ? "is-read" : "is-unread"}`} key={item.id} onClick={() => { markAllRead(); setNotificationsOpen(false); navigate(user?.perfil === "tecnico" ? "/tecnico" : "/chamados"); }}>
            <span className="notification-dot"/><span><strong>{item.title}</strong><small>{item.code} · {item.status}</small><small>{item.date ? new Date(item.date).toLocaleString("pt-BR") : "Atualização recente"}</small></span><ChevronRight size={15}/>
          </button>)}</div> : <p className="popover-empty">Nenhuma notificação por enquanto.</p>}
          {notifications.length > 6 && <button className="popover-show-more" type="button" onClick={() => setShowAll(v => !v)}>{showAll ? "Mostrar menos" : "Ver todas"}</button>}
        </section>}
      </div>
      <div className="topbar-popover-wrap">
        <button type="button" className="topbar-profile-button" aria-label="Abrir meu perfil" aria-expanded={profileOpen} onClick={() => { setProfileOpen(v => !v); setNotificationsOpen(false); }}>
          {avatar ? <img src={avatar} alt="" /> : <span>{name.slice(0,1).toUpperCase()}</span>}
        </button>
        {profileOpen && <section className="topbar-popover profile-popover">
          <div className="profile-popover-user">{avatar ? <img src={avatar} alt=""/> : <span>{name.slice(0,1).toUpperCase()}</span>}<div><strong>{name}</strong><small>{user?.email}</small></div></div>
          <button type="button" className="profile-popover-link" onClick={() => { setProfileOpen(false); navigate("/perfil"); }}><UserRound size={16}/> Meu perfil <ChevronRight size={15}/></button>
        </section>}
      </div>
    </div>
  </header>;
}
