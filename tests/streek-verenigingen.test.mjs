// Evenementen van Nederlandse verenigingen in In je streek (02-12-2026). Fixtures: echte momentopnamen van de verenigingenkalender (alleen gelezen).
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const S = require("../streek-lib.js");
const N = require("../nav-lib.js");
const lees = f => JSON.parse(fs.readFileSync(new URL("./" + f, import.meta.url), "utf8"));
const ver = lees("fixture-verenigingen.json"), loc = lees("fixture-ver-locaties.json");
const cat = lees("../modules.json");
const html = fs.readFileSync(new URL("../index.html", import.meta.url), "utf8");
const centra = cat.streek.centra;
const V = "2026-12-02";
const items = S.verLees(ver, loc, V);
const per = id => items.find(i => i.id === id);
const titelItem = (titel, vid) => items.find(i => i.titel === titel && (!vid || i.ver.id === vid));

test("lezen: 54 events, alleen vanaf vandaag, items met titel en datum, onbruikbare bron geeft null", () => {
  assert.equal(items.length, 54);
  assert.ok(items.every(i => i.voorkomens[0].van >= V && i.titel && i.soort === "vereniging"));
  assert.equal(S.verLees(null, loc, V), null);
  assert.equal(S.verLees({ verenigingen: "x" }, loc, V), null);
  assert.equal(S.verLees(ver, null, V).length, 54, "zonder locaties blijven de events bestaan");
  const later = S.verLees(ver, loc, "2026-12-20");
  assert.ok(later.every(i => i.voorkomens[0].van >= "2026-12-20") && later.length < 54);
});

test("vereniging die niet actief is, een event zonder titel of met een onzinnige datum valt af", () => {
  const j = { verenigingen: [
    { id: "a", naam: "A", afkorting: "A", status: "gepauzeerd", events: [{ datum: "2026-12-05", titel: "x" }] },
    { id: "b", naam: "B", afkorting: "B", status: "actief", events: [{ datum: "2026-12-05", titel: "  " }, { datum: "2026-13-45", titel: "kapot" }, { datum: "2026-12-05", titel: "goed" }] }] };
  const r = S.verLees(j, null, V);
  assert.deepEqual(r.map(i => i.titel), ["goed"]);
});

