// Pestaña 📺 Anuncios: lista de anuncios de la gala con contadores gag y filtros.
// Datos: S.anuncios = [{id,title,developer,publisher,country,platforms[],release,year,type,segment,order,
//                       trailer,desc,genres[],tags[],gags:{clave:"por qué"},sources[]}]
const AD_GAGS = [
  { k: "zombies", e: "🧟", t: "Zombies" },
  { k: "mechas", e: "🤖", t: "Mechas" },
  { k: "asiatico", e: "🌏", t: "Asiáticos" },
  { k: "fanservice", e: "🍑", t: "Fan service" },
  { k: "souls", e: "⚔️", t: "Otro souls-like" },
  { k: "terror", e: "😱", t: "Terror" },
  { k: "cinematico", e: "🎬", t: "Cero gameplay" },
  { k: "vaporware", e: "📅", t: "2028 o más" },
  { k: "secuela", e: "🔁", t: "Secuela o remake" },
  { k: "famoso", e: "🌟", t: "Famoso invitado" },
  { k: "creadores", e: "🧑‍🎨", t: "De los creadores de…" },
  { k: "ffvii", e: "☁️", t: "FFVII hasta en la sopa" },
  { k: "cubo", e: "🧊", t: "Cubo misterioso" },
  { k: "gacha", e: "🎰", t: "Gacha en la tanda" },
  { k: "acceso", e: "⏳", t: "Acceso anticipado eterno" },
  { k: "frances", e: "🥐", t: "Estudio francés" },
];
const AD_TYPES = {
  nuevo_anuncio: "Anuncio nuevo", nuevo_trailer: "Tráiler nuevo", fecha: "Fecha de salida",
  lanzamiento_sorpresa: "Sale hoy", dlc: "DLC / expansión", remake_remaster: "Remake / remaster", no_juego: "No es un juego",
};
const AD_GROUPS = ["gags", "types", "genres", "tags", "plats"];
const AD_OR = { types: true, plats: true };   // dentro de estos grupos alcanza con uno; en el resto tienen que estar todos
const adsF = { q: "", sort: "order", panel: false, more: false, gags: new Set(), types: new Set(), genres: new Set(), tags: new Set(), plats: new Set() };
let ADS = [];

const adVals = (a, g) => g === "gags" ? Object.keys(a.gags || {}) : g === "types" ? [a.type] : g === "genres" ? (a.genres || [])
  : g === "tags" ? (a.tags || []) : (a.platforms || []);
const adNorm = s => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

function adPassGroup(a, g, sel) {
  if (!sel.size) return true;
  const v = adVals(a, g);
  return AD_OR[g] ? v.some(x => sel.has(x)) : [...sel].every(x => v.includes(x));
}
function adPass(a, except) {
  if (adsF.q) {
    const gagTxt = AD_GAGS.filter(g => a.gags && a.gags[g.k]).map(g => g.t + " " + a.gags[g.k]);
    const hay = adNorm([a.title, a.developer, a.publisher, a.country, a.desc, a.release, ...(a.platforms || []), ...(a.genres || []), ...(a.tags || []), ...gagTxt].join(" "));
    if (!adNorm(adsF.q).split(/\s+/).every(w => hay.includes(w))) return false;
  }
  return AD_GROUPS.every(g => g === except || adPassGroup(a, g, adsF[g]));
}

// Cuántos resultados habría tocando cada chip del grupo
function adFacet(g) {
  const counts = new Map();
  ADS.forEach(a => {
    if (!adPass(a, g)) return;
    if (!AD_OR[g] && !adPassGroup(a, g, adsF[g])) return;
    new Set(adVals(a, g)).forEach(v => counts.set(v, (counts.get(v) || 0) + 1));
  });
  return counts;
}

