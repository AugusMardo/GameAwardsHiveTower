// ===== Estadísticas (todo sale de las categorías ya cerradas) =====
const STACK_COLORS = ["#9d8cff", "#ff6fa8", "#f2c14e", "#4ade80", "#7dd3fc", "#fb923c"];

function pct(a, b) { return b ? Math.round(100 * a / b) : 0; }
function joinNames(list) {
  const l = list.map(esc);
  return l.length <= 1 ? (l[0] || "—") : l.slice(0, -1).join(", ") + " y " + l[l.length - 1];
}
// devuelve { names, value } de los que tienen el mejor valor
function best(items, val, higher = true) {
  if (!items.length) return { names: [], value: 0 };
  const vals = items.map(val);
  const target = higher ? Math.max(...vals) : Math.min(...vals);
  return { names: items.filter((_, i) => vals[i] === target).map(x => x.name), value: target };
}

function statsData(S) {
  const closed = S.categories.filter(c => c.winner);
  const players = S.boardPred.map(p => p.name);
  const P = {};
  players.forEach(n => { P[n] = { name: n, same: 0, both: 0, broken: 0, herd: 0, herdN: 0, top5: 0 }; });

  const cats = closed.map(c => {
    const picks = (c.picks || []).filter(p => p.name in P);
    const predCount = {}, wantCount = {};
    c.nominees.forEach(n => { predCount[n] = 0; wantCount[n] = 0; });
    picks.forEach(p => { if (p.pred in predCount) predCount[p.pred]++; if (p.want in wantCount) wantCount[p.want]++; });
    const bettors = picks.filter(p => p.pred).length;
    const maxPred = Math.max(0, ...Object.values(predCount));
    const maxWant = Math.max(0, ...Object.values(wantCount));
    return {
      c, picks, predCount, wantCount, bettors, maxPred, maxWant,
      majority: c.nominees.filter(n => maxPred > 0 && predCount[n] === maxPred),
      mostWanted: c.nominees.filter(n => maxWant > 0 && wantCount[n] === maxWant),
      winShare: bettors ? predCount[c.winner] / bettors : 0,
      hitters: picks.filter(p => p.pred === c.winner).map(p => p.name),
    };
  });

  cats.forEach(k => k.picks.forEach(p => {
    const s = P[p.name];
    if (p.pred && p.want) { s.both++; if (p.pred === p.want) { s.same++; if (p.pred !== k.c.winner) s.broken++; } }
    if (p.pred && k.majority.length) { s.herdN++; if (k.majority.includes(p.pred)) s.herd++; }
    if (k.c.points === 5 && p.pred === k.c.winner) s.top5++;
  }));

  // Mente colmena: vota lo que eligió la mayoría (en empate, reparte el acierto)
  let hiveHits = 0, hivePts = 0, majorityRight = 0;
  cats.forEach(k => {
    if (!k.majority.length) return;
    if (k.majority.includes(k.c.winner)) {
      hiveHits += 1 / k.majority.length; hivePts += k.c.points / k.majority.length;
      if (k.majority.length === 1) majorityRight++;
    }
  });

  // Afinidad entre pares (🔮 y ❤️ iguales sobre lo comparable)
  const pairs = [];
  for (let i = 0; i < players.length; i++) for (let j = i + 1; j < players.length; j++) {
    let eq = 0, n = 0;
    cats.forEach(k => {
      const a = k.picks.find(p => p.name === players[i]), b = k.picks.find(p => p.name === players[j]);
      if (!a || !b) return;
      ["pred", "want"].forEach(t => { if (a[t] && b[t]) { n++; if (a[t] === b[t]) eq++; } });
    });
    if (n) pairs.push({ a: players[i], b: players[j], pct: pct(eq, n) });
  }

  // Juegos: votos totales por juego
  const gameVotes = {};
  S.categories.forEach(c => c.nominees.forEach(n => {
    const g = gameOfNominee(c, n); if (!g) return;
    if (!gameVotes[g]) gameVotes[g] = { name: g, want: 0, pred: 0 };
  }));
  cats.forEach(k => k.c.nominees.forEach(n => {
    const g = gameOfNominee(k.c, n); if (!g) return;
    gameVotes[g].want += k.wantCount[n]; gameVotes[g].pred += k.predCount[n];
  }));

  return { cats, P, players, hiveHits, hivePts, majorityRight, pairs, gameVotes };
}

