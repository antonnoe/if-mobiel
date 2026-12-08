// Lift en transport als eigen scherm (8-12-2026). Draaien: node --test tests/vervoershub.test.mjs
// LET OP: de fixture is NAGEMAAKT uit script.js van antonnoe/vervoersgroep (geen live antwoord beschikbaar in de bouwomgeving).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const V = require("../vervoer-lib.js");
const N = require("../nav-lib.js");
const H = require("../hub-lib.js");
const lees = f => readFileSync(new URL("../" + f, import.meta.url), "utf8");
const cat = JSON.parse(lees("modules.json"));
const html = lees("index.html"), sw = lees("sw.js"), lib = lees("vervoer-lib.js");
const m = cat.modules.find(x => x.id === "vervoershub");
const NU = new Date(2026, 11, 8, 12, 0, 0); // 8 december 2026, lokaal

const rit = (o) => Object.assign({ id: "1", type: "vraag_lift", naam_oproeper: "Jan", van_plaats: "Utrecht", naar_plaats: "Bergerac", vertrekdatum: "2026-12-20", details: "Twee personen", contact_info: "jan@example.nl", created_at: "2026-12-01T10:00:00.000Z" }, o);
const antwoord = data => ({ status: "success", data });

test("module: eigen scherm, thema ervaring, geen knop naar nederlanders.fr meer", () => {
  assert.ok(m);
  assert.equal(m.naam, "Lift en transport");
  assert.equal(m.thema, "ervaring");
  assert.equal(m.prijs, "gratis");
  assert.equal(m.kind, "vervoershub");
  assert.ok(!m.url && !m.weergave);
  assert.notEqual(m.standaard, "uit");
  "lift meerijden rit transport verhuizing verhuizen vervoer aanhanger bestelbus covoiturage vervoershub".split(" ")
    .forEach(w => assert.ok(m.zoekwoorden.split(" ").includes(w), w));
  assert.ok(![m.naam, m.meta, m.over].some(t => /[–—]/.test(t)));
});

test("routes en schermregistratie", () => {
  assert.deepEqual(N.parseHash("#/vervoershub"), { soort: "scherm", scherm: "vervoershub" });
  assert.equal(N.bouwHash({ screen: "vervoershub" }), "#/vervoershub");
  assert.equal(H.tabVan("vervoershub"), "mod");
  assert.match(html, /const SHOWBACK = \/\^\([^)]*\|vervoershub\|/);
  assert.match(html, /const KOP_H1 = \[[^\]]*"vervoershub"/);
  assert.match(html, /<script src="\.\/vervoer-lib\.js"><\/script>/);
  assert.ok(sw.includes('"./vervoer-lib.js"'));
  assert.match(html, /m\.kind === "vervoershub"\) return this\.vvOpenScherm/);
  assert.match(html, /s === "vervoershub"\) return this\.vvOpenScherm/);
});

test("ingangen: rij op de startpagina en op de tab Forum, geen tiende tegel", () => {
  assert.match(html, /data-vv-rij="hub"/);
  assert.match(html, /data-vv-rij="forum"/);
  const hub = html.indexOf('data-vv-rij="hub"'), kern = html.indexOf('data-categorieenregel="1"');
  assert.ok(hub > 0 && hub < kern, "rij staat direct boven De kern");
  const forum = html.indexOf('data-vv-rij="forum"');
  assert.ok(forum > html.indexOf('data-plaatsblok="forum"'));
  assert.equal(cat.themas.length, 9);
});

test("filter: tot 3 dagen na vertrekdatum, zonder datum valt af, nieuwste eerst", () => {
  const items = V.lees(antwoord([
    rit({ id: "a", vertrekdatum: "2026-12-05", created_at: "2026-11-01T00:00:00Z" }),   // 3 dagen geleden: blijft
    rit({ id: "b", vertrekdatum: "2026-12-04", created_at: "2026-11-02T00:00:00Z" }),   // 4 dagen: weg
    rit({ id: "c", vertrekdatum: "", created_at: "2026-11-03T00:00:00Z" }),             // geen datum: weg
    rit({ id: "d", vertrekdatum: "2026-12-30T00:00:00.000Z", created_at: "2026-12-05T00:00:00Z" }),
    rit({ id: "e", vertrekdatum: "2026-12-08", created_at: "2026-12-03T00:00:00Z" })    // vandaag
  ]));
  const uit = V.filterEnSorteer(items, NU).map(r => r.id);
  assert.deepEqual(uit, ["d", "e", "a"]);
});

