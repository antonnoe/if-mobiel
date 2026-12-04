// Blok "Belangrijk voor jou?" (04-12-2026): iframe op de startpagina, hoogte alleen van nieuws.infofrankrijk.com.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");

test("iframe na Let op, vaste bron met je-vorm, lazy, zonder hole in src", () => {
  const i = html.indexOf("data-peilblok");
  assert.ok(i > html.indexOf('data-letop="1"'), "na Let op");
  assert.ok(i < html.indexOf("data-startberichten"), "voor Berichten");
  const tag = html.slice(html.lastIndexOf("<iframe", i), html.indexOf(">", i) + 1);
  assert.match(tag, /src="https:\/\/nieuws\.infofrankrijk\.com\/inbed\/peil\?vorm=je"/);
  assert.match(tag, /loading="lazy"/);
  assert.match(tag, /title="Belangrijk voor jou\?"/);
});

test("hoogte alleen van de eigen herkomst en het eigen iframe; zonder hoogte 0 px", () => {
  assert.match(html, /const PEILBLOK_HERKOMST = "https:\/\/nieuws\.infofrankrijk\.com";/);
  const f = html.slice(html.indexOf("this._peilH = e =>"), html.indexOf('window.addEventListener("message", this._peilH)'));
  assert.match(f, /e\.origin !== PEILBLOK_HERKOMST/);
  assert.match(f, /e\.source !== f\.contentWindow/);
  assert.match(f, /d\.type === "nv-hoogte"/);
  assert.match(html, /peilBlokStijl: \(st\.peilH \|\| 0\) > 20 \?/);
  assert.match(html, /height:0;margin:0 16px;border:0/);
});
