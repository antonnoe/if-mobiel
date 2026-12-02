// 26 nieuwe beelden (02-12-2026): verenigingsleven 2 (22) en cultuur (4). Echte verenigingstitels uit de fixture kiezen een passend beeld.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const S = require("../streek-lib.js");
const lees = f => JSON.parse(fs.readFileSync(new URL(f, import.meta.url), "utf8"));
const cat = lees("../modules.json"), B = cat.streek.beelden;
const items = S.verLees(lees("./fixture-verenigingen.json"), lees("./fixture-ver-locaties.json"), "2026-12-02");
const kies = (soort, titel) => S.beeldKies({ id: "t-" + titel, soort, titel }, B, "").id;
const NIEUW = ["bijpraatlunch", "jeu-de-boules", "golf", "koor", "kookatelier", "kerststukjes-maken", "kerstdiner", "nieuwjaarsreceptie", "winterbarbecue", "quizavond", "cabriorit", "koningsdag", "sinterklaas-stoomboot", "pakjesavond", "zeilmiddag", "culturele-excursie", "fietstocht", "oldtimershow", "schilderworkshop", "open-tuin", "bridge-kaartmiddag", "taalcafe", "vernissage-galerie", "tentoonstelling-kapel", "dansvoorstelling", "straattheater"].map(n => "toerisme-" + n + (/vernissage|tentoonstelling|dansvoorstelling|straattheater/.test(n) ? "-fr" : "-nl")).map(n => n === "toerisme-dansvoorstelling-fr" ? n : n);

test("26 beelden: regel in streek.beelden, svg bestaat, geen tekst, geen dubbele id binnen een soort", () => {
  for (const id of NIEUW.map(n => n.replace("toerisme-dansvoorstelling-nl", "toerisme-dansvoorstelling-fr"))) {
    const r = B.filter(b => b.id === id);
    assert.equal(r.length, 1, id);
    const svg = fs.readFileSync(new URL("../icons/streek/" + id + ".svg", import.meta.url), "utf8");
    assert.doesNotMatch(svg, /<text|<tspan/, id);
  }
  const sleutels = B.map(b => b.id + "|" + b.soort);
  assert.equal(new Set(sleutels).size, sleutels.length);
  const pool = B.filter(b => b.soort === "vereniging" && b.pool).map(b => b.id);
  assert.ok(pool.includes("toerisme-bijpraatlunch-nl"));
  for (const id of ["toerisme-koningsdag-nl", "toerisme-sinterklaas-stoomboot-nl", "toerisme-pakjesavond-nl", "toerisme-kerstdiner-nl", "toerisme-golf-nl", "toerisme-jeu-de-boules-nl", "toerisme-koor-nl", "toerisme-open-tuin-nl"]) assert.ok(!pool.includes(id), id + " hoort niet in de pool");
});

