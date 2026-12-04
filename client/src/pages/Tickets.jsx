import React, { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  Search,
  Plus,
  Filter,
  ChevronRight,
  CalendarDays,
  Ticket,
  XCircle,
  AlertTriangle,
} from "lucide-react";
import TicketStatus from "../components/TicketStatus.jsx";

const STATUS_OPTIONS = [
  "Todos",
  "Aguardando atendimento",
  "Em atendimento",
  "Aguardando cliente",
  "Resolvido",
  "Cancelado",
];

// Status em que o cliente ainda pode cancelar o chamado
const CANCELLABLE_STATUSES = [
  "Aguardando atendimento",
  "Em atendimento",
  "Aguardando cliente",
];

export default function Tickets({ tickets = [], onCancelTicket }) {
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("Todos");
  const [ticketToCancel, setTicketToCancel] = useState(null); // Guarda o chamado selecionado no modal
  const [cancelingId, setCancelingId] = useState(null); // Controla qual botão está processando
  const [feedbackError, setFeedbackError] = useState("");

  // Filtra os chamados por status e termo de busca (título, código ou categoria)
  const filtered = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();

    return tickets.filter((t) => {
      const matchesStatus = status === "Todos" || t.status === status;
      const matchesQuery =
        !normalizedQuery ||
        `${t.title} ${t.id} ${t.category}`.toLowerCase().includes(normalizedQuery);

      return matchesStatus && matchesQuery;
    });
  }, [tickets, query, status]);

  // Abre o modal de confirmação para o chamado escolhido
  function openCancelModal(ticket) {
    setFeedbackError("");
    setTicketToCancel(ticket);
  }

  // Fecha o modal caso não esteja processando
  function closeCancelModal() {
    if (cancelingId) return;
    setTicketToCancel(null);
    setFeedbackError("");
  }

  // Executa o cancelamento/exclusão após confirmação no modal
  async function handleConfirmCancel() {
    if (!ticketToCancel) return;

    const targetId = ticketToCancel.id;
    setCancelingId(targetId);
    setFeedbackError("");

    try {
      if (typeof onCancelTicket === "function") {
        await onCancelTicket(targetId);
      }
      setTicketToCancel(null);
    } catch (err) {
      setFeedbackError(err.message || "Não foi possível cancelar o chamado.");
    } finally {
      setCancelingId(null);
    }
  }

  return (
    <div className="page-stack">
      {/* Barra superior de busca e criação de novo chamado */}
      <div className="page-toolbar">
        <div className="search-box">
          <Search size={18} />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar por título, código ou categoria..."
          />
        </div>
        <Link className="button-primary" to="/novo-chamado">
          <Plus size={17} /> Novo chamado
        </Link>
      </div>

      <section className="content-card">
        {/* Cabeçalho com contador e filtro por status */}
        <div className="filter-row">
          <div>
            <h3>Todos os chamados</h3>
            <p>{filtered.length} solicitação(ões) encontrada(s)</p>
          </div>

          <label className="select-filter">
            <Filter size={16} />
            <select value={status} onChange={(e) => setStatus(e.target.value)}>
              {STATUS_OPTIONS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </label>
        </div>

        {/* Tabela de chamados ou estado vazio */}
        {filtered.length ? (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Solicitação</th>
                  <th>Categoria</th>
                  <th>Prioridade</th>
                  <th>Data de abertura</th>
                  <th>Status</th>
                  <th>Ações</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {filtered.map((t) => {
                  const canCancel = CANCELLABLE_STATUSES.includes(t.status);
                  const isProcessing = cancelingId === t.id;

                  return (
                    <tr key={t.id}>
                      <td>
                        <Link className="ticket-title" to={`/chamados/${t.id}`}>
                          {t.title}
                          <small>{t.id}</small>
                        </Link>
                      </td>
                      <td>{t.category}</td>
                      <td>
                        <span className={`priority priority-${String(t.priority).toLowerCase()}`}>
                          {t.priority}
                        </span>
                      </td>
                      <td>
                        <span className="date-cell">
                          <CalendarDays size={14} />
                          {new Date(`${t.date}T12:00:00`).toLocaleDateString("pt-BR")}
                        </span>
                      </td>
                      <td>
                        <TicketStatus status={t.status} />
                      </td>
                      <td>
                        {canCancel ? (
                          <button
                            type="button"
                            className="button-danger-sm"
                            onClick={() => openCancelModal(t)}
                            disabled={Boolean(cancelingId)}
                          >
                            <XCircle size={15} />
                            {isProcessing ? "Cancelando..." : "Cancelar"}
                          </button>
                        ) : (
                          <span className="muted">-</span>
                        )}
                      </td>
                      <td>
                        <Link
                          className="row-arrow"
                          to={`/chamados/${t.id}`}
                          aria-label="Detalhes"
                        >
                          <ChevronRight size={18} />
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="empty-state">
            <Ticket />
            <strong>Nenhum resultado encontrado</strong>
            <span>Tente alterar a busca ou o filtro selecionado.</span>
          </div>
        )}
      </section>

      {/* Modal de confirmação com aviso de exclusão/cancelamento permanente */}
      {ticketToCancel && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <div className="modal-card">
            <div className="modal-header">
              <AlertTriangle size={20} />
              <h4>Confirmar cancelamento do chamado</h4>
            </div>

            <p>
              Você está prestes a cancelar o chamado{" "}
              <strong>
                {ticketToCancel.title} (#{ticketToCancel.id})
              </strong>
              .
            </p>
            <p className="warning-permanent">
              Atenção: esse chamado será excluído permanentemente e essa ação não poderá ser
              desfeita.
            </p>

            {feedbackError && (
              <p className="form-error" role="alert">
                {feedbackError}
              </p>
            )}

            <div className="modal-actions">
              <button
                type="button"
                className="button-secondary"
                onClick={closeCancelModal}
                disabled={Boolean(cancelingId)}
              >
                Voltar
              </button>
              <button
                type="button"
                className="button-danger"
                onClick={handleConfirmCancel}
                disabled={Boolean(cancelingId)}
              >
                {cancelingId ? "Processando..." : "Confirmar e excluir permanentemente"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
