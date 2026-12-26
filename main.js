import "./style.css";
import wasm from "sql.js/dist/sql-wasm.wasm?url";
async function readCards(file) {
  if (!file || file.size > 4000000) throw Error("Arquivo inválido");
  const init = (await import("sql.js")).default;
  const sql = await init({ locateFile: () => wasm });
  const database = new sql.Database(new Uint8Array(await file.arrayBuffer()));
  try {
    return database
      .exec(
        "select card_name,[set],card_type,star,element,type,card_text,source,cost from card_list limit 2500",
      )[0]
      .values.map((row) => row.map((x) => String(x ?? "")));
  } finally {
    database.close();
  }
}
import { kind, allowed } from "./rules.js";
import { display } from "./scene.js";
const $ = (s) => document.querySelector(s),
  main = $("main");
const esc = (s) =>
  String(s ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
let token = (localStorage.mbToken ||= crypto.randomUUID()),
  code = location.hash.slice(1).toUpperCase(),
  state,
  db,
  busy = false,
  search = "",
  source = "Base",
  page = 0,
  notice;
const btn = (a, label, v = "", cls = "") =>
  `<button class="${cls}" data-a="${a}" data-v="${esc(v)}">${label}</button>`;
const top = `<header><b>✦　MB　<span> /　 MESA DE TREINO</span></b>${btn("help", "?　Como jogar")}</header>`;
document.body.insertAdjacentHTML(
  "beforeend",
  "<dialog></dialog><aside></aside>",
);
const toast = (s) => {
  clearTimeout(notice);
  $("aside").textContent = s;
  notice = setTimeout(() => ($("aside").textContent = ""), 4000);
};
function home() {
  main.innerHTML =
    top +
    `<section class="home"><div><small>✦　 SIMULADOR DE TORNEIO</small><h1>Millennium<br><em>Blades</em></h1><p>Monte seu deck e teste combos em uma mesa para até 5 jogadores.</p><label>SEU APELIDO<input id="name" maxlength="18" placeholder="Como vão te chamar?" value="${esc(localStorage.mbName)}"></label>
 ${btn("create", "Criar sala　 →", "", "gold full")}<div class="row"><input id="code" maxlength="8" placeholder="Código da sala" value="${esc(code)}">${btn("join", "Entrar")}</div></div><div id="fan"></div></section><footer>SIMULADOR NÃO OFICIAL　 /　 LEVEL 99 GAMES　 ·　 ARTE ILUSTRATIVA</footer>`;
  display($("#fan"));
}
function modal(html) {
  $("dialog").innerHTML = btn("close", "Fechar ×") + html;
  $("dialog").showModal();
}
async function send(a, v, upload) {
  if (busy) {
    if (a !== "sync") toast("Aguarde a sincronização");
    return;
  }
  busy = true;
  try {
    let name = $("#name")?.value.trim() || localStorage.mbName;
    if (a === "join") code = $("#code").value.trim().toUpperCase();
    const response = await fetch("/api/room", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        token,
        a,
        v,
        code,
        name,
        db: upload,
        rev: state?.rev,
      }),
      signal: AbortSignal.timeout(12000),
    });
    const r = await response.json();
    if (r.error) {
      toast(r.error);
      if (response.status === 409 && a !== "sync")
        setTimeout(() => send("sync"), 100);
      return;
    }
    if (r.db) {
      toast("Mesa conectada");
      db = r.db;
      localStorage.mbName = name;
      code = r.code;
      history.replaceState(null, "", "#" + code);
    }
    if (state?.rev !== r.rev) {
      state = r;
      render();
    }
  } catch {
    toast("Sem resposta do servidor. Tentando reconectar…");
  } finally {
    busy = false;
  }
}
function card(i, control = "", desc = "", down = false) {
  const [n, set, t, star, element, type, text] = db[i];
  return `<article class="${down ? "down" : ""}"><button class="art" data-a="info" data-v="${i}" style="background-position:${(i % 3) * 50}% ${(Math.floor(i / 3) % 3) * 50}%"><b>★ ${esc(star)}</b><small>${desc || esc(element)}</small></button><div><strong>${esc(n)}</strong><small>${esc(type === "-" ? kind(db[i]) : type)} · ${esc(set)}</small><p>${esc(text)}</p></div>${control}</article>`;
}
function catalog() {
  const items = db.flatMap((c, i) =>
    allowed(c) &&
    (!source || c[7] === source) &&
    c.join(" ").toLowerCase().includes(search.toLowerCase())
      ? [i]
      : [],
  );
  $("#results").innerHTML =
    `<div class="bar">${items.length} opções ${page ? btn("prev", "←") : ""} ${items.length > page + 12 ? btn("more", "Próximas →") : ""}</div><div class="grid">${items
      .slice(page, page + 12)
      .map((i) => card(i, btn("add", "+ Deck", i)))
      .join("")}</div>`;
}
function render() {
  const { g, id, undo } = state,
    p = g.players[id],
    l = g.phase === "lobby",
    my = g.turn === id && g.phase === "play",
    score = g.phase === "score";
  let focus = document.activeElement?.id,
    pos = $("#search")?.selectionStart;
  main.innerHTML =
    top +
    `<div class="bar"><div>${btn("copy", "⧉　" + code)} ${btn("leave", "Sair")}</div>${!id && undo ? btn("undo", "↶ Desfazer") : ""}</div><div class="row players">${g.players.map((x, i) => `<b class="${!l && !score && i === g.turn ? "lit" : ""}">${esc(x.name)}${id === i ? " (você)" : ""} · ${l ? (x.ready ? "✓" : "montando") : x.rp + " RP"}</b>`).join("")}</div>`;
  if (l) {
    const starters = [
      ...new Set(db.filter((c) => c[2] === "Starter").map((c) => c[1])),
    ];
    main.innerHTML += `<h2>Seu deck</h2><p>Até 8 singles, 1 deck box e 2 acessórios. Clique na arte para ler o efeito.</p><div class="row">${p.ready ? "" : `<select id="preset"><option value="">Carregar deck inicial</option>${starters.map((s) => `<option>${esc(s)}</option>`).join("")}</select>`}${btn("ready", p.ready ? "Editar deck" : "Estou pronto", "", "gold")}${!id && g.players.every((x) => x.ready) ? btn("start", "Começar torneio", "", "gold") : ""}</div>
 <div class="strip">${p.deck.map((i) => card(i, p.ready ? "" : btn("remove", "Remover", i))).join("")}</div>
 ${
   p.ready
     ? "<p>Aguardando o anfitrião iniciar. Clique no código para copiar o convite.</p>"
     : `<h2>Catálogo</h2><div class="row"><input id="search" placeholder="Buscar por nome, efeito ou coleção" value="${esc(search)}"><select id="source"><option value="">Todas as edições</option>${[
         ...new Set(db.map((c) => c[7])),
       ]
         .sort()
         .map(
           (s) =>
             `<option ${s === source ? "selected" : ""}>${esc(s)}</option>`,
         )
         .join("")}</select></div><div id="results"></div>`
 }`;
    if (!p.ready) {
      catalog();
      $("#preset").onchange = (e) => send("preset", e.target.value);
      $("#source").onchange = (e) => {
        source = e.target.value;
        page = 0;
        catalog();
      };
      $("#search").oninput = (e) => {
        search = e.target.value;
        page = 0;
        catalog();
      };
      if (focus === "search") {
        $("#search").focus();
        $("#search").setSelectionRange(pos, pos);
      }
    }
    return;
  }
  main.innerHTML += `<h2>${score ? "Apuração de RP" : my ? "Sua vez" : "Vez de " + esc(g.players[g.turn].name)}</h2>
 <p>${
   score
     ? "Resolva os efeitos Score e ajuste os RP. Maior pontuação atual: " +
       esc(
         g.players
           .filter((x) => x.rp === Math.max(...g.players.map((y) => y.rp)))
           .map((x) => x.name)
           .join(", "),
       )
     : "Resolva os efeitos manualmente. Uma ação opcional e um single por turno."
 }</p>
 <div class="row"><b>${p.rp} RP</b>${btn("points", "Ajustar RP")}${my && g.played ? btn("end", "Encerrar turno", "", "gold") : ""}${!id ? btn("reset", "Voltar à sala") : ""}</div>
 <p>${esc(g.log[0])}</p>
 ${!score ? `<h3>Sua mão</h3><div class="strip">${p.hand.map((i) => card(i, my && !g.played ? btn("play", "Jogar", i, "gold") : "")).join("")}</div>` : ""}
 ${g.players.map((x, j) => `<h3>${esc(x.name)} · ${x.rp} RP</h3><div class="strip">${x.board.map(({ i, down, mod }, k) => card(i, id === j ? `<div class="row">${btn("flip", down ? "Revelar" : "Virar", k)}${btn("plus", "+", k)}${btn("minus", "−", k)}</div>${my && !down && !g.action && /Action:/i.test(db[i][6]) ? btn("action", "Ação", k) : ""}` : "", down ? "VIRADA" : mod ? "★ " + (mod > 0 ? "+" : "") + mod : "", down)).join("")}</div>`).join("")}
 <details><summary>Últimas jogadas</summary>${g.log.map((s) => "<p>" + esc(s) + "</p>").join("")}</details>`;
}
document.onclick = async (e) => {
  let b = e.target.closest("[data-a]");
  if (!b) return;
  let { a, v } = b.dataset;
  if (a === "create") {
    if (!$("#name").value.trim()) return toast("Informe seu apelido");
    modal(
      '<h2>Criar mesa</h2><p>Selecione o card_list.sqlite. As cartas serão compartilhadas com quem entrar pelo código. O catálogo fica no servidor por dois dias.</p><input type="file" id="database" accept=".sqlite,.db">',
    );
    $("#database").onchange = async (ev) => {
      try {
        const rows = await readCards(ev.target.files[0]);
        $("dialog").close();
        toast("Criando sala…");
        await send("create", 0, rows);
      } catch {
        toast("Não foi possível ler o arquivo SQLite");
      }
    };
    return;
  }
  if (a === "help")
    return modal(
      "<h2>Treino de torneio</h2><p>Crie a sala, copie o código e convide os amigos. Também dá pra jogar sozinho. Carregue um deck inicial ou escolha as cartas e marque pronto.</p><p>Jogue até seis singles por pessoa. A carta aberta mais à direita é o topo. Use Ação antes ou depois de jogar. Resolva textos, reações e confrontos entre vocês. Use Virar e os botões + e − para os marcadores de estrela. Ajuste seus RP manualmente, inclusive no fim.</p><p>O anfitrião pode desfazer jogadas. Para reconectar, use o mesmo link e navegador. Cartas em inglês, ilustrações provisórias. A fase de mercado não está incluída.</p>",
    );
  if (a === "close") return $("dialog").close();
  if (a === "info") return modal(card(+v));
  if (a === "leave") return location.assign(location.pathname);
  if (a === "copy") {
    try {
      await navigator.clipboard.writeText(location.href);
      toast("Convite copiado");
    } catch {
      toast(code);
    }
    return;
  }
  if (a === "more" || a === "prev") {
    page += a === "more" ? 12 : -12;
    catalog();
    return;
  }
  if (a === "points") {
    let n = prompt("Quantos RP somar ou subtrair? Ex.: 15 ou -5");
    if (n) return send("rp", Number(n));
    return;
  }
  if (["reset", "undo"].includes(a) && !confirm("Aplicar para toda a mesa?"))
    return;
  send(a, Number(v));
};
home();
setInterval(() => {
  if (state && !document.hidden) send("sync");
}, 3500);
