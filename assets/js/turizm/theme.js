/* =====================================================================
   AÇIK / KOYU TEMA ANAHTARI
   ---------------------------------------------------------------------
   Sayfa varsayılan olarak işletim sisteminin tercihine uyar. Kullanıcı
   anahtara basınca tercih <html data-theme="light|dark"> olarak sabitlenir
   ve localStorage'da saklanır; aynı düğmeye tekrar basmak sistem tercihine
   geri döndürür.

   Renkler burada YOK: iki tema da assets/css/theme-sea.css içinde tanımlıdır.
   Bu dosya yalnız data-theme özniteliğini yönetir.

   Ekranın ilk boyanmasında yanıp sönmeyi önleyen kısa betik sayfanın
   <head> bölümündedir; bu dosya yalnız düğmeleri bağlar.
   ===================================================================== */
(function (root) {
  'use strict';
  var doc = root.document;
  var KEY = 'commited.theme';
  var MQ = root.matchMedia ? root.matchMedia('(prefers-color-scheme: dark)') : null;

  function stored() {
    try { var v = root.localStorage.getItem(KEY); return (v === 'light' || v === 'dark') ? v : null; }
    catch (e) { return null; }
  }
  function save(v) {
    try { if (v) { root.localStorage.setItem(KEY, v); } else { root.localStorage.removeItem(KEY); } }
    catch (e) { /* gizli sekmede yazılamaz; tema yine de bu oturumda çalışır */ }
  }
  /** Ekranda o an görünen tema: elle seçilmişse o, değilse sistemin tercihi. */
  function effective() {
    var s = stored();
    if (s) { return s; }
    return MQ && MQ.matches ? 'dark' : 'light';
  }
  function paint() {
    var s = stored();
    if (s) { doc.documentElement.setAttribute('data-theme', s); }
    else { doc.documentElement.removeAttribute('data-theme'); }
    var now = effective();
    var btns = doc.querySelectorAll('[data-theme-set]');
    for (var i = 0; i < btns.length; i++) {
      btns[i].setAttribute('aria-pressed', String(btns[i].getAttribute('data-theme-set') === now));
    }
  }
  function set(v) {
    // Zaten elle seçili olan düğmeye basmak sistem tercihine döndürür
    save(stored() === v ? null : v);
    paint();
  }

  function start() {
    var host = doc.querySelector('.theme-sw');
    if (host) {
      host.addEventListener('click', function (ev) {
        var b = ev.target.closest ? ev.target.closest('[data-theme-set]') : null;
        if (b) { set(b.getAttribute('data-theme-set')); }
      });
    }
    // Elle seçim yokken sistem tercihi değişirse düğmeler de güncellensin
    if (MQ && MQ.addEventListener) { MQ.addEventListener('change', paint); }
    else if (MQ && MQ.addListener) { MQ.addListener(paint); }
    paint();
  }

  if (doc.readyState === 'loading') { doc.addEventListener('DOMContentLoaded', start); }
  else { start(); }

  var NS = root.TURIZM = root.TURIZM || {};
  NS.theme = { effective: effective, set: set, paint: paint };
})(typeof globalThis !== 'undefined' ? globalThis : self);
