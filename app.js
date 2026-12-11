/* Quadro de casos — tudo fica no navegador (localStorage). Nenhum dado sai do aparelho. */
"use strict";
(() => {
const VERSAO = "1.1.0";
const K_CASOS = "quadro-casos:casos", K_CFG = "quadro-casos:config", K_FIL = "quadro-casos:filtros";

const ETAPAS = [
 ["atendimento", "Atendimento", "Cliente novo ou análise de viabilidade"],
 ["documentos", "Documentos pendentes", "Falta algo do cliente ou de terceiros"],
 ["redacao", "Peça em redação", "Inicial, emenda, réplica, recurso"],
 ["revisao", "Revisão", "Com o advogado para revisar"],
 ["pronto", "Pronto para protocolar", "Revisado, falta protocolar"],
 ["protocolado", "Protocolado", "Ajuizado ou pedido feito"],
 ["aguardando", "Aguardando andamento", "Perícia, audiência, decisão, resposta"]
];
const ETAPA_NOME = Object.fromEntries(ETAPAS.map(e => [e[0], e[1]]));
const AREAS = ["Previdenciário", "Cível e consumidor", "Família e sucessões", "Trabalhista", "Criminal", "Fazenda pública", "Agrário"];
const CAMPOS = ["cliente", "acao", "area", "etapa", "proximo", "prazo", "processo", "obs", "telefone", "cidade", "atendimento", "indicacao", "relato"];

/* ---------- utilitários ---------- */
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const iso = d => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
let hoje = iso(new Date());
const dias = s => { if (!s) return null; const [a, b, c] = s.split("-").map(Number), [x, y, z] = hoje.split("-").map(Number); return Math.round((Date.UTC(a, b - 1, c) - Date.UTC(x, y - 1, z)) / 864e5); };
const br = s => s ? s.split("-").reverse().join("/") : "";
const norm = v => String(v ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
const novoId = p => (p || "c") + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const SEMANA = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
const iniciais = n => { const p = String(n).trim().split(/\s+/); return ((p[0] || "")[0] || "").toUpperCase() + (p.length > 1 ? (p[p.length - 1][0] || "").toUpperCase() : ""); };
const areaCls = a => { if (!a) return ""; const i = AREAS.findIndex(x => norm(x) === norm(a)); if (i >= 0) return "a" + i; let h = 0; for (const ch of norm(a)) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return "a" + (h % 8); };
const pend = c => (c.documentos || []).filter(d => !d.ok).length;
const ICON = {
 passo: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14m-6-6 6 6-6 6"/></svg>',
 cal: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/></svg>',
 doc: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6"/></svg>'
};

/* ---------- armazenamento local ---------- */
let casos = new Map();
const cfg = { nome: "", equipe: [], tema: "auto", ultimoBackup: "", lembreteAdiado: "" };
const st = { q: "", area: "", resp: "", meus: false, prazo: false, docs: false, arq: false, col: "atendimento", view: "quadro" };

function lerLocal(k, padrao) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : padrao; } catch (e) { return padrao; } }
function carregar() {
 const l = lerLocal(K_CASOS, []);
 casos = new Map((Array.isArray(l) ? l : []).filter(c => c && c.id && c.cliente).map(c => [c.id, c]));
 Object.assign(cfg, lerLocal(K_CFG, {}));
 Object.assign(st, lerLocal(K_FIL, {}), { q: "" });
 if (!ETAPA_NOME[st.col]) st.col = "atendimento";
 if (st.view !== "prazos") st.view = "quadro";
}
function gravarCasos() {
 try { localStorage.setItem(K_CASOS, JSON.stringify([...casos.values()])); return true; }
 catch (e) { toast("Não consegui salvar: o espaço do navegador acabou. Exporte um backup e apague casos arquivados.", { err: true }); return false; }
}
const gravarCfg = () => { try { localStorage.setItem(K_CFG, JSON.stringify(cfg)); } catch (e) {} };
const gravarFil = () => { try { localStorage.setItem(K_FIL, JSON.stringify({ area: st.area, resp: st.resp, meus: st.meus, prazo: st.prazo, docs: st.docs, arq: st.arq, col: st.col, view: st.view })); } catch (e) {} };
window.addEventListener("storage", e => { if (e.key === K_CASOS || e.key === K_CFG) { carregar(); aplicarTema(); render(); } });
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});

/* ---------- tema ---------- */
const mq = matchMedia("(prefers-color-scheme: dark)");
function aplicarTema() {
 const t = cfg.tema === "dark" || (cfg.tema !== "light" && mq.matches) ? "dark" : "light";
 document.documentElement.dataset.theme = t;
}
mq.addEventListener?.("change", aplicarTema);

/* ---------- pessoas ---------- */
function pessoas() {
 const s = new Map();
 const add = n => { n = String(n || "").trim(); if (n && !s.has(norm(n))) s.set(norm(n), n); };
 if (cfg.nome) add(cfg.nome);
 cfg.equipe.forEach(add);
 for (const c of casos.values()) (c.resp || []).forEach(add);
 return [...s.values()];
}
const eMeu = c => cfg.nome && (c.resp || []).some(r => norm(r) === norm(cfg.nome) || norm(r).startsWith(norm(cfg.nome) + " "));

/* ---------- filtros ---------- */
function visiveis() {
 const q = norm(st.q);
 return [...casos.values()].filter(c => {
  if (!!c.arquivado !== st.arq) return false;
  if (st.area && norm(c.area) !== norm(st.area)) return false;
  if (st.resp && !(c.resp || []).some(r => norm(r) === norm(st.resp))) return false;
  if (st.meus && !eMeu(c)) return false;
  if (st.prazo) { const d = dias(c.prazo); if (d === null || d > 7) return false; }
  if (st.docs && !pend(c)) return false;
  if (q && !norm([c.cliente, c.acao, c.processo, c.proximo, c.obs, c.cidade, c.telefone, c.area, (c.resp || []).join(" ")].join(" ")).includes(q)) return false;
  return true;
 });
}
const ordem = (a, b) => (a.prazo || "9999") < (b.prazo || "9999") ? -1 : (a.prazo || "9999") > (b.prazo || "9999") ? 1 : String(a.cliente).localeCompare(String(b.cliente), "pt");
const filtrando = () => !!(st.q || st.area || st.resp || st.meus || st.prazo || st.docs || st.arq);