function adChip(g, v, label, n) {
  const on = adsF[g].has(v);
  return `<button class="fchip ${on ? "on" : ""}" data-g="${g}" data-v="${esc(v)}">${esc(label)}${n != null ? ` <b>${n}</b>` : ""}</button>`;
}
function adChipGroup(g, title, labelFn, limit) {
  const c = adFacet(g);
  let vals = [...c.keys()];
  adsF[g].forEach(v => { if (!c.has(v)) vals.push(v); });
  vals.sort((x, y) => (c.get(y) || 0) - (c.get(x) || 0) || String(labelFn(x)).localeCompare(labelFn(y)));
  if (!vals.length) return "";
  const cut = limit && !adsF.more && vals.length > limit;
  const shown = cut ? vals.filter((v, i) => i < limit || adsF[g].has(v)) : vals;
  return `<div class="fgroup"><div class="ftitle">${title}</div><div class="fchips">${shown.map(v => adChip(g, v, labelFn(v), c.get(v) || 0)).join("")}
    ${cut ? `<button class="fmore" data-more="1">+${vals.length - shown.length} más</button>` : ""}</div></div>`;
}

function adActiveCount() { return AD_GROUPS.reduce((n, g) => n + adsF[g].size, 0) + (adsF.q ? 1 : 0); }

function adsFiltersHTML() {
  const gag = k => { const d = AD_GAGS.find(x => x.k === k); return d ? `${d.e} ${d.t}` : k; };
  return `${adChipGroup("types", "Tipo de anuncio", t => AD_TYPES[t] || t)}
    ${adChipGroup("genres", "Género", x => x)}
    ${adChipGroup("tags", "Tags", x => x, 24)}
    ${adChipGroup("plats", "Plataforma", x => x)}
    ${adChipGroup("gags", "Contadores", gag)}
    ${adActiveCount() ? `<button class="fclear" data-clear="1">✕ Limpiar filtros</button>` : ""}`;
}

function adsGagsHTML() {
  const total = ADS.length;
  return AD_GAGS.map(g => {
    const n = ADS.filter(a => a.gags && a.gags[g.k]).length;
    return `<button class="gag ${adsF.gags.has(g.k) ? "on" : ""}" data-g="gags" data-v="${g.k}">
      <span class="gag-e">${g.e}</span><span class="gag-n">${n}</span><span class="gag-t">${g.t}</span>
      <span class="gag-of">de ${total}</span></button>`;
  }).join("");
}

function adsSummaryHTML() {
  const games = ADS.filter(a => a.type !== "no_juego");
  const fresh = games.filter(a => !(a.gags && a.gags.secuela)).length;
  const reveals = ADS.filter(a => a.type === "nuevo_anuncio").length;
  const out = ADS.filter(a => a.type === "lanzamiento_sorpresa").length;
  return `<b>${ADS.length}</b> anuncios · <b>${reveals}</b> revelaciones · ${out ? `<b>${out}</b> salieron en el momento · ` : ""}💡 ideas nuevas: <b>${fresh}</b> de ${games.length}`;
}

function adCardHTML(a) {
  const meta1 = [a.developer, a.publisher && a.publisher !== a.developer ? a.publisher : null].filter(Boolean).map(esc).join(" / ");
  const plats = (a.platforms || []).map(esc).join(", ");
  const gagLines = AD_GAGS.filter(g => a.gags && a.gags[g.k])
    .map(g => `<li><span>${g.e}</span>${esc(a.gags[g.k])}</li>`).join("");
  const chips = [...(a.genres || []).map(x => adChip("genres", x, x)), ...(a.tags || []).map(x => adChip("tags", x, x))].join("");
  const trailer = /^https:\/\//.test(a.trailer || "") ? `<a class="ad-trailer" href="${esc(a.trailer)}" target="_blank" rel="noopener">▶ Tráiler</a>` : "";
  return `<article class="ad"><div class="ad-top"><span class="ad-type t-${esc(a.type)}">${esc(AD_TYPES[a.type] || a.type || "")}</span>
      <span class="ad-gags">${AD_GAGS.filter(g => a.gags && a.gags[g.k]).map(g => g.e).join("")}</span></div>
    <h3>${esc(a.title)}</h3>
    <div class="ad-meta">${meta1 || "Estudio sin confirmar"}${a.country ? ` · ${esc(a.country)}` : ""}</div>
    <div class="ad-meta">📅 ${esc(a.release || "Sin fecha")}${plats ? ` · ${plats}` : ""}</div>
    ${a.desc ? `<p class="ad-desc">${esc(a.desc)}</p>` : ""}
    ${chips ? `<div class="fchips">${chips}</div>` : ""}
    ${gagLines ? `<ul class="ad-why">${gagLines}</ul>` : ""}
    ${trailer}</article>`;
}