function bar(p, color) { return `<div class="sbar"><i style="width:${p}%;background:${color}"></i></div>`; }
function award(icon, title, names, stat) {
  return `<div class="award"><div class="ai">${icon}</div><div class="at">${title}</div>
    <div class="aw">${names.length ? joinNames(names) : "—"}</div><div class="as">${stat}</div></div>`;
}

function statsTabHTML(S) {
  const D = statsData(S);
  if (!D.cats.length) return `<div class="empty-tab">Las estadísticas aparecen cuando haya ganadores</div>`;
  const plist = Object.values(D.P);
  const withBoth = plist.filter(p => p.both);
  const withHerd = plist.filter(p => p.herdN);
  const total = D.cats.length;

  // ---- Premios ----
  const eye = best(plist, p => p.top5);
  const top5n = D.cats.filter(k => k.c.points === 5).length;
  const hitCats = D.cats.filter(k => k.hitters.length);
  const minShare = hitCats.length ? Math.min(...hitCats.map(k => k.winShare)) : 0;
  const nostraCats = hitCats.filter(k => k.winShare === minShare);
  const nostraNames = [...new Set(nostraCats.flatMap(k => k.hitters))];
  const nc = nostraCats[0];
  const horseTop = extraBoards(S).horseRows.filter(r => r.rank === 1);
  const sheep = best(withHerd, p => pct(p.herd, p.herdN));
  const wolf = best(withHerd, p => pct(p.herd, p.herdN), false);
  const fan = best(withBoth, p => pct(p.same, p.both));
  const cold = best(withBoth, p => pct(p.same, p.both), false);
  const broken = best(plist, p => p.broken);

  let html = `<div class="ssec">🏅 Premios del grupo</div><div class="sgrid">
    ${award("🎯", "Mejor ojo", eye.names, `${eye.value} de ${top5n} aciertos en las de 5 pts`)}
    ${award("🔮", "Nostradamus", nostraNames, nc ? nostraCats.map(k => `<b>${joinNames(k.hitters)}</b>: ${esc(k.c.winner)} en ${esc(shortCat(k.c.name))}`).join("<br>")
      + `<br>(lo eligieron ${nc.predCount[nc.c.winner]} de ${nc.bettors})` : "")}
    ${award("🐎", "Apostador del año", horseTop.map(r => r.name), horseTop[0] ? `${horseTop[0].main} pts en el pozo` : "")}
    ${award("🐑", "Oveja del año", sheep.names, `votó con la mayoría el ${sheep.value}% de las veces`)}
    ${award("🐺", "Lobo solitario", wolf.names, `votó con la mayoría solo el ${wolf.value}%`)}
    ${award("😇", "Fan incurable", fan.names, `🔮 = ❤️ el ${fan.value}% de las veces`)}
    ${award("🧊", "Cabeza fría", cold.names, `🔮 = ❤️ solo el ${cold.value}%`)}
    ${award("💔", "Corazón más roto", broken.value ? broken.names : [], broken.value ? `${broken.value} veces creyó y quiso, y perdió` : "nadie sufrió")}
  </div>`;

  // ---- Batacazos ----
  const upsets = [...hitCats].sort((a, b) => a.winShare - b.winShare).slice(0, 5);
  const nobody = D.cats.filter(k => !k.hitters.length && k.bettors);
  html += `<div class="scard"><h3>💥 Batacazos</h3><div class="sh">Los ganadores que menos gente vio venir</div>
    ${upsets.map(k => `<div class="srow"><div class="st"><span><b>${esc(shortCat(k.c.name))}</b> · 🏆 ${esc(k.c.winner)}</span>
      <span class="muted">${k.predCount[k.c.winner]}/${k.bettors}</span></div>${bar(Math.round(100 * k.winShare), "var(--gold)")}
      <div class="ss">Lo vieron venir: ${joinNames(k.hitters)}</div></div>`).join("")}
    ${nobody.length ? `<div class="srow"><div class="st"><b>Nadie lo vio venir</b></div><div class="chips" style="margin-top:6px">${nobody.map(k => `<span class="chip">${esc(shortCat(k.c.name))}: ${esc(k.c.winner)}</span>`).join("")}</div></div>` : ""}
  </div>`;

  // ---- Mente colmena ----
  const hive = Math.round(D.hiveHits * 10) / 10;
  const rows = [...S.boardPred].sort((a, b) => b.predHits - a.predHits || a.name.localeCompare(b.name));
  const maxH = Math.max(hive, ...rows.map(r => r.predHits), 1);
  const beat = rows.filter(r => r.predHits > hive).map(r => r.name);
  html += `<div class="scard"><h3>🧠 Mente colmena</h3>
    <div class="sh">Si votaban todos juntos por mayoría, el grupo acertaba <b style="color:var(--text)">${fmtPts(hive)} de ${total}</b> (${fmtPts(Math.round(D.hivePts * 10) / 10)} pts). La línea blanca es la colmena.</div>
    ${rows.map(r => `<div class="srow slim"><div class="st"><span>${esc(r.name)}</span><span class="${r.predHits > hive ? "ok" : "muted"}">${r.predHits}</span></div>
      <div class="sbar"><i style="width:${100 * r.predHits / maxH}%;background:${r.predHits > hive ? "var(--ok)" : "var(--pred)"}"></i><span class="hive" style="left:${100 * hive / maxH}%"></span></div></div>`).join("")}
    <div class="ss" style="margin-top:8px">${beat.length ? `Le ganaron a la colmena: <b style="color:var(--ok)">${joinNames(beat)}</b>` : "Nadie le ganó a la colmena 🐝"}</div>
  </div>`;

  // ---- Consenso ----
  const share = k => k.bettors ? k.maxPred / k.bettors : 0;
  const stack = k => {
    const segs = k.c.nominees.map(n => ({ n, v: k.predCount[n] })).filter(s => s.v).sort((a, b) => b.v - a.v);
    return `<div class="stack">${segs.map((s, i) => `<i title="${esc(s.n)}: ${s.v}" style="flex:${s.v};background:${STACK_COLORS[i % STACK_COLORS.length]}"></i>`).join("")}</div>`;
  };
  const consRow = k => {
    const ok = k.majority.includes(k.c.winner);
    return `<div class="srow"><div class="st"><b>${esc(shortCat(k.c.name))}</b><span class="${ok ? "ok" : "no"}">${ok ? "✓ acertaron" : "✗ fallaron"}</span></div>
      ${stack(k)}<div class="ss">Mayoría: ${esc(k.majority.join(" / "))} (${k.maxPred}/${k.bettors}) · ganó ${esc(k.c.winner)}</div></div>`;
  };
  const byShare = [...D.cats].filter(k => k.bettors).sort((a, b) => share(b) - share(a));
  html += `<div class="scard"><h3>🤝 Consenso</h3><div class="sh">La mayoría acertó en <b style="color:var(--text)">${D.majorityRight} de ${total}</b> categorías</div>
    <div class="ssub">Más de acuerdo</div>${byShare.slice(0, 3).map(consRow).join("")}
    <div class="ssub">Más divididas</div>${byShare.slice(-3).reverse().map(consRow).join("")}
  </div>`;

  // ---- Almas gemelas ----
  const pairsSorted = [...D.pairs].sort((a, b) => b.pct - a.pct);
  const pairRow = (p, color) => `<div class="srow slim"><div class="st"><span>${esc(p.a)} &amp; ${esc(p.b)}</span><span class="muted">${p.pct}%</span></div>${bar(p.pct, color)}</div>`;
  html += `<div class="scard"><h3>💞 Almas gemelas</h3><div class="sh">Porcentaje de votos iguales (🔮 y ❤️)</div>
    ${pairsSorted.slice(0, 3).map(p => pairRow(p, "var(--want)")).join("")}
    <div class="ssub">Polos opuestos</div>
    ${pairsSorted.slice(-3).reverse().map(p => pairRow(p, "var(--muted)")).join("")}
  </div>`;

  // ---- Corazón vs cabeza ----
  const heart = [...withBoth].sort((a, b) => pct(b.same, b.both) - pct(a.same, a.both) || a.name.localeCompare(b.name));
  html += `<div class="scard"><h3>❤️ vs 🔮 Corazón o cabeza</h3><div class="sh">Qué tan seguido creyó que iba a ganar lo que quería · 💔 = lo quería, lo predijo y perdió</div>
    ${heart.map(p => `<div class="srow slim"><div class="st"><span>${esc(p.name)}</span><span class="muted">${pct(p.same, p.both)}% · 💔 ${p.broken}</span></div>${bar(pct(p.same, p.both), "var(--want)")}</div>`).join("")}
  </div>`;

  // ---- Juegos ----
  const games = Object.values(D.gameVotes);
  const wins = {}; topGames(S).forEach(g => { wins[g.name] = g.count; });
  const noms = nominationCounts(S);
  const fav = [...games].sort((a, b) => b.want - a.want)[0];
  const predFav = [...games].sort((a, b) => b.pred - a.pred)[0];
  const robbed = D.cats.filter(k => k.maxWant >= 2 && !k.mostWanted.includes(k.c.winner))
    .map(k => ({ k, gap: k.maxWant - k.wantCount[k.c.winner] })).sort((a, b) => b.gap - a.gap).slice(0, 5);
  const ignored = games.filter(g => g.want === 0 && g.pred === 0).map(g => g.name).sort();
  html += `<div class="scard"><h3>🎮 Juegos</h3>
    ${fav ? `<div class="srow"><div class="st"><span>❤️ <b>Favorito del grupo:</b> ${esc(fav.name)}</span></div>
      <div class="ss">${fav.want} ❤️ en total · ganó ${wins[fav.name] || 0} de ${noms[fav.name] || 0} ${wins[fav.name] ? "🎉" : "😢"}</div></div>` : ""}
    ${predFav ? `<div class="srow"><div class="st"><span>🔮 <b>El que todos daban ganador:</b> ${esc(predFav.name)}</span></div>
      <div class="ss">${predFav.pred} 🔮 en total · ganó ${wins[predFav.name] || 0} de ${noms[predFav.name] || 0}</div></div>` : ""}
    <div class="ssub">🚨 Robos: el grupo quería otro</div>
    ${robbed.length ? robbed.map(({ k }) => `<div class="srow slim"><div class="st"><b>${esc(shortCat(k.c.name))}</b></div>
      <div class="ss">Querían ${esc(k.mostWanted.join(" / "))} (${k.maxWant}❤️) · ganó ${esc(k.c.winner)} (${k.wantCount[k.c.winner]}❤️)</div></div>`).join("") : `<div class="ss">Ningún robo, el grupo está conforme</div>`}
    <div class="ssub">👻 Ninguneados: ni un voto en ninguna categoría (${ignored.length})</div>
    <div class="chips">${ignored.map(n => `<span class="chip"${wins[n] ? ` style="color:var(--gold)"` : ""}>${esc(n)}${wins[n] ? " 🏆 ¡y ganó!" : ""}</span>`).join("") || `<span class="ss">Todos recibieron algún voto</span>`}</div>
  </div>`;

  return html;
}
