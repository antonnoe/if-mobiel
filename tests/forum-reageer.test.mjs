// Forum: knop "Reageer op dit bericht" in het draadscherm. Draaien: node --test tests/forum-reageer.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const lees = (f) => readFileSync(join(root, f), 'utf8');
const F = createRequire(import.meta.url)('../forum-lib.js');
const html = lees('index.html'), sw = lees('sw.js');

test('reageerUrl: dubbele punten in het id blijven intact, anker erachter', () => {
  const u = F.reageerUrl({ id: '1382719', href: 'https://www.nederlanders.fr/xn/detail/3295325:BlogPost:1382719' });
  assert.equal(u, 'https://www.nederlanders.fr/xn/detail/3295325:BlogPost:1382719#add-comment');
});

test('reageerUrl: een bestaand anker of zoekstuk wordt vervangen, nooit verdubbeld', () => {
  const u = F.reageerUrl({ href: 'https://www.nederlanders.fr/xn/detail/3295325:BlogPost:1382719#comment-5' });
  assert.equal(u, 'https://www.nederlanders.fr/xn/detail/3295325:BlogPost:1382719#add-comment');
  assert.equal(F.reageerUrl({ href: 'https://nederlanders.fr/xn/detail/1:BlogPost:2?x=1' }),
    'https://www.nederlanders.fr/xn/detail/1:BlogPost:2#add-comment');
});

test('reageerUrl: zonder bruikbaar id geen knop', () => {
  for (const p of [null, undefined, {}, { href: '' }, { id: '1382719' },
    { href: 'https://www.nederlanders.fr/profiles/blogs/jachthond' },
    { href: 'https://evil.example/xn/detail/1:BlogPost:2' },
    { href: 'http://www.nederlanders.fr/xn/detail/1:BlogPost:2' },
    { href: 'https://www.nederlanders.fr/xn/detail/abc' }])
    assert.equal(F.reageerUrl(p), '');
});

const UUID = '298dd15c-fc00-42c1-9a10-86727689b574';

test('reageerUrl: na de overstap het V2-adres met het anker van het reactievak', () => {
  const goed = 'https://www.nederlanders.fr/bericht/' + UUID + '#reactie';
  for (const h of ['https://www.nederlanders.fr/bericht/' + UUID, 'https://nederlanders.fr/bericht/' + UUID + '?x=1#reacties-kop'])
    assert.equal(F.reageerUrl({ href: h }), goed);
  assert.equal(F.reageerUrl({ href: 'https://www.nederlanders.fr/bericht/nederlanders-fr-klaar-voor-de-volgende-25-jaar' }),
    'https://www.nederlanders.fr/bericht/nederlanders-fr-klaar-voor-de-volgende-25-jaar#reactie');
  for (const h of ['https://www.nederlanders.fr/bericht/', 'https://www.nederlanders.fr/bericht/' + UUID + '/bewerk',
    'https://evil.example/bericht/' + UUID, 'http://www.nederlanders.fr/bericht/' + UUID])
    assert.equal(F.reageerUrl({ href: h }), '');
});

test('draadId: NING-nummer en uuid halen de draad op, een URL-sleutel niet', () => {
  assert.equal(F.draadId({ id: '1385025' }), '1385025');
  assert.equal(F.draadId({ id: 1385025 }), '1385025');
  assert.equal(F.draadId({ id: UUID }), UUID);
  for (const p of [null, {}, { id: '' }, { id: 'nederlanders.fr/profiles/blogs/x' }, { id: UUID + '/x' }]) assert.equal(F.draadId(p), null);
  assert.match(html, /window\.IfForum\.draadId \? window\.IfForum\.draadId\(post\)/);
});

test('schil: knop en tekstlink hangen aan reageerUrl, knoptekst en hulpregel kloppen', () => {
  assert.match(html, /<script src="\.\/forum-lib\.js"><\/script>/);
  assert.match(html, /window\.IfForum\.reageerUrl\(dp\)/);
  assert.match(html, />Reageer op dit bericht<\/a>/);
  assert.match(html, /Je reageert op Nederlanders\.fr\. Nog niet ingelogd\? Dan log je daar eerst in\./);
  assert.match(html, /min-height:48px[^"]*background:#800000;color:#fff[^"]*"[^>]*>Reageer op dit bericht|background:#800000;color:#fff[^"]*"[^>]*>Reageer op dit bericht/);
  assert.match(html, /draadHeeftReageer/);
  assert.match(html, />Reageer<\/a>/);
  assert.match(html, /Lezen kan zonder account, reageren doe je op Nederlanders\.fr\./);
});

test('sw.js: forum-lib.js in de schil', () => {
  assert.match(sw, /\.\/forum-lib\.js/);
});
