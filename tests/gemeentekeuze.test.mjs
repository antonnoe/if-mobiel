import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const H = require("../hub-lib.js");

const meer = [{ nom: "Beussent", population: 500 }, { nom: "Montreuil-sur-Mer", population: 2000 }];
const een = [{ nom: "Nice" }];

test("meer gemeenten: keuze nodig, nooit stil de grootste", () => {
  const s = H.gemeenteStand(H.gemeenteNamen(meer), null, "62170");
  assert.equal(s.vraag, "kiezen");
  assert.equal(s.plaats, "");
  assert.equal(H.plaatsUitApi(meer), "");
});

test("een gemeente: geen keuze", () => {
  const s = H.gemeenteStand(H.gemeenteNamen(een), null, "06000");
  assert.equal(s.vraag, "");
  assert.equal(s.plaats, "Nice");
});

test("opgeslagen eigen keuze bij dezelfde postcode blijft", () => {
  const o = JSON.stringify({ postcode: "62170", plaats: "Beussent", zelf: true });
  const s = H.gemeenteStand(H.gemeenteNamen(meer), o, "62170");
  assert.equal(s.vraag, "");
  assert.equal(s.plaats, "Beussent");
  assert.equal(H.plaatsZelfUitOpslag(o, "62170"), true);
});

test("oude opslag zonder eigen keuze: eenmaal vragen of het klopt", () => {
  const o = JSON.stringify({ postcode: "62170", plaats: "Montreuil-sur-Mer" });
  const s = H.gemeenteStand(H.gemeenteNamen(meer), o, "62170");
  assert.equal(s.vraag, "klopt");
  assert.equal(H.plaatsZelfUitOpslag(o, "62170"), false);
});

test("andere postcode: opnieuw kiezen", () => {
  const o = JSON.stringify({ postcode: "62170", plaats: "Beussent", zelf: true });
  assert.equal(H.gemeenteStand(H.gemeenteNamen(meer), o, "62650").vraag, "kiezen");
  assert.equal(H.plaatsZelfUitOpslag(o, "62650"), false);
});

test("geen antwoord van de diensten: geen vraag", () => {
  assert.equal(H.gemeenteStand([], null, "62170").vraag, "");
});

test("zoekveld filtert zonder accenten", () => {
  assert.deepEqual(H.filterGemeenten(["Étaples", "Beussent"], "etap"), ["Étaples"]);
  assert.equal(H.filterGemeenten(["Étaples", "Beussent"], "").length, 2);
});

// Herstelronde 1 (26-12-2026)
const B = require("../bijjou-lib.js");
const { readFileSync } = require("node:fs");
const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const antwoord = { ok: true, gemeenten: [
  { nom: "Beussent", code: "62123", population: 500, centre: { coordinates: [1.8, 50.55] } },
  { nom: "Montreuil-sur-Mer", code: "62588", population: 2000, centre: { coordinates: [1.76, 50.46] } } ] };

test("Bij jou: de gekozen gemeente bepaalt de kop en het punt", () => {
  const p = B.gemeentePunt(antwoord, "Beussent");
  assert.equal(p.code, "62123");
  assert.equal(B.kopTekst("62170", p), "Bij jou, 62170 Beussent");
});

test("Bij jou zonder keuze bij meer gemeenten: niet 'Bij jou'", () => {
  const p = B.gemeentePunt(antwoord, "");
  assert.equal(p.code, "62588");
  assert.equal(p.eigen, false);
  assert.equal(B.kopTekst("62170", p), "Rond postcode 62170");
});

test("Bij jou bij een enige gemeente: met naam", () => {
  const p = B.gemeentePunt({ gemeenten: [antwoord.gemeenten[0]] }, "");
  assert.equal(B.kopTekst("62170", p), "Bij jou, 62170 Beussent");
});

test("Bij jou: een andere gemeentekeuze laadt opnieuw", () => {
  const o = { soort: "zorg", anker: "zorg", titel: "x" };
  assert.notEqual(B.sleutel(o, "62170", "Beussent"), B.sleutel(o, "62170", ""));
});

test("teksten van het postcodeblad en Chez moi", () => {
  assert.ok(!html.includes("Alleen de postcode, vijf cijfers"));
  assert.ok(html.includes("dan kies je daarna je eigen gemeente"));
  assert.ok(!html.includes("Tik op de jouwe"));
  assert.ok(html.includes('st.plaats ? "Andere gemeente kiezen" : "Kies je gemeente"'));
  assert.ok(html.includes('data-gm-zonder="1"'));
  assert.ok(html.includes("Kies eerst je gemeente"));
});
