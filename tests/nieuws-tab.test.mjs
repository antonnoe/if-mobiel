// Nieuws-tab uit Nieuwsvoorziening (28-11-2026): mapping van lijst, bericht en overheid, PEIL alleen groen, beeld en onderschrift,
// foutmeldingen zonder terugval, en de plek in index.html. Fixtures: echte antwoorden van nieuws.infofrankrijk.com (28-11-2026),
// aangevuld met een Unsplash-bericht en een oranje PEIL-koppeling (synthetisch).
// Draaien: node --test tests/nieuws-tab.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const Nv = createRequire(import.meta.url)("../nieuwsvoorziening-lib.js");
const fx = JSON.parse(fs.readFileSync(path.join(root, "tests", "fixture-nieuws-tab.json"), "utf8"));
const detail = JSON.parse(fs.readFileSync(path.join(root, "tests", "fixture-nieuws-detail.json"), "utf8"));
const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
const claude = fs.readFileSync(path.join(root, "CLAUDE.md"), "utf8");
const antwoord = (d, ok = true) => () => Promise.resolve({ ok, status: ok ? 200 : 502, json: () => Promise.resolve(d) });

test("urls: vaste host, kanaal infopoche, limiet 40 voor nieuws en overheid, id alleen veilig", () => {
  assert.equal(Nv.nieuwsUrl(), "https://nieuws.infofrankrijk.com/api/nieuws?kanaal=infopoche&limiet=40");
  assert.equal(Nv.overheidUrl(), "https://nieuws.infofrankrijk.com/api/overheid?limiet=40");
  assert.equal(Nv.detailUrl("79ccae62-9b44"), "https://nieuws.infofrankrijk.com/api/nieuws/79ccae62-9b44");
  assert.equal(Nv.detailUrl("../x"), "");
});

test("lijst: nieuwste eerst, kapotte items vallen af, beeld en bronnen worden gemapt", () => {
  const items = Nv.leesNieuws(fx.lijst);
  const t = items.map(i => Date.parse(i.datum));
  assert.deepEqual(t, [...t].sort((a, b) => b - a), "nieuwste eerst");
  assert.ok(!items.some(i => i.id === "kapot"));
  const b = items.find(i => i.id === "79ccae62-9b44-4a4c-86f8-8c5601807078");
  assert.equal(b.beeld.src, "https://nieuws.infofrankrijk.com/illustraties/politiek-burgemeester-sjerp-fr.svg");
  assert.equal(b.beeld.png, "https://nieuws.infofrankrijk.com/illustraties/politiek-burgemeester-sjerp-fr.png");
  assert.ok(b.bronnen.length >= 2);
  assert.ok(b.bronnen.every(x => /^https:/.test(x.url) && x.naam && x.kop), "naam, originele kop en https-url per bron");
  assert.ok(Date.parse(b.datum) > 0);
  assert.equal(Nv.leesNieuws(null), null);
  assert.equal(Nv.leesNieuws({ fout: "x" }), null);
  assert.deepEqual(Nv.leesNieuws({ berichten: [] }), []);
});

test("onderschrift: eigen illustratie 'naam · illustratie Communities Abroad', Unsplash met fotograaf en links, geen beeld is null", () => {
  const items = Nv.leesNieuws(fx.lijst);
  assert.equal(items.find(i => i.id === "79ccae62-9b44-4a4c-86f8-8c5601807078").beeld.tekst, "Burgemeester · illustratie Communities Abroad");
  const foto = items.find(i => i.id === "foto-1").beeld;
  assert.equal(foto.foto, true);
  assert.equal(foto.tekst, "Foto: Jan Jansen via Unsplash");
  assert.equal(foto.makerUrl, "https://unsplash.com/@jan");
  assert.equal(foto.bronUrl, "https://unsplash.com/");
  assert.equal(items.find(i => i.id === "zonder-beeld").beeld, null);
});

test("PEIL: alleen groene koppelingen; een koppeling met een andere zekerheid telt niet, ook niet voor de portemonneekeuze", () => {
  const items = Nv.leesNieuws(fx.lijst);
  const groen = items.find(i => i.id === "523a0d4d-be78-44fc-badc-43b540fe30a1");
  assert.deepEqual(groen.peil.map(p => p.naam), ["SMIC, wettelijk minimumloon"]);
  assert.equal(groen.portemonnee, true);
  const oranje = items.find(i => i.id === "oranje-1");
  assert.deepEqual(oranje.peil, []);
  assert.equal(oranje.portemonnee, false);
  assert.deepEqual(Nv.portemonneeLijst(items).map(i => i.id), ["523a0d4d-be78-44fc-badc-43b540fe30a1"]);
  assert.equal(Nv.PEIL_URL, "https://communitiesabroad.com/peil");
});

test("bericht: tekst als alinea's, krantennamen alleen in het bronnenblok", () => {
  const i = Nv.leesDetail(detail);
  assert.ok(i.alineas.length >= 3);
  assert.ok(i.alineas.every(a => a && !/\n/.test(a)));
  assert.ok(i.bronnen.length >= 2);
  const kranten = i.bronnen.map(b => b.naam.split(/\s+[—–-]\s+/)[0]);
  for (const k of kranten) assert.ok(!i.alineas.join(" ").includes(k), "krantennaam in de tekst: " + k);
  assert.equal(Nv.leesDetail({}), null);
});

