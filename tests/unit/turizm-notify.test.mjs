// notify.js: e-posta içeriği ve "kullanıcı giriş yaptı" işareti
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildPayload, markPending, takePending, notifyAdmin, ENDPOINT } from '../../assets/js/turizm/notify.js';

const mem = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };

test('buildPayload: yeni üye e-postası tesis bilgilerini Türkçe başlıklarla taşır', () => {
  const b = buildPayload({ event: 'register', method: 'google', user: { email: 'a@b.test', emailVerified: true },
    profile: { name: 'Mavi Otel', type: 'otel', city: 'İzmir' }, lang: 'en', page: 'https://x/y.html', now: new Date('2026-12-26T12:00:00Z') });
  assert.equal(b['Olay'], 'Yeni üyelik');
  assert.equal(b['Tesis / işletme'], 'Mavi Otel');
  assert.equal(b['İşletme türü'], 'Otel / tatil köyü');
  assert.equal(b['Giriş yöntemi'], 'Google');
  assert.equal(b['E-posta doğrulandı'], 'Evet');
  assert.equal(b['Dil'], 'English');
  assert.equal(b.email, 'a@b.test');
  assert.match(b['Tarih'], /15:00/);                         // İstanbul saati (UTC+3)
  assert.equal(b._template, 'table');
  assert.ok(!('_autoresponse' in b));
});

test('buildPayload: eksik alanlar "-" olur', () => {
  const b = buildPayload({ event: 'login', method: 'password', user: {}, profile: null });
  assert.equal(b['Olay'], 'Üye girişi');
  assert.equal(b['Tesis / işletme'], '-');
  assert.equal(b['Şehir'], '-');
  assert.equal(b.email, '-');
});

test('takePending: işaret bir kez okunur; 10 dakikadan eskisi sayılmaz', () => {
  const s = mem();
  assert.equal(takePending(s), null);
  markPending('google', s);
  assert.equal(takePending(s), 'google');
  assert.equal(takePending(s), null);
  s.setItem('turizm.pendingLogin', JSON.stringify({ method: 'password', at: Date.now() - 11 * 60 * 1000 }));
  assert.equal(takePending(s), null);
  s.setItem('turizm.pendingLogin', 'bozuk');
  assert.equal(takePending(s), null);
});

test('notifyAdmin: yöneticinin adresine gönderir, aynı olayı ikinci kez göndermez, hata fırlatmaz', async () => {
  const calls = [];
  const f = async (url, o) => { calls.push([url, JSON.parse(o.body)]); return { ok: true }; };
  const u = { uid: 'x1', email: 'a@b.test' };
  assert.equal(await notifyAdmin({ event: 'register', method: 'password', user: u, profile: { name: 'A' } }, f), true);
  assert.equal(await notifyAdmin({ event: 'register', method: 'password', user: u, profile: { name: 'A' } }, f), false);
  assert.equal(calls.length, 1);
  assert.equal(calls[0][0], ENDPOINT);
  assert.equal(ENDPOINT, 'https://formsubmit.co/ajax/levent.koseoglu@commited.app');
  const bad = async () => { throw new Error('ağ yok'); };
  assert.equal(await notifyAdmin({ event: 'login', method: 'password', user: { uid: 'x2' } }, bad), false);
});
