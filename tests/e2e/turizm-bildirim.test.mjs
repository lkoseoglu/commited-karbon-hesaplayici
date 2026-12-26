// Yönetici bildirimi (notify.js): yeni üyelikte ve kullanıcının kendi girişinde yöneticiye anında e-posta.
// FormSubmit istekleri helpers.mjs içinde yakalanır (page.mails); gerçek adrese hiçbir şey gitmez.
//   node --test tests/e2e/turizm-bildirim.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { serve, launch, newPage } from './helpers.mjs';

const PAGE = 'turizm-karbon-hesaplayici.html';
const ADMIN = 'https://formsubmit.co/ajax/levent.koseoglu@commited.app';
const { srv, base } = await serve();
const browser = await launch();
test.after(async () => { await browser.close(); srv.close(); });

async function open(init) {
  const p = await newPage(browser, { width: 1280, height: 900 });
  if (init) await p.addInitScript(init.fn, init.arg);
  await p.goto(base + PAGE, { waitUntil: 'load' });
  await p.waitForFunction(() => !!window.__tour && window.__tour.account() !== 'none');
  return p;
}
const waitMails = (p, n) => p.waitForFunction(() => true).then(async () => {
  for (let i = 0; i < 40 && p.mails.length < n; i++) await p.waitForTimeout(100);
  return p.mails;
});

test('yeni üyelik (e-posta ile): yöneticiye tek bir "Yeni üyelik" e-postası gider, üyeye gitmez', async () => {
  const p = await open();
  await p.click('[data-auth="register"]');
  await p.fill('#r_name', 'Deniz Otel'); await p.selectOption('#r_type', 'pansiyon'); await p.fill('#r_city', 'Bodrum');
  await p.fill('#r_email', 'yeni@otel.test'); await p.fill('#r_pass', 'gizli123');
  await p.check('#r_kvkk'); await p.click('#authSubmit');
  await p.waitForFunction(() => window.__tour.account() === 'user');
  const m = await waitMails(p, 1);
  await p.waitForTimeout(400);
  assert.equal(m.length, 1, 'tam bir bildirim beklenir');
  assert.equal(m[0].url, ADMIN);
  const b = m[0].body;
  assert.equal(b['Olay'], 'Yeni üyelik');
  assert.equal(b['Tesis / işletme'], 'Deniz Otel');
  assert.equal(b['İşletme türü'], 'Butik otel / pansiyon');
  assert.equal(b['Şehir'], 'Bodrum');
  assert.equal(b.email, 'yeni@otel.test');
  assert.equal(b['Giriş yöntemi'], 'E-posta ve şifre');
  assert.match(b._subject, /Yeni üye: Deniz Otel/);
  assert.ok(!('_autoresponse' in b) && !('_cc' in b), 'üyeye ya da başka adrese e-posta gitmemeli');
  assert.ok(!Object.values(b).some((v) => String(v).includes('gizli123')), 'şifre gönderilmemeli');
  assert.deepEqual(p.errors, []);
  await p.context().close();
});

test('giriş (e-posta ile): "Üye girişi" e-postası tesis bilgileriyle gider; hatalı şifrede gitmez', async () => {
  const p = await open({ fn: () => {
    window.__fbTest = { users: { 'kayitli@otel.test': 'gizli123' }, current: null, listeners: [], calls: [],
      db: { 'firms/u_kayitlioteltest': { name: 'Kayıtlı Otel', type: 'otel', city: 'Antalya', email: 'kayitli@otel.test', source: 'turizm-karbon-hesaplayici' } } };
  } });
  await p.click('[data-auth="login"]');
  await p.fill('#r_email', 'kayitli@otel.test'); await p.fill('#r_pass', 'yanlis1');
  await p.click('#authSubmit');
  await p.waitForFunction(() => document.getElementById('authErr').textContent.length > 0);
  await p.waitForTimeout(300);
  assert.equal(p.mails.length, 0, 'hatalı şifrede bildirim gitmemeli');
  await p.fill('#r_pass', 'gizli123'); await p.click('#authSubmit');
  await p.waitForFunction(() => window.__tour.account() === 'user');
  const m = await waitMails(p, 1);
  await p.waitForTimeout(400);
  assert.equal(m.length, 1);
  assert.equal(m[0].body['Olay'], 'Üye girişi');
  assert.equal(m[0].body['Tesis / işletme'], 'Kayıtlı Otel');
  assert.equal(m[0].body['Şehir'], 'Antalya');
  assert.equal(m[0].body['Giriş yöntemi'], 'E-posta ve şifre');
  assert.match(m[0].body._subject, /Giriş yapıldı: Kayıtlı Otel/);
  assert.deepEqual(p.errors, []);
  await p.context().close();
});

