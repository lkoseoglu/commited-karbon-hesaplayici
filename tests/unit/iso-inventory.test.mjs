// Kurumsal karbon envanteri (ISO 14064-1) — faktör verisi (assets/js/iso-data.js) ve hesap (assets/js/iso-inventory.js).
// Sayılar elle hesaplanmış değerlerle karşılaştırılır; kaynaklar iso-data.js başlığındadır.
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadApp } from '../helpers/load-hcmi.mjs';

const ctx = loadApp();
const X = ctx.ISO_DATA, I = ctx.ISO_INV, M = ctx.TURIZM.model, C = ctx.TURIZM.compute, H = ctx.HCMI;
const plain = (o) => JSON.parse(JSON.stringify(o));
function near(a, b, msg, tol = 1e-9) { assert.ok(Math.abs(a - b) <= tol * Math.max(1, Math.abs(b)), `${msg || ''} ${a} ≠ ${b}`); }
const hotelWith = (inv, extra = {}) => {
  const s = M.emptyState();
  s.hotel.year = 2025;
  s.hotel.inv = M.normalizeInv(inv, null);
  Object.assign(s.hotel, extra);
  return s.hotel;
};

test('veri: kimlikler benzersiz, faktörler sayı, listeler uzman formuyla aynı kodlarda', () => {
  for (const [name, list] of Object.entries({ GASES: X.GASES, EQUIPMENT: X.EQUIPMENT, FERT: X.FERT, GOODS: X.GOODS, CAPITAL: X.CAPITAL,
    SERVICES: X.SERVICES, WASTE: X.WASTE, WASTE_METHODS: X.WASTE_METHODS, HOTEL_STAY: X.HOTEL_STAY })) {
    const ids = list.map((x) => x.id);
    assert.equal(new Set(ids).size, ids.length, name + ' kimlikleri benzersiz');
    assert.ok(list.every((x) => x.tr && x.en), name + ' Türkçe ve İngilizce ad');
  }
  assert.ok([...X.GOODS, ...X.CAPITAL, ...X.SERVICES].every((x) => typeof x.ef === 'number' && x.ef > 0 && (x.unit === 'm3' || x.ef < 5)));
  assert.ok([...X.CAPITAL, ...X.SERVICES, ...X.GOODS.filter((g) => g.unit !== 'm3')].every((x) => /^\d{6}$/.test(x.naics)), 'NAICS 6 hane');
  // uzman formu: F02–F29, G01–G21 + G99, I01–I26, H01–H25 (H22 yok), D01–D19
  assert.deepEqual(plain(X.GOODS.map((x) => x.id)), Array.from({ length: 28 }, (_, i) => 'F' + String(i + 2).padStart(2, '0')));
  assert.deepEqual(plain(X.CAPITAL.filter((x) => !x.extra).map((x) => x.id)), [...Array.from({ length: 21 }, (_, i) => 'G' + String(i + 1).padStart(2, '0')), 'G99']);
  assert.deepEqual(plain(X.SERVICES.filter((x) => !x.extra).map((x) => x.id)), Array.from({ length: 26 }, (_, i) => 'I' + String(i + 1).padStart(2, '0')));
  assert.equal(X.WASTE.filter((x) => !x.extra).length, 24);
  assert.deepEqual(plain(X.FERT.map((x) => x.id)), Array.from({ length: 19 }, (_, i) => 'D' + String(i + 1).padStart(2, '0')));
  assert.ok(X.WASTE.every((w) => X.WASTE_MAT[w.mat] && X.wasteMethod[w.def]), 'her atığın malzemesi ve varsayılan yöntemi tanımlı');
  assert.ok(Object.values(X.WASTE_MAT).every((m) => ['landfill', 'recycle', 'efw', 'compost', 'ad'].every((k) => m[k] > 0)));
  assert.ok(X.FERT.every((f) => f.n > 0 && f.n < 0.5));
  assert.ok(X.EQUIPMENT.every((e) => e.rate > 0 && e.rate < 0.5));
});

