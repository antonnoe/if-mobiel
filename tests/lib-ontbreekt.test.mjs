// Een mislukt lib-script (bijvoorbeeld eenmalig 502 op /forum-lib.js) mag de render niet breken:
// alleen dat onderdeel valt weg, de rest van de app blijft werken. Draaien: node --test tests/lib-ontbreekt.test.mjs
// De logicaklasse uit index.html draait hier echt (vm, zonder browser): renderVals() per scherm, met één lib minder.
// Bewuste uitzonderingen: hub-lib.js (HubLib, de themategels en het hele raster) en nieuws-lib.js (NieuwsLib, de
// nieuwsstroken) zijn kern van de schil en worden bare aangeroepen; zonder die twee is er geen hub.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const html = readFileSync(join(root, 'index.html'), 'utf8');
const libs = [...html.matchAll(/<script src="\.\/([a-z0-9-]+-lib\.js|dossier\.js)"><\/script>/g)].map((m) => m[1]);
const code = html.match(/<script type="text\/x-dc"[^>]*>([\s\S]*?)<\/script>/)[1];
const KERN = ['hub-lib.js', 'nieuws-lib.js'];
const SCHERMEN = ['hub', 'mod', 'zoek', 'tool', 'acc', 'thema', 'nieuws', 'tekoop', 'draad', 'artikel', 'gemeente',
  'streek', 'kalender', 'klusarchief', 'brief', 'infofr', 'werkwijze', 'meldingen', 'hygiene', 'aitools', 'keuze'];
const DRAAD = { id: '2', href: 'https://www.nederlanders.fr/xn/detail/1:BlogPost:2', titel: 'Titel', samenvatting: 'Samenvatting' };

function maak(zonder) {
  const ls = {};
  const el = () => new Proxy(function () {}, { get: (t, k) => (k === 'style' ? {} : el()), apply: () => el(), set: () => true });
  const ctx = {
    console, setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {},
    localStorage: { getItem: (k) => ls[k] ?? null, setItem: (k, v) => { ls[k] = String(v); }, removeItem: (k) => { delete ls[k]; } },
    sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    navigator: { userAgent: 'Android', language: 'nl' },
    location: { hash: '', hostname: 'localhost', href: 'http://localhost/', search: '', protocol: 'http:' },
    document: { addEventListener() {}, querySelector: () => null, querySelectorAll: () => [], getElementById: () => null,
      createElement: () => el(), body: el(), documentElement: el(), title: '', cookie: '' },
    fetch: () => new Promise(() => {}), addEventListener() {}, removeEventListener() {},
    matchMedia: () => ({ matches: false, addEventListener() {} }),
    DCLogic: class { setState(s) { this.state = { ...this.state, ...(typeof s === 'function' ? s(this.state) : s) }; } forceUpdate() {} },
  };
  ctx.window = ctx; ctx.self = ctx; ctx.globalThis = ctx;
  vm.createContext(ctx);
  for (const f of libs) if (f !== zonder) vm.runInContext(readFileSync(join(root, f), 'utf8'), ctx, { filename: f });
  vm.runInContext(code + '\n;this.__C = Component;', ctx, { filename: 'index.html' });
  return new ctx.__C();
}

function render(zonder, scherm) {
  const c = maak(zonder);
  c.state = { ...c.state, screen: scherm, draadPost: DRAAD, openPost: DRAAD };
  return c.renderVals();
}

test('kontrole: met alle libs renderen alle schermen', () => {
  for (const s of SCHERMEN) assert.doesNotThrow(() => render(null, s), s);
});

test('zonder forum-lib.js (IfForum) breekt de render niet en is de reageerknop weg', () => {
  for (const s of SCHERMEN) assert.doesNotThrow(() => render('forum-lib.js', s), s);
  assert.match(html, /window\.IfForum \? window\.IfForum\.reageerUrl\(dp\) : ""/);
});

test('zonder meldingen-lib.js en klusarchief-lib.js breekt de render niet', () => {
  for (const f of ['meldingen-lib.js', 'klusarchief-lib.js'])
    for (const s of SCHERMEN) assert.doesNotThrow(() => render(f, s), f + ' ' + s);
});

test('elke andere lib kan ontbreken zonder dat een scherm breekt', () => {
  for (const f of libs.filter((x) => !KERN.includes(x) && x !== 'support.js'))
    for (const s of SCHERMEN) assert.doesNotThrow(() => render(f, s), f + ' ' + s);
});
