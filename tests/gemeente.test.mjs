// Mijn gemeente: aanvragen en verwerking. De antwoordvormen komen uit de browsertest van 29-10-2026 vanuit infopoche.fr (Bergerac, 24037).
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const G = createRequire(import.meta.url)("../gemeente-lib.js");

test("urls: alleen geldige code en postcode, juiste eindpunten, geen eigen headers nodig", () => {
  const u = G.risicoUrls("24037");
  assert.equal(u.risques, "https://georisques.gouv.fr/api/v1/gaspar/risques?code_insee=24037&page_size=1");
  assert.equal(u.catnat, "https://georisques.gouv.fr/api/v1/gaspar/catnat?code_insee=24037&page_size=1");
  assert.equal(u.radon, "https://georisques.gouv.fr/api/v1/radon?code_insee=24037");
  assert.equal(u.sismique, "https://georisques.gouv.fr/api/v1/zonage_sismique?code_insee=24037");
  assert.equal(G.risicoUrls("24037\" or 1=1"), null); assert.equal(G.belastingUrl("x"), ""); assert.equal(G.mairieUrl(""), ""); assert.equal(G.dvfUrl("1", 2026, 1), "");
  assert.ok(G.risicoUrls("2A004")); // Corsica
  const b = new URL(G.belastingUrl("24037")).searchParams;
  assert.equal(b.get("where"), 'insee_com="24037"'); assert.equal(b.get("order_by"), "exercice desc");
  assert.equal(b.get("select"), "exercice,libcom,taux_global_tfb,taux_global_tfnb,taux_plein_teom,taux_global_th");
  assert.equal(new URL(G.mairieUrl("24037")).searchParams.get("where"), 'pivot LIKE "mairie" AND code_insee_commune="24037"');
  assert.equal(G.dvfUrl("84054", 2026, 2), "https://apidf-preprod.cerema.fr/dvf_opendata/mutations/?code_insee=84054&anneemut_min=2023&anneemut_max=2026&codtypbien=111,121&page_size=500&page=2");
  assert.equal(G.communesUrl("8480"), ""); assert.ok(G.communesUrl("84800").includes("codePostal=84800"));
});

test("leesCommunes: grootste gemeente eerst, coördinaten uit centre, onbruikbare items vallen af", () => {
  const l = G.leesCommunes([{ nom: "Klein", code: "84001", codeDepartement: "84", population: 100, centre: { coordinates: [5.1, 43.9] } },
    { nom: "Groot", code: "84054", codeDepartement: "84", population: 19000, centre: { coordinates: [5.05, 43.92] } }, { nom: "Zonder code" }, null]);
  assert.deepEqual(l.map(c => c.nom), ["Groot", "Klein"]); assert.equal(l[0].lat, 43.92); assert.equal(l[0].lon, 5.05);
  assert.deepEqual(G.leesCommunes({}), []);
});

test("leesRisico: lijst, aantal besluiten, radonklasse en zone; deels falen blijft werken", () => {
  const r = G.leesRisico({
    risques: { results: 1, data: [{ code_insee: "24037", risques_detail: [{ num_risque: "11", libelle_risque_long: "Inondation", zone_sismicite: "2 - FAIBLE" }, { libelle_risque_long: "Mouvement de terrain" }, { libelle_risque_long: "Inondation" }] }] },
    catnat: { results: 28, page: 1, data: [{}] }, radon: { data: [{ classe_potentiel: "3" }] }, sismique: { data: [{ zone_sismicite: "2 - FAIBLE" }] } });
  assert.deepEqual(r.lijst, ["Inondation", "Mouvement de terrain"]); assert.equal(r.catnat, 28); assert.equal(r.radon, 3); assert.equal(r.zone, "2 - FAIBLE"); assert.equal(r.ok, true);
  const half = G.leesRisico({ risques: null, catnat: { results: 3 }, radon: null, sismique: null });
  assert.equal(half.ok, true); assert.equal(half.catnat, 3); assert.deepEqual(half.lijst, []);
  assert.equal(G.leesRisico({}).ok, false); assert.equal(G.leesRisico({ radon: { data: [{ classe_potentiel: "9" }] } }).radon, null);
});

test("leesBelasting: per tarief het nieuwste gevulde jaar, geen bedragen, Nederlandse komma", () => {
  const b = G.leesBelasting({ results: [
    { exercice: 2024, taux_global_tfb: 64.88, taux_global_tfnb: 209.85, taux_plein_teom: 13.15, taux_global_th: 24.62 },
    { exercice: 2025, taux_global_tfb: 64.88, taux_global_tfnb: 209.89, taux_plein_teom: null, taux_global_th: 24.61 }] });
  assert.deepEqual(b.bebouwd, { jaar: 2025, waarde: 64.88 }); assert.deepEqual(b.onbebouwd, { jaar: 2025, waarde: 209.89 });
  assert.deepEqual(b.afval, { jaar: 2024, waarde: 13.15 }); assert.deepEqual(b.wonen, { jaar: 2025, waarde: 24.61 }); assert.equal(b.ok, true);
  assert.equal(G.pct(64.88), "64,88 %"); assert.equal(G.pct(13.1), "13,10 %"); assert.equal(G.pct(null), "");
  assert.equal(G.leesBelasting({ results: [] }).ok, false); assert.equal(G.leesBelasting(null), null);
});