test('veri: HCMI gazları HCMI listesinde, AR5 GWP değerleri DESNZ 2025 ile aynı', () => {
  const hcmi = new Set(ctx.HCMI_DATA.refrigerants.map((r) => r.id));
  const linked = X.GASES.filter((g) => g.hcmi);
  assert.equal(linked.length, hcmi.size, 'HCMI listesinin tamamı eşlenmiş');
  assert.ok(linked.every((g) => hcmi.has(g.hcmi) && g.id === g.hcmi));
  const gwp = Object.fromEntries(X.GASES.map((g) => [g.id, g.gwp]));
  assert.deepEqual([gwp.rf04, gwp.rf06, gwp.rf02, gwp.rf03, gwp.rf24, gwp.rf01, gwp.rf27], [1924, 677, 1300, 3943, 1624, 1760, 3985]);
  // karışımlar: AR5 bileşenlerinden (R-32 677, R-125 3170, R-134a 1300, R-1234yf 1)
  near(gwp.x452a, Math.round(0.11 * 677 + 0.59 * 3170 + 0.30 * 1), 'R-452A');
  near(gwp.x454b, Math.round(0.689 * 677 + 0.311 * 1), 'R-454B');
  near(gwp.x513a, Math.round(0.56 * 1 + 0.44 * 1300), 'R-513A');
});

test('veri: azaltım simülatörünün su ve atık katsayıları envanterle aynı (DESNZ 2025)', () => {
  const E = ctx.MEASURES.extrasEf, W = X.WATER;
  near(E.waterKgPerM3, W.supplyKgPerM3 + W.wastewaterShare * W.treatmentKgPerM3);
  near(E.landfillKgPerT, X.WASTE_MAT.mixed.landfill);
  near(E.recycleKgPerT, X.WASTE_MAT.mixed.recycle);
});

test('veri: İngilizce adlarda Türkçe harf yok', () => {
  const bad = X.i18nPairs().filter(([, en]) => /[çğıöşüÇĞİÖŞÜ]/.test(en.replace(/Türkiye/g, '')));
  assert.deepEqual(plain(bad), []);
  assert.ok(X.i18nPairs().length > 200);
});

test('kur ve enflasyon: rapor yılının TCMB ortalaması ve CPI-U oranı; girilen kur önceliklidir', () => {
  const r = I.spendRate({}, 2025);
  assert.equal(r.usdTry, 39.465); near(r.cpiRatio, 321.943 / 270.970); assert.equal(r.exact, true);
  assert.equal(I.spendRate({}, 2023).usdTry, 24.13);
  const c = I.spendRate({ usdTry: 41 }, 2025);
  assert.equal(c.usdTry, 41); assert.equal(c.custom, true); near(c.cpiRatio, r.cpiRatio);
  const late = I.spendRate({}, 2027);
  assert.equal(late.yearUsed, 2025); assert.equal(late.exact, false);
  const none = I.spendRate({}, null);
  assert.equal(none.yearUsed, 2025); assert.equal(none.yearGiven, false);
});

test('harcama bazlı: TL → 2021 USD → EPA faktörü', () => {
  const h = hotelWith({ goods: { F07: 2400000, F02: 12 }, capital: { G21: 450000 }, services: { I21: 120000 } });
  const iso = I.compute({ hotel: h, hcmi: null });
  const usd21 = (tl) => tl / 39.465 / (321.943 / 270.970);
  const meat = iso.detail.goods.find((r) => r.id === 'F07');
  near(meat.t, usd21(2400000) * 1.279 / 1000, 'kırmızı et');
  near(iso.detail.goods.find((r) => r.id === 'F02').t, 12 * 162 / 1000, 'ambalajlı su m³');
  near(iso.subs['4.1'].t, usd21(2400000) * 1.279 / 1000 + 12 * 0.162, '4.1');
  near(iso.subs['4.2'].t, usd21(450000) * 0.225 / 1000, '4.2 yatak');
  near(iso.subs['4.5'].t, usd21(120000) * 0.125 / 1000, '4.5 laboratuvar');
  assert.ok(iso.subs['4.1'].parts.some((p) => p.dq === 'harcama'));
});

