/* =====================================================================
   Turizm hesaplayıcısı — YÖNETİCİ BİLDİRİMİ  (assets/js/turizm/notify.js)
   Hesaplayıcıya yeni üye kaydolunca ya da bir üye giriş yapınca yöneticiye anında e-posta gider.
   - Gönderim: FormSubmit (ücretsiz form → e-posta servisi; Rotary bağış bildirimleriyle aynı servis ve
     aynı, daha önce etkinleştirilmiş adres). Sunucu ya da ücretli servis gerekmez.
   - Ne zaman: yeni üyelik (e-posta/şifre ya da Google ile ilk profil) ve kullanıcının kendisinin yaptığı
     giriş (Giriş yap / Google ile devam et). Tarayıcının hatırladığı oturumla sayfanın yeniden açılması
     bildirim GÖNDERMEZ (her ziyarette e-posta yağmasın diye).
   - Kullanıcıya hiçbir e-posta gitmez (FormSubmit'in otomatik yanıtı kullanılmaz). "email" alanı
     yöneticinin "Yanıtla" dediğinde üyeye yazabilmesi içindir.
   - Gönderim başarısız olursa sessizce geçer: üyelik ve hesaplayıcı etkilenmez.
   Saf işlevler (buildPayload, takePending) birim testinde denenir: tests/unit/turizm-notify.test.mjs
   ===================================================================== */
export const ADMIN_EMAIL = "levent.koseoglu@commited.app";
export const ENDPOINT = "https://formsubmit.co/ajax/" + ADMIN_EMAIL;
const PENDING_KEY = "turizm.pendingLogin";
const PENDING_MAX_MS = 10 * 60 * 1000;      // 10 dakikadan eski "giriş yapılıyor" işareti sayılmaz

const TYPE_TR = { otel: "Otel / tatil köyü", pansiyon: "Butik otel / pansiyon", acente: "Acente / tur operatörü", diger: "Diğer" };
const METHOD_TR = { password: "E-posta ve şifre", google: "Google" };

const s = (v) => (v === null || v === undefined || String(v).trim() === "" ? "-" : String(v).trim().slice(0, 200));

export function fmtIstanbul(date) {
  try { return date.toLocaleString("tr-TR", { timeZone: "Europe/Istanbul", dateStyle: "long", timeStyle: "short" }) + " (TSİ)"; }
  catch (e) { return date.toISOString(); }
}

/** event: 'register' | 'login'; method: 'password' | 'google' */
export function buildPayload({ event, method, user, profile, lang, page, now }) {
  const p = profile || {};
  const u = user || {};
  const name = s(p.name || u.displayName);
  const isReg = event === "register";
  return {
    _subject: (isReg ? "🆕 Yeni üye: " : "🔑 Giriş yapıldı: ") + name + " (Turizm Karbon Hesaplayıcı)",
    _template: "table",
    _captcha: "false",
    "Olay": isReg ? "Yeni üyelik" : "Üye girişi",
    "Tesis / işletme": name,
    "İşletme türü": TYPE_TR[p.type] || s(p.type),
    "Şehir": s(p.city),
    email: s(u.email),
    "Giriş yöntemi": METHOD_TR[method] || s(method),
    "E-posta doğrulandı": u.emailVerified ? "Evet" : "Hayır",
    "Tarih": fmtIstanbul(now || new Date()),
    "Dil": lang === "en" ? "English" : "Türkçe",
    "Sayfa": s(page),
    "Kaynak": "Turizm Karbon Hesaplayıcı (commitedevents.app)"
  };
}

/* "Kullanıcı giriş düğmesine bastı" işareti. sessionStorage'da durur ki Google'ın yönlendirmeli girişinden
   (sayfa yeniden yüklenir) sonra da bilinsin. */
export function markPending(method, store = globalThis.sessionStorage) {
  try { store.setItem(PENDING_KEY, JSON.stringify({ method, at: Date.now() })); } catch (e) { /* özel mod */ }
}
export function clearPending(store = globalThis.sessionStorage) {
  try { store.removeItem(PENDING_KEY); } catch (e) { /* yok */ }
}
/** İşaret varsa ve tazeyse yöntemini döndürür ve siler; yoksa null. */
export function takePending(store = globalThis.sessionStorage, nowMs = Date.now()) {
  let v = null;
  try { v = JSON.parse(store.getItem(PENDING_KEY) || "null"); } catch (e) { v = null; }
  clearPending(store);
  if (!v || !v.method || typeof v.at !== "number" || nowMs - v.at > PENDING_MAX_MS || nowMs < v.at - 60000) return null;
  return v.method;
}

/** Bildirimi gönderir; aynı oturumda aynı olay için ikinci kez göndermez. Hata fırlatmaz. */
const sent = new Set();
export async function notifyAdmin(opts, fetchFn = globalThis.fetch) {
  try {
    const key = opts.event + ":" + ((opts.user && opts.user.uid) || "");
    if (sent.has(key)) return false;
    sent.add(key);
    const body = buildPayload(opts);
    const res = await fetchFn(ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(body)
    });
    return !!(res && res.ok);
  } catch (e) {
    console.warn("Yönetici bildirimi gönderilemedi", e);
    return false;
  }
}