test("leesMairie: naam, adres, telefoon en site uit de JSON-teksten van de Annuaire", () => {
  const m = G.leesMairie({ results: [{ nom: "Mairie de Bergerac", pivot: JSON.stringify([{ type_service_local: "mairie" }]),
    adresse: JSON.stringify([{ type_adresse: "Adresse", numero_voie: "Place de l'Hôtel de Ville", code_postal: "24100", nom_commune: "Bergerac" }]),
    telephone: JSON.stringify([{ valeur: "05 53 74 62 00" }]), site_internet: JSON.stringify([{ valeur: "https://www.bergerac.fr" }, { valeur: "javascript:alert(1)" }]) }] });
  assert.deepEqual(m, { ok: true, nom: "Mairie de Bergerac", adres: "Place de l'Hôtel de Ville, 24100 Bergerac", tel: "05 53 74 62 00", site: "https://www.bergerac.fr" });
  assert.equal(G.leesMairie({ results: [] }).ok, false); assert.equal(G.leesMairie(undefined), null);
  assert.equal(G.leesMairie({ results: [{ nom: "Hotel", pivot: JSON.stringify([{ type_service_local: "cpam" }]) }] }).ok, false);
});

test("DVF: pagina, mediaan per type woning, alleen verkopen, te weinig verkopen, onvolledig; kaartlinks", () => {
  assert.equal(G.leesDvfPagina({}), null); assert.equal(G.leesDvfPagina({ count: 3, results: "x" }), null); assert.deepEqual(G.leesDvfPagina({ count: 2, results: [1, 2] }), { count: 2, results: [1, 2] });
  const rec = (typ, prijs, m2, nat = "Vente", jaar = 2024) => ({ libnatmut: nat, codtypbien: typ, valeurfonc: String(prijs) + ".00", sbati: String(m2) + ".00", anneemut: jaar });
  const huizen = [100000, 200000, 300000, 400000, 5000000].map(p => rec("111", p, 100)).concat([rec("111", 999999, 100, "Echange"), rec("111", 0, 100)]);
  const s = G.dvfSamenvatting(huizen.concat([rec("121", 100000, 50, "Vente", 2022), rec("121", 150000, 50)]), false);
  assert.equal(s.huis.n, 5); assert.equal(s.huis.prijs, 300000); assert.equal(s.huis.perM2, 3000); assert.equal(s.huis.genoeg, true);
  assert.equal(s.huis.perM2Laag, 2000); assert.equal(s.huis.perM2Hoog, 4000);
  assert.equal(s.app.n, 2); assert.equal(s.app.genoeg, false); assert.equal(s.app.prijs, 125000); assert.equal(s.app.perM2, null);
  assert.equal(s.van, 2022); assert.equal(s.tot, 2024); assert.equal(s.ok, true); assert.equal(G.dvfSamenvatting([], false).ok, false); assert.equal(G.dvfSamenvatting(null), null);
  assert.equal(G.dvfSamenvatting(huizen, true).onvolledig, true);
  assert.equal(G.dvfKaartUrl(44.8584, 1.2155), "https://explore.data.gouv.fr/immobilier?onglet=carte&lat=44.85840&lon=1.21550&zoom=14");
  assert.equal(G.dvfKaartUrl(null, null), "https://explore.data.gouv.fr/immobilier");
  assert.equal(G.arcepUrl(44.8584, 1.2155), "https://maconnexioninternet.arcep.fr/?lat=44.85840&lng=1.21550&zoom=14");
});

test("adres: Géoplateforme-zoek, coördinaten lon,lat, onbruikbare treffers vallen af", () => {
  assert.equal(G.adresUrl("ab"), ""); const u = new URL(G.adresUrl("16 rue rose goudard 84800"));
  assert.equal(u.origin + u.pathname, "https://data.geopf.fr/geocodage/search"); assert.equal(u.searchParams.get("limit"), "5");
  const l = G.leesAdressen({ features: [{ geometry: { coordinates: [5.053056, 43.918798] }, properties: { label: "16 Rue Rose Goudard 84800 L'Isle-sur-la-Sorgue", citycode: "84054", city: "L'Isle-sur-la-Sorgue", postcode: "84800", context: "84, Vaucluse, Provence-Alpes-Côte d'Azur" } },
    { geometry: { coordinates: [1, 2] }, properties: { label: "Zonder code" } }, null] });
  assert.equal(l.length, 1); assert.deepEqual([l[0].code, l[0].dep, l[0].lat, l[0].lon, l[0].pc], ["84054", "84", 43.918798, 5.053056, "84800"]);
  assert.deepEqual(G.leesAdressen({}), []);
});

