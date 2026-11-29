/* =========================================================================
   ISO 14064-1 KURUMSAL ENVANTER — HESAP  (assets/js/iso-inventory.js)
   -------------------------------------------------------------------------
   Otelin kurumsal karbon envanterini ISO 14064-1:2018 kategorilerine göre kurar:
     Kategori 1  1.1 sabit yanma · 1.2 hareketli yanma · 1.4 kaçak gazlar · 1.6 gübre
     Kategori 2  2.1 elektrik (konum bazlı) · 2.2 ısı, buhar, soğutma
     Kategori 3  3.1 tedarikçi taşıması · 3.5 iş seyahatleri ve konaklama
     Kategori 4  4.1 mallar ve su · 4.2 sermaye malları · 4.3 atık ve atık su · 4.5 hizmetler
   Enerji (yakıt, araç yakıtı, elektrik, ısı) ve dış çamaşırhane HCMI motorunun sonucundan
   alınır; böylece aynı fatura iki kez sayılmaz. HCMI'nin kapsamadığı her kalem bu dosyada,
   assets/js/iso-data.js'teki faktörlerle hesaplanır.

   Farklar (bilerek): kurumsal envanterde elektrik KONUM bazlıdır (YEK-G mahsubu ayrıca
   gösterilir) ve soğutucu gazlar AR5 GWP ile hesaplanır; HCMI ayak izi ise HCMI'nin kendi
   GWP tablosunu ve piyasa bazlı elektriği kullanır. Bu yüzden iki toplam birebir toplanmaz.

   Saf modüldür (DOM yok). Girdi model.js'in normalize ettiği durumdur.
     compute({ hotel, hcmi, gridKgPerKwh })  → envanter (aşağıdaki ÇIKTI notuna bakın)
     spendRate(inv, year)                    → kur ve enflasyon katsayısı
     wasteSplit(inv)                         → atığın depolama / geri kazanım dağılımı (kg)
   Ön koşul: iso-data.js (ve hcmi sonucu için hcmi-data.js). Dışa: globalThis.ISO_INV
   ========================================================================= */
