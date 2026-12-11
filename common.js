function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

let toastTimer;
function toast(html, ms = 3500) {
  let el = document.querySelector(".toast");
  if (!el) { el = document.createElement("div"); el.className = "toast"; document.body.appendChild(el); }
  el.innerHTML = html;
  el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), ms);
}

async function api(path, body) {
  const opt = body === undefined ? {} : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) };
  const r = await fetch(path, opt);
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || "Error de conexión");
  return data;
}

// kind: "pred" | "want"
function boardHTML(rows, kind, meKey) {
  const other = kind === "pred" ? "want" : "pred";
  const title = kind === "pred" ? "🔮 Adivinos" : "❤️ Deseos cumplidos";
  const hint = kind === "pred" ? "acertó quién gana" : "ganó lo que quería";
  if (!rows.length) return `<div class="board ${kind}"><h3>${title}</h3><div class="empty">Todavía no entró nadie</div></div>`;
  const items = rows.map(r => `
    <li class="${r.key === meKey ? "me" : ""} r${r.rank}">
      <span class="rank">${r.rank === 1 ? "🥇" : r.rank === 2 ? "🥈" : r.rank === 3 ? "🥉" : r.rank}</span>
      <span class="nm">${esc(r.name)}</span>
      <span class="sub">${r[kind + "Hits"]} ✓ · ${kind === "pred" ? "❤️" : "🔮"}${r[other]}</span>
      <span class="main">${r[kind]}</span>
    </li>`).join("");
  return `<div class="board ${kind}"><h3>${title} <small>${hint}</small></h3><ol>${items}</ol></div>`;
}

function fmtPts(x) { return Number.isInteger(x) ? String(x) : x.toFixed(1); }

// rows ya ordenadas; mismo puesto si keyFn da igual
function rankRows(rows, keyFn) {
  let prev = null, rank = 0;
  return rows.map((r, i) => { const k = keyFn(r); if (k !== prev) { rank = i + 1; prev = k; } return { ...r, rank }; });
}

// Pozo estilo carreras: cada uno que votó 🔮 pone 1 punto (valga lo que valga la categoría),
// y los que acertaron se reparten el pozo en partes iguales. Premia al que eligió un underdog.
function potInfo(c) {
  const bettors = (c.picks || []).filter(p => p.pred);
  const winners = bettors.filter(p => p.pred === c.winner).map(p => p.name);
  const pot = bettors.length;
  return { pot, bettors: bettors.length, winners, each: winners.length ? pot / winners.length : 0 };
}

function potText(c) {
  const i = potInfo(c);
  if (!i.bettors) return "";
  return i.winners.length
    ? `🐎 Pozo ${i.pot} pts → <b>${fmtPts(Math.round(i.each * 10) / 10)}</b> para cada uno de los ${i.winners.length} que acertaron`
    : `🐎 Pozo ${i.pot} pts → nadie acertó, se pierde`;
}

function extraBoards(S) {
  const players = S.boardPred;
  const hits = [...players].sort((a, b) => b.predHits - a.predHits || b.pred - a.pred || a.name.localeCompare(b.name));
  const hitsRows = rankRows(hits, r => r.predHits + "|" + r.pred)
    .map(r => ({ key: r.key, name: r.name, rank: r.rank, main: r.predHits, sub: `🔮 ${r.pred} pts` }));
  const money = {}, cashes = {};
  players.forEach(p => { money[p.name] = 0; cashes[p.name] = 0; });
  S.categories.filter(c => c.winner).forEach(c => {
    const i = potInfo(c);
    i.winners.forEach(n => { if (n in money) { money[n] += i.each; cashes[n]++; } });
  });
  const horse = players.map(p => ({ key: p.key, name: p.name, money: Math.round(money[p.name] * 10) / 10, cashes: cashes[p.name], pred: p.pred }))
    .sort((a, b) => b.money - a.money || b.pred - a.pred || a.name.localeCompare(b.name));
  const horseRows = rankRows(horse, r => r.money + "|" + r.pred)
    .map(r => ({ key: r.key, name: r.name, rank: r.rank, main: fmtPts(r.money), sub: `${r.cashes} cobro${r.cashes === 1 ? "" : "s"}` }));
  return { hitsRows, horseRows };
}

function genericBoardHTML(cls, title, hint, rows, meKey) {
  if (!rows.length) return `<div class="board ${cls}"><h3>${title}</h3><div class="empty">Todavía no entró nadie</div></div>`;
  const items = rows.map(r => `
    <li class="${r.key === meKey ? "me" : ""} r${r.rank}">
      <span class="rank">${r.rank === 1 ? "🥇" : r.rank === 2 ? "🥈" : r.rank === 3 ? "🥉" : r.rank}</span>
      <span class="nm">${esc(r.name)}</span>
      <span class="sub">${r.sub}</span>
      <span class="main">${r.main}</span>
    </li>`).join("");
  return `<div class="board ${cls}"><h3>${title} <small>${hint}</small></h3><ol>${items}</ol></div>`;
}