test("lees: ongeldig antwoord geeft null, vreemde regels vallen af, tekst blijft tekst", () => {
  assert.equal(V.lees(null), null);
  assert.equal(V.lees({ status: "error", message: "x" }), null);
  assert.equal(V.lees({ status: "success", data: "x" }), null);
  const l = V.lees(antwoord([null, 5, rit({ naam_oproeper: "<b>Piet</b> — test" })]));
  assert.equal(l.length, 1);
  assert.equal(l[0].naam, "<b>Piet</b> , test"); // geen lange streepjes, markup blijft tekst
});

test("groepering in vaste volgorde met aantallen en lege groepen", () => {
  const items = V.lees(antwoord([rit({ type: "aanbod_transport" }), rit({ type: "vraag_lift" }), rit({ type: "vraag_lift" }), rit({ type: "onbekend" })]));
  const g = V.groepeer(items);
  assert.deepEqual(g.map(x => x.kop), ["Lift gevraagd", "Lift aangeboden", "Transport gevraagd", "Transport aangeboden"]);
  assert.deepEqual(g.map(x => x.aantal), [2, 0, 0, 1]);
});

test("datum in woorden", () => {
  assert.equal(V.datumWoorden("2026-12-10"), "donderdag 10 december 2026");
  assert.equal(V.datumWoorden("2026-02-31"), "");
  assert.equal(V.normDatum("2026-12-10T00:00:00.000Z"), "2026-12-10");
});

test("details: korte blijven staan, lange worden ingeklapt op een woordgrens", () => {
  assert.equal(V.knip("kort").ingeklapt, false);
  const lang = ("woord ".repeat(100)).trim();
  const k = V.knip(lang);
  assert.equal(k.ingeklapt, true);
  assert.ok(k.kort.length <= V.LANG + 3 && k.kort.endsWith("..."));
  assert.equal(k.lang, lang);
});

test("e-mail: mailto alleen bij een geldig adres", () => {
  assert.equal(V.mailto("jan@example.nl"), "mailto:jan@example.nl");
  ["", "jan", "jan@", "jan@x", "a b@x.nl", "javascript:alert(1)", "<a@b.nl>"].forEach(x => assert.equal(V.mailto(x), "", x));
});

test("validatie van het formulier", () => {
  const goed = { type: "vraag_lift", naam: "Jan", van: "Utrecht", naar: "Bergerac", datum: "2026-12-08", details: "x", email: "jan@example.nl" };
  assert.deepEqual(V.valideer(goed, NU), {});
  assert.ok(V.valideer(Object.assign({}, goed, { datum: "2026-12-07" }), NU).datum, "verleden");
  assert.ok(V.valideer(Object.assign({}, goed, { datum: "" }), NU).datum);
  assert.ok(V.valideer(Object.assign({}, goed, { type: "" }), NU).type);
  assert.ok(V.valideer(Object.assign({}, goed, { type: "iets" }), NU).type);
  assert.ok(V.valideer(Object.assign({}, goed, { email: "geen" }), NU).email);
  assert.ok(V.valideer(Object.assign({}, goed, { details: " " }), NU).details);
  assert.ok(V.valideer(Object.assign({}, goed, { details: "x".repeat(1501) }), NU).details);
  assert.equal(Object.keys(V.valideer({}, NU)).length, 7);
  Object.values(V.valideer({}, NU)).forEach(t => assert.ok(!/[–—]/.test(t)));
});

test("POST-body: velden van de bronsite plus id, created_at, edit_token en action", () => {
  const f = { type: "aanbod_lift", naam: " Jan ", van: "Utrecht", naar: "Bergerac", datum: "2026-12-20", details: "Plek voor 2", email: "jan@example.nl" };
  const b = JSON.parse(V.bouwBody(f, NU, "uuid-1"));
  assert.deepEqual(Object.keys(b), ["type", "naam_oproeper", "van_plaats", "naar_plaats", "vertrekdatum", "details", "contact_info", "id", "created_at", "edit_token", "action"]);
  assert.equal(b.naam_oproeper, "Jan");
  assert.equal(b.id, String(NU.getTime()));
  assert.equal(b.created_at, NU.toISOString());
  assert.equal(b.edit_token, "uuid-1");
  assert.equal(b.action, "insert");
});

test("leesUrl: timestamp en verse=1 na plaatsen", () => {
  assert.equal(V.leesUrl(NU, false), V.API + "?timestamp=" + NU.getTime());
  assert.equal(V.leesUrl(NU, true), V.API + "?timestamp=" + NU.getTime() + "&verse=1");
  assert.equal(V.API, "https://vervoersgroep.vercel.app/api/ritten");
});