(function (root) {
  'use strict';

  function D() { if (!root.ISO_DATA) { throw new Error('ISO_DATA yüklenmemiş: önce assets/js/iso-data.js yükleyin.'); } return root.ISO_DATA; }
  function isNum(x) { return typeof x === 'number' && isFinite(x); }
  function pos(x) { return isNum(x) && x > 0; }
  function n0(x) { return isNum(x) ? x : 0; }

  // ------------------------------------------------------------------ kur ve enflasyon
  /**
   * Harcama bazlı faktörler 2021 ABD doları içindir: TL → USD (rapor yılı ortalama kuru) → 2021 USD (CPI-U).
   * Kur kullanıcı tarafından girilmişse o kullanılır; enflasyon katsayısı her zaman tablodan gelir.
   */
  function spendRate(inv, year) {
    var S = D().SPEND, years = Object.keys(S.usdTry).map(Number).sort();
    var first = years[0], last = years[years.length - 1];
    var y = isNum(year) ? Math.round(year) : last;
    var used = Math.min(Math.max(y, first), last);
    var custom = inv && pos(inv.usdTry);
    return {
      year: y, yearUsed: used, exact: isNum(year) && used === y, yearGiven: isNum(year),
      usdTryDefault: S.usdTry[used], usdTry: custom ? inv.usdTry : S.usdTry[used], custom: !!custom,
      cpiRatio: S.cpi[used] / S.cpi[S.baseYear], cpiYear: used
    };
  }
  function spendT(tl, ef, rate) { return pos(tl) && isNum(ef) ? tl / rate.usdTry / rate.cpiRatio * ef / 1000 : 0; }

  // ------------------------------------------------------------------ atık
  function wasteMethodOf(code, method) {
    var X = D(), w = X.waste[code];
    var m = X.wasteMethod[method] ? method : (w ? w.def : 'unknown');
    return X.wasteMethod[m];
  }
  /** Atık satırlarının toplamı: depolamaya giden, geri kazanılan (geri dönüşüm, kompost, AD) ve yakılan (kg) */
  function wasteSplit(inv) {
    var X = D(), o = { totalKg: 0, landfillKg: 0, divertedKg: 0, burnedKg: 0, any: false };
    var W = (inv && inv.waste) || {};
    X.WASTE.forEach(function (w) {
      var r = W[w.id]; if (!r || !pos(r.kg)) { return; }
      var m = wasteMethodOf(w.id, r.method);
      o.any = true; o.totalKg += r.kg;
      if (m.cls === 'landfill') { o.landfillKg += r.kg; } else if (m.diverted) { o.divertedKg += r.kg; } else { o.burnedKg += r.kg; }
    });
    return o;
  }

  // ------------------------------------------------------------------ yardımcı: HCMI satırlarından kategori payları
  function hcmiParts(res, refMode, mobMode) {
    var o = { stationaryKg: 0, mobileKg: 0, elecKg: 0, districtKg: 0, laundryKg: 0, refUpliftT: 0, mobUpliftT: 0, refT: 0,
              rows: { stationary: [], mobile: [], elec: [], district: [] }, ok: !!res };
    if (!res) { return o; }
    var groups = {};
    (root.HCMI_DATA ? root.HCMI_DATA.energyTypes : []).forEach(function (t) { groups[t.id] = t.group; });
    (res.rows || []).forEach(function (r) {
      o.laundryKg += n0(r.laundryKg);
      if (!r.ok || r.ef === null || !(r.otherKg > 0)) { return; }
      var g = groups[r.id], item = { id: r.id, label: r.tr, t: r.otherKg / 1000 };
      if (g === 'electricity') { o.elecKg += r.otherKg; o.rows.elec.push(item); }
      else if (g === 'district') { o.districtKg += r.otherKg; o.rows.district.push(item); }
      else if (g === 'mobile' || r.stationary === false) { o.mobileKg += r.otherKg; o.rows.mobile.push(item); }
      else { o.stationaryKg += r.otherKg; o.rows.stationary.push(item); }
    });
    var up = res.breakdown ? n0(res.breakdown.upliftTco2e) : 0;
    var d1 = refMode === 'default1pct', d2 = mobMode === 'default1pct';
    if (d1 && d2) { o.refUpliftT = up / 2; o.mobUpliftT = up / 2; }
    else if (d1) { o.refUpliftT = up; }
    else if (d2) { o.mobUpliftT = up; }
    o.refT = res.breakdown ? n0(res.breakdown.refrigerantTco2e) : 0;
    o.creditT = res.market ? n0(res.market.creditTco2e) : 0;
    return o;
  }

  // ------------------------------------------------------------------ kaçak gazlar
  /** Cihaz satırının yıllık kaçağı (kg): dolum biliniyorsa dolum, yoksa adet × şarj × IPCC oranı */
  function deviceLeak(d) {
    var X = D(), eq = X.equipment[d.kind];
    if (pos(d.topupKg)) { return { kg: d.topupKg, method: 'topup', rate: null }; }
    if (eq && pos(d.chargeKg)) {
      var cnt = pos(d.count) ? d.count : 1;
      return { kg: cnt * d.chargeKg * eq.rate, method: 'estimate', rate: eq.rate, chargeKg: cnt * d.chargeKg };
    }
    return { kg: 0, method: null, rate: eq ? eq.rate : null };
  }
  /** Envanter modunda HCMI'ye gidecek miktarlar: { hcmiRfId: kg } (HCMI listesinde olmayan gazlar hariç) */
  function hcmiRefrigerantKg(inv) {
    var X = D(), out = {};
    ((inv && inv.devices) || []).forEach(function (d) {
      var g = X.gas[d.gas]; if (!g || !g.hcmi) { return; }
      var k = deviceLeak(d).kg;
      if (k > 0) { out[g.hcmi] = (out[g.hcmi] || 0) + k; }
    });
    return out;
  }

  // ------------------------------------------------------------------ taşıma ve seyahat
  function freightEf(row, kind) {
    var F = D().FREIGHT.ef, up = D().FREIGHT.coldUplift, fuel = row.fuel === 'petrol' || row.fuel === 'diesel' ? row.fuel : 'unknown';
    var v = row.vehicle, cold = !!row.cold;
    if (v === 'reefer' || (v === 'truck' && cold)) { return F.reefer[kind]; }
    if (v === 'truck') { return F.truck[kind]; }
    if (v === 'van') { return F.van[kind][fuel] * (cold ? up : 1); }
    return F.van[kind].unknown * (cold ? up : 1);                     // bilinmiyor: kamyonet (ihtiyatlı)
  }
  /** Tedarikçi satırı: yük biliniyorsa ton-km; bilinmiyorsa sefer başına gidiş-dönüş araç-km (tam sefer, ihtiyatlı) */
  function supplierRow(r) {
    var tons = pos(r.annualT) ? r.annualT : (pos(r.trips) && pos(r.loadT) ? r.trips * r.loadT : null);
    if (!pos(r.km)) { return { t: null, method: null, issue: (tons || pos(r.trips)) ? 'noKm' : null }; }
    if (tons) {
      var ef = freightEf(r, 'tkm');
      return { t: tons * r.km * ef / 1000, method: 'tkm', tkm: tons * r.km, tons: tons, ef: ef };
    }
    if (pos(r.trips)) {
      var efk = freightEf(r, 'km');
      return { t: r.trips * 2 * r.km * efk / 1000, method: 'trip', vkm: r.trips * 2 * r.km, ef: efk, issue: 'noLoad' };
    }
    return { t: null, method: null, issue: 'noTrips' };
  }
  function flightBand(km) {
    var F = D().TRAVEL.flight;
    return km < F.domesticMaxKm ? 'domestic' : (km <= F.shortMaxKm ? 'short' : 'long');
  }
  function travelRow(r) {
    var X = D(), k = X.travelKind[r.kind]; if (!k) { return { t: null }; }
    var legs = r.rt === false ? 1 : 2, n = pos(r.n) ? r.n : 1;
    if (k.mode === 'hotel') {
      if (!pos(r.nights)) { return { t: null, issue: 'noNights' }; }
      var hs = X.hotelStay[r.country] || X.hotelStay.XX;
      return { t: n * r.nights * hs.kg / 1000, ef: hs.kg, unit: 'oda-gece', qty: n * r.nights };
    }
    if (!pos(r.km)) { return { t: null, issue: 'noKm' }; }
    if (k.mode === 'flight') {
      var F = X.TRAVEL.flight, band = flightBand(r.km), ef = F[band][k.cls];
      var pkm = r.km * F.uplift * n * legs;
      return { t: pkm * ef / 1000, ef: ef, unit: 'yolcu-km', qty: pkm, band: band };
    }
    if (k.mode === 'car') { var vkm = r.km * legs; return { t: vkm * k.ef / 1000, ef: k.ef, unit: 'araç-km', qty: vkm }; }
    var p = r.km * n * legs;
    return { t: p * k.ef / 1000, ef: k.ef, unit: 'yolcu-km', qty: p };
  }

  // ------------------------------------------------------------------ gübre
  function fertRow(def, r) {
    var E = D().FERT_EF;
    if (!pos(r.kg)) { return { t: 0 }; }
    var nFrac = isNum(r.n) && r.n >= 0 && r.n <= 100 ? r.n / 100 : def.n;
    var perN = (E.ef1 + (def.org ? E.fracGasM : E.fracGasF) * E.ef4 + E.fracLeach * E.ef5) * E.n2oPerN;   // kg N2O / kg N
    var nKg = r.kg * nFrac, n2oKg = nKg * perN, ureaKg = r.kg * (def.urea || 0);
    var co2e = n2oKg * D().GWP.N2O + ureaKg * E.ureaCo2;
    return { t: co2e / 1000, nKg: nKg, n2oKg: n2oKg, ureaCo2Kg: ureaKg * E.ureaCo2, nPct: nFrac * 100 };
  }

  // ------------------------------------------------------------------ ana hesap
  /**
   * @param {object} p  { hotel: normalize edilmiş hotel, hcmi: HCMI.calculate sonucu (ya da null),
   *                      gridKgPerKwh: şebeke faktörü (elektrikli araç şarjı fatura dışındaysa) }
   */
  function compute(p) {
    var X = D(), h = p.hotel, inv = h.inv || {}, res = p.hcmi || null;
    var refMode = h.refrigerants ? h.refrigerants.mode : 'none';
    var H = hcmiParts(res, refMode, h.mobileFuels);
    var rate = spendRate(inv, h.year);
    var notes = [];
    var subs = {};
    X.CATEGORIES.forEach(function (c) { c.subs.forEach(function (s) { subs[s.id] = { id: s.id, tr: s.tr, t: 0, parts: [] }; }); });
    function part(sub, key, label, t, opt) {
      if (!(t > 1e-12)) { return; }
      var o = { key: key, label: label, t: t, hcmi: !!(opt && opt.hcmi), dq: (opt && opt.dq) || 'olcum', src: (opt && opt.src) || '' };
      subs[sub].parts.push(o); subs[sub].t += t;
    }

    // ---- 1.1 / 1.2 / 2.x: HCMI enerji satırları
    H.rows.stationary.forEach(function (r) { part('1.1', 'hcmi:' + r.id, r.label, r.t, { hcmi: true, src: 'HCMI v2.0' }); });
    H.rows.mobile.forEach(function (r) { part('1.2', 'hcmi:' + r.id, r.label, r.t, { hcmi: true, src: 'HCMI v2.0' }); });
    part('1.2', 'uplift-mob', 'HCMI tahmini (+%1, araç yakıtı bilinmiyor)', H.mobUpliftT, { hcmi: true, dq: 'tahmin', src: 'HCMI v2.0' });
    H.rows.elec.forEach(function (r) { part('2.1', 'hcmi:' + r.id, r.label, r.t, { hcmi: true, src: 'HCMI v2.0 / ETKB' }); });
    H.rows.district.forEach(function (r) { part('2.2', 'hcmi:' + r.id, r.label, r.t, { hcmi: true, src: 'HCMI v2.0' }); });
    part('4.5', 'hcmi:laundry', 'Dış çamaşırhane', H.laundryKg / 1000, { hcmi: true, src: 'HCMI v2.0' });

    // ---- HCMI'de olmayan yakıtlar
    var Fu = X.FUELS, f = inv.fuels || {}, fuelRows = [];
    function fuel(key, qty, def, sub) {
      if (!pos(qty)) { return; }
      var t = qty * def.ef / 1000;
      fuelRows.push({ key: key, qty: qty, unit: def.unit, ef: def.ef, t: t, sub: sub });
      part(sub, 'fuel:' + key, def.tr, t, { src: def.src });
    }
    fuel('lignite', f.ligniteKg, Fu.lignite, '1.1');
    fuel('coal', f.coalKg, Fu.coal, '1.1');
    fuel('autogas', f.autogasL, Fu.autogas, '1.2');
    fuel('cng', f.cngQty, f.cngUnit === 'kg' ? Fu.cngKg : Fu.cngM3, '1.2');
    var ev = null;
    if (pos(f.evKwh)) {
      ev = { kwh: f.evKwh, inBill: f.evInBill !== false, t: 0 };
      if (!ev.inBill) {
        if (isNum(p.gridKgPerKwh)) { ev.t = f.evKwh * p.gridKgPerKwh / 1000; part('2.1', 'ev', 'Elektrikli araç şarjı (fatura dışı)', ev.t, { src: 'ETKB' }); }
        else { notes.push({ code: 'evNoGrid', level: 'info' }); }
      }
    }

    // ---- 1.4 kaçak gazlar (AR5)
    var gasRows = [], refMethod = refMode;
    function gasAdd(id, kg, how, extra) {
      var g = X.gas[id]; if (!g || !pos(kg)) { return; }
      var t = kg * g.gwp / 1000, row = { gas: id, label: g.tr, kg: kg, gwp: g.gwp, t: t, hcmi: !!g.hcmi, how: how };
      if (extra) { Object.keys(extra).forEach(function (k) { row[k] = extra[k]; }); }
      gasRows.push(row);
    }
    if (refMode === 'manual') {
      ((h.refrigerants && h.refrigerants.items) || []).forEach(function (it) { gasAdd(it.rfId, it.kg, 'topup'); });
    } else if (refMode === 'inventory') {
      (inv.devices || []).forEach(function (d, i) {
        var L = deviceLeak(d);
        if (L.kg > 0) { gasAdd(d.gas, L.kg, L.method, { device: i, kind: d.kind, rate: L.rate, chargeKg: L.chargeKg || null }); }
      });
    }
    var byGas = {};
    gasRows.forEach(function (r) {
      var b = byGas[r.gas] || (byGas[r.gas] = { gas: r.gas, label: r.label, kg: 0, t: 0, gwp: r.gwp, hcmi: r.hcmi, est: false });
      b.kg += r.kg; b.t += r.t; if (r.how === 'estimate') { b.est = true; }
    });
    Object.keys(byGas).forEach(function (k) {
      var b = byGas[k];
      part('1.4', 'gas:' + k, 'Soğutucu gaz kaçağı (' + b.label + ')', b.t, { hcmi: b.hcmi, dq: b.est ? 'tahmin' : 'olcum', src: SRC_AR5() });
      if (!b.hcmi) { notes.push({ code: 'gasNotHcmi', level: 'info', gas: b.label }); }
    });
    part('1.4', 'uplift-ref', 'HCMI tahmini (+%1, soğutucu gaz bilinmiyor)', H.refUpliftT, { hcmi: true, dq: 'tahmin', src: 'HCMI v2.0' });
    if (pos(inv.co2ExtKg)) { part('1.4', 'co2ext', 'Yangın söndürücü CO₂ dolumu', inv.co2ExtKg / 1000, { src: 'GWP 1' }); }

    // ---- 1.6 gübre
    var fertRows = [], fr = inv.fert || {};
    X.FERT.forEach(function (def) {
      var r = fr[def.id]; if (!r || !pos(r.kg)) { return; }
      var c = fertRow(def, r);
      fertRows.push({ id: def.id, label: def.tr, kg: r.kg, nPct: c.nPct, nKg: c.nKg, n2oKg: c.n2oKg, ureaCo2Kg: c.ureaCo2Kg, t: c.t });
    });
    var fertT = fertRows.reduce(function (a, r) { return a + r.t; }, 0);
    part('1.6', 'fert', 'Gübre (N₂O ve üre CO₂)', fertT, { src: 'IPCC 2019' });

    // ---- 3.1 tedarikçi taşıması
    var supRows = (inv.suppliers || []).map(function (r, i) { var c = supplierRow(r); c.i = i; return c; });
    var supT = 0, supTkm = 0, supTrip = 0;
    supRows.forEach(function (c) { if (isNum(c.t)) { supT += c.t; if (c.method === 'tkm') { supTkm += c.t; } else { supTrip += c.t; } } });
    part('3.1', 'sup:tkm', 'Tedarikçi teslimatları (ton-km)', supTkm, { src: 'DESNZ 2025' });
    part('3.1', 'sup:trip', 'Tedarikçi teslimatları (yük bilinmiyor, tam sefer)', supTrip, { dq: 'tahmin', src: 'DESNZ 2025' });
    var noLoad = supRows.filter(function (c) { return c.issue === 'noLoad'; }).length;
    var noKm = supRows.filter(function (c) { return c.issue === 'noKm'; }).length;
    if (noLoad) { notes.push({ code: 'supNoLoad', level: 'warning', n: noLoad }); }
    if (noKm) { notes.push({ code: 'supNoKm', level: 'warning', n: noKm }); }

    // ---- 3.5 iş seyahatleri
    var trRows = (inv.travel || []).map(function (r, i) { var c = travelRow(r); c.i = i; c.kind = r.kind; return c; });
    var trByMode = { flight: 0, road: 0, other: 0, hotel: 0 };
    trRows.forEach(function (c) {
      if (!isNum(c.t)) { return; }
      var k = X.travelKind[c.kind], m = k.mode === 'flight' ? 'flight' : (k.mode === 'hotel' ? 'hotel' : (k.mode === 'car' || c.kind === 'bus' ? 'road' : 'other'));
      trByMode[m] += c.t;
    });
    part('3.5', 'tr:flight', 'İş seyahati: uçuşlar', trByMode.flight, { src: 'DESNZ 2025' });
    part('3.5', 'tr:road', 'İş seyahati: karayolu', trByMode.road, { src: 'DESNZ 2025' });
    part('3.5', 'tr:other', 'İş seyahati: tren ve feribot', trByMode.other, { src: 'DESNZ 2025' });
    part('3.5', 'tr:hotel', 'İş seyahati: konaklama', trByMode.hotel, { src: 'DESNZ 2025' });
    var trIssue = trRows.filter(function (c) { return c.issue; }).length;
    if (trIssue) { notes.push({ code: 'travelIncomplete', level: 'warning', n: trIssue }); }

    // ---- 4.1 / 4.2 / 4.5 harcama bazlı
    function spendList(list, store, sub, label) {
      var rows = [], tot = 0, st = store || {};
      list.forEach(function (def) {
        var v = st[def.id]; if (!pos(v)) { return; }
        var t = def.unit === 'm3' ? v * def.ef / 1000 : spendT(v, def.ef, rate);
        rows.push({ id: def.id, label: def.tr, value: v, unit: def.unit === 'm3' ? 'm³' : 'TL', naics: def.naics || null, ef: def.ef, t: t });
        if (def.unit === 'm3') { part(sub, 'spend:' + def.id, def.tr, t, { src: def.src }); }
        else { tot += t; }
      });
      part(sub, 'spend:' + sub, label, tot, { dq: 'harcama', src: 'EPA SEF v1.2' });
      return rows;
    }
    var goodsRows = spendList(X.GOODS, inv.goods, '4.1', 'Satın alınan malzemeler (harcama bazlı)');
    var capRows = spendList(X.CAPITAL, inv.capital, '4.2', 'Demirbaş ve sermaye alımları (harcama bazlı)');
    var svcRows = spendList(X.SERVICES, inv.services, '4.5', 'Hizmet alımları (harcama bazlı)');
    var renov = capRows.filter(function (r) { return r.id === 'G99'; })[0] || null;
    if (renov) { notes.push({ code: 'renovation', level: 'info', t: renov.t }); }
    var anySpend = goodsRows.some(function (r) { return r.unit === 'TL'; }) || capRows.length || svcRows.length;
    if (anySpend && !rate.custom && (!rate.yearGiven || !rate.exact)) { notes.push({ code: 'rateYear', level: 'info', year: rate.yearUsed }); }

    // ---- su (4.1) ve atık / atık su (4.3)
    var W = X.WATER, waterM3 = n0(h.extras && h.extras.waterM3);
    var waterT = waterM3 * W.supplyKgPerM3 / 1000;
    part('4.1', 'water', 'Su temini', waterT, { src: 'DESNZ 2025' });
    var wwGiven = pos(inv.wastewaterM3), wwM3 = wwGiven ? inv.wastewaterM3 : waterM3 * W.wastewaterShare;
    var wwT = wwM3 * W.treatmentKgPerM3 / 1000;
    part('4.3', 'wastewater', wwGiven ? 'Atık su arıtma' : 'Atık su arıtma (suyun %80\'i varsayıldı)', wwT, { dq: wwGiven ? 'olcum' : 'tahmin', src: 'DESNZ 2025' });
    var wasteRows = [], wasteT = 0, WS = inv.waste || {};
    X.WASTE.forEach(function (w) {
      var r = WS[w.id]; if (!r || !pos(r.kg)) { return; }
      var m = wasteMethodOf(w.id, r.method), ef = X.WASTE_MAT[w.mat][m.cls], t = r.kg / 1000 * ef / 1000;
      wasteRows.push({ id: w.id, ewc: w.ewc, label: w.tr, kg: r.kg, method: m.id, cls: m.cls, ef: ef, t: t, defaulted: !X.wasteMethod[r.method] });
      wasteT += t;
    });
    part('4.3', 'waste', 'Atıklar (atık koduna ve bertaraf yöntemine göre)', wasteT, { src: 'DESNZ 2025' });

    // ---- kategoriler ve toplamlar
    var cats = X.CATEGORIES.map(function (c) {
      var ss = c.subs.map(function (s) { return subs[s.id]; });
      return { id: c.id, tr: c.tr, t: ss.reduce(function (a, s) { return a + s.t; }, 0), subs: ss };
    });
    var total = cats.reduce(function (a, c) { return a + c.t; }, 0);
    var hcmiCovered = 0, extra = 0;
    Object.keys(subs).forEach(function (k) { subs[k].parts.forEach(function (pt) { if (pt.hcmi) { hcmiCovered += pt.t; } else { extra += pt.t; } }); });
    var spendTot = 0, estTot = 0;
    Object.keys(subs).forEach(function (k) { subs[k].parts.forEach(function (pt) { if (pt.dq === 'harcama') { spendTot += pt.t; } else if (pt.dq === 'tahmin') { estTot += pt.t; } }); });
    var credit = n0(H.creditT);

    return {
      cats: cats, subs: subs, total: total,
      totalMarket: Math.max(total - credit, 0), recCreditT: credit,
      hcmiCoveredT: hcmiCovered, extraT: extra,
      shares: { spend: total > 0 ? spendTot / total : 0, estimate: total > 0 ? estTot / total : 0 },
      rate: rate,
      detail: {
        fuels: fuelRows, ev: ev, gases: gasRows, gasByType: Object.keys(byGas).map(function (k) { return byGas[k]; }),
        refMethod: refMethod, co2ExtKg: pos(inv.co2ExtKg) ? inv.co2ExtKg : 0,
        fert: fertRows, suppliers: supRows, travel: trRows,
        goods: goodsRows, capital: capRows, services: svcRows, renovation: renov,
        water: { m3: waterM3, t: waterT }, wastewater: { m3: wwM3, given: wwGiven, t: wwT },
        waste: wasteRows, wasteSplit: wasteSplit(inv)
      },
      sections: {
        fuels: sum(fuelRows) + (ev ? ev.t : 0), fugitive: subs['1.4'].t - H.refUpliftT, fert: fertT, suppliers: supT,
        travel: trRows.reduce(function (a, c) { return a + n0(c.t); }, 0),
        goods: sum(goodsRows), capital: sum(capRows), services: sum(svcRows), waste: wasteT + wwT, water: waterT
      },
      any: extra > 1e-12 || fuelRows.length > 0 || gasRows.length > 0,
      notes: notes
    };
  }
  function sum(rows) { return rows.reduce(function (a, r) { return a + n0(r.t); }, 0); }
  function SRC_AR5() { return 'AR5 GWP'; }

  /* ÇIKTI (compute)
     cats[]        { id:'1'..'4', tr, t, subs:[{ id:'1.1', tr, t, parts:[{ key, label, t, hcmi, dq, src }] }] }
     subs          alt kategori sözlüğü (id → yukarıdaki nesne)
     total         kurumsal envanter, tCO2e (elektrik konum bazlı, AR5)
     totalMarket   YEK-G / I-REC mahsubu sonrası; recCreditT mahsup miktarı
     hcmiCoveredT  HCMI satırlarından gelen kısım; extraT HCMI'nin kapsamadığı kalemler
     shares        harcama bazlı ve tahmini kalemlerin toplamdaki payı (veri kalitesi)
     rate          harcama kalemleri için kur ve enflasyon katsayısı (spendRate)
     detail        satır satır dökümler (rapor ve ekrandaki alt toplamlar)
     sections      formdaki bölümlerin alt toplamları
     notes[]       { code, level, ... } — compute.js metne çevirir
     dq: 'olcum' faturadan/ölçümden · 'tahmin' varsayımlı · 'harcama' harcama bazlı (EEIO) */

  root.ISO_INV = {
    compute: compute, spendRate: spendRate, wasteSplit: wasteSplit, wasteMethodOf: wasteMethodOf,
    deviceLeak: deviceLeak, hcmiRefrigerantKg: hcmiRefrigerantKg,
    supplierRow: supplierRow, travelRow: travelRow, fertRow: fertRow, flightBand: flightBand, freightEf: freightEf
  };
})(typeof globalThis !== 'undefined' ? globalThis : self);
