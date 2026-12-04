
// perfil do cliente
import React from "react";
import {ShieldCheck,UserRound} from "lucide-react";
export default function Profile({user}){return <section className="content-card profile-card"><div className="profile-heading"><div className="profile-avatar"><UserRound/></div><div><h3>{user?.name||user?.nome||"Cliente"}</h3><span>Conta de cliente</span></div></div><div className="ticket-form"><label>Nome completo<input value={user?.name||user?.nome||""} disabled readOnly/></label><label>E-mail<input value={user?.email||""} disabled readOnly/></label><div className="privacy-note"><ShieldCheck size={17}/> Os dados da conta são autenticados pelo servidor. A edição de perfil será disponibilizada em uma etapa posterior.</div></div></section>}