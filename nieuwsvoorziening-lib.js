// Berichten van nieuws.infofrankrijk.com (Nieuwsvoorziening) in de Nieuws-tab van Infopoche. Alleen lezen,
// anoniem (geen cookies, geen sleutels, geen eigen headers). Werkt in de browser (window.IfNv) en in node.
// De bestaande stroom via nlfr-menu (nieuws-lib.js) blijft ongemoeid; dit is een aanvulling.
//
// Vorm van de openbare API (gelezen in Nieuwsvoorziening, app/api/nieuws en lib/motor/api.ts):
//   GET /api/nieuws?limiet=1..100[&categorie=<naam>][&peil=1]
//   -> { aantal, berichten: [{ id, kop, samenvatting, categorie, gepubliceerdOp (ISO), beeldUrl, beeldCredit,
//        bronnen: [{ naam, kop, datum, url }], peil: { raakt: [{ id, ... }] } }] }
//   Fout: { fout: "..." } met status 400, 502 of 503.
(function (root, fabriek) {
  if (typeof module === "object" && module.exports) module.exports = fabriek();
  else root.IfNv = fabriek();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var BASIS = "https://nieuws.infofrankrijk.com";
  var TIJDSLIMIET_MS = 8000;
  var MAX_ALLES = 30;
  var MAX_PEIL = 100;
  var MAX_KAARTEN_ALLES = 3;
  var MAX_KAARTEN_PEIL = 20;
  var KANALEN = ["actueel", "nieuwsbrief", "infopoche", "zijbalk", "infofrankrijk"];
  var CATEGORIEEN = ["algemeen", "politiek", "economie en ondernemen", "reizen en verkeer", "natuur en rampen", "toerisme en evenementen", "merkwaardig"];

  // Eén URL-bouwer: een onbekende categorie wordt genegeerd (nooit een vrije waarde in de aanvraag).
  function apiUrl(o) {
    o = o || {};
    var q = ["limiet=" + (o.peil ? MAX_PEIL : MAX_ALLES)];
    var c = String(o.categorie || "").trim().toLowerCase().replace(/-/g, " ");
    if (CATEGORIEEN.indexOf(c) >= 0) q.push("categorie=" + encodeURIComponent(c));
    if (o.peil) q.push("peil=1");
    var k = String(o.kanaal || "").trim().toLowerCase();
    if (KANALEN.indexOf(k) >= 0) q.push("kanaal=" + k);
    return BASIS + "/api/nieuws?" + q.join("&");
  }

  function veiligId(id) {
    var s = String(id == null ? "" : id).trim();
    return /^[A-Za-z0-9_-]{1,80}$/.test(s) ? s : "";
  }
  function berichtUrl(id) {
    var s = veiligId(id);
    return s ? BASIS + "/bericht/" + s : "";
  }
  function httpsUrl(u) {
    try { var x = new URL(String(u || "").trim()); return x.protocol === "https:" ? x.href : ""; } catch (e) { return ""; }
  }
  // Lange streepjes uit externe tekst worden komma's (zoals bij de kalender).
  function schoon(t) { return String(t == null ? "" : t).replace(/\s+[—–]\s+/g, ", ").replace(/\s+/g, " ").trim(); }
  function sleutel(t) {
    return String(t || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
  }
  function ink(t, n) { t = String(t || ""); return t.length <= n ? t : t.slice(0, n).replace(/\s+\S*$/, "") + "…"; }

  // Het veld signaal (komt later in de API): een tekst of een object met waarde of soort; alles anders is leeg.
  function signaalWaarde(s) {
    if (s && typeof s === "object") s = s.waarde != null ? s.waarde : s.soort;
    return typeof s === "string" ? s.trim().toLowerCase() : "";
  }

  // Het antwoord naar kaartitems. null = onbruikbare vorm (dan de terugvalmelding); [] = geldig, maar leeg.
  // Een bericht zonder geldig id of zonder kop valt af; de rest blijft staan.
  function lees(d) {
    if (!d || typeof d !== "object" || !Array.isArray(d.berichten)) return null;
    var uit = [];
    d.berichten.forEach(function (b) {
      if (!b || typeof b !== "object") return;
      var id = veiligId(b.id), titel = schoon(b.kop);
      if (!id || !titel) return;
      var bronUrls = [];
      (Array.isArray(b.bronnen) ? b.bronnen : []).forEach(function (x) { var u = x && httpsUrl(x.url); if (u) bronUrls.push(u); });
      var raakt = b.peil && Array.isArray(b.peil.raakt) ? b.peil.raakt.length : 0;
      var t = Date.parse(b.gepubliceerdOp);
      uit.push({
        id: id, titel: titel, tekst: ink(schoon(b.samenvatting), 320), categorie: schoon(b.categorie),
        datum: isFinite(t) ? new Date(t).toISOString() : "", url: berichtUrl(id), bronUrls: bronUrls,
        portemonnee: raakt > 0 || b.portemonnee === true,
        signaal: signaalWaarde(b.signaal)
      });
    });
    uit.sort(function (a, b) { return (Date.parse(b.datum) || 0) - (Date.parse(a.datum) || 0); });
    return uit;
  }

  // Veiligheidsnet voor de keuze "Raakt je portemonnee": ook als de API de parameter negeert,
  // blijven alleen berichten over die PEIL raken (of als portemonnee zijn gemarkeerd) staan.
  function alleenPortemonnee(items) { return (items || []).filter(function (i) { return i.portemonnee; }); }

  // Een bericht dat al in de oude stroom staat, valt hier weg. Gelijk = dezelfde kop (zonder hoofdletters,
  // accenten en leestekens), of een url van de oude stroom is de berichtlink of een van de bron-urls.
  // `oud` = items van nieuws-lib.js (titel, url).
  function ontdubbel(items, oud) {
    var titels = {}, urls = {};
    (oud || []).forEach(function (o) {
      if (!o) return;
      var k = sleutel(o.titel); if (k) titels[k] = true;
      var u = httpsUrl(o.url); if (u) urls[u.replace(/\/$/, "")] = true;
    });
    return (items || []).filter(function (i) {
      if (titels[sleutel(i.titel)]) return false;
      var eigen = [i.url].concat(i.bronUrls || []);
      return !eigen.some(function (u) { return u && urls[u.replace(/\/$/, "")]; });
    });
  }

  // Ophalen met time-out en zonder cookies of eigen headers. Geeft een belofte met de items, of een afwijzing.
  // `haal` is fetch (in tests een nepfunctie). De afwijzing heeft altijd een gewone reden, nooit een technisch bericht voor de lezer.
  function laad(haal, o) {
    if (typeof haal !== "function") return Promise.reject(new Error("geen netwerk"));
    var ctl = null, timer = null;
    try { ctl = new AbortController(); timer = setTimeout(function () { ctl.abort(); }, TIJDSLIMIET_MS); } catch (e) { ctl = null; }
    var opt = { credentials: "omit" };
    if (ctl) opt.signal = ctl.signal;
    var klaar = function () { if (timer) clearTimeout(timer); };
    return Promise.resolve().then(function () { return haal(apiUrl(o), opt); })
      .then(function (r) { if (!r || !r.ok) throw new Error("status"); return r.json(); })
      .then(function (d) {
        var items = lees(d);
        if (items === null) throw new Error("vorm");
        return o && o.peil ? alleenPortemonnee(items) : items;
      })
      .then(function (items) { klaar(); return items; }, function (e) { klaar(); throw e; });
  }

  var MELDING_UIT = "De nieuwste berichten van nieuws.infofrankrijk.com zijn nu niet te laden. Het nieuws hieronder blijft gewoon beschikbaar.";
  var MELDING_PEIL_UIT = "Berichten die je portemonnee raken zijn nu niet te laden. Probeer het zo nog eens; het andere nieuws blijft gewoon beschikbaar.";
  var MELDING_PEIL_LEEG = "Er is nu geen nieuws dat direct je portemonnee raakt.";


  // ---- De Nieuws-tab (28-11-2026): Nieuwsvoorziening is de hoofdbron ---------------------------------------
  // Drie aanvragen, alle anoniem: de lijst (pers, kanaal infopoche), één bericht met tekst en de overheidsstroom.
  var NIEUWS_LIMIET = 40, OVERHEID_LIMIET = 40;
  var PEIL_URL = "https://communitiesabroad.com/peil";
  var TRACKING = /^(xtor|egn-publisher|egn-name|utm_.*)$/i;

  function nieuwsUrl() { return BASIS + "/api/nieuws?kanaal=infopoche&limiet=" + NIEUWS_LIMIET; }
  function detailUrl(id) { var s = veiligId(id); return s ? BASIS + "/api/nieuws/" + s : ""; }
  function overheidUrl() { return BASIS + "/api/overheid?limiet=" + OVERHEID_LIMIET; }

  // Onderschrift onder een beeld. Eigen illustratie: "<naam> · illustratie Communities Abroad".
  // Unsplash (verplichte vermelding): "Foto: <fotograaf> via Unsplash", met de links als de API ze geeft.
  function beeldVan(b) {
    var src = httpsUrl(b && b.beeldUrl) || httpsUrl(b && b.beeldPng);
    if (!src) return null;
    var c = b.beeldCredit && typeof b.beeldCredit === "object" ? b.beeldCredit : {};
    var foto = /unsplash/i.test(String(c.bron || ""));
    var naam = schoon(c.naam);
    var maker = schoon(c.maker);
    return {
      src: src, png: httpsUrl(b.beeldPng) || "", foto: foto,
      tekst: foto ? "Foto: " + (maker || "onbekend") + " via Unsplash" : (naam ? naam + " \u00b7 illustratie Communities Abroad" : "Illustratie Communities Abroad"),
      makerUrl: foto ? httpsUrl(c.makerUrl) : "", bronUrl: foto ? httpsUrl(c.bronUrl) : ""
    };
  }

  // PEIL-koppelingen: alleen groene (de API geeft er alleen groene; een koppeling met een andere zekerheid telt hier niet).
  function peilVan(b) {
    var r = b && b.peil && Array.isArray(b.peil.raakt) ? b.peil.raakt : [];
    var uit = [];
    r.forEach(function (p) {
      if (!p || typeof p !== "object") return;
      if (p.zekerheid != null && p.zekerheid !== "groen") return;
      var naam = schoon(p.naam), id = /^[A-Za-z0-9._-]{1,120}$/.test(String(p.id || "")) ? String(p.id) : "";
      if (id && naam) uit.push({ id: id, naam: naam });
    });
    return uit;
  }

  function maakNieuwsItem(b) {
    if (!b || typeof b !== "object") return null;
    var id = veiligId(b.id), titel = schoon(b.kop);
    if (!id || !titel) return null;
    var bronnen = [];
    (Array.isArray(b.bronnen) ? b.bronnen : []).forEach(function (x) {
      var u = x && httpsUrl(x.url);
      if (!u) return;
      var t = Date.parse(x.datum);
      bronnen.push({ naam: schoon(x.naam) || "Bron", kop: schoon(x.origineleKop != null ? x.origineleKop : x.kop), datum: isFinite(t) ? new Date(t).toISOString() : "", url: u });
    });
    var t = Date.parse(b.gepubliceerdOp);
    var peil = peilVan(b);
    return {
      id: id, titel: titel, tekst: schoon(b.samenvatting), categorie: schoon(b.categorie),
      datum: isFinite(t) ? new Date(t).toISOString() : "", beeld: beeldVan(b), bronnen: bronnen, peil: peil,
      portemonnee: b.portemonnee === true || peil.length > 0
    };
  }
  // De lijst: nieuwste eerst; null = onbruikbare vorm (dan de foutmelding), [] = geldig maar leeg.
  function leesNieuws(d) {
    if (!d || typeof d !== "object" || !Array.isArray(d.berichten)) return null;
    var uit = [];
    d.berichten.forEach(function (b) { var i = maakNieuwsItem(b); if (i) uit.push(i); });
    uit.sort(function (a, b) { return (Date.parse(b.datum) || 0) - (Date.parse(a.datum) || 0); });
    return uit;
  }
  // Eén bericht met de volledige tekst als alinea's (witregel = nieuwe alinea).
  function leesDetail(d) {
    var i = maakNieuwsItem(d);
    if (!i) return null;
    var alineas = String(d.tekst == null ? "" : d.tekst).split(/\n\s*\n/).map(schoon).filter(Boolean);
    i.alineas = alineas;
    return i;
  }
  function schoneOverheidUrl(u) {
    var h = httpsUrl(u);
    if (!h) return "";
    try {
      var x = new URL(h);
      Array.from(x.searchParams.keys()).forEach(function (k) { if (TRACKING.test(k)) x.searchParams.delete(k); });
      return x.href;
    } catch (e) { return h; }
  }
  // De overheidsstroom: titel en een https-link zijn verplicht, de rest is aanvulling.
  function leesOverheid(d) {
    if (!d || typeof d !== "object" || !Array.isArray(d.items)) return null;
    var uit = [];
    d.items.forEach(function (x) {
      if (!x || typeof x !== "object") return;
      var titel = schoon(x.titel), url = schoneOverheidUrl(x.url);
      if (!titel || !url) return;
      var t = Date.parse(x.datum);
      uit.push({ titel: titel, tekst: ink(schoon(x.samenvatting), 320), thema: schoon(x.thema), themaNaam: schoon(x.themaNaam), bron: schoon(x.bron), datum: isFinite(t) ? new Date(t).toISOString() : "", url: url });
    });
    uit.sort(function (a, b) { return (Date.parse(b.datum) || 0) - (Date.parse(a.datum) || 0); });
    return uit;
  }
  // Gedeelde ophaalroutine: anoniem, met time-out; elke fout wordt een afwijzing (nooit een half antwoord).
  function haalJson(haal, url, lezer) {
    if (typeof haal !== "function" || !url) return Promise.reject(new Error("geen netwerk"));
    var ctl = null, timer = null;
    try { ctl = new AbortController(); timer = setTimeout(function () { ctl.abort(); }, TIJDSLIMIET_MS); } catch (e) { ctl = null; }
    var opt = { credentials: "omit" };
    if (ctl) opt.signal = ctl.signal;
    var klaar = function () { if (timer) clearTimeout(timer); };
    return Promise.resolve().then(function () { return haal(url, opt); })
      .then(function (r) { if (!r || !r.ok) throw new Error("status"); return r.json(); })
      .then(function (d) { var uit = lezer(d); if (uit === null) throw new Error("vorm"); return uit; })
      .then(function (uit) { klaar(); return uit; }, function (e) { klaar(); throw e; });
  }
  function laadNieuws(haal) { return haalJson(haal, nieuwsUrl(), leesNieuws); }
  function laadDetail(haal, id) { return haalJson(haal, detailUrl(id), leesDetail); }
  function laadOverheid(haal) { return haalJson(haal, overheidUrl(), leesOverheid); }
  // De Nieuws-tab filtert zelf op portemonnee (een groene PEIL-koppeling of de vlag van de API).
  function portemonneeLijst(items) { return (items || []).filter(function (i) { return i.portemonnee; }); }

  var MELDING_NIEUWS_UIT = "Het nieuws is nu niet te laden. Probeer het zo nog eens.";
  var MELDING_OVERHEID_UIT = "De berichten van de overheid zijn nu niet te laden. Probeer het zo nog eens.";
  var MELDING_TEKST_UIT = "De tekst kon niet worden geladen.";
  var ALLES_URL = BASIS;

  return {
    NIEUWS_LIMIET: NIEUWS_LIMIET, OVERHEID_LIMIET: OVERHEID_LIMIET, PEIL_URL: PEIL_URL, ALLES_URL: ALLES_URL,
    nieuwsUrl: nieuwsUrl, detailUrl: detailUrl, overheidUrl: overheidUrl, leesNieuws: leesNieuws, leesDetail: leesDetail, leesOverheid: leesOverheid,
    laadNieuws: laadNieuws, laadDetail: laadDetail, laadOverheid: laadOverheid, portemonneeLijst: portemonneeLijst, schoneOverheidUrl: schoneOverheidUrl,
    MELDING_NIEUWS_UIT: MELDING_NIEUWS_UIT, MELDING_OVERHEID_UIT: MELDING_OVERHEID_UIT, MELDING_TEKST_UIT: MELDING_TEKST_UIT,
    BASIS: BASIS, TIJDSLIMIET_MS: TIJDSLIMIET_MS, MAX_ALLES: MAX_ALLES, MAX_PEIL: MAX_PEIL, MAX_KAARTEN_ALLES: MAX_KAARTEN_ALLES, MAX_KAARTEN_PEIL: MAX_KAARTEN_PEIL, CATEGORIEEN: CATEGORIEEN, KANALEN: KANALEN,
    apiUrl: apiUrl, berichtUrl: berichtUrl, lees: lees, alleenPortemonnee: alleenPortemonnee, ontdubbel: ontdubbel,
    laad: laad, sleutel: sleutel, ink: ink, MELDING_UIT: MELDING_UIT, MELDING_PEIL_UIT: MELDING_PEIL_UIT, MELDING_PEIL_LEEG: MELDING_PEIL_LEEG
  };
});
