// Lege weekenduitkomst in afstandstaal (03-12-2026, keuze A).
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const S = require("../streek-lib.js");
const basis = { depTxt: "Hérault (34)", groepNaam: "Nederlandse verenigingen", alleAantal: 5, welVerder: true, buurNamen: ["Aude", "Aveyron"] };

test("straal 30 met filter: afstandstaal, geen departement of buren", () => {
  const r = S.leegWeekend({ ...basis, straal: 30 });
  assert.equal(r.kop, "Binnen 30 km staat dit weekend niets bij Nederlandse verenigingen.");
  assert.deepEqual(r.uitwegen.map(u => u.titel), ["Toon alle soorten dit weekend", "Kijk verder vooruit", "Vergroot naar 50 km"]);
  assert.equal(r.uitwegen[0].sub, "5 evenementen binnen 30 km");
  assert.ok(!JSON.stringify(r).match(/Hérault|buurdepartementen|Aude/));
});
test("zonder filter en 1 evenement", () => {
  const r = S.leegWeekend({ ...basis, straal: 20, groepNaam: "", alleAantal: 0, welVerder: false });
  assert.equal(r.kop, "Binnen 20 km staat dit weekend niets.");
  assert.deepEqual(r.uitwegen.map(u => u.titel), ["Vergroot naar 30 km"]);
  assert.equal(S.leegWeekend({ ...basis, straal: 20, alleAantal: 1 }).uitwegen[0].sub, "1 evenement binnen 20 km");
});
test("straal 50: hele departement", () => {
  const r = S.leegWeekend({ ...basis, straal: 50 });
  assert.equal(r.uitwegen[r.uitwegen.length - 1].titel, "Bekijk het hele departement");
});
test("straal 0: departementstekst en buurdepartementen ongewijzigd", () => {
  const r = S.leegWeekend({ ...basis, straal: 0 });
  assert.equal(r.kop, "In Hérault (34) staat dit weekend niets bij Nederlandse verenigingen.");
  assert.equal(r.uitwegen[0].sub, "5 evenementen in Hérault (34)");
  assert.deepEqual(r.uitwegen.map(u => u.id), ["alles", "verder", "buren"]);
  assert.equal(r.uitwegen[2].sub, "Aude, Aveyron");
});
test("index.html gebruikt leegWeekend", () => {
  const h = fs.readFileSync(new URL("../index.html", import.meta.url), "utf8");
  assert.match(h, /S\.leegWeekend\(/);
  assert.doesNotMatch(h, /"In " \+ depTxt \+ " staat dit weekend niets"/);
});