test('gübre: IPCC 2019 doğrudan + dolaylı N₂O, üreden CO₂', () => {
  const h = hotelWith({ fert: { D09: { kg: 100 }, D04: { kg: 300, n: 15 }, D16: { kg: 1000 } } });
  const iso = I.compute({ hotel: h, hcmi: null });
  const perN = (0.010 + 0.11 * 0.010 + 0.24 * 0.011) * 44 / 28 * 265;       // kg CO2e / kg N (sentetik)
  const perNorg = (0.010 + 0.21 * 0.010 + 0.24 * 0.011) * 44 / 28 * 265;    // organik
  const urea = 100 * 0.46 * perN + 100 * 0.2 * 44 / 12;
  const mix = 300 * 0.15 * perN;
  const org = 1000 * 0.03 * perNorg;
  near(iso.subs['1.6'].t, (urea + mix + org) / 1000);
  near(perN, 5.7217, 'kg N başına', 1e-4);
  const d04 = iso.detail.fert.find((r) => r.id === 'D04');
  near(d04.nPct, 15); near(d04.nKg, 45);
});

test('tedarikçi taşıması: yük biliniyorsa ton-km, bilinmiyorsa tam sefer (ihtiyatlı)', () => {
  const F = X.FREIGHT.ef;
  near(I.supplierRow({ km: 35, vehicle: 'reefer', trips: 46, loadT: 0.5 }).t, 46 * 0.5 * 35 * F.reefer.tkm / 1000);
  near(I.supplierRow({ km: 20, vehicle: 'truck', annualT: 12, trips: 3, loadT: 1 }).t, 12 * 20 * F.truck.tkm / 1000, 'yıllık ton öncelikli');
  near(I.supplierRow({ km: 10, vehicle: 'truck', cold: true, annualT: 5 }).t, 5 * 10 * F.reefer.tkm / 1000, 'soğuk zincirli kamyon = soğutmalı');
  near(I.supplierRow({ km: 10, vehicle: 'van', fuel: 'diesel', cold: true, annualT: 5 }).t, 5 * 10 * F.van.tkm.diesel * X.FREIGHT.coldUplift / 1000);
  near(I.supplierRow({ km: 10, vehicle: 'unknown', annualT: 5 }).t, 5 * 10 * F.van.tkm.unknown / 1000, 'bilinmiyor = kamyonet');
  const trip = I.supplierRow({ km: 710, vehicle: 'truck', trips: 12 });
  assert.equal(trip.method, 'trip'); assert.equal(trip.issue, 'noLoad');
  near(trip.t, 12 * 2 * 710 * F.truck.km / 1000);
  assert.equal(I.supplierRow({ vehicle: 'van', trips: 5 }).issue, 'noKm');
  const h = hotelWith({ suppliers: [{ km: 35, vehicle: 'reefer', trips: 46 }, { km: 20, vehicle: 'van', fuel: 'diesel', annualT: 10 }, { vehicle: 'van', trips: 3 }] });
  const iso = I.compute({ hotel: h, hcmi: null });
  near(iso.subs['3.1'].t, (46 * 2 * 35 * F.reefer.km + 10 * 20 * F.van.tkm.diesel) / 1000);
  assert.deepEqual(plain(iso.notes.map((n) => n.code).sort()), ['supNoKm', 'supNoLoad']);
});

