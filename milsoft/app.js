// MILSOFT ADV — Etapa 1 (Base): login, perfis, painel e equipe.
import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";

// Chave pública (publishable): pode ficar no site. As regras de acesso ficam no banco (RLS).
const SUPABASE_URL = "https://pbvpewlaceyhqqmzawbp.supabase.co";
const SUPABASE_CHAVE = "sb_publishable_Io1V5nm-wo0W_4jhQNtNnw_toQL7X0V";
const sb = createClient(SUPABASE_URL, SUPABASE_CHAVE);

const $ = s => document.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const PAPEIS = { admin: "Administrador", advogado: "Advogado(a)", secretario: "Secretário(a)", parceiro: "Escritório parceiro", pendente: "Aguardando liberação" };

const IC = {
 painel: '<path d="M3 3h7v9H3zM14 3h7v5h-7zM14 12h7v9h-7zM3 16h7v5H3z"/>',
 clientes: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8"/>',
 processos: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h8"/>',
 intimacoes: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.9 1.9 0 0 0 3.4 0"/>',
 financeiro: '<path d="M12 1v22M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>',
 parcerias: '<path d="M8 12l3 3 5-5"/><path d="M2 12l4-4 4 2 4-4 4 4 4 2-4 4-4 4-4-2-4 2z"/>',
 marketing: '<path d="M3 11l18-8v18L3 13z"/><path d="M11.6 16.8a3 3 0 1 1-5.8-1.6"/>',
 agentes: '<rect x="4" y="8" width="16" height="12" rx="2"/><path d="M12 4v4M9 14h.01M15 14h.01"/>',
 quadro: '<rect x="3" y="4" width="5" height="16" rx="1"/><rect x="10" y="4" width="5" height="10" rx="1"/><rect x="17" y="4" width="4" height="13" rx="1"/>',
 equipe: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
 sair: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>'
};
const svg = n => `<svg viewBox="0 0 24 24" aria-hidden="true">${IC[n]}</svg>`;

const MODULOS = [
 { id: "clientes", nome: "Clientes", desc: "Cadastro, contatos, atendimentos e documentos pendentes.", etapa: 2 },
 { id: "processos", nome: "Processos", desc: "Casos, prazos, agenda e responsáveis.", etapa: 3 },
 { id: "intimacoes", nome: "Intimações e andamentos", desc: "Verificação diária no Tramitação e alertas de prazo.", etapa: 4 },
 { id: "financeiro", nome: "Financeiro", desc: "Honorários, parcelas, despesas e relatórios.", etapa: 5 },
 { id: "parcerias", nome: "Parcerias", desc: "Escritórios parceiros, casos compartilhados e repasses.", etapa: 6 },
 { id: "marketing", nome: "Marketing", desc: "Calendário de posts e captação de clientes.", etapa: 7 },
 { id: "agentes", nome: "Agentes", desc: "Atendimento, organização, publicações e assistente jurídico.", etapa: 8 }
];

let perfil = null;

// ---------- utilidades ----------
function toast(t) {
 const el = $("#toast"); el.textContent = t; el.hidden = false;
 clearTimeout(toast.t); toast.t = setTimeout(() => (el.hidden = true), 3200);
}
function mostrar(id) {
 for (const t of ["#carregando", "#tela-login", "#tela-pendente", "#tela-app"]) $(t).hidden = t !== id;
}
function iniciais(n) {
 const p = String(n || "?").trim().split(/\s+/);
 return ((p[0]?.[0] || "?") + (p.length > 1 ? p[p.length - 1][0] : "")).toUpperCase();
}
function traduzErro(e) {
 const m = (e?.message || String(e)).toLowerCase();
 if (m.includes("invalid login")) return "E-mail ou senha incorretos.";
 if (m.includes("email not confirmed")) return "Confirme seu e-mail pelo link que enviamos antes de entrar.";
 if (m.includes("already registered")) return "Este e-mail já tem conta. Use Entrar.";
 if (m.includes("password")) return "A senha precisa ter pelo menos 6 caracteres.";
 if (m.includes("rate limit")) return "Muitas tentativas. Aguarde alguns minutos.";
 if (m.includes("failed to fetch")) return "Sem conexão com o servidor. Verifique a internet.";
 return e?.message || "Algo deu errado. Tente de novo.";
}
async function registrar(acao, detalhe = "") {
 try { await sb.from("atividades").insert({ acao, detalhe }); } catch (_) {}
}

