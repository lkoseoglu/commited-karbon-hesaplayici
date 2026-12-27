// ISO 14064-1 doğrulama dosyası üreticisi (iso14064.js).
//
// Bu modül doğrulayıcı kuruluşa gidecek tek belgeyi üretiyor; bu yüzden testler
// sayı doğruluğundan çok BELGENİN NE İDDİA ETTİĞİNİ sınar. Bir etik denetimde
// çıkan üç sorun burada kilitleniyor:
//   1) belge kendini "ISO 14064-1 uyumlu" ilan etmemeli,
//   2) imzalayana destekleyemeyeceği bir eksiksizlik beyanı attırmamalı,
//   3) veri kalitesi iddiaları kanıt durumuna bağlı olmalı.
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadApp } from '../helpers/load-hcmi.mjs';

const ctx = loadApp();
const { TURIZM } = ctx;
const M = TURIZM.model, C = TURIZM.compute, ISO = TURIZM.iso14064;
const ex = () => M.exampleState();
const build = (s, opts = {}) => ISO.build(s, C(s), { toolbar: false, ...opts });

test('kategori eşlemesi: kapsam 1→1, kapsam 2→2, çamaşırhane/su/atık→4', () => {
  assert.equal(ISO.categoryOf({ scope: 1, id: 'natural_gas' }), 1);
  assert.equal(ISO.categoryOf({ scope: 2, id: 'grid' }), 2);
  assert.equal(ISO.categoryOf({ scope: 3, id: 'laundry' }), 4);
  assert.equal(ISO.categoryOf({ scope: 3, id: 'water' }), 4);
  assert.equal(ISO.categoryOf({ scope: 3, id: 'waste' }), 4);
});

test('kategori toplamları kalem listesinden değil, yetkili kapsam toplamlarından gelir', () => {
  const R = C(ex()), B = ISO.byCategory(R);
  assert.equal(B[1].t, R.scopes.s1All);
  assert.equal(B[2].t, R.scopes.s2Location);          // konum bazlı: piyasa kredisi düşülmemiş
  assert.equal(B.total, R.totals.fullT);
  assert.equal(B.hcmiT, R.totals.hcmiT);
  assert.equal(B[4].t, R.scopes.s3Laundry + R.totals.extrasT);
  assert.ok(B[3].t === null && B[5].t === null && B[6].t === null, 'kapsanmayan kategoriler boş');
});

test('kategori tablosundaki toplam ile beyandaki toplam aynı rakamı gösterir', () => {
  const html = build(ex());
  const tablo = [...html.matchAll(/Raporlanan toplam[\s\S]*?<b>([\d.,]+)<\/b>/g)].map((m) => m[1]);
  const beyan = html.match(/Raporlanan toplam <b>([\d.,]+) t/);
  assert.ok(tablo.length > 0 && beyan, 'toplamlar bulunamadı');
  assert.ok(tablo.includes(beyan[1]), `tablo ${tablo} ile beyan ${beyan[1]} farklı`);
});

test('belge kendini "uyumlu" ilan etmez ve doğrulanmamış olduğunu her sayfada söyler', () => {
  const html = build(ex());
  assert.ok(!/ISO 14064-1:2018 uyumlu/.test(html), 'belge kendini uyumlu ilan ediyor');
  assert.match(html, /doğrulama hazırlık dosyası/);
  assert.match(html, /standarda uygunluk beyanı değildir/);
  assert.match(html, /<div class="stamp">Doğrulanmamış/);
  assert.match(html, /\.sheet::after\{content:"DOĞRULANMAMIŞ/, 'her sayfaya basılan çekince yok');
  assert.match(html, /Doğrulanmadan önce reklam ya da müşteri iddiası olarak kullanılamaz/);
});

test('imza bölümü eksiksizlik iddiası taşımaz, eksikliği açıkça yazar', () => {
  const html = build(ex());
  assert.ok(!/ilkelerine \(ilgililik, eksiksizlik/.test(html), 'desteklenemeyen eksiksizlik beyanı duruyor');
  assert.match(html, /eksiksizlik ilkesini bu haliyle karşılamamaktadır/);
  assert.match(html, /İmza ve kaşe/);
});

test('HCMI dışı kategoriler ve Kategori 4\'ün kısmiliği gizlenmez', () => {
  const html = build(ex());
  assert.match(html, /Kategori 3, 5 ve 6 bu yöntemin kapsamı dışındadır/);
  assert.match(html, /<b>Kısmen kapsandı\.<\/b>/);
  assert.match(html, /Kapsanan kategorilerin toplamı/);
  assert.ok(!/<td class="r">%100<\/td>/.test(html), 'kısmi dağılım %100 gibi sunuluyor');
});

test('veri kalitesi iddiası kanıt durumuna bağlıdır', () => {
  const bos = build(ex());
  assert.match(bos, /kanıt belgesi dosyada yok/);
  assert.ok(!/Ölçülmüş — birincil veri, kanıtlı/.test(bos), 'kanıt yokken kanıtlı deniyor');
  assert.match(bos, /doğrulama aşamasına bırakılmıştır/);

  const s = ex();
  s.hotel.energy.forEach((r, i) => {
    r.docs = [{ name: 'fatura-' + i + '.pdf', size: 1000, path: 'turizm/u/e' + i + '/f.pdf', at: '2026-01-01' }];
  });
  const dolu = build(s);
  assert.match(dolu, /Ölçülmüş — birincil veri, kanıtlı/);
  assert.match(dolu, /fatura-0\.pdf/, 'kanıt ekinde dosya adı görünmüyor');
});

test('elle girilen emisyon faktörü belgede kaynaksız olarak işaretlenir', () => {
  const s = ex();
  s.hotel.energy[0].efMode = 'manual';
  s.hotel.energy[0].manualEf = 0.5;
  const html = build(s);
  assert.match(html, /Elle girilen emisyon faktörü/);
  assert.match(html, /Kaynağı tesis tarafından beyan edilmedi/);
  assert.ok(!/>manual</.test(html), 'ham makine değeri belgeye basılıyor');
});

test('örnek veri uyarısı istendiğinde basılır; belgede NaN ya da undefined olmaz', () => {
  const html = build(ex(), { sample: true });
  assert.match(html, /gerçek bir tesisin beyanı değildir/);
  assert.ok(!html.includes('NaN') && !html.includes('undefined'), 'belgede NaN/undefined var');
});

test('on maddenin hepsi ve su/atık kanıt satırları belgede yer alır', () => {
  const html = build(ex());
  for (let i = 1; i <= 10; i++) {
    assert.ok(html.includes(`<span class="cn">${i}</span>`), `${i}. madde yok`);
  }
  assert.match(html, /Su temini ve atıksu/);
  assert.match(html, /Atık — düzenli depolama/);
  assert.match(html, /Su faturaları ya da sayaç okumaları/);
});

test('veri yokken belge üretilmez', () => {
  const bos = M.emptyState();
  const can = ISO.canBuild(bos, C(bos));
  assert.equal(can.ok, false);
  assert.ok(can.reason && can.reason.length > 0);
  assert.equal(ISO.canBuild(ex(), C(ex())).ok, true);
});
