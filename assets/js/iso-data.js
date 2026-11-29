/* =========================================================================
   ISO 14064-1 KURUMSAL ENVANTER — FAKTÖR VE LİSTE VERİSİ  (assets/js/iso-data.js)
   -------------------------------------------------------------------------
   Otelin kurumsal karbon envanteri (ISO 14064-1:2018, Kategori 1–4) için HCMI'nin
   kapsamadığı kalemlerin faktörleri ve ekrandaki listeler. Listeler, karbon uzmanının
   "ISO 14064 Karbon Ayak İzi – Veri Talep Formu (Konaklama Tesisleri)" Excel'indeki
   sayfalarla AYNI kod ve sıradadır (B2, C, D, E1, E2, F, G, H, I). Formda olmayan ama
   otellerde sık görülen birkaç kalem "X" kodlu ek satır olarak sona eklendi.

   Kaynaklar (her faktörün yanında kısaltmasıyla yazılıdır):
     DESNZ  UK Government GHG Conversion Factors for Company Reporting 2025 (flat file), AR5 GWP
            https://assets.publishing.service.gov.uk/media/6846b6ea57f3515d9611f0dd/ghg-conversion-factors-2025-flat-format.xlsx
     EPA    US EPA Supply Chain GHG Emission Factors v1.2 (2017 NAICS-6), kg CO2e / 2021 USD,
            alıcı fiyatı, marjlar DAHİL ("with margins") — https://doi.org/10.23719/1529805
     IPCC6  2006 IPCC Guidelines, Cilt 3 Bölüm 7 Tablo 7.9 (soğutma/iklimlendirme işletme kaçağı)
            ve Cilt 2 (linyit: NCV ve emisyon faktörleri)
     IPCC19 2019 Refinement to the 2006 IPCC Guidelines, Cilt 4 Bölüm 11 (gübre N2O, üre CO2)
     TCMB   TCMB gösterge USD alış-satış kurlarının yıllık ortalaması (orta değer)
     BLS    ABD Çalışma İstatistikleri Bürosu, CPI-U yıllık ortalama (1982-84=100)
     FANTIN Fantin vd. (2014), Science of the Total Environment 476–477, 228–241:
            şişelenmiş su için uyumlaştırılmış ortalama 16,2 kgCO2e / 100 L

   Bu dosya yalnız veridir; hesap assets/js/iso-inventory.js içindedir.
   Her öğede tr (Türkçe ad) ve en (İngilizce ad) vardır; İngilizce ekran sözlüğü bu
   adları i18nPairs() ile buradan alır (assets/js/turizm/i18n-en.js).
   Dışa: globalThis.ISO_DATA
   ========================================================================= */