/* ---------- render ---------- */
function prazoTag(c) {
 if (!c.prazo) return "";
 const d = dias(c.prazo);
 const fechado = c.etapa === "protocolado" || c.etapa === "aguardando";
 const cls = d < 0 && !fechado ? " late" : d >= 0 && d <= 3 ? " soon" : "";
 const txt = d === 0 ? "Hoje" : d === 1 ? "Amanhã" : d < 0 && !fechado ? "Venceu " + br(c.prazo).slice(0, 5) : br(c.prazo);
 return `<span class="tag${cls}" title="Prazo: ${br(c.prazo)}">${ICON.cal}${esc(txt)}</span>`;
}
function cardHtml(c) {
 const d = dias(c.prazo), p = pend(c);
 const late = c.prazo && d < 0 && c.etapa !== "protocolado" && c.etapa !== "aguardando";
 const ini = (c.resp || []).slice(0, 3).map(r => `<i title="${esc(r)}">${esc(iniciais(r))}</i>`).join("");
 return `<button type="button" class="c ${areaCls(c.area)}${late ? " late" : ""}" draggable="true" data-id="${esc(c.id)}" aria-label="${esc(c.cliente)}${c.acao ? ", " + esc(c.acao) : ""}">`
  + (ini ? `<span class="ini">${ini}</span>` : "")
  + `<div class="n">${esc(c.cliente)}</div>`
  + (c.acao ? `<div class="a">${esc(c.acao)}</div>` : "")
  + (c.proximo ? `<div class="p">${ICON.passo}<span>${esc(c.proximo)}</span></div>` : "")
  + `<div class="m">${c.area ? `<span class="tag area">${esc(c.area)}</span>` : ""}${prazoTag(c)}${p ? `<span class="tag docs">${ICON.doc}${p} doc${p > 1 ? "s" : ""}</span>` : ""}${c.processo ? `<span class="tag proc" title="Processo">${esc(String(c.processo).slice(0, 25))}</span>` : ""}</div>`
  + `</button>`;
}
function renderQuadro(v) {
 const sl = $("#board").scrollLeft;
 $("#tabs").innerHTML = ETAPAS.map(([k, t]) => `<button type="button" data-e="${k}" aria-pressed="${k === st.col}">${t}<b>${v.filter(c => c.etapa === k).length}</b></button>`).join("");
 $("#board").innerHTML = ETAPAS.map(([k, t, h]) => {
  const l = v.filter(c => (c.etapa || "atendimento") === k).sort(ordem);
  return `<section class="colm e-${k}${k === st.col ? " sel" : ""}" data-e="${k}" aria-label="${t}"><div class="colm-h"><h2>${t}<span>${l.length}</span></h2><p>${h}</p></div><div class="list">${l.map(cardHtml).join("") || `<p class="empty">${filtrando() ? "Nenhum caso com esses filtros." : "Nenhum caso aqui."}</p>`}</div>${st.arq ? "" : `<button type="button" class="add-card" data-novo="${k}">+ Adicionar caso</button>`}</section>`;
 }).join("");
 $("#board").scrollLeft = sl;
 const sel = $("#tabs [aria-pressed=true]"); if (sel && innerWidth <= 760) sel.scrollIntoView({ block: "nearest", inline: "nearest" });
}
function renderAgenda(v) {
 const l = v.filter(c => c.prazo).sort(ordem);
 const fechado = c => c.etapa === "protocolado" || c.etapa === "aguardando";
 const grupos = [
  ["vencidos", "Prazos vencidos", l.filter(c => dias(c.prazo) < 0 && !fechado(c))],
  ["hoje", "Hoje", l.filter(c => dias(c.prazo) === 0)],
  ["semana", "Próximos 7 dias", l.filter(c => { const d = dias(c.prazo); return d > 0 && d <= 7; })],
  ["depois", "Mais adiante", l.filter(c => dias(c.prazo) > 7)]
 ].filter(g => g[2].length);
 const semPrazo = v.filter(c => !c.prazo).length;
 const linha = c => { const [a, m, d] = c.prazo.split("-").map(Number); const dt = new Date(a, m - 1, d);
  return `<button type="button" class="linha-p ${areaCls(c.area)}" data-id="${esc(c.id)}"><div class="d"><small>${SEMANA[dt.getDay()]}</small><b>${String(d).padStart(2, "0")}</b><small>${MESES[m - 1]}</small></div><div class="t"><b>${esc(c.cliente)}</b><span>${esc(c.proximo || c.acao || "")}</span></div><div class="e">${esc(ETAPA_NOME[c.etapa] || "")}<br>${prazoTag(c)}</div></button>`; };
 $("#agenda").innerHTML = (grupos.length ? grupos.map(([k, t, g]) => `<section class="grupo ${k}"><h2>${t}<span>${g.length} caso${g.length > 1 ? "s" : ""}</span></h2>${g.map(linha).join("")}</section>`).join("") : `<p class="nada">Nenhum prazo ${filtrando() ? "com esses filtros" : "marcado"}.</p>`)
  + (semPrazo ? `<p class="dica">${semPrazo} caso${semPrazo > 1 ? "s" : ""} sem prazo marcado não aparece${semPrazo > 1 ? "m" : ""} aqui.</p>` : "");
}
function renderStats() {
 const ativos = [...casos.values()].filter(c => !c.arquivado && (!st.meus || eMeu(c)));
 const venc = ativos.filter(c => { const d = dias(c.prazo); return d !== null && d < 0 && c.etapa !== "aguardando" && c.etapa !== "protocolado"; }).length;
 const sem = ativos.filter(c => { const d = dias(c.prazo); return d !== null && d >= 0 && d <= 7; }).length;
 const dp = ativos.filter(c => pend(c) > 0).length;
 $("#stats").innerHTML =
  `<button type="button" class="stat" data-s="todos"><b>${ativos.length}</b><span>casos ativos${st.meus ? " seus" : ""}</span></button>`
  + `<button type="button" class="stat" data-s="prazo" aria-pressed="${st.prazo}"><b>${sem}</b><span>prazos nos próximos 7 dias</span></button>`
  + `<button type="button" class="stat${venc ? " alerta" : ""}" data-s="venc"><b>${venc}</b><span>com prazo vencido</span></button>`
  + `<button type="button" class="stat" data-s="docs" aria-pressed="${st.docs}"><b>${dp}</b><span>esperando documentos</span></button>`;
}
function renderFiltros() {
 const ps = pessoas();
 const fr = $("#f-resp");
 fr.innerHTML = `<option value="">Toda a equipe</option>` + ps.map(p => `<option>${esc(p)}</option>`).join("");
 if (st.resp && !ps.some(p => norm(p) === norm(st.resp))) st.resp = "";
 fr.value = ps.find(p => norm(p) === norm(st.resp)) || "";
 const areas = [...new Set([...AREAS, ...[...casos.values()].map(c => c.area).filter(Boolean)])];
 const fa = $("#f-area");
 fa.innerHTML = `<option value="">Todas as áreas</option>` + areas.map(a => `<option>${esc(a)}</option>`).join("");
 fa.value = areas.find(a => norm(a) === norm(st.area)) || "";
 $("#areas").innerHTML = areas.map(a => `<option value="${esc(a)}">`).join("");
 $("#f-meus").hidden = !cfg.nome;
 if (!cfg.nome) st.meus = false;
 $("#f-meus").textContent = cfg.nome ? "Só os de " + cfg.nome : "Só os meus";
 $("#f-meus").setAttribute("aria-pressed", st.meus);
 $("#f-prazo").setAttribute("aria-pressed", st.prazo);
 $("#f-docs").setAttribute("aria-pressed", st.docs);
 $("#f-arq").setAttribute("aria-pressed", st.arq);
 $("#f-limpar").hidden = !filtrando();
}
function renderLembrete() {
 const n = casos.size, b = $("#lembrete");
 const reais = [...casos.values()].filter(c => c.origem !== "Exemplo").length;
 const ult = cfg.ultimoBackup ? -dias(cfg.ultimoBackup) : null;
 $("#ult-backup").textContent = cfg.ultimoBackup ? `Último backup: ${br(cfg.ultimoBackup)}.` : "";
 const adiado = cfg.lembreteAdiado && dias(cfg.lembreteAdiado) > -3;
 if (!reais || adiado || (ult !== null && ult < 7)) { b.hidden = true; return; }
 $("#lembrete-t").textContent = ult === null ? `Você tem ${n} caso${n > 1 ? "s" : ""} guardado${n > 1 ? "s" : ""} só neste aparelho e ainda não fez nenhum backup.` : `Faz ${ult} dias desde o último backup dos seus casos.`;
 b.hidden = false;
}
function render() {
 hoje = iso(new Date());
 const vazio = casos.size === 0;
 $("#vazio").hidden = !vazio;
 $("#board").hidden = vazio || st.view !== "quadro";
 $("#tabs").hidden = vazio || st.view !== "quadro";
 $("#agenda").hidden = vazio || st.view !== "prazos";
 $(".filters").hidden = vazio;
 $$(".views button").forEach(b => b.setAttribute("aria-pressed", b.dataset.view === st.view));
 renderFiltros(); renderStats(); renderLembrete();
 if (vazio) { $("#v-nome").value = cfg.nome || ""; return; }
 const v = visiveis();
 if (st.view === "quadro") renderQuadro(v); else renderAgenda(v);
}

