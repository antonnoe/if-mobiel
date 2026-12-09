// 09-12-2026: module "Erfrecht en familierecht" (recht.infofrankrijk.com) in de app, volledig scherm, geen tegel.
// Draaien: node --test tests/recht.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const lees = f => readFileSync(new URL("../" + f, import.meta.url), "utf8");
const cat = JSON.parse(lees("modules.json"));
const m = cat.modules.find(x => x.id === "recht");

test("recht: iframe op volle hoogte naar recht.infofrankrijk.com, onder een bestaand thema", () => {
  assert.ok(m);
  assert.equal(m.kind, "iframe");
  assert.equal(m.weergave, "volledig");
  assert.equal(m.url, "https://recht.infofrankrijk.com/");
  assert.ok(cat.themas.some(t => t.id === m.thema));
  assert.ok(cat.groepen.some(g => g.id === m.groep));
  assert.notEqual(m.zichtbaar, false);
  assert.notEqual(m.standaard, "uit");
  assert.equal(m.rechten, undefined); // geen extra iframe-rechten nodig
});

test("recht: vindbaar via zoeken (naam, zoekwoorden) en tekst in je-vorm zonder lange streepjes", () => {
  const hooi = (m.naam + " " + m.meta + " " + m.zoekwoorden).toLowerCase();
  for (const w of ["erfrecht", "familierecht", "notaris", "testament", "huwelijksvoorwaarden"]) assert.ok(hooi.includes(w), w);
  const tekst = [m.naam, m.kort, m.meta, m.over].join(" ");
  assert.ok(!/[–—]/.test(tekst));
  assert.ok(!/\b(u|uw)\b/i.test(tekst));
});

test("recht: negen themategels, geen tiende, en de module heeft geen eigen tegel of hash-route", () => {
  assert.equal(cat.themas.length, 9);
  assert.ok(!cat.themas.some(t => t.id === "recht"));
  assert.ok(!/recht/.test(lees("nav-lib.js").match(/var TOP = \{[^}]*\}/)[0]));
});

test("oude module erfrecht is verborgen sinds 9-12-2026, recht is de enige erfrechtmodule", () => {
  const c = JSON.parse(readFileSync(new URL("../modules.json", import.meta.url), "utf8"));
  assert.equal(c.modules.find(m => m.id === "erfrecht").zichtbaar, false);
  assert.notEqual(c.modules.find(m => m.id === "recht").zichtbaar, false);
});
