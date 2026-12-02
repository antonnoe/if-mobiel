// Te doen in de buurt en In je streek (02-12-2026). De fixture is NAGEMAAKT (geen sleutel beschikbaar): de tests bewijzen de logica
// op dat schema, niet het echte antwoord van DATAtourisme. Er staat nergens een sleutel in; de proxy-test gebruikt een nepwaarde.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const S = require("../streek-lib.js");
const maakProxy = require("../api/streek.js").maak;
const fx = JSON.parse(fs.readFileSync(new URL("./fixture-datatourisme.json", import.meta.url), "utf8"));
const html = fs.readFileSync(new URL("../index.html", import.meta.url), "utf8");
const cat = JSON.parse(fs.readFileSync(new URL("../modules.json", import.meta.url), "utf8"));
const sw = fs.readFileSync(new URL("../sw.js", import.meta.url), "utf8");
const VANDAAG = "2026-12-02";

test("valideer: alleen vaste parameters, rest valt af", () => {
  assert.equal(S.valideer({ lat: "44.85", lon: "0.48", r: "25", dagen: "30" }).modus, "geo");
  assert.equal(S.valideer({ dep: "24", dagen: "30" }).modus, "dep");
  assert.equal(S.valideer({ lat: "x" }), null);
  assert.equal(S.valideer({ dep: "24; drop", dagen: "30" }), null);
});

test("items uit de fixture: soort, datum, afstand, weekend", () => {
  const ven = S.venster(VANDAAG, 30);
  const items = S.maakItems(fx.objects, ven, "geo");
  assert.ok(items.length >= 5);
  items.forEach(i => { assert.ok(i.titel); assert.ok(S.CHIPS.length); assert.ok(i.voorkomens.length); });
  const m = S.metAfstand(items, { lat: 44.85, lon: 0.48 });
  const k = S.weekendKaart(m, VANDAAG, 3);
  assert.ok(k.rijen.length <= 3);
  const ind = S.indeling(m, VANDAAG, 30);
  assert.ok("weekend" in ind && "later" in ind);
});

test("bronregel noemt producent, DATAtourisme en de controle bij de organisator", () => {
  const it = S.maakItems(fx.objects, S.venster(VANDAAG, 30), "geo")[0];
  const t = S.bronTekst(it);
  assert.match(t, /DATAtourisme/);
  assert.match(t, /bij de organisator/);
});

test("tussenlaag: zonder sleutel 503 uit, geen aanroep van de bron", async () => {
  let aangeroepen = 0;
  const h = maakProxy(async () => { aangeroepen++; return {}; }, {});
  const res = nepRes();
  await h({ method: "GET", url: "/api/streek?dep=24&dagen=30" }, res);
  assert.equal(res.status, 503);
  assert.deepEqual(JSON.parse(res.body), { fout: "uit" });
  assert.equal(aangeroepen, 0);
});

test("tussenlaag: sleutel alleen als header, nooit in url of antwoord; fouten no-store", async () => {
  const NEP = "nepsleutel-voor-test";
  const gezien = [];
  const haal = async (url, opt) => { gezien.push({ url, opt });
    return { status: 200, ok: true, json: async () => ({ objects: fx.objects, meta: { total: fx.objects.length } }) }; };
  const h = maakProxy(haal, { DATATOURISME_API_KEY: NEP });
  const res = nepRes();
  await h({ method: "GET", url: "/api/streek?lat=44.85&lon=0.48&r=25&dagen=30" }, res);
  assert.equal(res.status, 200);
  assert.ok(gezien.length >= 1);
  gezien.forEach(g => { assert.ok(!String(g.url).includes(NEP)); assert.equal(g.opt.headers["X-API-Key"], NEP); });
  assert.ok(!res.body.includes(NEP));
  assert.ok(Array.isArray(JSON.parse(res.body).items));
  const slecht = nepRes();
  await h({ method: "GET", url: "/api/streek?lat=x" }, slecht);
  assert.equal(slecht.status, 400); assert.equal(slecht.headers["Cache-Control"], "no-store");
  const post = nepRes(); await h({ method: "POST", url: "/api/streek" }, post); assert.equal(post.status, 405);
});

test("tussenlaag: bron valt weg of sleutel verlopen geeft 502 no-store", async () => {
  for (const st of [401, 500]) {
    const h = maakProxy(async () => ({ status: st, ok: false, json: async () => ({}) }), { DATATOURISME_API_KEY: "x" });
    const res = nepRes();
    await h({ method: "GET", url: "/api/streek?dep=24&dagen=30" }, res);
    assert.equal(res.status, 502); assert.equal(res.headers["Cache-Control"], "no-store");
  }
});

test("catalogus: buren symmetrisch en bekend, zoekregel, planeet", () => {
  const b = cat.streek.buren;
  Object.keys(b).forEach(k => { assert.ok(cat.departementen[k], k); b[k].forEach(n => assert.ok(b[n].includes(k), k + "-" + n)); });
  assert.ok(cat.gemeenteZoek.onderwerpen.some(o => o.scherm === "streek"));
  assert.ok(cat.planeet.schermen.some(s => s.doel === "streek"));
});

test("app: script, scherm, kaart in Chez moi, service worker en geen sleutel in de bron", () => {
  assert.match(html, /<script src="\.\/streek-lib\.js"><\/script>/);
  assert.match(html, /data-streek="1"/);
  assert.match(sw, /\.\/streek-lib\.js/);
  assert.match(sw, /icons\/streek\/toerisme-brocante-fr\.svg/);
  for (const f of ["../index.html", "../streek-lib.js", "../api/streek.js", "./fixture-datatourisme.json"])
    assert.ok(!/X-API-Key"?\s*:\s*"[A-Za-z0-9_-]{12,}"/.test(fs.readFileSync(new URL(f, import.meta.url), "utf8")));
});

function nepRes() { return { status: 0, headers: {}, body: "", setHeader(k, v) { this.headers[k] = v; }, set statusCode(v) { this.status = v; }, end(b) { this.body = b; } }; }