/* ---------- toast com desfazer ---------- */
let tTimer = null, tDesfazer = null;
function toast(msg, o = {}) {
 const t = $("#toast");
 $("#toast-t").textContent = msg;
 tDesfazer = o.desfazer || null;
 $("#toast-b").hidden = !tDesfazer;
 t.classList.toggle("err", !!o.err);
 t.hidden = false;
 clearTimeout(tTimer);
 tTimer = setTimeout(() => { t.hidden = true; tDesfazer = null; }, o.err ? 8000 : tDesfazer ? 7000 : 3200);
}
$("#toast-b").addEventListener("click", () => { const f = tDesfazer; $("#toast").hidden = true; tDesfazer = null; if (f) f(); });

function salvar(o, msg, anterior) {
 const limpo = JSON.parse(JSON.stringify(o));
 limpo.atualizado = new Date().toISOString();
 casos.set(limpo.id, limpo);
 if (!gravarCasos()) return;
 render();
 if (msg) toast(msg, anterior !== undefined ? { desfazer: () => { if (anterior) casos.set(anterior.id, anterior); else casos.delete(limpo.id); gravarCasos(); render(); } } : {});
}

/* ---------- eventos do topo e filtros ---------- */
$$(".views button").forEach(b => b.addEventListener("click", () => { st.view = b.dataset.view; gravarFil(); render(); }));
$("#q").addEventListener("input", e => { st.q = e.target.value; render(); });
$("#f-area").addEventListener("change", e => { st.area = e.target.value; gravarFil(); render(); });
$("#f-resp").addEventListener("change", e => { st.resp = e.target.value; gravarFil(); render(); });
for (const [id, k] of [["#f-meus", "meus"], ["#f-prazo", "prazo"], ["#f-docs", "docs"], ["#f-arq", "arq"]])
 $(id).addEventListener("click", () => { st[k] = !st[k]; gravarFil(); render(); });
$("#f-limpar").addEventListener("click", () => { Object.assign(st, { q: "", area: "", resp: "", meus: false, prazo: false, docs: false, arq: false }); $("#q").value = ""; gravarFil(); render(); });
$("#stats").addEventListener("click", e => {
 const b = e.target.closest(".stat"); if (!b) return;
 const s = b.dataset.s;
 if (s === "todos") { Object.assign(st, { q: "", area: "", resp: "", prazo: false, docs: false, arq: false }); $("#q").value = ""; st.view = "quadro"; }
 else if (s === "prazo") st.prazo = !st.prazo;
 else if (s === "docs") st.docs = !st.docs;
 else if (s === "venc") { st.view = "prazos"; st.arq = false; }
 gravarFil(); render();
});
$("#tabs").addEventListener("click", e => { const b = e.target.closest("button"); if (!b) return; st.col = b.dataset.e; gravarFil(); render(); });
$("#lembrete-b").addEventListener("click", () => abrirExport());
$("#lembrete-x").addEventListener("click", () => { cfg.lembreteAdiado = hoje; gravarCfg(); render(); });

/* ---------- arrastar entre colunas ---------- */
let dragId = null;
const board = $("#board");
board.addEventListener("click", e => {
 const n = e.target.closest("[data-novo]"); if (n) { abrir(null, n.dataset.novo); return; }
 const c = e.target.closest(".c"); if (c) abrir(c.dataset.id);
});
board.addEventListener("dragstart", e => { const c = e.target.closest(".c"); if (!c) return; dragId = c.dataset.id; c.classList.add("dragging"); e.dataTransfer.effectAllowed = "move"; try { e.dataTransfer.setData("text/plain", dragId); } catch (x) {} });
board.addEventListener("dragend", () => { dragId = null; $$(".dragging,.over").forEach(x => x.classList.remove("dragging", "over")); });
board.addEventListener("dragover", e => { const col = e.target.closest(".colm"); if (!col || !dragId) return; e.preventDefault(); $$(".colm.over").forEach(x => x !== col && x.classList.remove("over")); col.classList.add("over"); });
board.addEventListener("dragleave", e => { const col = e.target.closest(".colm"); if (col && !col.contains(e.relatedTarget)) col.classList.remove("over"); });
board.addEventListener("drop", e => {
 const col = e.target.closest(".colm"); if (!col || !dragId) return; e.preventDefault();
 const c = casos.get(dragId), para = col.dataset.e;
 if (c && c.etapa !== para) { const ant = JSON.parse(JSON.stringify(c)); salvar({ ...c, etapa: para, andamentos: [...(c.andamentos || [])] }, `${c.cliente} foi para ${ETAPA_NOME[para]}.`, ant); }
});
$("#agenda").addEventListener("click", e => { const c = e.target.closest("[data-id]"); if (c) abrir(c.dataset.id); });

