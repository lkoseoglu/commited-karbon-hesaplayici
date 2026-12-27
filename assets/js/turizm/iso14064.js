/* =====================================================================
   ISO 14064-1:2018 — DOĞRULAMAYA HAZIR SERA GAZI BEYANI
   ---------------------------------------------------------------------
   Hesaplayıcının ürettiği HCMI envanterini, ISO 14064-1 Madde 9'un
   istediği rapor içeriğine çevirir ve bir doğrulayıcı kuruluşa (ISO 14065 /
   ISO/IEC 17029 kapsamında akredite) sunulabilecek tek parça belge üretir.

   KURAL: BU MODÜL HESAP YAPMAZ.
   Bütün sayılar compute.js sonucundan (R) gelir. Burada yalnız sınıflandırma,
   biçimlendirme ve ISO'nun istediği künye/gerekçe metinleri vardır. Böylece
   doğrulayıcının gördüğü rakamla ekrandaki rakam her zaman aynıdır.

   DÜRÜSTLÜK SINIRI: Üretilen belge "doğrulanmış" değildir; doğrulamaya
   HAZIRLIK dosyasıdır. HCMI v2.0 Kategori 1, 2 ve Kategori 4'ün bir bölümünü
   kapsar; Kategori 3, 5 ve 6 için tesisin ayrıca veri tamamlaması gerekir.
   Belge bunu saklamaz, ilk sayfada ve kategori tablosunda açıkça yazar.
   ===================================================================== */
