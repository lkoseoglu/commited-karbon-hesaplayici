# commited-karbon-hesaplayici

Commited turizm karbon hesaplayıcıları — GitHub Pages ile yayınlanır, commitedevents.app'e iframe ile gömülür.

- `turizm-karbon-hesaplayici.html` — **Turizm Karbon Hesaplayıcı** v6 (otel + acente) — sitedeki sürüm: resmî HCMI v2.0
  motoru, Türkiye resmî elektrik faktörü, enerji defteri, Türkçe sayı girişi, veri kontrolü, NZMFH net sıfır patikası,
  kapaklı sürdürülebilirlik raporu ve tek sayfalık özet (PDF), karbon dışı göstergeler, otel paneli (yıllar arası takip);
  veri girişi üyelik ister (v6.3: ziyaretçi örneği, sonuçları ve paneli görebilir); Türkçe ve İngilizce
  (v6.4: sağ üstte `Türkçe | English`, doğrudan İngilizce bağlantı `?lang=en`);
  v7.0: ISO 14064-1 kurumsal karbon envanteri (veri talep formundaki yakıt, soğutucu cihaz, gübre, taşıma, seyahat,
  satın alma, demirbaş, hizmet ve atık kodu bölümleri; Adım 5 tablosu ve PDF raporda iki sayfa)
- `turizm-karbon-hesaplayici-v5.html` — önceki sürüm (arşiv, geri dönüş için)
- `kapsam3-karbon-hesaplayici.html` — **Kapsam 3 Karbon Hesaplayıcı** (turizm tedarik zinciri, 3.1 + 3.4)
- `turizm-admin.html` — **Yönetim paneli** (yalnız Commited yöneticileri): üyeler, otellerin sonuçları, satış fırsatları, Excel
- `karbon-admin.html` — Kapsam 3 faktör ayarları (yalnız yöneticiler)

Testler: `npm install && npm test && npm run test:e2e`

Yazılım ekibi için ayrıntılar: [README-yazilim-ekibi.md](README-yazilim-ekibi.md)