/* ---------- ficha do caso ---------- */
const dlg = $("#dlg");
let editId = null, rascunho = null, respExtra = [];
$("#f_etapa").innerHTML = ETAPAS.map(e => `<option value="${e[0]}">${e[1]}</option>`).join("");
function aba(id) { $$("#frm .tb button").forEach(b => b.setAttribute("aria-selected", String(b.dataset.p === id))); $$("#frm .pane").forEach(p => p.hidden = p.id !== id); }
$("#frm .tb").addEventListener("click", e => { const b = e.target.closest("button"); if (b) aba(b.dataset.p); });
function listas() {
 const d = rascunho.documentos, a = rascunho.andamentos;
 $("#n-docs").textContent = d.length ? d.filter(x => !x.ok).length + "/" + d.length : "";
 $("#n-and").textContent = a.length || "";
 $("#l_docs").innerHTML = d.length ? d.map((x, i) => `<li class="${x.ok ? "ok" : ""}"><input type="checkbox" data-i="${i}" ${x.ok ? "checked" : ""} aria-label="Recebido: ${esc(x.t)}"><span>${esc(x.t)}</span><button type="button" class="rm" data-rd="${i}" aria-label="Remover ${esc(x.t)}">×</button></li>`).join("") : `<li class="vaz">Nenhum documento na lista.</li>`;
 const ord = a.map((x, i) => ({ ...x, i })).sort((p, q) => (q.data || "").localeCompare(p.data || ""));
 $("#l_and").innerHTML = ord.length ? ord.map(x => `<li><time>${esc(br(x.data))}</time><span>${esc(x.texto)}</span><button type="button" class="rm" data-ra="${x.i}" aria-label="Remover andamento">×</button></li>`).join("") : `<li class="vaz">Nenhum andamento anotado.</li>`;
}
function renderPessoas(marcados) {
 const ps = [...new Map([...pessoas(), ...respExtra, ...marcados].map(p => [norm(p), p])).values()];
 $("#f_resp").innerHTML = ps.map(p => `<label><input type="checkbox" value="${esc(p)}" ${marcados.some(m => norm(m) === norm(p)) ? "checked" : ""}> ${esc(p)}</label>`).join("") || `<span class="vaz">Adicione um nome abaixo.</span>`;
}
const marcadosAgora = () => $$("#f_resp input:checked").map(i => i.value);
$("#l_docs").addEventListener("change", e => { const i = e.target.dataset.i; if (i == null) return; rascunho.documentos[i].ok = e.target.checked; listas(); });
$("#l_docs").addEventListener("click", e => { const i = e.target.dataset.rd; if (i == null) return; rascunho.documentos.splice(+i, 1); listas(); });
$("#l_and").addEventListener("click", e => { const i = e.target.dataset.ra; if (i == null) return; rascunho.andamentos.splice(+i, 1); listas(); });
const addDoc = () => { const v = $("#a_doc").value.trim(); if (!v) return; rascunho.documentos.push({ t: v, ok: false }); $("#a_doc").value = ""; listas(); $("#a_doc").focus(); };
const addAnd = () => { const v = $("#a_and").value.trim(); if (!v) return; rascunho.andamentos.push({ data: $("#a_and_d").value || hoje, texto: v }); $("#a_and").value = ""; listas(); $("#a_and").focus(); };
const addResp = () => { const v = $("#f_resp_novo").value.trim(); if (!v) return; const m = marcadosAgora(); respExtra.push(v); m.push(v); renderPessoas(m); $("#f_resp_novo").value = ""; };
$("#b_doc").addEventListener("click", addDoc); $("#b_and").addEventListener("click", addAnd); $("#b_resp").addEventListener("click", addResp);
for (const [id, f] of [["#a_doc", addDoc], ["#a_and", addAnd], ["#f_resp_novo", addResp]]) $(id).addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); f(); } });