test("adresRisicoUrls: lon,lat, rayon 500 m, zes eindpunten", () => {
  const u = G.adresRisicoUrls(44.8517, 0.4833);
  assert.equal(u.rga, "https://georisques.gouv.fr/api/v1/rga?latlon=0.48330%2C44.85170");
  assert.ok(u.azi.endsWith("&rayon=500") && u.tri.includes("/gaspar/tri?") && u.mvt.includes("/mvt?") && u.cavites.includes("/cavites?") && u.sismique.includes("/zonage_sismique?latlon="));
  assert.equal(G.adresRisicoUrls(NaN, 1), null);
});

test("leesAdresRisico: kleigrond, overstromingsgebieden, bodembeweging, holle ruimten en zone op het adres (vormen van Bergerac)", () => {
  const a = G.leesAdresRisico({ rga: { codeExposition: "2", exposition: "Exposition moyenne" },
    azi: { data: [{ libelle_azi: "La Dordogne du conflent du Couzeau au confluent du Caudeau" }, { libelle_azi: "Le Caudeau de sa source au confluent de la Dordogne" }] },
    tri: { data: [{ libelle_tri: "BERGERAC" }] }, mvt: { results: 1, data: [{ type: "Erosion de berges", lieu: "Ile de la Pelouse", date_debut: "2006-06-01" }] },
    cavites: { results: 0, data: [] }, sismique: { data: [{ zone_sismicite: "1 - TRES FAIBLE" }] } });
  assert.equal(a.kleigrond, "Matig (Exposition moyenne)"); assert.equal(a.azi.length, 2); assert.deepEqual(a.tri, ["BERGERAC"]);
  assert.deepEqual(a.mvt, [{ type: "Erosion de berges", lieu: "Ile de la Pelouse", jaar: "2006" }]); assert.equal(a.cavites, 0); assert.equal(a.zone, "1 - TRES FAIBLE"); assert.equal(a.ok, true);
  assert.equal(G.leesAdresRisico({}).ok, false); assert.equal(G.leesAdresRisico({ rga: {} }).kleigrond, null);
  const r = G.leesRisico({ risques: null, catnat: { results: 3 }, adres: { rga: { codeExposition: "3", exposition: "Exposition forte" } } });
  assert.equal(r.ok, true); assert.equal(r.adres.kleigrond, "Hoog (Exposition forte)");
});

test("tfIndicatie: de Base van de aanslag maal het tarief (niet nog eens halveren), geen bedrag zonder waarde", () => {
  assert.equal(G.tfIndicatie(3000, 64.88), 1946); assert.equal(G.tfIndicatie("3 000,50", 64.88), 1947);
  for (const v of ["", "abc", 0, -5, 5000000]) assert.equal(G.tfIndicatie(v, 64.88), null);
  assert.equal(G.tfIndicatie(3000, null), null);
  assert.equal(G.tfIndicatie("4.000", 64.88), G.tfIndicatie("4000", 64.88));
});

// ---- tussenlaag (api/gemeente.js), met een nagebootste fetch
const maak = createRequire(import.meta.url)("../api/gemeente.js").maak;
function aanroep(handler, url, method = "GET") {
  return new Promise(klaar => {
    const h = {}; const res = { statusCode: 0, setHeader: (k, v) => { h[k.toLowerCase()] = v; }, end: b => klaar({ status: res.statusCode, h, body: JSON.parse(b) }) };
    handler({ method, url }, res);
  });
}
const ok = body => ({ ok: true, status: 200, json: async () => body });

test("tussenlaag: alleen GET, alleen bekende bronnen, parameters gecontroleerd, nooit een vrije URL", async () => {
  const urls = []; const h = maak(async u => { urls.push(u); return ok({ data: [] }); });
  assert.equal((await aanroep(h, "/api/gemeente?bron=radon&code=24037", "POST")).status, 405);
  assert.equal((await aanroep(h, "/api/gemeente?bron=https://evil.example/&code=24037")).status, 400);
  assert.equal((await aanroep(h, "/api/gemeente?bron=constructor&code=24037")).status, 400);
  assert.equal((await aanroep(h, "/api/gemeente?bron=radon&code=24037%22%20or")).status, 400);
  assert.equal((await aanroep(h, "/api/gemeente?bron=dvf&code=24037&jaar=abc")).status, 400);
  assert.equal(urls.length, 0, "geen enkele upstream-aanvraag bij ongeldige invoer");
});

test("tussenlaag: radon gaat naar Géorisques met een eerlijke User-Agent en wordt gecachet", async () => {
  let kop; const h = maak(async (u, o) => { kop = [u, o.headers["User-Agent"]]; return ok({ data: [{ classe_potentiel: "1" }] }); });
  const r = await aanroep(h, "/api/gemeente?bron=radon&code=62610");
  assert.equal(r.status, 200); assert.deepEqual(r.body.data, [{ classe_potentiel: "1" }]);
  assert.equal(kop[0], "https://georisques.gouv.fr/api/v1/radon?code_insee=62610"); assert.match(kop[1], /^Infopoche\/1\.0/); assert.ok(!/Mozilla/.test(kop[1]));
  assert.match(r.h["cache-control"], /s-maxage=86400/);
});