test("bewaarde lijst: terugleesbaar, corrupt of onbruikbaar opslag geeft geen fout", () => {
  const mem = {}; const opslag = { setItem: (k, v) => { mem[k] = v; }, getItem: k => mem[k] || null };
  const items = V.lees(antwoord([rit({ id: "x" })]));
  assert.equal(V.bewaar(opslag, items, NU), true);
  const c = V.leesCache(opslag);
  assert.equal(c.items.length, 1); assert.equal(c.items[0].id, "x"); assert.equal(c.items[0].naam, "Jan");
  assert.equal(V.leesCache({ getItem: () => "{kapot" }), null);
  assert.equal(V.leesCache({ getItem: () => { throw new Error("geweigerd"); } }), null);
  assert.equal(V.bewaar({ setItem: () => { throw new Error("vol"); } }, items, NU), false);
  assert.match(V.laatstGeladen(new Date(2026, 11, 8, 9, 5).toISOString()), /^Laatst geladen op 8 december 2026 om 09:05\.$/);
});

test("geen innerHTML met brondata, geen Apps Script-adres, geen terugval bij POST", () => {
  const stuk = html.slice(html.indexOf("// ---- Lift en transport (vervoer-lib.js)"), html.indexOf("  tkLaad(){"));
  assert.ok(stuk.length > 500);
  assert.ok(!/innerHTML|dangerouslySetInnerHTML|insertAdjacentHTML|document\.write/.test(stuk + lib));
  assert.ok(!/script\.google\.com/.test(stuk + lib));
  const post = stuk.slice(stuk.indexOf("fetch(V.API, ctl"));
  assert.ok(!/headers|Content-Type/i.test(post.split("\n").slice(0, 2).join("\n")), "geen Content-Type-header");
  assert.equal((stuk.match(/method:"POST"/g) || []).length, 2, "een POST-aanroep (met en zonder AbortController)");
  const tpl = html.slice(html.indexOf('<sc-if value="{{ isVervoer }}"'), html.indexOf('<sc-if value="{{ isTekoop }}"'));
  assert.ok(!/innerHTML/.test(tpl));
});

test("teksten: vier regels uitleg, vaste regel, controleregel, je-vorm en geen lange streepjes", () => {
  assert.equal(V.HOE.length, 4);
  assert.equal(V.VASTE_REGEL, "Je oproep verdwijnt 3 dagen na de vertrekdatum en is daarna niet te wijzigen. Gratis, geen account nodig.");
  assert.equal(V.CONTROLE, "Controleer je oproep: wijzigen kan niet meer.");
  const tpl = html.slice(html.indexOf('<sc-if value="{{ vvBladOpen }}"'), html.indexOf('<sc-if value="{{ plaatsBladOpen }}"')) + html.slice(html.indexOf('<sc-if value="{{ isVervoer }}"'), html.indexOf('<sc-if value="{{ isTekoop }}"'));
  [tpl, V.HOE.join(" "), V.VASTE_REGEL, V.CONTROLE, JSON.stringify(V.TYPES)].forEach(t => assert.ok(!/[–—]/.test(t)));
  assert.ok(!/\bu(w)?\b(?![-.])/i.test(V.HOE.join(" ") + V.VASTE_REGEL + V.CONTROLE));
  assert.match(tpl, /data-vv-plaats/);
  assert.match(tpl, /Plaats een oproep/);
  assert.ok(html.indexOf("{{ vvControle }}") < html.indexOf('data-vv-verstuur="1"'), "controleregel vlak boven de verzendknop");
});

test("lettergroottes: geen tekst onder 11,5 px in het nieuwe scherm", () => {
  const tpl = html.slice(html.indexOf('<sc-if value="{{ isVervoer }}"'), html.indexOf('<sc-if value="{{ isTekoop }}"'));
  [...tpl.matchAll(/font:\d+ (\d+(?:\.\d+)?)px/g)].forEach(x => assert.ok(+x[1] >= 11.5, x[0]));
});

test("knop Plaats een oproep staat boven de groepen en ook onderaan; kopbalk zonder onderregel", () => {
  const tpl = html.slice(html.indexOf('<sc-if value="{{ isVervoer }}"'), html.indexOf('<sc-if value="{{ isTekoop }}"'));
  const boven = tpl.indexOf('data-vv-plaats="boven"'), onder = tpl.indexOf('data-vv-plaats="onder"');
  assert.ok(boven > tpl.indexOf('data-vv-regel'), "knop onder de uitleg en de vaste regel");
  assert.ok(boven < tpl.indexOf("vvGroepen"), "knop boven de vier groepen");
  assert.ok(boven < tpl.indexOf("data-vv-laden"), "knop ook zichtbaar tijdens laden");
  assert.ok(onder > tpl.indexOf("vvGroepen"), "knop onderaan blijft");
  assert.equal((tpl.match(/onClick="\{\{ vvPlaats \}\}"/g) || []).length, 2, "beide knoppen openen hetzelfde blad");
  assert.match(html, /const subs = \{[^}]*vervoershub:""/, "lege onderregel in de kopbalk");
});