function abrir(id, etapa) {
 editId = id || null; respExtra = [];
 const c = id ? casos.get(id) : { cliente: "", acao: "", area: "", resp: cfg.nome ? [cfg.nome] : [], etapa: etapa || (innerWidth <= 760 ? st.col : "atendimento"), atendimento: hoje };
 if (!c) return;
 rascunho = { documentos: (c.documentos || []).map(x => ({ ...x })), andamentos: (c.andamentos || []).map(x => ({ ...x })) };
 $("#d-titulo").textContent = id ? c.cliente : "Novo caso";
 $("#d-etapa").textContent = id ? (ETAPA_NOME[c.etapa] || "") + (c.arquivado ? " · arquivado" : "") : "Cadastro";
 for (const k of CAMPOS) $("#f_" + k).value = c[k] || "";
 if (!ETAPA_NOME[c.etapa]) $("#f_etapa").value = "atendimento";
 renderPessoas(c.resp || []);
 const m = $("#f_meta"); m.textContent = "";
 if (id) {
  const partes = [];
  if (c.criado) partes.push("Criado em " + br(c.criado));
  if (c.atualizado) partes.push("atualizado em " + br(c.atualizado.slice(0, 10)));
  if (c.origem) partes.push("origem: " + c.origem);
  m.append(partes.join(", ") + (partes.length ? ". " : ""));
  if (c.link && /^https:\/\//.test(c.link)) { const a = document.createElement("a"); a.href = c.link; a.target = "_blank"; a.rel = "noopener noreferrer"; a.textContent = "Abrir o link do caso"; m.append(a); }
 }
 $("#a_and_d").value = hoje; $("#a_doc").value = ""; $("#a_and").value = ""; $("#f_resp_novo").value = "";
 $("#b_del").hidden = !id; $("#b_arq").hidden = !id;
 $("#b_arq").textContent = c.arquivado ? "Restaurar" : "Arquivar";
 desarmar();
 aba("p-caso"); listas();
 dlg.showModal();
 if (!id) $("#f_cliente").focus();
}
function desarmar() { const b = $("#b_del"); b.textContent = "Excluir"; b.classList.remove("armed"); delete b.dataset.armed; }
function lerForm() {
 const base = editId ? casos.get(editId) : { id: novoId("c"), criado: hoje, origem: "Criado no quadro", arquivado: false };
 const o = { ...base };
 for (const k of CAMPOS) o[k] = $("#f_" + k).value.trim();
 o.resp = [...new Map(marcadosAgora().map(r => [norm(r), r])).values()];
 o.documentos = rascunho.documentos; o.andamentos = rascunho.andamentos;
 return o;
}
$("#frm").addEventListener("submit", e => {
 e.preventDefault();
 const o = lerForm();
 if (!o.cliente) { aba("p-caso"); $("#f_cliente").focus(); $("#f_cliente").setCustomValidity("Escreva o nome do cliente."); $("#f_cliente").reportValidity(); return; }
 const ant = editId ? JSON.parse(JSON.stringify(casos.get(editId))) : null;
 dlg.close();
 salvar(o, editId ? "Caso salvo." : `Caso de ${o.cliente} criado em ${ETAPA_NOME[o.etapa] || "Atendimento"}.`, ant);
});
$("#f_cliente").addEventListener("input", e => e.target.setCustomValidity(""));
$("#b_can").addEventListener("click", () => dlg.close());
$("#d-fechar").addEventListener("click", () => dlg.close());
$("#b_arq").addEventListener("click", () => {
 const c = casos.get(editId); if (!c) return;
 const ant = JSON.parse(JSON.stringify(c)); const o = { ...lerForm(), arquivado: !c.arquivado };
 dlg.close(); salvar(o, o.arquivado ? `${c.cliente} foi arquivado.` : `${c.cliente} voltou para o quadro.`, ant);
});
$("#b_del").addEventListener("click", e => {
 const b = e.currentTarget;
 if (!b.dataset.armed) { b.dataset.armed = "1"; b.textContent = "Confirmar exclusão"; b.classList.add("armed"); return; }
 const c = casos.get(editId); if (!c) return;
 dlg.close(); casos.delete(c.id); gravarCasos(); render();
 toast(`Caso de ${c.cliente} excluído.`, { desfazer: () => { casos.set(c.id, c); gravarCasos(); render(); } });
});
dlg.addEventListener("close", desarmar);
$("#b-novo").addEventListener("click", () => abrir(null));

/* ---------- importação ---------- */
const imp = $("#imp"); let plano = null;
const ETQ = new Map(); ETAPAS.forEach(([k, t]) => { ETQ.set(norm(k), k); ETQ.set(norm(t), k); });
[["peca em redacao", "redacao"], ["redacao", "redacao"], ["peca", "redacao"], ["pronto para protocolar", "pronto"], ["documentos pendentes", "documentos"], ["aguardando andamento", "aguardando"]].forEach(([a, b]) => ETQ.set(norm(a), b));
const data = v => { v = String(v ?? "").trim(); if (!v) return ""; let m = v.match(/^(\d{4})-(\d{2})-(\d{2})/); if (m) return `${m[1]}-${m[2]}-${m[3]}`; m = v.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/); if (m) return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`; return null; };
const lista = v => Array.isArray(v) ? v : String(v ?? "").split("|").map(x => x.trim()).filter(Boolean);
function csv(txt) {
 const linha = txt.split(/\r?\n/)[0] || ""; const sep = (linha.match(/;/g) || []).length >= (linha.match(/,/g) || []).length ? ";" : ",";
 const rows = []; let row = [], f = "", q = false;
 for (let i = 0; i < txt.length; i++) {
  const ch = txt[i];
  if (q) { if (ch === '"') { if (txt[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += ch; }
  else if (ch === '"') q = true; else if (ch === sep) { row.push(f); f = ""; }
  else if (ch === "\n" || ch === "\r") { if (ch === "\r" && txt[i + 1] === "\n") i++; row.push(f); rows.push(row); row = []; f = ""; }
  else f += ch;
 }
 if (f !== "" || row.length) { row.push(f); rows.push(row); }
 const h = (rows.shift() || []).map(x => norm(x).replace(/ /g, ""));
 return rows.filter(r => r.some(x => x.trim())).map(r => Object.fromEntries(h.map((k, i) => [k, r[i] ?? ""])));
}
function ler(txt) {
 txt = txt.replace(/^﻿/, "").trim(); if (!txt) throw new Error("Nada para importar");
 if (/^[\[{]/.test(txt)) { let j = JSON.parse(txt); if (!Array.isArray(j)) j = Array.isArray(j.casos) ? j.casos : Array.isArray(j.cards) ? j.cards : [j]; return j; }
 return csv(txt);
}
const alias = { "ação": "acao", assunto: "acao", responsavel: "responsaveis", resp: "responsaveis", proximopasso: "proximo", observacoes: "obs", observacao: "obs", numero: "processo", nprocesso: "processo", dataatendimento: "atendimento", fone: "telefone", whatsapp: "telefone", docs: "documentos", historico: "andamentos" };
function limpar(r, n) {
 const o = {}, e = [], g = {};
 for (const [k, v] of Object.entries(r || {})) { const kk = norm(k).replace(/ /g, ""); g[alias[kk] || kk] = v; }
 const s = k => typeof g[k] === "string" ? g[k].trim() : g[k] == null ? "" : String(g[k]).trim();
 o.cliente = s("cliente").slice(0, 200); if (!o.cliente) e.push(`Linha ${n}: falta o nome do cliente.`);
 for (const k of ["acao", "area", "proximo", "processo", "obs", "telefone", "cidade", "indicacao", "relato", "origem"]) { const v = s(k); if (v) o[k] = v.slice(0, k === "relato" || k === "obs" ? 8000 : 300); }
 if (s("etapa")) { const k = ETQ.get(norm(s("etapa"))); if (k) o.etapa = k; else e.push(`Linha ${n}: etapa "${s("etapa")}" não existe; o caso fica em Atendimento.`); }
 for (const k of ["prazo", "atendimento", "criado"]) { if (s(k)) { const d = data(s(k)); if (d) o[k] = d; else e.push(`Linha ${n}: data de ${k} "${s(k)}" não reconhecida.`); } }
 const rs = lista(g.responsaveis).map(x => String(x).trim()).filter(Boolean);
 if (rs.length) o.resp = [...new Map(rs.map(x => [norm(x), x])).values()];
 const ds = lista(g.documentos).map(x => typeof x === "object" && x ? { t: String(x.t || x.texto || x.nome || "").trim(), ok: !!(x.ok || x.recebido) } : (() => { const t = String(x).trim(); const ok = /^\[ok\]\s*/i.test(t); return { t: t.replace(/^\[ok\]\s*/i, ""), ok }; })()).filter(x => x.t);
 if (ds.length) o.documentos = ds;
 const as = lista(g.andamentos).map(x => { if (typeof x === "object" && x) return { data: data(x.data) || hoje, texto: String(x.texto || x.descricao || "").trim() }; const m = String(x).match(/^(\d{1,2}\/\d{1,2}\/\d{4}|\d{4}-\d{2}-\d{2})\s*[-–:]\s*(.+)$/); return m ? { data: data(m[1]) || hoje, texto: m[2].trim() } : { data: hoje, texto: String(x).trim() }; }).filter(x => x.texto);
 if (as.length) o.andamentos = as;
 if (g.arquivado !== undefined && g.arquivado !== "") o.arquivado = g.arquivado === true || /^(sim|s|true|1|yes)$/i.test(s("arquivado"));
 const ln = s("link"); if (/^https:\/\/[^\s"<>]+$/.test(ln)) o.link = ln.slice(0, 500);
 if (s("id")) o.id = s("id").replace(/[^\w-]/g, "").slice(0, 40);
 return { o, e };
}
function achar(o) {
 if (o.id && casos.has(o.id)) return casos.get(o.id);
 const dig = v => String(v || "").replace(/\D/g, "");
 if (dig(o.processo).length >= 7) { const p = dig(o.processo); for (const c of casos.values()) if (dig(c.processo) === p) return c; }
 const nc = norm(o.cliente), na = norm(o.acao);
 const mesmos = [...casos.values()].filter(c => norm(c.cliente) === nc);
 if (na) return mesmos.find(c => norm(c.acao) === na) || null;
 return mesmos.length === 1 ? mesmos[0] : null;
}
function juntar(base, o) {
 const r = { ...base };
 for (const [k, v] of Object.entries(o)) {
  if (k === "documentos") { const ex = new Map((r.documentos || []).map(x => [norm(x.t), x])); const novos = []; for (const d of v) { const a = ex.get(norm(d.t)); if (a) a.ok = a.ok || d.ok; else novos.push(d); } r.documentos = [...(r.documentos || []), ...novos]; }
  else if (k === "andamentos") { const ex = new Set((r.andamentos || []).map(x => x.data + norm(x.texto))); r.andamentos = [...(r.andamentos || []), ...v.filter(x => !ex.has(x.data + norm(x.texto)))]; }
  else if (k !== "id") r[k] = v;
 }
 return r;
}
function conferir() {
 plano = null; $("#i_ok").disabled = true; $("#i_errs").innerHTML = ""; const res = $("#i_res"); res.className = "res";
 let rows;
 try { rows = ler($("#i_txt").value); } catch (err) { res.textContent = "Não consegui ler o conteúdo (" + (err.message || "formato inválido") + "). Confira se é JSON ou CSV no formato abaixo."; res.classList.add("err"); return; }
 if (rows.length > 2000) { res.textContent = "São mais de 2.000 casos de uma vez. Divida em partes menores."; res.classList.add("err"); return; }
 const ok = [], erros = []; let nv = 0, at = 0; const vistos = new Set();
 rows.forEach((r, i) => {
  const { o, e } = limpar(r, i + 1); erros.push(...e); if (!o.cliente) return;
  const ex = achar(o);
  if (ex && !vistos.has(ex.id)) { vistos.add(ex.id); ok.push(juntar(JSON.parse(JSON.stringify(ex)), o)); at++; }
  else { const id = o.id && !casos.has(o.id) && !ok.some(x => x.id === o.id) ? o.id : novoId("i") + i.toString(36); ok.push(juntar({ id, etapa: "atendimento", resp: [], arquivado: false, criado: hoje, origem: "Importado" }, o)); nv++; }
 });
 plano = ok;
 res.textContent = ok.length ? `Pronto para importar: ${nv} caso${nv === 1 ? "" : "s"} novo${nv === 1 ? "" : "s"} e ${at} atualizaç${at === 1 ? "ão" : "ões"}.${erros.length ? " Veja os avisos abaixo." : ""}` : "Nenhum caso válido encontrado.";
 res.classList.add(ok.length ? "ok" : "err");
 $("#i_errs").innerHTML = erros.slice(0, 20).map(x => `<li>${esc(x)}</li>`).join("") + (erros.length > 20 ? `<li>E mais ${erros.length - 20} avisos.</li>` : "");
 $("#i_ok").disabled = !ok.length;
}
function abrirImport() { plano = null; $("#i_res").textContent = ""; $("#i_res").className = "res"; $("#i_errs").innerHTML = ""; $("#i_ok").disabled = true; $("#i_txt").value = ""; $("#i_file").value = ""; $("#i-nome").textContent = ".json ou .csv, até 5 MB"; imp.showModal(); }
$("#b-imp").addEventListener("click", abrirImport);
$("#i_prev").addEventListener("click", conferir);
$("#i_txt").addEventListener("input", () => { plano = null; $("#i_ok").disabled = true; });
async function lerArquivo(f) {
 if (!f) return;
 if (f.size > 5e6) { $("#i_res").textContent = "Arquivo grande demais (máximo 5 MB)."; $("#i_res").className = "res err"; return; }
 $("#i-nome").textContent = f.name;
 $("#i_txt").value = await f.text(); conferir();
}
$("#i_file").addEventListener("change", e => lerArquivo(e.target.files[0]));
const drop = $("#i-drop");
drop.addEventListener("dragover", e => { e.preventDefault(); drop.classList.add("over"); });
drop.addEventListener("dragleave", () => drop.classList.remove("over"));
drop.addEventListener("drop", e => { e.preventDefault(); drop.classList.remove("over"); lerArquivo(e.dataTransfer.files[0]); });
$("#i_copy").addEventListener("click", () => { navigator.clipboard?.writeText($("#i_fmt").textContent).then(() => { $("#i_copy").textContent = "Modelo copiado"; }, () => { $("#i_copy").textContent = "Selecione o texto e copie"; }); });
$("#i_ok").addEventListener("click", () => {
 if (!plano) return;
 const antes = new Map([...casos].map(([k, v]) => [k, v]));
 const n = plano.length;
 for (const o of plano) casos.set(o.id, JSON.parse(JSON.stringify(o)));
 if (!gravarCasos()) { casos = antes; return; }
 if (!cfg.nome) { const cont = new Map(); for (const o of plano) for (const r of o.resp || []) cont.set(r, (cont.get(r) || 0) + 1); const top = [...cont].sort((a, b) => b[1] - a[1])[0]; if (top && top[1] >= Math.max(2, plano.length * .6)) { cfg.nome = top[0].split(" ")[0]; gravarCfg(); } }
 plano = null; imp.close(); render();
 toast(`Importação concluída: ${n} caso${n === 1 ? "" : "s"} salvo${n === 1 ? "" : "s"} neste aparelho.`, { desfazer: () => { casos = antes; gravarCasos(); render(); } });
});

/* ---------- exportação ---------- */
const exp = $("#exp");
const exportar = () => [...casos.values()].sort((a, b) => String(a.cliente).localeCompare(String(b.cliente), "pt")).map(c => ({ id: c.id, cliente: c.cliente, acao: c.acao || "", area: c.area || "", etapa: c.etapa || "", responsaveis: c.resp || [], proximo: c.proximo || "", prazo: c.prazo || "", processo: c.processo || "", obs: c.obs || "", telefone: c.telefone || "", cidade: c.cidade || "", atendimento: c.atendimento || "", indicacao: c.indicacao || "", relato: c.relato || "", documentos: (c.documentos || []).map(d => ({ t: d.t, ok: !!d.ok })), andamentos: c.andamentos || [], arquivado: !!c.arquivado, origem: c.origem || "", link: c.link || "", criado: c.criado || "" }));
const cel = v => { v = String(v ?? ""); return /[;"\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
function paraCsv(l) {
 const cols = ["id", "cliente", "acao", "area", "etapa", "responsaveis", "proximo", "prazo", "processo", "obs", "telefone", "cidade", "atendimento", "indicacao", "relato", "documentos", "andamentos", "arquivado"];
 return "﻿" + [cols.join(";"), ...l.map(c => cols.map(k => cel(k === "responsaveis" ? c.responsaveis.join(" | ") : k === "documentos" ? c.documentos.map(d => (d.ok ? "[ok] " : "") + d.t).join(" | ") : k === "andamentos" ? c.andamentos.map(a => br(a.data) + " - " + a.texto).join(" | ") : k === "arquivado" ? (c.arquivado ? "sim" : "não") : c[k])).join(";"))].join("\r\n");
}
function baixar(nome, conteudo, tipo) {
 const url = URL.createObjectURL(new Blob([conteudo], { type: tipo }));
 const a = document.createElement("a"); a.href = url; a.download = nome; document.body.append(a); a.click(); a.remove();
 setTimeout(() => URL.revokeObjectURL(url), 4000);
 marcarBackup();
 const r = $("#e_res"); r.className = "res ok"; r.textContent = `Arquivo ${nome} salvo na pasta de downloads.`;
}
function marcarBackup() { cfg.ultimoBackup = hoje; cfg.lembreteAdiado = ""; gravarCfg(); renderLembrete(); }
function abrirExport() { const n = casos.size, a = [...casos.values()].filter(c => c.arquivado).length; $("#e_info").textContent = n ? `${n} caso${n > 1 ? "s" : ""} neste aparelho${a ? `, ${a} arquivado${a > 1 ? "s" : ""}` : ""}. O arquivo leva todos.` : "Ainda não há casos para exportar."; $("#e_res").textContent = ""; exp.showModal(); }
$("#b-exp").addEventListener("click", abrirExport);
$("#e_json").addEventListener("click", () => baixar(`quadro-de-casos-${hoje}.json`, JSON.stringify(exportar(), null, 1), "application/json"));
$("#e_csv").addEventListener("click", () => baixar(`quadro-de-casos-${hoje}.csv`, paraCsv(exportar()), "text/csv;charset=utf-8"));
$("#e_copy").addEventListener("click", () => { const r = $("#e_res"); navigator.clipboard?.writeText(JSON.stringify(exportar(), null, 1)).then(() => { r.className = "res ok"; r.textContent = "JSON copiado."; marcarBackup(); }, () => { r.className = "res err"; r.textContent = "Não consegui copiar neste aparelho. Use Baixar JSON."; }); });

/* ---------- ajustes ---------- */
const cdlg = $("#cfg");
function abrirCfg() {
 limparTroca();
 $("#c_nome").value = cfg.nome || ""; $("#c_equipe").value = cfg.equipe.join(", "); $("#c_tema").value = cfg.tema || "auto";
 const ex = [...casos.values()].filter(c => c.origem === "Exemplo").length;
 $("#c_ex").hidden = !ex;
 $("#c_info").textContent = `Há ${casos.size} caso${casos.size === 1 ? "" : "s"} guardado${casos.size === 1 ? "" : "s"} neste navegador. Apagar não tem volta, então exporte um backup antes.`;
 const t = $("#c_tudo"); t.textContent = "Apagar todos os casos"; t.classList.remove("armed"); delete t.dataset.armed; t.disabled = !casos.size;
 cdlg.showModal();
}
$("#b-cfg").addEventListener("click", abrirCfg);
$("#c_tema").addEventListener("change", e => { cfg.tema = e.target.value; aplicarTema(); });
$("#cfrm").addEventListener("submit", e => {
 e.preventDefault();
 cfg.nome = $("#c_nome").value.trim(); cfg.equipe = $("#c_equipe").value.split(",").map(x => x.trim()).filter(Boolean); cfg.tema = $("#c_tema").value;
 gravarCfg(); aplicarTema(); cdlg.close(); render(); toast("Ajustes salvos.");
});
cdlg.addEventListener("close", () => { const s = lerLocal(K_CFG, {}); cfg.tema = s.tema || "auto"; aplicarTema(); });
$("#c_ex").addEventListener("click", () => { for (const [k, c] of casos) if (c.origem === "Exemplo") casos.delete(k); gravarCasos(); cdlg.close(); render(); toast("Exemplos apagados."); });
$("#c_tudo").addEventListener("click", e => {
 const b = e.currentTarget;
 if (!b.dataset.armed) { b.dataset.armed = "1"; b.textContent = `Confirmar: apagar ${casos.size} casos`; b.classList.add("armed"); return; }
 const antes = new Map(casos); casos.clear(); gravarCasos(); cdlg.close(); render();
 toast("Todos os casos foram apagados deste aparelho.", { desfazer: () => { casos = antes; gravarCasos(); render(); } });
});

/* ---------- tela inicial ---------- */
const guardarNome = () => { const v = $("#v-nome").value.trim(); if (v && v !== cfg.nome) { cfg.nome = v; gravarCfg(); } };
$("#v-nome").addEventListener("change", guardarNome);
$("#v-imp").addEventListener("click", () => { guardarNome(); abrirImport(); });
$("#v-novo").addEventListener("click", () => { guardarNome(); abrir(null); });
$("#v-ex").addEventListener("click", () => {
 guardarNome();
 const eu = cfg.nome || "Você", d = n => { const x = new Date(); x.setDate(x.getDate() + n); return iso(x); };
 const ex = [
  { cliente: "Ana Exemplo", acao: "Aposentadoria rural x INSS", area: "Previdenciário", etapa: "documentos", resp: [eu], proximo: "Pedir certidão de casamento", prazo: d(4), documentos: [{ t: "RG e CPF", ok: true }, { t: "Autodeclaração rural", ok: false }, { t: "Certidão de casamento", ok: false }], andamentos: [{ data: d(-6), texto: "Primeiro atendimento" }] },
  { cliente: "Bruno Modelo", acao: "Indenização por cobrança indevida", area: "Cível e consumidor", etapa: "redacao", resp: [eu], proximo: "Terminar a inicial", prazo: d(1) },
  { cliente: "Carla Fictícia", acao: "Divórcio consensual", area: "Família e sucessões", etapa: "revisao", resp: [eu, "Advogado"], proximo: "Revisar a minuta", prazo: d(-1) },
  { cliente: "Diego Teste", acao: "Reclamação trabalhista", area: "Trabalhista", etapa: "pronto", resp: [eu], proximo: "Protocolar no PJe", prazo: d(2) },
  { cliente: "Elisa Demonstração", acao: "BPC/LOAS", area: "Previdenciário", etapa: "aguardando", resp: ["Advogado"], proximo: "Aguardar perícia", prazo: d(18), processo: "0000000-00.0000.0.00.0000" },
  { cliente: "Fábio Amostra", acao: "Usucapião", area: "Agrário", etapa: "atendimento", resp: [eu], proximo: "Analisar viabilidade" }
 ].map((c, i) => ({ id: "ex" + i, criado: hoje, atendimento: hoje, origem: "Exemplo", arquivado: false, documentos: [], andamentos: [], ...c }));
 ex.forEach(c => casos.set(c.id, c)); gravarCasos(); render();
 toast("Exemplos carregados. Apague quando quiser em Ajustes.");
});

/* ---------- diálogos comuns e atalhos ---------- */
document.addEventListener("click", e => { const b = e.target.closest("[data-close]"); if (b) b.closest("dialog").close(); });
$$("dialog").forEach(d => d.addEventListener("click", e => { if (e.target === d) d.close(); }));
$("#b-ajuda").addEventListener("click", () => $("#ajuda").showModal());
document.addEventListener("keydown", e => {
 if (document.body.classList.contains("travado")) return;
 if (document.querySelector("dialog[open]") || e.ctrlKey || e.metaKey || e.altKey) return;
 const t = e.target.tagName; if (t === "INPUT" || t === "TEXTAREA" || t === "SELECT") return;
 if (e.key === "/") { e.preventDefault(); $("#q").focus(); }
 else if (e.key === "n" || e.key === "N") { e.preventDefault(); abrir(null); }
});
document.addEventListener("visibilitychange", () => { if (!document.hidden && iso(new Date()) !== hoje) render(); });

/* ---------- instalar como app ---------- */
let promptInst = null;
window.addEventListener("beforeinstallprompt", e => { e.preventDefault(); promptInst = e; $("#b-inst").hidden = false; });
window.addEventListener("appinstalled", () => { promptInst = null; $("#b-inst").hidden = true; toast("App instalado. Procure por “Quadro de casos” nos seus aplicativos."); });
$("#b-inst").addEventListener("click", async () => { if (!promptInst) { $("#ajuda").showModal(); return; } promptInst.prompt(); try { await promptInst.userChoice; } catch (e) {} promptInst = null; $("#b-inst").hidden = true; });
if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(() => {});


/* ---------- login local: tranca o site neste aparelho ----------
   Guarda só um hash PBKDF2 (SHA-256, com salt aleatório) da senha. A senha em si nunca é gravada.
   Não é proteção de servidor: os dados continuam no navegador deste aparelho. */
const K_ACESSO = "quadro-casos:acesso", K_SESSAO = "quadro-casos:sessao", ITER = 310000;
const b64 = u8 => btoa(String.fromCharCode(...u8));
const unb64 = t => Uint8Array.from(atob(t), c => c.charCodeAt(0));
const lerAcesso = () => { const a = lerLocal(K_ACESSO, null); return a && a.hash && a.salt && a.iter ? a : null; };
async function derivar(senha, salt, iter) {
 const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(senha), "PBKDF2", false, ["deriveBits"]);
 return new Uint8Array(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations: iter }, k, 256));
}
const iguais = (a, b) => { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a[i] ^ b[i]; return d === 0; };
async function gravarAcesso(usuario, senha) {
 const salt = crypto.getRandomValues(new Uint8Array(16));
 const hash = await derivar(senha, salt, ITER);
 localStorage.setItem(K_ACESSO, JSON.stringify({ v: 1, usuario: usuario.trim(), salt: b64(salt), iter: ITER, hash: b64(hash), alterado: new Date().toISOString() }));
}
async function conferir(usuario, senha) {
 const a = lerAcesso(); if (!a) return false;
 const ok = iguais(await derivar(senha, unb64(a.salt), a.iter), unb64(a.hash));
 return ok && norm(usuario) === norm(a.usuario);
}
const checarSenha = (senha, senha2) => senha.length < 6 ? "A senha precisa ter pelo menos 6 caracteres." : senha !== senha2 ? "As duas senhas não são iguais." : "";
const cripto = () => window.isSecureContext && window.crypto && crypto.subtle;

let modoTrava = "entrar", erros = 0, esperaAte = 0;
function mostrarTrava(modo) {
 modoTrava = modo;
 document.querySelectorAll("dialog[open]").forEach(d => d.close());
 document.body.classList.add("travado");
 const criar = modo === "criar";
 $("#t-titulo").textContent = criar ? "Crie seu login" : "Entrar";
 $("#t-sub").textContent = criar ? "Primeiro acesso neste aparelho. Escolha um usuário e uma senha para trancar o quadro." : "Digite seu usuário e senha para abrir o quadro.";
 $("#t_l2").hidden = !criar; $("#t_senha2").required = criar;
 $("#t_senha").autocomplete = criar ? "new-password" : "current-password";
 $("#t_ok").textContent = criar ? "Criar login e entrar" : "Entrar";
 $("#t_link_esq").hidden = criar; $("#t-form").hidden = false; $("#t_esq").hidden = true;
 $("#t_senha").value = ""; $("#t_senha2").value = ""; $("#t_erro").textContent = "";
 if (criar) $("#t_usuario").value = ""; else $("#t_usuario").value = (lerAcesso() || {}).usuario || "";
 if (!cripto()) { $("#t_erro").textContent = "Este navegador não permite o login aqui. Abra o site pelo endereço com https."; $("#t_ok").disabled = true; }
 setTimeout(() => ($("#t_usuario").value ? $("#t_senha") : $("#t_usuario")).focus(), 30);
}
function destravar() {
 try { sessionStorage.setItem(K_SESSAO, "1"); } catch (e) {}
 document.body.classList.remove("travado");
 $("#b-sair").hidden = false;
 $("#t_senha").value = ""; $("#t_senha2").value = "";
 render();
 if (pedidoNovo) { pedidoNovo = false; abrir(null); }
}
$("#t-form").addEventListener("submit", async e => {
 e.preventDefault();
 const erro = $("#t_erro"), btn = $("#t_ok"), u = $("#t_usuario").value.trim(), s1 = $("#t_senha").value;
 erro.textContent = "";
 if (!u) { erro.textContent = "Digite o usuário."; $("#t_usuario").focus(); return; }
 if (modoTrava === "criar") {
  const m = checarSenha(s1, $("#t_senha2").value); if (m) { erro.textContent = m; return; }
  btn.disabled = true;
  try { await gravarAcesso(u, s1); destravar(); toast("Login criado. Ele vale só para este aparelho."); }
  catch (x) { erro.textContent = "Não consegui guardar o login neste navegador."; }
  btn.disabled = false; return;
 }
 if (Date.now() < esperaAte) { erro.textContent = `Muitas tentativas. Espere ${Math.ceil((esperaAte - Date.now()) / 1000)} segundos.`; return; }
 btn.disabled = true; btn.textContent = "Conferindo…";
 let ok = false; try { ok = await conferir(u, s1); } catch (x) {}
 btn.disabled = false; btn.textContent = "Entrar";
 if (ok) { erros = 0; destravar(); return; }
 erros++; $("#t_senha").value = ""; $("#t_senha").focus();
 if (erros >= 5) { esperaAte = Date.now() + 30000; erros = 0; erro.textContent = "Usuário ou senha errados. Espere 30 segundos para tentar de novo."; }
 else erro.textContent = "Usuário ou senha errados.";
});
document.addEventListener("click", e => {
 const v = e.target.closest("[data-ver]"); if (!v) return;
 const i = document.getElementById(v.dataset.ver), mostrar = i.type === "password";
 i.type = mostrar ? "text" : "password"; v.textContent = mostrar ? "Ocultar" : "Mostrar"; v.setAttribute("aria-label", mostrar ? "Ocultar senha" : "Mostrar senha");
});
$("#t_link_esq").addEventListener("click", () => { $("#t-form").hidden = true; $("#t_esq").hidden = false; $("#t_link_esq").hidden = true; const b = $("#t_apagar"); delete b.dataset.armed; b.classList.remove("armed"); b.textContent = "Apagar tudo deste aparelho"; });
$("#t_voltar").addEventListener("click", () => mostrarTrava("entrar"));
$("#t_apagar").addEventListener("click", e => {
 const b = e.currentTarget;
 if (!b.dataset.armed) { b.dataset.armed = "1"; b.classList.add("armed"); b.textContent = `Confirmar: apagar ${casos.size} casos e o login`; return; }
 [K_CASOS, K_CFG, K_FIL, K_ACESSO].forEach(k => { try { localStorage.removeItem(k); } catch (x) {} });
 try { sessionStorage.removeItem(K_SESSAO); } catch (x) {}
 location.reload();
});
$("#b-sair").addEventListener("click", () => { try { sessionStorage.removeItem(K_SESSAO); } catch (x) {} mostrarTrava("entrar"); });
window.addEventListener("storage", e => { if (e.key === K_ACESSO && !lerAcesso()) location.reload(); });

function limparTroca() {
 const a = lerAcesso();
 $("#c_acesso").hidden = !a;
 $("#c_s_usuario").value = a ? a.usuario : "";
 ["#c_s_atual", "#c_s_nova", "#c_s_nova2"].forEach(s => { $(s).value = ""; });
 $("#c_s_erro").textContent = "";
}
$("#c_s_ok").addEventListener("click", async () => {
 const erro = $("#c_s_erro"), a = lerAcesso(); erro.textContent = "";
 if (!a) return;
 const u = $("#c_s_usuario").value.trim(), atual = $("#c_s_atual").value, n1 = $("#c_s_nova").value, n2 = $("#c_s_nova2").value;
 if (!u) { erro.textContent = "Digite o usuário."; return; }
 if (!atual) { erro.textContent = "Digite a senha atual."; return; }
 const nova = n1 || n2 ? n1 : atual;
 if (n1 || n2) { const m = checarSenha(n1, n2); if (m) { erro.textContent = m; return; } }
 const b = $("#c_s_ok"); b.disabled = true;
 let ok = false; try { ok = iguais(await derivar(atual, unb64(a.salt), a.iter), unb64(a.hash)); } catch (x) {}
 if (!ok) { b.disabled = false; erro.textContent = "A senha atual está errada."; return; }
 try { await gravarAcesso(u, nova); limparTroca(); toast(n1 ? "Senha trocada neste aparelho." : "Usuário trocado neste aparelho."); }
 catch (x) { erro.textContent = "Não consegui guardar a troca."; }
 b.disabled = false;
});

/* ---------- início ---------- */
let pedidoNovo = new URLSearchParams(location.search).get("novo") === "1";
carregar(); aplicarTema(); render();
let sessaoAberta = false; try { sessaoAberta = sessionStorage.getItem(K_SESSAO) === "1"; } catch (e) {}
if (!lerAcesso()) mostrarTrava("criar");
else if (sessaoAberta) destravar();
else mostrarTrava("entrar");
window.__quadro = { versao: VERSAO };
})();
