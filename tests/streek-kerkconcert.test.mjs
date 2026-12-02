// Kerkconcert krijgt het kerkconcertbeeld (zonder tenten): plaatswoorden en titelwoorden in streek.beelden, zwakker dan elke titeltreffer.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const S = require("../streek-lib.js");
const mods = JSON.parse(fs.readFileSync(new URL("../modules.json", import.meta.url), "utf8"));
const B = mods.streek.beelden;
const KERK = "toerisme-kerkconcert-fr", FEST = "toerisme-festivalterrein-tenten-fr";
const fx = JSON.parse(fs.readFileSync(new URL("./fixture-quefaire.json", import.meta.url), "utf8"));
const base = JSON.parse(JSON.stringify(S.qfpLees(fx, S.qfpVenster("2026-12-02")).find(i => i.soort === "concert")));
const mk = (id, titel, adres) => Object.assign({}, base, { id: id, titel: titel, adres: adres, soort: "concert" });
test("orgelconcert in een kerk (Que faire, Saint-Merry) krijgt het kerkbeeld, niet het festivalterrein", () => {
  const it = mk("qfp-kerk1", "Concert d'orgue", "Église Saint-Merry, 76 rue de la Verrerie, 75004 Paris");
  assert.equal(S.beeldKies(it, B).id, KERK);
  const it2 = mk("qfp-kerk2", "Soirée musicale", "Église Saint-Merry, 76 rue de la Verrerie, 75004 Paris");
  assert.equal(S.beeldKies(it2, B).id, KERK);
  for (const w of ["Cathédrale Notre-Dame", "Chapelle Saint-Louis", "Basilique du Sacré-Coeur", "Temple du Marais", "Abbaye de Saint-Denis"]) assert.equal(S.beeldKies(mk("x" + w, "Concert", w + ", 75004 Paris"), B).id, KERK, w);
});
test("titelwoorden: orgue, messe, requiem, chœur, gospel, sacrée zonder kerk in het adres", () => {
  ["Requiem de Mozart", "Messe en si mineur", "Chœur de chambre", "Concert gospel", "Musique sacrée", "Récital d'orgue"].forEach(t =>
    assert.equal(S.beeldKies(mk("t" + t, t, "Salle Gaveau, 45 rue La Boétie, 75008 Paris"), B).id, KERK, t));
});
test("tegenvoorbeelden: festival in openlucht, straatnaam Temple, titeltreffer wint, ander soort onaangetast", () => {
  const fest = mk("qfp-fest", "Festival d'été", "Parc de la Villette, 211 avenue Jean Jaurès, 75019 Paris");
  assert.notEqual(S.beeldKies(fest, B).id, KERK);
  assert.ok(B.filter(b => b.soort === "concert" && b.pool).some(b => b.id === S.beeldKies(fest, B).id));
  assert.notEqual(S.beeldKies(mk("qfp-tmp", "Concert rock", "Café Bar, 12 rue du Temple, 75004 Paris"), B).id, KERK);
  assert.equal(S.beeldKies(mk("qfp-fanf", "Fanfare du quartier", "Église Saint-Merry, 75004 Paris"), B).id, "toerisme-muziekkiosk-park-fr");
  assert.notEqual(S.beeldKies(Object.assign(mk("qfp-br", "Brocante", "Église Saint-Merry, 75004 Paris"), { soort: "brocante" }), B).id, KERK);
});