test("overheid: titel en https-link verplicht, volgparameters uit de link, nieuwste eerst", () => {
  const o = Nv.leesOverheid(fx.overheid);
  assert.equal(o.length, 3, "het item met een http-link valt af");
  const vp = o.find(x => /vie-publique/.test(x.url));
  assert.equal(vp.url, "https://www.vie-publique.fr/eclairage/305500-pib-pouvoir-achat-dans-la-zone-euro-ou-se-situe-la-france");
  assert.equal(vp.themaNaam, "Economie");
  assert.equal(vp.bron, "vie-publique.fr");
  assert.ok(Date.parse(o[0].datum) >= Date.parse(o[o.length - 1].datum));
  assert.equal(Nv.leesOverheid({ aantal: 0 }), null);
});

test("laden: anoniem en zonder eigen headers; uitval wijst af (geen terugval op iets anders)", async () => {
  let opt, url;
  const items = await Nv.laadNieuws((u, o) => { url = u; opt = o; return antwoord(fx.lijst)(); });
  assert.equal(url, Nv.nieuwsUrl());
  assert.equal(opt.credentials, "omit");
  assert.equal(opt.headers, undefined);
  assert.ok(items.length >= 4);
  assert.equal((await Nv.laadOverheid(antwoord(fx.overheid))).length, 3);
  assert.equal((await Nv.laadDetail(antwoord(detail), "x1")).id, detail.id);
  await assert.rejects(Nv.laadNieuws(antwoord({ fout: "x" }, false)));
  await assert.rejects(Nv.laadNieuws(() => Promise.reject(new TypeError("Failed to fetch"))));
  await assert.rejects(Nv.laadNieuws(antwoord({ iets: 1 })));
  await assert.rejects(Nv.laadOverheid(antwoord({ iets: 1 })));
  await assert.rejects(Nv.laadDetail(antwoord(detail), "../x"));
});

test("meldingen: je-vorm, gewone taal, geen technische woorden", () => {
  for (const m of [Nv.MELDING_NIEUWS_UIT, Nv.MELDING_OVERHEID_UIT, Nv.MELDING_TEKST_UIT]) {
    assert.ok(!/status|json|fetch|cors|error|\bu\b|\buw\b/i.test(m), m);
  }
  assert.match(Nv.MELDING_NIEUWS_UIT, /Probeer het zo nog eens/);
});

test("index.html: de Nieuws-tab leest Nieuwsvoorziening; nlfr-menu alleen nog voor de tegels, archief weg", () => {
  assert.ok(!html.includes("actueel-archief"), "geen archief-aanroep meer");
  assert.ok(!html.includes("laadArchief") && !html.includes("nwOpenArchief"));
  assert.match(html, /NIEUWS_TEGEL_SOORTEN = \["infofrankrijk", "verenigingen"\]/);
  assert.match(html, /NieuwsLib\.alleenSoorten\(u\.tegels, NIEUWS_TEGEL_SOORTEN\)/);
  assert.match(html, /Nv\.laadNieuws\(fetch\)/);
  assert.match(html, /Nv\.laadOverheid\(fetch\)/);
  assert.match(html, /Nv\.laadDetail\(fetch, id\)/);
  assert.ok(html.includes('openLees("nv", "nv/" + a.id, false)'));
  // geen mix: bij uitval geen terugval op de oude stroom (geen voorbeeldlijst en geen ontdubbeling meer)
  assert.ok(!html.includes("nwVoorbeeld") && !html.includes("ACTUEEL") && !html.includes("Nv.ontdubbel"));
  assert.match(html, /chip\("overheid", "Overheid"\)/);
  assert.match(html, /chip\("peil", "Raakt je portemonnee"\)/);
});

test("index.html: beeld met onderschrift, PEIL-regel en link naar het hele nieuws; hittargets en lettergrootte", () => {
  assert.match(html, /data-nw-beeld="1"/);
  assert.match(html, /<img src="\{\{ b\.beeldSrc \}\}"[^>]*loading="lazy"/);
  assert.match(html, /data-nw-peil="1" href="\{\{ q\.href \}\}"[^>]*min-height:44px/);
  assert.match(html, /<a data-nw-alles="1" href="\{\{ nwAlles\.href \}\}" target="_blank" rel="noopener"[^>]*min-height:56px/);
  assert.match(html, /Raakt PEIL: /);
  assert.match(html, /Lees het origineel \(nieuw tabblad\)/);
  assert.match(html, /Open de officiële pagina \(nieuw tabblad\) &#8599;/);
  assert.equal(Nv.ALLES_URL, "https://nieuws.infofrankrijk.com");
});

test("CLAUDE.md: sectie Nieuws uit Nieuwsvoorziening, met de tijdelijke bron voor de NL'ers-tegels", () => {
  assert.match(claude, /## Nieuws uit Nieuwsvoorziening \(28-11-2026\)/);
  assert.match(claude, /tijdelijk/i);
});