test('hatırlanan oturumla sayfayı yeniden açmak bildirim göndermez', async () => {
  const p = await open({ fn: () => {
    const m = { uid: 'u_uye', email: 'uye@otel.test', emailVerified: true };
    window.__fbTest = { users: { [m.email]: 'gizli123' }, current: m, listeners: [], calls: [],
      db: { ['firms/' + m.uid]: { name: 'Test Oteli', type: 'otel', city: 'Muğla', email: m.email, source: 'turizm-karbon-hesaplayici' } } };
  } });
  assert.equal(await p.evaluate(() => window.__tour.account()), 'user');
  await p.waitForTimeout(800);
  assert.equal(p.mails.length, 0);
  await p.context().close();
});

test('Google ile ilk giriş: profil tamamlanınca "Yeni üyelik" (Google) gider; sonraki Google girişi "Üye girişi"', async () => {
  const g = { uid: 'u_google', email: 'g@otel.test', emailVerified: true, displayName: 'Ayşe', providerData: [{ providerId: 'google.com' }] };
  const p = await open({ fn: (u) => { window.__fbTest = { users: {}, current: null, listeners: [], calls: [], db: {}, popupUser: u }; }, arg: g });
  await p.click('[data-auth="register"]');
  await p.click('#authGoogle');
  await p.waitForSelector('#profForm:not([hidden])');
  await p.waitForTimeout(300);
  assert.equal(p.mails.length, 0, 'profil tamamlanmadan bildirim gitmez');
  await p.fill('#pf_name', 'Zeytin Pansiyon'); await p.fill('#pf_city', 'Ayvalık'); await p.check('#pf_kvkk');
  await p.click('#profSave');
  let m = await waitMails(p, 1);
  assert.equal(m.length, 1);
  assert.equal(m[0].body['Olay'], 'Yeni üyelik');
  assert.equal(m[0].body['Giriş yöntemi'], 'Google');
  assert.equal(m[0].body['Tesis / işletme'], 'Zeytin Pansiyon');
  // çıkış yapıp tekrar Google ile giriş
  await p.click('[data-act="logout"]');
  await p.waitForFunction(() => window.__tour.account() === 'guest');
  await p.click('[data-auth="login"]');
  await p.click('#authGoogle');
  await p.waitForFunction(() => window.__tour.account() === 'user');
  m = await waitMails(p, 2);
  await p.waitForTimeout(300);
  assert.equal(m.length, 2);
  assert.equal(m[1].body['Olay'], 'Üye girişi');
  assert.equal(m[1].body['Giriş yöntemi'], 'Google');
  assert.deepEqual(p.errors, []);
  await p.context().close();
});

test('Aydınlatma Metni bağlantıları turizm hesaplayıcısına özel metne açılır; metin bildirimi ve yurt dışı aktarımı anlatır', async () => {
  const p = await open();
  const hrefs = await p.$$eval('a', (as) => as.filter((a) => a.textContent.trim() === 'Aydınlatma Metni').map((a) => a.getAttribute('href')));
  assert.equal(hrefs.length, 3);
  assert.ok(hrefs.every((h) => h === 'turizm-aydinlatma-metni.html'), hrefs.join(', '));
  await p.goto(base + 'turizm-aydinlatma-metni.html', { waitUntil: 'load' });
  const body = await p.textContent('body');
  for (const s of ['Commited Danışmanlık A.Ş.', 'Yönetici bildirimi', 'FormSubmit', 'Firebase', 'yurt dışına aktarılmaktadır', '11. maddesi']) assert.ok(body.includes(s), s);
  assert.deepEqual(p.errors, []);
  await p.context().close();
});
