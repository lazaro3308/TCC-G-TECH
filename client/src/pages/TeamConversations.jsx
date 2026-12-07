import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, ImagePlus, Send, ShieldCheck, Users, X } from "lucide-react";
import { getTeamConversations, getTeamMessages, sendTeamMessage } from "../services/api.js";

export default function TeamConversations({ user }) {
  const isTechnician = user?.perfil === "tecnico";
  const [contacts, setContacts] = useState([]);
  const [selectedId, setSelectedId] = useState(isTechnician ? null : Number(user?.id));
  const [messages, setMessages] = useState([]);
  const [selectedAvatar, setSelectedAvatar] = useState(null);
  const [text, setText] = useState("");
  const [image, setImage] = useState(null);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const listRef = useRef(null);
  const selected = useMemo(() => contacts.find(item => Number(item.cliente_id) === Number(selectedId)), [contacts, selectedId]);

  const loadContacts = useCallback(async () => {
    if (!isTechnician) return;
    try {
      const rows = await getTeamConversations();
      setContacts(rows);
      setSelectedId(current => current && rows.some(row => Number(row.cliente_id) === Number(current)) ? current : (rows[0]?.cliente_id ?? null));
    } catch (err) { setError(err.message || "Não foi possível carregar a caixa de entrada."); }
  }, [isTechnician]);

  const loadMessages = useCallback(async () => {
    if (!selectedId) { setMessages([]); setSelectedAvatar(null); setLoading(false); return; }
    try {
      const result = await getTeamMessages(selectedId);
      setMessages(result.mensagens || []);
      setSelectedAvatar(isTechnician ? result.cliente_avatar_url : null);
      setError("");
    }
    catch (err) { setError(err.message || "Não foi possível carregar as mensagens."); }
    finally { setLoading(false); }
  }, [selectedId, isTechnician]);

  useEffect(() => { loadContacts(); const timer = window.setInterval(loadContacts, 7000); return () => window.clearInterval(timer); }, [loadContacts]);
  useEffect(() => { setLoading(true); loadMessages(); const timer = window.setInterval(loadMessages, 5000); return () => window.clearInterval(timer); }, [loadMessages]);
  useEffect(() => { if (listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight; }, [messages]);

  function chooseImage(event) {
    const file = event.target.files?.[0]; if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) { setError("Escolha uma imagem JPG, PNG ou WEBP."); event.target.value = ""; return; }
    if (file.size > 1024 * 1024) { setError("A imagem deve ter no máximo 1 MB."); event.target.value = ""; return; }
    const reader = new FileReader();
    reader.onload = () => { setImage({ data: String(reader.result), type: file.type, name: file.name }); setError(""); };
    reader.onerror = () => setError("Não foi possível ler a imagem.");
    reader.readAsDataURL(file); event.target.value = "";
  }

  function handleComposerKeyDown(event) {
    if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
    event.preventDefault();
    event.currentTarget.form?.requestSubmit();
  }

  async function submit(event) {
    event.preventDefault();
    if (!selectedId || (!text.trim() && !image) || sending) return;
    setSending(true); setError("");
    try {
      const created = await sendTeamMessage(selectedId, { mensagem: text.trim(), imagem_data: image?.data || null, imagem_tipo: image?.type || null });
      setMessages(current => [...current, created]); setText(""); setImage(null);
      if (isTechnician) loadContacts();
    } catch (err) { setError(err.message || "Não foi possível enviar a mensagem."); }
    finally { setSending(false); }
  }

  return (
    <main className={isTechnician ? "tech-shell" : "team-chat-page"}>
      {isTechnician && <header className="tech-header"><div className="tech-brand"><span>G</span><div><strong>G-TECH</strong><small>PAINEL TÉCNICO</small></div></div><div className="team-chat-status"><i /> Equipe técnica</div></header>}
      <section className={isTechnician ? "tech-content team-chat-page" : "team-chat-page"}>
        <Link className="team-chat-back" to={isTechnician ? "/tecnico" : "/painel"}><ArrowLeft size={15} /> Voltar ao painel</Link>
        <div className="team-chat-heading"><div><span className="eyebrow">{isTechnician ? "CENTRAL DE ATENDIMENTO" : "SUPORTE G-TECH"}</span><h1>{isTechnician ? "Conversas com clientes" : "Converse com a equipe"}</h1><p>{isTechnician ? "Caixa compartilhada: qualquer técnico ativo pode visualizar e responder." : "Envie sua dúvida. O técnico disponível poderá responder por aqui."}</p></div><span className="team-chat-status"><i /> Atendimento da equipe</span></div>
        <div className={isTechnician ? "team-chat-layout" : "team-chat-layout team-chat-layout-client"}>
          {isTechnician && <aside className="team-chat-sidebar"><div className="team-chat-sidebar-head"><strong>Clientes</strong><span>{contacts.length} conversa(s) iniciada(s)</span></div><div className="team-chat-contacts">{contacts.length ? contacts.map(contact => <button type="button" key={contact.cliente_id} className={Number(selectedId) === Number(contact.cliente_id) ? "team-chat-contact active" : "team-chat-contact"} onClick={() => { setSelectedAvatar(null); setSelectedId(Number(contact.cliente_id)); }}><span className="team-chat-contact-avatar">{Number(selectedId) === Number(contact.cliente_id) && selectedAvatar ? <img src={selectedAvatar} alt={`Foto de ${contact.cliente_nome}`} /> : String(contact.cliente_nome || "C").slice(0,1).toUpperCase()}</span><span className="team-chat-contact-copy"><strong>{contact.cliente_nome}</strong><small>{contact.ultima_mensagem || (contact.ultima_tem_imagem ? "Imagem enviada" : contact.cliente_email)}</small></span></button>) : <div className="team-chat-empty">Nenhum cliente iniciou uma conversa ainda.</div>}</div></aside>}
          <section className="team-chat-main">
            <header className="team-chat-main-head"><span className="team-chat-contact-avatar">{isTechnician ? (selectedAvatar ? <img src={selectedAvatar} alt={`Foto de ${selected?.cliente_nome || "cliente"}`} /> : String(selected?.cliente_nome || "C").slice(0,1).toUpperCase()) : <Users size={17} />}</span><div><strong>{isTechnician ? (selected?.cliente_nome || "Selecione uma conversa") : "Equipe de suporte G-TECH"}</strong><span>{isTechnician ? (selected?.cliente_email || "Aguardando seleção") : "Equipe técnica · resposta pelo painel"}</span></div><span className="team-chat-status"><i /> {isTechnician ? "Compartilhado" : "Disponível"}</span></header>
            <div className="team-chat-messages" ref={listRef} aria-live="polite">
              {!selectedId ? <div className="team-chat-empty"><strong>Caixa de entrada vazia</strong>Quando um cliente enviar a primeira mensagem, a conversa aparecerá aqui.</div> : loading ? <p className="team-chat-loading">Carregando mensagens...</p> : messages.length === 0 ? <div className="team-chat-empty"><strong>Comece a conversa</strong>Envie uma mensagem para falar com a equipe técnica.</div> : messages.map(message => <article key={message.id} className={Number(message.autor_id) === Number(user?.id) ? "chat-message chat-message-own" : "chat-message"}><div className="chat-message-meta"><strong>{message.autor_nome}</strong><span>{message.autor_perfil === "tecnico" ? "Equipe técnica" : "Cliente"} · {new Date(message.criado_em).toLocaleString("pt-BR")}</span></div>{message.mensagem && <p>{message.mensagem}</p>}{message.imagem_data && <a href={message.imagem_data} target="_blank" rel="noreferrer"><img className="chat-message-image" src={message.imagem_data} alt="Imagem enviada na conversa" /></a>}</article>)}
            </div>
            {image && <div className="chat-image-preview"><img src={image.data} alt="Prévia da imagem" /><span>{image.name}</span><button type="button" onClick={() => setImage(null)} aria-label="Remover imagem"><X size={15} /></button></div>}
            {error && <p className="team-chat-error" role="alert">{error}</p>}
            <form className="ticket-chat-form team-chat-form" onSubmit={submit}><label className="chat-attach" title="Anexar imagem"><ImagePlus size={19} /><input type="file" accept="image/jpeg,image/png,image/webp" onChange={chooseImage} /></label><textarea value={text} onChange={event => setText(event.target.value)} onKeyDown={handleComposerKeyDown} maxLength={2000} rows={2}> placeholder="Escreva uma mensagem..." aria-label="Mensagem" /><button className="button-primary" type="submit" disabled={sending || !selectedId || (!text.trim() && !image)}><Send size={16} />{sending ? "Enviando..." : "Enviar"}</button></form>
            <p className="chat-hint"><ShieldCheck size={12} /> Mensagens salvas no histórico · Atualização automática · Imagens JPG, PNG ou WEBP até 1 MB</p>
          </section>
        </div>
      </section>
    </main>
  );
}
