import React, { useState } from "react"; //  O import do react  traz o hook useState para criar as interações  no campo de formulario qunado o usuário digitar
import { ArrowRight, ShieldCheck, Headset, Zap, UserPlus, Eye, EyeOff } from "lucide-react"; // importa os incones utilizados na tela de login
import { login, registerClient, requestTechnicianAccount } from "../services/api.js"; // ligação com a api que  traz as informações que fazem a comunicação HTTP com o Backend

// Textos exibidos conforme o perfil escolhido no seletor de acesso
const PROFILE_META = {
  cliente: {
    eyebrow: "PORTAL DO CLIENTE",
    loginTitle: "Acesse sua conta",
  },
  tecnico: {
    eyebrow: "ACESSO DA EQUIPE TÉCNICA",
    loginTitle: "Acesse sua conta",
  },
  admin: {
    eyebrow: "ÁREA ADMINISTRATIVA",
    loginTitle: "Acesse sua conta",
  },
};

export default function Login({ onLogin }) {
  // Estados de navegação entre perfil ("cliente" | "tecnico" | "admin") e tela ("login" | "register" | "technician-register")
  const [perfil, setPerfil] = useState("cliente");
  const [mode, setMode] = useState("login");

  // Estados dos campos do formulário
  const [nome, setNome] = useState("");
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [confirmarSenha, setConfirmarSenha] = useState("");
  const [empresa, setEmpresa] = useState("");
  const [telefone, setTelefone] = useState("");

  // Estados de visibilidade da senha e feedback da interface
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false); // Bloqueia ações duplicadas enquanto envia à API

  const isRegistering = mode === "register" || mode === "technician-register";
  const isTechnicianRegistration = mode === "technician-register";
  const currentProfileMeta = PROFILE_META[perfil] || PROFILE_META.cliente;

  // Limpa mensagens de erro/aviso e oculta novamente as senhas
  function clearFeedback() {
    setError("");
    setNotice("");
    setShowPassword(false);
    setShowConfirmPassword(false);
  }

  // Ao trocar o perfil, volta para o modo de login e limpa o feedback
  function handleProfileChange(value) {
    setPerfil(value);
    setMode("login");
    clearFeedback();
  }

  // Alterna entre login, cadastro de cliente e cadastro técnico
  function handleModeChange(nextMode) {
    setMode(nextMode);
    setConfirmarSenha("");
    clearFeedback();
  }

  // Envia os dados conforme o modo ativo e notifica o componente pai em caso de sucesso
  async function handleSubmit(e) {
    e.preventDefault(); // Evita o recarregamento padrão da página HTML
    clearFeedback();
    setBusy(true);

    const normalizedEmail = email.trim().toLowerCase();

    try {
      if (isTechnicianRegistration) {
        if (senha !== confirmarSenha) {
          throw new Error("As senhas não coincidem.");
        }
        const result = await requestTechnicianAccount({
          nome: nome.trim(),
          email: normalizedEmail,
          senha,
          telefone: telefone.trim(),
        });
        onLogin(result.user);
        return;
      }

      if (mode === "register") {
        if (senha !== confirmarSenha) {
          throw new Error("As senhas não coincidem.");
        }
        const user = await registerClient({
          nome: nome.trim(),
          email: normalizedEmail,
          senha,
          empresa: empresa.trim(),
        });
        onLogin(user);
        return;
      }

      const user = await login(normalizedEmail, senha, perfil);
      onLogin(user);
    } catch (err) {
      setError(err.message || "Não foi possível concluir a operação.");
    } finally {
      setBusy(false); // Sempre libera o botão após finalizar a requisição
    }
  }

  const submitLabel = busy
    ? "Aguarde..."
    : isTechnicianRegistration
      ? "Criar conta técnica"
      : mode === "register"
        ? "Criar conta"
        : "Entrar";

  const headingText = isTechnicianRegistration
    ? "Cadastro técnico"
    : mode === "register"
      ? "Criar conta de cliente"
      : currentProfileMeta.loginTitle;

  return (
    <main className="auth-screen">
      {/* Coluna institucional com apresentação da plataforma */}
      <section className="auth-showcase">
        <div className="auth-brand">
          <span className="brand-mark">G</span> G-TECH
        </div>
        <div className="showcase-content">
          <span className="eyebrow">SUPORTE TÉCNICO INTELIGENTE</span>
          <h1>
            Seu suporte.
            <br />
            <em>Mais simples.</em>
          </h1>
          <p>
            Abra solicitações, acompanhe atualizações e tenha todo o suporte técnico em um só
            lugar.
          </p>
          <div className="showcase-points">
            <span>
              <ShieldCheck /> Acesso por perfil
            </span>
            <span>
              <Zap /> Chamados centralizados
            </span>
            <span>
              <Headset /> Equipe técnica especializada
            </span>
          </div>
        </div>
        <div className="auth-footer">G-TECH · Plataforma de atendimento</div>
      </section>

      {/* Coluna do formulário de autenticação e cadastro */}
      <section className="auth-form-area">
        <form className="auth-form" onSubmit={handleSubmit}>
          <div className="mobile-auth-brand">
            <span className="brand-mark">G</span> G-TECH
          </div>
          <span className="eyebrow">{currentProfileMeta.eyebrow}</span>
          <h2>{headingText}</h2>
          <p className="muted">Escolha como deseja acessar a plataforma.</p>

          <label>
            Tipo de acesso
            <select className="tipo-acesso"
              value={perfil}
              onChange={(e) => handleProfileChange(e.target.value)}
              disabled={isRegistering || busy}
            >
              <option value="cliente">Sou cliente</option>
              <option value="tecnico">Sou técnico</option>
              <option value="admin">Sou administrador</option>
            </select>
          </label>

          {/* Campos extras exibidos apenas nos modos de cadastro */}
          {isRegistering && (
            <label>
              Nome completo
              <input
                value={nome}
                onChange={(e) => setNome(e.target.value)}
                required
                minLength="2"
                maxLength="120"
                autoComplete="off"
                disabled={busy}
              />
            </label>
          )}

          {mode === "register" && (
            <label>
              Empresa (opcional)
              <input
                value={empresa}
                onChange={(e) => setEmpresa(e.target.value)}
                maxLength="160"
                disabled={busy}
              />
            </label>
          )}

          {isTechnicianRegistration && (
            <label>
              Telefone (opcional)
              <input
                value={telefone}
                onChange={(e) => setTelefone(e.target.value)}
                maxLength="30"
                autoComplete="off"
                disabled={busy}
              />
            </label>
          )}

          <label>
            E-mail
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="off "
              required
              maxLength="190"
              disabled={busy}
            />
          </label>

          {/* Campo de senha com alternância entre texto oculto e visível */}
          <label>
            Senha
            <div className="password-field">
              <input
                type={showPassword ? "text" : "password"}
                value={senha}
                onChange={(e) => setSenha(e.target.value)}
                autoComplete= "new-password"
                minLength={isRegistering ? "12" : "1"}
                maxLength="128"
                required
                disabled={busy}
              />
              <button
                type="button"
                className="password-toggle"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"}
                disabled={busy}
              >
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </label>

          {/* Confirmação de senha também com botão de visualização */}
          {isRegistering && (
            <label>
              Confirmar senha
              <div className="password-field">
                <input
                  type={showConfirmPassword ? "text" : "password"}
                  value={confirmarSenha}
                  onChange={(e) => setConfirmarSenha(e.target.value)}
                  autoComplete="off"
                  minLength="12"
                  maxLength="128"
                  required
                  disabled={busy}
                />
                <button
                  type="button"
                  className="password-toggle"
                  onClick={() => setShowConfirmPassword((prev) => !prev)}
                  aria-label={
                    showConfirmPassword
                      ? "Ocultar confirmação de senha"
                      : "Mostrar confirmação de senha"
                  }
                  disabled={busy}
                >
                  {showConfirmPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </label>
          )}

          {/* Feedback de erro ou aviso da operação */}
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}

          {notice && (
            <p className="feedback success" role="status">
              {notice}
            </p>
          )}

          <button className="button-primary button-wide" disabled={busy}>
            {submitLabel} <ArrowRight size={18} />
          </button>

          {/* Alternância entre login e cadastro para cliente */}
          {perfil === "cliente" && (
            <p className="auth-switch">
              {mode === "login" ? "Ainda não tem conta?" : "Já possui cadastro?"}{" "}
              <button
                type="button"
                onClick={() => handleModeChange(mode === "login" ? "register" : "login")}
                disabled={busy}
              >
                {mode === "login" ? "Criar conta" : "Fazer login"}
              </button>
            </p>
          )}

          {/* Alternância entre login e cadastro técnico */}
          {perfil === "tecnico" && (
            <div className="auth-switch auth-switch-technical">
              {isTechnicianRegistration ? (
                <>
                  <span>Já possui cadastro?</span>
                  <button
                    className="auth-switch-link"
                    type="button"
                    onClick={() => handleModeChange("login")}
                    disabled={busy}
                  >
                    Voltar ao login
                  </button>
                </>
              ) : (
                <>
                  <span>Ainda não tem acesso?</span>
                  <button
                    className="auth-switch-cta"
                    type="button"
                    onClick={() => handleModeChange("technician-register")}
                    disabled={busy}
                  >
                    <UserPlus size={16} /> Criar conta técnica
                  </button>
                </>
              )}
            </div>
          )}

          <div className="demo-note">
            <ShieldCheck size={17} />
            <span>
              <strong>Autenticação protegida</strong> — o cadastro técnico cria uma conta ativa e
              permite entrar imediatamente.
            </span>
          </div>
        </form>
      </section>
    </main>
  );
}