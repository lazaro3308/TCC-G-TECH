import React, { useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, Paperclip, Send, ShieldCheck, X, FileText, Image as ImageIcon } from "lucide-react";

const MAX_FILES = 3;
const MAX_FILE_SIZE = 2 * 1024 * 1024;
const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp", "application/pdf"];

function readFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve({
      nome: file.name,
      tipo: file.type,
      tamanho: file.size,
      dados: String(reader.result),
    });
    reader.onerror = () => reject(new Error("Não foi possível ler um dos arquivos selecionados."));
    reader.readAsDataURL(file);
  });
}

export default function NewTicket({ onCreate }) {
  const navigate = useNavigate();
  const fileInput = useRef(null);
  const [form, setForm] = useState({ title: "", category: "", priority: "Normal", description: "" });
  const [attachments, setAttachments] = useState([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const change = event => setForm(current => ({ ...current, [event.target.name]: event.target.value }));

  async function chooseFiles(event) {
    const selected = Array.from(event.target.files || []);
    event.target.value = "";
    if (!selected.length) return;
    if (attachments.length + selected.length > MAX_FILES) {
      setError(`Você pode anexar no máximo ${MAX_FILES} arquivos por chamado.`);
      return;
    }
    for (const file of selected) {
      if (!ALLOWED_TYPES.includes(file.type)) {
        setError("Formato não permitido. Envie imagens JPG, PNG, WEBP ou documentos PDF.");
        return;
      }
      if (file.size > MAX_FILE_SIZE) {
        setError(`O arquivo "${file.name}" ultrapassa o limite de 2 MB.`);
        return;
      }
      if (file.size === 0) {
        setError("Não é possível anexar arquivos vazios.");
        return;
      }
    }
    try {
      const converted = await Promise.all(selected.map(readFile));
      setAttachments(current => [...current, ...converted]);
      setError("");
    } catch (readError) {
      setError(readError.message);
    }
  }

  function removeAttachment(index) {
    setAttachments(current => current.filter((_, itemIndex) => itemIndex !== index));
  }

  async function submit(event) {
    event.preventDefault();
    if (form.title.trim().length < 5 || form.description.trim().length < 15 || !form.category) {
      setError("Informe um título, uma categoria e uma descrição com pelo menos 15 caracteres.");
      return;
    }
    setLoading(true);
    setError("");
    try {
      const ticket = await onCreate({ ...form, anexos: attachments });
      navigate(`/chamado-sucesso/${encodeURIComponent(ticket.id)}`, { state: { ticket } });
    } catch (submitError) {
      setError(submitError.message || "Não foi possível registrar o chamado. Tente novamente.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="form-page">
      <button className="back-link" onClick={() => navigate(-1)}><ArrowLeft size={16} /> Voltar</button>
      <section className="content-card form-card">
        <div className="form-card-heading">
          <span className="form-symbol">＋</span>
          <div><h3>Conte o que está acontecendo</h3><p>Preencha os dados e, se necessário, envie arquivos para ajudar a equipe no diagnóstico.</p></div>
        </div>
        <form onSubmit={submit} className="ticket-form">
          <label>Título da solicitação <span>*</span><input name="title" value={form.title} onChange={change} placeholder="Ex.: Computador não liga" maxLength="120" required /><small>Seja breve e objetivo.</small></label>
          <div className="form-grid">
            <label>Categoria <span>*</span><select name="category" value={form.category} onChange={change} required><option value="">Selecione uma categoria</option>{["Hardware", "Software", "Rede e Internet", "Acesso", "Outros"].map(item => <option key={item}>{item}</option>)}</select></label>
            <label>Prioridade<select name="priority" value={form.priority} onChange={change}><option>Baixa</option><option>Normal</option><option>Alta</option><option>Urgente</option></select></label>
          </div>
          <label>Descrição do problema <span>*</span><textarea name="description" value={form.description} onChange={change} rows="6" maxLength="2000" placeholder="Explique o que aconteceu, quando começou e quais mensagens aparecem..." required /><small>{form.description.length}/2000 caracteres · mínimo de 15.</small></label>

          <section className="ticket-attachments" aria-label="Anexos do chamado">
            <div className="ticket-attachments-heading">
              <div className="attachment-heading-icon"><Paperclip size={18} /></div>
              <div><strong>Anexar arquivos</strong><span>Ajude o técnico com fotos, capturas de tela ou documentos.</span></div>
              <span className="attachment-count">{attachments.length}/{MAX_FILES}</span>
            </div>
            <input ref={fileInput} className="visually-hidden-file" type="file" multiple accept="image/jpeg,image/png,image/webp,application/pdf" onChange={chooseFiles} />
            <button className="attachment-picker" type="button" onClick={() => fileInput.current?.click()} disabled={loading || attachments.length >= MAX_FILES}>
              <Paperclip size={16} /> Selecionar arquivos
            </button>
            <p className="attachment-guidance">JPG, PNG, WEBP ou PDF · até 2 MB por arquivo · máximo de 3 arquivos.</p>
            {attachments.length > 0 && (
              <ul className="attachment-list">
                {attachments.map((file, index) => (
                  <li key={`${file.nome}-${index}`}>
                    {file.tipo === "application/pdf" ? <FileText size={18} /> : <ImageIcon size={18} />}
                    <span><strong>{file.nome}</strong><small>{(file.tamanho / 1024).toFixed(0)} KB</small></span>
                    <button type="button" onClick={() => removeAttachment(index)} aria-label={`Remover ${file.nome}`} disabled={loading}><X size={16} /></button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {error && <p className="form-error" role="alert">{error}</p>}
          <div className="form-actions"><span><ShieldCheck size={16} /> Seus arquivos serão disponibilizados apenas no atendimento.</span><button className="button-primary" type="submit" disabled={loading}>{loading ? "Enviando..." : "Enviar solicitação"} <Send size={16} /></button></div>
        </form>
      </section>
    </div>
  );
}
