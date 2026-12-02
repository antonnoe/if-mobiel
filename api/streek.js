// Tussenlaag voor "Te doen in de buurt" en "In je streek" (Vercel-functie, zelfde adres als de app, dus geen CORS).
// Waarom: de sleutel van DATAtourisme mag nooit in de browser staan. Hij komt uit de Vercel-omgevingsvariabele DATATOURISME_API_KEY en wordt
// alleen als header (X-API-Key) naar de bron gestuurd, nooit teruggegeven of gelogd. Zonder sleutel antwoordt de functie 503 {fout:"uit"}.
// Veiligheid: geen vrije URL; alleen GET met vaste parameters (lat, lon, r, dagen of dep, dagen), streng gevalideerd in streek-lib.js.
// Coordinaten worden op 2 decimalen afgerond (gedeelde cache, minder precies dan een adres). Er wordt niets opgeslagen.
// Limieten van de bron: 1000 aanvragen per uur, page_size hoogstens 100, de volgorde kan per pagina wisselen: daarom alle pagina's tot een plafond.
const S = require("../streek-lib.js");

const UA = "Infopoche/1.0 (+https://infopoche.fr)";
const BUDGET = 8500;     // totale tijd per aanvraag, ruim binnen de 10 seconden van Vercel
const POGING = 4000;     // maximale tijd per poging
const POGINGEN = 3;      // per pagina en variant, bij een tijdelijke fout (netwerk, 5xx, 429)
const MAX_PAGINA = 10;   // plafond: 1000 evenementen per aanvraag (met Cultuur had dep 24 acht pagina's; bij meer dan het plafond is onvolledig waar)
const CACHE = "public, max-age=1800, s-maxage=21600, stale-while-revalidate=604800";
const GEEN_CACHE = "no-store";

function maak(haal, omgeving) {
  const sleutel = () => (omgeving && omgeving.DATATOURISME_API_KEY ? String(omgeving.DATATOURISME_API_KEY).trim() : "");

  // Eén pagina ophalen; bij een 400 of 422 wijst de aanroeper de volgende variant aan, bij een tijdelijke fout probeert dit opnieuw.
  async function pagina(url, deadline) {
    let laatste = null;
    for (let i = 0; i < POGINGEN; i++) {
      const rest = deadline - Date.now();
      if (rest < 500) break;
      const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), Math.min(POGING, rest));
      try {
        const r = await haal(url, { headers: { "X-API-Key": sleutel(), "User-Agent": UA, "Accept": "application/json" }, signal: ctl.signal });
        if (r.status === 400 || r.status === 422) return { variant: true, status: r.status };
        if (r.status === 401 || r.status === 403) return { fatal: true, status: r.status };
        if (!r.ok) throw new Error("status " + r.status);
        const j = await r.json();
        if (!j || !Array.isArray(j.objects)) throw new Error("vorm");
        return { ok: true, json: j };
      } catch (e) { laatste = e; }
      finally { clearTimeout(t); }
      if (i < POGINGEN - 1) await new Promise(k => setTimeout(k, 300));
    }
    return { fout: laatste ? String(laatste.message || laatste) : "tijd op" };
  }

  async function haalAlles(v, ven, deadline) {
    const varianten = 3;
    let eerste = null, gekozen = -1;
    for (let k = 0; k < varianten; k++) {
      const r = await pagina(S.upstreamUrls(v, ven, 1)[k], deadline);
      if (r.ok) { eerste = r.json; gekozen = k; break; }
      if (r.variant) continue; // het formaat van de aanvraag werd geweigerd: een eenvoudiger variant
      throw new Error(r.fatal ? "sleutel " + r.status : r.fout || "bron");
    }
    if (!eerste) throw new Error("geen variant");
    let objecten = eerste.objects.slice();
    const meta = eerste.meta || {};
    const totaal = Math.max(1, parseInt(meta.total_pages, 10) || 1);
    const tot = Math.min(totaal, MAX_PAGINA);
    let onvolledig = totaal > MAX_PAGINA;
    if (tot > 1) {
      const rest = await Promise.all(Array.from({ length: tot - 1 }, (_, i) => pagina(S.upstreamUrls(v, ven, i + 2)[gekozen], deadline)));
      rest.forEach(r => { if (r.ok) objecten = objecten.concat(r.json.objects); else onvolledig = true; });
    }
    return { objecten, onvolledig, paginas: tot, totaalPaginas: totaal };
  }

  return async function handler(req, res) {
    const stuur = (status, body, cache) => {
      res.statusCode = status;
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      res.setHeader("Cache-Control", cache || GEEN_CACHE);
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.end(JSON.stringify(body));
    };
    if (req.method !== "GET") { res.setHeader("Allow", "GET"); return stuur(405, { fout: "alleen GET" }); }
    if (!sleutel()) return stuur(503, { fout: "uit" });
    let p;
    try { p = Object.fromEntries(new URL(req.url, "https://x.invalid").searchParams); } catch (e) { return stuur(400, { fout: "ongeldige aanvraag" }); }
    const v = S.valideer(p);
    if (!v) return stuur(400, { fout: "ongeldige parameters" });
    const nu = new Date(), ven = S.venster(S.vandaagParijs(nu), v.dagen);
    try {
      const uit = await haalAlles(v, ven, Date.now() + BUDGET);
      const items = S.maakItems(uit.objecten, ven, v.modus);
      return stuur(200, { bijgewerkt: nu.toISOString(), onvolledig: uit.onvolledig, paginas: uit.paginas, totaalPaginas: uit.totaalPaginas, aantalBron: uit.objecten.length, items }, CACHE);
    } catch (e) {
      // Alleen de soort fout in het logboek (nooit een sleutel of een URL): handig als de sleutel verloopt of het formaat verandert.
      try { console.error("streek: bron niet beschikbaar", String(e && e.message || e).replace(/[^\w :.-]/g, "").slice(0, 80)); } catch (x) {}
      return stuur(502, { fout: "bron niet beschikbaar" });
    }
  };
}

module.exports = maak(globalThis.fetch, process.env);
module.exports.maak = maak;