function adSorted(list) {
  const by = {
    order: (a, b) => (a.order ?? 999) - (b.order ?? 999) || a.title.localeCompare(b.title),
    az: (a, b) => a.title.localeCompare(b.title),
    year: (a, b) => (a.year ?? 9999) - (b.year ?? 9999) || a.title.localeCompare(b.title),
  }[adsF.sort];
  return [...list].sort(by);
}

function adsShellHTML() {
  return `<div class="ads">
    <div class="ads-sum" id="adsSum"></div>
    <div class="gags" id="adsGags"></div>
    <div class="ads-search"><span class="ads-search-i">🔎</span>
      <input id="adsQ" class="ads-q" type="search" enterkeyhint="search" placeholder="Buscar juego, estudio, tag, contador…" value="${esc(adsF.q)}">
      <button class="ads-search-x" id="adsQx" aria-label="Borrar búsqueda" ${adsF.q ? "" : "hidden"}>✕</button></div>
    <div class="ads-bar"><button class="ads-ftoggle" id="adsToggle"></button><span id="adsCount"></span>
      <select id="adsSort"><option value="order">Orden de la gala</option><option value="year">Fecha de salida</option><option value="az">A–Z</option></select></div>
    <div class="ads-layout">
      <aside class="ads-side ${adsF.panel ? "open" : ""}" id="adsSide">
        <div id="adsFilters"></div>
      </aside>
      <section class="ads-main">
        <div class="ad-grid" id="adsList"></div>
      </section>
    </div></div>`;
}

function adsUpdate() {
  const list = adSorted(ADS.filter(a => adPass(a)));
  const n = adActiveCount();
  document.getElementById("adsSum").innerHTML = adsSummaryHTML();
  document.getElementById("adsGags").innerHTML = adsGagsHTML();
  document.getElementById("adsFilters").innerHTML = adsFiltersHTML();
  document.getElementById("adsToggle").innerHTML = `⚙️ Filtros${n ? ` <b>${n}</b>` : ""}`;
  document.getElementById("adsCount").textContent = list.length === ADS.length ? `${ADS.length} anuncios` : `${list.length} de ${ADS.length}`;
  document.getElementById("adsList").innerHTML = list.map(adCardHTML).join("")
    || `<div class="empty-tab">Nada con esos filtros 🤷<br><button class="fclear" data-clear="1">Limpiar filtros</button></div>`;
}

function adsMount(data) {
  ADS = data || [];
  const root = document.querySelector(".ads");
  document.getElementById("adsSort").value = adsF.sort;
  adsUpdate();
  root.addEventListener("click", e => {
    const b = e.target.closest("[data-g],[data-clear],[data-more],#adsToggle");
    if (!b) return;
    if (b.id === "adsToggle") { adsF.panel = !adsF.panel; document.getElementById("adsSide").classList.toggle("open", adsF.panel); return; }
    if (b.dataset.more) adsF.more = true;
    else if (b.dataset.clear) { AD_GROUPS.forEach(g => adsF[g].clear()); adsF.q = ""; document.getElementById("adsQ").value = ""; document.getElementById("adsQx").hidden = true; }
    else { const s = adsF[b.dataset.g]; s.has(b.dataset.v) ? s.delete(b.dataset.v) : s.add(b.dataset.v); }
    adsUpdate();
  });
  const q = document.getElementById("adsQ"), qx = document.getElementById("adsQx");
  q.addEventListener("input", () => { adsF.q = q.value.trim(); qx.hidden = !q.value; adsUpdate(); });
  q.addEventListener("keydown", e => { if (e.key === "Enter") q.blur(); });
  qx.addEventListener("click", () => { q.value = ""; adsF.q = ""; qx.hidden = true; adsUpdate(); q.focus(); });
  document.getElementById("adsSort").addEventListener("change", e => { adsF.sort = e.target.value; adsUpdate(); });
}
