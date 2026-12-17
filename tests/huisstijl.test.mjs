// Huisstijl van 17-12-2026, gelijk aan Nederlanders.fr, Infofrankrijk en Nedergids (zie CLAUDE.md, "Huisstijl").
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const app = html.slice(html.indexOf('<div class="ifm-app"'));

test("kop wit met lijn, onderbalk 64 px met Start, hub met de naam en de vier woorden", () => {
  assert.match(app, /min-height:52px[^"]*background:#fff[^"]*border-bottom:1px solid #ECE6E0" data-kopbalk="1"/);
  assert.match(app, /data-onderbalk="1" style="[^"]*min-height:64px;padding-bottom:env\(safe-area-inset-bottom\)/);
  assert.match(app, /data-kopnaam="1"[^>]*>InfoPoche</);
  assert.match(app, /id="ifm-menuknop"[^>]*width:48px;height:48px[^>]*border:1px solid #800000/);
});

test("netwerkbalk: canet.js, niet in de app, niet in een iframe, niet offline, geen lege ruimte bij een fout", () => {
  const i = html.indexOf('slot.id="canet-slot"'), blok = html.slice(i - 900, i + 900);
  assert.ok(i > 0);
  assert.ok(blok.includes("https://nlfr-menu.vercel.app/canet.js"));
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