test("tussenlaag: catnat voegt pagina's samen en houdt alleen de gebruikte velden", async () => {
  const pag = n => ({ results: 3, total_pages: 2, data: n === 1 ? [{ libelle_risque_jo: "Inondations et/ou Coulées de Boue", date_debut_evt: "01/01/2023", date_fin_evt: "02/01/2023", geheim: "x" }, { libelle_risque_jo: "Mouvement de Terrain", date_debut_evt: "05/05/1999" }] : [{ libelle_risque_jo: "Inondations et/ou Coulées de Boue", date_debut_evt: "01/11/2024" }] });
  const h = maak(async u => ok(pag(new URL(u).searchParams.get("page") === "2" ? 2 : 1)));
  const r = await aanroep(h, "/api/gemeente?bron=catnat&code=62610");
  assert.equal(r.body.results, 3); assert.equal(r.body.data.length, 3); assert.ok(!("geheim" in r.body.data[0]));
  const per = G.catnatPerRisico(r.body.data);
  assert.deepEqual(per, [{ risico: "Inondations et/ou Coulées de Boue", aantal: 2, laatsteJaar: 2024 }, { risico: "Mouvement de Terrain", aantal: 1, laatsteJaar: 1999 }]);
});

test("tussenlaag: DVF alle pagina's in één antwoord, onvolledig als een pagina mislukt, 502 als de bron wegvalt", async () => {
  const rec = i => ({ libnatmut: "Vente", codtypbien: "111", valeurfonc: "100000.00", sbati: "100.00", anneemut: 2024, datemut: "2024-01-01", extra: i });
  const h = maak(async u => { const p = Number(new URL(u).searchParams.get("page")); return ok({ count: 1100, results: [rec(p)] }); });
  const r = await aanroep(h, "/api/gemeente?bron=dvf&code=84054&jaar=2026");
  assert.equal(r.body.count, 1100); assert.equal(r.body.results.length, 3); assert.equal(r.body.onvolledig, false); assert.ok(!("extra" in r.body.results[0]));
  const h2 = maak(async u => { const p = Number(new URL(u).searchParams.get("page")); if (p === 2) throw new Error("x"); return ok({ count: 1100, results: [rec(p)] }); });
  assert.equal((await aanroep(h2, "/api/gemeente?bron=dvf&code=84054&jaar=2026")).body.onvolledig, true);
  const h3 = maak(async () => { throw new Error("down"); });
  const r3 = await aanroep(h3, "/api/gemeente?bron=dvf&code=84054&jaar=2026"); assert.equal(r3.status, 502); assert.equal(r3.h["cache-control"], "no-store");
});

test("leesRisico: overstroming uit de natuurrampbesluiten, ook als de lijst van de gemeente hem niet noemt", () => {
  const r = G.leesRisico({ risques: { data: [{ risques_detail: [{ libelle_risque_long: "Mouvement de terrain" }] }] },
    catnat: { results: 15, data: [{ libelle_risque_jo: "Inondations et/ou Coulées de Boue", date_debut_evt: "01/01/2023" }, { libelle_risque_jo: "Inondations et/ou Coulées de Boue", date_debut_evt: "01/01/2024" }] } });
  assert.equal(r.vloedOntbreekt, true); assert.equal(r.vloed.aantal, 2); assert.equal(r.vloed.laatsteJaar, 2024); assert.equal(r.catnat, 15);
  const r2 = G.leesRisico({ risques: { data: [{ risques_detail: [{ libelle_risque_long: "Inondation" }] }] }, catnat: { results: 1, data: [{ libelle_risque_jo: "Inondations", date_debut_evt: "01/01/2023" }] } });
  assert.equal(r2.vloedOntbreekt, false);
  assert.equal(G.proxyUrl("dvf", { code: "84054", jaar: 2026 }), "/api/gemeente?bron=dvf&code=84054&jaar=2026");
});

test("tussenlaag: een mislukte poging (503) wordt herhaald, en na drie mislukkingen volgt 502 binnen het budget", async () => {
  let n = 0; const h = maak(async () => { n++; if (n < 3) return { ok: false, status: 503, json: async () => ({}) }; return ok({ data: [{ classe_potentiel: "2" }] }); });
  const r = await aanroep(h, "/api/gemeente?bron=radon&code=62610"); assert.equal(r.status, 200); assert.equal(n, 3);
  let m = 0; const h2 = maak(async () => { m++; return { ok: false, status: 503, json: async () => ({}) }; });
  const t0 = Date.now(); const r2 = await aanroep(h2, "/api/gemeente?bron=radon&code=62610"); assert.equal(r2.status, 502); assert.equal(m, 3); assert.ok(Date.now() - t0 < 3000);
});

import { readFileSync } from "node:fs";
test("Mijn gemeente: de internetkaart opent het bestaande hulpmiddel Internetverbinding in de app", () => {
  const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  assert.match(html, /this\.vindModule\("internet"\)/); assert.match(html, /this\.route\(inetMod\)/);
  assert.match(html, /Open het hulpmiddel Internetverbinding/); assert.match(html, /list="\{\{ k\.acties \}\}"/);
  const cat = JSON.parse(readFileSync(new URL("../modules.json", import.meta.url), "utf8"));
  const m = cat.modules.find(x => x.id === "internet"); assert.ok(m && m.kind === "iframe" && m.zichtbaar !== false);
});

