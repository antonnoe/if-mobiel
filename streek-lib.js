// Te doen in de buurt en In je streek: pure logica zonder DOM (browser: window.IfStreek; tests en de tussenlaag api/streek.js: require).
// Bron: DATAtourisme (Licence Ouverte 2.0), alleen via de tussenlaag /api/streek (de sleutel staat nooit in de app).
// Dit bestand doet drie dingen: (1) de aanvraag aan DATAtourisme bouwen en het antwoord omzetten naar compacte items (server), (2) die items
// valideren en indelen (app), (3) alle vaste teksten op een plek. Het formaat van de bron is nog niet tegen de echte API gecontroleerd
// (geen sleutel tijdens het bouwen); daarom leest elke lees-functie tolerant (tekst als tekst, lijst of taalobject) en geeft nooit een fout.
(function (root) {
  var PROXY = "/api/streek";
  var ISO = /^\d{4}-\d{2}-\d{2}$/;
  var UUID = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;
  var DEP = /^(\d{2}|2[AB]|97[1-6])$/;
  var WEEKDAGEN = ["zondag", "maandag", "dinsdag", "woensdag", "donderdag", "vrijdag", "zaterdag"];
  var MAANDEN = ["januari", "februari", "maart", "april", "mei", "juni", "juli", "augustus", "september", "oktober", "november", "december"];
  var DAGEN_ENG = { monday: 0, tuesday: 1, wednesday: 2, thursday: 3, friday: 4, saturday: 5, sunday: 6, lundi: 0, mardi: 1, mercredi: 2, jeudi: 3, vendredi: 4, samedi: 5, dimanche: 6 };
  var MAX_SPAN_PERIODE = 35; // 5 tot en met 35 dagen (een kerstmarkt van drie weken): op de eerste dag en op elk weekend; langer: valt weg (een seizoen of tentoonstelling is geen evenement)
  var MAX_ITEMS_GEO = 150, MAX_ITEMS_DEP = 400, MAX_BESCHRIJVING = 600, MAX_BRON_BESCHRIJVING = 1500;

  // ---- vaste teksten (een plek)
  var T = {
    kaartTitel: "Te doen in de buurt",
    kaartSub: "Dit weekend, dichtstbij eerst",
    alles: "Bekijk alles ›",
    kaartLeeg: function (plaats) { return "Voor dit weekend is er " + (plaats ? "rond " + plaats + " " : "") + "niets gemeld. Eerstvolgende:"; },
    bronKort: "Bron: offices de tourisme via DATAtourisme",
    schermTitel: "In je streek",
    schermSub: "Brocantes, markten en feesten",
    weekend: "Dit weekend",
    voorWeekend: "Tot en met vrijdag",
    voorVandaag: "Nog vandaag",
    looptAl: "Loopt al",
    volgendeWeek: "Volgende week",
    later: "Daarna",
    wijzig: "Wijzig",
    laadt: "De agenda wordt opgehaald...",
    fout: "De agenda van de offices de tourisme is nu niet bereikbaar.",
    foutSub: "De rest van InfoPoche werkt gewoon. Probeer het straks nog eens, of kijk op de site van de streek zelf.",
    opnieuw: "Opnieuw proberen",
    siteKnop: "Agenda op de toeristensite van de streek",
    nietAlle: "Niet alle organisatoren melden hun evenement bij het office de tourisme. Kijk ook op de site van je mairie of in de lokale krant.",
    geenDep: "Kies eerst waar je wilt kijken.",
    bladTitel: "Waar wil je kijken?",
    bladZoek: "Departement, nummer of plaats",
    bladUitleg: "Typ je een plaats, dan zie je het departement van die plaats en de afstand vanaf daar.",
    dichtbij: "DICHTBIJ",
    alleDeps: "ALLE DEPARTEMENTEN",
    beschrijvingKop: "Beschrijving van de organisator, in het Frans",
    beeldOnderschrift: "illustratie Communities Abroad",
    controle: "Ga je erheen, kijk dan vlak ervoor nog even bij de organisator.",
    weg: "Dit evenement staat niet meer in de agenda.",
    terug: "Terug naar de lijst",
    forum: "Bespreek op het forum",
    verBronVoet: " Evenementen van Nederlandse verenigingen komen uit de verenigingenkalender van Nederlanders.fr.",
    verPlaatsOnbekend: "Vraag de precieze plek na bij de vereniging",
    qfpBronVoet: " Evenementen in Parijs komen uit Que faire à Paris (Ville de Paris, ODbL).",
    qfpPagina: "Bekijk op Que faire à Paris \u2197",
    verBron: function (naam) { return "Bron: agenda van " + naam + ", via de verenigingenkalender van Nederlanders.fr. Ga je erheen, kijk dan vlak ervoor nog even bij de vereniging."; },
    verRegio: function (afk) { return "in de regio van " + afk; },
    verAgenda: function (afk) { return "Naar de agenda van " + afk + " \u2197"; },
    verOrg: function (naam) { return "Georganiseerd door " + naam; }
  };
  var VER = { bron: "https://antonnoe.github.io/verenigingen-kalender/data/verenigingen.json", loc: "https://antonnoe.github.io/verenigingen-kalender/data/locaties.json" };
  var CHIPS = [["alles", "Alles"], ["brocante", "Brocante"], ["markt", "Markt"], ["muziek", "Muziek"], ["cultuur", "Cultuur"], ["feest", "Feest"], ["vereniging", "Verenigingen"]];
  // Kleur per groep: uit de themakleuren van modules.json (geen nieuwe kleuren)
  var KLEUR = { brocante: { kleur: "#775800", tint: "#F6EBC2" }, markt: { kleur: "#1B6B3A", tint: "#DDEFE3" }, muziek: { kleur: "#1D4F9E", tint: "#DCE6F7" }, cultuur: { kleur: "#9E4505", tint: "#FBE5D3" }, feest: { kleur: "#6B3FA0", tint: "#E9E0F5" }, vereniging: { kleur: "#0E5B66", tint: "#D7EDF0" } };
  var GROEPNAAM = { brocante: "Brocantes", markt: "Markten", muziek: "Concerten & festivals", cultuur: "Cultuur", feest: "Feesten", vereniging: "Nederlandse verenigingen" };

  // ---- soorten en typen van de ontologie (dt:)
  // Volgorde = voorrang als een POI meer typen heeft. [type, soort, label (Nederlands), kort label voor de kaart in Chez moi]
  var TYPEN = [
    ["BricABrac", "brocante", "Brocante", "Brocante"],
    ["GarageSale", "brocante", "Rommelmarkt (vide-grenier)", "Vide-grenier"],
    ["Market", "markt", "Markt", "Markt"],
    ["FairOrShow", "markt", "Beurs of foire", "Foire"],
    ["Concert", "concert", "Concert", "Concert"],
    ["Festival", "concert", "Festival", "Festival"],
    ["Carnival", "feest", "Carnaval", "Carnaval"],
    ["Parade", "feest", "Optocht", "Optocht"],
    ["TraditionalCelebration", "feest", "Traditioneel feest", "Feest"],
    ["LocalAnimation", "feest", "Dorpsfeest of animatie", "Dorpsfeest"],
    ["EphemeralGuinguette", "feest", "Tijdelijke guinguette", "Guinguette"],
    // Cultuur (02-12-2026): klassenamen uit de DATAtourisme-ontologie (https://www.datatourisme.fr/ontology/core/doc/index-fr.html, subklassen van
    // CulturalEvent): ShowEvent (Spectacle), TheaterEvent (Pièce de théâtre), Opera (Opéra), Exhibition (Exposition), ScreeningEvent (Projection, cinéma).
    // Dans, ballet en DanceEvent bestaan in de ontologie niet; dans komt binnen als ShowEvent en krijgt het label Dans via de titel (zie soortVan).
    // Bewust niet opgenomen: Conference, Reading en Dédicace (geen uitgaan). Concert en Festival blijven muziek.
    ["ShowEvent", "cultuur", "Voorstelling", "Voorstelling"],
    ["TheaterEvent", "cultuur", "Theater", "Theater"],
    ["Opera", "cultuur", "Opera", "Opera"],
    ["Exhibition", "cultuur", "Tentoonstelling", "Expo"],
    ["ScreeningEvent", "cultuur", "Film", "Film"],
    // VisualArtsEvent is "Son et lumière, feu d'artifice" in de ontologie: met vuurwerk of lichtshow in de titel feest, anders een tentoonstelling (cultuur).
    ["VisualArtsEvent", "feest", "Vuurwerk", "Vuurwerk"]
  ];
  var TOEGESTAAN = TYPEN.map(function (t) { return t[0]; });
  var BEELD = { brocante: "toerisme-brocante-fr", markt: "toerisme-kledingmarkt-fr", kerstmarkt: "toerisme-kerstmarkt-fr", concert: "toerisme-festivalpodium-fr", cultuur: "toerisme-theatergordijn-fr", feest: "toerisme-dorpsfeest-fr", vereniging: "toerisme-koffieochtend-nl" };
  var VUURWERK = /feu d.?artifice|pyrotechn|illuminations?|son et lumi/i;
  var KERST = /no[eë]l|christmas/i;
  var VIDE = /vide[- ]?(grenier|maison|dressing|jardin)|d[eé]ballage/i;

  // Feesten: TraditionalCelebration en LocalAnimation zijn in de bron een verzamelbak (ateliers, wijnproeverijen, loto's, lezingen). Ze tellen alleen als
  // feest als de titel geen woord uit deze lijst bevat (accent- en hoofdletterongevoelig, op woordbegin). Carnival, Parade, EphemeralGuinguette en
  // vuurwerk blijven altijd feest. Wat zo afvalt komt niet in de agenda. Eén plek: pas alleen deze lijst aan.
  var FEEST_UITSLUITEN = ["atelier", "visite", "degustation", "portes ouvertes", "conference", "lecture", "conte", "randonnee", "balade", "marche nordique",
    "exposition", "expo", "vernissage", "stage", "initiation", "cours", "permanence", "don du sang", "loto", "belote", "concours", "dictee", "projection",
    "cinema", "cine", "spectacle", "theatre", "reunion", "assemblee", "formation", "sensibilisation", "bebe", "yoga", "gym", "club", "jeux", "jeu", "cafe", "apero livre",
    "rencontre", "lancement", "livre", "centre culturel", "decoration", "mediatheque", "dedicace", "parenthese", "odyssee",
    "heure du", "heure des", "histoires", "lecteur", "lecteurs"];
  // Cultuurwoorden uit de uitsluitlijst: een verzamelbak-item (TraditionalCelebration, LocalAnimation) met zo'n woord valt niet weg maar wordt cultuur,
  // tenzij de titel ook een ander uitsluitwoord (atelier, loto, yoga, ...) bevat. $ = heel woord.
  var CULTUUR_WOORDEN = ["exposition", "expo$", "expos$", "vernissage", "spectacle", "theatre", "cinema", "cine$", "projection", "conference", "lecture", "conte$", "contes$", "dedicace"];
  var CULTUUR_UIT_UITSLUIT = ["exposition", "expo", "vernissage", "spectacle", "theatre", "cinema", "cine", "projection", "conference", "lecture", "conte", "dedicace"];
  var FEEST_SOMS = ["TraditionalCelebration", "LocalAnimation"];
  var FEEST_SOMS_LABELS = ["Traditioneel feest", "Dorpsfeest of animatie"];
  function normTitel(s) { s = String(s || "").toLowerCase().replace(/\u0153/g, "oe").replace(/\u00e6/g, "ae"); try { s = s.normalize("NFD").replace(/[\u0300-\u036f]/g, ""); } catch (e) {} return " " + s.replace(/[^a-z0-9]+/g, " ").trim(); }
  // Woord in een genormaliseerde titel: op woordbegin; een trefwoord dat op $ eindigt moet een heel woord zijn (bal$ matcht niet balade of ballet).
  function woordMatch(n, kw) {
    var heel = kw.charAt(kw.length - 1) === "$", w = heel ? kw.slice(0, -1) : kw, i = n.indexOf(" " + w);
    while (i >= 0) {
      if (!heel) return true;
      var c = n.charAt(i + 1 + w.length);
      if (c === "" || c === " ") return true;
      i = n.indexOf(" " + w, i + 1);
    }
    return false;
  }
  function feestUitgesloten(titel) {
    var n = normTitel(titel);
    for (var i = 0; i < FEEST_UITSLUITEN.length; i++) if (n.indexOf(" " + FEEST_UITSLUITEN[i]) >= 0) return true;
    return false;
  }
  // Witlijst (02-12-2026, herstelronde 2): TraditionalCelebration en LocalAnimation tellen alleen als feest als de titel een van deze woorden bevat
  // (accent- en hoofdletterongevoelig, op woordbegin) EN geen woord uit FEEST_UITSLUITEN. Eén plek: pas alleen deze lijst aan.
  var FEEST_TOEGESTAAN = ["fete", "fetes", "feste", "telethon", "reveillon", "saint sylvestre", "nouvel an", "bal$", "bals$", "guinguette", "carnaval", "defile",
    "corso", "parade", "feu d artifice", "feux", "illumination", "lumieres", "marche de noel", "village de noel", "noel des enfants", "arbre de noel", "festival",
    "kermesse", "foire", "frairie", "ferrade", "vendanges", "transhumance", "repas dansant", "the dansant", "banquet", "mechoui", "sardinade", "soiree dansante",
    "cavalcade", "saint jean", "sainte barbe", "saint vincent", "14 juillet",
    "creche", "creches", "pere noel", "patinoire", "mapping", "soiree de noel",
    "defile", "defiles", "telethon", "diner dansant", "soiree dansante", "poule au pot", "feu d artifice", "festivites", "illumine", "noel a", "journee de noel", "magie de noel"];
  function feestToegestaan(titel) {
    var n = normTitel(titel);
    for (var i = 0; i < FEEST_TOEGESTAAN.length; i++) if (woordMatch(n, FEEST_TOEGESTAAN[i])) return true;
    return false;
  }
  function cultuurWoord(titel) {
    var n = normTitel(titel);
    for (var i = 0; i < CULTUUR_WOORDEN.length; i++) if (woordMatch(n, CULTUUR_WOORDEN[i])) return CULTUUR_WOORDEN[i];
    return "";
  }
  function andereUitsluiting(titel) {
    var n = normTitel(titel);
    for (var i = 0; i < FEEST_UITSLUITEN.length; i++) if (CULTUUR_UIT_UITSLUIT.indexOf(FEEST_UITSLUITEN[i]) < 0 && n.indexOf(" " + FEEST_UITSLUITEN[i]) >= 0) return true;
    return false;
  }
  // Verzamelbak-item dat niet als feest telt maar wel cultuur is.
  function cultuurUitBak(titel) { return !!cultuurWoord(titel) && !andereUitsluiting(titel); }
  // Nederlands label voor een cultuuritem uit de titel (ShowEvent kan dans, circus, film, toneel of een tentoonstelling zijn).
  function cultuurLabel(titel, standaard) {
    var n = normTitel(titel);
    if (woordMatch(n, "danse") || woordMatch(n, "ballet") || woordMatch(n, "flamenco")) return ["Dans", "Dans"];
    if (woordMatch(n, "cinema") || woordMatch(n, "cine$") || woordMatch(n, "projection") || woordMatch(n, "film") || woordMatch(n, "films")) return ["Film", "Film"];
    if (woordMatch(n, "exposition") || woordMatch(n, "expo$") || woordMatch(n, "expos$") || woordMatch(n, "vernissage") || woordMatch(n, "galerie")) return ["Tentoonstelling", "Expo"];
    if (woordMatch(n, "theatre") || woordMatch(n, "comedie") || woordMatch(n, "piece")) return ["Theater", "Theater"];
    if (woordMatch(n, "conte$") || woordMatch(n, "contes$")) return ["Verhalen vertellen", "Verhalen"];
    return standaard;
  }
  function feestAfgewezen(titel) { return feestUitgesloten(titel) || !feestToegestaan(titel); }

  function tekst(v) { return typeof v === "string" ? v.trim() : ""; }
  function getal(v) { var n = typeof v === "number" ? v : parseFloat(v); return isFinite(n) ? n : null; }
  function isoOk(s) {
    if (typeof s !== "string" || !ISO.test(s)) return false;
    var d = new Date(s + "T00:00:00Z"); return !isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
  }
  function httpsUrl(u) { u = tekst(u); return /^https:\/\/[^\s]+$/i.test(u) && u.length <= 300 ? u : ""; }
  function schoonTekst(s) {
    return String(s == null ? "" : s).replace(/<[^>]*>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&#0?39;|&rsquo;/g, "’")
      .replace(/&quot;/g, '"').replace(/[–—]/g, ",").replace(/\s+/g, " ").trim();
  }
  // Tekst uit een waarde die een tekst, een lijst of een taalobject kan zijn ({fr:[...]}, {"@fr": ...}, {"@value": ...}).
  function tx(v) {
    if (v == null) return "";
    if (typeof v === "string") return v.trim();
    if (typeof v === "number") return String(v);
    if (Array.isArray(v)) { for (var i = 0; i < v.length; i++) { var t = tx(v[i]); if (t) return t; } return ""; }
    if (typeof v === "object") {
      var sl = ["fr", "@fr", "fr-FR", "@value", "value", "label", "name"];
      for (var j = 0; j < sl.length; j++) if (v[sl[j]] != null) { var u = tx(v[sl[j]]); if (u) return u; }
    }
    return "";
  }
  function lijst(v) { return Array.isArray(v) ? v : v == null ? [] : [v]; }
  function lokaleNaam(t) { var s = tekst(t); var m = /([A-Za-z0-9]+)\/?$/.exec(s.replace(/[#:]/g, "/")); return m ? m[1] : ""; }

  // ---- datums (alles op ISO-teksten, rekenen in UTC zodat zomertijd niets verschuift)
  function dagMs(iso) { return Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)); }
  function isoUitMs(ms) { return new Date(ms).toISOString().slice(0, 10); }
  function plusDagen(iso, n) { return isoUitMs(dagMs(iso) + n * 86400000); }
  function verschil(a, b) { return Math.round((dagMs(b) - dagMs(a)) / 86400000); }
  function weekdag(iso) { return (new Date(dagMs(iso)).getUTCDay() + 6) % 7; } // 0 = maandag, 6 = zondag
  function vandaagParijs(nu) {
    try {
      var p = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit" }).format(nu || new Date());
      if (ISO.test(p)) return p;
    } catch (e) {}
    return (nu || new Date()).toISOString().slice(0, 10);
  }
  function dagNaam(iso, metWeekdag) {
    if (!isoOk(iso)) return "";
    var d = +iso.slice(8, 10), m = MAANDEN[+iso.slice(5, 7) - 1];
    return (metWeekdag === false ? "" : WEEKDAGEN[new Date(dagMs(iso)).getUTCDay()] + " ") + d + " " + m;
  }
  function datumKort(iso) { return isoOk(iso) ? iso.slice(8, 10) + "-" + iso.slice(5, 7) + "-" + iso.slice(0, 4) : ""; }
  function hoofdletter(s) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : s; }
  function venster(vandaag, dagen) { return { van: vandaag, tot: plusDagen(vandaag, dagen) }; }

  function uur(v) {
    var s = tekst(v), m = /(?:T|^)(\d{1,2}):(\d{2})/.exec(s);
    return m ? ("0" + m[1]).slice(-2) + ":" + m[2] : "";
  }
  function tijdTekst(a, b) {
    if (a && b && a !== b) return a + " tot " + b;
    return a || "";
  }
  function dagIndex(x) {
    var s = (tx(x && (x.key || x.label) ? (x.key || x.label) : x) || "").toLowerCase();
    var m = /([a-zé]+)\/?$/.exec(s.replace(/[#:]/g, "/"));
    return m && Object.prototype.hasOwnProperty.call(DAGEN_ENG, m[1]) ? DAGEN_ENG[m[1]] : -1;
  }


  // ---- Muziek (02-12-2026, dep 50): de DATAtourisme-klassen Festival en Concert zijn een verzamelbak (ateliers, optochten, kinderuurtjes, dansavonden).
  // Muziek alleen bij een echt muziektype (Concert) of een muziekwoord in de titel. Festival zonder muziekwoord: feest als de witlijst raakt, cultuur bij een
  // cultuurwoord (zonder lezing, conte en conference: kinderuurtjes en lezingen vallen af), anders valt het weg. Eén plek: pas alleen deze lijsten aan.
  var MUZIEK_WOORDEN = ["concert", "musique", "music", "musical", "musicien", "recital", "chorale", "choeur", "orchestre", "orgue", "orgel", "jazz", "gospel", "opera",
    "symphon", "fanfare", "harmonie", "chant", "chants", "chanson", "chansons", "rock", "blues", "folk", "slam", "karaoke", "quatuor", "quintette", "piano", "guitare", "violon",
    "violoncelle", "clarinette", "saxophone", "harpe", "accordeon", "requiem", "audition", "dj$", "trio$", "duo$", "hip hop"];
  var MUZIEK_STERK = ["concert", "recital", "orchestre", "chorale", "festival de musique"];
  var MUZIEK_HARD_UIT = ["atelier", "cours", "stage", "initiation", "formation", "yoga", "gym", "bebe", "conference", "heure du", "heure des", "roller dance"];
  var CULTUUR_STRIKT = ["exposition", "expo$", "expos$", "vernissage", "spectacle", "theatre", "cinema", "cine$", "projection", "dedicace", "comedy", "humour", "one man show", "marionnette", "cirque"];
  function metWoord(n, lijst_) { for (var i = 0; i < lijst_.length; i++) if (woordMatch(n, lijst_[i])) return lijst_[i]; return ""; }
  // typ: "Concert" of "Festival" (de klasse in de bron). Geeft {soort, label, kort} of null (valt weg).
  function muziekIndeling(typ, titel) {
    var t = tekst(titel), n = normTitel(t), muziek = !!metWoord(n, MUZIEK_WOORDEN), sterk = !!metWoord(n, MUZIEK_STERK) || n.indexOf(" festival de musique") >= 0;
    var cultuur = metWoord(n, CULTUUR_STRIKT), hard = !!metWoord(n, MUZIEK_HARD_UIT);
    var lbl = typ === "Festival" ? ["Festival", "Festival"] : ["Concert", "Concert"];
    var mz = { soort: "concert", label: lbl[0], kort: lbl[1] };
    function cult() { var cl = cultuurLabel(t, ["Voorstelling", "Voorstelling"]); return { soort: "cultuur", label: cl[0], kort: cl[1] }; }
    if (hard && !sterk) return null;                                   // atelier, cursus, kinderuurtje: nooit uitgaan
    if (muziek) return mz;
    if (typ === "Concert") return cultuur ? cult() : mz;               // echt muziektype zonder muziekwoord: muziek, tenzij het duidelijk een voorstelling is
    if (VUURWERK.test(t)) return { soort: "feest", label: "Vuurwerk", kort: "Vuurwerk" };
    if (cultuur) return cult();
    if (feestUitgesloten(t) || !feestToegestaan(t)) return null;
    if (/\bmarch\u00e9s? de no[e\u00eb]l|village de no[e\u00eb]l/i.test(t)) return { soort: "kerstmarkt", label: "Kerstmarkt", kort: "Kerstmarkt" }; // alleen met accent: "La Marche de Noël" is een wandeling
    return { soort: "feest", label: "Feest", kort: "Feest" };
  }

  // ---- soort van een POI
  function soortVan(types, titel) {
    var namen = lijst(types).map(lokaleNaam).filter(Boolean), t = tekst(titel);
    for (var i = 0; i < TYPEN.length; i++) {
      if (namen.indexOf(TYPEN[i][0]) < 0) continue;
      var typ = TYPEN[i][0], soort = TYPEN[i][1], label = TYPEN[i][2], kort = TYPEN[i][3];
      if (typ === "VisualArtsEvent" && !VUURWERK.test(t)) { soort = "cultuur"; label = "Tentoonstelling"; kort = "Expo"; } // alleen vuurwerk en lichtshows blijven feest
      if (FEEST_SOMS.indexOf(typ) >= 0 && !VUURWERK.test(t) && feestAfgewezen(t)) {
        // verzamelbak: geen feest; met een cultuurwoord (expositie, voorstelling, film, ...) wel cultuur, anders weg
        if (!cultuurUitBak(t)) continue;
        soort = "cultuur"; label = "Voorstelling"; kort = "Voorstelling";
      }
      if (typ === "Concert" || typ === "Festival") {
        var mi = muziekIndeling(typ, t);
        if (!mi) continue;
        soort = mi.soort; label = mi.label; kort = mi.kort;
      }
      if (soort === "cultuur") { var cl = cultuurLabel(t, [label, kort]); label = cl[0]; kort = cl[1]; }
      if (soort === "feest" && FEEST_SOMS.indexOf(typ) >= 0 && /march[eé]s? de no[eë]l|village de no[eë]l|christmas fa(?:ir|yre)/i.test(t)) { soort = "kerstmarkt"; label = "Kerstmarkt"; kort = "Kerstmarkt"; }
      if ((typ === "Market" || typ === "FairOrShow") && KERST.test(t)) { soort = "kerstmarkt"; label = "Kerstmarkt"; kort = "Kerstmarkt"; }
      if (typ === "BricABrac" && VIDE.test(t)) { label = "Rommelmarkt (vide-grenier)"; kort = "Vide-grenier"; }
      if (typ === "TraditionalCelebration" && VUURWERK.test(t)) { label = "Vuurwerk"; kort = "Vuurwerk"; }
      return { soort: soort, label: label, kort: kort, type: typ };
    }
    return null;
  }
  function groepVan(soort) { return soort === "kerstmarkt" ? "markt" : soort === "concert" ? "muziek" : soort; }
  function beeldUrl(soort) { return "icons/streek/" + (BEELD[soort] || BEELD.feest) + ".svg"; }

  // ---- wisselende beelden per soort (beeldenlijst uit modules.json streek.beelden: {id, soort, naam, pool, titel:[woorden], trefwoorden})
  // Keuze: 1) trefwoord op de titel (langste treffer wint, bij gelijk stand een vaste keuze op hash van het id), 2) anders een vast beeld uit de pool van de soort
  // op hash van het id (stabiel; kerststal, processie en andere uitgesproken beelden staan niet in de pool), 3) in een lijst geen twee gelijke beelden direct
  // achter elkaar (alleen bij de hashkeuze), 4) zonder lijst of bij een weggevallen beeld het vaste beeld van de soort.
  function hash(s) { var h = 2166136261; s = String(s); for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h >>> 0; }
  function beeldPad(id) { return "icons/streek/" + id + ".svg"; }
  function beeldTerugval(soort) { return { id: BEELD[soort] || BEELD.feest, naam: "", url: beeldUrl(soort), trefwoord: false }; }
  var STRAAT = /^\s*(?:\d+\s*(?:bis|ter)?\s+)?(?:rue|avenue|av\.?|boulevard|bd|place|passage|quai|impasse|square|cour|all[ée]e|chemin|route|villa|cit[ée]|port|pont|esplanade|parvis|voie|sentier|straat|laan|weg|plein)\b/i;
  function plaatsDelen(it) { return tekst(it.adres).split(",").filter(function (d) { return !STRAAT.test(d); }).join(" "); }
  function beeldKies(it, beelden, vorige) {
    if (!it || !Array.isArray(beelden) || !beelden.length) return beeldTerugval(it && it.soort);
    var n = normTitel(it.titel), beste = 0, kand = [], i, j;
    for (i = 0; i < beelden.length; i++) {
      var b = beelden[i], w = Array.isArray(b.titel) ? b.titel : [];
      for (j = 0; j < w.length; j++) {
        var kw = String(w[j]), p = kw.indexOf(":");
        if (p > 0) { if (kw.slice(0, p) !== it.soort) continue; kw = kw.slice(p + 1); }
        if (!woordMatch(n, kw)) continue;
        var sc = kw.length; if (sc > beste) { beste = sc; kand = [b]; } else if (sc === beste && kand.indexOf(b) < 0) kand.push(b);
      }
    }
    // Plaats (zwakste treffer, alleen als de titel niets raakt): veld `plaats` met woorden, met dezelfde soort-prefix; straatnamen (rue du Temple) tellen niet mee.
    if (!kand.length) {
      var pn = normTitel(plaatsDelen(it)), pb = null;
      for (i = 0; i < beelden.length && !pb; i++) {
        var pw = Array.isArray(beelden[i].plaats) ? beelden[i].plaats : [];
        for (j = 0; j < pw.length; j++) {
          var pk = String(pw[j]), pp = pk.indexOf(":");
          if (pp > 0) { if (pk.slice(0, pp) !== it.soort) continue; pk = pk.slice(pp + 1); }
          if (woordMatch(pn, pk)) { pb = beelden[i]; break; }
        }
      }
      if (pb) kand = [pb];
    }
    var gekozen = null, tw = false, h = hash(it.id);
    if (kand.length) { kand.sort(function (a, c) { return a.id < c.id ? -1 : 1; }); gekozen = kand[h % kand.length]; tw = true; }
    else {
      var pool = beelden.filter(function (b) { return b.soort === it.soort && b.pool; });
      if (pool.length) {
        var k = h % pool.length;
        if (vorige && pool.length > 1 && pool[k].id === vorige) k = (k + 1) % pool.length;
        gekozen = pool[k];
      }
    }
    if (!gekozen) return beeldTerugval(it.soort);
    return { id: gekozen.id, naam: tekst(gekozen.naam), url: beeldPad(gekozen.id), trefwoord: tw };
  }
  // Wijst voor een hele lijst beelden toe, in de volgorde van de lijst, zonder twee gelijke hashkeuzes achter elkaar. Sleutel = id van het evenement.
  function beeldenVoor(items, beelden, bestaand) {
    var kaart = bestaand || {}, vorige = "";
    (items || []).forEach(function (it) {
      if (!it) return;
      if (kaart[it.id]) { vorige = kaart[it.id].trefwoord ? "" : kaart[it.id].id; return; }
      var b = beeldKies(it, beelden, vorige); kaart[it.id] = b; vorige = b.trefwoord ? "" : b.id;
    });
    return kaart;
  }
  // Volgorde voor de vaste toewijzing: eerste datum, dan titel (niet afhankelijk van filter of afstand, dus stabiel).
  function beeldenVolgorde(items) {
    return (items || []).slice().sort(function (a, b) {
      var x = a.voorkomens && a.voorkomens[0] ? a.voorkomens[0].van : "", y = b.voorkomens && b.voorkomens[0] ? b.voorkomens[0].van : "";
      return x < y ? -1 : x > y ? 1 : a.titel < b.titel ? -1 : a.titel > b.titel ? 1 : a.id < b.id ? -1 : 1;
    });
  }

  // ---- Geen namen van privépersonen bij levensgebeurtenissen (besluit opdrachtgever 02-12-2026)
  // Bevat een titel een rite-woord (doop, huwelijk, uitvaart, baptême, mariage, obsèques, ...) gevolgd door een eigennaam, dan blijft alleen het soort dienst
  // staan: "Kerkdienst - Doop Elisa Mirjam Braakman" wordt "Kerkdienst, doop", "Mariage de Jean Dupont et Marie X" wordt "Mariage". Hommage, concert, festival,
  // tribute en een herdenking van een publiek figuur zijn geen rite en blijven ongewijzigd. Zonder naam erachter (alles kleine letters of niets) verandert er niets.
  var RITE_WOORDEN = ["doop", "doopdienst", "huwelijk", "trouwen", "trouwdienst", "bruiloft", "uitvaart", "begrafenis", "afscheidsdienst", "rouwdienst", "herdenkingsdienst",
    "bapteme", "mariage", "obseques", "funerailles", "enterrement", "inhumation"];
  var RITE_LIDWOORDEN = ["le", "la", "les", "l", "het", "de", "een", "un", "une", "du", "des", "mon", "ma", "notre", "onze", "ons", "zijn", "haar"];
  var RITE_LOS = ["met", "en", "et", "avec", "de", "du", "van", "voor", "pour", "plus", "incl", "inclusief", "over", "sur", "bij", "a", "aan", "ter", "te"];
  function ritePlek(tok, i) {
    var t = tok.map(function (x) { return normTitel(x.w).trim(); });
    if (t[i] === "in" && t[i + 1] === "memoriam") return { n: 2, naam: "in memoriam" };
    if (t[i] === "messe" && t[i + 1] === "de" && t[i + 2] === "funerailles") return { n: 3, naam: "messe de funérailles" };
    if (RITE_WOORDEN.indexOf(t[i]) >= 0) return { n: 1, naam: t[i] };
    return null;
  }
  function zonderNamen(titel) {
    var orig = String(titel == null ? "" : titel), tok = [], re = /\S+/g, m;
    while ((m = re.exec(orig))) tok.push({ w: m[0].replace(/^[("'«“]+|[)"'»”.,;:!?]+$/g, ""), i: m.index, e: m.index + m[0].length });
    for (var i = 0; i < tok.length; i++) {
      var r = ritePlek(tok, i);
      if (!r) continue;
      // een kunstwerk of een algemene uitdrukking ("Le Mariage de Figaro", "Het huwelijk van de eeuw"): lidwoord ervoor
      var vorige = i > 0 ? normTitel(tok[i - 1].w).trim() : "";
      if (vorige && RITE_LIDWOORDEN.indexOf(vorige) >= 0) continue;
      var rest = tok.slice(i + r.n);
      if (!rest.length) continue;
      if (!rest.some(function (x) { var c = x.w.charAt(0); return c && c !== c.toLowerCase() && c === c.toUpperCase() && /[A-Za-zÀ-ÿ]/.test(c); })) continue; // geen eigennaam erachter
      if (/figaro/i.test(orig)) continue;
      var voor = tok.slice(0, i).map(function (x) { return x.w; });
      while (voor.length && (RITE_LOS.indexOf(normTitel(voor[voor.length - 1]).trim()) >= 0 || !/[A-Za-z0-9À-ÿ]/.test(voor[voor.length - 1]))) voor.pop();
      var woord = tok[i].w, uit;
      if (r.n >= 2) woord = tok.slice(i, i + r.n).map(function (x) { return x.w; }).join(" ");
      if (voor.length) uit = voor.join(" ").replace(/[\s\-–—:;,]+$/, "") + ", " + woord.toLowerCase();
      else uit = woord;
      uit = uit.replace(/[–—]/g, ",").replace(/\s+/g, " ").trim();
      return uit.charAt(0).toUpperCase() + uit.slice(1);
    }
    return orig;
  }

  // ---- parameters en aanvraag (server)
  function rond2(n) { return Math.round(n * 100) / 100; }
  // Streng valideren: geen open proxy. Geeft null bij een ongeldige aanvraag.
  function valideer(p) {
    p = p || {};
    var dagen = p.dagen === undefined || p.dagen === "" ? 30 : parseInt(p.dagen, 10);
    if (!(dagen >= 1 && dagen <= 60) || String(dagen) !== String(p.dagen === undefined || p.dagen === "" ? 30 : p.dagen)) return null;
    if (p.dep !== undefined) {
      var dep = String(p.dep).toUpperCase();
      if (!DEP.test(dep) || p.lat !== undefined || p.lon !== undefined) return null;
      return { modus: "dep", dep: dep, dagen: dagen };
    }
    var lat = /^-?\d{1,2}(\.\d{1,6})?$/.test(String(p.lat)) ? parseFloat(p.lat) : NaN, lon = /^-?\d{1,2}(\.\d{1,6})?$/.test(String(p.lon)) ? parseFloat(p.lon) : NaN;
    if (!(lat >= 41 && lat <= 51.5 && lon >= -5.5 && lon <= 10)) return null;
    var r = p.r === undefined || p.r === "" ? 20 : parseInt(p.r, 10);
    if (!(r >= 1 && r <= 50) || String(r) !== String(p.r === undefined || p.r === "" ? 20 : p.r)) return null;
    return { modus: "geo", lat: rond2(lat), lon: rond2(lon), r: r, dagen: dagen };
  }
  var VELDEN = ["uuid", "label", "type", "isLocatedAt.geo", "isLocatedAt.address", "hasBeenCreatedBy.legalName", "hasContact.homepage", "hasContact.telephone",
    "hasDescription.description", "hasDescription.shortDescription", "takesPlaceAt", "offers", "lastUpdate"].join(",");
  // De aanvraag in drie varianten: de volledige, zonder typefilter, en zonder datumgrenzen. Een 400 van de bron schuift een variant op
  // (het formaat is zonder sleutel niet te toetsen); de uitkomst wordt in elk geval nogmaals in deze bibliotheek gefilterd.
  function upstreamUrls(v, ven, pagina) {
    var basis = "https://api.datatourisme.fr/v1/entertainmentAndEvent";
    var qs = ["lang=fr", "page_size=100", "page=" + (pagina || 1), "fields=" + encodeURIComponent(VELDEN)];
    qs.push(v.modus === "dep" ? "department=" + encodeURIComponent(v.dep) : "geo_distance=" + v.lat + "," + v.lon + "," + v.r + "km");
    var typefilter = "filters=" + encodeURIComponent("type[in]=" + TOEGESTAAN.join(","));
    var datums = ["start=" + ven.van, "end=" + ven.tot];
    return [
      basis + "?" + qs.concat([typefilter], datums).join("&"),
      basis + "?" + qs.concat(datums).join("&"),
      basis + "?" + qs.join("&")
    ];
  }

  // ---- een POI omzetten naar een compact item
  function adresVan(poi) {
    var loc = lijst(poi.isLocatedAt)[0] || {}, a = lijst(loc.address)[0] || {};
    var straat = tx(a.streetAddress), pc = tx(a.postalCode), plaats = tx(a.addressLocality) || tx(a.hasAddressCity);
    var rest = [pc, plaats].filter(Boolean).join(" ");
    return { adres: [straat, rest].filter(Boolean).join(", ").slice(0, 200), postcode: /^\d{5}$/.test(pc) ? pc : "", gemeente: plaats.slice(0, 80) };
  }
  function coordVan(poi) {
    var loc = lijst(poi.isLocatedAt)[0] || {}, g = loc.geo || loc.geoPoint || {};
    var lat = getal(Array.isArray(g.latitude) ? g.latitude[0] : g.latitude != null ? g.latitude : g.lat), lon = getal(Array.isArray(g.longitude) ? g.longitude[0] : g.longitude != null ? g.longitude : g.lon);
    if (lat === null || lon === null || lat < -90 || lat > 90 || lon < -180 || lon > 180) return { lat: null, lon: null };
    return { lat: Math.round(lat * 10000) / 10000, lon: Math.round(lon * 10000) / 10000 };
  }
  // Afkappen op een zinseinde, niet midden in een zin. Past de tekst, dan blijft hij heel. Anders: de laatste volledige zin binnen de grens; is de eerste
  // zin al te lang, dan op een woordgrens met "…". Een oudere, al afgekapte tekst (eindigt op "...") wordt op dezelfde manier teruggebracht.
  function knipBeschrijving(t, max) {
    t = String(t || "").trim(); max = max || MAX_BESCHRIJVING;
    var afgekapt = /(\.\.\.|…)$/.test(t);
    if (afgekapt) t = t.replace(/(\.\.\.|…)$/, "").trim();
    if (t.length <= max && !afgekapt) return t;
    var deel = t.slice(0, max), laatste = -1, re = /[.!?](?=\s|$)/g, m;
    while ((m = re.exec(deel))) laatste = m.index;
    if (laatste >= 0 && (t.length > max || afgekapt)) {
      // bij een tekst die al af was en past: heel laten
      if (!afgekapt && t.length <= max) return t;
      return deel.slice(0, laatste + 1);
    }
    if (t.length <= max && afgekapt) { return /[.!?]$/.test(t) ? t : t.replace(/[\s,;:]+$/, "") + "…"; }
    return deel.replace(/\s+\S*$/, "").replace(/[\s,;:]+$/, "") + "…";
  }
  function beschrijvingVan(poi) {
    var l = lijst(poi.hasDescription);
    for (var k = 0; k < 2; k++) for (var i = 0; i < l.length; i++) {
      var t = schoonTekst(tx(l[i] && l[i][k === 0 ? "description" : "shortDescription"]));
      if (t) return knipBeschrijving(t.slice(0, MAX_BRON_BESCHRIJVING), MAX_BESCHRIJVING);
    }
    return "";
  }
  function prijsVan(poi) {
    var min = null, max = null, gratisTekst = false;
    lijst(poi.offers).forEach(function (o) {
      if (!o) return;
      if (/gratuit|gratis|entr[eé]e libre/i.test(tx(o.textPriceSpecification))) gratisTekst = true;
      lijst(o.priceSpecification).forEach(function (p) {
        if (!p) return;
        [getal(tx(p.minPrice)), getal(tx(p.price)), getal(tx(p.maxPrice))].forEach(function (n) {
          if (n === null || n < 0) return;
          min = min === null ? n : Math.min(min, n); max = max === null ? n : Math.max(max, n);
        });
        if (/gratuit|gratis/i.test(tx(p.name) + " " + tx(p.additionalInformation))) gratisTekst = true;
      });
    });
    function eur(n) { return "€ " + (Math.round(n * 100) / 100).toString().replace(".", ","); }
    if (min !== null && max !== null) {
      if (max === 0) return "Gratis";
      if (min === 0 && gratisTekst) return "Gratis";
      return min === max ? eur(min) : eur(min) + " tot " + eur(max);
    }
    return gratisTekst ? "Gratis" : "";
  }
  function contactVan(poi, veld) {
    var l = lijst(poi.hasContact);
    for (var i = 0; i < l.length; i++) {
      var w = lijst(l[i] && l[i][veld]);
      for (var j = 0; j < w.length; j++) {
        var t = tx(w[j]);
        if (veld === "homepage") { var u = httpsUrl(t); if (u) return u; }
        else if (/^[+0-9 ().\-]{6,25}$/.test(t)) return t;
      }
    }
    return "";
  }
  // takesPlaceAt omzetten naar voorkomens {van, tot, tijd} binnen het venster. Een lange periode met weekdagen wordt per passende dag
  // uitgeschreven; een lange periode zonder weekdagen (seizoen, tentoonstelling) valt weg.
  // Aansluitende losse dagen (zelfde item, bv. za 12 en zo 13 december) worden één voorkomen "tot en met"; een reeks van 2 of 3 dagen, langer niet
  // (een markt die elke dag is, blijft per dag). Idempotent.
  function voegAansluitendSamen(vk) {
    var l = vk.slice().sort(function (a, b) { return a.van < b.van ? -1 : a.van > b.van ? 1 : 0; }), uit = [], i = 0;
    while (i < l.length) {
      var j = i;
      while (j + 1 < l.length && l[j + 1].van === plusDagen(l[j].tot, 1)) j++;
      if (j > i && verschil(l[i].van, l[j].tot) <= 2) { uit.push({ van: l[i].van, tot: l[j].tot, tijd: l[i].tijd }); i = j + 1; }
      else { for (var q = i; q <= j; q++) uit.push(l[q]); i = j + 1; }
    }
    return uit;
  }
  function voorkomensVan(poi, ven) {
    var uit = [], gezien = {};
    function zet(van, tot, tijd) {
      if (tot < ven.van || van > ven.tot) return;
      var k = van + "|" + tot + "|" + tijd; if (gezien[k]) return; gezien[k] = 1; uit.push({ van: van, tot: tot, tijd: tijd });
    }
    lijst(poi.takesPlaceAt).forEach(function (t) {
      if (!t) return;
      var van = tekst(t.startDate).slice(0, 10), tot = tekst(t.endDate).slice(0, 10) || van;
      if (!isoOk(van)) return;
      if (!isoOk(tot) || tot < van) tot = van;
      var tijd = tijdTekst(uur(t.startTime), uur(t.endTime)), span = verschil(van, tot);
      var dagen = lijst(t.appliesOnDay).map(dagIndex).filter(function (x) { return x >= 0; });
      if (span <= MAX_SPAN_PERIODE) { zet(van, tot, tijd); return; }
      if (!dagen.length) return;
      var begin = van > ven.van ? van : ven.van, eind = tot < ven.tot ? tot : ven.tot;
      for (var d = begin, n = 0; d <= eind && n < 70; d = plusDagen(d, 1), n++) if (dagen.indexOf(weekdag(d)) >= 0) zet(d, d, tijd);
    });
    uit.sort(function (a, b) { return a.van < b.van ? -1 : a.van > b.van ? 1 : 0; });
    return uit.slice(0, 40);
  }
  // Een POI van de bron naar een item, of null als het geen bruikbaar evenement is.
  function maakItem(poi, ven) {
    if (!poi || typeof poi !== "object") return null;
    var id = tekst(poi.uuid);
    if (!UUID.test(id)) return null;
    var titel = schoonTekst(tx(poi.label));
    if (!titel || titel.length > 200) return null;
    var s = soortVan(poi.type, titel);
    if (!s) return null;
    var kortTitel = zonderNamen(titel), ingekort = kortTitel !== titel;
    titel = kortTitel;
    var voork = voegAansluitendSamen(voorkomensVan(poi, ven));
    if (!voork.length) return null;
    var ad = adresVan(poi), co = coordVan(poi);
    var producent = schoonTekst(tx(lijst(poi.hasBeenCreatedBy)[0] && (lijst(poi.hasBeenCreatedBy)[0].legalName || lijst(poi.hasBeenCreatedBy)[0].name || lijst(poi.hasBeenCreatedBy)[0].label))).slice(0, 120);
    var bij = tekst(poi.lastUpdate).slice(0, 10);
    return {
      id: id, titel: titel, soort: s.soort, typeLabel: s.label, kort: s.kort, voorkomens: voork, gemeente: ad.gemeente, postcode: ad.postcode, adres: ad.adres,
      lat: co.lat, lon: co.lon, beschrijving: ingekort ? "" : beschrijvingVan(poi), prijs: prijsVan(poi), website: contactVan(poi, "homepage"), telefoon: contactVan(poi, "telephone"),
      producent: producent, bijgewerkt: isoOk(bij) ? bij : ""
    };
  }
  function sleutelVan(it) { return (it.titel + "|" + it.gemeente + "|" + it.voorkomens[0].van).toLowerCase().replace(/[^a-z0-9|]+/g, ""); }
  // Alle POI's van de bron naar items: ontdubbeld, op eerste datum gesorteerd, begrensd.
  function maakItems(objecten, ven, modus) {
    var uit = [], gezien = {}, ids = {};
    lijst(objecten).forEach(function (o) {
      var it = maakItem(o, ven); if (!it || ids[it.id]) return;
      var k = sleutelVan(it); if (gezien[k]) return;
      ids[it.id] = 1; gezien[k] = 1; uit.push(it);
    });
    uit.sort(function (a, b) { return a.voorkomens[0].van < b.voorkomens[0].van ? -1 : a.voorkomens[0].van > b.voorkomens[0].van ? 1 : a.titel < b.titel ? -1 : 1; });
    return uit.slice(0, modus === "dep" ? MAX_ITEMS_DEP : MAX_ITEMS_GEO);
  }

  // ---- de app: antwoord van de tussenlaag valideren
  function leesItem(x) {
    if (!x || typeof x !== "object" || !UUID.test(tekst(x.id)) || !tekst(x.titel)) return null;
    var soort = tekst(x.soort);
    if (!BEELD[soort]) return null;
    // Ook een antwoord dat de server (of een oude cache) nog als feest doorgaf, wordt hier tegen de uitsluitlijst gehouden.
    if (soort === "feest" && FEEST_SOMS_LABELS.indexOf(tekst(x.typeLabel)) >= 0 && !VUURWERK.test(x.titel) && feestAfgewezen(x.titel)) return null;
    var typeLabelIn = tekst(x.typeLabel), kortIn = tekst(x.kort);
    // Ook een oud antwoord uit de cache dat een Festival of Concert nog als muziek doorgaf, wordt opnieuw ingedeeld (02-12-2026).
    if (soort === "concert" && (typeLabelIn === "Festival" || typeLabelIn === "Concert")) {
      var mi2 = muziekIndeling(typeLabelIn, schoonTekst(x.titel));
      if (!mi2) return null;
      soort = mi2.soort; typeLabelIn = mi2.label; kortIn = mi2.kort;
      if (!BEELD[soort]) return null;
    }
    var voork = (Array.isArray(x.voorkomens) ? x.voorkomens : []).filter(function (v) { return v && isoOk(v.van) && isoOk(v.tot) && v.tot >= v.van; })
      .map(function (v) { return { van: v.van, tot: v.tot, tijd: tekst(v.tijd).slice(0, 40) }; });
    voork = voegAansluitendSamen(voork);
    if (!voork.length) return null;
    var lat = getal(x.lat), lon = getal(x.lon), titelRuw = schoonTekst(x.titel), titelKort = zonderNamen(titelRuw);
    return {
      id: tekst(x.id), titel: titelKort, soort: soort, typeLabel: typeLabelIn || "Evenement", kort: kortIn || typeLabelIn || "Evenement",
      voorkomens: voork, gemeente: tekst(x.gemeente), postcode: /^\d{5}$/.test(tekst(x.postcode)) ? tekst(x.postcode) : "", adres: tekst(x.adres),
      lat: lat !== null && lon !== null ? lat : null, lon: lat !== null && lon !== null ? lon : null, beschrijving: titelKort !== titelRuw ? "" : knipBeschrijving(tekst(x.beschrijving), MAX_BESCHRIJVING), prijs: tekst(x.prijs).slice(0, 60),
      website: httpsUrl(x.website), telefoon: /^[+0-9 ().\-]{6,25}$/.test(tekst(x.telefoon)) ? tekst(x.telefoon) : "", producent: tekst(x.producent), bijgewerkt: isoOk(tekst(x.bijgewerkt)) ? tekst(x.bijgewerkt) : ""
    };
  }
  function leesAntwoord(j) {
    if (!j || typeof j !== "object" || !Array.isArray(j.items)) return null;
    var ids = {};
    return { bijgewerkt: tekst(j.bijgewerkt), onvolledig: !!j.onvolledig, items: j.items.map(leesItem).filter(function (i) { if (!i || ids[i.id]) return false; ids[i.id] = 1; return true; }) };
  }
  function aanvraagUrl(p) {
    var v = valideer(p); if (!v) return "";
    return v.modus === "dep" ? PROXY + "?dep=" + encodeURIComponent(v.dep) + "&dagen=" + v.dagen : PROXY + "?lat=" + v.lat + "&lon=" + v.lon + "&r=" + v.r + "&dagen=" + v.dagen;
  }

  // ---- afstand
  function afstandKm(a, b, c, d) {
    if ([a, b, c, d].some(function (x) { return typeof x !== "number" || !isFinite(x); })) return null;
    var R = 6371, rad = Math.PI / 180, dLat = (c - a) * rad, dLon = (d - b) * rad;
    var h = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(a * rad) * Math.cos(c * rad) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
  }
  function afstandTekst(km) { return km === null || km === undefined ? "" : km < 1 ? "minder dan 1 km" : Math.round(km) + " km"; }
  function metAfstand(items, o) {
    return items.map(function (it) {
      var km = o && typeof o.lat === "number" && it.lat !== null ? afstandKm(o.lat, o.lon, it.lat, it.lon) : null;
      if (it.ver) { // alleen om te sorteren, nooit als km getoond: met postcode het middelpunt van het departement (benadering), zonder postcode het werkgebied
        var dc = it.ver.dep && o && o.centra ? o.centra[it.ver.dep] : null;
        km = o && typeof o.lat === "number" ? (dc ? afstandKm(o.lat, o.lon, dc[0], dc[1]) : it.ver.werk ? afstandKm(o.lat, o.lon, it.ver.werk.lat, it.ver.werk.lon) : null) : null;
      }
      return Object.assign({}, it, { km: km });
    });
  }

  // ---- afstand kiezen (03-12-2026): evenementen rond een punt, hemelsbreed, ook over de departementsgrens
  // De bron levert alleen per departement (cache-vriendelijk). Welke buurdepartementen je erbij haalt, beslist het middelpunt van het departement:
  // ligt dat binnen straal + BUREN_MARGE km van het gekozen punt, dan kan er een deel van het departement binnen de straal liggen. De marge is de
  // typische halve breedte van een groot departement (ruim 40 km gemiddeld, tot ruim 70 km bij de grootste); gemeten 02-12-2026 op de fixtures in
  // tests/ (zie test/streek-afstand.test.mjs) is er geen item binnen de straal van een departement dat buiten deze regel valt.
  var STRALEN = [20, 30, 50], STRAAL_STANDAARD = 30, BUREN_MARGE = 70, BUREN_MAX = 10;
  function geldigeStraal(n) { n = parseInt(n, 10); return STRALEN.indexOf(n) >= 0 ? n : STRAAL_STANDAARD; }
  function volgendeStraal(n) { var i = STRALEN.indexOf(parseInt(n, 10)); return i >= 0 && i < STRALEN.length - 1 ? STRALEN[i + 1] : 0; }
  // Lege weekenduitkomst (03-12-2026, besluit opdrachtgever keuze A): bij een gekozen straal (20, 30, 50) in afstandstaal, nooit met het departement of de buurdepartementen;
  // bij straal 0 (hele departement) de departementstekst en de knop naar de buurdepartementen. o: {straal, depTxt, groepNaam, alleAantal (evenementen in het weekend zonder soortfilter, 0 = geen of zelfde lijst), welVerder, buurNamen}
  // Geeft {kop, uitwegen:[{id, titel, sub}]}; id is "alles", "verder", "vergroot" of "buren" (de klik regelt de aanroeper).
  function leegWeekend(o) {
    var straal = STRALEN.indexOf(parseInt(o.straal, 10)) >= 0 ? parseInt(o.straal, 10) : 0, gn = o.groepNaam || "";
    var kop = (straal ? "Binnen " + straal + " km" : "In " + o.depTxt) + " staat dit weekend niets" + (gn ? " bij " + gn : "") + ".";
    var uit = [], n = o.alleAantal || 0;
    if (n > 0) uit.push({id:"alles", titel:"Toon alle soorten dit weekend", sub:(n === 1 ? "1 evenement" : n + " evenementen") + (straal ? " binnen " + straal + " km" : " in " + o.depTxt)});
    if (o.welVerder) uit.push({id:"verder", titel:"Kijk verder vooruit", sub:(gn || "Evenementen") + " in de komende vier weken"});
    if (straal) { var v = volgendeStraal(straal); uit.push({id:"vergroot", titel:v ? "Vergroot naar " + v + " km" : "Bekijk het hele departement", sub:""}); }
    else if (o.buurNamen && o.buurNamen.length) uit.push({id:"buren", titel:"Kijk ook in de buurdepartementen", sub:o.buurNamen.join(", ")});
    return {kop:kop, uitwegen:uit};
  }
  // Departementen (zonder het eigen) waarvan het middelpunt binnen straal + marge van het centrum ligt, dichtstbijzijnde eerst, hooguit max.
  function burenBinnen(centrum, straal, centra, eigen, marge, max) {
    if (!centrum || typeof centrum.lat !== "number" || typeof centrum.lon !== "number" || !centra || !(straal > 0)) return [];
    var grens = straal + (marge === undefined ? BUREN_MARGE : marge), uit = [];
    Object.keys(centra).forEach(function (n) {
      var c = centra[n]; if (n === eigen || !depOk(n) || !Array.isArray(c)) return;
      var km = afstandKm(centrum.lat, centrum.lon, c[0], c[1]);
      if (km !== null && km <= grens) uit.push({ n: n, km: km });
    });
    uit.sort(function (a, b) { return a.km - b.km || (a.n < b.n ? -1 : 1); });
    return uit.slice(0, max === undefined ? BUREN_MAX : max).map(function (x) { return x.n; });
  }
  // Houd wat binnen de straal ligt. Een item zonder coordinaten (en niet van een vereniging met werkgebied) telt alleen in het eigen departement.
  // Een verenigingsitem zonder postcode volgt de bestaande regel (de aanroeper geeft alleen die van het eigen departement mee); met postcode alleen het eigen departement.
  function filterStraal(items, centrum, straal, eigen) {
    return (items || []).filter(function (it) {
      if (!it) return false;
      if (it.ver) return !it.ver.dep || it.ver.dep === eigen;
      if (typeof it.lat === "number" && typeof it.lon === "number" && centrum && typeof centrum.lat === "number") {
        var km = afstandKm(centrum.lat, centrum.lon, it.lat, it.lon);
        return km !== null && km <= straal;
      }
      return !!eigen && depVoorPostcode(it.postcode) === eigen;
    });
  }
  // Verenigingsevenementen binnen de straal (03-12-2026, besluit opdrachtgever: ook uit buurdepartementen). Het eigen departement werkt zoals voorheen (verVoorDep).
  // Met postcode in een ander departement: het middelpunt van dat departement (streek.centra, benadering: het middelpunt van de gemeente is niet bekend) binnen de straal.
  // Zonder postcode: het werkgebied (lat, lon, radius_km) raakt de cirkel rond het gekozen middelpunt (afstand tussen middelpunten <= straal + radius_km).
  function verInStraal(items, centrum, straal, eigen, centra, vandaag) {
    return (items || []).filter(function (it) {
      if (!it || !it.ver || (vandaag && it.voorkomens[0].tot < vandaag)) return false;
      if (verInDep(it, eigen, centra)) return true;
      if (!centrum || typeof centrum.lat !== "number" || !(straal > 0)) return false;
      if (it.ver.dep) { var c = centra && centra[it.ver.dep]; var km = c ? afstandKm(centrum.lat, centrum.lon, c[0], c[1]) : null; return km !== null && km <= straal; }
      var w = it.ver.werk; if (!w) return false;
      var d = afstandKm(centrum.lat, centrum.lon, w.lat, w.lon); return d !== null && d <= straal + w.radius;
    });
  }
  // Ontdubbelen: zelfde id, of dezelfde genormaliseerde titel op dezelfde begindatum in dezelfde gemeente (dezelfde markt in twee plaatsen blijft staan).
  function ontdubbel(items) {
    var ids = {}, sl = {};
    return (items || []).filter(function (it) {
      if (!it || ids[it.id]) return false; ids[it.id] = 1;
      var k = norm(it.titel) + "|" + (it.voorkomens && it.voorkomens[0] ? it.voorkomens[0].van : "") + "|" + norm(it.gemeente);
      if (sl[k]) return false; sl[k] = 1; return true;
    });
  }

  // ---- indeling in dagen en weekend
  function weekendVan(vandaag) {
    var wd = weekdag(vandaag), zat = wd <= 5 ? plusDagen(vandaag, 5 - wd) : plusDagen(vandaag, -1), zon = plusDagen(zat, 1);
    return { van: wd === 6 ? vandaag : zat, tot: zon, vrijdag: wd <= 4 ? plusDagen(vandaag, 4 - wd) : "", maandagDaarna: plusDagen(zon, 1) };
  }
  // Een voorkomen van één dag is één regel op die dag. Een voorkomen dat langer dan één dag duurt (een winkelactie, een kerstmarkt van drie weken,
  // een tentoonstelling) staat maar één keer: op zijn eerste dag in het venster, met "tot en met <dag>". Liep het al vóór het venster, dan staat het niet
  // in de dagen maar onder "Loopt al" (zie looptAl). Zo staat een actie van drie weken niet op elke dag opnieuw.
  function dagRegels(it, ven) {
    var uit = [], gezien = {};
    it.voorkomens.forEach(function (v) {
      var meer = v.tot > v.van && verschil(v.van, v.tot) >= 1;
      if (v.tot < ven.van || v.van > ven.tot) return;
      if (meer && v.van < ven.van) return; // loopt al: niet op een dag
      var iso = v.van, k = iso + "|" + (meer ? v.tot : v.tijd); if (gezien[k]) return; gezien[k] = 1; // dezelfde periode met andere tijden telt één keer
      uit.push({ iso: iso, tijd: v.tijd, tot: meer ? v.tot : "", item: it });
    });
    return uit;
  }
  // Voorkomens die al liepen vóór het venster begon en er nog in doorlopen (meer dan een dag lang). Eén regel per item, de eerstvolgende einddatum telt.
  function looptAl(it, ven) {
    var best = null;
    it.voorkomens.forEach(function (v) {
      if (v.tot > v.van && v.van < ven.van && v.tot >= ven.van && (!best || v.tot < best.tot)) best = v;
    });
    return best ? { iso: ven.van, tijd: best.tijd, tot: best.tot, item: it } : null;
  }
  function sorteerRegels(r) {
    r.sort(function (a, b) {
      if (a.iso !== b.iso) return a.iso < b.iso ? -1 : 1;
      var ra = a.item.ver && !a.item.ver.dep ? 1 : 0, rb = b.item.ver && !b.item.ver.dep ? 1 : 0; // regio-items (vereniging zonder postcode) achteraan binnen de dag
      if (ra !== rb) return ra - rb;
      var ka = a.item.km, kb = b.item.km;
      if (ka !== null && kb !== null && ka !== undefined && kb !== undefined && Math.abs(ka - kb) > 0.05) return ka - kb;
      return a.tijd < b.tijd ? -1 : a.tijd > b.tijd ? 1 : a.item.titel < b.item.titel ? -1 : 1;
    });
    return r;
  }
  function dagGroepen(regels) {
    var uit = [], huidig = null;
    regels.forEach(function (r) {
      if (!huidig || huidig.iso !== r.iso) { huidig = { iso: r.iso, kop: hoofdletter(dagNaam(r.iso)), rijen: [] }; uit.push(huidig); }
      huidig.rijen.push(r);
    });
    return uit;
  }
  function filterGroep(items, groep) { return !groep || groep === "alles" ? items : items.filter(function (i) { return groepVan(i.soort) === groep; }); }
  // Indeling van het volledige scherm. items = al met afstand en op groep gefilterd.
  function indeling(items, vandaag, dagen) {
    var ven = venster(vandaag, dagen || 30), w = weekendVan(vandaag), regels = [], loopt = [];
    items.forEach(function (it) { regels = regels.concat(dagRegels(it, ven)); var l = looptAl(it, ven); if (l) loopt.push(l); });
    loopt.sort(function (a, b) { return a.tot < b.tot ? -1 : a.tot > b.tot ? 1 : a.item.titel < b.item.titel ? -1 : 1; });
    sorteerRegels(regels);
    var voor = [], weekend = [], volgende = [], later = [];
    regels.forEach(function (r) {
      if (w.vrijdag && r.iso <= w.vrijdag) voor.push(r);
      else if (r.iso <= w.tot) weekend.push(r);
      else if (r.iso < plusDagen(w.maandagDaarna, 7)) volgende.push(r);
      else later.push(r);
    });
    return { voor: dagGroepen(voor), loopt: loopt, looptAantal: loopt.length, voorAantal: new Set(voor.map(function (r) { return r.item.id; })).size, voorKop: w.vrijdag === vandaag ? T.voorVandaag : T.voorWeekend, weekend: dagGroepen(weekend), volgende: dagGroepen(volgende), later: dagGroepen(later),
      weekendAantal: new Set(weekend.map(function (r) { return r.item.id; })).size, totaal: regels.length };
  }
  // De kaart in Chez moi: hooguit n evenementen van dit weekend, dichtstbij eerst; leeg: de eerstvolgende na het weekend.
  function weekendKaart(items, vandaag, n) {
    var w = weekendVan(vandaag), ven = { van: w.van, tot: w.tot }, perItem = {};
    items.forEach(function (it) {
      var r = sorteerRegels(dagRegels(it, ven)); if (!r.length) return;
      var dg = []; r.forEach(function (x) { for (var d = x.iso, n = 0; d <= (x.tot && x.tot < w.tot ? x.tot : x.tot ? w.tot : x.iso) && n < 3; d = plusDagen(d, 1), n++) dg.push(d); });
      perItem[it.id] = { item: it, dagen: dg, tijd: r[0].tijd };
    });
    var lijstje = Object.keys(perItem).map(function (k) { return perItem[k]; });
    lijstje.sort(function (a, b) {
      var ka = a.item.km, kb = b.item.km;
      if (ka !== null && ka !== undefined && kb !== null && kb !== undefined && ka !== kb) return ka - kb;
      return a.item.titel < b.item.titel ? -1 : 1;
    });
    function dagTekst(dagen) {
      var z = dagen.some(function (d) { return weekdag(d) === 5; }), s = dagen.some(function (d) { return weekdag(d) === 6; });
      return z && s ? "zaterdag en zondag" : z ? "zaterdag" : "zondag";
    }
    var rijen = lijstje.slice(0, n || 3).map(function (x) { return { item: x.item, dag: dagTekst(x.dagen) }; });
    var volgende = null;
    if (!rijen.length) {
      var ven2 = { van: plusDagen(w.tot, 1), tot: plusDagen(vandaag, 60) }, alle = [];
      items.forEach(function (it) { alle = alle.concat(dagRegels(it, ven2)); });
      sorteerRegels(alle);
      if (alle.length) volgende = { item: alle[0].item, dag: dagNaam(alle[0].iso) };
    }
    return { rijen: rijen, aantal: lijstje.length, volgende: volgende };
  }

  // ---- teksten voor het evenement
  function wanneerTekst(it) {
    var v = it.voorkomens[0];
    var dag = v.tot > v.van ? "Van " + dagNaam(v.van) + " tot en met " + dagNaam(v.tot) : hoofdletter(dagNaam(v.van));
    return dag + (v.tijd ? ", " + v.tijd : "");
  }
  function latereTekst(it) {
    var m = it.voorkomens.slice(1, 6).map(function (v) { return dagNaam(v.van) + (v.tot > v.van ? " tot en met " + dagNaam(v.tot) : ""); });
    return m.length ? "Daarna ook op " + m.join(", ") + (it.voorkomens.length > 6 ? " en nog meer data" : "") + "." : "";
  }
  function bronTekst(it) {
    if (it.ver) return T.verBron(it.ver.naam);
    if (it.qfp) return qfpBronTekst(it);
    var wie = it.producent || "een office de tourisme";
    return "Bron: " + wie + " via DATAtourisme" + (it.bijgewerkt ? ", bijgewerkt " + datumKort(it.bijgewerkt) : "") + ". " + T.controle;
  }
  function kaartUrl(it) {
    if (it.ver) { var qv = it.ver.kaart ? (it.adres || it.gemeente) : ""; return qv ? "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(qv) : ""; }
    if (it.lat !== null && it.lon !== null) return "https://www.google.com/maps/search/?api=1&query=" + it.lat + "," + it.lon;
    var q = [it.adres, it.gemeente].filter(Boolean).join(" ");
    return q ? "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(q) : "";
  }

  // ---- departementen (data staat in modules.json: departementen en streek.buren)
  function norm(s) { s = String(s || "").toLowerCase(); try { s = s.normalize("NFD").replace(/[̀-ͯ]/g, ""); } catch (e) {} return s.replace(/[^a-z0-9]+/g, " ").trim(); }
  function depNaam(deps, nr) { return deps && deps[nr] ? deps[nr] : ""; }
  function depLabel(deps, nr) { var n = depNaam(deps, nr); return n ? n + " (" + nr + ")" : nr ? "Departement " + nr : ""; }
  function depVoorPostcode(pc) {
    pc = tekst(pc); if (!/^\d{5}$/.test(pc)) return "";
    if (/^9[78]\d/.test(pc)) return pc.slice(0, 3);
    if (pc.slice(0, 2) === "20") return +pc < 20200 ? "2A" : "2B";
    return pc.slice(0, 2);
  }
  function zoekDeps(deps, q) {
    var n = norm(q); if (!n) return [];
    return Object.keys(deps || {}).filter(function (k) { return norm(deps[k]).indexOf(n) >= 0 || k.toLowerCase().indexOf(n) === 0; })
      .sort(function (a, b) { return a < b ? -1 : 1; });
  }
  function alleDeps(deps) { return Object.keys(deps || {}).filter(function (k) { return k !== "20"; }).sort(function (a, b) { return a < b ? -1 : a > b ? 1 : 0; }); }
  function buurDeps(buren, eigen) { return (buren && buren[eigen] || []).slice(); }
  // Het departement bij een gevonden plaats: geo.api.gouv.fr geeft codeDepartement. Een ongeldig nummer geeft "".
  function depOk(nr) { nr = String(nr || "").toUpperCase(); return DEP.test(nr) ? nr : ""; }

  // ---- Evenementen van Nederlandse verenigingen (verenigingenkalender van Nederlanders.fr, alleen gelezen, nooit gewijzigd)
  // verenigingen.json: {verenigingen:[{id, naam, afkorting, website, agenda_url, status, events:[{datum, titel, plaats, tijd, type, bron}]}]}
  // locaties.json: {<vereniging-id>: {lat, lon, radius_km, locatie_label}}. Zelfde itemvorm als de DATAtourisme-items, met het extra veld ver.
  var HTML_ENT = { amp: "&", quot: '"', apos: "'", lt: "<", gt: ">", nbsp: " ", rsquo: "’", lsquo: "‘", ldquo: "“", rdquo: "”", eacute: "é", egrave: "è", ecirc: "ê", agrave: "à", ccedil: "ç" };
  function ontsnap(s) {
    return String(s == null ? "" : s).replace(/&#(\d+);/g, function (m, n) { n = +n; return n > 0 && n < 65536 ? String.fromCharCode(n) : " "; })
      .replace(/&#x([0-9a-f]+);/gi, function (m, n) { n = parseInt(n, 16); return n > 0 && n < 65536 ? String.fromCharCode(n) : " "; })
      .replace(/&([a-z]+);/gi, function (m, n) { return Object.prototype.hasOwnProperty.call(HTML_ENT, n.toLowerCase()) ? HTML_ENT[n.toLowerCase()] : m; });
  }
  function verSchoon(s) { return ontsnap(String(s == null ? "" : s).replace(/<[^>]*>/g, " ")).replace(/\s*[–—]\s*/g, ", ").replace(/\s+/g, " ").trim(); }
  var PLAATS_LEEG = /^(niet vermeld|n\.?\s?n\.?\s?b\.?|nnb|onbekend|nog niet bekend|plaats nog te bevestigen|volgt|tbd|nader te bepalen)$/i;
  function verPlaats(raw) {
    var s = verSchoon(raw).replace(/[,;.\s]+$/, "");
    return !s || PLAATS_LEEG.test(s) ? "" : s.slice(0, 160);
  }
  function verPostcode(plaats) { var m = /(?:^|\D)(\d{5})(?!\d)/.exec(plaats || ""); return m && depOk(depVoorPostcode(m[1])) ? m[1] : ""; }
  function verGemeente(plaats) {
    if (!plaats) return "";
    var m = /\b\d{5}\s+([^,.()\d]+)/.exec(plaats);
    if (m && m[1].trim().length <= 40) return m[1].trim();
    var d = plaats.split(",")[0].trim();
    return d.length <= 30 && !/[\d()]/.test(d) ? d : "";
  }
  function verTijd(raw) {
    var s = tekst(raw), m;
    if (!s) return "";
    if (/^hele dag$/i.test(s)) return "hele dag";
    if ((m = /^(\d{1,2}):(\d{2})\s*[-–]\s*(\d{1,2}):(\d{2})$/.exec(s))) {
      var a = ("0" + m[1]).slice(-2) + ":" + m[2], b = ("0" + m[3]).slice(-2) + ":" + m[4];
      if (a === "00:00" && b === "00:00") return "";
      return a === b ? a : a + " tot " + b;
    }
    if ((m = /^vanaf\s+(\d{1,2}):(\d{2})/i.exec(s))) return "vanaf " + ("0" + m[1]).slice(-2) + ":" + m[2];
    if ((m = /^ca\.?\s*(\d{1,2}):(\d{2})/i.exec(s))) return "ca. " + ("0" + m[1]).slice(-2) + ":" + m[2];
    if ((m = /^(\d{1,2}):(\d{2})$/.exec(s))) return ("0" + m[1]).slice(-2) + ":" + m[2];
    return "";
  }
  function verSlug(s) { return norm(s).replace(/ /g, "-").slice(0, 40).replace(/-+$/, ""); }
  function verLocatie(loc, id) {
    var l = loc && typeof loc === "object" ? loc[id] : null;
    if (!l || typeof l !== "object") return null;
    var la = getal(l.lat), lo = getal(l.lon), r = getal(l.radius_km);
    if (la === null || lo === null || r === null || r <= 0 || Math.abs(la) > 90 || Math.abs(lo) > 180) return null;
    return { lat: la, lon: lo, radius: r, label: verSchoon(l.locatie_label).slice(0, 80) };
  }
  // Beide bestanden naar items. Null als het eerste bestand onbruikbaar is; het tweede (locaties) mag ontbreken.
  function verLees(j, locJ, vandaag) {
    if (!j || typeof j !== "object" || !Array.isArray(j.verenigingen)) return null;
    var uit = [], ids = {};
    j.verenigingen.forEach(function (v) {
      if (!v || typeof v !== "object" || tekst(v.status).toLowerCase() !== "actief") return;
      var vid = tekst(v.id), naam = verSchoon(v.naam).slice(0, 80);
      if (!/^[a-z0-9-]{1,60}$/.test(vid) || !naam || !Array.isArray(v.events)) return;
      var afk = verSchoon(v.afkorting).slice(0, 24) || naam, agenda = httpsUrl(v.agenda_url) || httpsUrl(v.website), werk = verLocatie(locJ, vid);
      v.events.forEach(function (e) {
        if (!e || typeof e !== "object" || !isoOk(tekst(e.datum)) || tekst(e.datum) < vandaag) return;
        var titelOrig = verSchoon(e.titel).slice(0, 200);
        if (!titelOrig) return;
        var titel = zonderNamen(titelOrig); // geen namen van privépersonen bij een doop of uitvaart; het id blijft op de oorspronkelijke titel gebaseerd (stabiele links)
        var plaats = verPlaats(e.plaats), pc = verPostcode(plaats), id = "ver-" + vid + "-" + tekst(e.datum) + "-" + (verSlug(titelOrig) || "evenement"), n = 2;
        while (ids[id]) id = id.replace(/-\d+$/, "") + "-" + (n++);
        ids[id] = 1;
        uit.push({
          id: id, titel: titel, soort: "vereniging", typeLabel: afk, kort: "Vereniging " + afk,
          voorkomens: [{ van: tekst(e.datum), tot: tekst(e.datum), tijd: verTijd(e.tijd) }], gemeente: verGemeente(plaats), postcode: pc, adres: plaats,
          lat: null, lon: null, beschrijving: "", prijs: "", website: agenda, telefoon: "", producent: naam, bijgewerkt: "",
          ver: { id: vid, naam: naam, afk: afk, dep: pc ? depVoorPostcode(pc) : "", werk: werk, kaart: !!plaats && !/^online\b/i.test(plaats) }
        });
      });
    });
    var perVer = {};
    uit.forEach(function (i) { if (i.ver.dep) (perVer[i.ver.id] = perVer[i.ver.id] || {})[i.ver.dep] = 1; });
    uit.forEach(function (i) { i.ver.deps = Object.keys(perVer[i.ver.id] || {}); });
    uit.sort(function (a, b) { return a.voorkomens[0].van < b.voorkomens[0].van ? -1 : a.voorkomens[0].van > b.voorkomens[0].van ? 1 : a.id < b.id ? -1 : 1; });
    return uit;
  }
  // Staat dit evenement in dit departement? Met postcode: alleen als de postcode erin ligt. Zonder postcode: als het middelpunt van het departement
  // (streek.centra) binnen de straal van het werkgebied van de vereniging valt. Vereniging zonder werkgebied: alleen met postcode.
  function verInDep(it, dep, centra) {
    if (!it || !it.ver || !dep) return false;
    if (it.ver.dep) return it.ver.dep === dep;
    var w = it.ver.werk, c = centra && centra[dep];
    if (!w) return false;
    if ((it.ver.deps || []).indexOf(dep) >= 0) return true; // de vereniging heeft zelf een evenement met postcode in dit departement: daar is ze actief
    return !!c && afstandKm(c[0], c[1], w.lat, w.lon) <= w.radius;
  }
  function verVoorDep(items, dep, centra, vandaag) {
    return (items || []).filter(function (it) { return it && it.ver && (!vandaag || it.voorkomens[0].tot >= vandaag) && verInDep(it, dep, centra); });
  }
  function verRegioTekst(it) { return it && it.ver && !it.ver.dep && it.ver.werk ? T.verRegio(it.ver.afk) : ""; }

  // ---- Que faire à Paris ? (Ville de Paris, Opendatasoft Explore v2.1, licentie ODbL): tweede bron voor departement 75, rechtstreeks uit de browser
  // Velden (gemeten 02-12-2026, 3300 records): id, url, title, lead_text, occurrences ("<start>_<einde>;<start>_<einde>", lokale tijd; de offset in de tekst is niet
  // betrouwbaar, dus alleen de lokale datum en tijd tellen), address_zipcode, address_city, address_street, address_name, lat_lon {lat, lon}, price_type
  // (gratuit | payant | gratuit sous condition), qfap_tags ("Concert;Festival"), contact_organisation_name, updated_at. Records zonder occurrences hebben geen datum.
  var QFP = {
    basis: "https://opendata.paris.fr/api/explore/v2.1/catalog/datasets/que-faire-a-paris-/records",
    velden: ["id", "url", "title", "lead_text", "occurrences", "address_name", "address_street", "address_zipcode", "address_city", "lat_lon", "price_type", "qfap_tags", "contact_organisation_name", "updated_at"],
    tags: ["Concert", "Festival", "Spectacle", "Théâtre", "Danse", "Expo", "Art contemporain", "Brocante", "Cirque", "Humour", "Salon", "Ecrans", "Photo", "Peinture", "Street-art", "Gourmand", "Nuit"],
    titels: ["Noël", "marché", "brocante", "vide-grenier", "fête", "réveillon", "feu d", "carnaval", "puces"],
    pagina: 100, maxPaginas: 10, dagen: 30, maxPeriode: 92, maxVoorkomens: 8
  };
  var QFP_BRON = "Bron: Que faire à Paris ?, Ville de Paris (ODbL)";
  // Aanvraag voor een pagina. Alleen Parijs (postcode 75...), alleen de relevante tags of titels, en records waarvan de periode het venster raakt.
  // De server kan niet precies op de losse voorkomens filteren ("occurrences like" is een zoekopdracht op woorden, geen datumfilter): de exacte filtering
  // op voorkomens in het venster gebeurt in qfpItem. Volgorde: einddatum, dan id (stabiel bij pagineren; wat het eerst afloopt staat vooraan, een
  // tentoonstelling van maanden achteraan als het plafond bereikt wordt).
  function qfpUrl(ven, offset, limit) {
    var tg = QFP.tags.map(function (t) { return 'qfap_tags like "%' + t + '%"'; }).concat(QFP.titels.map(function (t) { return 'title like "%' + t + '%"'; })).join(" OR ");
    var where = 'startswith(address_zipcode,"75") AND (' + tg + ") AND date_end >= date'" + ven.van + "' AND date_start <= date'" + ven.tot + "'";
    return QFP.basis + "?select=" + encodeURIComponent(QFP.velden.join(",")) + "&where=" + encodeURIComponent(where) + "&order_by=" + encodeURIComponent("date_end,id") + "&limit=" + (limit || QFP.pagina) + "&offset=" + (offset || 0);
  }
  function qfpVenster(vandaag) { return { van: vandaag, tot: plusDagen(vandaag, QFP.dagen) }; }
  function qfpTags(r) { return tekst(r && r.qfap_tags).split(";").map(function (x) { return x.trim(); }).filter(Boolean); }
  // Soort en label uit titel en tags. Volgorde: kerstmarkt, brocante, markt, muziek, feest (witlijst), cultuur. null = geen uitgaan (workshop, lezing, sport, enz.).
  var QFP_GEEN = /\b(atelier|ateliers|cours|stage|stages|initiation|visites?|conf[eé]rences?|rencontres?|permanence|formation|lectures?|club|b[eé]b[eé]s?|pilates|yoga|gym|jeu concours)\b/i;
  var QFP_FEEST = /\bf[eê]tes?\b|r[eé]veillon|feux? d.?artifice|carnaval|guinguette|\bbals?\b|nouvel an|saint[- ]sylvestre|illuminations|f[eê]tes de fin d/i;
  var QFP_CULTUURTAGS = ["Concert", "Festival", "Spectacle", "Spectacle musical", "Théâtre", "Danse", "Expo", "Art contemporain", "Peinture", "Photo", "Street-art", "Cirque", "Humour", "Ecrans"];
  function qfpSoort(tags, titel) {
    var t = tekst(titel), n = normTitel(t), has = function (x) { return tags.indexOf(x) >= 0; };
    var cultuurTag = QFP_CULTUURTAGS.some(has);
    if (/march[eé]s?[^.]{0,40}no[eë]l|no[eë]l[^.]{0,20}march[eé]s?|village de no[eë]l/i.test(t) && !has("Littérature") && !has("Conférence")) return { soort: "kerstmarkt", label: "Kerstmarkt", kort: "Kerstmarkt" };
    if (/vide[- ]?(grenier|maison|dressing|jardin)/i.test(t)) return { soort: "brocante", label: "Rommelmarkt (vide-grenier)", kort: "Vide-grenier" };
    if (/brocante|\bpuces\b|braderie|bourse aux|troc\b/i.test(t) && !QFP_GEEN.test(t)) return { soort: "brocante", label: "Brocante", kort: "Brocante" };
    // alleen met accent: "marche" zonder accent is wandelen (Marche sportive)
    if (/\bmarch[é]s?(?![a-zà-ÿ])/i.test(t) && !QFP_GEEN.test(t) && !has("Concert")) return { soort: "markt", label: "Markt", kort: "Markt" };
    if (has("Salon") && /salon|foire|bourse|march[eé]/i.test(t) && !QFP_GEEN.test(t)) return { soort: "markt", label: "Salon of beurs", kort: "Salon" };
    if (QFP_GEEN.test(t) && !has("Concert")) return null; // workshops, cursussen, lezingen en rondleidingen zijn geen uitgaan
    if (has("Concert") || has("Festival")) return has("Festival") ? { soort: "concert", label: "Festival", kort: "Festival" } : { soort: "concert", label: "Concert", kort: "Concert" };
    if (QFP_FEEST.test(t) && (!cultuurTag || /r[eé]veillon|feux? d.?artifice|carnaval|guinguette|\bbals?\b|nouvel an|saint[- ]sylvestre/i.test(t))) {
      if (VUURWERK.test(t)) return { soort: "feest", label: "Vuurwerk", kort: "Vuurwerk" };
      return { soort: "feest", label: "Feest", kort: "Feest" };
    }
    var c = null;
    if (has("Théâtre")) c = ["Theater", "Theater"];
    else if (has("Danse")) c = ["Dans", "Dans"];
    else if (has("Cirque")) c = ["Circus", "Circus"];
    else if (has("Humour")) c = ["Comedy", "Comedy"];
    else if (has("Spectacle musical") || has("Spectacle")) c = ["Voorstelling", "Voorstelling"];
    else if (has("Ecrans")) c = ["Film", "Film"];
    else if (has("Expo") || has("Art contemporain") || has("Peinture") || has("Photo") || has("Street-art")) c = ["Tentoonstelling", "Expo"];
    if (!c) return null;
    var cl = cultuurLabel(t, c);
    return { soort: "cultuur", label: cl[0], kort: cl[1] };
  }
  // "2026-12-16T16:00:00+02:00_2026-12-16T16:45:00+02:00;..." naar [{van, tot, tijd}]. Een einde vlak na middernacht hoort bij dezelfde dag.
  function qfpOccurrences(occ) {
    var uit = [];
    tekst(occ).split(";").forEach(function (o) {
      var p = o.split("_"), a = tekst(p[0]), b = tekst(p[1]);
      var van = a.slice(0, 10), tot = (b || a).slice(0, 10);
      if (!isoOk(van)) return;
      if (!isoOk(tot) || tot < van) tot = van;
      var u1 = uur(a), u2 = uur(b);
      if (tot > van && u2 && u2 < "06:00" && verschil(van, tot) === 1) tot = van;
      uit.push({ van: van, tot: tot, tijd: u1 === "00:00" && (!u2 || u2 === "00:00" || u2 === "23:59") ? "" : tijdTekst(u1, tot === van || verschil(van, tot) >= 1 ? u2 : "") });
    });
    return uit;
  }
  // Voorkomens binnen het venster. Tot 8 voorkomens: elk apart. Meer (een tentoonstelling of een reeks voorstellingen die elke dag loopt): één periode
  // van het eerste tot het laatste voorkomen als dat hoogstens 92 dagen beslaat, anders de eerste 8 in het venster.
  function qfpVoorkomens(occ, ven) {
    var alle = qfpOccurrences(occ);
    if (!alle.length) return [];
    var w = alle.filter(function (v) { return v.tot >= ven.van && v.van <= ven.tot; });
    if (!w.length) return [];
    if (w.length <= QFP.maxVoorkomens) return w;
    var eerste = alle.reduce(function (m, v) { return v.van < m ? v.van : m; }, alle[0].van), laatste = alle.reduce(function (m, v) { return v.tot > m ? v.tot : m; }, alle[0].tot);
    if (verschil(eerste, laatste) <= QFP.maxPeriode) return [{ van: eerste, tot: laatste, tijd: "" }];
    w.sort(function (a, b) { return a.van < b.van ? -1 : a.van > b.van ? 1 : 0; });
    return w.slice(0, QFP.maxVoorkomens);
  }
  function qfpGemeente(zip) {
    var m = /^75(0\d\d)$/.exec(tekst(zip)), n = m ? parseInt(m[1], 10) : 0;
    return n >= 1 && n <= 20 ? "Paris " + n + (n === 1 ? "er" : "e") : "Paris";
  }
  // Een record van Que faire à Paris naar een item (zelfde vorm als de DATAtourisme-items, extra veld qfp), of null.
  function qfpItem(r, ven) {
    if (!r || typeof r !== "object") return null;
    var rid = tekst(String(r.id == null ? "" : r.id));
    if (!/^[0-9]{1,12}$/.test(rid)) return null;
    var titelOrig = schoonTekst(tx(r.title));
    if (!titelOrig || titelOrig.length > 200) return null;
    var zip = tekst(r.address_zipcode);
    if (!/^75\d{3}$/.test(zip)) return null;
    var tags = qfpTags(r), s = qfpSoort(tags, titelOrig);
    if (!s) return null;
    var voork = voegAansluitendSamen(qfpVoorkomens(r.occurrences, ven));
    if (!voork.length) return null;
    var titel = zonderNamen(titelOrig), ingekort = titel !== titelOrig;
    var ll = r.lat_lon && typeof r.lat_lon === "object" ? r.lat_lon : {}, lat = getal(ll.lat), lon = getal(ll.lon);
    if (lat === null || lon === null || lat < 48 || lat > 49.5 || lon < 1.5 || lon > 3.5) { lat = null; lon = null; } else { lat = Math.round(lat * 10000) / 10000; lon = Math.round(lon * 10000) / 10000; }
    var straat = schoonTekst(tx(r.address_street)), naam = schoonTekst(tx(r.address_name)), plaats = schoonTekst(tx(r.address_city)) || "Paris";
    var adres = [naam && naam !== straat ? naam : "", straat, zip + " " + plaats].filter(Boolean).join(", ").slice(0, 200);
    var pt = tekst(r.price_type).toLowerCase(), prijs = pt === "gratuit" ? "Gratis" : pt === "gratuit sous condition" ? "Gratis onder voorwaarden" : pt === "payant" ? "Betalend" : "";
    var bij = tekst(r.updated_at).slice(0, 10);
    return {
      id: "qfp-" + rid, titel: titel, soort: s.soort, typeLabel: s.label, kort: s.kort, voorkomens: voork, gemeente: qfpGemeente(zip), postcode: zip, adres: adres,
      lat: lat, lon: lon, beschrijving: ingekort ? "" : knipBeschrijving(schoonTekst(tx(r.lead_text)), MAX_BESCHRIJVING), prijs: prijs, website: httpsUrl(r.url), telefoon: "",
      producent: schoonTekst(tx(r.contact_organisation_name)).slice(0, 120), bijgewerkt: isoOk(bij) ? bij : "", qfp: { url: httpsUrl(r.url) }
    };
  }
  // Alle records van een antwoord naar items, ontdubbeld op id.
  function qfpLees(data, ven) {
    if (!data || typeof data !== "object" || !Array.isArray(data.results)) return null;
    var ids = {}, uit = [];
    data.results.forEach(function (r) { var it = qfpItem(r, ven); if (it && !ids[it.id]) { ids[it.id] = 1; uit.push(it); } });
    return uit;
  }
  // Ontdubbelen met DATAtourisme op genormaliseerde titel en begindatum: staat het evenement al in DATAtourisme, dan vervalt het Parijse item.
  function qfpOntdubbel(qfpItems, andere) {
    var sl = {};
    (andere || []).forEach(function (a) { if (a && a.voorkomens && a.voorkomens[0]) sl[normTitel(a.titel) + "|" + a.voorkomens[0].van] = 1; });
    return (qfpItems || []).filter(function (q) { return !(q.voorkomens && q.voorkomens[0] && sl[normTitel(q.titel) + "|" + q.voorkomens[0].van]); });
  }
  function qfpBronTekst(it) { return QFP_BRON + (it.bijgewerkt ? ", bijgewerkt " + datumKort(it.bijgewerkt) : "") + ". " + T.controle; }

  // Middelpunt bij een postcode (26-12-2026): de gekozen of enige gemeente; bij meer gemeenten zonder keuze het gemiddelde
  // van hun middelpunten (anders dat van het departement). Nooit stil de grootste. naam = de eigen keuze ("" = geen).
  function originBij(communes, naam, pc, centra) {
    var l = Array.isArray(communes) ? communes : [];
    if (!l.length) return null;
    var gekozen = naam ? l.filter(function (c) { return c.nom === naam; })[0] : null;
    var een = gekozen || (l.length === 1 ? l[0] : null);
    var dep = depOk((een || l[0]).dep);
    if (een) return { lat: een.lat, lon: een.lon, pc: pc, plaats: een.nom, dep: dep, meer: false };
    var punten = l.filter(function (c) { return typeof c.lat === "number" && typeof c.lon === "number" && isFinite(c.lat) && isFinite(c.lon); });
    var som = function (k) { return punten.reduce(function (t, c) { return t + c[k]; }, 0) / punten.length; };
    var mid = centra && centra[dep];
    return { lat: punten.length ? som("lat") : (mid ? mid[0] : null), lon: punten.length ? som("lon") : (mid ? mid[1] : null), pc: pc, plaats: "", dep: dep, meer: true };
  }
  // "62170 Beussent", of "postcode 62170" als er bij die postcode geen gemeente gekozen is.
  function originNaam(o) {
    if (!o) return "";
    return o.meer ? "postcode " + o.pc : [o.pc, o.plaats].filter(Boolean).join(" ");
  }

  var api = {
    originBij: originBij, originNaam: originNaam,
    PROXY: PROXY, VER: VER, verLees: verLees, QFP: QFP, qfpUrl: qfpUrl, qfpVenster: qfpVenster, qfpSoort: qfpSoort, qfpItem: qfpItem, qfpLees: qfpLees, qfpOntdubbel: qfpOntdubbel, qfpOccurrences: qfpOccurrences, qfpVoorkomens: qfpVoorkomens, qfpBronTekst: qfpBronTekst, qfpGemeente: qfpGemeente, verInDep: verInDep, zonderNamen: zonderNamen, verVoorDep: verVoorDep, verRegioTekst: verRegioTekst, verSchoon: verSchoon, verTijd: verTijd, T: T, CHIPS: CHIPS, KLEUR: KLEUR, GROEPNAAM: GROEPNAAM, TYPEN: TYPEN, TOEGESTAAN: TOEGESTAAN, BEELD: BEELD, VELDEN: VELDEN,
    feestToegestaan: feestToegestaan, feestAfgewezen: feestAfgewezen, voegAansluitendSamen: voegAansluitendSamen, beeldKies: beeldKies, beeldenVoor: beeldenVoor, beeldenVolgorde: beeldenVolgorde, beeldTerugval: beeldTerugval, woordMatch: woordMatch, normTitel: normTitel, soortVan: soortVan, muziekIndeling: muziekIndeling, groepVan: groepVan, beeldUrl: beeldUrl, valideer: valideer, upstreamUrls: upstreamUrls, maakItem: maakItem, maakItems: maakItems, voorkomensVan: voorkomensVan,
    prijsVan: prijsVan, tx: tx, leesItem: leesItem, leesAntwoord: leesAntwoord, aanvraagUrl: aanvraagUrl, afstandKm: afstandKm, afstandTekst: afstandTekst, STRALEN: STRALEN, leegWeekend: leegWeekend, STRAAL_STANDAARD: STRAAL_STANDAARD, BUREN_MARGE: BUREN_MARGE, BUREN_MAX: BUREN_MAX, geldigeStraal: geldigeStraal, volgendeStraal: volgendeStraal, burenBinnen: burenBinnen, filterStraal: filterStraal, verInStraal: verInStraal, ontdubbel: ontdubbel, metAfstand: metAfstand,
    weekendVan: weekendVan, dagRegels: dagRegels, looptAl: looptAl, indeling: indeling, filterGroep: filterGroep, weekendKaart: weekendKaart, wanneerTekst: wanneerTekst, latereTekst: latereTekst, bronTekst: bronTekst,
    kaartUrl: kaartUrl, dagGroepen: dagGroepen, rond2: rond2, vandaagParijs: vandaagParijs, venster: venster, plusDagen: plusDagen, weekdag: weekdag, dagNaam: dagNaam, datumKort: datumKort, isoOk: isoOk, uur: uur,
    knipBeschrijving: knipBeschrijving, feestUitgesloten: feestUitgesloten, cultuurUitBak: cultuurUitBak, cultuurLabel: cultuurLabel, FEEST_UITSLUITEN: FEEST_UITSLUITEN, depNaam: depNaam, depLabel: depLabel, depVoorPostcode: depVoorPostcode, zoekDeps: zoekDeps, alleDeps: alleDeps, buurDeps: buurDeps, depOk: depOk, httpsUrl: httpsUrl
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.IfStreek = api;
})(typeof window !== "undefined" ? window : globalThis);