test('iş seyahati: uçuş mesafe sınıfı ve %8, araç kişi sayısından bağımsız, konaklama ülkeye göre', () => {
  const Fl = X.TRAVEL.flight;
  assert.equal(I.flightBand(480), 'domestic'); assert.equal(I.flightBand(2280), 'short'); assert.equal(I.flightBand(5000), 'long');
  near(I.travelRow({ kind: 'fl_eco', km: 2280, n: 2, rt: true }).t, 2280 * 1.08 * 2 * 2 * Fl.short.eco / 1000);
  near(I.travelRow({ kind: 'fl_bus', km: 9000, n: 1, rt: false }).t, 9000 * 1.08 * Fl.long.bus / 1000);
  near(I.travelRow({ kind: 'fl', km: 480, rt: true }).t, 480 * 1.08 * 2 * Fl.domestic.avg / 1000, 'kişi boşsa 1');
  near(I.travelRow({ kind: 'car_diesel', km: 230, n: 3, rt: true }).t, 230 * 2 * 0.17304 / 1000, 'araç-km');
  near(I.travelRow({ kind: 'bus', km: 700, n: 4, rt: true }).t, 700 * 4 * 2 * 0.02776 / 1000, 'yolcu-km');
  near(I.travelRow({ kind: 'hotel', n: 2, nights: 3, country: 'DE' }).t, 2 * 3 * 13.2 / 1000);
  near(I.travelRow({ kind: 'hotel', nights: 3, country: 'XX' }).t, 3 * 32.1 / 1000, 'listede yoksa ortanca');
  assert.equal(I.travelRow({ kind: 'fl_eco', n: 1 }).issue, 'noKm');
});

test('atık: koda ve yönteme göre; yöntem seçilmezse formdaki varsayılan; su ve atık su', () => {
  const h = hotelWith({ waste: { H03: { kg: 12000 }, H20: { kg: 10000, method: 'landfill' }, H21: { kg: 500, method: 'recycle' }, H18: { kg: 60 } },
    wastewaterM3: null }, { extras: { waterM3: 31500 } });
  const iso = I.compute({ hotel: h, hcmi: null });
  const R5 = 4.68568, C9 = 8.98311;
  near(iso.detail.waste.find((r) => r.id === 'H03').t, 12 * R5 / 1000, 'kağıt: varsayılan geri dönüşüm');
  assert.equal(iso.detail.waste.find((r) => r.id === 'H03').defaulted, true);
  near(iso.detail.waste.find((r) => r.id === 'H20').t, 10 * 520.5327 / 1000, 'karışık belediye atığı depolama');
  near(iso.detail.waste.find((r) => r.id === 'H21').t, 0.5 * C9 / 1000, 'mutfak atığı geri dönüşüm = kompost/AD');
  near(iso.detail.waste.find((r) => r.id === 'H18').t, 0.06 * R5 / 1000, 'floresan: lisanslı bertaraf');
  near(iso.subs['4.1'].parts.find((p) => p.key === 'water').t, 31500 * 0.1913 / 1000, 'su temini');
  near(iso.detail.wastewater.m3, 31500 * 0.8); assert.equal(iso.detail.wastewater.given, false);
  const split = I.wasteSplit(h.inv);
  near(split.totalKg, 22560); near(split.landfillKg, 10000); near(split.divertedKg, 12500); near(split.burnedKg, 60);
});

test('soğutucu cihaz envanteri: adet × şarj × IPCC oranı; dolum biliniyorsa dolum; HCMI\'ye yalnız HCMI gazları', () => {
  const inv = { devices: [
    { kind: 'vrf', gas: 'rf04', count: 24, chargeKg: 13.2 },
    { kind: 'coldroom', gas: 'rf03', count: 15, chargeKg: 0.33 },
    { kind: 'coldroom', gas: 'x452a', count: 3, chargeKg: 0.91 },
    { kind: 'split', gas: 'rf06', count: 21, chargeKg: 1.26, topupKg: 2 },
    { kind: 'coldroom', gas: 'rf03', count: 18 }
  ] };
  const n = M.normalizeInv(inv, null);
  near(I.deviceLeak(n.devices[0]).kg, 24 * 13.2 * 0.055);
  near(I.deviceLeak(n.devices[3]).kg, 2, 'dolum biliniyor');
  assert.equal(I.deviceLeak(n.devices[4]).kg, 0, 'şarj yok');
  const kg = I.hcmiRefrigerantKg(n);
  assert.deepEqual(Object.keys(kg).sort(), ['rf03', 'rf04', 'rf06']);
  near(kg.rf03, 15 * 0.33 * 0.225);
  const s = M.emptyState(); s.hotel.refrigerants.mode = 'inventory'; s.hotel.inv = n;
  const b = M.buildInput(s).input;
  assert.equal(b.supplementary.refrigerants, 'manual', 'HCMI\'ye dolum olarak gider');
  near(b.refrigerantAmountsKg.rf04, 24 * 13.2 * 0.055);
  const iso = I.compute({ hotel: s.hotel, hcmi: null });
  const t = (24 * 13.2 * 0.055 * 1924 + 15 * 0.33 * 0.225 * 3943 + 3 * 0.91 * 0.225 * 1945 + 2 * 677) / 1000;
  near(iso.subs['1.4'].t, t, '1.4 AR5');
  assert.ok(iso.notes.some((x) => x.code === 'gasNotHcmi' && x.gas === 'R-452A'));
  assert.ok(iso.subs['1.4'].parts.find((p) => p.key === 'gas:x452a').hcmi === false);
});

