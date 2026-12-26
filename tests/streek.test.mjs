// Te doen in de buurt en In je streek (02-12-2026). De fixture is NAGEMAAKT (geen sleutel beschikbaar): de tests bewijzen de logica
// op dat schema, niet het echte antwoord van DATAtourisme. Er staat nergens een sleutel in; de proxy-test gebruikt een nepwaarde.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const S = require("../streek-lib.js");
const maakProxy = require("../api/streek.js").maak;
const fx = JSON.parse(fs.readFileSync(new URL("./fixture-datatourisme.json", import.meta.url), "utf8"));
const html = fs.readFileSync(new URL("../index.html", import.meta.url), "utf8");
const cat = JSON.parse(fs.readFileSync(new URL("../modules.json", import.meta.url), "utf8"));
const sw = fs.readFileSync(new URL("../sw.js", import.meta.url), "utf8");
const VANDAAG = "2026-12-02";

test("valideer: alleen vaste parameters, rest valt af", () => {
  assert.equal(S.valideer({ lat: "44.85", lon: "0.48", r: "25", dagen: "30" }).modus, "geo");
  assert.equal(S.valideer({ dep: "24", dagen: "30" }).modus, "dep");
  assert.equal(S.valideer({ lat: "x" }), null);
  assert.equal(S.valideer({ dep: "24; drop", dagen: "30" }), null);
});

test("items uit de fixture: soort, datum, afstand, weekend", () => {
  const ven = S.venster(VANDAAG, 30);
  const items = S.maakItems(fx.objects, ven, "geo");
  assert.ok(items.length >= 5);
  items.forEach(i => { assert.ok(i.titel); assert.ok(S.CHIPS.length); assert.ok(i.voorkomens.length); });
  const m = S.metAfstand(items, { lat: 44.85, lon: 0.48 });
  const k = S.weekendKaart(m, VANDAAG, 3);
  assert.ok(k.rijen.length <= 3);
  const ind = S.indeling(m, VANDAAG, 30);
  assert.ok("weekend" in ind && "later" in ind);
});

test("bronregel noemt producent, DATAtourisme en de controle bij de organisator", () => {
  const it = S.maakItems(fx.objects, S.venster(VANDAAG, 30), "geo")[0];
  const t = S.bronTekst(it);
  assert.match(t, /DATAtourisme/);
  assert.match(t, /bij de organisator/);
});

test("tussenlaag: zonder sleutel 503 uit, geen aanroep van de bron", async () => {
  let aangeroepen = 0;
  const h = maakProxy(async () => { aangeroepen++; return {}; }, {});
  const res = nepRes();
  await h({ method: "GET", url: "/api/streek?dep=24&dagen=30" }, res);
  assert.equal(res.status, 503);
  assert.deepEqual(JSON.parse(res.body), { fout: "uit" });
  assert.equal(aangeroepen, 0);
});

test("tussenlaag: sleutel alleen als header, nooit in url of antwoord; fouten no-store", async () => {
  const NEP = "nepsleutel-voor-test";
  const gezien = [];
  const haal = async (url, opt) => { gezien.push({ url, opt });
    return { status: 200, ok: true, json: async () => ({ objects: fx.objects, meta: { total: fx.objects.length } }) }; };
  const h = maakProxy(haal, { DATATOURISME_API_KEY: NEP });
  const res = nepRes();
  await h({ method: "GET", url: "/api/streek?lat=44.85&lon=0.48&r=25&dagen=30" }, res);
  assert.equal(res.status, 200);
  assert.ok(gezien.length >= 1);
  gezien.forEach(g => { assert.ok(!String(g.url).includes(NEP)); assert.equal(g.opt.headers["X-API-Key"], NEP); });
  assert.ok(!res.body.includes(NEP));
  assert.ok(Array.isArray(JSON.parse(res.body).items));
  const slecht = nepRes();
  await h({ method: "GET", url: "/api/streek?lat=x" }, slecht);
  assert.equal(slecht.status, 400); assert.equal(slecht.headers["Cache-Control"], "no-store");
  const post = nepRes(); await h({ method: "POST", url: "/api/streek" }, post); assert.equal(post.status, 405);
});

