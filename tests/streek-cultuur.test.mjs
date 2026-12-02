// Categorie Cultuur in In je streek (02-12-2026). Typenamen uit de DATAtourisme-ontologie (CulturalEvent en subklassen).
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const S = require("../streek-lib.js");
const cat = JSON.parse(fs.readFileSync(new URL("../modules.json", import.meta.url), "utf8"));
const typ = (t, titel) => S.soortVan(["https://data.datatourisme.fr/ontology/core#" + t], titel);

test("chipvolgorde: Alles, Brocante, Markt, Muziek, Cultuur, Feest, Verenigingen", () => {
  assert.deepEqual(S.CHIPS.map(c => c[1]), ["Alles", "Brocante", "Markt", "Muziek", "Cultuur", "Feest", "Verenigingen"]);
  assert.equal(S.GROEPNAAM.cultuur, "Cultuur");
  assert.equal(S.groepVan("cultuur"), "cultuur");
  const themaKleuren = cat.themas.map(t => t.kleur + "|" + t.tint);
  assert.ok(themaKleuren.includes(S.KLEUR.cultuur.kleur + "|" + S.KLEUR.cultuur.tint), "kleur en tint uit themas");
  const andere = Object.keys(S.KLEUR).filter(k => k !== "cultuur").map(k => S.KLEUR[k].kleur);
  assert.ok(!andere.includes(S.KLEUR.cultuur.kleur), "eigen kleur");
});

test("typen: ShowEvent, TheaterEvent, Opera, Exhibition, ScreeningEvent worden cultuur en staan in de aanvraag", () => {
  for (const t of ["ShowEvent", "TheaterEvent", "Opera", "Exhibition", "ScreeningEvent"]) {
    assert.equal(typ(t, "Titre quelconque").soort, "cultuur", t);
    assert.ok(S.TOEGESTAAN.includes(t), t);
  }
  assert.equal(typ("TheaterEvent", "Titre").label, "Theater");
  assert.equal(typ("ShowEvent", "Spectacle de danse").label, "Dans");
  assert.equal(typ("ShowEvent", "Soirée").label, "Voorstelling");
  assert.equal(typ("Exhibition", "Peintres du Périgord").label, "Tentoonstelling");
  assert.equal(typ("ScreeningEvent", "Ciné-débat").label, "Film");
  assert.equal(typ("Concert", "Concert").soort, "concert");
  assert.ok(S.upstreamUrls({ modus: "dep", dep: "75", dagen: 30 }, S.venster("2026-12-02", 30), 1)[0].includes(encodeURIComponent("ShowEvent")));
});

test("VisualArtsEvent: vuurwerk en lichtshow blijven feest, de rest is cultuur (tentoonstelling)", () => {
  assert.equal(typ("VisualArtsEvent", "Feu d'artifice du 14 juillet").soort, "feest");
  assert.equal(typ("VisualArtsEvent", "Son et lumière au château").soort, "feest");
  const x = typ("VisualArtsEvent", "Exposition de photographies");
  assert.equal(x.soort, "cultuur"); assert.equal(x.label, "Tentoonstelling");
  assert.equal(typ("VisualArtsEvent", "Les peintres de la vallée").soort, "cultuur");
});

test("verzamelbak: cultuurwoord gaat naar cultuur, andere uitsluitwoorden blijven weg, feest blijft feest", () => {
  for (const b of ["TraditionalCelebration", "LocalAnimation"]) {
    assert.equal(typ(b, "Exposition de peinture").soort, "cultuur");
    assert.equal(typ(b, "Vernissage de l'artiste").label, "Tentoonstelling");
    assert.equal(typ(b, "Spectacle de fin d'année").soort, "cultuur");
    assert.equal(typ(b, "Soirée théâtre").label, "Theater");
    assert.equal(typ(b, "Séance de cinéma").label, "Film");
    assert.equal(typ(b, "Projection du film").soort, "cultuur");
    assert.equal(typ(b, "Conférence sur l'histoire locale").soort, "cultuur");
    assert.equal(typ(b, "Heure du conte"), null, "kinderuurtjes vallen af (02-12-2026)");
    assert.equal(typ(b, "Dédicace de l'auteur").soort, "cultuur");
    assert.equal(typ(b, "Atelier créatif"), null);
    assert.equal(typ(b, "Loto du club"), null);
    assert.equal(typ(b, "Atelier exposition"), null, "ander uitsluitwoord wint");
    assert.equal(typ(b, "Cours de yoga"), null);
    assert.equal(typ(b, "Contexte et rencontre"), null, "contexte is geen conte");
    assert.equal(typ(b, "Téléthon").soort, "feest");
  }
});

test("leesItem houdt cultuur vast en beeld heeft een vaste terugval", () => {
  const it = S.leesItem({ id: "00000000-0000-4000-8000-000000000001", titel: "Pièce de théâtre", soort: "cultuur", typeLabel: "Theater", kort: "Theater", voorkomens: [{ van: "2026-12-05", tot: "2026-12-05", tijd: "20:00" }] });
  assert.equal(it.soort, "cultuur");
  assert.equal(S.beeldUrl("cultuur"), "icons/streek/toerisme-theatergordijn-fr.svg");
});

test("beelden cultuur: bestanden bestaan, titel kiest het juiste beeld, geen lek naar andere soorten", () => {
  const b = cat.streek.beelden, c = b.filter(x => x.soort === "cultuur");
  assert.equal(c.length, 8);
  c.forEach(x => assert.ok(fs.existsSync(new URL("../icons/streek/" + x.id + ".svg", import.meta.url)), x.id));
  assert.deepEqual(c.filter(x => x.pool).map(x => x.id).sort(), ["toerisme-museum-fr", "toerisme-tentoonstelling-kapel-fr", "toerisme-theatergordijn-fr"]);
  const mk = (titel, soort) => ({ id: "00000000-0000-4000-8000-000000000001", titel, soort, voorkomens: [] });
  assert.equal(S.beeldKies(mk("Théâtre : la comédie des erreurs", "cultuur"), b, "").id, "toerisme-theatergordijn-fr");
  assert.equal(S.beeldKies(mk("Exposition de peinture", "cultuur"), b, "").id, "toerisme-tentoonstelling-kapel-fr")
  assert.equal(S.beeldKies(mk("Visite du musée", "cultuur"), b, "").id, "toerisme-museum-fr");
  assert.equal(S.beeldKies(mk("Séance de cinéma", "cultuur"), b, "").id, "toerisme-bioscoopzaal-fr");
  assert.equal(S.beeldKies(mk("Soirée vin et art", "cultuur"), b, "").id, "toerisme-wijn-kunst-nl");
  const ver = S.beeldKies(mk("Vernissage wijn kunst", "vereniging"), b, "");
  assert.equal(b.find(x => x.id === ver.id).soort === "cultuur" && ver.id !== "toerisme-wijn-kunst-nl", false);
  assert.equal(S.beeldKies(mk("Exposition", "concert"), b, "").trefwoord, false);
});
