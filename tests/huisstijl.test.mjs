// Huisstijl van 17-12-2026, gelijk aan Nederlanders.fr, Infofrankrijk en Nedergids (zie CLAUDE.md, "Huisstijl").
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const app = html.slice(html.indexOf('<div class="ifm-app"'));

test("kop wit, onderbalk 64 px met Start, hub met de naam, menuknop zonder rand", () => {
  assert.match(app, /min-height:52px[^"]*background:#fff[^"]*" data-kopbalk="1"/);
  assert.match(app, /data-onderbalk="1" style="[^"]*min-height:64px;padding-bottom:env\(safe-area-inset-bottom\)/);
  assert.match(app, /data-kopnaam="1"[^>]*>InfoPoche</);
  assert.match(app, /id="ifm-menuknop"[^>]*width:48px;height:48px[^>]*border:0;background:none/);
});

test("netwerkbalk: canet-stil.js, niet in de app, niet in een iframe, niet offline, geen lege ruimte bij een fout", () => {
  const i = html.indexOf('slot.id="canet-slot"'), blok = html.slice(i - 900, i + 900);
  assert.ok(i > 0);
  assert.ok(blok.includes("https://nlfr-menu.vercel.app/canet-stil.js"));
  assert.ok(blok.includes("display-mode: standalone") && blok.includes("navigator.standalone===true"));
  assert.ok(blok.includes("window.top!==window.self") && blok.includes("navigator.onLine===false"));
  assert.ok(blok.includes("sc.onerror=weg"));
  assert.match(html, /\.ifm-app\{height:100vh;height:calc\(100vh - var\(--canet-h,0px\)\);height:calc\(100dvh - var\(--canet-h,0px\)\)/);
  assert.match(app, /data-volledig="1"/);
});

test("geen oude kleuren, letters, rondingen of kleine aanraakdoelen in de schermen", () => {
  for (const oud of ["#15181A", "#5F6669", "#3D4346", "#F4F1F0", "Source Serif 4", "Arial,Helvetica", "border-radius:16px", "border-radius:12px", "min-height:44px"]) {
    const n = app.split(oud).length - 1;
    assert.ok(n === 0 || (["#5F6669", "#3D4346"].includes(oud) && n <= 2), oud + " komt " + n + " keer voor (alleen de sterrenkaart mag)");
  }
});

test("Stil: tinten en schaduwen op een plek, een vol vlak op de start, slogan in de voettekst", () => {
  for (const v of ["--tint-4:rgba(128,0,0,.04)", "--tint-8:rgba(128,0,0,.08)", "--vlak:linear-gradient(160deg,#8f0f0f 0%,#800000 45%,#5e0000 100%)", "--schaduw-zacht:0 2px 14px rgba(128,0,0,.10)"]) assert.ok(html.includes(v), v);
  const start = app.slice(app.indexOf('data-startpagina="1"'), app.indexOf("<!-- ============ HUB / VANDAAG"));
  assert.equal(start.split("background:var(--vlak)").length - 1, 1);
  assert.ok(!start.includes("background:#800000"));
  assert.match(start, /data-slogan="1"[^>]*>Alle informatie <em>dans ta poche<\/em>/);
  assert.equal(app.split("background:#800000;color:#fff;font:700 15px Mulish").length - 1, 0, "volle knoppen lopen via --vlak");
});