test("HTML-entiteiten, lange streepjes en 'niet vermeld'", () => {
  const e = titelItem("'Vegan’ vraagt om meer kennis en inzicht");
  assert.ok(e, "&#39; wordt een apostrof");
  assert.ok(items.some(i => i.titel === "WINTER-BBQ NVLR, 14 februari"), "lange streep wordt een komma");
  assert.ok(items.every(i => !/&#\d+;|&quot;|[–—]/.test(i.titel + i.adres)));
  const fos = titelItem("Kerstborrel te Fos");
  assert.equal(fos.adres, "");
  assert.equal(S.kaartUrl(fos), "", "geen kaartlink zonder echte plaats");
  const anm = items.find(i => i.titel === "Koor ANM-Vocale");
  assert.equal(anm.adres, "", "n.n.b. is geen plaats");
  const hap = items.find(i => i.titel.startsWith("Holland Ap"));
  assert.equal(hap.adres, "Les Adrets-de-l'Esterel");
  assert.ok(S.kaartUrl(hap).includes("Adrets"));
  const bru = titelItem("Bijpraatlunch Brugairolles");
  assert.ok(!/&#34;|&quot;/.test(bru.adres) && bru.adres.includes('"Côté Resto"'));
  assert.ok(!/[,.]$/.test(bru.adres), "slotleesteken weg");
  const online = items.find(i => /Café Jeudi/.test(i.titel));
  assert.equal(online.ver.kaart, false); assert.equal(S.kaartUrl(online), "");
});

test("tijden: bereik, gelijk begin en eind, 00:00, hele dag, onbekend", () => {
  assert.equal(S.verTijd("12:00-15:00"), "12:00 tot 15:00");
  assert.equal(S.verTijd("09:15-09:15"), "09:15");
  assert.equal(S.verTijd("00:00-00:00"), "");
  assert.equal(S.verTijd("hele dag"), "hele dag");
  assert.equal(S.verTijd("niet vermeld"), "");
  assert.equal(S.verTijd("vanaf 15:00"), "vanaf 15:00");
  assert.equal(S.verTijd("ca. 12:00 uur"), "ca. 12:00");
  assert.equal(S.verTijd("13:30"), "13:30");
});

test("stabiele id: ver-<vereniging>-<datum>-<titel>, uniek, ook bij dubbele titel op een dag", () => {
  const a = titelItem("Kerstborrel te Beaufort");
  assert.equal(a.id, "ver-nvlr-2026-12-19-kerstborrel-te-beaufort");
  assert.deepEqual(S.verLees(ver, loc, V).map(i => i.id), items.map(i => i.id), "zelfde invoer, zelfde id's");
  assert.equal(new Set(items.map(i => i.id)).size, items.length);
  const dubbel = S.verLees({ verenigingen: [{ id: "x", naam: "X", status: "actief", events: [{ datum: "2026-12-05", titel: "Koffie" }, { datum: "2026-12-05", titel: "Koffie" }] }] }, null, V);
  assert.equal(new Set(dubbel.map(i => i.id)).size, 2);
  assert.ok(items.every(i => /^ver-[a-z0-9-]+$/.test(i.id)));
});

test("postcode in de plaats geeft het departement; 2A en 2B volgen depVoorPostcode", () => {
  assert.equal(titelItem("Bijpraatlunch Brugairolles").ver.dep, "11");
  assert.equal(titelItem("Bijpraatlunch regio Pézenas").ver.dep, "34");
  assert.equal(items.find(i => i.ver.id === "ern-paris").ver.dep, "75");
  assert.equal(titelItem("Sinterklaasfeest", "neerlandia-toulouse").ver.dep, "31");
  assert.equal(titelItem("Kerstborrel te Beaufort").ver.dep, "", "zonder postcode");
  assert.equal(items.filter(i => i.ver.dep).length, 12 + 0, "12 events met een postcode, zoals gemeten");
});

test("werkgebied: NVLR in Aude (11) en Hérault (34), niet in Nord (59); Lille in 59, niet in 11", () => {
  const nvlr = titelItem("Kerstborrel te Beaufort");        // geen postcode, werkgebied Narbonne tot Pau, 140 km
  // Het middelpunt van Hérault ligt 171 km van het werkgebiedmiddelpunt (buiten de straal), maar NVLR heeft zelf evenementen met postcode in 34: dan telt 34 mee.
  assert.ok(nvlr.ver.deps.includes("34") && nvlr.ver.deps.includes("11"));
  assert.ok(S.verInDep(nvlr, "11", centra));
  assert.ok(S.verInDep(nvlr, "34", centra));
  assert.ok(!S.verInDep(nvlr, "59", centra));
  const lille = titelItem("Kookatelier", "cercle-neerlandais-lille");
  assert.ok(S.verInDep(lille, "59", centra));
  assert.ok(!S.verInDep(lille, "11", centra));
  const dep11 = S.verVoorDep(items, "11", centra, V);
  assert.ok(dep11.some(i => i.titel === "Kerstborrel te Fos") && dep11.some(i => i.titel === "Bijpraatlunch Brugairolles"));
  assert.ok(!dep11.some(i => i.ver.id === "cercle-neerlandais-lille"));
  assert.ok(S.verVoorDep(items, "59", centra, V).some(i => i.ver.id === "cercle-neerlandais-lille"));
});

test("een event met postcode telt alleen in zijn eigen departement, ook binnen de straal van het werkgebied", () => {
  const brug = titelItem("Bijpraatlunch Brugairolles");  // postcode 11300
  assert.ok(S.verInDep(brug, "11", centra));
  assert.ok(!S.verInDep(brug, "34", centra));
});

test("nationale vereniging (Nederlanders.fr) en vereniging zonder locatie: alleen met postcode in het departement", () => {
  const cafe = items.find(i => /Café Jeudi/.test(i.titel));
  assert.ok(!S.verInDep(cafe, "75", centra) && !S.verInDep(cafe, "11", centra));
  const rdv = items.find(i => i.ver.id === "rdv-bergerac"); // staat in locaties.json, wel een werkgebied
  assert.ok(rdv.ver.werk);
  const geenLoc = S.verLees(ver, {}, V).find(i => i.ver.id === "nvlr" && !i.ver.dep);
  assert.ok(!S.verInDep(geenLoc, "11", centra), "zonder werkgebied nooit op afstand");
  assert.ok(S.verInDep(S.verLees(ver, {}, V).find(i => i.titel === "Bijpraatlunch Brugairolles"), "11", centra));
});

test("itemvorm: chip, label, bron, regio in de rij, geen km", () => {
  assert.ok(S.CHIPS.some(c => c[0] === "vereniging" && c[1] === "Verenigingen"));
  assert.equal(S.CHIPS[S.CHIPS.length - 1][0], "vereniging", "na Feesten");
  assert.equal(S.CHIPS[S.CHIPS.indexOf(S.CHIPS.find(c => c[0] === "feest")) + 1][0], "vereniging");
  assert.equal(S.groepVan("vereniging"), "vereniging");
  assert.equal(S.GROEPNAAM.vereniging, "Nederlandse verenigingen");
  const a = titelItem("Kerstborrel te Beaufort");
  assert.equal(a.typeLabel, "NVLR"); assert.equal(a.kort, "Vereniging NVLR");
  assert.equal(S.verRegioTekst(a), "in de regio van NVLR");
  assert.equal(S.verRegioTekst(titelItem("Bijpraatlunch Brugairolles")), "", "met postcode geen regiotekst");
  assert.equal(S.bronTekst(a), "Bron: agenda van Nederlandse Vereniging Languedoc-Roussillon, via de verenigingenkalender van Nederlanders.fr. Ga je erheen, kijk dan vlak ervoor nog even bij de vereniging.");
  assert.equal(a.website, "https://www.nvlr.eu/agenda/evenementen");
  const m = S.metAfstand([a], { lat: 43.2, lon: 2.9 });
  assert.ok(m[0].km > 0 && m[0].km < 140, "afstand tot het werkgebied dient alleen om te sorteren");
});

test("dagindeling en Dit weekend nemen verenigingsevenementen mee; chip filtert", () => {
  const dep = S.verVoorDep(items, "11", centra, V);
  const ind = S.indeling(S.metAfstand(dep, { lat: 43.2, lon: 2.35 }), V, 30);
  assert.ok(ind.totaal >= 4);
  assert.ok(S.filterGroep(dep, "vereniging").length === dep.length);
  assert.equal(S.filterGroep(dep, "markt").length, 0);
  const k = S.weekendKaart(S.metAfstand(dep, { lat: 43.2, lon: 2.35 }), "2026-12-18", 3);
  assert.ok(k.rijen.some(r => r.item.titel === "Kerstborrel te Beaufort"), "zaterdag 19 december staat in de kaart");
});

test("beeldkeuze: Kerstborrel naar borrel, Bijpraatlunch naar koffieochtend, Kerkdienst naar kerkdienst", () => {
  const b = cat.streek.beelden;
  assert.equal(b.filter(x => x.soort === "vereniging").length, 32);
  b.filter(x => x.soort === "vereniging").forEach(x => assert.ok(fs.existsSync(new URL("../icons/streek/" + x.id + ".svg", import.meta.url)), x.id));
  const k = t => S.beeldKies(items.find(i => i.titel.startsWith(t)), b, "").id;
  assert.equal(k("Kerstborrel te Beaufort"), "toerisme-borrel-vereniging-nl");
  assert.equal(k("Bijpraatlunch Brugairolles"), "toerisme-bijpraatlunch-nl");
  assert.equal(k("Kerkdienst - Kerstmis"), "toerisme-kerkdienst-nl");
  assert.equal(k("Nieuwjaarsreceptie in Bize"), "toerisme-nieuwjaarsreceptie-nl");
  assert.equal(k("Slim voorbereid op een noodsituatie"), "toerisme-lezing-informatieavond-nl");
  assert.equal(k("Indische rijsttafel"), "toerisme-koffieochtend-nl");
  assert.equal(k("Kerststukjes"), k("Kerststukjes"), "vast per evenement");
  const pool = ["toerisme-borrel-vereniging-nl", "toerisme-lezing-informatieavond-nl", "toerisme-wijn-kunst-nl", "toerisme-wandeling-uitstapje-nl", "toerisme-koffieochtend-nl", "toerisme-ledenvergadering-nl"];
  const sint = S.beeldKies(items.find(i => /^Sinterklaasfeest/.test(i.titel)), b, "").id;
  assert.ok(["toerisme-sinterklaas-stoomboot-nl", "toerisme-pakjesavond-nl"].includes(sint), "Sinterklaas krijgt stoomboot of pakjesavond: " + sint);
  assert.equal(S.beeldTerugval("vereniging").id, "toerisme-koffieochtend-nl");
});

test("route #/streek/<ver-id>?d=<dep> wordt herkend en teruggezet in de hash", () => {
  const id = "ver-nvlr-2026-12-19-kerstborrel-te-beaufort";
  assert.deepEqual(N.parseHash("#/streek/" + id + "?d=11"), { soort: "streekitem", id, dep: "11" });
  assert.equal(N.bouwHash({ screen: "streek", stItem: id, stDep: "11" }), "#/streek/" + id + "?d=11");
  assert.equal(N.parseHash("#/streek/ver-").soort, "hub");
  assert.equal(N.parseHash("#/streek/rommel").soort, "hub");
});

test("app: aparte fetch met time-out 8 s, anoniem, laadtoken, alleen in het geheugen, DATAtourisme-fout laat verenigingen staan", () => {
  assert.match(html, /verLaad\(\)\{/);
  assert.match(html, /this\.stFetch\(S\.VER\.bron, 8000\), this\.stFetch\(S\.VER\.loc, 8000\)/);
  assert.match(html, /_verTeller = this\._verTeller \|\| Nv\.maakTeller\(\)/);
  assert.match(html, /credentials:"omit"/);
  assert.match(html, /this\._verC = \{t:Date\.now\(\), items\}/);
  assert.ok(!/localStorage[^;]{0,60}ver(Items|C)/.test(html));
  assert.match(html, /st\.stStatus === "fout" && \(verAlle\.length > 0/);
  assert.match(html, /S\.T\.verAgenda\(it\.ver\.afk\)/);
  assert.match(html, /\{\{ siSiteTekst \}\}/);
  assert.equal(S.T.verAgenda("NVLR"), "Naar de agenda van NVLR ↗");
  const bron = fs.readFileSync(new URL("../streek-lib.js", import.meta.url), "utf8");
  assert.ok(!/antonnoe\.github\.io[^"]*"[^;]*(POST|PUT|PATCH|DELETE)/.test(bron));
  assert.ok(!/[–—]/.test(S.T.verBron("X") + S.T.verOrg("X") + S.T.verRegio("X") + S.T.verBronVoet));
});
