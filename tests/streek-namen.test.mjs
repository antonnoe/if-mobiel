// Geen namen van privépersonen bij levensgebeurtenissen (02-12-2026). Echt voorbeeld: de doop van ERN Paris in de fixture van de verenigingenkalender.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const S = require("../streek-lib.js");
const lees = f => JSON.parse(fs.readFileSync(new URL("./" + f, import.meta.url), "utf8"));
const html = fs.readFileSync(new URL("../index.html", import.meta.url), "utf8");

test("rite-woorden: alleen het soort dienst blijft staan", () => {
  assert.equal(S.zonderNamen("Kerkdienst - Doop Elisa Mirjam Braakman"), "Kerkdienst, doop");
  assert.equal(S.zonderNamen("Mariage de Jean Dupont et Marie X"), "Mariage");
  assert.equal(S.zonderNamen("Obsèques de M. Dupont"), "Obsèques");
  assert.equal(S.zonderNamen("Kerkdienst met doop van Jan Jansen"), "Kerkdienst, doop");
  assert.equal(S.zonderNamen("Uitvaart Piet Pieters"), "Uitvaart");
  assert.equal(S.zonderNamen("Baptême de Léa Martin"), "Baptême");
  assert.equal(S.zonderNamen("Trouwdienst Anna en Bram Visser"), "Trouwdienst");
  assert.equal(S.zonderNamen("In memoriam Jan Jansen"), "In memoriam");
  assert.equal(S.zonderNamen("Messe de funérailles de Marie Curie"), "Messe de funérailles");
  assert.ok(!/[–—]/.test(S.zonderNamen("Kerkdienst – Doop Elisa Braakman")));
});
test("tegenvoorbeelden blijven ongewijzigd", () => {
  ["Hommage à Johnny Hallyday", "Concert de Noël", "Kerkdienst - Kerstmis", "Tribute to Queen", "Festival de jazz", "Le Mariage de Figaro", "Lezing over huwelijk en gezin",
    "Funérailles nationales", "Doop", "Kerkdienst - Doop", "Herdenkingsconcert Johnny Hallyday"].forEach(t => assert.equal(S.zonderNamen(t), t, t));
});
test("idempotent", () => {
  ["Kerkdienst - Doop Elisa Mirjam Braakman", "Mariage de Jean Dupont et Marie X"].forEach(t => { const a = S.zonderNamen(t); assert.equal(S.zonderNamen(a), a); });
});
test("verenigingsitems: titel ingekort, id blijft op de oorspronkelijke titel gebaseerd", () => {
  const items = S.verLees(lees("fixture-verenigingen.json"), lees("fixture-ver-locaties.json"), "2026-12-02");
  const doop = items.find(i => /^ver-ern-paris-.*doop/.test(i.id) || /doop/.test(i.id));
  assert.ok(doop, "doop-item gevonden");
  assert.equal(doop.titel, "Kerkdienst, doop");
  assert.match(doop.id, /doop-elisa-mirjam-braakman/);
  assert.ok(!items.some(i => /Braakman/.test(i.titel)));
});
test("DATAtourisme: titel ingekort en beschrijving weggelaten", () => {
  const poi = { uuid: "11111111-2222-3333-4444-555555555555", label: { fr: ["Mariage de Jean Dupont et Marie X"] }, type: ["schema:Event", "https://www.datatourisme.fr/ontology/core#Market"],
    takesPlaceAt: [{ startDate: "2026-12-12", endDate: "2026-12-12" }], hasDescription: [{ description: { fr: ["Jean Dupont et Marie X se marient."] } }] };
  const it = S.maakItem(poi, { van: "2026-12-02", tot: "2027-01-01" });
  assert.ok(it);
  assert.equal(it.titel, "Mariage");
  assert.equal(it.beschrijving, "");
  const l = S.leesItem(Object.assign({}, it, { titel: "Mariage de Jean Dupont et Marie X", beschrijving: "Jean Dupont" }));
  assert.equal(l.titel, "Mariage");
  assert.equal(l.beschrijving, "");
});
test("versie", () => { assert.match(fs.readFileSync(new URL("../sw.js", import.meta.url), "utf8"), /VERSIE = "2026-12-02-17"/); });
