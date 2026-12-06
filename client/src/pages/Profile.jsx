import React, { useEffect, useState } from "react";
import { Camera, ShieldCheck, UserRound, Save, Trash2 } from "lucide-react";

export default function Profile({ user, onSave }) {
  const [form, setForm] = useState({ nome: user?.nome || user?.name || "", telefone: user?.telefone || "", empresa: user?.empresa || "" });
  const [avatar, setAvatar] = useState(user?.avatar_url || "");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    setForm({ nome: user?.nome || user?.name || "", telefone: user?.telefone || "", empresa: user?.empresa || "" });
    setAvatar(user?.avatar_url || "");
  }, [user]);

  function choosePhoto(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setError("Use uma imagem JPG, PNG ou WEBP.");
      event.target.value = "";
      return;
    }
    if (file.size > 1024 * 1024) {
      setError("A foto deve ter no máximo 1 MB.");
      event.target.value = "";
      return;
    }
    const reader = new FileReader();
    reader.onload = () => { setAvatar(String(reader.result)); setError(""); };
    reader.onerror = () => setError("Não foi possível ler a imagem.");
    reader.readAsDataURL(file);
  }

  async function submit(event) {
    event.preventDefault();
    setBusy(true); setError(""); setMessage("");
    try {
      await onSave({ ...form, avatar_url: avatar || null });
      setMessage("Seu perfil foi atualizado com sucesso.");
    } catch (err) {
      setError(err.message || "Não foi possível salvar seu perfil.");
    } finally { setBusy(false); }
  }

  const name = user?.nome || user?.name || "Usuário";
  return <section className="content-card profile-card">
    <div className="profile-heading">
      <div className="profile-avatar">{avatar ? <img src={avatar} alt="Foto do perfil"/> : <UserRound/>}</div>
      <div><h3>{name}</h3><span>{user?.perfil === "tecnico" ? "Equipe técnica" : user?.perfil === "admin" ? "Administrador" : "Conta de cliente"}</span></div>
    </div>
    <form className="ticket-form profile-edit-form" onSubmit={submit}>
      <div className="profile-photo-actions">
        <label className="profile-photo-button"><Camera size={16}/> Adicionar / trocar foto<input type="file" accept="image/png,image/jpeg,image/webp" onChange={choosePhoto}/></label>
        {avatar && <button type="button" className="profile-remove-photo" onClick={() => setAvatar("")}><Trash2 size={15}/> Remover foto</button>}
        <small>JPG, PNG ou WEBP · até 1 MB.</small>
      </div>
      <label>Nome completo<input value={form.nome} minLength={2} maxLength={120} required onChange={e => setForm(v => ({...v,nome:e.target.value}))}/></label>
      <label>E-mail<input value={user?.email || ""} disabled readOnly/></label>
      <label>Telefone<input value={form.telefone} maxLength={30} onChange={e => setForm(v => ({...v,telefone:e.target.value}))} placeholder="(00) 00000-0000"/></label>
      {user?.perfil === "cliente" && <label>Empresa<input value={form.empresa} maxLength={160} onChange={e => setForm(v => ({...v,empresa:e.target.value}))} placeholder="Nome da empresa (opcional)"/></label>}
      {error && <p className="feedback error" role="alert">{error}</p>}
      {message && <p className="feedback success" role="status">{message}</p>}
      <button className="button-primary profile-save-button" type="submit" disabled={busy}><Save size={16}/>{busy ? "Salvando..." : "Salvar alterações"}</button>
      <div className="privacy-note"><ShieldCheck size={17}/> Seu e-mail e tipo de conta são protegidos e não podem ser alterados por esta tela.</div>
    </form>
  </section>;
}