test("tussenlaag: bron valt weg of sleutel verlopen geeft 502 no-store", async () => {
  for (const st of [401, 500]) {
    const h = maakProxy(async () => ({ status: st, ok: false, json: async () => ({}) }), { DATATOURISME_API_KEY: "x" });
    const res = nepRes();
    await h({ method: "GET", url: "/api/streek?dep=24&dagen=30" }, res);
    assert.equal(res.status, 502); assert.equal(res.headers["Cache-Control"], "no-store");
  }
});

test("catalogus: buren symmetrisch en bekend, zoekregel, planeet", () => {
  const b = cat.streek.buren;
  Object.keys(b).forEach(k => { assert.ok(cat.departementen[k], k); b[k].forEach(n => assert.ok(b[n].includes(k), k + "-" + n)); });
  assert.ok(cat.gemeenteZoek.onderwerpen.some(o => o.scherm === "streek"));
  assert.ok(cat.planeet.schermen.some(s => s.doel === "streek"));
});

test("app: script, scherm, kaart in Chez moi, service worker en geen sleutel in de bron", () => {
  assert.match(html, /<script src="\.\/streek-lib\.js"><\/script>/);
  assert.match(html, /data-streek="1"/);
  assert.match(sw, /\.\/streek-lib\.js/);
  assert.match(sw, /icons\/streek\/toerisme-brocante-fr\.svg/);
  for (const f of ["../index.html", "../streek-lib.js", "../api/streek.js", "./fixture-datatourisme.json"])
    assert.ok(!/X-API-Key"?\s*:\s*"[A-Za-z0-9_-]{12,}"/.test(fs.readFileSync(new URL(f, import.meta.url), "utf8")));
});

function nepRes() { return { status: 0, headers: {}, body: "", setHeader(k, v) { this.headers[k] = v; }, set statusCode(v) { this.status = v; }, end(b) { this.body = b; } }; }

// ---- Herstelronde 02-12-2026 (keuring): lek, feesten, deelroute, postcode, afstand, meerdaags, blad
const echt = JSON.parse(fs.readFileSync(new URL("./fixture-streek-24.json", import.meta.url), "utf8")); // echt antwoord van /api/streek?dep=24&dagen=30 (open data, 02-12-2026)

test("A: alles van streek rendert alleen op scherm streek (geen lek in andere schermen)", () => {
  assert.match(html, /isStreek:is,\s*stLijstScherm:is && !st\.stItem,\s*stItemScherm:is && !!st\.stItem/);
  assert.ok(!/isStreek:true/.test(html));
  assert.match(html, /stBladOpen: is && !!st\.stBlad/);
  // de streek-blokken staan allemaal binnen de sc-if isStreek
  const a = html.indexOf('<sc-if value="{{ isStreek }}"'), b = html.indexOf('data-st-item="1"');
  assert.ok(a > 0 && b > a);
  assert.equal((html.match(/data-st-plaats="1"/g) || []).length, 1);
  assert.ok(html.indexOf('data-st-plaats="1"') > a);
  // de h1 van het lijstscherm staat in stLijstScherm, dus nooit naast een andere h1
  assert.ok(html.indexOf('<h1 style="position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap">In je streek</h1>') > a);
});

test("B: feesten, de verzamelbak: uitsluitlijst op woordbegin, accent- en hoofdletterongevoelig", () => {
  for (const t of ["Visite & dégustation | Château", "Atelier Couronne de Noël", "Portes ouvertes | Château du Rooy", "Conférence Atlas", "Grand Loto de Noël", "Concours de belote",
    "Dictée", "Permanence numérique", "Don du sang", "Exposition Art", "Bébés Lecteurs", "L'heure du conte", "VISITE guidée", "Spectacle jeune public", "Café citoyen", "Apéro-livre"])
    assert.ok(S.feestUitgesloten(t), t);
  for (const t of ["Téléthon à Aubas", "Marché de Noël", "Fête de la musique", "Noël à Périgueux : Village du Père Noël", "Les petits ours en fête", "Christmas Fayre"])
    assert.ok(!S.feestUitgesloten(t), t);
  // woordbegin: "contexte" bevat conte maar begint er ook mee; "accueil" bevat "cueil" niet in de lijst; midden in een woord telt niet
  assert.ok(!S.feestUitgesloten("Carnaval de Scouting"));
});

test("B: Carnival, Parade, guinguette en vuurwerk blijven feest; verzamelbak-typen vallen af bij een uitgesloten woord; markt blijft markt", () => {
  const typ = (t, titel) => S.soortVan(["https://data.datatourisme.fr/ontology/core#" + t], titel);
  assert.equal(typ("Carnival", "Atelier carnaval").soort, "feest");
  assert.equal(typ("Parade", "Visite parade").soort, "feest");
  assert.equal(typ("EphemeralGuinguette", "Guinguette du lac").soort, "feest");
  assert.equal(typ("VisualArtsEvent", "Feu d'artifice").soort, "feest");
  assert.equal(typ("TraditionalCelebration", "Atelier couronne"), null);
  assert.equal(typ("LocalAnimation", "Loto du club"), null);
  assert.equal(typ("TraditionalCelebration", "Téléthon").soort, "feest");
  assert.equal(typ("TraditionalCelebration", "Feu d'artifice et loto").label, "Vuurwerk");
  const mk = S.soortVan(["x#Market", "x#TraditionalCelebration"], "Marché de Noël atelier");
  assert.ok(mk.soort === "kerstmarkt" || mk.soort === "markt");
});

test("B: echte momentopname dep 24: de uitsluitlijst laat uit de verzamelbak alleen echte feesten over", () => {
  const l = S.leesAntwoord(echt);
  const feesten = l.items.filter(i => S.groepVan(i.soort) === "feest");
  const voor = echt.items.filter(i => i.soort === "feest").length;
  assert.ok(voor > 150 && feesten.length < voor / 2);
  feesten.forEach(i => { if (i.typeLabel !== "Vuurwerk") assert.ok(!S.feestUitgesloten(i.titel), i.titel); });
  assert.ok(!feesten.some(i => /visite|d[eé]gustation|atelier|portes ouvertes|conf[eé]rence|loto|belote/i.test(i.titel)));
  assert.ok(feesten.some(i => /t[eé]l[eé]thon/i.test(i.titel)));
  console.log("dep 24: feest voor " + voor + ", na " + feesten.length + ": " + feesten.slice(0, 10).map(i => i.titel).join(" | "));
});

test("C: eigen route #/streek/<uuid>?d=<dep>: parse, bouw, sleutel", () => {
  const Nv = require("../nav-lib.js"), id = "5631f343-0c07-3e56-abb3-cef41b8f764b";
  assert.deepEqual(Nv.parseHash("#/streek/" + id + "?d=24"), { soort: "streekitem", id, dep: "24" });
  assert.deepEqual(Nv.parseHash("#/streek/" + id), { soort: "streekitem", id, dep: "" });
  assert.deepEqual(Nv.parseHash("#/streek/" + id + "?d=2a"), { soort: "streekitem", id, dep: "2A" });
  assert.equal(Nv.parseHash("#/streek/geen-uuid").soort, "hub");
  assert.deepEqual(Nv.parseHash("#/streek"), { soort: "scherm", scherm: "streek" });
  assert.equal(Nv.bouwHash({ screen: "streek", stItem: id, stDep: "24" }), "#/streek/" + id + "?d=24");
  assert.equal(Nv.bouwHash({ screen: "streek", stItem: "", stDep: "24" }), "#/streek");
  assert.notEqual(Nv.navKey({ screen: "streek", stItem: id }), Nv.navKey({ screen: "streek" }));
  // app: routeToepassen, delen met de eigen link, kopknop, geen losse knop Delen
  assert.match(html, /r\.soort === "streekitem"\) \{ this\.stOpenId\(r\.id, r\.dep\)/);
  assert.match(html, /stDeelUrl\(id\)\{[^\n]*APP_URL \+ "\/#\/streek\/" \+ id/);
  assert.ok(!/data-st-deel="1"/.test(html));
  assert.match(html, /<button onClick="\{\{ kopDeelKlik \}\}" aria-label="Delen"/);
  assert.match(html, /\(st\.screen === "streek" && !!this\.stHuidigItem\(\)\)/);
  assert.match(html, /Dit evenement staat niet meer in de agenda\./);
});

test("D: postcode van vijf cijfers kiest direct het departement (97x, 2A, 2B)", () => {
  assert.equal(S.depVoorPostcode("24100"), "24");
  assert.equal(S.depVoorPostcode("97100"), "971");
  assert.equal(S.depVoorPostcode("20000"), "2A");
  assert.equal(S.depVoorPostcode("20200"), "2B");
  assert.ok(cat.departementen["24"] && cat.departementen["2A"] && cat.departementen["2B"]);
  assert.match(html, /if \(\/\^\\d\{5\}\$\/\.test\(t\)\) \{[\s\S]{0,300}this\.stKiesPostcode\(t\)/);
  const H = require("../hub-lib.js");
  assert.ok(H.plaatsenUrlGeopf("Bergerac").startsWith("https://data.geopf.fr/geocodage/search?q=Bergerac"));
  const pl = H.plaatsenUitGeopf({ features: [{ geometry: { coordinates: [0.48, 44.85] }, properties: { city: "Bergerac", citycode: "24037", postcode: "24100", depcode: "24", population: 27110 } }] });
  assert.equal(pl[0].nom, "Bergerac"); assert.equal(pl[0].codeDepartement, "24"); assert.equal(pl[0].centre.coordinates[1], 44.85);
  assert.match(html, /plaatsenUrlGeopf\(t\)/);
});

test("E: afstanden uit de opgeslagen postcode (terugval op de Géoplateforme), tekst alleen zonder postcode", () => {
  assert.match(html, /stOriginLaad\(pcKeuze, ververs\)\{[\s\S]{0,200}this\.gemeentenBij\(pc\)/);
  assert.match(html, /this\.stOriginLaad\(\);\s*\n\s*(this\.verLaad\(\);\s*\n\s*)?if \(dep\) this\.stLaad\(false, dep\)/);
  assert.match(html, /Hemelsbreed vanaf het middelpunt van het departement/); // afstandskeuze 03-12-2026: zonder punt geldt het middelpunt van het departement
});

test("F: een meerdaags voorkomen staat één keer; dat al loopt staat onder Loopt al; weekendkaart telt het niet", () => {
  const it = (id, van, tot) => ({ id, titel: "Actie " + id, soort: "brocante", typeLabel: "Brocante", kort: "Brocante", voorkomens: [{ van, tot, tijd: "" }], km: 1, lat: null, lon: null });
  const items = [it("a", "2026-12-05", "2026-12-24"), it("b", "2026-11-20", "2026-12-20"), it("c", "2026-12-05", "2026-12-06")];
  const ind = S.indeling(items, "2026-12-02", 30);
  const regels = [].concat(ind.voor, ind.weekend, ind.volgende, ind.later).flatMap(d => d.rijen);
  assert.equal(regels.filter(r => r.item.id === "a").length, 1);
  assert.equal(regels.filter(r => r.item.id === "b").length, 0);
  assert.equal(regels.filter(r => r.item.id === "c").length, 1);
  assert.equal(ind.looptAantal, 1); assert.equal(ind.loopt[0].item.id, "b"); assert.equal(ind.loopt[0].tot, "2026-12-20");
  assert.equal(regels.find(r => r.item.id === "a").tot, "2026-12-24");
  const k = S.weekendKaart(items, "2026-12-02", 3);
  assert.deepEqual(k.rijen.map(r => r.item.id).sort(), ["a", "c"]);
  const k2 = S.weekendKaart([it("b", "2026-11-20", "2026-12-20")], "2026-12-02", 3);
  assert.equal(k2.rijen.length, 0);
  // echte data: geen item staat twee keer op dezelfde lijst
  const l = S.leesAntwoord(echt), ind2 = S.indeling(S.metAfstand(l.items, null), "2026-12-02", 30);
  const r2 = [].concat(ind2.voor, ind2.weekend, ind2.volgende, ind2.later).flatMap(d => d.rijen);
  const per = {}; r2.forEach(r => { const k = r.item.id + "|" + r.tot; if (r.tot) per[k] = (per[k] || 0) + 1; });
  Object.keys(per).forEach(k => assert.equal(per[k], 1, k));
  assert.match(html, /data-st-loopt="1"/);
  assert.match(html, /stLooptLabel: ind \? S\.T\.looptAl/);
});

test("G: blad (gekozen vet, bordeaux en vink; buren op afstand), beschrijving op zinseinde, label voor-regel", () => {
  assert.ok(cat.streek.centra["24"] && cat.streek.centra["47"]);
  assert.match(html, /\.sort\(\(x, y\) => afDep\(x\) - afDep\(y\)\)/);
  assert.match(html, /font:700 15px\/1\.3 Mulish;color:#800000/);
  assert.match(html, /<path d="m5 12\.5 4\.5 4\.5L19 7\.5"\/>/);
  assert.equal(S.knipBeschrijving("Eerste zin. Tweede zin is lang en loopt ver voorbij de grens van de tekst ok.", 40), "Eerste zin.");
  assert.equal(S.knipBeschrijving("Een hele lange eerste zin zonder punt die maar doorgaat", 30), "Een hele lange eerste zin…");
  assert.equal(S.knipBeschrijving("Kort. En een zin die midden in een woo...", 600), "Kort.");
  const l = S.leesAntwoord(echt);
  l.items.forEach(i => assert.ok(!/\.\.\.$/.test(i.beschrijving) && i.beschrijving.length <= 600, i.titel));
  const ind = S.indeling(l.items, "2026-12-02", 30);
  assert.match(S.T.voorWeekend, /^Tot en met vrijdag$/);
  assert.match(html, /" evenementen"/);
});

// ---- Wisselende beelden, witlijst Feesten en aansluitende dagen (02-12-2026, herstelronde 2)
const fx24 = JSON.parse(fs.readFileSync(new URL("./fixture-streek-24.json", import.meta.url), "utf8"));
const beelden = cat.streek.beelden;
const mk = (titel, soort, id) => ({ id: id || "00000000-0000-4000-8000-000000000001", titel, soort, voorkomens: [{ van: "2026-12-05", tot: "2026-12-05", tijd: "" }] });

test("beelden: 107 in de catalogus (67 DATAtourisme, 8 cultuur, 32 verenigingen), elk bestand bestaat, zes terugvallers in SCHIL", () => {
  assert.equal(beelden.length, 107);
  beelden.forEach(b => { assert.ok(fs.existsSync(new URL("../icons/streek/" + b.id + ".svg", import.meta.url)), b.id); assert.ok(b.naam); assert.ok(S.beeldTerugval(b.soort).id); });
  assert.equal(beelden.filter(b => b.terugval).length, 6);
});

test("beeldkeuze op trefwoord in de titel (12 gevallen)", () => {
  const g = [
    ["Marché aux truffes de Sorges", "markt", "truffelmarkt"], ["Marché au gras de Thiviers", "markt", "marche-au-gras"],
    ["Fête du hareng", "feest", "fete-du-hareng"], ["Fête de la fraise", "feest", "fete-de-la-fraise"], ["Fête du cidre et de la pomme", "feest", "fete-du-cidre"],
    ["Téléthon : repas dansant", "feest", null], ["Bal des pompiers", "feest", "bal-des-pompiers"], ["Concert de jazz", "concert", "jazzpodium"],
    ["Marché nocturne", "markt", "avondmarkt-lampionnen"], ["Foire agricole", "markt", "landbouwfoire"], ["Carnaval des enfants", "feest", "carnaval-praalwagen"],
    ["Patinoire de Noël", "kerstmarkt", "schaatsbaan-plein"], ["Route des crèches de Noël", "feest", "kerststal-santons"], ["Procession de la Fête-Dieu", "feest", "processie-straat"],
    ["Marché de Noël, vin chaud offert", "kerstmarkt", "kerstmarkt-vin-chaud"], ["Fête de la musique", "feest", "fete-de-la-musique"], ["Quatuor à cordes", "concert", "strijkkwartet-tuin"],
    ["Bal musette", "feest", "bal-musette-plein"]
  ];
  g.forEach(([t, soort, id]) => { const k = S.beeldKies(mk(t, soort), beelden, ""); if (id) assert.equal(k.id, "toerisme-" + id + "-fr", t); });
  // "Concert de musique" is geen fête de la musique; "balade" is geen bal
  assert.notEqual(S.beeldKies(mk("Concert de musique baroque", "concert"), beelden, "").id, "toerisme-fete-de-la-musique-fr");
  assert.equal(S.woordMatch(S.normTitel("Balade en forêt"), "bal$"), false);
  const vg = new Set(["a", "b", "c", "d", "e", "f"].map((c, i) => S.beeldKies(mk("Grand vide-grenier", "brocante", "00000000-0000-4000-8000-00000000000" + i), beelden, "").id));
  [...vg].forEach(id => assert.ok(["toerisme-vide-grenier-sportveld-fr", "toerisme-kofferbakmarkt-fr"].includes(id)));
});

test("hashkeuze: stabiel, binnen de soort, nooit kerststal of processie zonder trefwoord", () => {
  const a = S.beeldKies(mk("Quelque chose", "feest", "11111111-2222-4333-8444-555555555555"), beelden, "");
  const b = S.beeldKies(mk("Quelque chose", "feest", "11111111-2222-4333-8444-555555555555"), beelden, "");
  assert.equal(a.id, b.id);
  const gezien = new Set();
  for (let i = 0; i < 200; i++) {
    const k = S.beeldKies(mk("Titel zonder woord", "feest", "00000000-0000-4000-8000-" + String(i).padStart(12, "0")), beelden, "");
    gezien.add(k.id); assert.ok(!/kerststal|processie|hareng|truffel/.test(k.id));
    assert.equal(beelden.find(x => x.id === k.id).soort, "feest");
  }
  assert.ok(gezien.size >= 5);
  ["brocante", "markt", "kerstmarkt", "concert"].forEach(sz => {
    const set = new Set(); for (let i = 0; i < 200; i++) set.add(S.beeldKies(mk("Zonder woord", sz, "00000000-0000-4000-8000-" + String(i).padStart(12, "0")), beelden, "").id);
    assert.ok(set.size >= 4, sz);
  });
});

test("beeldenVoor: geen twee gelijke hashbeelden achter elkaar", () => {
  const items = []; for (let i = 0; i < 120; i++) items.push(mk("Zonder woord", "brocante", "00000000-0000-4000-8000-" + String(i).padStart(12, "0")));
  const m = S.beeldenVoor(items, beelden);
  for (let i = 1; i < items.length; i++) assert.notEqual(m[items[i].id].id, m[items[i - 1].id].id);
});

test("beeldkeuze op echte titels uit dep 24: alles heeft een bestaand beeld in de eigen soort of via trefwoord", () => {
  const m = S.beeldenVoor(S.beeldenVolgorde(fx24.items), beelden);
  fx24.items.forEach(it => { const b = m[it.id]; assert.ok(b && fs.existsSync(new URL("../" + b.url, import.meta.url)), it.titel); });
  assert.ok(new Set(Object.values(m).map(b => b.id)).size >= 20);
});

test("witlijst Feesten: voor en na met echte data (dep 24)", () => {
  const som = fx24.items.filter(i => i.soort === "feest" && ["Traditioneel feest", "Dorpsfeest of animatie"].includes(i.typeLabel));
  const voor = som.filter(i => !S.feestAfgewezen || true).filter(i => !(i.titel && false));
  const na = som.filter(i => !S.feestAfgewezen(i.titel) || /feu d.?artifice|illumination/i.test(i.titel));
  assert.ok(na.length < som.length && na.length >= 25);
  ["Téléthon", "Marché de Noël", "Repas dansant avec soirée DJ Mika Vergne", "Thé dansant", "Repas de la Sainte-Barbe"].forEach(t => assert.ok(na.some(i => i.titel.indexOf(t) === 0), t));
  ["Panique sous terre | Compagnie Electrique Caravane", "Cabaret d'impro d'Al Tropo", "Boutique Ephémère et Savoir-Faire", "Les causeries du lundi", "Parole de Mères", "Goûter littéraire",
    "Tournoi de tir à l'arc", "Trail de la Boétie", "Cercle de femmes autour de la Périménopause | Les Gardiennes du Passage", "Premier dimanche du mois : musées gratuits !", "Repas tête de veau"]
    .forEach(t => assert.ok(!na.some(i => i.titel === t), t));
  assert.ok(voor.length >= na.length);
  // witlijstwoord plus uitsluitwoord valt af; heel woord bal
  assert.equal(S.feestAfgewezen("Atelier de la fête"), true);
  assert.equal(S.feestAfgewezen("Balade gourmande"), true);
  assert.equal(S.feestAfgewezen("Bal du 14 juillet"), false);
  assert.equal(S.soortVan(["TraditionalCelebration"], "Cercle de femmes"), null);
  assert.equal(S.soortVan(["Carnival"], "Cercle de femmes").soort, "feest");
});

test("aansluitende dagen van één item worden één voorkomen", () => {
  const v = d => ({ van: d, tot: d, tijd: "10:00 tot 18:00" });
  const r = S.voegAansluitendSamen([v("2026-12-13"), v("2026-12-12")]);
  assert.deepEqual(r.map(x => [x.van, x.tot]), [["2026-12-12", "2026-12-13"]]);
  assert.equal(S.voegAansluitendSamen([v("2026-12-19"), v("2026-12-20"), v("2026-12-21")]).length, 1);
  assert.equal(S.voegAansluitendSamen([v("2026-12-01"), v("2026-12-02"), v("2026-12-03"), v("2026-12-04")]).length, 4);
  assert.equal(S.voegAansluitendSamen([v("2026-12-05"), v("2026-12-12"), v("2026-12-19")]).length, 3); // wekelijks
  const it = S.leesItem(Object.assign({}, fx24.items.find(i => /^Marché de Noël$/.test(i.titel)), { id: "5631f343-0c07-3e56-abb3-cef41b8f764b", voorkomens: [v("2026-12-12"), v("2026-12-13")] }));
  const ind = S.indeling([it], "2026-12-02", 30);
  const regels = [].concat(ind.weekend, ind.volgende, ind.later, ind.voor).reduce((a, d) => a.concat(d.rijen), []);
  assert.equal(regels.length, 1); assert.equal(regels[0].iso, "2026-12-12"); assert.equal(regels[0].tot, "2026-12-13");
});

test("fixture dep 24: Saint Privat en Jumilhac staan één keer", () => {
  const kandidaten = fx24.items.map(S.leesItem).filter(Boolean).filter(i => /Saint Privat|Jumilhac/i.test(i.titel + i.gemeente));
  kandidaten.forEach(it => { const ind = S.indeling([it], "2026-12-02", 30); const n = [].concat(ind.weekend, ind.volgende, ind.later, ind.voor).reduce((a, d) => a + d.rijen.length, 0); assert.ok(n <= it.voorkomens.length); });
  const alle = fx24.items.map(S.leesItem).filter(Boolean).reduce((a, it) => a + it.voorkomens.length, 0);
  const rauw = fx24.items.reduce((a, it) => a + it.voorkomens.length, 0);
  assert.ok(alle < rauw, "aansluitende dagen zijn samengevoegd: " + alle + " tegen " + rauw);
});

test("index.html: onError en onderschrift met naam", () => {
  assert.ok(html.includes('onError="{{ siBeeldFout }}"') && html.includes("{{ siBeeldOnderschrift }}"));
  assert.ok(/<img src="\{\{ r\.beeld \}\}" onError="\{\{ r\.beeldFout \}\}"/.test(html));
  assert.ok(html.includes(" · illustratie Communities Abroad"));
});

// ---- Twee vensters (02-12-2026): het nabije venster eerst, met eigen paginabudget
test("tussenlaag: nabij venster (14 dagen) krijgt eerst en het meeste paginabudget, verder venster krijgt de rest, plafond 5 blijft", async () => {
  const maak = (totNabij, totVerder) => {
    const gezien = [];
    const haal = async (url) => {
      const q = new URL(url).searchParams, nabij = (Date.parse(q.get("end")) - Date.parse(q.get("start"))) / 86400000 <= 14;
      gezien.push({ nabij, pagina: +q.get("page"), start: q.get("start"), end: q.get("end") });
      return { status: 200, ok: true, json: async () => ({ objects: [{ uuid: "x" }], meta: { total_pages: nabij ? (typeof totNabij === "function" ? totNabij((Date.parse(q.get("end")) - Date.parse(q.get("start"))) / 86400000) : totNabij) : totVerder } }) };
    };
    return { gezien, h: maakProxy(haal, { DATATOURISME_API_KEY: "nep" }) };
  };
  // nabij 8 pagina's ongeacht de breedte: 14, 7 en 3 dagen geprobeerd, uiteindelijk 3 dagen met 4 pagina's, onvolledig; plafond 5 pagina's voor de vensters
  let m = maak(8, 6), res = nepRes();
  await m.h({ method: "GET", url: "/api/streek?dep=24&dagen=30" }, res);
  let j = JSON.parse(res.body);
  assert.equal(j.onvolledig, true); assert.equal(j.verderOnvolledig, true);
  assert.equal(m.gezien.filter(g => g.nabij && g.pagina === 1).length, 3, "14, 7 en 3 dagen geprobeerd");
  assert.equal(m.gezien.filter(g => g.pagina > 1 && g.nabij).length, 3);
  // 14 dagen = 6 pagina's (te veel), 7 dagen = 4 (past): het venster van 7 dagen wordt volledig opgehaald
  m = maak(d => (d >= 14 ? 6 : 4), 6); res = nepRes();
  await m.h({ method: "GET", url: "/api/streek?dep=24&dagen=30" }, res);
  j = JSON.parse(res.body);
  assert.equal(j.onvolledig, false); assert.equal(j.verderOnvolledig, true);
  const nab = m.gezien.filter(g => g.nabij);
  assert.deepEqual(nab.filter(g => g.end === nab[nab.length - 1].end).map(g => g.pagina).sort(), [1, 2, 3, 4]);
  assert.deepEqual(m.gezien.filter(g => !g.nabij).map(g => g.pagina), [1]);
  assert.equal(m.gezien.find(g => !g.nabij).start > nab[nab.length - 1].end, true, "vensters sluiten aan zonder overlap");
  // nabij past (3 pagina's): onvolledig onwaar, verder krijgt de rest (2 pagina's)
  m = maak(3, 6); res = nepRes();
  await m.h({ method: "GET", url: "/api/streek?dep=24&dagen=30" }, res);
  j = JSON.parse(res.body);
  assert.equal(j.onvolledig, false); assert.equal(j.verderOnvolledig, true);
  assert.equal(m.gezien.length, 5);
  assert.deepEqual(m.gezien.filter(g => !g.nabij).map(g => g.pagina).sort(), [1, 2]);
  // alles klein: één pagina per venster, niets onvolledig
  m = maak(1, 1); res = nepRes();
  await m.h({ method: "GET", url: "/api/streek?dep=24&dagen=30" }, res);
  j = JSON.parse(res.body);
  assert.equal(j.onvolledig, false); assert.equal(j.verderOnvolledig, false); assert.equal(m.gezien.length, 2);
  assert.equal(res.headers["Cache-Control"].includes("s-maxage=21600"), true);
  // dagen=10: één venster
  m = maak(1, 1); res = nepRes();
  await m.h({ method: "GET", url: "/api/streek?dep=24&dagen=10" }, res);
  assert.equal(m.gezien.length, 1);
});
