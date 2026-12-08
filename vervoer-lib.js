// Lift en transport (vervoershub), pure logica. window.IfVervoer, ook require() in de tests.
// Bron en regels volgen script.js van antonnoe/vervoersgroep: lijst en plaatsen lopen via het doorgeefluik
// https://vervoersgroep.vercel.app/api/ritten. Alle tekst blijft tekst en wordt nooit als HTML gezet.
(function (root) {
  "use strict";
  var API = "https://vervoersgroep.vercel.app/api/ritten";
  var DAGEN_NA = 3;          // een oproep blijft zichtbaar tot 3 dagen na de vertrekdatum
  var LANG = 300;            // details langer dan dit zijn ingeklapt
  var CACHE_SLEUTEL = "ifm_vervoer_lijst";
  var TIMEOUT_MS = 50000;    // Google kan tot 45 s nodig hebben
  var MAX = { naam: 80, plaats: 80, details: 1500, email: 160 };
  var TYPES = [
    { id: "vraag_lift", kop: "Lift gevraagd", keuze: "Een lift vragen", leeg: "Er staan nu geen liftvragen." },
    { id: "aanbod_lift", kop: "Lift aangeboden", keuze: "Een lift aanbieden", leeg: "Er staan nu geen liften aangeboden." },
    { id: "vraag_transport", kop: "Transport gevraagd", keuze: "Transport vragen", leeg: "Er staat nu geen transport gevraagd." },
    { id: "aanbod_transport", kop: "Transport aangeboden", keuze: "Transport aanbieden", leeg: "Er staat nu geen transport aangeboden." }
  ];
  var HOE = [
    "Zoek je een lift of vervoer voor spullen? Kijk hieronder of iemand dezelfde route rijdt.",
    "Rij je zelf en heb je plek over? Zet een aanbod neer.",
    "Staat er niets bij? Plaats een oproep met de knop hieronder.",
    "Reageer per e-mail met de oproeper, de afspraken maken jullie zelf."
  ];
  var VASTE_REGEL = "Je oproep verdwijnt 3 dagen na de vertrekdatum en is daarna niet te wijzigen. Gratis, geen account nodig.";
  var CONTROLE = "Controleer je oproep: wijzigen kan niet meer.";
  var MAANDEN = ["januari", "februari", "maart", "april", "mei", "juni", "juli", "augustus", "september", "oktober", "november", "december"];
  var DAGNAMEN = ["zondag", "maandag", "dinsdag", "woensdag", "donderdag", "vrijdag", "zaterdag"];

  function tekst(v) { return v === null || v === undefined ? "" : String(v).replace(/\r\n?/g, "\n"); }
  function schoon(v) { return tekst(v).replace(/[–—]/g, ",").trim(); }
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function ymdVan(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
  // Dagnummer van een JJJJ-MM-DD (UTC, dus zonder zomertijd-gedoe).
  function dagNr(ymd) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd || "");
    if (!m) return null;
    var t = Date.UTC(+m[1], +m[2] - 1, +m[3]);
    var d = new Date(t);
    if (d.getUTCMonth() !== +m[2] - 1) return null; // 31 februari bestaat niet
    return Math.round(t / 86400000);
  }
  // Vertrekdatum uit de bron: "2026-12-10", "2026-12-10T00:00:00.000Z" of een datumtekst. Geeft JJJJ-MM-DD of "".
  function normDatum(v) {
    var s = tekst(v).trim();
    if (!s) return "";
    var m = /^(\d{4}-\d{2}-\d{2})(?:$|[T ])/.exec(s);
    if (m) return dagNr(m[1]) === null ? "" : m[1];
    var d = new Date(s);
    if (isNaN(d.getTime())) return "";
    return ymdVan(d);
  }
  function nu0(nu) { return nu instanceof Date ? nu : new Date(); }
  function vandaagYmd(nu) { return ymdVan(nu0(nu)); }

  // Valideert het antwoord van het doorgeefluik en maakt er nette items van (alleen tekst).
  function lees(antwoord) {
    if (!antwoord || antwoord.status !== "success" || !Array.isArray(antwoord.data)) return null;
    var uit = [];
    antwoord.data.forEach(function (r) {
      if (!r || typeof r !== "object") return;
      uit.push({
        id: tekst(r.id), type: tekst(r.type), naam: schoon(r.naam_oproeper), van: schoon(r.van_plaats), naar: schoon(r.naar_plaats),
        datum: normDatum(r.vertrekdatum), details: tekst(r.details).replace(/[–—]/g, ",").trim(), email: tekst(r.contact_info).trim(),
        gemaakt: tekst(r.created_at)
      });
    });
    return uit;
  }
  // Zelfde regel als script.js: alleen oproepen met een vertrekdatum, tot 3 dagen daarna; nieuwste (created_at) eerst.
  function filterEnSorteer(items, nu) {
    var vandaag = dagNr(vandaagYmd(nu));
    var tijd = function (x) { var t = Date.parse(x.gemaakt); return isNaN(t) ? 0 : t; };
    return (items || []).filter(function (r) {
      var d = dagNr(r.datum);
      return d !== null && vandaag - d <= DAGEN_NA;
    }).map(function (r, i) { return { r: r, i: i }; }).sort(function (a, b) {
      return (tijd(b.r) - tijd(a.r)) || (a.i - b.i);
    }).map(function (x) { return x.r; });
  }
  function groepeer(items) {
    return TYPES.map(function (t) {
      var lijst = (items || []).filter(function (r) { return r.type === t.id; });
      return { id: t.id, kop: t.kop, leeg: t.leeg, aantal: lijst.length, items: lijst };
    });
  }
  function datumWoorden(ymd) {
    var n = dagNr(ymd);
    if (n === null) return "";
    var d = new Date(n * 86400000);
    return DAGNAMEN[d.getUTCDay()] + " " + d.getUTCDate() + " " + MAANDEN[d.getUTCMonth()] + " " + d.getUTCFullYear();
  }
  function emailOk(s) {
    s = tekst(s).trim();
    return s.length <= MAX.email && /^[^\s@<>"',;:()\[\]\\]+@[^\s@<>"',;:()\[\]\\]+\.[A-Za-z]{2,}$/.test(s);
  }
  function mailto(s) { return emailOk(s) ? "mailto:" + tekst(s).trim() : ""; }
  // Lange details: korte tekst op een woordgrens met beletselteken en de volledige tekst voor "Lees meer".
  function knip(details) {
    var t = tekst(details).trim();
    if (t.length <= LANG) return { kort: t, lang: t, ingeklapt: false };
    var k = t.slice(0, LANG), sp = Math.max(k.lastIndexOf(" "), k.lastIndexOf("\n"));
    if (sp > LANG * 0.6) k = k.slice(0, sp);
    return { kort: k.replace(/[\s,.;:]+$/, "") + "...", lang: t, ingeklapt: true };
  }
  function routeRegel(r) { return (r.van || "?") + " → " + (r.naar || "?"); }

  var LEEG_FORM = { type: "", naam: "", van: "", naar: "", datum: "", details: "", email: "" };
  // Geeft {veld: melding}; leeg object betekent geldig.
  function valideer(f, nu) {
    f = f || {};
    var fout = {}, vandaag = vandaagYmd(nu);
    if (!TYPES.some(function (t) { return t.id === f.type; })) fout.type = "Kies wat je wilt plaatsen.";
    if (!tekst(f.naam).trim()) fout.naam = "Vul je naam in."; else if (tekst(f.naam).trim().length > MAX.naam) fout.naam = "Je naam is te lang.";
    if (!tekst(f.van).trim()) fout.van = "Vul in waar je vertrekt."; else if (tekst(f.van).trim().length > MAX.plaats) fout.van = "Deze plaatsnaam is te lang.";
    if (!tekst(f.naar).trim()) fout.naar = "Vul in waar je naartoe gaat."; else if (tekst(f.naar).trim().length > MAX.plaats) fout.naar = "Deze plaatsnaam is te lang.";
    var d = dagNr(tekst(f.datum).trim());
    if (d === null) fout.datum = "Kies een vertrekdatum.";
    else if (d < dagNr(vandaag)) fout.datum = "De vertrekdatum mag niet in het verleden liggen.";
    if (!tekst(f.details).trim()) fout.details = "Vul de details in."; else if (tekst(f.details).trim().length > MAX.details) fout.details = "De details zijn te lang (hooguit " + MAX.details + " tekens).";
    if (!emailOk(f.email)) fout.email = "Vul een geldig e-mailadres in.";
    return fout;
  }
  // Body voor de POST, met dezelfde velden als het formulier op de bronsite plus id, created_at, edit_token en action.
  // Geen Content-Type-header meesturen (dan geen preflight): fetch maakt er zelf text/plain van.
  function bouwBody(f, nu, uuid) {
    var n = nu0(nu);
    return JSON.stringify({
      type: f.type, naam_oproeper: tekst(f.naam).trim(), van_plaats: tekst(f.van).trim(), naar_plaats: tekst(f.naar).trim(),
      vertrekdatum: tekst(f.datum).trim(), details: tekst(f.details).trim(), contact_info: tekst(f.email).trim(),
      id: String(n.getTime()), created_at: n.toISOString(), edit_token: uuid, action: "insert"
    });
  }
  function leesUrl(nu, vers) { return API + "?timestamp=" + nu0(nu).getTime() + (vers ? "&verse=1" : ""); }

  // Laatste goede lijst bewaren en teruglezen. Alles in try/catch: opslag kan geweigerd of vol zijn.
  function bewaar(opslag, items, nu) {
    try { opslag.setItem(CACHE_SLEUTEL, JSON.stringify({ t: nu0(nu).toISOString(), items: items })); return true; } catch (e) { return false; }
  }
  function leesCache(opslag) {
    try {
      var o = JSON.parse(opslag.getItem(CACHE_SLEUTEL) || "null");
      if (!o || !Array.isArray(o.items)) return null;
      var items = lees({ status: "success", data: o.items.map(function (r) {
        return { id: r.id, type: r.type, naam_oproeper: r.naam, van_plaats: r.van, naar_plaats: r.naar, vertrekdatum: r.datum, details: r.details, contact_info: r.email, created_at: r.gemaakt };
      }) });
      return items ? { t: tekst(o.t), items: items } : null;
    } catch (e) { return null; }
  }
  function laatstGeladen(t) {
    var d = new Date(t);
    if (isNaN(d.getTime())) return "";
    return "Laatst geladen op " + d.getDate() + " " + MAANDEN[d.getMonth()] + " " + d.getFullYear() + " om " + pad(d.getHours()) + ":" + pad(d.getMinutes()) + ".";
  }

  var api = {
    API: API, DAGEN_NA: DAGEN_NA, LANG: LANG, CACHE_SLEUTEL: CACHE_SLEUTEL, TIMEOUT_MS: TIMEOUT_MS, MAX: MAX, TYPES: TYPES, HOE: HOE,
    VASTE_REGEL: VASTE_REGEL, CONTROLE: CONTROLE, LEEG_FORM: LEEG_FORM,
    lees: lees, filterEnSorteer: filterEnSorteer, groepeer: groepeer, datumWoorden: datumWoorden, emailOk: emailOk, mailto: mailto,
    knip: knip, routeRegel: routeRegel, valideer: valideer, bouwBody: bouwBody, leesUrl: leesUrl, bewaar: bewaar, leesCache: leesCache,
    laatstGeladen: laatstGeladen, normDatum: normDatum, dagNr: dagNr
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.IfVervoer = api;
})(typeof window !== "undefined" ? window : globalThis);
