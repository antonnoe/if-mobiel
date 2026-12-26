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