test("internetQuery: alleen met een gekozen adres of locatie, met coördinaten, nooit voor alleen een gemeente", () => {
  assert.equal(G.internetQuery({ adres: "5 Rue de Boulogne 62170 Neuville-sous-Montreuil", lat: 50.474505, lon: 1.780041 }), "adres=5%20Rue%20de%20Boulogne%2062170%20Neuville-sous-Montreuil&lat=50.474505&lon=1.780041");
  assert.equal(G.internetQuery({ adres: "Je locatie", lat: 50.4, lon: 1.7 }), "adres=Je%20locatie%2C%20bij%20benadering&lat=50.400000&lon=1.700000");
  for (const c of [null, {}, { adres: "", lat: 1, lon: 1 }, { adres: "x", lat: NaN, lon: 1 }, { nom: "Neuville", lat: 50, lon: 1 }]) assert.equal(G.internetQuery(c), "");
  const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  assert.match(html, /T\.id === "internet" && st\.toolQuery/); assert.match(html, /if \(this\.state\.toolQuery\) this\.setState\(\{toolQuery:""\}\)/);
});

test("déchèteries: url, validatie, afstand en sortering", () => {
  assert.equal(G.dechUrl("x", 2026, 1), "");
  assert.match(G.dechUrl("2a", 2026, 2), /ANNEE__exact=2026&C_DEPT__exact=2A&page_size=100&page=2$/);
  assert.equal(G.leesDechPagina({}), null);
  assert.equal(G.leesDechPagina({ data: [], meta: { total: 0 } }).totaal, 0);
  const rij = (n, lat, lon, extra) => Object.assign({ C_SERVICE: n, N_SERVICE: "Déchèterie " + n, AD1_SITE: "Rue 1", CP_SITE: "24200", L_VILLE_SITE: "Sarlat", C_COMM: "24520", TEL_SERVICE: "0553298647", GPS_LAT: lat, GPS_LONG: lon, N_ACTEUR: "SICTOM", ORIGINE_DECHET_ACC: "DMA" }, extra || {});
  const s = G.dechSamenvatting([rij("ver", 45.5, 1.5), rij("dichtbij", 44.89, 1.22), rij("dubbel", 44.89, 1.22, { C_SERVICE: "dichtbij" }), rij("zonder", null, null), rij("pro", 44.95, 1.3, { ORIGINE_DECHET_ACC: "DMA/PRO" })], 44.89, 1.22, "24520");
  assert.equal(s.ok, true);
  assert.deepEqual(s.lijst.map(x => x.naam), ["Déchèterie dichtbij", "Déchèterie pro", "Déchèterie ver"]);
  assert.equal(s.lijst[0].tel, "05 53 29 86 47");
  assert.equal(s.lijst[1].ook_bedrijven, true);
  assert.ok(s.lijst[0].km < 0.1);
  const z = G.dechSamenvatting([rij("a", 44, 1, { C_COMM: "99999" })], null, null, "24520");
  assert.equal(z.ok, false);
  assert.match(G.dechKaartUrl(s.lijst[0]), /^https:\/\/www\.google\.com\/maps\/search\/\?api=1&query=44\.89,1\.22$/);
  assert.equal(s.onvolledig, false);
  assert.equal(G.dechSamenvatting([rij("a", 44.89, 1.22)], 44.89, 1.22, "24520", true).onvolledig, true);
});