(function (root) {
  'use strict';

  var SRC = {
    DESNZ: 'DESNZ 2025', EPA: 'EPA SEF v1.2', IPCC6: 'IPCC 2006', IPCC19: 'IPCC 2019', FANTIN: 'Fantin vd. 2014',
    AR5: 'IPCC AR5 (DESNZ 2025 listesi)', AR5MIX: 'IPCC AR5 bileşen GWP\'leriyle'
  };

  // ------------------------------------------------------------------ GWP (AR5, 100 yıl)
  var GWP = { CO2: 1, CH4: 28, N2O: 265 };

  // Soğutucu ve diğer kaçak gazlar. hcmi: HCMI v2.0 listesindeki kimlik (HCMI hesabına da girer);
  // null ise gaz HCMI listesinde yoktur ve YALNIZ kurumsal envantere girer.
  // gwp: AR5 (DESNZ 2025 "Refrigerant & other"; HCFC içeren karışımlarda Kyoto + Montreal payı toplamı)
  var GASES = [
    { id: 'rf04', hcmi: 'rf04', tr: 'R-410A', en: 'R-410A', gwp: 1924 },
    { id: 'rf06', hcmi: 'rf06', tr: 'R-32 (HFC-32)', en: 'R-32 (HFC-32)', gwp: 677 },
    { id: 'rf02', hcmi: 'rf02', tr: 'R-134a', en: 'R-134a', gwp: 1300 },
    { id: 'rf03', hcmi: 'rf03', tr: 'R-404A', en: 'R-404A', gwp: 3943 },
    { id: 'rf24', hcmi: 'rf24', tr: 'R-407C', en: 'R-407C', gwp: 1624 },
    { id: 'rf01', hcmi: 'rf01', tr: 'R-22 (HCFC-22)', en: 'R-22 (HCFC-22)', gwp: 1760 },
    { id: 'rf37', hcmi: 'rf37', tr: 'R-290 (propan)', en: 'R-290 (propane)', gwp: 0.06 },
    { id: 'rf38', hcmi: 'rf38', tr: 'R-600a (izobütan)', en: 'R-600a (isobutane)', gwp: 3 },
    { id: 'rf27', hcmi: 'rf27', tr: 'R-507A', en: 'R-507A', gwp: 3985 },
    { id: 'rf23', hcmi: 'rf23', tr: 'R-407A', en: 'R-407A', gwp: 1923 },
    { id: 'rf25', hcmi: 'rf25', tr: 'R-407F', en: 'R-407F', gwp: 1674 },
    { id: 'rf26', hcmi: 'rf26', tr: 'R-408A', en: 'R-408A', gwp: 3257 },
    { id: 'rf29', hcmi: 'rf29', tr: 'R-403A', en: 'R-403A', gwp: 3100 },
    { id: 'rf39', hcmi: 'rf39', tr: 'R-406A', en: 'R-406A', gwp: 1780 },
    { id: 'rf40', hcmi: 'rf40', tr: 'R-409A', en: 'R-409A', gwp: 1485 },
    { id: 'rf41', hcmi: 'rf41', tr: 'R-502', en: 'R-502', gwp: 4786 },
    { id: 'rf28', hcmi: 'rf28', tr: 'R-508B', en: 'R-508B', gwp: 11698 },
    { id: 'rf05', hcmi: 'rf05', tr: 'HFC-23', en: 'HFC-23', gwp: 12400 },
    { id: 'rf07', hcmi: 'rf07', tr: 'HFC-41', en: 'HFC-41', gwp: 116 },
    { id: 'rf08', hcmi: 'rf08', tr: 'HFC-125', en: 'HFC-125', gwp: 3170 },
    { id: 'rf09', hcmi: 'rf09', tr: 'HFC-134', en: 'HFC-134', gwp: 1120 },
    { id: 'rf10', hcmi: 'rf10', tr: 'HFC-143', en: 'HFC-143', gwp: 328 },
    { id: 'rf11', hcmi: 'rf11', tr: 'HFC-143a', en: 'HFC-143a', gwp: 4800 },
    { id: 'rf12', hcmi: 'rf12', tr: 'HFC-152a', en: 'HFC-152a', gwp: 138 },
    { id: 'rf13', hcmi: 'rf13', tr: 'HFC-227ea', en: 'HFC-227ea', gwp: 3350 },
    { id: 'rf14', hcmi: 'rf14', tr: 'HFC-236fa', en: 'HFC-236fa', gwp: 8060 },
    { id: 'rf15', hcmi: 'rf15', tr: 'HFC-245fa', en: 'HFC-245fa', gwp: 858 },
    { id: 'rf16', hcmi: 'rf16', tr: 'HFC-43-10mee', en: 'HFC-43-10mee', gwp: 1650 },
    { id: 'rf17', hcmi: 'rf17', tr: 'HFC-152', en: 'HFC-152', gwp: 16 },
    { id: 'rf18', hcmi: 'rf18', tr: 'HFC-161', en: 'HFC-161', gwp: 4 },
    { id: 'rf19', hcmi: 'rf19', tr: 'HFC-236cb', en: 'HFC-236cb', gwp: 1210 },
    { id: 'rf20', hcmi: 'rf20', tr: 'HFC-236ea', en: 'HFC-236ea', gwp: 1330 },
    { id: 'rf21', hcmi: 'rf21', tr: 'HFC-245ca', en: 'HFC-245ca', gwp: 716 },
    { id: 'rf22', hcmi: 'rf22', tr: 'HFC-365mfc', en: 'HFC-365mfc', gwp: 804 },
    { id: 'rf30', hcmi: 'rf30', tr: 'HCFC-123', en: 'HCFC-123', gwp: 79 },
    { id: 'rf31', hcmi: 'rf31', tr: 'HCFC-124', en: 'HCFC-124', gwp: 527 },
    { id: 'rf32', hcmi: 'rf32', tr: 'HCFC-141b', en: 'HCFC-141b', gwp: 782 },
    { id: 'rf33', hcmi: 'rf33', tr: 'HCFC-142b', en: 'HCFC-142b', gwp: 1980 },
    { id: 'rf34', hcmi: 'rf34', tr: 'HCFC-225ca', en: 'HCFC-225ca', gwp: 127 },
    { id: 'rf35', hcmi: 'rf35', tr: 'HCFC-225cb', en: 'HCFC-225cb', gwp: 525 },
    { id: 'rf36', hcmi: 'rf36', tr: 'HCFC-21', en: 'HCFC-21', gwp: 148 },
    // HCMI listesinde olmayanlar (yalnız kurumsal envanter)
    { id: 'x452a', hcmi: null, tr: 'R-452A', en: 'R-452A', gwp: 1945, src: SRC.AR5MIX },
    { id: 'x448a', hcmi: null, tr: 'R-448A', en: 'R-448A', gwp: 1273, src: SRC.AR5MIX },
    { id: 'x449a', hcmi: null, tr: 'R-449A', en: 'R-449A', gwp: 1282, src: SRC.AR5MIX },
    { id: 'x513a', hcmi: null, tr: 'R-513A', en: 'R-513A', gwp: 573, src: SRC.AR5MIX },
    { id: 'x454b', hcmi: null, tr: 'R-454B', en: 'R-454B', gwp: 467, src: SRC.AR5MIX },
    { id: 'x417a', hcmi: null, tr: 'R-417A', en: 'R-417A', gwp: 2127 },
    { id: 'x422a', hcmi: null, tr: 'R-422A', en: 'R-422A', gwp: 2847 },
    { id: 'x422d', hcmi: null, tr: 'R-422D', en: 'R-422D', gwp: 2473 },
    { id: 'x427a', hcmi: null, tr: 'R-427A', en: 'R-427A', gwp: 2024 },
    { id: 'x438a', hcmi: null, tr: 'R-438A', en: 'R-438A', gwp: 2059 },
    { id: 'x442a', hcmi: null, tr: 'R-442A', en: 'R-442A', gwp: 1754 },
    { id: 'x1234yf', hcmi: null, tr: 'R-1234yf', en: 'R-1234yf', gwp: 1 },
    { id: 'x1234ze', hcmi: null, tr: 'R-1234ze', en: 'R-1234ze', gwp: 1 },
    { id: 'x600', hcmi: null, tr: 'R-600 (bütan)', en: 'R-600 (butane)', gwp: 0.006 },
    { id: 'x744', hcmi: null, tr: 'R-744 (CO₂ soğutucu)', en: 'R-744 (CO₂ refrigerant)', gwp: 1 },
    { id: 'x717', hcmi: null, tr: 'R-717 (amonyak)', en: 'R-717 (ammonia)', gwp: 0 },
    { id: 'xsf6', hcmi: null, tr: 'SF₆ (kükürt heksaflorür, OG hücreleri)', en: 'SF₆ (sulphur hexafluoride, MV switchgear)', gwp: 23500 },
    { id: 'xn2o', hcmi: null, tr: 'N₂O (diazot monoksit, krema sifonu)', en: 'N₂O (nitrous oxide, cream chargers)', gwp: 265 },
    { id: 'xch4', hcmi: null, tr: 'CH₄ (metan)', en: 'CH₄ (methane)', gwp: 28 }
  ];

  // Soğutucu cihaz türleri ve yıllık işletme kaçağı (kurulu şarjın yüzdesi).
  // IPCC 2006 Cilt 3 Tablo 7.9 aralıklarının orta değeri; dolum miktarı bilinmeyen cihazlar için tarama tahmini.
  var EQUIPMENT = [
    { id: 'split', tr: 'Split / multi split klima', en: 'Split / multi-split air conditioner', rate: 0.055, range: '%1–10' },
    { id: 'vrf', tr: 'VRF / VRV klima sistemi', en: 'VRF / VRV air-conditioning system', rate: 0.055, range: '%1–10' },
    { id: 'packaged', tr: 'Paket klima, rooftop, DX bataryalı taze hava', en: 'Packaged or rooftop unit, DX fresh-air unit', rate: 0.055, range: '%1–10' },
    { id: 'heatpump', tr: 'Isı pompası', en: 'Heat pump', rate: 0.055, range: '%1–10' },
    { id: 'chiller', tr: 'Chiller (soğutma grubu)', en: 'Chiller', rate: 0.085, range: '%2–15' },
    { id: 'coldroom', tr: 'Soğuk oda, şok dondurucu (ayrık kondenser)', en: 'Cold room or blast freezer (remote condensing unit)', rate: 0.225, range: '%10–35' },
    { id: 'standalone', tr: 'Ticari dolap: şişe soğutucu, teşhir dolabı, buz makinesi', en: 'Stand-alone commercial unit: bottle cooler, display case, ice machine', rate: 0.08, range: '%1–15' },
    { id: 'domestic', tr: 'Ev tipi buzdolabı, minibar', en: 'Domestic refrigerator, minibar', rate: 0.003, range: '%0,1–0,5' },
    { id: 'vehicle', tr: 'Araç kliması', en: 'Vehicle air conditioning', rate: 0.15, range: '%10–20' },
    { id: 'transport', tr: 'Frigorifik araç veya konteyner', en: 'Refrigerated vehicle or container', rate: 0.325, range: '%15–50' }
  ];

  // ------------------------------------------------------------------ HCMI'de olmayan yakıtlar (B, B2)
  // kg CO2e / birim. Dizel ve benzin araç yakıtı HCMI enerji tablosundadır (Araç motorini / benzini).
  var FUELS = {
    lignite: { tr: 'Linyit', en: 'Lignite', unit: 'kg', ef: 1.20996, cat: '1.1', src: SRC.IPCC6,
               note: 'NCV 11,9 GJ/t; CO₂ 101.000, CH₄ 10, N₂O 1,5 kg/TJ (ticari/kurumsal yanma)' },
    coal: { tr: 'İthal kömür', en: 'Imported coal', unit: 'kg', ef: 2.39529, cat: '1.1', src: SRC.DESNZ, note: 'Coal (industrial)' },
    autogas: { tr: 'Otogaz (LPG, araç)', en: 'Autogas (LPG, vehicles)', unit: 'L', ef: 1.55713, cat: '1.2', src: SRC.DESNZ, note: 'LPG, litre' },
    cngM3: { tr: 'CNG (araç)', en: 'CNG (vehicles)', unit: 'm³', ef: 2.06672, cat: '1.2', src: SRC.DESNZ, note: 'Natural gas, m³ (standart)' },
    cngKg: { tr: 'CNG (araç)', en: 'CNG (vehicles)', unit: 'kg', ef: 2.57546, cat: '1.2', src: SRC.DESNZ, note: 'CNG, tonne' }
  };

  // ------------------------------------------------------------------ gübre (D) — doğrudan N2O ve üre CO2
  // n: azot oranı (kütlece), urea: ürünün kütlece üre oranı (CO2 salımı için), org: organik gübre
  var FERT = [
    { id: 'D01', tr: 'Amonyum sülfat (şeker gübre)', en: 'Ammonium sulphate', n: 0.21 },
    { id: 'D02', tr: 'Easy Starter 18-24-5 ME', en: 'Easy Starter 18-24-5 ME', n: 0.18 },
    { id: 'D03', tr: 'Enforce 20-5-8 + MgO + SO3 + ME', en: 'Enforce 20-5-8 + MgO + SO3 + ME', n: 0.20 },
    { id: 'D04', tr: 'Sıvı / karışım azotlu gübre', en: 'Liquid / compound nitrogen fertiliser', n: 0.15, ask: true },
    { id: 'D05', tr: 'Amonyum nitrat', en: 'Ammonium nitrate', n: 0.33 },
    { id: 'D06', tr: 'Fertiflow 20-20-20', en: 'Fertiflow 20-20-20', n: 0.20 },
    { id: 'D07', tr: 'DAP (18-46-0)', en: 'DAP (18-46-0)', n: 0.18 },
    { id: 'D08', tr: 'Floranid Twin Permanent', en: 'Floranid Twin Permanent', n: 0.16 },
    { id: 'D09', tr: 'Üre', en: 'Urea', n: 0.46, urea: 1 },
    { id: 'D10', tr: 'Biosol (organik)', en: 'Biosol (organic)', n: 0.06, org: true },
    { id: 'D11', tr: 'Amonyum klorür', en: 'Ammonium chloride', n: 0.26 },
    { id: 'D12', tr: 'Kalsiyum amonyum nitrat (CAN)', en: 'Calcium ammonium nitrate (CAN)', n: 0.27 },
    { id: 'D13', tr: 'Kalsiyum nitrat', en: 'Calcium nitrate', n: 0.155 },
    { id: 'D14', tr: 'Monoamonyum fosfat (MAP)', en: 'Monoammonium phosphate (MAP)', n: 0.11 },
    { id: 'D15', tr: 'Sodyum nitrat', en: 'Sodium nitrate', n: 0.16 },
    { id: 'D16', tr: 'Organik gübre (ortalama)', en: 'Organic fertiliser (average)', n: 0.03, org: true },
    { id: 'D17', tr: 'Diamonyum fosfat (DAP alternatif)', en: 'Diammonium phosphate (DAP alternative)', n: 0.18 },
    { id: 'D18', tr: 'Potasyum nitrat', en: 'Potassium nitrate', n: 0.13 },
    { id: 'D19', tr: 'Üre amonyum nitrat çözeltisi (UAN)', en: 'Urea ammonium nitrate solution (UAN)', n: 0.30, urea: 0.33 }
  ];
  // IPCC 2019 Refinement Cilt 4 Bölüm 11, Tier 1: doğrudan EF1 (birleşik) + dolaylı (uçma ve yıkanma)
  var FERT_EF = {
    ef1: 0.010, fracGasF: 0.11, fracGasM: 0.21, ef4: 0.010, fracLeach: 0.24, ef5: 0.011,
    n2oPerN: 44 / 28, ureaCo2: 0.20 * 44 / 12
  };

  // ------------------------------------------------------------------ tedarikçi taşıması (E1) — DESNZ 2025
  // tkm: kgCO2e / ton-km (ortalama doluluk), km: kgCO2e / araç-km (ortalama doluluk)
  var FREIGHT = {
    vehicles: [
      { id: 'van', tr: 'Kamyonet', en: 'Van' },
      { id: 'truck', tr: 'Kamyon', en: 'Truck' },
      { id: 'reefer', tr: 'Soğutmalı kamyon', en: 'Refrigerated truck' },
      { id: 'unknown', tr: 'Bilinmiyor', en: 'Unknown' }
    ],
    fuels: [
      { id: 'diesel', tr: 'Dizel', en: 'Diesel' },
      { id: 'petrol', tr: 'Benzin', en: 'Petrol' },
      { id: 'unknown', tr: 'Bilinmiyor', en: 'Unknown' }
    ],
    ef: {
      van: { tkm: { diesel: 0.6313, petrol: 0.85537, unknown: 0.63823 }, km: { diesel: 0.25561, petrol: 0.21335, unknown: 0.2543 } },
      truck: { tkm: 0.19748, km: 0.83751 },        // HGV (all diesel) — all rigids, average laden
      reefer: { tkm: 0.23514, km: 0.99739 }        // HGV refrigerated (all diesel) — all rigids, average laden
    },
    coldUplift: 0.23514 / 0.19748                  // soğuk zincirli kamyonet: soğutmalı / normal kamyon oranı
  };

  // ------------------------------------------------------------------ iş seyahati (E2) — DESNZ 2025
  var TRAVEL = {
    kinds: [
      { id: 'fl', tr: 'Uçuş (sınıf bilinmiyor)', en: 'Flight (class unknown)', mode: 'flight', cls: 'avg' },
      { id: 'fl_eco', tr: 'Uçuş – ekonomi', en: 'Flight – economy', mode: 'flight', cls: 'eco' },
      { id: 'fl_prem', tr: 'Uçuş – premium ekonomi', en: 'Flight – premium economy', mode: 'flight', cls: 'prem' },
      { id: 'fl_bus', tr: 'Uçuş – business', en: 'Flight – business', mode: 'flight', cls: 'bus' },
      { id: 'fl_first', tr: 'Uçuş – first', en: 'Flight – first', mode: 'flight', cls: 'first' },
      { id: 'car_petrol', tr: 'Karayolu – benzinli araç', en: 'Road – petrol car', mode: 'car', ef: 0.16272 },
      { id: 'car_diesel', tr: 'Karayolu – dizel araç', en: 'Road – diesel car', mode: 'car', ef: 0.17304 },
      { id: 'car_hybrid', tr: 'Karayolu – hibrit araç', en: 'Road – hybrid car', mode: 'car', ef: 0.12825 },
      { id: 'taxi', tr: 'Karayolu – taksi', en: 'Road – taxi', mode: 'car', ef: 0.20806 },
      { id: 'bus', tr: 'Karayolu – şehirlerarası otobüs', en: 'Road – coach', mode: 'pkm', ef: 0.02776 },
      { id: 'rail', tr: 'Demiryolu – tren', en: 'Rail – train', mode: 'pkm', ef: 0.03546 },
      { id: 'ferry', tr: 'Deniz yolu – feribot', en: 'Sea – ferry', mode: 'pkm', ef: 0.1127 },
      { id: 'hotel', tr: 'Konaklama', en: 'Hotel stay', mode: 'hotel' }
    ],
    // kgCO2e / yolcu-km, ışınımsal etki (RF) dahil. Mesafe sınıfı: <500 km iç hat, 500–3.700 km kısa, >3.700 km uzun
    flight: {
      domestic: { avg: 0.22928, eco: 0.22928, prem: 0.22928, bus: 0.22928, first: 0.22928 },
      short: { avg: 0.12786, eco: 0.12576, prem: 0.12576, bus: 0.18863, first: 0.18863 },
      long: { avg: 0.15282, eco: 0.11704, prem: 0.18726, bus: 0.3394, first: 0.46814 },
      domesticMaxKm: 500, shortMaxKm: 3700,
      uplift: 1.08                                  // büyük daire mesafesine %8 (DESNZ önerisi)
    }
  };
  // Konaklama: kgCO2e / oda-gece (DESNZ 2025 "Hotel stay"); listede olmayan ülke için listedekilerin ortancası
  var HOTEL_STAY = [
    { id: 'TR', tr: 'Türkiye', en: 'Türkiye', kg: 32.1 }, { id: 'DE', tr: 'Almanya', en: 'Germany', kg: 13.2 },
    { id: 'GB', tr: 'Birleşik Krallık', en: 'United Kingdom', kg: 10.4 }, { id: 'GB-LON', tr: 'Londra', en: 'London', kg: 11.5 },
    { id: 'NL', tr: 'Hollanda', en: 'Netherlands', kg: 14.8 }, { id: 'BE', tr: 'Belçika', en: 'Belgium', kg: 12.2 },
    { id: 'FR', tr: 'Fransa', en: 'France', kg: 6.7 }, { id: 'ES', tr: 'İspanya', en: 'Spain', kg: 7.0 },
    { id: 'IT', tr: 'İtalya', en: 'Italy', kg: 14.3 }, { id: 'PT', tr: 'Portekiz', en: 'Portugal', kg: 19.0 },
    { id: 'CH', tr: 'İsviçre', en: 'Switzerland', kg: 6.6 }, { id: 'RU', tr: 'Rusya', en: 'Russia', kg: 24.2 },
    { id: 'AE', tr: 'Birleşik Arap Emirlikleri', en: 'United Arab Emirates', kg: 63.8 }, { id: 'SA', tr: 'Suudi Arabistan', en: 'Saudi Arabia', kg: 106.4 },
    { id: 'QA', tr: 'Katar', en: 'Qatar', kg: 86.2 }, { id: 'OM', tr: 'Umman', en: 'Oman', kg: 90.3 },
    { id: 'JO', tr: 'Ürdün', en: 'Jordan', kg: 68.9 }, { id: 'EG', tr: 'Mısır', en: 'Egypt', kg: 44.2 },
    { id: 'US', tr: 'ABD', en: 'United States', kg: 16.1 }, { id: 'CA', tr: 'Kanada', en: 'Canada', kg: 7.4 },
    { id: 'MX', tr: 'Meksika', en: 'Mexico', kg: 19.3 }, { id: 'BR', tr: 'Brezilya', en: 'Brazil', kg: 8.7 },
    { id: 'CL', tr: 'Şili', en: 'Chile', kg: 27.6 }, { id: 'CO', tr: 'Kolombiya', en: 'Colombia', kg: 14.7 },
    { id: 'CR', tr: 'Kosta Rika', en: 'Costa Rica', kg: 4.7 }, { id: 'CN', tr: 'Çin', en: 'China', kg: 53.5 },
    { id: 'HK', tr: 'Hong Kong', en: 'Hong Kong', kg: 51.5 }, { id: 'JP', tr: 'Japonya', en: 'Japan', kg: 39.0 },
    { id: 'KR', tr: 'Güney Kore', en: 'South Korea', kg: 55.8 }, { id: 'IN', tr: 'Hindistan', en: 'India', kg: 58.9 },
    { id: 'ID', tr: 'Endonezya', en: 'Indonesia', kg: 62.7 }, { id: 'MY', tr: 'Malezya', en: 'Malaysia', kg: 61.5 },
    { id: 'SG', tr: 'Singapur', en: 'Singapore', kg: 24.5 }, { id: 'TH', tr: 'Tayland', en: 'Thailand', kg: 43.4 },
    { id: 'VN', tr: 'Vietnam', en: 'Vietnam', kg: 38.5 }, { id: 'PH', tr: 'Filipinler', en: 'Philippines', kg: 54.3 },
    { id: 'MV', tr: 'Maldivler', en: 'Maldives', kg: 152.2 }, { id: 'AU', tr: 'Avustralya', en: 'Australia', kg: 35.0 },
    { id: 'ZA', tr: 'Güney Afrika', en: 'South Africa', kg: 51.4 },
    { id: 'XX', tr: 'Diğer ülke (ortanca)', en: 'Other country (median)', kg: 32.1 }
  ];

  // ------------------------------------------------------------------ harcama bazlı kalemler (F, G, I)
  // ef: kgCO2e / 2021 USD (EPA SEF v1.2, marjlar dahil). F02 ambalajlı su m³ ile girilir (kgCO2e/m³).
  function S(id, tr, en, naics, ef, extra) { var o = { id: id, tr: tr, en: en, naics: naics, ef: ef }; if (extra) { o.extra = true; } return o; }
  var GOODS = [
    { id: 'F02', tr: 'Ambalajlı su (damacana, pet)', en: 'Bottled water (carboys, PET)', unit: 'm3', ef: 162, src: SRC.FANTIN },
    S('F03', 'Alkollü içecekler (bira)', 'Alcoholic beverages (beer)', '312120', 0.377),
    S('F04', 'Alkollü içecekler (rakı, votka, viski, cin)', 'Alcoholic beverages (spirits)', '312140', 0.446),
    S('F05', 'Taze meyve', 'Fresh fruit', '111310', 0.5),
    S('F06', 'Süt ve süt ürünleri', 'Milk and dairy products', '311511', 1.039),
    S('F07', 'Kırmızı et', 'Red meat', '311611', 1.279),
    S('F08', 'Beyaz et', 'Poultry', '311615', 0.640),
    S('F09', 'Su ve deniz ürünleri', 'Fish and seafood', '311710', 0.376),
    S('F10', 'Pastane ürünleri', 'Bakery and pastry products', '311811', 0.314),
    S('F11', 'Taze sebze', 'Fresh vegetables', '111219', 0.588),
    S('F12', 'Donmuş sebze', 'Frozen vegetables', '311411', 0.718),
    S('F13', 'Alkollü içecekler (şarap)', 'Alcoholic beverages (wine)', '312130', 0.21),
    S('F14', 'Kuru gıda', 'Dry food', '311999', 0.603),
    S('F15', 'Şarküteri ürünleri', 'Charcuterie', '311612', 1.279),
    S('F16', 'Gazlı ve gazsız içecekler', 'Soft drinks', '312111', 0.378),
    S('F17', 'Kırtasiye ürünleri', 'Stationery', '322230', 0.418),
    S('F18', 'Dondurma', 'Ice cream', '311520', 0.637),
    S('F19', 'Kağıt ürünleri (peçete, tuvalet kağıdı)', 'Paper products (napkins, toilet paper)', '322291', 0.411),
    S('F20', 'Elektrik malzemeleri', 'Electrical supplies', '335931', 0.261),
    S('F21', 'Tesisat malzemeleri', 'Plumbing supplies', '332913', 0.193),
    S('F22', 'Kimyasallar (temizlik, bulaşık, çamaşır)', 'Chemicals (cleaning, dishwashing, laundry)', '325611', 0.405),
    S('F23', 'Hırdavat ürünleri', 'Hardware', '332510', 0.22),
    S('F24', 'Buklet ürünleri (şampuan, sabun, terlik)', 'Guest amenities (shampoo, soap, slippers)', '325620', 0.199),
    S('F25', 'Tekstil ürünleri (havlu, nevresim, üniforma)', 'Textiles (towels, bed linen, uniforms)', '314120', 0.22),
    S('F26', 'Animasyon ürünleri (oyuncak, sahne malzemesi)', 'Entertainment supplies (toys, stage materials)', '339930', 0.187),
    S('F27', 'Havuz kimyasalları', 'Pool chemicals', '325180', 1.117),
    S('F28', 'Ahşap ve mobilya malzemesi', 'Wood and furniture materials', '321113', 0.274),
    S('F29', 'F&B genel malzeme', 'General F&B supplies', '339999', 0.225)
  ];
  var CAPITAL = [
    S('G01', 'Pompalar (havuz, hidrofor)', 'Pumps (pool, booster)', '333996', 0.274),
    S('G02', 'Bilgisayar ve BT donanımı', 'Computers and IT hardware', '334111', 0.112),
    S('G03', 'Cam ve züccaciye', 'Glassware and tableware', '327212', 0.49),
    S('G04', 'Bahçe ve tarım makineleri', 'Garden and farm machinery', '333111', 0.271),
    S('G05', 'Diğer tekstil ürünleri', 'Other textile products', '314999', 0.263),
    S('G06', 'Döşeme ve mobilya tamiri', 'Reupholstery and furniture repair', '811420', 0.086),
    S('G07', 'Eğlence ve tema parkı yatırımları (aquapark, oyun alanı)', 'Amusement and theme park investments (aquapark, playground)', '713110', 0.138),
    S('G08', 'Tatil kampı ve etkinlik alanı yatırımları', 'Recreational camp and event area investments', '721214', 0.183),
    S('G09', 'Diğer metal konteynerler', 'Other metal containers', '332439', 0.632),
    S('G10', 'Elektrikli cihaz ve ekipman', 'Electrical appliances and equipment', '335220', 0.228),
    S('G11', 'Ev ve bahçe ekipmanları', 'Home and garden equipment', '333112', 0.192),
    S('G12', 'Kondansatör, direnç, bobin, trafo', 'Capacitors, resistors, coils, transformers', '334416', 0.167),
    S('G13', 'Gösteri, spor ve etkinlik tesisleri', 'Performing arts, sports and event facilities', '711310', 0.083),
    S('G14', 'Motor ve jeneratör', 'Motors and generators', '335312', 0.229),
    S('G15', 'Ticari ve endüstriyel elektrikli aydınlatma', 'Commercial and industrial electric lighting', '335122', 0.25),
    S('G16', 'Kurumsal elektrikli aydınlatma', 'Institutional electric lighting', '335122', 0.25),
    S('G17', 'Vitrin, bölme, raf ve dolap', 'Showcases, partitions, shelving and lockers', '337215', 0.339),
    S('G18', 'Mutfak gereçleri, çatal-bıçak ve sofra takımı', 'Kitchen utensils, cutlery and flatware', '332215', 0.24),
    S('G19', 'Ev aletleri, elektrikli ev eşyaları', 'Household appliances', '335220', 0.228),
    S('G20', 'İklimlendirme ekipmanları (klima, chiller, fan-coil)', 'HVAC equipment (AC units, chillers, fan coils)', '333415', 0.236),
    S('G21', 'Yatak', 'Mattresses', '337910', 0.225),
    S('G99', 'Büyük renovasyon projesi', 'Major renovation project', '236220', 0.256),
    S('GX1', 'Mobilya (oda, restoran, lobi)', 'Furniture (rooms, restaurants, lobby)', '337127', 0.299, true),
    S('GX2', 'Döşemeli mobilya', 'Upholstered furniture', '337121', 0.249, true),
    S('GX3', 'Spor ve fitness ekipmanı', 'Sports and fitness equipment', '339920', 0.228, true)
  ];
  var SERVICES = [
    S('I01', 'Acil durum ve yardım hizmetleri', 'Emergency and relief services', '624230', 0.248),
    S('I02', 'Atık toplama', 'Waste collection', '562111', 0.197),
    S('I03', 'Fason gıda imalatı', 'Contract food manufacturing', '311999', 0.603),
    S('I04', 'Baskı ve fotokopi hizmetleri', 'Printing and copy services', '561439', 0.118),
    S('I05', 'Bina hizmetleri (dış temizlik, ilaçlama, havuz bakımı)', 'Building services (cleaning, pest control, pool maintenance)', '561790', 0.167),
    S('I06', 'Transfer ve yolcu taşıma hizmeti', 'Transfer and passenger transport services', '485999', 0.499),
    S('I07', 'Çiçek, fidan ve çiçekçi malzemeleri', 'Flowers, nursery stock and florist supplies', '424930', 0.187),
    S('I08', 'Cihaz tamiri ve bakımı', 'Appliance repair and maintenance', '811412', 0.086),
    S('I09', 'Diğer yönetim danışmanlığı', 'Other management consulting', '541618', 0.084),
    S('I10', 'Ev ve bahçe ekipmanı tamir ve bakımı', 'Home and garden equipment repair', '811411', 0.086),
    S('I11', 'Mobil telekomünikasyon (GSM hatları)', 'Mobile telecommunications', '517312', 0.168),
    S('I12', 'Müzik grupları ve sanatçılar', 'Musical groups and artists', '711130', 0.084),
    S('I13', 'Genel yönetim danışmanlığı, denetim, belgelendirme', 'General management consulting, audit, certification', '541611', 0.084),
    S('I14', 'Kablolu yayın ve abonelikler (TV, internet)', 'Cable and subscription services (TV, internet)', '515210', 0.146),
    S('I15', 'Araç kaporta, boya ve bakım', 'Vehicle body, paint and maintenance', '811121', 0.127),
    S('I16', 'Motor ve jeneratör bakımı', 'Motor and generator maintenance', '811310', 0.14),
    S('I17', 'İSG / OSGB hizmetleri', 'Occupational health and safety services', '813930', 0.136),
    S('I18', 'Müzik telif ödemeleri (MESAM, MSG, MÜYAP)', 'Music royalties', '512230', 0.068),
    S('I19', 'Kamyon taşımacılığı (harcama bazlı)', 'Trucking services (spend-based)', '484121', 1.115),
    S('I20', 'Makine ve ekipman bakımı (klima, asansör, kazan)', 'Machinery and equipment maintenance (HVAC, lifts, boilers)', '811310', 0.14),
    S('I21', 'Test laboratuvarları (su, gıda, lejyonella)', 'Testing laboratories (water, food, legionella)', '541380', 0.125),
    S('I22', 'Süs ve mimari metal işleri', 'Ornamental and architectural metal work', '332323', 0.284),
    S('I23', 'İklimlendirme malzemesi toptan alımı', 'HVAC supplies (wholesale)', '423730', 0.147),
    S('I24', 'Kişisel ve ev eşyası tamir ve bakımı', 'Personal and household goods repair', '811490', 0.086),
    S('I25', 'Mesleki eğitim', 'Professional and management training', '611430', 0.125),
    S('I26', 'Yazılım hizmetleri (PMS, BT)', 'Software services (PMS, IT)', '511210', 0.097),
    S('IX1', 'Temizlik hizmeti (taşeron)', 'Janitorial services (contracted)', '561720', 0.167, true),
    S('IX2', 'Peyzaj bakım hizmeti', 'Landscaping services', '561730', 0.167, true),
    S('IX3', 'Güvenlik hizmeti', 'Security services', '561612', 0.08, true),
    S('IX4', 'Reklam ve pazarlama', 'Advertising and marketing', '541810', 0.129, true)
  ];
  // TL → USD (rapor yılı ortalaması, TCMB) → 2021 USD (CPI-U oranı, BLS)
  var SPEND = {
    usdTry: { 2019: 5.675, 2020: 7.015, 2021: 8.87, 2022: 16.575, 2023: 24.13, 2024: 32.80, 2025: 39.465 },
    cpi: { 2019: 255.657, 2020: 258.811, 2021: 270.970, 2022: 292.655, 2023: 304.702, 2024: 313.689, 2025: 321.943 },
    baseYear: 2021
  };

  // ------------------------------------------------------------------ atık (H) — DESNZ 2025, kgCO2e / ton
  // Bertaraf yöntemleri uzman formundaki listeyle aynı; hesapta DESNZ sınıfına çevrilir.
  var WASTE_METHODS = [
    { id: 'recycle', tr: 'Geri dönüşüm', en: 'Recycling', cls: 'recycle', diverted: true },
    { id: 'recovery', tr: 'Geri kazanım', en: 'Recovery', cls: 'recycle', diverted: true },
    { id: 'compost', tr: 'Kompost', en: 'Composting', cls: 'compost', diverted: true },
    { id: 'ad', tr: 'Biyometanizasyon', en: 'Anaerobic digestion', cls: 'ad', diverted: true },
    { id: 'efw', tr: 'Yakma (enerji geri kazanımlı)', en: 'Incineration with energy recovery', cls: 'efw' },
    { id: 'incin', tr: 'Yakma', en: 'Incineration', cls: 'efw' },
    { id: 'hazard', tr: 'Lisanslı tehlikeli atık bertarafı', en: 'Licensed hazardous waste disposal', cls: 'efw' },
    { id: 'landfill', tr: 'Düzenli depolama', en: 'Landfill', cls: 'landfill' },
    { id: 'municipal', tr: 'Belediye toplama (karışık)', en: 'Municipal collection (mixed)', cls: 'landfill' },
    { id: 'unknown', tr: 'Bilinmiyor', en: 'Unknown', cls: 'landfill' }
  ];
  var R5 = 4.68568, C9 = 8.98311, CI = 520.5327;   // DESNZ: geri dönüşüm / enerji geri kazanımlı yakma; kompost / AD; ticari atık depolama
  var WASTE_MAT = {
    paper: { landfill: 1164.4894, recycle: R5, efw: R5, compost: C9, ad: C9 },
    plastic: { landfill: C9, recycle: R5, efw: R5, compost: R5, ad: R5 },
    glass: { landfill: C9, recycle: R5, efw: R5, compost: R5, ad: R5 },
    metal: { landfill: C9, recycle: R5, efw: R5, compost: R5, ad: R5 },
    weee: { landfill: C9, recycle: R5, efw: R5, compost: R5, ad: R5 },
    battery: { landfill: C9, recycle: R5, efw: R5, compost: R5, ad: R5 },
    food: { landfill: 700.30886, recycle: C9, efw: R5, compost: C9, ad: C9 },
    garden: { landfill: 646.70557, recycle: C9, efw: R5, compost: C9, ad: C9 },
    wood: { landfill: 925.34348, recycle: R5, efw: R5, compost: C9, ad: C9 },
    textile: { landfill: 496.78228, recycle: R5, efw: R5, compost: R5, ad: R5 },
    oil: { landfill: CI, recycle: R5, efw: R5, compost: R5, ad: R5 },
    mixed: { landfill: CI, recycle: R5, efw: R5, compost: C9, ad: C9 },
    hazardous: { landfill: CI, recycle: R5, efw: R5, compost: R5, ad: R5 }
  };
  // Uzman formundaki 25 atık kodu (H01–H25) ve ek kalemler. def: yöntem seçilmezse varsayılan
  var WASTE = [
    { id: 'H01', ewc: '07 02 16*', tr: 'Tehlikeli silikon içeren atıklar', en: 'Waste containing hazardous silicones', mat: 'hazardous', def: 'hazard' },
    { id: 'H02', ewc: '08 03 17*', tr: 'Tehlikeli madde içeren atık baskı tonerleri', en: 'Waste printing toner containing hazardous substances', mat: 'hazardous', def: 'hazard' },
    { id: 'H03', ewc: '15 01 01', tr: 'Kağıt ve karton ambalaj', en: 'Paper and cardboard packaging', mat: 'paper', def: 'recycle' },
    { id: 'H04', ewc: '15 01 02', tr: 'Plastik ambalaj', en: 'Plastic packaging', mat: 'plastic', def: 'recycle' },
    { id: 'H05', ewc: '08 01 11*', tr: 'Tehlikeli madde içeren atık boya ve vernikler', en: 'Waste paint and varnish containing hazardous substances', mat: 'hazardous', def: 'hazard' },
    { id: 'H06', ewc: '15 01 10*', tr: 'Tehlikeli madde bulaşmış ambalajlar', en: 'Packaging contaminated by hazardous substances', mat: 'hazardous', def: 'hazard' },
    { id: 'H07', ewc: '15 01 11*', tr: 'Basınçlı kaplar dahil tehlikeli metalik ambalajlar', en: 'Hazardous metallic packaging incl. empty pressure containers', mat: 'metal', def: 'hazard' },
    { id: 'H08', ewc: '15 01 07', tr: 'Cam ambalaj', en: 'Glass packaging', mat: 'glass', def: 'recycle' },
    { id: 'H09', ewc: '15 02 02*', tr: 'Kontamine bezler ve emiciler', en: 'Contaminated absorbents and wiping cloths', mat: 'hazardous', def: 'hazard' },
    { id: 'H10', ewc: '15 01 04', tr: 'Metalik ambalaj', en: 'Metallic packaging', mat: 'metal', def: 'recycle' },
    { id: 'H11', ewc: '16 01 07*', tr: 'Yağ filtreleri', en: 'Oil filters', mat: 'hazardous', def: 'hazard' },
    { id: 'H12', ewc: '16 06 01*', tr: 'Kurşunlu aküler', en: 'Lead batteries', mat: 'battery', def: 'recycle' },
    { id: 'H13', ewc: '20 01 26*', tr: 'Yemeklik dışı sıvı ve katı yağlar', en: 'Oil and fat other than edible oil', mat: 'oil', def: 'hazard' },
    { id: 'H14', ewc: '20 01 33*', tr: 'Karışık pil ve aküler', en: 'Mixed batteries and accumulators', mat: 'battery', def: 'recycle' },
    { id: 'H15', ewc: '18 01 03*', tr: 'Enfeksiyöz tıbbi atıklar (revir)', en: 'Infectious medical waste (infirmary)', mat: 'hazardous', def: 'hazard' },
    { id: 'H16', ewc: '18 01 01', tr: 'Kesici-delici atıklar (revir)', en: 'Sharps (infirmary)', mat: 'hazardous', def: 'hazard' },
    { id: 'H17', ewc: '16 03 03*', tr: 'Tehlikeli madde içeren inorganik atıklar', en: 'Inorganic waste containing hazardous substances', mat: 'hazardous', def: 'hazard' },
    { id: 'H18', ewc: '20 01 21*', tr: 'Floresan lambalar ve cıva içeren atıklar', en: 'Fluorescent tubes and other mercury-containing waste', mat: 'weee', def: 'hazard' },
    { id: 'H19', ewc: '20 01 35*', tr: 'Tehlikeli parça içeren elektrikli ve elektronik ekipman', en: 'Discarded electrical and electronic equipment with hazardous parts', mat: 'weee', def: 'recycle' },
    { id: 'H20', ewc: '20 03 01', tr: 'Karışık belediye atıkları', en: 'Mixed municipal waste', mat: 'mixed', def: 'municipal' },
    { id: 'H21', ewc: '20 01 08', tr: 'Biyolojik olarak bozunabilir mutfak atıkları', en: 'Biodegradable kitchen and canteen waste', mat: 'food', def: 'municipal' },
    { id: 'H23', ewc: '16 02 09*', tr: 'PCB içeren transformatör ve kapasitörler', en: 'Transformers and capacitors containing PCBs', mat: 'hazardous', def: 'hazard' },
    { id: 'H24', ewc: '16 02 15*', tr: 'Iskarta ekipmandan çıkarılmış tehlikeli parçalar', en: 'Hazardous components removed from discarded equipment', mat: 'weee', def: 'hazard' },
    { id: 'H25', ewc: '20 01 40', tr: 'Metaller (hurda dahil)', en: 'Metals (incl. scrap)', mat: 'metal', def: 'recycle' },
    { id: 'HX1', ewc: '15 01 06', tr: 'Karışık ambalaj', en: 'Mixed packaging', mat: 'mixed', def: 'recycle', extra: true },
    { id: 'HX2', ewc: '20 01 25', tr: 'Yemeklik sıvı ve katı yağlar', en: 'Edible oil and fat', mat: 'oil', def: 'recycle', extra: true },
    { id: 'HX3', ewc: '20 02 01', tr: 'Bahçe ve park atıkları', en: 'Garden and park waste', mat: 'garden', def: 'compost', extra: true },
    { id: 'HX4', ewc: '20 01 38', tr: 'Ahşap', en: 'Wood', mat: 'wood', def: 'recycle', extra: true },
    { id: 'HX5', ewc: '20 01 11', tr: 'Tekstil', en: 'Textiles', mat: 'textile', def: 'recycle', extra: true }
  ];

  // Su: DESNZ 2025 "Water supply" ve "Water treatment" (kgCO2e/m³). Atık su sayacı yoksa suyun %80'i.
  var WATER = { supplyKgPerM3: 0.1913, treatmentKgPerM3: 0.17088, wastewaterShare: 0.8 };

  // ------------------------------------------------------------------ ISO 14064-1 kategori adları
  var CATEGORIES = [
    { id: '1', tr: 'Kategori 1 — Doğrudan emisyonlar', en: 'Category 1 — Direct emissions', subs: [
      { id: '1.1', tr: 'Sabit yanma', en: 'Stationary combustion' },
      { id: '1.2', tr: 'Hareketli yanma (araçlar ve ekipman)', en: 'Mobile combustion (vehicles and equipment)' },
      { id: '1.4', tr: 'Kaçak emisyonlar (soğutucu gazlar, yangın söndürücüler)', en: 'Fugitive emissions (refrigerants, fire extinguishers)' },
      { id: '1.6', tr: 'Gübre kullanımı', en: 'Fertiliser use' }
    ] },
    { id: '2', tr: 'Kategori 2 — Dışarıdan alınan enerji', en: 'Category 2 — Imported energy', subs: [
      { id: '2.1', tr: 'Satın alınan elektrik (konum bazlı)', en: 'Purchased electricity (location-based)' },
      { id: '2.2', tr: 'Satın alınan ısı, buhar ve soğutma', en: 'Purchased heat, steam and cooling' }
    ] },
    { id: '3', tr: 'Kategori 3 — Ulaşım', en: 'Category 3 — Transport', subs: [
      { id: '3.1', tr: 'Girdi taşıması (tedarikçi teslimatları)', en: 'Upstream transport (supplier deliveries)' },
      { id: '3.5', tr: 'İş seyahatleri ve konaklamalar', en: 'Business travel and hotel stays' }
    ] },
    { id: '4', tr: 'Kategori 4 — Satın alınan ürün ve hizmetler', en: 'Category 4 — Products and services used', subs: [
      { id: '4.1', tr: 'Satın alınan mallar ve su', en: 'Purchased goods and water' },
      { id: '4.2', tr: 'Sermaye malları (demirbaş)', en: 'Capital goods' },
      { id: '4.3', tr: 'Atık ve atık su', en: 'Waste and wastewater' },
      { id: '4.5', tr: 'Hizmet alımları (dış çamaşırhane dahil)', en: 'Purchased services (incl. outsourced laundry)' }
    ] }
  ];
  // Kapsam dışı bırakılanlar (raporda gerekçesiyle yazılır)
  var EXCLUDED = [
    { id: '3.2', tr: 'Çıktı taşıması', en: 'Downstream transport', why: 'Otel ürün satmaz; misafir ulaşımı 3.4\'tür.', whyEn: 'Hotels do not ship products; guest travel is 3.4.' },
    { id: '3.3', tr: 'Çalışanların işe gidiş gelişi', en: 'Employee commuting', why: 'Veri talep formunda yok; servis hizmeti satın alınıyorsa 4.5\'te harcama olarak yer alır.', whyEn: 'Not in the data request form; a purchased shuttle service appears in 4.5 as spend.' },
    { id: '3.4', tr: 'Misafir ve ziyaretçi ulaşımı', en: 'Guest and visitor transport', why: 'Veri talep formunda yok; otelin kendi transfer aracı 1.2\'de, dış transfer hizmeti 4.5\'te.', whyEn: 'Not in the data request form; own transfer vehicles are in 1.2, outsourced transfers in 4.5.' },
    { id: '4.4', tr: 'Kiralanan varlıklar', en: 'Leased assets', why: 'Kiralanan alanların tüketimi faturalarda ise zaten 1. ve 2. kategoridedir.', whyEn: 'If leased spaces are on the property\'s bills, they are already in Categories 1 and 2.' },
    { id: '5', tr: 'Kategori 5 — Satılan ürünlerin kullanımı', en: 'Category 5 — Use of products sold', why: 'Otel fiziksel ürün satmaz.', whyEn: 'The property does not sell physical products.' },
    { id: '6', tr: 'Kategori 6 — Diğer kaynaklar', en: 'Category 6 — Other sources', why: 'Belirlenmiş başka kaynak yok.', whyEn: 'No other sources identified.' }
  ];

  // ------------------------------------------------------------------ yardımcılar
  function byId(list) { var o = {}; list.forEach(function (x) { o[x.id] = x; }); return o; }
  /** İngilizce sözlük için [Türkçe, İngilizce] çiftleri (aynı olanlar atlanır) */
  function i18nPairs() {
    var out = [], seen = {};
    function add(tr, en) { if (tr && en && tr !== en && !seen[tr]) { seen[tr] = 1; out.push([tr, en]); } }
    [GASES, EQUIPMENT, FERT, FREIGHT.vehicles, FREIGHT.fuels, TRAVEL.kinds, HOTEL_STAY, GOODS, CAPITAL, SERVICES, WASTE_METHODS, WASTE]
      .forEach(function (list) { list.forEach(function (x) { add(x.tr, x.en); }); });
    Object.keys(FUELS).forEach(function (k) { add(FUELS[k].tr, FUELS[k].en); });
    CATEGORIES.forEach(function (c) { add(c.tr, c.en); c.subs.forEach(function (s) { add(s.tr, s.en); }); });
    EXCLUDED.forEach(function (e) { add(e.tr, e.en); add(e.why, e.whyEn); });
    return out;
  }

  root.ISO_DATA = {
    version: '2025.1', checkedOn: '2026-11-29', SRC: SRC,
    GWP: GWP, GASES: GASES, EQUIPMENT: EQUIPMENT, FUELS: FUELS, FERT: FERT, FERT_EF: FERT_EF,
    FREIGHT: FREIGHT, TRAVEL: TRAVEL, HOTEL_STAY: HOTEL_STAY,
    GOODS: GOODS, CAPITAL: CAPITAL, SERVICES: SERVICES, SPEND: SPEND,
    WASTE: WASTE, WASTE_METHODS: WASTE_METHODS, WASTE_MAT: WASTE_MAT, WATER: WATER,
    CATEGORIES: CATEGORIES, EXCLUDED: EXCLUDED,
    gas: byId(GASES), equipment: byId(EQUIPMENT), fert: byId(FERT), travelKind: byId(TRAVEL.kinds), hotelStay: byId(HOTEL_STAY),
    goods: byId(GOODS), capital: byId(CAPITAL), services: byId(SERVICES), waste: byId(WASTE), wasteMethod: byId(WASTE_METHODS),
    i18nPairs: i18nPairs
  };
})(typeof globalThis !== 'undefined' ? globalThis : self);