test("echte verenigingstitels (fixture): geen onzinnige koppeling", () => {
  const titel = t => items.find(i => i.titel === t);
  const verwacht = {
    "Koor ANM-Vocale": "toerisme-koor-nl", "Kookatelier": "toerisme-kookatelier-nl", "Jeu de boules Sainte-Maxime": "toerisme-jeu-de-boules-nl",
    "Bijpraatlunch Brugairolles": "toerisme-bijpraatlunch-nl", "Golfwedstrijd Golf Bluegreen Sainte-Maxime": "toerisme-golf-nl",
    "Kerststukjes maken met Kerstengelen": "toerisme-kerststukjes-maken-nl", "DBCRA Kerstdiner (datum onder voorbehoud)": "toerisme-kerstdiner-nl",
    "Nieuwjaarsreceptie": "toerisme-nieuwjaarsreceptie-nl", "WINTER-BBQ NVLR, 14 februari": "toerisme-winterbarbecue-nl", "Koningsnacht": "toerisme-koningsdag-nl",
    "Cabriorit": "toerisme-cabriorit-nl", "Kerkdienst": "toerisme-kerkdienst-nl", "Kerkdienst - Kerstmis": "toerisme-kerkdienst-nl", "Kerkdienst, doop": "toerisme-kerkdienst-nl",
    "Kerstborrel te Fos": "toerisme-borrel-vereniging-nl", "Sinterkerstborrel met quiz": "toerisme-borrel-vereniging-nl", "Kerstwandeling en aansluitend kerstlunch": "toerisme-wandeling-uitstapje-nl",
    "Café Jeudi, virtueel samenzijn": "toerisme-online-bijeenkomst-nl", "Lezing positief denken": "toerisme-lezing-informatieavond-nl",
  };
  for (const [t, id] of Object.entries(verwacht)) { const it = titel(t); assert.ok(it, t); assert.equal(S.beeldKies(it, B, "").id, id, t); }
  // Sinterklaas: stoomboot of pakjesavond, nooit een borrel of iets onzinnigs
  for (const t of ["Sinterklaas (datum onder voorbehoud)", "Sinterklaasfeest"]) assert.ok(["toerisme-sinterklaas-stoomboot-nl", "toerisme-pakjesavond-nl"].includes(S.beeldKies(titel(t), B, "").id), t);
  // een kerkdienst of kerstborrel krijgt nooit een boules-, golf- of koorbeeld
  for (const it of items) {
    const id = S.beeldKies(it, B, "").id;
    if (/kerkdienst|kerstborrel|ledenvergadering|lezing/i.test(it.titel)) assert.ok(!/boules|golf|koor|zeil|oldtimer/.test(id), it.titel + " -> " + id);
  }
});

test("titels: specifieke beelden alleen via titel, algemene titel gaat naar het juiste beeld", () => {
  const v = {
    "Koningsdag": "toerisme-koningsdag-nl", "Pakjesavond": "toerisme-pakjesavond-nl", "Intocht van Sinterklaas": "toerisme-sinterklaas-stoomboot-nl", "Zeilmiddag": "toerisme-zeilmiddag-nl",
    "Open tuin": "toerisme-open-tuin-nl", "Oldtimershow bij het kasteel": "toerisme-oldtimershow-nl", "Bridgemiddag": "toerisme-bridge-kaartmiddag-nl", "Taalcafé": "toerisme-taalcafe-nl",
    "Quizavond": "toerisme-quizavond-nl", "Schilderworkshop": "toerisme-schilderworkshop-nl", "Fietstocht door de Dordogne": "toerisme-fietstocht-nl", "Culturele excursie naar Albi": "toerisme-culturele-excursie-nl",
  };
  for (const [t, id] of Object.entries(v)) assert.equal(kies("vereniging", t), id, t);
});

test("cultuur: vernissage, tentoonstelling, dans en straattheater via titelwoorden, alleen bij soort cultuur", () => {
  const c = {
    "Galerie Mathieu: vernissage": "toerisme-vernissage-galerie-fr", "Exposition de photographies": "toerisme-tentoonstelling-kapel-fr", "Spectacle de danse contemporaine": "toerisme-dansvoorstelling-fr",
    "Ballet de Noël": "toerisme-dansvoorstelling-fr", "Théâtre de rue à Sarlat": "toerisme-straattheater-fr", "Festival des arts de la rue": "toerisme-straattheater-fr", "Visite du musée": "toerisme-museum-fr",
  };
  for (const [t, id] of Object.entries(c)) assert.equal(kies("cultuur", t), id, t);
  assert.equal(kies("feest", "Ballet de Noël") === "toerisme-dansvoorstelling-fr", false, "prefix cultuur: geldt niet voor feest");
  const kleurig = B.filter(b => b.soort === "cultuur" && b.pool).map(b => b.id);
  assert.ok(kleurig.includes("toerisme-tentoonstelling-kapel-fr") && !kleurig.includes("toerisme-dansvoorstelling-fr"));
});