// Herstel 13-11-2026: een mislukte vervolgpagina van ADEME liet eerder de hele déchèteries-kaart vallen; geen jaar heeft
// bij deze vijf departementen meer dan 100 rijen nodig, dus de werkelijke oorzaak is dat de bron (gemeten 13-11-2026)
// soms een time-out of een verbroken verbinding geeft. De kaart moet dan de al opgehaalde pagina's tonen, niet "fout".
test("déchèteries: één mislukte vervolgpagina geeft onvolledig, geen fout; gmHaal herhaalt meer dan één keer", async () => {
  const { readFileSync } = await import("node:fs");
  const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  assert.match(html, /const dechJaar = \(jr\) => this\.gmHaal\(G\.dechUrl\(c\.dep, jr, 1\)\)\.then\(d1 => \{/);
  assert.match(html, /pag\.forEach\(\(p, i\) => \{ if \(!p\) delete this\._gmCache\[urls\[i\]\]; \}\);/);
  assert.match(html, /rijen: p1\.rijen\.concat\(\.\.\.pag\.filter\(Boolean\)\.map\(p => p\.rijen\)\), jaar:jr, onvolledig: pag\.some\(p => !p\)/);
  assert.doesNotMatch(html, /meer\.some\(m => !m \|\| !G\.leesDechPagina\(m\)\)\) return \{fout:true\}/);
  // gmHaal: minstens twee herhalingen (drie pogingen) bij het standaardpad, geen cache voor een mislukte aanvraag.
  assert.match(html, /const max = opt && opt\.herhaal === false \? 1 : 3/);
  assert.match(html, /p\.then\(d => \{ if \(d === null\) delete this\._gmCache\[url\]; \}\);/);
});

test("drinkwater: url, laatste monster per netwerk, officiële conclusie, parameters", async () => {
  const { readFileSync } = await import("node:fs");
  assert.equal(G.eauUrl("x"), "");
  assert.match(G.eauUrl("24037"), /resultats_dis\?code_commune=24037&size=200&sort=desc&fields=/);
  assert.equal(G.leesEau({}), null);
  assert.equal(G.leesEau({ data: [] }).ok, false);
  const e = G.leesEau(JSON.parse(readFileSync(new URL("./fixture-eau.json", import.meta.url), "utf8")));
  assert.equal(e.ok, true);
  const n = e.netten[0];
  assert.equal(n.datum, "31-08-2026");
  assert.equal(n.conform, true);
  assert.equal(n.niet, false);
  assert.match(n.conclusie, /conforme aux exigences/);
  assert.deepEqual(n.params.map(p => p.label), ["Zuurgraad (pH)", "Nitraat", "Hardheid (titre hydrotimétrique)"]);
  assert.equal(n.params.find(p => p.label === "Nitraat").waarde, "6,6 mg/L");
  assert.equal(n.params.find(p => p.label === "Nitraat").grens, "≤ 50 mg/L");
  const slecht = G.leesEau({ data: [{ date_prelevement: "2026-05-01T08:00:00Z", nom_uge: "A", conclusion_conformite_prelevement: "Eau d'alimentation non conforme aux limites de qualité", code_parametre: 1340, resultat_numerique: 61, libelle_unite: "mg/L", limite_qualite_parametre: "<=50 mg/L" }] });
  assert.equal(slecht.netten[0].niet, true);
  assert.equal(slecht.netten[0].conform, false);
});

test("defibrillatoren: url, filtering van dubbelen, mobiele toestellen en twijfelgevallen, sortering", () => {
  assert.equal(G.daeUrl(null, 1, 1), "");
  assert.match(G.daeUrl(44.85, 0.48, 2), /c_lat_coor1__greater=44\.83018&c_lat_coor1__less=44\.86982&.*page_size=100&page=2$/);
  assert.equal(G.leesDaePagina({}), null);
  assert.equal(G.leesDaePagina({ data: [], meta: { total: 250 } }).paginas, 3);
  const rij = (gid, lat, lon, extra) => Object.assign({ gid, c_nom: "Toestel " + gid, c_adr_num: "1", c_adr_voie: "Rue X", c_com_cp: "24100", c_com_nom: "Bergerac", c_etat_fonct: "En fonctionnement", c_etat_valid: "validées", c_doublon: "f", c_dae_mobile: "f", c_acc: "Extérieur", c_dispo_horaires: "24/7", c_lat_coor1: lat, c_long_coor1: lon }, extra || {});
  const s = G.daeSamenvatting([rij("ver", 44.86, 0.48), rij("dichtbij", 44.851, 0.481), rij("dubbel", 44.851, 0.481, { c_doublon: "t" }), rij("mobiel", 44.851, 0.481, { c_dae_mobile: "t" }),
    rij("twijfel", 44.852, 0.48, { c_etat_valid: "mises en doute" }), rij("uit", 44.852, 0.48, { c_etat_fonct: "Hors service" }), rij("binnen", 44.855, 0.48, { c_acc: "Intérieur", c_dispo_horaires: "Mo-Su off" }),
    rij("weg", 45.5, 0.48), rij("dichtbij", 44.851, 0.481)], 44.85, 0.48, false);
  assert.deepEqual(s.lijst.map(x => x.naam), ["Toestel dichtbij", "Toestel binnen", "Toestel ver"]);
  assert.equal(s.aantal, 3);
  assert.equal(s.lijst[0].altijd, true);
  assert.equal(s.lijst[1].binnen, true);
  assert.equal(s.lijst[1].altijd, false);
  assert.equal(G.daeSamenvatting([], 44.85, 0.48).ok, false);
});

test("brandstofprijzen: url, goedkoopste per soort, verse prijzen, tekort en onzin vallen af", async () => {
  const { readFileSync } = await import("node:fs");
  assert.equal(G.carbUrl(null, 0, 1), "");
  assert.match(G.carbUrl(44.85, 0.48, 2), /within_distance\(geom%2C%20geom'POINT\(0\.48000%2044\.85000\)'%2C%2010km\).*&limit=100&offset=100$/);
  assert.equal(G.leesCarbPagina({}), null);
  assert.equal(G.leesCarbPagina({ results: [], total_count: 250 }).paginas, 3);
  const nu = Date.parse("2026-10-31T12:00:00Z");
  const st = (ville, lat, lon, x) => Object.assign({ ville, adresse: "Rue 1", cp: "24100", geom: { lat, lon } }, x);
  const rijen = [
    st("A", 44.851, 0.481, { gazole_prix: 2.3, gazole_maj: "2026-10-30T10:00:00+00:00", e10_prix: 2.0, e10_maj: "2026-10-30T10:00:00+00:00" }),
    st("B", 44.86, 0.49, { gazole_prix: 2.2, gazole_maj: "2026-10-20T10:00:00+00:00" }),
    st("C", 44.86, 0.49, { gazole_prix: 2.25, gazole_maj: "2026-10-29T10:00:00+00:00", gazole_rupture_debut: "2026-10-28 08:00:00" }),
    st("D", 44.87, 0.5, { gazole_prix: 0.01, gazole_maj: "2026-10-30T10:00:00+00:00", e85_prix: 0.85, e85_maj: "2026-10-31T08:00:00+00:00" }),
    st("E", 44.87, 0.5, { gazole_prix: 2.28, gazole_maj: "2026-10-30T10:00:00+00:00" })
  ];
  const s = G.carbSamenvatting(rijen, 44.85, 0.48, nu);
  assert.equal(s.ok, true);
  const gaz = s.soorten.find(x => x.id === "gazole");
  assert.equal(gaz.prijsTekst, "€ 2,280");
  assert.equal(gaz.plaats, "Rue 1, 24100 E");
  assert.equal(gaz.datum, "30-10-2026");
  assert.equal(gaz.n, 2);
  assert.equal(s.soorten.find(x => x.id === "e10").prijsTekst, "€ 2,000");
  assert.equal(s.soorten.find(x => x.id === "e85").prijsTekst, "€ 0,850");
  assert.equal(s.soorten.find(x => x.id === "sp98"), undefined);
  assert.equal(G.carbSamenvatting([], 44.85, 0.48, nu).ok, false);
  const echt = G.carbSamenvatting(G.leesCarbPagina(JSON.parse(readFileSync(new URL("./fixture-carburants.json", import.meta.url), "utf8"))).rijen, 44.85, 0.48, Date.parse("2026-10-31T12:00:00Z"));
  assert.equal(echt.ok, true);
  assert.ok(echt.soorten.every(x => x.prijs > 0.3 && x.prijs < 5));
});

test("lokaal kopen bij de boer (Agence Bio): url, filter, afstand, geen persoonsgegevens", () => {
  assert.equal(G.agrUrl(44.85, 0.48), "https://opendata.agencebio.org/api/gouv/operateurs/?lat=44.85000&lng=0.48000&dist=15&nb=300");
  assert.equal(G.agrUrl(NaN, 0.48), "");
  assert.equal(G.leesAgr({}), null);
  assert.equal(G.agrSamenvatting(null, 44.85, 0.48), null);
  const adres = { lat: 44.85, long: 0.48, lieu: "1 rue A", codePostal: "24100", ville: "Bergerac", active: true };
  const basis = { id: 1, denominationcourante: "Boerderij A", categories: [{ id: 1 }], annuaireActivites: [{ id: 18 }, { id: 99 }], adressesOperateurs: [adres], venteAnnuaire: { venteParticuliers: true }, siteWebs: [{ url: " https://a.fr ", typeSiteWeb: { nom: "Site Officiel" } }], gerant: "NIET TONEN", telephone: "0600000000" };
  const maak = (x) => Object.assign({}, basis, x);
  const data = { nbTotal: "9", items: [
    basis,
    maak({ id: 2, denominationcourante: "Supermarkt", categories: [{ id: 6 }] }),
    maak({ id: 3, denominationcourante: "Restaurant", categories: [{ id: 1 }, { id: 2 }] }),
    maak({ id: 4, denominationcourante: "Groothandel", categories: [{ id: 7 }] }),
    maak({ id: 5, denominationcourante: "Alleen pro", venteAnnuaire: { venteParticuliers: false } }),
    maak({ id: 6, denominationcourante: "Grote winkel", annuaireActivites: [{ id: 46 }] }),
    maak({ id: 7, denominationcourante: "Te ver", adressesOperateurs: [Object.assign({}, adres, { lat: 45.5 })] }),
    maak({ id: 8, denominationcourante: "Persoonlijke aanhef", adressesOperateurs: [Object.assign({}, adres, { lat: 44.86, lieu: "Mr et Mme DUPONT Jean La Conne" })], siteWebs: [{ url: "http://x.fr", typeSiteWeb: { nom: "Site Officiel" } }, { url: "https://facebook.com/x", typeSiteWeb: { nom: "Facebook" } }] }),
  ] };
  const s = G.agrSamenvatting(data, 44.85, 0.48);
  assert.equal(s.ok, true);
  assert.deepEqual(s.lijst.map(x => x.naam), ["Boerderij A", "Persoonlijke aanhef"]);
  assert.deepEqual(s.lijst[0].wat, ["groenten"]);
  assert.equal(s.lijst[0].web, "https://a.fr");
  assert.equal(s.lijst[1].web, "");
  assert.equal(s.lijst[1].adres, "24100 Bergerac");
  assert.ok(!JSON.stringify(s).includes("NIET TONEN") && !JSON.stringify(s).includes("0600000000"));
  assert.equal(s.afgekapt, true);
  assert.equal(G.agrSamenvatting({ items: [] }, 44.85, 0.48).ok, false);
  const echt = G.agrSamenvatting(JSON.parse(readFileSync(new URL("./fixture-agencebio.json", import.meta.url), "utf8")), 44.85, 0.48);
  assert.equal(echt.ok, true);
  assert.ok(echt.lijst.every(x => x.km <= 15 && x.naam));
});

test("déchèteries: het jaar komt uit de klok, met terugval op het vorige jaar", async () => {
  const { readFileSync } = await import("node:fs");
  const src = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  assert.match(src, /const jr0 = new Date\(\)\.getFullYear\(\);\s*dechJaar\(jr0\)\.then\(r => r\.leeg \? dechJaar\(jr0 - 1\) : r\)/);
});

// Naamwijziging "Mijn gemeente" -> "Chez moi" (18-11-2026): routes, hashes, bestandsnamen en localStorage-sleutels
// blijven ongewijzigd (scherm "gemeente", #/gemeente, gemeente-lib.js, api/gemeente.js); alleen zichtbare teksten.
test("Chez moi: nieuwe naam op de kopbalk, delen, Onze platforms en de sterrenkaart; oude naam alleen nog in developer-commentaar en als zoekterm", () => {
  const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  assert.match(html, /gemeente:"Chez moi", hygiene:"Hygiënecontroles"/);
  assert.match(html, /this\.deelStuk\("gm:" \+ c\.code, "Chez moi: " \+ c\.nom,/);
  const cat = JSON.parse(readFileSync(new URL("../modules.json", import.meta.url), "utf8"));
  assert.equal(cat.startpagina.platforms.find(p => p.id === "gemeente").label, "Chez moi");
  const titels = [];
  (function zoek(o){ if (!o || typeof o !== "object") return;
    if (o.scherm === "gemeente" && typeof o.titel === "string") titels.push(o.titel);
    Object.values(o).forEach(v => { if (Array.isArray(v)) v.forEach(zoek); else if (v && typeof v === "object") zoek(v); }); })(cat.sterrenkaart);
  assert.ok(titels.length > 0 && titels.every(t => t === "Chez moi"));
  assert.equal(cat.planeet.schermen.find(s => s.id === "gemeente").titel, "Chez moi");
  const H = createRequire(import.meta.url)("../hub-lib.js");
  assert.equal(H.regioLabel("24100", "Bergerac"), "Chez moi: 24100 Bergerac");
  const manifest = JSON.parse(readFileSync(new URL("../manifest.webmanifest", import.meta.url), "utf8"));
  assert.equal(manifest.shortcuts.find(s => s.url === "./#/gemeente").name, "Chez moi");
});

test("Chez moi: 'mijn gemeente' is een extra zoekterm zodat de oude naam Chez moi vindt, naast 'chez moi' zelf", () => {
  const cat = JSON.parse(readFileSync(new URL("../modules.json", import.meta.url), "utf8"));
  const o = cat.gemeenteZoek.onderwerpen.find(x => x.titel === "Chez moi");
  assert.ok(o, "er is een algemene zoekregel voor Chez moi");
  const norm = s => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  ["mijn gemeente", "chez moi"].forEach(term => {
    const woorden = term.split(" ");
    assert.ok(woorden.every(w => norm(o.woorden + " " + o.titel).includes(w)), term);
  });
});

test("Chez moi: brede kaart naar Nedergids direct onder de kop, met postcode als die bekend is, anders zonder", () => {
  const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  assert.match(html, /data-gm-ng="1" href="\{\{ gmNgUrl \}\}" target="_blank" rel="noopener"[^>]*>\s*<span[^>]*>\{\{ gmNgTitel \}\}<\/span><span[^>]*>Dienstverleners, overheden en Nederlanders bij jou in de buurt<\/span><\/a>/);
  assert.match(html, /const gmNgPc = G && G\.postcodeOk\(gm\.pc\) \? gm\.pc : \(G && G\.postcodeOk\(gm\.zocht\) \? gm\.zocht : ""\);/);
  assert.match(html, /gmNgTitel: \(gmNgPc \? "Zoek in Nedergids rond " \+ gmNgPc \+ \(c && c\.nom \? " " \+ c\.nom : ""\) : "Zoek in Nedergids"\) \+ " ↗",/);
  // Keuze A (19-11-2026): de kaart opent nedergids.nl met de postcode, niet meer het oude zoekscherm in de app.
  assert.match(html, /gmNgUrl: window\.IfNg \? window\.IfNg\.zoekUrl\(gmNgPc\) : "https:\/\/nedergids\.nl\/zoek"/);
  assert.ok(!/gmNaarNedergids|gmNgOpen/.test(html));
});

test("Base: duizendtekens gelezen, een koopprijs herkend", () => {
  for (const [inv, uit] of [["4000", 4000], ["4.000", 4000], ["4 000", 4000], ["4,000", 4000], ["4000,50", 4000.5], ["4.000,50", 4000.5], ["360.000", 360000], ["1.200.000", 1200000], ["", null], ["0", null], [",", null], ["1.2.3", null]])
    assert.equal(G.leesBase(inv), uit, inv);
  assert.equal(G.lijktKoopprijs(10000), false); assert.equal(G.lijktKoopprijs(10001), true); assert.equal(G.lijktKoopprijs(null), false);
});
