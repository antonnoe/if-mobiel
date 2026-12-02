// Afstand kiezen in In je streek (03-12-2026): straal, buurdepartementen, filter en ontdubbelen. Fixtures: echte momentopname van /api/streek?dep= (02-12-2026).
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const S = require("../streek-lib.js");
const cat = JSON.parse(fs.readFileSync(new URL("../modules.json", import.meta.url), "utf8")).streek;
const fx = JSON.parse(fs.readFileSync(new URL("./fixture-afstand.json", import.meta.url), "utf8"));
const lees = d => S.leesAntwoord({ items: fx[d] }).items;
const PLEK = { sourdeval: { c: { lat: 48.72, lon: -0.92 }, eigen: "50", ref: "s" }, boussac: { c: { lat: 46.35, lon: 2.22 }, eigen: "23", ref: "b" } };
function uitkomst(p, r) {
  const buren = S.burenBinnen(p.c, r, cat.centra, p.eigen);
  let items = lees(p.eigen);
  buren.forEach(d => { assert.ok(fx[d], "fixture voor " + d); items = items.concat(lees(d)); });
  return { buren, eigen: S.filterStraal(lees(p.eigen), p.c, r, p.eigen), alle: S.filterStraal(S.ontdubbel(items), p.c, r, p.eigen) };
}

test("straal: drie keuzes, standaard 30, volgende en ongeldige waarde", () => {
  assert.deepEqual(S.STRALEN, [20, 30, 50]);
  assert.equal(S.STRAAL_STANDAARD, 30);
  assert.equal(S.geldigeStraal("50"), 50);
  assert.equal(S.geldigeStraal("7"), 30);
  assert.equal(S.volgendeStraal(20), 30);
  assert.equal(S.volgendeStraal(30), 50);
  assert.equal(S.volgendeStraal(50), 0);
});

test("burenBinnen: de buren van Sourdeval en Boussac, dichtstbijzijnde eerst, nooit het eigen departement", () => {
  const s = S.burenBinnen(PLEK.sourdeval.c, 30, cat.centra, "50");
  assert.deepEqual(s.slice().sort(), ["14", "35", "53", "61"]);
  assert.ok(!s.includes("50"));
  const b = S.burenBinnen(PLEK.boussac.c, 30, cat.centra, "23");
  for (const n of ["36", "03", "18", "87", "63"]) assert.ok(b.includes(n), n);
  assert.ok(S.burenBinnen(PLEK.sourdeval.c, 50, cat.centra, "50").length <= S.BUREN_MAX);
  assert.deepEqual(S.burenBinnen(null, 30, cat.centra, "50"), []);
  assert.deepEqual(S.burenBinnen(PLEK.sourdeval.c, 30, {}, "50"), []);
});

test("Sourdeval: binnen 30 km komen evenementen uit buurdepartementen mee", () => {
  const u = uitkomst(PLEK.sourdeval, 30);
  assert.equal(u.eigen.length, 28);
  assert.equal(u.alle.length, 60);
  const depVan = it => S.depVoorPostcode(it.postcode);
  assert.ok(u.alle.some(it => ["14", "61", "35", "53"].includes(depVan(it))), "item uit een buurdepartement");
  assert.equal(uitkomst(PLEK.sourdeval, 20).alle.length, 16);
  assert.ok(uitkomst(PLEK.sourdeval, 50).alle.length > 200);
});

test("Boussac: binnen 30 km komen evenementen uit buurdepartementen mee", () => {
  const u = uitkomst(PLEK.boussac, 30);
  assert.equal(u.eigen.length, 37);
  assert.equal(u.alle.length, 65);
  assert.ok(u.alle.some(it => ["36", "03", "18", "87", "63"].includes(S.depVoorPostcode(it.postcode))));
  assert.equal(uitkomst(PLEK.boussac, 20).alle.length, 17);
});

test("de dep-methode geeft dezelfde evenementen als de straalaanvraag van de bron (20 en 30 km)", () => {
  for (const [naam, p] of Object.entries(PLEK)) for (const r of [20, 30]) {
    const ref = new Set(fx.geo[p.ref + r]);
    const mijn = new Set(uitkomst(p, r).alle.map(i => i.id));
    for (const id of ref) if (S.leesItem(fx[p.eigen].concat(...Object.keys(fx).filter(k => /^\d/.test(k)).map(k => fx[k])).find(i => i.id === id) || {})) assert.ok(mijn.has(id), naam + " " + r + " mist " + id);
    assert.ok(mijn.size >= 1);
  }
});

test("de marge van 70 km is ruim genoeg: geen enkel item binnen de straal ligt in een departement buiten de buurlijst", () => {
  for (const p of Object.values(PLEK)) for (const r of S.STRALEN) {
    const buren = new Set(S.burenBinnen(p.c, r, cat.centra, p.eigen).concat(p.eigen));
    Object.keys(fx).filter(k => /^\d/.test(k)).forEach(d => {
      if (buren.has(d)) return;
      lees(d).forEach(it => assert.ok(S.afstandKm(p.c.lat, p.c.lon, it.lat, it.lon) > r, d + " zou binnen " + r + " km vallen"));
    });
  }
});

test("filterStraal: zonder coordinaten alleen in het eigen departement, verenigingen volgen de bestaande regel", () => {
  const c = { lat: 48.72, lon: -0.92 };
  const zonder = (id, pc) => ({ id, titel: id, voorkomens: [{ van: "2026-12-05", tot: "2026-12-05" }], gemeente: "X", postcode: pc, lat: null, lon: null });
  const items = [zonder("a", "50140"), zonder("b", "61100"), zonder("c", ""),
    { id: "v1", titel: "v1", ver: { dep: "", werk: null }, voorkomens: [] }, { id: "v2", titel: "v2", ver: { dep: "61" }, voorkomens: [] }, { id: "v3", titel: "v3", ver: { dep: "50" }, voorkomens: [] }];
  assert.deepEqual(S.filterStraal(items, c, 30, "50").map(i => i.id), ["a", "v1", "v3"]);
  assert.equal(S.filterStraal([{ id: "ver", titel: "t", lat: 48.7, lon: -0.9, voorkomens: [] }], c, 20, "50").length, 1);
  assert.equal(S.filterStraal([{ id: "ver", titel: "t", lat: 40, lon: 5, voorkomens: [] }], c, 50, "50").length, 0);
});

test("ontdubbel: zelfde id of zelfde titel, datum en gemeente; dezelfde titel in een andere gemeente blijft", () => {
  const mk = (id, titel, gem) => ({ id, titel, gemeente: gem, voorkomens: [{ van: "2026-12-05", tot: "2026-12-05" }] });
  const l = S.ontdubbel([mk("1", "Marché de Noël", "Vire"), mk("1", "Marché de Noël", "Vire"), mk("2", "Marche de noel", "Vire"), mk("3", "Marché de Noël", "Flers")]);
  assert.deepEqual(l.map(i => i.id), ["1", "3"]);
});