// ---------- login ----------
let modoCadastro = false;
$("#alternar-cadastro").onclick = () => {
 modoCadastro = !modoCadastro;
 $("#campo-nome").hidden = !modoCadastro;
 $("#btn-entrar").textContent = modoCadastro ? "Criar conta" : "Entrar";
 $("#alternar-cadastro").textContent = modoCadastro ? "Já tenho conta? Entrar" : "Primeiro acesso? Criar conta";
 $("#form-login").senha.autocomplete = modoCadastro ? "new-password" : "current-password";
 $("#msg-login").textContent = "";
};

$("#form-login").onsubmit = async ev => {
 ev.preventDefault();
 const f = ev.target, msg = $("#msg-login"), btn = $("#btn-entrar");
 const email = f.email.value.trim(), senha = f.senha.value, nome = f.nome.value.trim();
 msg.className = "msg";
 if (!email || senha.length < 6) { msg.textContent = "Informe o e-mail e uma senha com pelo menos 6 caracteres."; return; }
 if (modoCadastro && !nome) { msg.textContent = "Informe seu nome."; return; }
 btn.disabled = true; msg.textContent = "";
 try {
  if (modoCadastro) {
   const { data, error } = await sb.auth.signUp({ email, password: senha, options: { data: { nome }, emailRedirectTo: location.href.split("#")[0] } });
   if (error) throw error;
   if (!data.session) { msg.className = "msg ok"; msg.textContent = "Conta criada. Abra o link que enviamos para o seu e-mail e depois entre aqui."; }
  } else {
   const { error } = await sb.auth.signInWithPassword({ email, password: senha });
   if (error) throw error;
  }
 } catch (e) { msg.textContent = traduzErro(e); }
 btn.disabled = false;
};

$("#esqueci").onclick = async () => {
 const email = $("#form-login").email.value.trim(), msg = $("#msg-login");
 if (!email) { msg.className = "msg"; msg.textContent = "Digite seu e-mail acima e toque de novo em “Esqueci minha senha”."; return; }
 const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: location.href.split("#")[0] });
 msg.className = error ? "msg" : "msg ok";
 msg.textContent = error ? traduzErro(error) : "Enviamos um link para redefinir a senha no seu e-mail.";
};

document.addEventListener("click", async e => {
 if (e.target.closest("[data-sair]")) { e.preventDefault(); await sb.auth.signOut(); }
});
$("#pendente-atualizar").onclick = () => carregarPerfil();

// ---------- sessão ----------
async function carregarPerfil() {
 const { data: { session } } = await sb.auth.getSession();
 if (!session) { perfil = null; mostrar("#tela-login"); return; }
 const { data, error } = await sb.from("perfis").select("*").eq("id", session.user.id).maybeSingle();
 if (error || !data) {
  mostrar("#tela-pendente");
  $("#pendente-texto").textContent = error ? "Não foi possível ler seu perfil. O banco de dados ainda precisa ser configurado (rode o arquivo 01_base.sql no Supabase)." : "Seu perfil ainda não foi criado. Peça ao administrador para verificar.";
  return;
 }
 perfil = data;
 if (!perfil.ativo) { mostrar("#tela-pendente"); $("#pendente-texto").textContent = "Seu acesso está desativado. Fale com o administrador."; return; }
 if (perfil.papel === "pendente") { mostrar("#tela-pendente"); $("#pendente-texto").textContent = "Seu acesso está aguardando liberação do administrador."; return; }
 iniciarApp();
}

