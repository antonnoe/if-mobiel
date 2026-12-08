// Navigatie en laadtokens: pure logica, zonder DOM. Browser: window.IfNav; tests: require.
// Hash-routes (geen server nodig): #/artikel/<slug> opent een artikel, #/nieuws, #/forum, #/profiel en #/zoek
// openen een hoofdscherm; #/klusarchief/<cijfers> opent een draad van het Klusarchief; #/kalender en #/kalender/<id> openen Kalender Frankrijk, het laatste met dat item open; #/infofrankrijk opent het scherm Infofrankrijk;
// #/streek en #/streek/<uuid>[?d=<dep>] (In je streek, evenement; het departement staat erbij zodat een gedeelde link het item kan ophalen); #/gemeente/<postcode> (5 cijfers) opent Mijn gemeente en zoekt direct op die postcode, voor delen (13-11-2026). Alles anders (ook een kapotte of onbekende hash) valt terug op de hub.
(function (root) {
  var TOP = { nieuws: "nieuws", forum: "gem", profiel: "acc", zoek: "zoek", modules: "mod", sponsors: "sponsors", "zo-werken-wij": "werkwijze", meldingen: "meldingen", tekoop: "tekoop", vervoershub: "vervoershub", klusarchief: "klusarchief", kalender: "kalender", infofrankrijk: "infofr", gemeente: "gemeente", brief: "brief", categorieen: "categorieen", kern: "categorieen", streek: "streek" };
  var NAAR_HASH = { nieuws: "nieuws", gem: "forum", acc: "profiel", zoek: "zoek", mod: "modules", sponsors: "sponsors", werkwijze: "zo-werken-wij", meldingen: "meldingen", tekoop: "tekoop", vervoershub: "vervoershub", klusarchief: "klusarchief", kalender: "kalender", infofr: "infofrankrijk", gemeente: "gemeente", brief: "brief", categorieen: "categorieen", streek: "streek" };
  var KALID = /^[A-Za-z0-9][A-Za-z0-9_-]{0,119}$/;  // id van een item van Kalender Frankrijk
  var UUIDRE = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;  // evenement in In je streek (DATAtourisme)
  var VERID = /^(?:ver-[a-z0-9-]{3,140}|qfp-[0-9]{1,12})$/;  // evenement van een Nederlandse vereniging in In je streek (verenigingenkalender); id = ver-<vereniging>-<datum>-<titel>; of een evenement van Que faire à Paris: qfp-<id>
  var DEPRE = /^(\d{2}|2[AB]|97[1-6])$/;
  var SLUG = /^[a-z0-9%][a-z0-9%_-]*$/;  // % voor procent-gecodeerde WordPress-slugs (%e2%87%84)

  // "#/artikel/mijn-slug" -> {soort:"artikel", slug}; "#/nieuws" -> {soort:"scherm", scherm:"nieuws"}; anders {soort:"hub"}.
  function parseHash(hash) {
    var h = String(hash || "").replace(/^#/, "");
    if (h.charAt(0) !== "/") return { soort: "hub" };
    var delen = h.slice(1).split("?")[0].split("/").filter(Boolean);
    if (delen[0] === "artikel" && delen.length === 2) {
      var s = delen[1];
      s = s.toLowerCase();
      return SLUG.test(s) && !/%(?![0-9a-f]{2})/.test(s) ? { soort: "artikel", slug: s } : { soort: "hub" };
    }
    if (delen[0] === "klusarchief" && delen.length === 2) return /^\d{1,12}$/.test(delen[1]) ? { soort: "klusdraad", id: delen[1] } : { soort: "hub" };
    if (delen[0] === "kalender" && delen.length === 2) return KALID.test(delen[1]) ? { soort: "kalitem", id: delen[1] } : { soort: "hub" };
    if (delen[0] === "streek" && delen.length === 2) {
      var dm = /[?&]d=([0-9AB]{2,3})(?:&|$)/i.exec(h), dp = dm ? dm[1].toUpperCase() : "";
      return UUIDRE.test(delen[1]) || VERID.test(delen[1].toLowerCase()) ? { soort: "streekitem", id: delen[1].toLowerCase(), dep: DEPRE.test(dp) ? dp : "" } : { soort: "hub" };
    }
    if (delen[0] === "gemeente" && delen.length === 2) return /^\d{5}$/.test(delen[1]) ? { soort: "gemeentepc", pc: delen[1] } : { soort: "hub" };
    if (delen.length === 1 && Object.prototype.hasOwnProperty.call(TOP, delen[0])) return { soort: "scherm", scherm: TOP[delen[0]] };
    return { soort: "hub" };
  }

  // Hash voor een toestand: {screen, artSlug}. Hub en diepe schermen zonder eigen route: lege hash (de hub).
  function bouwHash(t) {
    if (t && t.screen === "artikel" && t.artSlug && SLUG.test(t.artSlug)) return "#/artikel/" + t.artSlug;
    if (t && t.screen === "klusarchief" && t.kaDraad && /^\d{1,12}$/.test(String(t.kaDraad))) return "#/klusarchief/" + t.kaDraad;
    if (t && t.screen === "kalender" && t.kalItem && KALID.test(String(t.kalItem))) return "#/kalender/" + t.kalItem;
    if (t && t.screen === "streek" && t.stItem && (UUIDRE.test(String(t.stItem)) || VERID.test(String(t.stItem)))) return "#/streek/" + String(t.stItem).toLowerCase() + (t.stDep && DEPRE.test(String(t.stDep)) ? "?d=" + t.stDep : "");
    if (t && Object.prototype.hasOwnProperty.call(NAAR_HASH, t.screen)) return "#/" + NAAR_HASH[t.screen];
    return "";
  }

  // Deelbare link naar een artikel in de app.
  function deelUrl(oorsprong, slug) {
    return String(oorsprong || "https://infopoche.fr").replace(/\/+$/, "") + "/#/artikel/" + slug;
  }

  // Een scherm met een eigen hash op het hoogste niveau (tabs); daaronder komt een geschiedenisregel.
  function isTop(t) {
    return !!t && !t.blad && !t.skOnd && (t.screen === "hub" || t.screen === "zoek" || t.screen === "gem" || t.screen === "acc" || t.screen === "mod" ||
      (t.screen === "nieuws" && !t.nwTegel && !t.nwTerug));
  }

  // Sleutel van wat de lezer ziet (scherm, onderdeel, blad). Verandert die, dan hoort er een geschiedenisregel bij.
  function navKey(t) {
    t = t || {};
    return [t.screen, t.artSlug || "", t.gzHfd || "", t.gzOnd || "", t.gzLijst == null ? "" : t.gzLijst, t.onStap == null ? "" : t.onStap, t.nwTegel || "",
      t.sc || "", t.themaId || "", t.toolId || "", t.blad || "", t.kaDraad || "", t.kalItem || "", t.stItem || "", t.ifOnd || "", t.skOnd || "", t.skVraag || ""].join("|");
  }

  // Laadtoken: elke nieuwe aanvraag krijgt een nummer; alleen het laatste nummer mag het scherm nog bijwerken.
  // Los van state, dus ook als setState nog in de wachtrij staat (schermovergang) klopt het.
  function maakTeller() {
    var n = 0;
    return { volgende: function () { return ++n; }, actueel: function (t) { return t === n; }, huidig: function () { return n; } };
  }

  // Zoekterm voor de Infofrankrijk-artikelen: minimaal 3 tekens, ingekort, URL-veilig.
  function artikelZoekUrl(term) {
    var t = String(term || "").trim().replace(/\s+/g, " ").slice(0, 80);
    if (t.length < 3) return null;
    return "https://infofrankrijk.com/wp-json/wp/v2/search?search=" + encodeURIComponent(t) + "&per_page=8&_fields=title,url,subtype";
  }
  // Technische pagina's op infofrankrijk.com (geen artikel, nooit voor een lezer): glue-pagina's voor de login/auth-
  // stroom van een tool (slug eindigt op "-auth", bevestigd 13-11-2026: briefhulp-auth, cafeclaude-auth) en een vaste
  // lijst account-pagina's. Anton trof "briefhulp-auth" aan in de zoekresultaten; dit mag nooit meer voorkomen.
  var TECHNISCHE_SLUGS = ["inloggen", "registreren", "wachtwoord-herstellen", "account", "nlfr_if_zoek", "past-de-locatie"];
  function technischeSlug(url) {
    var m = /\/([^\/]+)\/?$/.exec(String(url || "").replace(/[?#].*$/, ""));
    var slug = m ? m[1].toLowerCase() : "";
    if (!slug) return false;
    return /-auth$/.test(slug) || TECHNISCHE_SLUGS.indexOf(slug) >= 0;
  }
  // Antwoord van de zoek-API naar bruikbare treffers {titel, url}. Alleen echte berichten en pagina's.
  function artikelTreffers(data) {
    if (!Array.isArray(data)) return [];
    var uit = [], gezien = {};
    data.forEach(function (x) {
      if (!x || typeof x.url !== "string") return;
      if (x.subtype && x.subtype !== "post" && x.subtype !== "page") return;
      if (technischeSlug(x.url)) return;
      var titel = String(x.title || "").replace(/<[^>]*>/g, "").replace(/&#8217;|&rsquo;/g, "’").replace(/&#8211;|&ndash;|&#8212;|&mdash;/g, "-")
        .replace(/&amp;/g, "&").replace(/&#038;/g, "&").replace(/&#8220;|&#8221;/g, '"').replace(/&nbsp;/g, " ").trim();
      if (!titel || gezien[x.url]) return;
      gezien[x.url] = true;
      uit.push({ titel: titel, url: x.url });
    });
    return uit;
  }


  // Kernwoorden uit een zoekvraag (herstelronde 1, 17-11-2026): bij 3 of meer woorden zoeken de gewone resultaten op de
  // woorden die iets zeggen. Stopwoorden (lidwoorden, voornaamwoorden, hulpwerkwoorden, voorzetsels, vraagwoorden) vallen weg;
  // "aanvragen" en andere gewone werkwoorden blijven staan. Pure functies, geen DOM.
  var STOPWOORDEN = ("de het een en of maar dus want dat dit die deze die er ook nog wel niet geen te toe aan af op in uit van voor door met bij naar om over onder tegen tot tussen na " +
    "ik jij je jou jouw hij zij ze zijn haar wij we ons onze jullie ze hun mij me mijn men " +
    "is ben bent zijn was waren wordt worden werd werden heb hebt heeft hebben had hadden ga gaat gaan ging " +
    "moet moeten moest mag mogen mocht kan kunnen kon zou zouden zal zullen wil willen wilde " +
    "hoe wat waar wie wanneer waarom welke welk hoeveel waarvoor waarmee waarvan " +
    "als dan toen omdat terwijl zodat of dus alle alles veel meer mee hier daar er al").split(" ").concat(["\u0075", "\u0075w"]);
  function kernwoorden(vraag) {
    var t = String(vraag || "").toLowerCase();
    try { t = t.normalize("NFC"); } catch (e) {}
    var w = t.replace(/[^\p{L}\p{N}\- ]+/gu, " ").split(/\s+/).filter(Boolean);
    var uit = [];
    w.forEach(function (x) { if (STOPWOORDEN.indexOf(x) < 0 && uit.indexOf(x) < 0) uit.push(x); });
    return uit;
  }
  // De zoekterm voor de gewone resultaten: bij 3 of meer woorden de kernwoorden (als er minstens een overblijft), anders de invoer zelf.
  function zoekTerm(q) {
    var t = String(q || "").trim().replace(/\s+/g, " ");
    if (t.split(" ").filter(Boolean).length < 3) return t;
    var k = kernwoorden(t);
    return k.length ? k.join(" ") : t;
  }

  // Herstelronde 2 (17-11-2026): bij een hele zin zoeken de bronnen per kernwoord (hooguit 3, langste en dus meest specifieke eerst,
  // bij gelijke lengte het latere woord eerst, want het onderwerp staat meestal achteraan) en worden de treffers samengevoegd. Eén losse zoekterm (minder dan 3 woorden) blijft één zoekopdracht.
  var MAX_TERMEN = 3;
  function zoekTermen(q) {
    var t = String(q || "").trim().replace(/\s+/g, " ");
    if (!t) return [];
    if (t.split(" ").filter(Boolean).length < 3) return [t];
    var k = kernwoorden(t);
    if (!k.length) return [t];
    var idx = k.map(function (w, i) { return { w: w, i: i }; });
    idx.sort(function (a, b) { return (b.w.length - a.w.length) || (b.i - a.i); });
    return idx.slice(0, MAX_TERMEN).map(function (x) { return x.w; });
  }
  // Sleutel van een zoekopdracht (cache en vergelijking met de staat): de termen op volgorde.
  function zoekSleutel(q) { return zoekTermen(q).join(" "); }
  // Voegt de lijsten treffers samen (volgorde van de lijsten = volgorde van de termen), zonder dubbelen; sleutel = functie of veldnaam.
  function voegSamen(lijsten, sleutel) {
    var f = typeof sleutel === "function" ? sleutel : function (x) { return x && x[sleutel || "url"]; };
    var uit = [], gezien = {};
    (lijsten || []).forEach(function (l) {
      (Array.isArray(l) ? l : []).forEach(function (x) {
        var s = f(x);
        if (s == null || s === "") { uit.push(x); return; }
        if (!Object.prototype.hasOwnProperty.call(gezien, s)) { gezien[s] = 1; uit.push(x); }
      });
    });
    return uit;
  }

  var api = { kernwoorden: kernwoorden, zoekTerm: zoekTerm, zoekTermen: zoekTermen, zoekSleutel: zoekSleutel, voegSamen: voegSamen, MAX_TERMEN: MAX_TERMEN, STOPWOORDEN: STOPWOORDEN, parseHash: parseHash, bouwHash: bouwHash, deelUrl: deelUrl, isTop: isTop, navKey: navKey, maakTeller: maakTeller,
    artikelZoekUrl: artikelZoekUrl, artikelTreffers: artikelTreffers };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.IfNav = api;
})(typeof window !== "undefined" ? window : globalThis);