// ---- Juegos más premiados ----
const NON_GAME_CATS = ["Mejor adaptación", "Mejor creación de usuario", "Mejor creador de contenido", "Mejor jugador de esports", "Mejor equipo de esports"];
function gameOfNominee(c, n) {
  if (NON_GAME_CATS.includes(c.name)) return null;
  if (c.name === "Mejor interpretación") { const m = n.match(/\(([^)]+)\)\s*$/); return m ? m[1] : n; }
  return n;
}
function gameOf(c) { return gameOfNominee(c, c.winner); }
function nominationCounts(S) {
  const noms = {};
  S.categories.forEach(c => c.nominees.forEach(n => { const g = gameOfNominee(c, n); if (g) noms[g] = (noms[g] || 0) + 1; }));
  return noms;
}
function shortCat(name) {
  if (name.startsWith("Videojuego del año")) return "GOTY";
  const s = name.replace(/^Mejor (juego (de |para )?)?/i, "");
  return s.charAt(0).toUpperCase() + s.slice(1);
}
function topGames(S) {
  const g = {}, noms = nominationCounts(S);
  S.categories.filter(c => c.winner).forEach(c => {
    const n = gameOf(c); if (!n) return;
    if (!g[n]) g[n] = { name: n, count: 0, pts: 0, cats: [], noms: noms[n] || 0 };
    g[n].count++; g[n].pts += c.points; g[n].cats.push(shortCat(c.name));
  });
  const rows = Object.values(g).sort((a, b) => b.count - a.count || b.pts - a.pts || a.name.localeCompare(b.name));
  return rankRows(rows, r => r.count + "|" + r.pts);
}
// Detalle de un juego: en qué categorías estaba nominado y cómo le fue
function gameDetails(S, game) {
  const order = { won: 0, pend: 1, lost: 2 };
  return S.categories.map(c => {
    const nom = c.nominees.find(n => gameOfNominee(c, n) === game);
    if (!nom) return null;
    const status = !c.winner ? "pend" : (gameOf(c) === game ? "won" : "lost");
    return { cat: shortCat(c.name), nom, status, winner: c.winner };
  }).filter(Boolean).sort((a, b) => order[a.status] - order[b.status]);
}
function gameDetailHTML(S, game) {
  const icon = { won: "🏆", pend: "⏳", lost: "✗" };
  return `<li class="gdetail">${gameDetails(S, game).map(x => `
    <div class="gd gd-${x.status}"><span class="gi">${icon[x.status]}</span><span><b>${esc(x.cat)}</b>${x.nom !== game ? ` <small>(${esc(x.nom.replace(/\s*\([^)]*\)\s*$/, ""))})</small>` : ""}${
      x.status === "lost" ? `<small> · ganó ${esc(x.winner)}</small>` : x.status === "pend" ? `<small> · falta anunciar</small>` : ""}</span></div>`).join("")}</li>`;
}
function tapBoardHTML(cls, title, hint, rows, prefix, openKey, S) {
  const items = rows.map(r => {
    const k = prefix + ":" + r.name, open = k === openKey;
    return `<li class="tap ${open ? "open" : ""} r${r.rank}" data-k="${esc(k)}">
      <span class="rank">${r.rank === 1 ? "🥇" : r.rank === 2 ? "🥈" : r.rank === 3 ? "🥉" : r.rank}</span>
      <span class="nm">${esc(r.name)} <span class="chev">${open ? "▴" : "▾"}</span></span>
      <span class="sub">${r.sub}</span>
      <span class="main">${r.main}</span>
    </li>` + (open ? gameDetailHTML(S, r.name) : "");
  }).join("");
  return `<div class="board ${cls}"><h3>${title} <small>${hint}</small></h3><ol>${items}</ol></div>`;
}

function gamesBoardHTML(S, openKey) {
  const rows = topGames(S).map(r => ({ name: r.name, rank: r.rank, main: `${r.count}<span class="of">/${r.noms}</span>`, sub: esc(r.cats.join(" · ")) }));
  if (!rows.length) return `<div class="board games"><h3>🏆 Juegos más premiados</h3><div class="empty">Todavía no hay ganadores</div></div>`;
  return tapBoardHTML("games", "🏆 Juegos más premiados", "ganados / nominados", rows, "games", openKey, S);
}

function nomsBoardHTML(S, openKey) {
  const noms = nominationCounts(S), wins = {};
  topGames(S).forEach(g => { wins[g.name] = g.count; });
  const rows = Object.entries(noms).filter(([, n]) => n >= 2)
    .map(([name, n]) => ({ name, noms: n, wins: wins[name] || 0 }))
    .sort((a, b) => b.noms - a.noms || b.wins - a.wins || a.name.localeCompare(b.name));
  const ranked = rankRows(rows, r => r.noms + "|" + r.wins)
    .map(r => ({ name: r.name, rank: r.rank, main: r.noms, sub: `ganó ${r.wins} de ${r.noms}` }));
  return tapBoardHTML("noms", "📋 Más nominados", "juegos con 2 o más nominaciones", ranked, "noms", openKey, S);
}

function extraBoardsHTML(S, meKey) {
  const x = extraBoards(S);
  return genericBoardHTML("hits", "🎯 Aciertos", "predicciones acertadas", x.hitsRows, meKey)
       + genericBoardHTML("horse", "🐎 Apuestas", "pozo repartido entre los que acertaron", x.horseRows, meKey);
}

function gamesTabHTML(S, openKey) {
  return `<p class="ahint" style="margin:0">Tocá un juego para ver en qué categorías estaba nominado y cuáles ganó.</p>`
    + gamesBoardHTML(S, openKey) + nomsBoardHTML(S, openKey);
}