let ultimoEvento = "";
sb.auth.onAuthStateChange((ev) => {
 if (ev === "PASSWORD_RECOVERY") { novaSenha(); return; }
 if (ev === ultimoEvento && ev === "TOKEN_REFRESHED") return;
 ultimoEvento = ev;
 if (ev === "SIGNED_IN" || ev === "SIGNED_OUT" || ev === "INITIAL_SESSION") setTimeout(carregarPerfil, 0);
});

async function novaSenha() {
 const s = prompt("Digite a nova senha (mínimo 6 caracteres):");
 if (!s || s.length < 6) return toast("Senha não alterada.");
 const { error } = await sb.auth.updateUser({ password: s });
 toast(error ? traduzErro(error) : "Senha alterada.");
}

// ---------- aplicativo ----------
let appIniciado = false;
function iniciarApp() {
 mostrar("#tela-app");
 $("#nome-usuario").textContent = perfil.nome || perfil.email;
 $("#papel-usuario").textContent = PAPEIS[perfil.papel] || perfil.papel;
 $("#avatar").textContent = iniciais(perfil.nome || perfil.email);
 montarMenu();
 if (!appIniciado) { appIniciado = true; registrar("entrou no sistema"); window.addEventListener("hashchange", rota); }
 rota();
}

function montarMenu() {
 const itens = [
  `<a href="#painel">${svg("painel")}Painel</a>`,
  ...MODULOS.map(m => `<a href="#${m.id}">${svg(m.id)}${esc(m.nome)}<span class="etq">Etapa ${m.etapa}</span></a>`),
  "<hr>",
  `<a href="../" target="_blank" rel="noopener">${svg("quadro")}Quadro de casos (atual)</a>`,
  perfil.papel === "admin" ? `<a href="#equipe">${svg("equipe")}Equipe e acessos</a>` : "",
  `<a href="#" class="sair" data-sair>${svg("sair")}Sair</a>`
 ];
 $("#menu").innerHTML = itens.join("");
}

function fecharMenu() { $("#menu").classList.remove("aberto"); $("#veu").hidden = true; }
$("#abrir-menu").onclick = () => { $("#menu").classList.add("aberto"); $("#veu").hidden = false; };
$("#veu").onclick = fecharMenu;
$("#menu").addEventListener("click", e => { if (e.target.closest("a")) fecharMenu(); });

$("#tema").onclick = () => {
 const escuro = document.documentElement.dataset.theme !== "dark";
 document.documentElement.dataset.theme = escuro ? "dark" : "light";
 try { localStorage.setItem("milsoft-tema", escuro ? "dark" : "light"); } catch (_) {}
};

function rota() {
 const id = (location.hash || "#painel").slice(1);
 for (const a of document.querySelectorAll("#menu a")) {
  if (a.getAttribute("href") === "#" + id) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
 }
 const c = $("#conteudo");
 if (id === "equipe" && perfil.papel === "admin") return telaEquipe(c);
 const m = MODULOS.find(x => x.id === id);
 if (m) return telaEmConstrucao(c, m);
 telaPainel(c);
}

function telaPainel(c) {
 const hora = new Date().getHours();
 const saud = hora < 12 ? "Bom dia" : hora < 18 ? "Boa tarde" : "Boa noite";
 const primeiro = (perfil.nome || "").split(" ")[0];
 c.innerHTML = `
  <div class="boas-vindas"><h2>${saud}${primeiro ? ", " + esc(primeiro) : ""}!</h2>
   <p>${new Date().toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</p></div>
  <div class="secao">Módulos</div>
  <div class="grade">
   ${MODULOS.map(m => `<a class="cartao" href="#${m.id}"><span class="ic">${svg(m.id)}</span><h3>${esc(m.nome)}</h3><p>${esc(m.desc)}</p><span class="selo">Em construção · Etapa ${m.etapa}</span></a>`).join("")}
   <a class="cartao" href="../" target="_blank" rel="noopener"><span class="ic">${svg("quadro")}</span><h3>Quadro de casos</h3><p>O quadro atual continua funcionando enquanto o módulo Processos é construído.</p><span class="selo pronto">Em uso</span></a>
  </div>`;
 c.focus({ preventScroll: true });
}

