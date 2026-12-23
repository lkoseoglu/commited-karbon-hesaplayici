// Rotary skorboard dönem (sıfırlama) davranışı: config/rotary_mavisehir_board.seasonStart
// varsa yalnızca o tarihten sonraki ölçümler sıralamaya girer; üye kayıtları silinmez.
//   npm run test:e2e   (ya da: node --test tests/e2e/rotary-skorboard.test.mjs)
import test from 'node:test';
import assert from 'node:assert/strict';
import { serve, launch, newPage } from './helpers.mjs';

const { srv, base } = await serve();
const browser = await launch();
test.after(async () => { await browser.close(); srv.close(); });

const GUN = 24 * 60 * 60 * 1000;
const SIMDI = Date.now();
const ESKI = SIMDI - 30 * GUN;
const YENI = SIMDI - 1 * GUN;

function uye(uid, ad, kulup, updatedAt, score) {
  return { uid, name: ad, committee: kulup, footprint: 4.2, score, points: 10, badges: [], pledges: [], history: [], updatedAt };
}

function db(boardDoc) {
  return {
    'rotary_mavisehir/u1': uye('u1', 'Eski Üye', 'İzmir Mavişehir Rotary Kulübü', ESKI, 700),
    'rotary_mavisehir/u2': uye('u2', 'Yeni Üye', 'İzmir Alsancak Rotary Kulübü', YENI, 600),
    'rotary_mavisehir/u3': uye('u3', 'Dünkü Üye', 'Urla Rotary Kulübü', YENI, 500),
    'config/rotary_mavisehir_board': boardDoc
  };
}

async function ac(boardDoc) {
  const p = await newPage(browser, { width: 1100, height: 900 });
  await p.addInitScript((data) => {
    window.__fbTest = { users: {}, current: null, listeners: [], calls: [], db: data };
  }, db(boardDoc));
  await p.goto(base + 'karbon-mavisehir-rotary.html', { waitUntil: 'load' });
  await p.click('.tab[data-tab="board"]');
  await p.waitForFunction(() => {
    const t = document.querySelector('#lbBody');
    return t && t.textContent.trim().length > 0;
  }, null, { timeout: 7000 });
  return p;
}

const satirlar = (p) => p.$$eval('#lbBody tr td:nth-child(2)', (t) => t.map((x) => x.textContent.trim()));

test('dönem yokken bütün üyeler sıralamada', async () => {
  const p = await ac({ lastProcessedAt: SIMDI });
  const ad = await satirlar(p);
  assert.equal(await p.$eval('#s_members', (e) => e.textContent), '3');
  assert.ok(ad.some((x) => x.includes('Eski Üye')), 'eski üye görünmeli');
  assert.ok(ad.some((x) => x.includes('Yeni Üye')));
  await p.close();
});

test('dönem başlatılınca yalnızca sonraki ölçümler sıralamada', async () => {
  const p = await ac({ lastProcessedAt: SIMDI, seasonStart: SIMDI - 7 * GUN, seasonLabel: 'Yeni Yıl Kampanyası' });
  const ad = await satirlar(p);
  assert.equal(await p.$eval('#s_members', (e) => e.textContent), '2', 'eski ölçüm düşmeli');
  assert.ok(!ad.some((x) => x.includes('Eski Üye')), 'dönem öncesi üye görünmemeli');
  assert.ok(ad.some((x) => x.includes('Yeni Üye')));

  const not = await p.$eval('#boardProcessed', (e) => e.textContent);
  assert.match(not, /Sıralama/, 'dönem bilgisi gösterilmeli');
  assert.match(not, /Yeni Yıl Kampanyası/);

  // Üye kayıtları silinmemiş olmalı — koleksiyonda hâlâ 3 doküman var
  const kayit = await p.evaluate(() => Object.keys(window.__fbTest.db).filter((k) => k.startsWith('rotary_mavisehir/')).length);
  assert.equal(kayit, 3, 'üye kayıtları silinmemeli');
  await p.close();
});

test('kulüp sıralaması da dönemle sınırlı', async () => {
  const p = await ac({ lastProcessedAt: SIMDI, seasonStart: SIMDI - 7 * GUN });
  await p.click('.lbtab[data-lb="team"]');
  await p.waitForTimeout(300);
  const kulup = await satirlar(p);
  assert.ok(!kulup.some((x) => x.includes('Mavişehir')), 'dönem öncesi kulüp sıralamada olmamalı');
  assert.ok(kulup.some((x) => x.includes('Alsancak')));
  await p.close();
});
