// Verenigingsevenementen uit buurdepartementen in de afstandslijst (03-12-2026). Fixtures: echte momentopnamen van de verenigingenkalender.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const S = require("../streek-lib.js");
const lees = f => JSON.parse(fs.readFileSync(new URL("./" + f, import.meta.url), "utf8"));
const cat = lees("../modules.json").streek, centra = cat.centra;
const V = "2026-12-02";
const items = S.verLees(lees("fixture-verenigingen.json"), lees("fixture-ver-locaties.json"), V);
const PL = { sourdeval: [{ lat: 48.72, lon: -0.92 }, "50"], boussac: [{ lat: 46.35, lon: 2.22 }, "23"], beziers: [{ lat: 43.34, lon: 3.22 }, "34"], bergerac: [{ lat: 44.85, lon: 0.48 }, "24"], nimes: [{ lat: 43.84, lon: 4.36 }, "30"] };
const voor = k => S.verVoorDep(items, PL[k][1], centra, V);
const na = (k, r) => S.verInStraal(items, PL[k][0], r, PL[k][1], centra, V);
const erbij = (k, r) => { const v = new Set(voor(k).map(i => i.id)); return [...new Set(na(k, r).filter(i => !v.has(i.id)).map(i => i.ver.id))].sort(); };

test("Sourdeval 50140 en Boussac 23600: geen verenigingen in de fixture, dus 0 voor en na bij 20, 30 en 50 km", () => {
  for (const k of ["sourdeval", "boussac"]) for (const r of [20, 30, 50]) { assert.equal(voor(k).length, 0); assert.equal(na(k, r).length, 0); }
});
test("het eigen departement blijft zoals voorheen: nooit minder dan verVoorDep", () => {
  for (const k of Object.keys(PL)) for (const r of [20, 30, 50]) {
    const n = new Set(na(k, r).map(i => i.id)); voor(k).forEach(i => assert.ok(n.has(i.id), k + " " + r));
  }
});
test("NVLR (werkgebied Languedoc) rond een plaats in 34 bij 30 km: alle tien de NVLR-items, zoals voorheen", () => {
  assert.equal(voor("beziers").length, 10);
  const n = na("beziers", 30);
  assert.equal(n.length, 10);
  assert.ok(n.every(i => i.ver.id === "nvlr"));
  assert.ok(n.some(i => !i.ver.dep), "ook items zonder postcode");
});
test("zonder postcode: het werkgebied raakt de cirkel (afstand middelpunten <= straal + radius_km)", () => {
  assert.deepEqual(erbij("bergerac", 20), ["lotgenoten"]); // Montauban, werkgebied Lot (radius 80 km) raakt de cirkel van 20 km rond Bergerac
  assert.deepEqual(erbij("nimes", 30), []);
  assert.ok(erbij("nimes", 50).includes("anm"), "ANM (Var/Provence, 80 km) komt bij 50 km erbij");
  assert.deepEqual(erbij("beziers", 20), []);
});
test("met postcode in een ander departement: middelpunt van dat departement binnen de straal", () => {
  const model = items.find(i => i.ver.dep);
  const mk = dep => Object.assign({}, model, { id: "x-" + dep, ver: Object.assign({}, model.ver, { dep, deps: [dep], werk: null }) });
  const c = { lat: 43.18, lon: 3.0 }; // Narbonne, departement 11
  const in12 = S.verInStraal([mk("34"), mk("66"), mk("75")], c, 50, "11", centra, V);
  const afst = d => S.afstandKm(c.lat, c.lon, centra[d][0], centra[d][1]);
  assert.deepEqual(in12.map(i => i.ver.dep).sort(), ["34", "66", "75"].filter(d => afst(d) <= 50));
  assert.ok(!in12.some(i => i.ver.dep === "75"));
});
test("verlopen events en straal 0 (hele eigen departement): oude regel", () => {
  assert.equal(S.verInStraal(items, PL.beziers[0], 30, "34", centra, "2030-01-01").length, 0);
  assert.equal(S.verInStraal(items, null, 0, "34", centra, V).length, voor("beziers").length);
});
test("sortering en weergave: regio-items achteraan binnen de dag, nooit een km bij verenigingen", () => {
  const met = S.metAfstand(na("beziers", 30), { lat: 43.34, lon: 3.22, centra });
  met.forEach(i => assert.ok(typeof i.km === "number"));
  const m = met.map(i => Object.assign({}, i, { voorkomens: [{ van: "2026-12-10", tot: "2026-12-10", tijd: "" }] }));
  const ind = S.indeling(m.filter(i => i.ver), "2026-12-02", 30);
  const rijen = [].concat(ind.weekend, ind.volgende, ind.later).flatMap(d => d.rijen.map(r => r.item));
  const eerstRegio = rijen.findIndex(i => !i.ver.dep);
  if (eerstRegio >= 0) assert.ok(rijen.slice(eerstRegio).every(i => !i.ver.dep));
  const html = fs.readFileSync(new URL("../index.html", import.meta.url), "utf8");
  assert.ok(html.includes("S.verInStraal(st.verItems, {lat:bu.lat, lon:bu.lon}, 30"), "Chez moi-kaart gebruikt dezelfde logica (30 km)");
  assert.ok(html.includes("heeftKm = it => !it.ver"));
});