function telaEmConstrucao(c, m) {
 c.innerHTML = `<h2>${esc(m.nome)}</h2><p class="sub">${esc(m.desc)}</p>
  <div class="vazio"><div class="cartao vazio-ic"><span class="ic">${svg(m.id)}</span></div>
  <h3>Em construção</h3><p>Este módulo faz parte da etapa ${m.etapa} do MILSOFT ADV e vai aparecer aqui assim que estiver pronto.</p></div>`;
 c.focus({ preventScroll: true });
}

async function telaEquipe(c) {
 c.innerHTML = `<h2>Equipe e acessos</h2><p class="sub">Libere quem criou conta e defina o papel de cada pessoa.</p>
  <div class="aviso">Para adicionar alguém, envie o endereço deste site para a pessoa e peça para ela tocar em <strong>“Primeiro acesso? Criar conta”</strong>. A conta aparece aqui como <strong>Aguardando liberação</strong> até você escolher o papel.</div>
  <div class="lista" id="lista-equipe"><div class="giro"></div></div>`;
 const { data, error } = await sb.from("perfis").select("*").order("criado_em");
 const lista = $("#lista-equipe");
 if (error) { lista.innerHTML = `<p class="msg">${esc(traduzErro(error))}</p>`; return; }
 lista.innerHTML = data.map(p => {
  const eu = p.id === perfil.id;
  const selo = !p.ativo ? '<span class="selo inativo">Desativado</span>' : p.papel === "pendente" ? '<span class="selo pendente">Aguardando liberação</span>' : "";
  return `<div class="pessoa" data-id="${p.id}">
   <span class="avatar">${esc(iniciais(p.nome || p.email))}</span>
   <div class="pessoa-txt"><strong>${esc(p.nome || "(sem nome)")}${eu ? " (você)" : ""}</strong><small>${esc(p.email)}</small>${selo}</div>
   <div class="pessoa-acoes">
    <select aria-label="Papel de ${esc(p.nome || p.email)}" data-papel ${eu ? "disabled" : ""}>
     ${Object.entries(PAPEIS).map(([k, v]) => `<option value="${k}" ${k === p.papel ? "selected" : ""}>${v}</option>`).join("")}
    </select>
    ${eu ? "" : `<button class="btn" data-ativo="${p.ativo ? "0" : "1"}" type="button">${p.ativo ? "Desativar" : "Reativar"}</button>`}
   </div></div>`;
 }).join("") || "<p>Nenhuma conta ainda.</p>";

 lista.onchange = async e => {
  const sel = e.target.closest("[data-papel]"); if (!sel) return;
  const id = sel.closest(".pessoa").dataset.id;
  const { error } = await sb.from("perfis").update({ papel: sel.value }).eq("id", id);
  if (error) return toast(traduzErro(error));
  registrar("alterou papel", `${id} → ${sel.value}`);
  toast("Papel atualizado."); telaEquipe(c);
 };
 lista.onclick = async e => {
  const b = e.target.closest("[data-ativo]"); if (!b) return;
  const id = b.closest(".pessoa").dataset.id, ativo = b.dataset.ativo === "1";
  const { error } = await sb.from("perfis").update({ ativo }).eq("id", id);
  if (error) return toast(traduzErro(error));
  registrar(ativo ? "reativou acesso" : "desativou acesso", id);
  toast(ativo ? "Acesso reativado." : "Acesso desativado."); telaEquipe(c);
 };
}

// ---------- instalar como aplicativo ----------
if ("serviceWorker" in navigator) addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