test('örnek otel: kategoriler toplamı tutar; HCMI satırları doğru kategoride, aynı fatura iki kez sayılmaz', () => {
  const s = M.exampleState(), R = C(s), iso = R.iso, res = R.result;
  near(iso.cats.reduce((a, c) => a + c.t, 0), iso.total);
  near(iso.hcmiCoveredT + iso.extraT, iso.total);
  const byType = Object.fromEntries(res.rows.map((r) => [r.id, r.otherKg / 1000]));
  near(iso.subs['1.1'].parts.filter((p) => p.hcmi).reduce((a, p) => a + p.t, 0), byType.natural_gas + byType.lpg + byType.diesel_stat, '1.1');
  near(iso.subs['1.2'].parts.filter((p) => p.hcmi).reduce((a, p) => a + p.t, 0), byType.diesel_mob + byType.gasoline_mob, '1.2');
  near(iso.subs['2.1'].t, byType.grid + byType.onsite_renew, '2.1 konum bazlı');
  near(iso.subs['4.5'].parts.find((p) => p.key === 'hcmi:laundry').t, res.scopes.scope3LaundryTco2e, 'dış çamaşırhane 4.5');
  near(iso.subs['1.4'].parts.find((p) => p.key === 'gas:rf04').t, 11 * 1924 / 1000, 'R-410A AR5');
  near(iso.subs['1.2'].parts.find((p) => p.key === 'fuel:autogas').t, 1800 * 1.55713 / 1000, 'otogaz');
  for (const c of ['1', '2', '3', '4']) assert.ok(iso.cats.find((x) => x.id === c).t > 0, 'kategori ' + c);
  assert.ok(iso.shares.spend > 0.05 && iso.shares.spend < 0.5, 'harcama bazlı pay ' + iso.shares.spend);
  near(R.totals.fullT, iso.total); near(R.totals.extrasT, iso.extraT);
});

test('YEK-G: kurumsal envanter konum bazlı; piyasa bazlı toplam mahsupla düşer', () => {
  const s = M.exampleState(); s.hotel.market = [{ description: 'YEK-G', kwh: 500000 }];
  const R = C(s), R0 = C(M.exampleState());
  near(R.iso.total, R0.iso.total, 'konum bazlı toplam değişmez');
  near(R.iso.recCreditT, 500000 * 0.469 / 1000);
  near(R.iso.totalMarket, R.iso.total - 500000 * 0.469 / 1000);
  near(R.totals.fullMarketT, R.iso.totalMarket);
});

test('HCMI %1 tahmini: soğutucu gaz 1.4\'e, araç yakıtı 1.2\'ye yazılır', () => {
  const s = M.exampleState(); s.hotel.refrigerants.mode = 'default1pct'; s.hotel.mobileFuels = 'default1pct';
  s.hotel.energy = s.hotel.energy.filter((r) => r.typeId !== 'diesel_mob' && r.typeId !== 'gasoline_mob');
  const R = C(s), up = R.result.breakdown.upliftTco2e;
  near(R.iso.subs['1.4'].parts.find((p) => p.key === 'uplift-ref').t, up / 2);
  near(R.iso.subs['1.2'].parts.find((p) => p.key === 'uplift-mob').t, up / 2);
  assert.ok(up > 0);
});

