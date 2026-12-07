import React, { useCallback, useEffect, useRef, useState } from "react";
import { ImagePlus, MessageCircle, Send, X, RefreshCw } from "lucide-react";
import { getTicketMessages, sendTicketMessage } from "../services/api.js";

export default function TicketChat({ ticketId }) {
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState("");
  const [image, setImage] = useState(null);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const listRef = useRef(null);
  const load = useCallback(async () => {
    try {
      const rows = await getTicketMessages(ticketId);
      setMessages(rows);
      setError("");
    } catch (err) {
      setError(err.message || "Não foi possível carregar a conversa.");
    } finally {
      setLoading(false);
    }
  }, [ticketId]);

  useEffect(() => {
    load();
    const timer = window.setInterval(load, 5000);
    return () => window.clearInterval(timer);
  }, [load]);

  useEffect(() => {
    if (listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight;
  }, [messages]);

  function chooseImage(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setError("Escolha uma imagem JPG, PNG ou WEBP.");
      event.target.value = "";
      return;
    }
    if (file.size > 1024 * 1024) {
      setError("A imagem deve ter no máximo 1 MB.");
      event.target.value = "";
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setImage({ data: String(reader.result), type: file.type, name: file.name });
      setError("");
    };
    reader.onerror = () => setError("Não foi possível ler a imagem.");
    reader.readAsDataURL(file);
    event.target.value = "";
  }

  function handleComposerKeyDown(event) {
    if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
    event.preventDefault();
    event.currentTarget.form?.requestSubmit();
  }

  async function submit(event) {
    event.preventDefault();
    if ((!text.trim() && !image) || sending) return;
    setSending(true);
    setError("");
    try {
      const created = await sendTicketMessage(ticketId, {
        mensagem: text.trim(),
        imagem_data: image?.data || null,
        imagem_tipo: image?.type || null,
      });
      setMessages(current => [...current, created]);
      setText("");
      setImage(null);
    } catch (err) {
      setError(err.message || "Não foi possível enviar a mensagem.");
    } finally {
      setSending(false);
    }
  }

  return (
    <section className="ticket-chat content-card">
      <div className="ticket-chat-heading">
        <div><h3><MessageCircle size={18}/> Conversa do atendimento</h3><p>Converse diretamente com a outra parte deste chamado.</p></div>
        <button type="button" className="chat-refresh" onClick={load} disabled={loading} aria-label="Atualizar conversa"><RefreshCw size={15}/></button>
      </div>
      <div className="ticket-chat-messages" ref={listRef} aria-live="polite">
        {loading ? <p className="chat-empty">Carregando conversa...</p> :
          messages.length === 0 ? <p className="chat-empty">Ainda não há mensagens. Envie a primeira!</p> :
          messages.map(message => (
            <article className={Number(message.autor_id) === Number(JSON.parse(sessionStorage.getItem("gtech_user") || "{}").id) ? "chat-message chat-message-own" : "chat-message"} key={message.id}>
              <div className="chat-message-meta"><strong>{message.autor_nome}</strong><span>{message.autor_perfil === "tecnico" ? "Equipe técnica" : "Cliente"} · {new Date(message.criado_em).toLocaleString("pt-BR")}</span></div>
              {message.mensagem && <p>{message.mensagem}</p>}
              {message.imagem_data && <a href={message.imagem_data} target="_blank" rel="noreferrer"><img className="chat-message-image" src={message.imagem_data} alt="Imagem enviada na conversa"/></a>}
            </article>
          ))
        }
      </div>
      {image && <div className="chat-image-preview"><img src={image.data} alt="Prévia da imagem"/><span>{image.name}</span><button type="button" onClick={() => setImage(null)} aria-label="Remover imagem"><X size={15}/></button></div>}
      {error && <p className="chat-error" role="alert">{error}</p>}
      <form className="ticket-chat-form" onSubmit={submit}>
        <label className="chat-attach" title="Anexar imagem"><ImagePlus size={19}/><input type="file" accept="image/jpeg,image/png,image/webp" onChange={chooseImage}/></label>
        <textarea value={text} onChange={event => setText(event.target.value)} onKeyDown={handleComposerKeyDown} maxLength={2000} rows={2}> placeholder="Escreva uma mensagem..." aria-label="Mensagem"/>
        <button className="button-primary" type="submit" disabled={sending || (!text.trim() && !image)}><Send size={16}/>{sending ? "Enviando..." : "Enviar"}</button>
      </form>
      <p className="chat-hint">Mensagens atualizadas automaticamente · Imagens JPG, PNG ou WEBP até 1 MB</p>
    </section>
  );
}
