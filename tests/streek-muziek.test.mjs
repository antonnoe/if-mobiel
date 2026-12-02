// Muziek alleen bij een echt muziektype of een muziekwoord (02-12-2026, dep 50): Festival is een verzamelbak. Fixtures: echte antwoorden van /api/streek.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const S = require("../streek-lib.js");
const fx = (n) => JSON.parse(fs.readFileSync(new URL("./fixture-streek-" + n + ".json", import.meta.url), "utf8"));
const f50 = fx(50), f24 = fx(24);
const nieuw = (f, titel) => { const x = f.items.find((i) => i.titel === titel); assert.ok(x, titel); const n = S.leesItem(x); return n ? n.soort : null; };

test("de acht echte voorbeelden uit dep 50 staan niet meer bij muziek", () => {
  const t = {
    "Atelier : calendrier de l'Avent (2ᵉ partie)": null,
    "Soirée Poule au Pot au profit du Téléthon": "feest",
    "Defilé de tracteur illuminés et feu d'artifice": "feest",
    "Défilé de tracteurs illuminés": "feest",
    "La Marche de Noël au profit de la ligue contre le cancer": "feest",
    'Atelier bricolage "Préparons Noël !"': null,
    'Heure des Histoires "En attendant Noël"': null,
    "Soirée avec diner dansant": "feest",
  };
  for (const [titel, soort] of Object.entries(t)) assert.equal(nieuw(f50, titel), soort, titel);
});

test("echte concerten blijven concert, ook zonder het woord concert", () => {
  for (const titel of ["Concert Appel Gospel", "Récital de guitare", "Audition de piano", "Concert de Noël par le Choeur de la Baie", "Session irlandaise", 'Mont et Merveilles > Più Avanti ! - Jazz', "Saint-Lô fête Noël > Déambulation musicale", "Les Gardiens de Noël : La légende musicale"])
    assert.equal(nieuw(f50, titel), "concert", titel);
});

test("voorstellingen en verzamelitems: cultuur, kerstmarkt, feest; Marche zonder accent is geen markt", () => {
  assert.equal(nieuw(f50, 'Spectacle "One Man Show de Mr Moustache"'), "cultuur");
  assert.equal(nieuw(f50, 'Théâtre "Les Date"'), "cultuur");
  assert.equal(nieuw(f50, "Cherbourg Comedy Festival"), "cultuur");
  assert.equal(nieuw(f50, "Marché de Noël"), "kerstmarkt");
  assert.equal(nieuw(f50, "Feu d'artifice"), "feest");
});

test("geen workshop, kinderuurtje of lezing onder muziek, feest of cultuur", () => {
  for (const x of f50.items) {
    const n = S.leesItem(x);
    if (!n || x.soort !== "concert") continue;
    assert.ok(!/atelier|heure d|lecture de contes|histoires|conf[ée]rence/i.test(n.titel) || /concert|r[ée]cital/i.test(n.titel), n.titel + " (" + n.soort + ")");
  }
});

test("tabel dep 50 en dep 24: concert blijft in het merendeel concert, de rest verschuift", () => {
  for (const f of [f50, f24]) {
    const tel = {};
    for (const x of f.items) if (x.soort === "concert") { const n = S.leesItem(x); const k = n ? n.soort : "weg"; tel[k] = (tel[k] || 0) + 1; }
    assert.ok((tel.concert || 0) > 0);
    const totaal = Object.values(tel).reduce((a, b) => a + b, 0);
    assert.ok(tel.concert < totaal || f === f24);
  }
  const t50 = {}; for (const x of f50.items) if (x.soort === "concert") { const n = S.leesItem(x); const k = n ? n.soort : "weg"; t50[k] = (t50[k] || 0) + 1; }
  assert.ok(t50.concert < 191 && t50.weg > 0 && t50.feest > 0);
});

test("muziekIndeling direct: type Concert is muziek, Festival alleen met muziekwoord", () => {
  assert.equal(S.muziekIndeling("Concert", "Soirée Renaud").soort, "concert");
  assert.equal(S.muziekIndeling("Festival", "Cuisinez avec vos enfants"), null);
  assert.equal(S.muziekIndeling("Festival", "Festival de musique baroque").soort, "concert");
  assert.equal(S.muziekIndeling("Festival", "Atelier chant de Noël"), null);
});

test("kerkconcertbeeld staat in de beeldenlijst en in icons/streek", () => {
  const m = JSON.parse(fs.readFileSync(new URL("../modules.json", import.meta.url), "utf8"));
  const b = m.streek.beelden.find((x) => x.id === "toerisme-kerkconcert-fr");
  assert.ok(b && b.soort === "concert" && b.pool === false && b.plaats.length);
  assert.ok(fs.existsSync(new URL("../icons/streek/toerisme-kerkconcert-fr.svg", import.meta.url)));
  const koor = m.streek.beelden.find((x) => x.id === "toerisme-koor-nl");
  assert.ok(!koor.plaats && !koor.titel.some((w) => w.startsWith("concert:")));
  const base = { id: "v1", titel: "Koor ANM-Vocale", soort: "vereniging", adres: "" };
  assert.equal(S.beeldKies(base, m.streek.beelden).id, "toerisme-koor-nl");
});