test('fatura dışı elektrikli araç şarjı şebeke faktörüyle 2.1\'e; faturadaysa eklenmez', () => {
  const h = hotelWith({ fuels: { evKwh: 10000, evInBill: false } });
  near(I.compute({ hotel: h, hcmi: null, gridKgPerKwh: 0.469 }).subs['2.1'].t, 10000 * 0.469 / 1000);
  const h2 = hotelWith({ fuels: { evKwh: 10000 } });
  assert.equal(I.compute({ hotel: h2, hcmi: null, gridKgPerKwh: 0.469 }).subs['2.1'].t, 0);
});

test('veri kontrolü: litre ile karışmış ambalajlı su, yükü eksik tedarikçi, şarjı eksik cihaz', () => {
  const s = M.exampleState();
  s.hotel.inv.goods.F02 = 48000;
  s.hotel.inv.suppliers.push({ group: 'Buklet', firm: '', km: 650, vehicle: 'truck', fuel: 'diesel', cold: false, trips: 10, loadT: null, annualT: null });
  s.hotel.refrigerants.mode = 'inventory';
  s.hotel.inv.devices = [{ kind: 'coldroom', gas: 'rf03', count: 12, chargeKg: null, topupKg: null, place: 'Mutfak' }];
  const R = C(s), all = [...R.messages.warnings, ...R.messages.info].map((m) => m.code);
  for (const c of ['bottledHigh', 'supNoLoad', 'devNoCharge', 'refNone']) assert.ok(all.includes(c), c);
  const refNone = R.messages.warnings.find((m) => m.code === 'refNone');
  assert.match(refNone.message, /cihaz envanteri/); assert.equal(refNone.path, 'hotel.inv.devices');
});

test('normalize: bilinmeyen kodlar atılır, sınırlar ve seçimler güvenli', () => {
  const n = M.normalizeInv({ goods: { F07: '1.000', ZZ: 5, F03: -4 }, waste: { H03: { kg: 5, method: 'xyz' }, H99: { kg: 1 } },
    suppliers: [{ vehicle: 'roket', fuel: 'su', km: '12,5' }], travel: [{ kind: 'uzay', country: 'MARS' }],
    devices: Array.from({ length: 200 }, () => ({ kind: 'split', gas: 'rf04', count: 1 })), fuels: { cngUnit: 'ton' }, usdTry: 0 }, null);
  assert.equal(n.goods.F07, 1000); assert.equal(n.goods.F03, null); assert.ok(!('ZZ' in n.goods));
  assert.deepEqual(plain(n.waste.H03), { kg: 5, method: null }); assert.ok(!('H99' in n.waste));
  assert.equal(n.suppliers[0].vehicle, 'unknown'); assert.equal(n.suppliers[0].fuel, 'unknown'); assert.equal(n.suppliers[0].km, 12.5);
  assert.equal(n.travel[0].kind, 'fl'); assert.equal(n.travel[0].country, 'TR');
  assert.equal(n.devices.length, M.LIMITS.devices); assert.equal(n.fuels.cngUnit, 'm3'); assert.equal(n.usdTry, null);
  assert.equal(M.invIsEmpty(M.emptyInv()), true); assert.equal(M.invIsEmpty(n), false);
  const st = M.emptyState(); st.hotel.inv.goods.F05 = 10;
  assert.equal(M.hotelIsEmpty(st.hotel), false);
});

test('satır ekleme: önceki satırın seçimlerini devralır, sınırda durur', () => {
  const s = M.emptyState();
  const a = M.addInvRow(s, 'devices'); a.kind = 'coldroom'; a.gas = 'rf03'; a.count = 4;
  const b = M.addInvRow(s, 'devices');
  assert.deepEqual([b.kind, b.gas, b.count], ['coldroom', 'rf03', null]);
  const t = M.addInvRow(s, 'travel'); assert.equal(t.kind, 'fl_eco'); assert.equal(t.rt, true);
  assert.equal(M.addInvRow(s, 'yok'), null);
  for (let i = 0; i < 70; i++) { M.addInvRow(s, 'suppliers'); }
  assert.equal(s.hotel.inv.suppliers.length, M.LIMITS.suppliers);
});
