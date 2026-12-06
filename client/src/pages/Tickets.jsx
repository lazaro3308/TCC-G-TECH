import React, { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Search, Plus, Filter, ChevronRight, CalendarDays, Ticket, MessageCircle } from "lucide-react";
import TicketStatus from "../components/TicketStatus.jsx";

const STATUS_OPTIONS = ["Todos", "Aguardando atendimento", "Em atendimento", "Aguardando cliente", "Resolvido", "Cancelado"];

export default function Tickets({ tickets = [] }) {
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("Todos");
  const filtered = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return tickets.filter(ticket => {
      const matchesStatus = status === "Todos" || ticket.status === status;
      const matchesQuery = !normalizedQuery || `${ticket.title} ${ticket.id} ${ticket.category}`.toLowerCase().includes(normalizedQuery);
      return matchesStatus && matchesQuery;
    });
  }, [tickets, query, status]);

  return (
    <div className="page-stack">
      <div className="page-toolbar">
        <div className="search-box"><Search size={18} /><input value={query} onChange={event => setQuery(event.target.value)} placeholder="Buscar por título, código ou categoria..." /></div>
        <Link className="button-primary" to="/novo-chamado"><Plus size={17} /> Novo chamado</Link>
      </div>
      <section className="content-card">
        <div className="filter-row">
          <div><h3>Todos os chamados</h3><p>{filtered.length} solicitação(ões) encontrada(s)</p></div>
          <label className="select-filter"><Filter size={16} /><select value={status} onChange={event => setStatus(event.target.value)}>{STATUS_OPTIONS.map(item => <option key={item} value={item}>{item}</option>)}</select></label>
        </div>
        {filtered.length ? (
          <div className="table-wrap">
            <table>
              <thead><tr><th>Solicitação</th><th>Categoria</th><th>Prioridade</th><th>Data de abertura</th><th>Status</th><th>Acesso</th></tr></thead>
              <tbody>
                {filtered.map(ticket => (
                  <tr key={ticket.id}>
                    <td><Link className="ticket-title" to={`/chamados/${ticket.id}`}>{ticket.title}<small>{ticket.id}</small></Link></td>
                    <td>{ticket.category}</td>
                    <td><span className={`priority priority-${String(ticket.priority).toLowerCase()}`}>{ticket.priority}</span></td>
                    <td><span className="date-cell"><CalendarDays size={14} />{ticket.date ? new Date(`${ticket.date}T12:00:00`).toLocaleDateString("pt-BR") : "—"}</span></td>
                    <td><TicketStatus status={ticket.status} /></td>
                    <td><div className="ticket-row-actions"><Link className="ticket-chat-link" to={`/chamados/${ticket.id}#conversa`}><MessageCircle size={15} /> Conversar</Link><Link className="row-arrow" to={`/chamados/${ticket.id}`} aria-label="Detalhes do chamado"><ChevronRight size={18} /></Link></div></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <div className="empty-state"><Ticket /><strong>Nenhum resultado encontrado</strong><span>Tente alterar a busca ou o filtro selecionado.</span></div>}
      </section>
    </div>
  );
}