(function (root) {
  'use strict';
  var NS = root.TURIZM = root.TURIZM || {};
  var CO2E = 'CO\u2082e';

  // ---------------------------------------------------------------- yardımcılar
  function isNum(x) { return typeof x === 'number' && isFinite(x); }
  function esc(s) {
    return String(s === null || s === undefined ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function nl(s) { return esc(s).replace(/\n/g, '<br>'); }
  /* Sayı biçimi rapor modülüyle aynı: Türkçede binlik nokta, ondalık virgül.
     fixed=true ondalık basamağı sabitler (ton değerleri hep tek ondalıklı). */
  function fx(x, d, fixed) {
    if (!isNum(x)) { return '—'; }
    var s = root.NUM.format(x, d === undefined ? 1 : d, fixed ? d : 0);
    return s.charAt(0) === '-' ? '\u2212' + s.slice(1) : s;
  }
  function t1(x) { return fx(x, 1, true); }
  function pc(x, d) { return isNum(x) ? root.NUM.pct(fx(x, d === undefined ? 1 : d, true)) : '—'; }
  var MONTHS = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
  function dateTr(d) { return d.getDate() + ' ' + MONTHS[d.getMonth()] + ' ' + d.getFullYear(); }
  function dash(v) { var s = String(v === null || v === undefined ? '' : v).trim(); return s ? esc(s) : '<span class="todo">doldurulacak</span>'; }
  function dashLong(v) { var s = String(v || '').trim(); return s ? nl(s) : '<span class="todo">doldurulacak</span>'; }

  /* ISO 14064-1:2018 dolaylı emisyon kategorileri.
     HCMI'nin ürettiği kalemler bu kategorilere eşlenir; eşlenmeyen kategoriler
     "veri yok" olarak raporlanır — standart, hariç tutmanın gerekçesini ister. */
  var CATEGORIES = [
    { no: 1, title: 'Doğrudan sera gazı emisyonları ve uzaklaştırmaları',
      note: 'Tesisin sahip olduğu ya da kontrol ettiği kaynaklar: yerinde yakıt yakımı, soğutucu gaz kaçakları, kurum araçları.' },
    { no: 2, title: 'İthal enerjiden kaynaklanan dolaylı emisyonlar',
      note: 'Satın alınan elektrik, ısı, buhar ve soğutma.' },
    { no: 3, title: 'Ulaştırmadan kaynaklanan dolaylı emisyonlar',
      note: 'Çalışan ulaşımı, iş seyahati, misafirlerin tesise ulaşımı, tedarik taşımacılığı.' },
    { no: 4, title: 'Kuruluşun kullandığı ürünlerden kaynaklanan dolaylı emisyonlar',
      note: 'Satın alınan mal ve hizmetler, dış çamaşırhane, su, atık bertarafı, sermaye malları.' },
    { no: 5, title: 'Kuruluşun ürünlerinin kullanımıyla ilişkili dolaylı emisyonlar',
      note: 'Konaklama hizmetinin satış sonrası kullanımı; konaklama işletmeleri için genellikle uygulanabilir değildir.' },
    { no: 6, title: 'Diğer kaynaklardan dolaylı emisyonlar',
      note: 'Yukarıdaki kategorilere girmeyen, tesise özgü diğer kaynaklar.' }
  ];

  /* Hesaptaki kalem → ISO kategorisi.
     Kapsam 1 → Kategori 1, Kapsam 2 → Kategori 2.
     Dış çamaşırhane, su ve atık satın alınan hizmettir → Kategori 4. */
  /* efSource ham makine değeridir ('hcmi' | 'manual' | 'override:<id>' | null).
     Doğrulayıcının belgede kod görmemesi gerekir; özellikle 'manual', kaynağı
     beyan edilmemiş bir faktör demektir ve bunun belgede açıkça yazması gerekir. */
  function efSourceLabel(src) {
    if (!src) { return '—'; }
    if (src === 'hcmi') { return 'HCMI v2.0 varsayılan faktör seti'; }
    if (src === 'manual') { return 'Tesis tarafından elle girildi — kaynak beyan edilmedi'; }
    if (src.indexOf('override:') === 0) {
      var id = src.slice(9);
      return 'Ulusal/yerel faktör' + (id ? ' (' + id + ')' : '');
    }
    return src;
  }

  function categoryOf(item) {
    if (item.scope === 1) { return 1; }
    if (item.scope === 2) { return 2; }
    if (item.id === 'laundry' || item.id === 'water' || item.id === 'waste') { return 4; }
    return 6;
  }

  /** Kalemleri ISO kategorilerine dağıtır.
      ÖNEMLİ: kategori TOPLAMLARI kalem listesinden değil, compute.js'in yetkili kapsam
      toplamlarından gelir. Kalem listesi (R.sources) şebeke elektriğini piyasa bazlı
      kredi düşülmüş haliyle taşır; kategori tablosu ise konum bazlı raporlar. İki kaynağı
      karıştırmak, tabloyla beyanın farklı toplam göstermesine yol açardı. */
  function byCategory(R) {
    var buckets = {}, i;
    for (i = 1; i <= 6; i++) { buckets[i] = { items: [], t: null }; }
    (R.sources || []).forEach(function (it) {
      if (!isNum(it.t) || it.t <= 0) { return; }
      buckets[categoryOf(it)].items.push(it);
    });
    var sc = R.scopes || {}, T = R.totals || {};
    buckets[1].t = isNum(sc.s1All) ? sc.s1All : null;
    buckets[2].t = isNum(sc.s2Location) ? sc.s2Location : null;
    var k4 = (isNum(sc.s3Laundry) ? sc.s3Laundry : 0) + (isNum(T.extrasT) ? T.extrasT : 0);
    buckets[4].t = buckets[4].items.length ? k4 : null;
    buckets.total = isNum(T.fullT) ? T.fullT : null;      // Kategori 1 + 2 + 4, konum bazlı
    buckets.hcmiT = isNum(T.hcmiT) ? T.hcmiT : null;      // bunun HCMI kapsamındaki bölümü
    buckets.s2Market = isNum(sc.s2Market) ? sc.s2Market : null;
    return buckets;
  }

  // ---------------------------------------------------------------- bölümler
  function clause(n, title, body, lead) {
    return '<section class="cl"><h2><span class="cn">' + n + '</span>' + esc(title) + '</h2>'
      + (lead ? '<p class="lead">' + lead + '</p>' : '') + body + '</section>';
  }
  function kv(rows) {
    return '<dl class="kv">' + rows.map(function (r) {
      return '<div><dt>' + esc(r[0]) + '</dt><dd>' + r[1] + '</dd></div>';
    }).join('') + '</dl>';
  }
  function table(head, rows, cls) {
    return '<table class="t' + (cls ? ' ' + cls : '') + '"><thead><tr>'
      + head.map(function (h, i) { return '<th' + (i ? ' class="r"' : '') + '>' + esc(h) + '</th>'; }).join('')
      + '</tr></thead><tbody>' + rows.map(function (r) {
        return '<tr>' + r.map(function (c, i) { return '<td' + (i ? ' class="r"' : '') + '>' + c + '</td>'; }).join('') + '</tr>';
      }).join('') + '</tbody></table>';
  }

  // ---- 1. Kuruluş ve sorumlu taraf
  function orgClause(c) {
    var h = c.h, I = c.I;
    return clause(1, 'Raporlayan kuruluş ve sorumlu taraf', kv([
      ['Kuruluşun yasal unvanı', dash(I.orgName || h.name)],
      ['Tesis adı', dash(h.name)],
      ['Tesis adresi', dash(I.siteAddress || h.city)],
      ['Faaliyet alanı', 'Konaklama hizmetleri' + (h.segment ? ' — ' + esc(c.segmentLabel) : '')],
      ['Oda sayısı', isNum(h.rooms) ? fx(h.rooms, 0) + ' oda' : '—'],
      ['Sorumlu taraf — ad soyad', dash(I.responsibleName)],
      ['Sorumlu taraf — unvan', dash(I.responsibleTitle)],
      ['İletişim', dash(I.contactEmail)]
    ]), 'ISO 14064-1 Madde 9.3.1: beyanı yapan kuruluş ve beyandan sorumlu taraf tanımlanır. '
      + 'Sorumlu taraf, raporu onaylayan ve doğrulayıcıya sunan kişidir.');
  }

  // ---- 2. Kuruluş sınırları
  function boundaryClause(c) {
    var I = c.I, M = c.M;
    return clause(2, 'Kuruluş sınırları', kv([
      ['Konsolidasyon yaklaşımı', esc(M.ISO_CONSOLIDATION[I.consolidation])],
      ['Sınır içindeki tesisler', dash(I.siteAddress ? (c.h.name + ' — ' + I.siteAddress) : c.h.name)],
      ['Sınır dışında bırakılan birimler', dashLong(I.exclusions)]
    ]) + '<p class="note">Konsolidasyon yaklaşımı envanterin hangi birimleri kapsadığını belirler ve '
      + 'yıllar arasında tutarlı uygulanmalıdır. Yaklaşım değişirse baz yıl yeniden hesaplanır (Madde 5.1, 6.4.2).</p>',
    'ISO 14064-1 Madde 5.1: kuruluş, sera gazı envanterinin sınırını operasyonel kontrol, finansal kontrol '
      + 'ya da hisse payı yaklaşımlarından biriyle belirler.');
  }

  // ---- 3. Raporlama sınırları: kategori tablosu
  function categoryClause(c) {
    var B = c.buckets, total = B.total;
    var rows = CATEGORIES.map(function (cat) {
      var b = B[cat.no], covered = b.items.length > 0 && isNum(b.t);
      var detail = covered
        ? (cat.no === 4
          ? '<b>Kısmen kapsandı.</b> Yalnız ' + b.items.map(function (it) { return esc(it.label); }).join(', ')
            + ' kapsanmıştır. Satın alınan diğer mal ve hizmetler, yiyecek-içecek ve sermaye malları bu '
            + 'dosyanın kapsamı dışındadır.'
          : b.items.map(function (it) { return esc(it.label); }).join(', '))
        : (cat.no === 5
          ? 'Uygulanabilir değil — konaklama hizmeti satış sonrası emisyon üretmez.'
          : 'Veri girilmedi. Tam ISO 14064-1 uyumu için bu kategori tamamlanmalı ya da hariç tutma gerekçesi yazılmalıdır.');
      return [
        '<b>Kategori ' + cat.no + '</b><br><span class="sm">' + esc(cat.title) + '</span>',
        covered ? '<b>' + t1(b.t) + '</b>' : '<span class="muted">—</span>',
        covered && isNum(total) && total > 0 ? pc(b.t / total * 100) : '<span class="muted">—</span>',
        '<span class="sm">' + detail + '</span>'
      ];
    });
    var tbl = '<table class="t cat"><thead><tr><th>Kategori</th><th class="r">t' + CO2E + '</th><th class="r">Pay</th><th>Kapsanan kalemler / durum</th></tr></thead><tbody>'
      + rows.map(function (r) { return '<tr><td>' + r[0] + '</td><td class="r">' + r[1] + '</td><td class="r">' + r[2] + '</td><td>' + r[3] + '</td></tr>'; }).join('')
      + '</tbody><tfoot><tr><td><b>Raporlanan toplam</b><br><span class="sm">Kapsanan kategorilerin toplamı '
      + '(Kategori 1 + 2 + 4, konum bazlı). Tesisin tüm kategorileri kapsayan envanteri değildir.</span></td>'
      + '<td class="r"><b>' + t1(total) + '</b></td><td class="r"><span class="muted">—</span></td>'
      + '<td><span class="sm">Bunun HCMI v2.0 kapsamındaki bölümü: <b>' + t1(B.hcmiT) + '</b> t' + CO2E
      + '. Aradaki fark, HCMI dışında raporlanan su ve atık kalemleridir.</span></td></tr></tfoot></table>';
    return clause(3, 'Raporlama sınırları ve kategori dağılımı', tbl
      + '<p class="warn-box"><b>Kapsam uyarısı.</b> Bu envanter HCMI v2.0 yöntemiyle kurulmuştur; HCMI, konaklama tesisinin '
      + 'işletme emisyonlarını (Kategori 1 ve 2 ile satın alınan çamaşırhane hizmetini) kapsar. '
      + 'Kategori 3, 5 ve 6 bu yöntemin kapsamı dışındadır. Doğrulayıcı, kapsanmayan kategoriler için '
      + 'ya veri ya da gerekçelendirilmiş hariç tutma beyanı arayacaktır.</p>',
    'ISO 14064-1 Madde 5.2: doğrudan emisyonlar Kategori 1\'de, dolaylı emisyonlar Kategori 2–6 arasında raporlanır.');
  }

  // ---- 4. Dönem ve baz yıl
  function periodClause(c) {
    var h = c.h, I = c.I;
    var per = isNum(h.year) ? '1 Ocak – 31 Aralık ' + h.year : '—';
    return clause(4, 'Raporlama dönemi ve baz yıl', kv([
      ['Raporlama dönemi', per],
      ['Baz yıl', isNum(I.baseYear) ? String(I.baseYear) : (isNum(h.year) ? String(h.year) + ' <span class="todo">(baz yıl ayrıca seçilmedi; ilk ölçüm yılı varsayıldı)</span>' : '<span class="todo">doldurulacak</span>')],
      ['Baz yıl seçim gerekçesi', dashLong(I.baseYearReason)],
      ['Yeniden hesaplama politikası', 'Kuruluş sınırı, hesaplama yöntemi ya da emisyon faktörü değişiminin '
        + 'baz yıl toplamını ' + pc(I.materialityPct, 0) + '\'den fazla etkilemesi durumunda baz yıl yeniden hesaplanır.']
    ]), 'ISO 14064-1 Madde 6.4: kuruluş bir baz yıl seçer, seçim gerekçesini açıklar ve yeniden hesaplama '
      + 'koşullarını önceden tanımlar.');
  }

  // ---- 5. Niceliklendirme yöntemi
  function methodClause(c) {
    var M = c.M, I = c.I, R = c.R;
    var gridTxt = R.grid && isNum(R.grid.value)
      ? fx(R.grid.value, 4) + ' kg' + CO2E + '/kWh — ' + (R.grid.origin === 'tr'
        ? 'ETKB ' + R.grid.basisYear + ' Türkiye şebeke faktörü, ' + (R.grid.connection === 'transmission' ? 'iletim' : 'dağıtım') + ' hattı'
        : 'HCMI v2.0 varsayılanı')
      : '—';
    return clause(5, 'Niceliklendirme yöntemi', kv([
      ['Uygulanan yöntem', 'HCMI v2.0 (Hotel Carbon Measurement Initiative) — GHG Protocol Kurumsal Standardı ile uyumlu'],
      ['Hesaplama yaklaşımı', 'Faaliyet verisi × emisyon faktörü. Tesis toplam tüketimi, HCMI kuralına göre konuk odaları ile toplantı alanı arasında alan oranına göre paylaştırılır.'],
      ['Kapsanan sera gazları', 'CO\u2082, CH\u2084, N\u2082O ve soğutucu gaz kaçaklarından HFC/HCFC türleri; hepsi ' + CO2E + ' cinsinden birleştirilmiştir.'],
      ['Küresel ısınma potansiyeli (KIP)', esc(M.ISO_GWP[I.gwp])],
      ['Şebeke elektriği emisyon faktörü', gridTxt],
      ['Kapsam 2 ikili raporlama', 'Konum bazlı ve piyasa bazlı değerler ayrı ayrı verilmiştir (Madde 9.3.1).'],
      ['Hesap motoru sürümü', esc(R.result && R.result.engineVersion ? R.result.engineVersion : '—')],
      ['Girdi veri özeti (SHA-256)', '<code>' + esc(String((R.result && R.result.dataSha256) || '').slice(0, 32) || '—') + '</code>']
    ]) + '<p class="note">Girdi veri özeti, doğrulayıcının incelediği veri setinin sonradan değişmediğini '
      + 'kontrol etmesini sağlar. Tesis verisinde tek bir rakam değişirse bu özet de değişir.</p>',
    'ISO 14064-1 Madde 6.2 ve 9.3.1: kullanılan yöntem, emisyon faktörlerinin kaynağı ve KIP değerleri açıklanır.');
  }

  // ---- 6. Sonuçlar
  function resultClause(c) {
    var R = c.R, sc = R.scopes, m = R.metrics, I2 = R.intensity, B = c.buckets;
    var rows = [
      ['Kategori 1 — doğrudan emisyonlar', '<b>' + t1(sc.s1All) + '</b>'],
      ['Kategori 2 — ithal enerji, konum bazlı', '<b>' + t1(sc.s2Location) + '</b>'],
      ['Kategori 4 — satın alınan hizmetler', '<b>' + t1(B[4].t) + '</b>'],
      ['<b>Raporlanan toplam — konum bazlı</b>', '<b>' + t1(B.total) + '</b>'],
      ['<span class="muted">Kategori 2 — ithal enerji, piyasa bazlı <span class="sm">(alternatif gösterim; toplama eklenmez)</span></span>', t1(B.s2Market)],
      ['<span class="muted">Bunun HCMI v2.0 kapsamındaki bölümü <span class="sm">(sektör kıyası için)</span></span>', t1(B.hcmiT)]
    ];
    var tbl = table(['Kategori', 't' + CO2E + '/yıl'], rows, 'res');
    var ints = table(['Yoğunluk göstergesi', 'Değer'], [
      ['Satılan oda-gece başına karbon (CPOR)', fx(m.cpor, 1) + ' kg' + CO2E],
      ['Toplantı alanı', fx(m.meetH, 4) + ' kg' + CO2E + '/m²·saat'],
      ['Alan yoğunluğu', fx(I2.co2m2, 1) + ' kg' + CO2E + '/m²·yıl'],
      ['Enerji yoğunluğu', fx(I2.kwhm2, 0) + ' kWh/m²·yıl'],
      ['Yenilenebilir elektrik payı', pc(R.renewable ? R.renewable.elecPct : null)]
    ], 'res');
    return clause(6, 'Niceliklendirme sonuçları', tbl + ints
      + '<p class="note">Değerler brüttür: satın alınmış karbon kredileri düşülmemiştir. '
      + 'ISO 14064-1 ve HCMI, dengelemenin envanter toplamından düşülmesine izin vermez; dengeleme ayrı raporlanır.</p>',
    'ISO 14064-1 Madde 9.3.1: emisyonlar kategori bazında, ton ' + CO2E + ' cinsinden ve ayrı ayrı raporlanır.');
  }

  // ---- 7. Veri kalitesi ve belirsizlik
  function qualityClause(c) {
    var R = c.R, s = c.s, M = c.M, comp = R.completeness || {};
    /* Veri kalitesi beyanları KANIT DURUMUNA bağlıdır. Eskiden tablo koşulsuz
       "ölçülmüş — birincil veri / düşük belirsizlik" diyordu; hiç belge yüklenmemiş
       olsa bile. Doğrulayıcı buna bakıp örneklemesini hafifletirse fark sahada çıkar. */
    var eRows = s.hotel.energy || [];
    var used = eRows.filter(function (r, i) {
      var res = (R.rows || [])[i]; return res && isNum(res.t) && res.t > 0;
    });
    var withDocs = used.filter(function (r) { return r.docs && r.docs.length; }).length;
    var manual = used.filter(function (r) { return r.efMode === 'manual'; });
    var allDocs = used.length > 0 && withDocs === used.length;
    var noDocs = withDocs === 0;

    var src = [
      allDocs
        ? ['Faaliyet verisi', 'Tesisin fatura ve sayaç kayıtları; her satır için kanıt belgesi dosyada',
           'Ölçülmüş — birincil veri, kanıtlı', 'Düşük']
        : (noDocs
          ? ['Faaliyet verisi', 'Tesisin beyan ettiği yıllık tüketim değerleri; kanıt belgesi dosyada yok',
             'Tesis beyanı — kayıtla eşleştirilmesi doğrulamaya bırakıldı', 'Orta-Yüksek']
          : ['Faaliyet verisi', used.length + ' satırın ' + withDocs + ' tanesinde kanıt belgesi var',
             'Kısmen kanıtlı tesis beyanı', 'Orta']),
      ['Şebeke elektriği faktörü', R.grid && R.grid.origin === 'tr' ? 'ETKB ulusal şebeke faktörü ' + R.grid.basisYear : 'HCMI v2.0 varsayılanı', 'Yayımlanmış ulusal/sektörel faktör', 'Orta'],
      ['Yakıt emisyon faktörleri', 'HCMI v2.0 faktör seti', 'Yayımlanmış sektörel faktör', 'Orta'],
      ['Su ve atık emisyon faktörleri', 'DEFRA tabanlı katsayı seti (su ' + fx(root.MEASURES.extrasEf.waterKgPerM3, 2)
        + ' kg/m³; depolama ' + fx(root.MEASURES.extrasEf.landfillKgPerT, 0) + ', geri dönüşüm '
        + fx(root.MEASURES.extrasEf.recycleKgPerT, 0) + ' kg/ton)', 'Yayımlanmış faktör — sürüm yılı teyit edilmeli', 'Orta'],
      ['Soğutucu gaz kaçağı', 'Bakım kayıtları ya da HCMI tahmini', 'Tahmin içerebilir', 'Yüksek'],
      ['Alan paylaştırma', 'Tesisin beyan ettiği m² değerleri', 'Beyan — plan/ruhsat ile doğrulanmalı', 'Orta']
    ];
    if (manual.length) {
      src.splice(3, 0, ['Elle girilen emisyon faktörü',
        manual.map(function (r) { return M.typeLabel(r.typeId); }).join(', ') + ' — tesis tarafından girildi',
        'Kaynağı tesis tarafından beyan edilmedi', 'Yüksek']);
    }
    src = src.map(function (r) { return [esc(r[0]), esc(r[1]), esc(r[2]), esc(r[3])]; });
    /* compute.js mesajları seviyeye göre gruplar: { errors, warnings, info }.
       Doğrulayıcı için yalnız hata ve uyarılar anlamlı; bilgi notları hesabı etkilemez. */
    var mm = R.messages || {};
    var msgs = [].concat(mm.errors || [], mm.warnings || []);
    var msgHtml = msgs.length
      ? '<ul class="plain">' + msgs.slice(0, 12).map(function (x) { return '<li>' + esc(x.message || x.text || '') + '</li>'; }).join('') + '</ul>'
      : '<p class="ok-line">Hesaplayıcının veri kontrolü hata ya da uyarı üretmedi.</p>';
    return clause(7, 'Veri kalitesi, belirsizlik ve açık noktalar',
      kv([
        ['Girdi alanı doluluk oranı', isNum(comp.score) ? fx(comp.score, 0) + ' / 100' : '—'],
        ['Belirsizlik değerlendirmesi', 'Nitel. ' + (noDocs
          ? 'Faaliyet verisinin fatura ve sayaç kayıtlarıyla eşleştirilmesi doğrulama aşamasına bırakılmıştır; '
            + 'belirsizliğin ana kaynakları faaliyet verisinin kaynağı, emisyon faktörleri ve soğutucu gaz tahminidir.'
          : 'Faaliyet verisi için kanıt belgeleri dosyadadır; belirsizliğin ana kaynağı emisyon faktörleri ve '
            + 'soğutucu gaz tahminidir.')]
      ])
      + '<p class="note">Doluluk oranı, hesabın istediği girdi alanlarından kaçının doldurulduğunu gösterir; '
      + 'verinin doğruluğunu, kaynağını ya da kanıt belgesiyle desteklendiğini ÖLÇMEZ. Veri kalitesi için '
      + 'aşağıdaki kaynak tablosuna bakınız.</p>'
      + '<h3>Veri kaynakları ve belirsizlik düzeyi</h3>'
      + table(['Veri kalemi', 'Kaynak', 'Tür', 'Belirsizlik'], src, 'q')
      + '<h3>Hesaplayıcının işaretlediği açık noktalar</h3>' + msgHtml,
    'ISO 14064-1 Madde 8.3: kuruluş belirsizliği değerlendirir ve azaltmak için aldığı önlemleri açıklar. '
      + 'Nicel belirsizlik analizi zorunlu değildir; nitel değerlendirme kabul edilir.');
  }

  // ---- 8. Kanıt eki
  function evidenceClause(c) {
    var s = c.s, R = c.R, M = c.M;
    var rows = [];
    (s.hotel.energy || []).forEach(function (r, i) {
      var res = (R.rows || [])[i];
      if (!res || !isNum(res.t) || res.t <= 0) { return; }
      /* Satıra belge yüklenmişse doğrulayıcı dosya adını görür; yüklenmemişse
         tesisin elle fatura numarası yazması için boş satır kalır. */
      var docs = Array.isArray(r.docs) ? r.docs : [];
      var ev = docs.length
        ? '<span class="sm">' + docs.map(function (d) { return esc(d.name); }).join('<br>') + '</span>'
        : '<span class="fill"></span>';
      rows.push([
        esc(M.typeLabel(r.typeId)),
        fx(r.total, 2) + ' ' + esc(M.unitShort(r.unit)),
        isNum(res.ef) ? fx(res.ef, 4) : '—',
        esc(efSourceLabel(res.efSource)),
        t1(res.t),
        ev
      ]);
    });
    /* Su ve atık raporlanan toplama giriyor; izlenebilirliğin amacı buysa kanıt
       ekinde de görünmeleri gerekir. Eskiden tablo yalnız enerji satırlarını geziyordu. */
    var ex = s.hotel.extras || {};
    var X = root.MEASURES.extrasEf;
    if (isNum(ex.waterM3) && ex.waterM3 > 0) {
      rows.push(['Su temini ve atıksu', fx(ex.waterM3, 0) + ' m³', fx(X.waterKgPerM3, 2),
        'DEFRA tabanlı katsayı — sürüm yılı teyit edilmeli',
        t1(ex.waterM3 * X.waterKgPerM3 / 1000), '<span class="fill"></span>']);
    }
    if (isNum(ex.wasteLandfillT) && ex.wasteLandfillT > 0) {
      rows.push(['Atık — düzenli depolama', fx(ex.wasteLandfillT, 1) + ' ton', fx(X.landfillKgPerT, 0),
        'DEFRA tabanlı katsayı — sürüm yılı teyit edilmeli',
        t1(ex.wasteLandfillT * X.landfillKgPerT / 1000), '<span class="fill"></span>']);
    }
    if (isNum(ex.wasteRecycledT) && ex.wasteRecycledT > 0) {
      rows.push(['Atık — geri dönüşüm', fx(ex.wasteRecycledT, 1) + ' ton', fx(X.recycleKgPerT, 0),
        'DEFRA tabanlı katsayı — sürüm yılı teyit edilmeli',
        t1(ex.wasteRecycledT * X.recycleKgPerT / 1000), '<span class="fill"></span>']);
    }
    if (!rows.length) { rows.push(['<span class="muted">Enerji satırı girilmedi.</span>', '', '', '', '', '']); }
    var docs = ['Elektrik faturaları ya da sayaç okuma kayıtları (12 ay)',
      'Doğal gaz / LPG / motorin fatura ve irsaliyeleri (12 ay)',
      'Soğutucu gaz dolum ve bakım kayıtları, servis formları',
      'Dış çamaşırhane sözleşmesi ve dönemsel tonaj/fatura dökümü',
      'Satılan oda-gece ve doluluk raporu (ön büro / PMS çıktısı)',
      'Tesis alan dökümü: toplam kapalı alan, konuk odaları, toplantı alanı (mimari proje ya da ruhsat)',
      'Su faturaları ya da sayaç okumaları (12 ay)',
      'Atık bertaraf ve geri dönüşüm tartı fişleri, atık yönetimi sözleşmesi',
      'Yenilenebilir enerji sertifikaları (I-REC / YEK-G) ve tedarik sözleşmeleri',
      'Kuruluş sınırını gösteren organizasyon şeması ya da işletme sözleşmesi'];
    return clause(8, 'Kanıt eki — doğrulayıcının inceleyeceği kayıtlar',
      '<h3>8.1 Hesaba giren faaliyet verisi satırları</h3>'
      + table(['Kaynak', 'Tüketim', 'Faktör (kg' + CO2E + '/birim)', 'Faktör kaynağı', 't' + CO2E, 'Kanıt belge no'], rows, 'ev')
      + '<p class="note">' + (c.docCount
        ? 'Dosya adı yazan satırların kanıt belgesi tesisin hesabına yüklenmiştir (' + c.docCount + ' belge); '
          + 'doğrulayıcıya talep üzerine iletilir. Boş kalan satırlar için fatura numarası ya da sayaç no elle yazılır.'
        : 'Son sütun tesis tarafından doldurulur: her satır için fatura numarası, sayaç no ya da '
          + 'dosya referansı yazılır.')
      + ' Doğrulayıcı bu listeden örnekleme yaparak kayıtları ister.</p>'
      + '<h3>8.2 Hazır bulundurulacak belgeler</h3><ol class="docs">'
      + docs.map(function (d) { return '<li>' + esc(d) + '</li>'; }).join('') + '</ol>',
    'Doğrulama, beyanın kayıtlarla izlenebilmesine dayanır. Bu ek, hesaptaki her rakamın hangi belgeye '
      + 'dayandığını gösterecek şekilde doldurulur.');
  }

  // ---- 9. Doğrulama talebi
  function verificationClause(c) {
    var I = c.I, M = c.M;
    return clause(9, 'Doğrulama talebi', kv([
      ['Talep edilen güvence seviyesi', esc(M.ISO_ASSURANCE[I.assurance])],
      ['Önemlilik eşiği', pc(I.materialityPct, 0)],
      ['Hedeflenen kullanıcı', dash(I.intendedUser)],
      ['Uygulanacak doğrulama standardı', 'ISO 14064-3:2019'],
      ['Doğrulayıcı kuruluşta aranan nitelik', 'ISO 14065 / ISO/IEC 17029 kapsamında TÜRKAK ya da IAF karşılıklı tanıma anlaşması üyesi bir akreditasyon kurumunca akredite olması']
    ]) + '<p class="note"><b>Süreç.</b> Doğrulayıcı kuruluşla sözleşme imzalanır; doğrulama ekibi (en az bir baş doğrulayıcı '
      + 've bir doğrulayıcı) stratejik analiz, risk değerlendirmesi ve saha incelemesi yapar; bulgular kapatıldıktan sonra '
      + 'taslak doğrulama raporu, sürece girmemiş bağımsız bir baş doğrulayıcı tarafından gözden geçirilir ve doğrulama '
      + 'görüşü düzenlenir. Bu son adım doğrulayıcı kuruluşun kendi iç kalite kontrolüdür; tesisin ayrıca bir denetçi '
      + 'onayı alması gerekmez.</p>',
    'ISO 14064-1 Madde 9.3.1: beyanın hangi güvence seviyesinde ve hangi önemlilik eşiğiyle doğrulanacağı belirtilir.');
  }

  // ---- 10. Sorumlu taraf beyanı
  function assertionClause(c) {
    var h = c.h, I = c.I;
    var per = isNum(h.year) ? '1 Ocak – 31 Aralık ' + h.year : '[dönem]';
    return clause(10, 'Sorumlu taraf beyanı ve onay',
      '<div class="assert"><p>Aşağıda imzası bulunan, <b>' + dash(I.orgName || h.name) + '</b> adına beyan ederim ki:</p>'
      + '<ul class="plain">'
      + '<li>' + esc(per) + ' dönemini kapsayan bu sera gazı envanteri, ISO 14064-1:2018\'in rapor içeriği yapısına '
      + 'göre hazırlanmıştır. Kategori 3, 5 ve 6 için bu dosyada veri ya da gerekçelendirilmiş hariç tutma beyanı '
      + 'bulunmadığından envanter, standardın eksiksizlik ilkesini bu haliyle karşılamamaktadır.</li>'
      + '<li>Raporlanan toplam <b>' + t1(c.buckets.total) + ' t' + CO2E + '</b> (Kategori 1, 2 ve 4; konum bazlı) değeri, '
      + 'kuruluşun kayıtlarındaki faaliyet verilerine dayanmaktadır.</li>'
      + '<li>Beyana esas kayıtlar doğrulama ekibinin incelemesine açıktır ve talep edilen ek kanıtlar sağlanacaktır.</li>'
      + '<li>Bilgim dahilinde, bu dosyada bildirilen kapsam içindeki veriler kuruluşumuzun kayıtlarıyla tutarlıdır.</li>'
      + '</ul>'
      + '<div class="sign"><div><span>Ad soyad</span><b>' + dash(I.responsibleName) + '</b></div>'
      + '<div><span>Unvan</span><b>' + dash(I.responsibleTitle) + '</b></div>'
      + '<div><span>Tarih</span><b></b></div>'
      + '<div><span>İmza ve kaşe</span><b></b></div></div></div>',
    'Doğrulayıcı, kuruluşun üst yönetimince onaylanmış bir beyanı doğrular. İmzasız hesap çıktısı doğrulamaya alınmaz.');
  }

  // ---------------------------------------------------------------- stil
  /* Çekince her sayfada görünmeli: PDF sekiz on sayfa sürüyor ve kapak atılıp
     ortadaki tablolar ayrı gönderildiğinde belge çekincesiz görünüyordu.
     position:fixed, yazdırmada her sayfada tekrar eder. */
  function css(reportId) {
    return '@page{size:A4;margin:18mm 16mm}'
      + '*{box-sizing:border-box}'
      + 'body{margin:0;background:#EFEDE6;color:#10231B;font-family:"DM Sans",system-ui,-apple-system,"Segoe UI",Arial,sans-serif;font-size:10.5pt;line-height:1.55}'
      + '.sheet{max-width:210mm;margin:0 auto;background:#fff;padding:20mm 18mm}'
      + '.bar{position:sticky;top:0;z-index:5;background:#1A4A3A;color:#F3F8F4;padding:10px 18px;display:flex;gap:12px;align-items:center;justify-content:space-between;flex-wrap:wrap}'
      + '.bar b{font-weight:600;font-size:14px}'
      + '.bar button{font:inherit;font-size:13px;font-weight:600;border:1px solid rgba(255,255,255,.45);background:transparent;color:#F3F8F4;border-radius:8px;padding:7px 14px;cursor:pointer}'
      + '.bar button.p{background:#B89847;border-color:#B89847;color:#1F1803}'
      + 'h1{font-size:21pt;line-height:1.15;margin:0 0 6px;font-weight:600;letter-spacing:-.02em}'
      + '.sub{margin:0 0 18px;color:#53665C;font-size:11pt}'
      + '.sub2{display:inline-block;margin-top:6px;font-size:9pt;color:#A4352A}'
      + '.stamp{display:inline-block;border:1.5px solid #A4352A;color:#A4352A;border-radius:6px;padding:5px 12px;font-size:9pt;font-weight:700;letter-spacing:.06em;text-transform:uppercase;margin-bottom:14px}'
      + '.idbox{border:1px solid #D9D3C6;border-radius:10px;padding:12px 16px;margin:0 0 20px;background:#F7F5F0}'
      + '.cl{margin:0 0 20px;break-inside:avoid}'
      + '.cl h2{font-size:13pt;font-weight:600;margin:22px 0 8px;padding-bottom:6px;border-bottom:2px solid #1A4A3A;display:flex;gap:10px;align-items:baseline}'
      + '.cn{display:inline-grid;place-items:center;min-width:24px;height:24px;border-radius:6px;background:#1A4A3A;color:#fff;font-size:10pt;font-weight:700}'
      + '.cl h3{font-size:10.5pt;font-weight:700;margin:16px 0 6px}'
      + '.lead{margin:0 0 10px;color:#53665C;font-size:9pt;font-style:italic;border-left:2px solid #BBD5C9;padding-left:10px}'
      + '.kv{margin:0;display:grid;grid-template-columns:minmax(150px,34%) 1fr}'
      + '.kv>div{display:contents}'
      + '.kv dt{border-top:1px solid #E6E1D7;padding:7px 10px 7px 0;color:#53665C;font-size:9pt;font-weight:600}'
      + '.kv dd{border-top:1px solid #E6E1D7;padding:7px 0;margin:0;font-size:9.5pt}'
      + 'table.t{border-collapse:collapse;width:100%;font-size:9pt;margin:8px 0}'
      + 'table.t th,table.t td{border-bottom:1px solid #E6E1D7;padding:7px 8px;text-align:left;vertical-align:top}'
      + 'table.t thead th{background:#EFEDE6;font-size:8pt;text-transform:uppercase;letter-spacing:.05em;color:#53665C;font-weight:700}'
      + 'table.t .r{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}'
      + 'table.t tfoot td{border-top:2px solid #1A4A3A;background:#F7F5F0}'
      + 'table.cat td:first-child{width:30%}'
      + '.sm{font-size:8.5pt;color:#53665C;line-height:1.45}'
      + '.muted{color:#8A978F}'
      + '.todo{background:#FAF4E4;border:1px dashed #E4D7B2;border-radius:4px;padding:1px 7px;color:#6B5520;font-size:8.5pt;font-weight:600}'
      + '.note{font-size:8.5pt;color:#53665C;background:#F7F5F0;border-left:2px solid #BBD5C9;border-radius:0 6px 6px 0;padding:9px 12px;margin:10px 0 0}'
      + '.warn-box{font-size:9pt;color:#6B5520;background:#FAF4E4;border:1px solid #E4D7B2;border-radius:8px;padding:11px 14px;margin:12px 0 0}'
      + '.ok-line{font-size:9pt;color:#15713F;margin:4px 0}'
      + 'ul.plain{margin:6px 0;padding-left:18px;font-size:9.5pt}ul.plain li{margin:4px 0}'
      + 'ol.docs{margin:6px 0;padding-left:20px;font-size:9.5pt}ol.docs li{margin:5px 0}'
      + '.fill{display:block;border-bottom:1px solid #C9C2B4;min-width:70px;height:12px}'
      + '.assert{border:1px solid #D9D3C6;border-top:3px solid #1A4A3A;border-radius:10px;padding:16px 18px;background:#F7F5F0}'
      + '.assert p{margin:0 0 8px;font-size:9.5pt}'
      + '.sign{display:grid;grid-template-columns:1fr 1fr;gap:18px 26px;margin-top:22px}'
      + '.sign div{border-top:1px solid #10231B;padding-top:6px}'
      + '.sign span{display:block;font-size:8pt;color:#53665C;text-transform:uppercase;letter-spacing:.06em;font-weight:700}'
      + '.sign b{display:block;min-height:20px;font-size:10pt;font-weight:600;margin-top:3px}'
      + 'code{font-family:ui-monospace,Menlo,Consolas,monospace;font-size:8.5pt;background:#EFEDE6;padding:1px 5px;border-radius:4px}'
      + '.foot{margin-top:26px;padding-top:12px;border-top:1px solid #E6E1D7;font-size:8pt;color:#53665C;display:flex;gap:16px;justify-content:space-between;flex-wrap:wrap}'
      + '@media print{body{background:#fff}.sheet{padding:0;max-width:none}.bar{display:none}.cl{break-inside:auto}.cl h2{break-after:avoid}.sheet::after{content:"DOĞRULANMAMIŞ — doğrulama hazırlık dosyası · ' + esc(reportId) + '";position:fixed;bottom:4mm;left:0;right:0;text-align:center;font-size:7.5pt;letter-spacing:.06em;color:#A4352A}}';
  }

  function toolbar() {
    return '<div class="bar no-print"><b>ISO 14064-1 doğrulama dosyası</b>'
      + '<span><button type="button" class="p" onclick="window.print()">PDF olarak kaydet</button> '
      + '<button type="button" onclick="window.close()">Kapat</button></span></div>';
  }

  // ---------------------------------------------------------------- ana kurucu
  function canBuild(s, R) {
    if (!R || !R.started) { return { ok: false, reason: 'Önce 1. adımda tesis verilerinizi girin.' }; }
    if (!R.usable) { return { ok: false, reason: 'Hesap için yeterli veri yok: en az bir enerji satırı ve alan bilgisi gerekir.' }; }
    return { ok: true };
  }

  function build(s, R, opts) {
    opts = opts || {};
    var M = NS.model, h = s.hotel, I = h.iso || M.emptyIso();
    var seg = (root.BENCH && root.BENCH.segments || []).filter(function (x) { return x.id === h.segment; })[0];
    var c = {
      s: s, R: R, h: h, I: I, M: M,
      buckets: byCategory(R),
      docCount: M.rowDocCount ? M.rowDocCount(s) : 0,
      segmentLabel: seg ? seg.tr : h.segment
    };
    var now = opts.generatedAt || new Date();
    var reportId = opts.reportId || ('ISO-' + (isNum(h.year) ? h.year : 'XXXX') + '-'
      + String((R.result && R.result.dataSha256) || '000000').slice(0, 6).toUpperCase());

    var head = '<h1>Sera Gazı Beyanı</h1>'
      + '<p class="sub">' + esc(h.name || 'Tesis') + (h.city ? ' · ' + esc(h.city) : '')
      + ' — ' + (isNum(h.year) ? h.year + ' raporlama yılı' : 'raporlama yılı girilmedi') + '<br>'
      + '<span class="sub2">Doğrulayıcı kuruluşa sunulmak üzere hazırlanmış beyan taslağı. '
      + 'Doğrulanmadan önce reklam ya da müşteri iddiası olarak kullanılamaz.</span></p>'
      + '<div class="stamp">Doğrulanmamış — doğrulama hazırlık dosyası</div>'
      + '<div class="idbox">' + kv([
        ['Belge', 'ISO 14064-1:2018 Madde 9 rapor içeriğine göre düzenlenmiş doğrulama hazırlık dosyası — '
          + 'standarda uygunluk beyanı değildir'],
        ['Belge no', esc(reportId)],
        ['Hazırlanma tarihi', dateTr(now)],
        ['Hazırlayan araç', 'Commited Turizm Karbon Hesaplayıcısı ' + esc(M.APP_VERSION)],
        ['Bu dosyanın doğrulama durumu', '<b>Doğrulanmamıştır.</b> Bu dosya bir doğrulama görüşü değildir.'],
        ['Tesisin beyan ettiği önceki doğrulama', esc(M.VERIFY[h.verify] || '—')
          + ' <span class="sm">(tesis beyanı; bu dosya kapsamında kanıtlanmamıştır)</span>']
      ]) + '</div>'
      + (opts.sample ? '<p class="warn-box"><b>Örnek veri.</b> Bu dosya gösterim amaçlı örnek tesis verisiyle üretilmiştir; '
        + 'gerçek bir tesisin beyanı değildir ve doğrulamaya sunulamaz.</p>' : '');

    var body = orgClause(c) + boundaryClause(c) + categoryClause(c) + periodClause(c)
      + methodClause(c) + resultClause(c) + qualityClause(c) + evidenceClause(c)
      + verificationClause(c) + assertionClause(c);

    var foot = '<div class="foot"><span>' + esc(reportId) + ' · ' + esc(h.name || '') + '</span>'
      + '<span>Commited Turizm Karbon Hesaplayıcısı ' + esc(M.APP_VERSION) + ' · commitedevents.app</span></div>';

    return '<!doctype html><html lang="tr"><head><meta charset="utf-8">'
      + '<meta name="viewport" content="width=device-width,initial-scale=1">'
      + '<title>ISO 14064-1 Sera Gazı Beyanı — ' + esc(h.name || 'Tesis') + '</title>'
      + '<meta name="robots" content="noindex">'
      + '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=DM+Sans:opsz,wght@9..40,300..800&display=swap">'
      + '<style>' + css(reportId) + '</style></head><body>'
      + (opts.toolbar === false ? '' : toolbar())
      + '<main class="sheet">' + head + body + foot + '</main></body></html>';
  }

  NS.iso14064 = { build: build, canBuild: canBuild, CATEGORIES: CATEGORIES, byCategory: byCategory, categoryOf: categoryOf };
})(typeof globalThis !== 'undefined' ? globalThis : self);
