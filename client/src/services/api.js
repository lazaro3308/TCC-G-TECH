export const API_URL = (import.meta.env.VITE_API_URL || (import.meta.env.PROD ? "" : "http://localhost:3000")).replace(/\/+$/, "");

export async function apiRequest(path, options = {}) {
  let response;
  try {
    response = await fetch(API_URL + path, {
      ...options,
      credentials: "include",
      headers: { "Content-Type": "application/json", ...(options.headers || {}) },
    });
  } catch {
    throw new Error("Não foi possível conectar à API. Confira se o servidor está ativo e se VITE_API_URL aponta para a porta correta.");
  }

  if (response.status === 204) return null;

  const rawText = await response.text();
  let data = null;

  if (rawText) {
    try {
      data = JSON.parse(rawText);
    } catch {
      throw new Error(`HTTP ${response.status}: ${rawText.slice(0, 120)}`);
    }
  }

  if (!response.ok) {
    throw new Error((data && data.mensagem) || `Falha na comunicação com o servidor (HTTP ${response.status}).`);
  }

  return data;
}

export const getSession = () => {
  try { return JSON.parse(sessionStorage.getItem("gtech_user")); }
  catch { return null; }
};
export const saveSession = user => sessionStorage.setItem("gtech_user", JSON.stringify(user));
export const clearSession = () => sessionStorage.removeItem("gtech_user");

export async function login(email, senha, perfil) {
  const data = await apiRequest("/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, senha, perfil }),
  });
  const user = { ...data.usuario, name: data.usuario.nome };
  saveSession(user);
  return user;
}
export async function registerClient(data) {
  const result = await apiRequest("/auth/register", { method: "POST", body: JSON.stringify(data) });
  const user = { ...result.usuario, name: result.usuario.nome };
  saveSession(user);
  return user;
}
export async function requestTechnicianAccount(data) {
  const result = await apiRequest("/auth/register-technician", {
    method: "POST",
    body: JSON.stringify(data),
  });
  const user = { ...result.usuario, name: result.usuario.nome };
  saveSession(user);
  return { ...result, user };
}
export async function getTechnicianRequests(status = "pendente") {
  return (await apiRequest("/admin/solicitacoes?status=" + encodeURIComponent(status))).solicitacoes || [];
}
export async function decideTechnicianRequest(id, decisao, motivo = "") {
  return apiRequest("/admin/solicitacoes/" + encodeURIComponent(id), {
    method: "PATCH",
    body: JSON.stringify({ decisao, motivo }),
  });
}
export async function getAdminTechnicians() {
  return (await apiRequest("/admin/tecnicos")).tecnicos || [];
}
export async function restoreSession() {
  const data = await apiRequest("/auth/me");
  const user = { ...data.usuario, name: data.usuario.nome };
  saveSession(user);
  return user;
}
export async function logout() {
  try { await apiRequest("/auth/logout", { method: "POST" }); }
  finally { clearSession(); }
}

export async function getTickets(filters = {}) {
  const params = new URLSearchParams();
  Object.entries(filters).forEach(([key, value]) => {
    if (value && value !== "Todos") params.set(key, value);
  });
  const query = params.toString();
  const rows = (await apiRequest("/chamados" + (query ? `?${query}` : ""))).chamados || [];
  return rows.map(ticket => ({
    ...ticket,
    id: ticket.codigo || String(ticket.id),
    title: ticket.titulo,
    category: ticket.categoria,
    priority: ticket.prioridade,
    description: ticket.descricao,
    date: ticket.criado_em ? String(ticket.criado_em).slice(0, 10) : "",
    updates: 0,
  }));
}
export async function getTicketHistory(id) {
  return (await apiRequest(`/chamados/${encodeURIComponent(id)}/historico`)).historico || [];
}
export async function clearTicketHistory(ticketId) {
  return apiRequest(`/chamados/${encodeURIComponent(ticketId)}/historico`, {
    method: "DELETE",
  });
}
export async function getTechnicians() {
  return (await apiRequest("/tecnico/responsaveis")).tecnicos || [];
}

export async function createTicket(data) {
  const ticket = (await apiRequest("/chamados", {
    method: "POST",
    body: JSON.stringify({
      titulo: data.title,
      categoria: data.category,
      prioridade: data.priority,
      descricao: data.description,
      anexos: data.anexos || [],
    }),
  })).chamado;
  return {
    ...ticket,
    id: ticket.codigo || String(ticket.id),
    title: ticket.titulo,
    description: ticket.descricao,
    date: new Date().toISOString().slice(0, 10),
    updates: 0,
  };
}

export async function deleteTicket(ticketId) {
  return apiRequest(`/chamados/${encodeURIComponent(ticketId)}`, {
    method: "DELETE",
  });
}

export function saveTickets() { /* Chamados são persistidos exclusivamente pela API/MySQL. */ }
export async function updateProfile(data) {
  const result = await apiRequest("/auth/profile", { method: "PATCH", body: JSON.stringify(data) });
  const user = { ...result.usuario, name: result.usuario.nome };
  saveSession(user);
  return user;
}

export async function setTechnicianActive(id, ativo) {
  return apiRequest("/admin/tecnicos/" + encodeURIComponent(id), {
    method: "PATCH",
    body: JSON.stringify({ ativo }),
  });
}
export async function getTicketMessages(id) {
  return (await apiRequest(`/chamados/${encodeURIComponent(id)}/mensagens`)).mensagens || [];
}
export async function sendTicketMessage(id, data) {
  return (await apiRequest(`/chamados/${encodeURIComponent(id)}/mensagens`, {
    method: "POST",
    body: JSON.stringify(data),
  })).mensagem;
}

export async function getTicketAttachments(id) {
  return (await apiRequest(`/chamados/${encodeURIComponent(id)}/anexos`)).anexos || [];
}


// Conversa independente entre cada cliente e a equipe técnica.
export async function getTeamConversations() {
  return (await apiRequest("/conversas")).conversas || [];
}
export async function getTeamMessages(clientId) {
  return (await apiRequest(`/conversas/${encodeURIComponent(clientId)}/mensagens`)).mensagens || [];
}
export async function sendTeamMessage(clientId, data) {
  return (await apiRequest(`/conversas/${encodeURIComponent(clientId)}/mensagens`, {
    method: "POST",
    body: JSON.stringify(data),
  })).mensagem;
}

