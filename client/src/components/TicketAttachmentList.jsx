import React, { useEffect, useState } from "react";
import { FileText, Image as ImageIcon, Paperclip } from "lucide-react";
import { getTicketAttachments } from "../services/api.js";

export default function TicketAttachmentList({ ticketId }) {
  const [files, setFiles] = useState([]);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    getTicketAttachments(ticketId)
      .then(rows => { if (active) setFiles(rows); })
      .catch(err => { if (active) setError(err.message || "Não foi possível carregar os anexos."); });
    return () => { active = false; };
  }, [ticketId]);

  return (
    <section className="ticket-attachment-view">
      <div className="ticket-attachment-view-heading"><h3><Paperclip size={17} /> Arquivos enviados na abertura</h3><span>{files.length} arquivo(s)</span></div>
      {error ? <p className="form-error">{error}</p> : files.length ? (
        <div className="ticket-attachment-grid">{files.map(file => (
          <a className="ticket-attachment-card" href={file.dados} target="_blank" rel="noreferrer" key={file.id}>
            {file.tipo === "application/pdf" ? <FileText size={24} /> : <ImageIcon size={24} />}
            <span><strong>{file.nome}</strong><small>{(file.tamanho / 1024).toFixed(0)} KB · Abrir arquivo</small></span>
          </a>
        ))}</div>
      ) : <p className="attachment-guidance">Nenhum arquivo foi anexado a este chamado.</p>}
    </section>
  );
}
