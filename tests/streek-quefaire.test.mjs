// Que faire à Paris ? (Ville de Paris, ODbL) als tweede bron voor departement 75 (02-12-2026).
// Fixture: echte momentopname van de Opendatasoft-API (select met de gebruikte velden, venster 02-12-2026 tot 01-01-2027, 27 van 1287 records).
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const S = require("../streek-lib.js");
const N = require("../nav-lib.js");
const lees = f => JSON.parse(fs.readFileSync(new URL("./" + f, import.meta.url), "utf8"));
const html = fs.readFileSync(new URL("../index.html", import.meta.url), "utf8");
const fx = lees("fixture-quefaire.json");
const ven = S.qfpVenster("2026-12-02");
const items = S.qfpLees(fx, ven);
const soorten = {}; items.forEach(i => { soorten[i.soort] = (soorten[i.soort] || 0) + 1; });

test("venster en aanvraag: alleen bestaande velden, alleen Parijs, geen description, datumfilter op de periode", () => {
  assert.deepEqual(ven, { van: "2026-12-02", tot: "2027-01-01" });
  const bekend = ["id", "event_id", "url", "title", "lead_text", "description", "date_start", "date_end", "occurrences", "date_description", "cover_url", "locations", "address_name", "address_street", "address_zipcode", "address_city", "lat_lon",
    "price_type", "price_detail", "access_type", "updated_at", "qfap_tags", "contact_url", "contact_organisation_name", "group", "locale"];
  S.QFP.velden.forEach(v => assert.ok(bekend.includes(v), v));
  assert.ok(!S.QFP.velden.includes("description") && !S.QFP.velden.includes("cover_url"), "geen foto's of lange teksten uit de bron");
  const u = new URL(S.qfpUrl(ven, 200));
  assert.equal(u.origin + u.pathname, "https://opendata.paris.fr/api/explore/v2.1/catalog/datasets/que-faire-a-paris-/records");
  const w = u.searchParams.get("where");
  assert.match(w, /startswith\(address_zipcode,"75"\)/);
  assert.match(w, /date_end >= date'2026-12-02'/);
  assert.match(w, /date_start <= date'2027-01-01'/);
  assert.equal(u.searchParams.get("limit"), "100");
  assert.equal(u.searchParams.get("offset"), "200");
  assert.equal(u.searchParams.get("order_by"), "date_end,id");
  assert.equal(u.searchParams.get("select"), S.QFP.velden.join(","));
  assert.ok(S.QFP.maxPaginas * S.QFP.pagina <= 1000);
});
test("inlezen: itemvorm, id qfp-<id>, Parijs met arrondissement, lat/lon, https-link, bronregel", () => {
  assert.ok(items.length >= 20);
  items.forEach(i => {
    assert.match(i.id, /^qfp-\d+$/);
    assert.match(i.postcode, /^75\d{3}$/);
    assert.match(i.gemeente, /^Paris( \d{1,2}(er|e))?$/);
    assert.ok(i.titel && !/[–—]/.test(i.titel));
    assert.ok(i.voorkomens.length >= 1 && i.voorkomens.every(v => S.isoOk(v.van) && S.isoOk(v.tot) && v.tot >= v.van));
    assert.ok(i.lat === null || (i.lat > 48 && i.lat < 49.5));
    assert.ok(!i.website || /^https:\/\//.test(i.website));
    assert.ok(i.qfp && i.qfp.url === i.website);
    assert.ok(["", "Gratis", "Gratis onder voorwaarden", "Betalend"].includes(i.prijs));
    assert.ok(!("foto" in i) && !("cover" in i));
    assert.ok(S.KLEUR[S.groepVan(i.soort)] || i.soort === "kerstmarkt");
    assert.match(S.bronTekst(i), /^Bron: Que faire à Paris \?, Ville de Paris \(ODbL\)(, bijgewerkt \d\d-\d\d-\d{4})?\. Ga je erheen, kijk dan vlak ervoor nog even bij de organisator\.$/);
  });
  const ids = items.map(i => i.id); assert.equal(new Set(ids).size, ids.length);
});
test("soorten: markt, kerstmarkt, brocante, feest, muziek en cultuur komen uit titel en tags", () => {
  ["kerstmarkt", "brocante", "markt", "concert", "cultuur"].forEach(s => assert.ok(soorten[s] > 0, s + " " + JSON.stringify(soorten)));
  assert.equal(S.qfpSoort(["Concert", "Festival"], "Jazz au Duc des Lombards").label, "Festival");
  assert.equal(S.qfpSoort(["Concert"], "Récital de piano").soort, "concert");
  assert.equal(S.qfpSoort(["Brocante"], "Grande brocante de la place d'Aligre").soort, "brocante");
  assert.equal(S.qfpSoort([], "Vide-grenier du quartier").label, "Rommelmarkt (vide-grenier)");
  assert.equal(S.qfpSoort([], "Marché de Noël de Saint-Germain").soort, "kerstmarkt");
  assert.equal(S.qfpSoort([], "Marché nocturne de Noël").soort, "kerstmarkt");
  assert.equal(S.qfpSoort([], "Marché aux fleurs").soort, "markt");
  assert.equal(S.qfpSoort([], "Marche sportive avec l’association"), null);
  assert.equal(S.qfpSoort(["Théâtre"], "Le Misanthrope").label, "Theater");
  assert.equal(S.qfpSoort(["Danse"], "Gala de danse").label, "Dans");
  assert.equal(S.qfpSoort(["Expo", "Photo"], "Paris la nuit").label, "Tentoonstelling");
  assert.equal(S.qfpSoort([], "Réveillon dansant").soort, "feest");
  assert.equal(S.qfpSoort(["Danse"], "Festival les Enfants d'abord").label, "Dans"); // een dansfestival is cultuur, geen feest
  assert.equal(S.qfpSoort(["Atelier", "Loisirs"], "Atelier de peinture"), null);
  assert.equal(S.qfpSoort(["Théâtre"], "Atelier théâtre pour ados"), null);
  assert.equal(S.qfpSoort(["Sport"], "Match de basket"), null);
  assert.equal(S.qfpSoort([], "Crèche municipale, portes ouvertes"), null);
});
test("fixture: werkshop, kinderopvang en een niet-Parijse postcode vallen af", () => {
  const ids = new Set(items.map(i => i.id));
  const atel = fx.results.find(r => /^Atelier/.test(r.title)); if (atel) assert.ok(!ids.has("qfp-" + atel.id));
  const crech = fx.results.find(r => /Crèches du monde/.test(r.title)); if (crech) assert.ok(!ids.has("qfp-" + crech.id) || items.find(i => i.id === "qfp-" + crech.id).soort === "cultuur");
  assert.equal(S.qfpItem({ id: 1, title: "Concert", qfap_tags: "Concert", address_zipcode: "93100", occurrences: "2026-12-10T20:00:00+02:00_2026-12-10T22:00:00+02:00" }, ven), null);
  assert.equal(S.qfpItem({ id: 2, title: "", qfap_tags: "Concert", address_zipcode: "75004", occurrences: "2026-12-10T20:00:00+02:00_2026-12-10T22:00:00+02:00" }, ven), null);
  assert.equal(S.qfpItem({ id: 3, title: "Concert", qfap_tags: "Concert", address_zipcode: "75004", occurrences: null }, ven), null);
  assert.equal(S.qfpItem({ id: "x", title: "Concert", qfap_tags: "Concert", address_zipcode: "75004", occurrences: "2026-12-10T20:00:00+02:00_2026-12-10T22:00:00+02:00" }, ven), null);
  assert.equal(S.qfpItem({ id: 4, title: "Concert", qfap_tags: "Concert", address_zipcode: "75004", occurrences: "2026-11-10T20:00:00+02:00_2026-11-10T22:00:00+02:00" }, ven), null, "voorbij");
});
test("voorkomens: lokale tijd uit de tekst, einde na middernacht blijft dezelfde dag, veel voorkomens worden een periode", () => {
  const rec = o => ({ id: 9, title: "Concert", qfap_tags: "Concert", address_zipcode: "75004", address_city: "Paris", occurrences: o });
  const a = S.qfpItem(rec("2026-12-16T16:00:00+02:00_2026-12-16T16:45:00+02:00"), ven);
  assert.deepEqual(a.voorkomens, [{ van: "2026-12-16", tot: "2026-12-16", tijd: "16:00 tot 16:45" }]);
  assert.equal(a.gemeente, "Paris 4e");
  const b = S.qfpItem(rec("2026-12-31T22:00:00+02:00_2027-01-01T00:30:00+02:00"), ven);
  assert.deepEqual(b.voorkomens, [{ van: "2026-12-31", tot: "2026-12-31", tijd: "22:00 tot 00:30" }]);
  const dagen = []; for (let d = 4; d <= 24; d++) dagen.push("2026-12-" + String(d).padStart(2, "0") + "T10:00:00+02:00_2026-12-" + String(d).padStart(2, "0") + "T18:00:00+02:00");
  const c = S.qfpItem(Object.assign(rec(dagen.join(";")), { title: "Exposition d'hiver", qfap_tags: "Expo" }), ven);
  assert.deepEqual(c.voorkomens, [{ van: "2026-12-04", tot: "2026-12-24", tijd: "" }]);
  assert.equal(S.qfpItem(rec("2026-12-02T10:00:00+02:00_2026-12-02T12:00:00+02:00"), ven).gemeente, "Paris 4e");
  assert.equal(S.qfpGemeente("75001"), "Paris 1er");
  assert.equal(S.qfpGemeente("75116"), "Paris");
});
test("lange streepjes en namen: komma, geen namen bij een doop of uitvaart, beschrijving weg bij ingekorte titel", () => {
  const r = { id: 7, title: "Messe – Baptême de Jean Dupont", qfap_tags: "Concert", address_zipcode: "75005", address_city: "Paris", lead_text: "Baptême de Jean Dupont.", occurrences: "2026-12-10T20:00:00+02:00_2026-12-10T22:00:00+02:00", url: "https://www.paris.fr/evenements/x-7" };
  const i = S.qfpItem(r, ven);
  assert.equal(i.titel, "Messe, baptême");
  assert.equal(i.beschrijving, "");
  assert.equal(i.id, "qfp-7");
  const h = S.qfpItem(Object.assign({}, r, { id: 8, title: "Hommage à Johnny Hallyday", lead_text: "Un concert hommage." }), ven);
  assert.equal(h.titel, "Hommage à Johnny Hallyday");
  assert.equal(h.beschrijving, "Un concert hommage.");
});
test("ontdubbelen met DATAtourisme op titel en begindatum", () => {
  const q = [{ id: "qfp-1", titel: "Marché de Noël", voorkomens: [{ van: "2026-12-05", tot: "2026-12-05", tijd: "" }] }, { id: "qfp-2", titel: "Marché de Noël", voorkomens: [{ van: "2026-12-06", tot: "2026-12-06", tijd: "" }] }];
  const dt = [{ id: "u", titel: "MARCHÉ DE NOËL !", voorkomens: [{ van: "2026-12-05", tot: "2026-12-05", tijd: "" }] }];
  assert.deepEqual(S.qfpOntdubbel(q, dt).map(i => i.id), ["qfp-2"]);
  assert.equal(S.qfpOntdubbel(q, []).length, 2);
});
test("afstand en lijst: items met coördinaten krijgen een afstand, indeling werkt met de items", () => {
  const met = S.metAfstand(items, { lat: 48.8534, lon: 2.3488 });
  assert.ok(met.some(i => typeof i.km === "number" && i.km < 20));
  const ind = S.indeling(met, "2026-12-02", 30);
  assert.ok(ind.totaal > 0);
});
test("route #/streek/qfp-<id>?d=75 en de wiring in de app", () => {
  assert.deepEqual(N.parseHash("#/streek/qfp-127418?d=75"), { soort: "streekitem", id: "qfp-127418", dep: "75" });
  assert.equal(N.bouwHash({ screen: "streek", stItem: "qfp-127418", stDep: "75" }), "#/streek/qfp-127418?d=75");
  assert.equal(N.parseHash("#/streek/qfp-").soort, "hub");
  assert.match(html, /qfpLaad\(\)\{/);
  assert.match(html, /if \(st\.stDep === "75" \|\| \(st\.stStraal > 0 && deps\.indexOf\("75"\) >= 0\)\) this\.qfpLaad\(\)/);
  assert.match(html, /S\.qfpOntdubbel\(st\.qfpItems \|\| \[\], \(st\.stItems \|\| \[\]\)\.concat\(buurItems\)\)/);
  assert.match(html, /st\.verItems \|\| \[\], st\.qfpItems \|\| \[\]/);
  assert.match(html, /credentials:"omit"/);
  assert.match(html, /data-st-bronlink/);
  assert.match(html, /S\.T\.qfpBronVoet/);
  assert.match(S.T.qfpBronVoet, /Que faire à Paris \(Ville de Paris, ODbL\)/);
  assert.ok(!/innerHTML[^;\n]*qfp/.test(html));
});
test("versie", () => { assert.match(fs.readFileSync(new URL("../sw.js", import.meta.url), "utf8"), /VERSIE = "2026-12-09-1"/); });
