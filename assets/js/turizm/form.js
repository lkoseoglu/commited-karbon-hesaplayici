/* =========================================================================
   Turizm hesaplayıcısı — FORM  (assets/js/turizm/form.js)
   -------------------------------------------------------------------------
   Ekrandaki alanları durum nesnesine bağlar. Kural basittir:
     <input data-bind="hotel.area.rooms" data-type="num">  →  state.hotel.area.rooms
   data-type: text | select | bool | radio | year | int | num | factor
     num/int/factor Türkçe yazımla okunur (1.480.000 · 12,5), alandan çıkınca biçimlenir.
     Okunamayan değer kırmızıyla işaretlenir ve hesaba BOŞ olarak girer (sessiz tahmin yok).
   Dinamik listeler (enerji defteri, YEK-G belgeleri, soğutucu gazlar, çamaşırhane enerjisi)
   burada çizilir; yapı değişince (satır ekle/sil, tür/birim değiştir) yeniden çizilir.
   Olaylar tek noktadan (olay devri) dinlenir; satırlar yeniden çizilse de bağ kopmaz.

   init({ state:()=>durum, changed:(yol, tür)=>void })
   Dışa: globalThis.TURIZM.form
   ========================================================================= */
(function (root) {
  'use strict';

  var NS = root.TURIZM = root.TURIZM || {};
  var doc = root.document;
  var U = null, M = null, api = null;
  var openRows = {};                       // ayrıntıları açık enerji satırları (yeniden çizimde korunur)

  var KIND = { num: 'amount', int: 'amount', factor: 'factor' };
  var QUICK = {
    grid: 'Şebeke elektriği', natural_gas: 'Doğal gaz', lpg: 'LPG', diesel_stat: 'Jeneratör / kazan motorini',
    fuel_oil_2: 'Fuel-oil (kalorifer)', diesel_mob: 'Araç motorini', gasoline_mob: 'Araç benzini',
    onsite_renew: 'GES öz tüketim', hot_water: 'Bölgesel ısıtma', ppa: 'PPA elektrik'
  };
  var QUICK_ORDER = ['grid', 'natural_gas', 'lpg', 'diesel_stat', 'fuel_oil_2', 'diesel_mob', 'gasoline_mob', 'onsite_renew', 'hot_water', 'ppa'];
  var MEASURE_GROUPS = [['verimlilik', 'Enerji verimliliği'], ['yenilenebilir', 'Yenilenebilir enerji ve elektrifikasyon'],
                        ['ulaşım', 'Ulaşım'], ['su-atık-gaz', 'Su, atık ve soğutucu gazlar']];
  var HEAT_GROUPS = { gas: 1, liquid: 1, solid: 1 };

  function st() { return api.state(); }
  function typeById(id) { return root.HCMI_DATA.energyTypes.filter(function (t) { return t.id === id; })[0] || null; }
  function isHeating(r) {
    if (r.heating === true || r.heating === false) { return r.heating; }
    return (root.MEASURES.heatingDefault || []).indexOf(r.typeId) >= 0;
  }

  // ------------------------------------------------------------------ okuma / gösterme
  function parseFor(input) {
    var type = input.getAttribute('data-type'), raw = input.value;
    if (type === 'text') { return { ok: true, value: raw }; }
    if (type === 'year') {
      var t = String(raw).trim();
      if (t === '') { return { ok: true, value: null }; }
      if (!/^\d{4}$/.test(t)) { return { ok: false, msg: '4 haneli bir yıl yazın, örn. 2025' }; }
      var y = +t;
      if (y < 1990 || y > 2100) { return { ok: false, msg: '1990 ile 2100 arasında bir yıl yazın' }; }
      return { ok: true, value: y };
    }
    var v = root.NUM.parse(raw, { kind: KIND[type] || 'amount' });
    if (v === null) { return { ok: true, value: null }; }
    if (typeof v !== 'number' || isNaN(v)) { return { ok: false, msg: 'Sayı yazın, örn. 1.480.000 veya 12,5' }; }
    var min = input.getAttribute('data-min'), max = input.getAttribute('data-max');
    if (min !== null && v < +min) { return { ok: false, msg: +min === 0 ? 'Negatif olamaz' : 'En az ' + root.NUM.format(+min, 2) + ' olabilir' }; }
    if (max !== null && v > +max) { return { ok: false, msg: 'En fazla ' + root.NUM.format(+max, 2) + ' olabilir' }; }
    if (type === 'int') { v = Math.round(v); }
    return { ok: true, value: v };
  }
  function display(type, v, input) {
    if (v === null || v === undefined) { return ''; }
    if (type === 'text' || type === 'select' || type === 'year') { return String(v); }
    if (typeof v !== 'number' || !isFinite(v)) { return ''; }
    var d = input && input.getAttribute('data-digits');
    if (type === 'int') { return root.NUM.format(v, 0); }
    if (type === 'factor') { return root.NUM.format(v, d ? +d : 6); }
    return root.NUM.format(v, d ? +d : 2);
  }

  function describedBy(input, id, on) {
    var list = (input.getAttribute('aria-describedby') || '').split(/\s+/).filter(Boolean).filter(function (x) { return x !== id; });
    if (on) { list.push(id); }
    if (list.length) { input.setAttribute('aria-describedby', list.join(' ')); } else { input.removeAttribute('aria-describedby'); }
  }
  function markInvalid(input, msg) {
    if (!input.id) { return; }
    var id = input.id + '-err', e = doc.getElementById(id);
    if (msg) {
      input.setAttribute('aria-invalid', 'true');
      if (!e) {
        e = U.h('span', { class: 'ferr', id: id });
        var anchor = input.closest('.inwrap') || input;
        anchor.parentNode.insertBefore(e, anchor.nextSibling);
      }
      e.textContent = msg;
      describedBy(input, id, true);
    } else {
      input.removeAttribute('aria-invalid');
      if (e) { e.parentNode.removeChild(e); }
      describedBy(input, id, false);
    }
  }

  // ------------------------------------------------------------------ olaylar
  function onInput(ev) {
    var t = ev.target;
    if (!t.matches || !t.matches('input[data-bind]')) { return; }
    var type = t.getAttribute('data-type');
    if (type === 'bool' || type === 'radio') { return; }
    var r = parseFor(t);
    markInvalid(t, r.ok ? null : r.msg);
    var path = t.getAttribute('data-bind');
    M.setPath(st(), path, r.ok ? r.value : null);
    api.changed(path, 'input');
  }

  function onBlur(ev) {
    var t = ev.target;
    if (!t.matches || !t.matches('input[data-bind]')) { return; }
    var type = t.getAttribute('data-type');
    if (type === 'text') {
      var tv = t.value.trim();
      if (tv !== t.value) { t.value = tv; M.setPath(st(), t.getAttribute('data-bind'), tv); api.changed(t.getAttribute('data-bind'), 'change'); }
      return;
    }
    if (type === 'bool' || type === 'radio') { return; }
    var r = parseFor(t);
    if (r.ok) { t.value = display(type, r.value, t); markInvalid(t, null); }
  }

  function onChange(ev) {
    var t = ev.target, s = st(), i;
    if (t.hasAttribute('data-row-type')) {
      i = +t.getAttribute('data-row-type');
      var row = s.hotel.energy[i]; if (!row) { return; }
      M.setRowType(row, t.value);
      renderLedger(); focusId('et-' + row.id); api.changed('hotel.energy.' + i + '.typeId', 'structure'); return;
    }
    if (t.hasAttribute('data-row-unit')) {
      i = +t.getAttribute('data-row-unit');
      var r2 = s.hotel.energy[i]; if (!r2) { return; }
      M.setRowUnit(r2, t.value);
      renderLedger(); focusId('eu-' + r2.id); api.changed('hotel.energy.' + i + '.unit', 'structure'); return;
    }
    if (t.hasAttribute('data-heating')) {
      i = +t.getAttribute('data-heating');
      if (s.hotel.energy[i]) { s.hotel.energy[i].heating = !!t.checked; api.changed('hotel.energy.' + i + '.heating', 'change'); }
      return;
    }
    if (t.hasAttribute('data-measure')) {
      var id = t.getAttribute('data-measure'), order = root.MEASURES.order;
      var set = {}; s.hotel.measures.forEach(function (k) { set[k] = true; });
      if (t.checked) { set[id] = true; } else { delete set[id]; }
      s.hotel.measures = order.filter(function (k) { return set[k]; });
      api.changed('hotel.measures', 'change'); return;
    }
    if (t.hasAttribute('data-tax')) {
      var k = t.getAttribute('data-tax');
      if (t.checked) { s.hotel.taxonomy[k] = true; } else { delete s.hotel.taxonomy[k]; }
      api.changed('hotel.taxonomy', 'change'); return;
    }
    if (t.hasAttribute('data-laundry-type')) {
      i = +t.getAttribute('data-laundry-type');
      if (s.hotel.laundry.items[i]) { M.setLaundryItemType(s.hotel.laundry.items[i], t.value); renderLaundry(); focusId('lt-' + i); api.changed('hotel.laundry.items', 'structure'); }
      return;
    }
    if (t.hasAttribute('data-laundry-unit')) {
      i = +t.getAttribute('data-laundry-unit');
      if (s.hotel.laundry.items[i]) { M.setLaundryItemUnit(s.hotel.laundry.items[i], t.value); renderLaundry(); focusId('lu-' + i); api.changed('hotel.laundry.items', 'structure'); }
      return;
    }
    if (t.id === 'add_type') {
      var v = t.value; if (!v) { return; }
      var nr = M.addEnergyRow(s, v);
      renderLedger();
      if (nr) { focusId('ea-' + nr.id); api.changed('hotel.energy', 'structure'); }
      return;
    }
    if (!t.matches('[data-bind]')) { return; }
    var type = t.getAttribute('data-type'), path = t.getAttribute('data-bind'), val;
    if (type === 'bool') { val = !!t.checked; }
    else if (type === 'radio') { if (!t.checked) { return; } val = t.value; }
    else if (type === 'select') { val = t.value; }
    else { return; }                       // metin alanları "input" olayında işlenir
    M.setPath(s, path, val);
    // satırın alanlarını değiştiren seçim (ör. seyahat türü konaklama olunca gece ve ülke alanı)
    if (t.getAttribute('data-rerender') === 'travel') { var fid = t.id; renderTravel(); focusId(fid); api.changed(path, 'structure'); return; }
    api.changed(path, 'change');
  }

  function onClick(ev) {
    var b = ev.target.closest ? ev.target.closest('button') : null;
    if (!b) { return; }
    var s = st(), i;
    if (b.hasAttribute('data-row-del')) {
      i = +b.getAttribute('data-row-del');
      var removed = s.hotel.energy.splice(i, 1)[0];
      if (removed) { delete openRows[removed.id]; }
      renderLedger();
      var next = s.hotel.energy[i] || s.hotel.energy[i - 1];
      focusId(next ? 'ed-del-' + next.id : 'add_type');
      api.changed('hotel.energy', 'structure');
      U.toast((removed ? M.typeLabel(removed.typeId) : 'Satır') + ' silindi');
      return;
    }
    if (b.hasAttribute('data-row-more')) {
      var rid = b.getAttribute('data-row-more'), panel = doc.getElementById('ed-' + rid);
      if (!panel) { return; }
      panel.hidden = !panel.hidden; openRows[rid] = !panel.hidden;
      b.setAttribute('aria-expanded', String(!panel.hidden));
      return;
    }
    if (b.hasAttribute('data-quick')) {
      var nr = M.addEnergyRow(s, b.getAttribute('data-quick'));
      renderLedger();
      if (nr) { focusId('ea-' + nr.id); api.changed('hotel.energy', 'structure'); }
      return;
    }
    if (b.id === 'add_market') { if (M.addMarket(s)) { renderMarket(); focusId('mk-k-' + (s.hotel.market.length - 1)); api.changed('hotel.market', 'structure'); } return; }
    if (b.hasAttribute('data-del-market')) { s.hotel.market.splice(+b.getAttribute('data-del-market'), 1); renderMarket(); focusId('add_market'); api.changed('hotel.market', 'structure'); return; }
    if (b.id === 'add_ref') { if (M.addRefrigerant(s)) { renderRefs(); focusId('rk-' + (s.hotel.refrigerants.items.length - 1)); api.changed('hotel.refrigerants', 'structure'); } return; }
    if (b.hasAttribute('data-del-ref')) { s.hotel.refrigerants.items.splice(+b.getAttribute('data-del-ref'), 1); renderRefs(); focusId('add_ref'); api.changed('hotel.refrigerants', 'structure'); return; }
    if (b.id === 'add_laundry') { if (M.addLaundryItem(s, 'grid')) { renderLaundry(); focusId('lk-' + (s.hotel.laundry.items.length - 1)); api.changed('hotel.laundry.items', 'structure'); } return; }
    if (b.hasAttribute('data-del-laundry')) { s.hotel.laundry.items.splice(+b.getAttribute('data-del-laundry'), 1); renderLaundry(); focusId('add_laundry'); api.changed('hotel.laundry.items', 'structure'); return; }
    // kurumsal envanter satır listeleri
    var INV = { add_dev: ['devices', renderDevices, 'dv-k-'], add_sup: ['suppliers', renderSuppliers, 'sp-g-'], add_trv: ['travel', renderTravel, 'tr-k-'] };
    if (INV[b.id]) {
      var spec = INV[b.id];
      if (M.addInvRow(s, spec[0])) { spec[1](); focusId(spec[2] + (s.hotel.inv[spec[0]].length - 1)); api.changed('hotel.inv.' + spec[0], 'structure'); }
      return;
    }
    var DEL = [['data-del-dev', 'devices', renderDevices, 'add_dev', 'dv-del-'], ['data-del-sup', 'suppliers', renderSuppliers, 'add_sup', 'sp-del-'], ['data-del-trv', 'travel', renderTravel, 'add_trv', 'tr-del-']];
    for (var k = 0; k < DEL.length; k++) {
      if (b.hasAttribute(DEL[k][0])) {
        i = +b.getAttribute(DEL[k][0]);
        var list = s.hotel.inv[DEL[k][1]];
        list.splice(i, 1); DEL[k][2]();
        var del = U.el('app').querySelector('[' + DEL[k][0] + '="' + Math.min(i, list.length - 1) + '"]');
        if (del) { del.focus(); } else { focusId(DEL[k][3]); }
        api.changed('hotel.inv.' + DEL[k][1], 'structure');
        return;
      }
    }
  }

  function focusId(id) {
    var e = doc.getElementById(id);
    if (e && !e.hidden) { try { e.focus({ preventScroll: false }); } catch (x) { e.focus(); } }
  }

  // ------------------------------------------------------------------ küçük kurucular
  function input(attrs, value) {
    var a = Object.assign({ type: 'text', autocomplete: 'off', spellcheck: 'false' }, attrs);
    if (a['data-type'] !== 'text' && !a.inputmode) { a.inputmode = 'decimal'; }
    var e = U.h('input', a);
    e.value = display(a['data-type'], value, e);
    return e;
  }
  function field(labelText, forId, control, unitText, extraClass) {
    var wrapKids = [control];
    if (unitText) { wrapKids.push(U.h('span', { class: 'unit', text: unitText })); }
    return U.h('div', { class: 'f' + (extraClass ? ' ' + extraClass : '') }, [
      U.h('label', { for: forId, text: labelText }),
      U.h('div', { class: 'inwrap' }, wrapKids)
    ]);
  }
  function options(sel, list, value) {
    U.clear(sel);
    list.forEach(function (o) { sel.appendChild(U.h('option', { value: o.value, text: o.label, selected: String(o.value) === String(value) })); });
    if (value !== undefined && value !== null) { sel.value = String(value); }
  }

  // ------------------------------------------------------------------ enerji defteri
  function typeSelect(r, i, used) {
    var sel = U.h('select', { id: 'et-' + r.id, 'data-row-type': String(i), 'aria-label': 'Satır ' + (i + 1) + ': enerji kaynağı' });
    M.energyTypeGroups().forEach(function (g) {
      var og = U.h('optgroup', { label: g.label });
      g.options.forEach(function (o) {
        og.appendChild(U.h('option', { value: o.value, text: o.label, selected: o.value === r.typeId, disabled: !!used[o.value] && o.value !== r.typeId }));
      });
      sel.appendChild(og);
    });
    sel.value = r.typeId;
    return sel;
  }

  function ledgerRow(r, i, used) {
    var id = r.id, p = 'hotel.energy.' + i + '.', name = M.typeLabel(r.typeId), t = typeById(r.typeId);
    var unitName = M.unitShort(r.unit);
    var unitSel = U.h('select', { id: 'eu-' + id, 'data-row-unit': String(i), 'aria-label': name + ' — birim' });
    options(unitSel, M.unitOptions(r.typeId), r.unit);
    var amt = input({ id: 'ea-' + id, 'data-bind': p + 'total', 'data-type': 'num', 'data-min': '0', 'aria-label': name + ' — yıllık miktar (' + unitName + ')', placeholder: '0' }, r.total);
    var price = input({ id: 'ep-' + id, 'data-bind': p + 'price', 'data-type': 'num', 'data-min': '0', 'data-digits': '4', 'aria-label': name + ' — birim fiyat, TL / ' + unitName, placeholder: '—' }, r.price);
    var isOpen = !!openRows[id];

    // ayrıntılar
    var hint = root.TR_REFERENCE ? root.TR_REFERENCE.hint(r.typeId) : '';
    var efName = 'efm-' + id;
    var efManual = input({ id: 'ef-' + id, 'data-bind': p + 'manualEf', 'data-type': 'factor', 'data-min': '0', placeholder: 'ör. 0,25' }, r.manualEf);
    var more = U.h('div', { class: 'c-more', id: 'ed-' + id, hidden: !isOpen }, [
      hint ? U.h('p', { class: 'mini', text: hint }) : null,
      U.h('div', { class: 'radios inline', role: 'radiogroup', 'aria-label': name + ' — emisyon faktörü' }, [
        U.h('label', { class: 'opt sm' }, [
          U.h('input', { type: 'radio', name: efName, value: 'default', 'data-bind': p + 'efMode', 'data-type': 'radio', checked: r.efMode !== 'manual' }),
          U.h('span', {}, [U.h('b', { text: 'Varsayılan faktör' }), U.h('small', { id: 'efd-' + id, text: '—' })])
        ]),
        U.h('label', { class: 'opt sm' }, [
          U.h('input', { type: 'radio', name: efName, value: 'manual', 'data-bind': p + 'efMode', 'data-type': 'radio', checked: r.efMode === 'manual' }),
          U.h('span', {}, [U.h('b', { text: 'Kendi faktörüm' }), U.h('small', { text: 'Tedarikçinizin bildirdiği değer' })])
        ])
      ]),
      U.h('div', { class: 'grid tight' }, [
        field('Emisyon faktörü', 'ef-' + id, efManual, 'kgCO₂e/kWh', 'ef-manual'),
        field('Özel alanların tüketimi', 'pa-' + id,
          input({ id: 'pa-' + id, 'data-bind': p + 'privateActual', 'data-type': 'num', 'data-min': '0' }, r.privateActual), unitName, 'c-private')
      ]),
      (t && t.stationary && HEAT_GROUPS[t.group]) ? U.h('label', { class: 'chk sm' }, [
        U.h('input', { type: 'checkbox', 'data-heating': String(i), checked: isHeating(r) }),
        U.h('span', { text: 'Isıtma ve sıcak suda kullanılıyor (ısıtma önlemleri bu yakıtı da azaltır)' })
      ]) : null
    ]);

    return U.h('div', { class: 'lrow', id: 'row-' + id, 'data-row': String(i), 'data-type-id': r.typeId }, [
      U.h('div', { class: 'c-type' }, [U.h('div', { class: 'inwrap' }, [typeSelect(r, i, used)])]),
      U.h('div', { class: 'c-amt' }, [U.h('div', { class: 'inwrap' }, [amt])]),
      U.h('div', { class: 'c-unit' }, [U.h('div', { class: 'inwrap' }, [unitSel])]),
      U.h('div', { class: 'c-price' }, [U.h('div', { class: 'inwrap' }, [price, U.h('span', { class: 'unit', text: 'TL/' + unitName })])]),
      U.h('div', { class: 'c-out' }, [
        U.h('output', { id: 'eo-' + id, for: 'ea-' + id, 'aria-live': 'off', text: '—' }),
        U.h('span', { class: 'wbar', 'aria-hidden': 'true' }, [U.h('i', { id: 'ew-' + id })])
      ]),
      U.h('div', { class: 'c-act' }, [
        U.h('button', { type: 'button', class: 'ibtn more', 'data-row-more': id, 'aria-expanded': String(isOpen), 'aria-controls': 'ed-' + id, title: 'Ayrıntılar', 'aria-label': name + ' — ayrıntılar' }, [U.h('span', { 'aria-hidden': 'true', text: '⋯' })]),
        U.h('button', { type: 'button', class: 'ibtn del', id: 'ed-del-' + id, 'data-row-del': String(i), title: 'Satırı sil', 'aria-label': name + ' satırını sil' }, [U.h('span', { 'aria-hidden': 'true', text: '×' })])
      ]),
      more,
      U.h('p', { class: 'row-msg', id: 'em-' + id, hidden: true })
    ]);
  }

  function renderAddControls(used) {
    var chips = U.el('quick_add'); U.clear(chips);
    QUICK_ORDER.forEach(function (k) {
      if (!used[k]) { chips.appendChild(U.h('button', { type: 'button', class: 'chip', 'data-quick': k, text: '+ ' + QUICK[k] })); }
    });
    var sel = U.el('add_type'); U.clear(sel);
    sel.appendChild(U.h('option', { value: '', text: '+ Başka enerji kaynağı ekle…' }));
    M.energyTypeGroups().forEach(function (g) {
      var og = U.h('optgroup', { label: g.label });
      g.options.forEach(function (o) { if (!used[o.value]) { og.appendChild(U.h('option', { value: o.value, text: o.label })); } });
      if (og.children.length) { sel.appendChild(og); }
    });
    sel.value = '';
    var full = st().hotel.energy.length >= M.LIMITS.energyRows;
    sel.disabled = full; chips.hidden = full;
  }

  function renderLedger() {
    var s = st(), host = U.el('ledger_rows');
    U.clear(host);
    var used = {}; s.hotel.energy.forEach(function (r) { used[r.typeId] = true; });
    s.hotel.energy.forEach(function (r, i) { host.appendChild(ledgerRow(r, i, used)); });
    U.show('ledger_empty', !s.hotel.energy.length);
    renderAddControls(used);
  }

  // ------------------------------------------------------------------ diğer listeler
  function delBtn(attr, i, label) {
    var a = { type: 'button', class: 'ibtn del', title: label, 'aria-label': label };
    a[attr] = String(i);
    return U.h('button', a, [U.h('span', { 'aria-hidden': 'true', text: '×' })]);
  }

  function renderMarket() {
    var s = st(), host = U.el('market_rows'); U.clear(host);
    s.hotel.market.forEach(function (m, i) {
      host.appendChild(U.h('div', { class: 'lrow2' }, [
        field('Açıklama', 'mk-d-' + i, input({ id: 'mk-d-' + i, 'data-bind': 'hotel.market.' + i + '.description', 'data-type': 'text', maxlength: '80', placeholder: 'ör. YEK-G 2025' }, m.description)),
        field('Belgeyle karşılanan elektrik', 'mk-k-' + i, input({ id: 'mk-k-' + i, 'data-bind': 'hotel.market.' + i + '.kwh', 'data-type': 'num', 'data-min': '0', placeholder: 'ör. 500.000' }, m.kwh), 'kWh'),
        delBtn('data-del-market', i, 'Belgeyi sil')
      ]));
    });
    U.el('add_market').hidden = s.hotel.market.length >= M.LIMITS.marketRows;
  }

  /**
   * Gaz seçimi: sık kullanılanlar, HCMI listesinin geri kalanı, HCMI'de olmayıp yalnız kurumsal envantere girenler.
   * ar5: etikette AR5 GWP yazılır (cihaz envanteri kurumsal envantere AR5 ile girer); yoksa HCMI'nin GWP'si.
   */
  function gasSelect(attrs, value, ar5) {
    var sel = U.h('select', attrs), G = ar5 && X() ? X().gas : null;
    var groups = [U.h('optgroup', { label: 'Sık kullanılanlar' }), U.h('optgroup', { label: 'Diğer (HCMI listesi)' }),
                  U.h('optgroup', { label: 'Yalnız kurumsal envanter (HCMI listesinde yok)' })];
    M.refrigerantOptions().forEach(function (o) {
      var label = G && G[o.value] ? M.refrigerantLabel(o.value) + ' · GWP ' + root.NUM.format(G[o.value].gwp, 2) : o.label;
      groups[o.iso ? 2 : (o.common ? 0 : 1)].appendChild(U.h('option', { value: o.value, text: label, selected: o.value === value }));
    });
    groups.forEach(function (g) { if (g.children.length) { sel.appendChild(g); } });
    sel.value = value;
    return sel;
  }

  function renderRefs() {
    var s = st(), host = U.el('ref_rows'); U.clear(host);
    s.hotel.refrigerants.items.forEach(function (it, i) {
      var sel = gasSelect({ id: 'rg-' + i, 'data-bind': 'hotel.refrigerants.items.' + i + '.rfId', 'data-type': 'select' }, it.rfId);
      host.appendChild(U.h('div', { class: 'lrow2' }, [
        field('Gaz', 'rg-' + i, sel),
        field('Yıllık dolum', 'rk-' + i, input({ id: 'rk-' + i, 'data-bind': 'hotel.refrigerants.items.' + i + '.kg', 'data-type': 'num', 'data-min': '0', placeholder: 'ör. 11' }, it.kg), 'kg'),
        delBtn('data-del-ref', i, 'Gazı sil')
      ]));
    });
    U.el('add_ref').hidden = s.hotel.refrigerants.items.length >= M.LIMITS.refrigerantRows;
  }

  function renderLaundry() {
    var s = st(), host = U.el('laundry_rows'); U.clear(host);
    s.hotel.laundry.items.forEach(function (it, i) {
      var sel = U.h('select', { id: 'lt-' + i, 'data-laundry-type': String(i) });
      M.energyTypeGroups().forEach(function (g) {
        if (g.group === 'mobile') { return; }
        var og = U.h('optgroup', { label: g.label });
        g.options.forEach(function (o) { og.appendChild(U.h('option', { value: o.value, text: o.label, selected: o.value === it.typeId })); });
        sel.appendChild(og);
      });
      sel.value = it.typeId;
      var us = U.h('select', { id: 'lu-' + i, 'data-laundry-unit': String(i) });
      options(us, M.unitOptions(it.typeId), it.unit);
      host.appendChild(U.h('div', { class: 'lrow2 l3' }, [
        field('Enerji türü', 'lt-' + i, sel),
        field('Bize düşen miktar', 'lk-' + i, input({ id: 'lk-' + i, 'data-bind': 'hotel.laundry.items.' + i + '.total', 'data-type': 'num', 'data-min': '0' }, it.total)),
        field('Birim', 'lu-' + i, us),
        delBtn('data-del-laundry', i, 'Satırı sil')
      ]));
    });
    U.el('add_laundry').hidden = s.hotel.laundry.items.length >= M.LIMITS.laundryItems;
  }

  // ------------------------------------------------------------------ kurumsal envanter (ISO 14064-1)
  // Kodlu listeler (F, G, I, H, D) her kod için sabit satırdır; satır listeleri (cihaz, tedarikçi, seyahat)
  // satır ekle/sil ile değişir. Satır çıktıları (tCO₂e) render.js'te yazılır: kimlikler "ivo-…", "dvo-…", "spo-…", "tro-…".
  function X() { return root.ISO_DATA; }
  function tin(attrs, value, wide) {
    var a = Object.assign({ class: 'tin' + (wide ? ' tx' : '') }, attrs);
    return input(a, value);
  }
  function tsel(attrs, list, value) {
    var sel = U.h('select', Object.assign({ class: 'tsel' }, attrs));
    options(sel, list, value);
    return sel;
  }
  function outCell(id) { return U.h('td', { class: 'tout' }, [U.h('output', { id: id, text: '—' })]); }
  function delCell(attr, i, label) { return U.h('td', { class: 'tact' }, [delBtn(attr, i, label)]); }

  /** F, G, I: her kod için bir tutar alanı */
  function renderCoded(key, list, hostId) {
    var host = U.el(hostId); if (!host || !X()) { return; }
    U.clear(host);
    var v = st().hotel.inv[key] || {};
    list.forEach(function (d) {
      var m3 = d.unit === 'm3';
      host.appendChild(U.h('tr', { class: d.extra ? 'extra' : null }, [
        U.h('td', { class: 'code', text: d.id }),
        U.h('th', { scope: 'row', class: 'nm', text: d.tr }),
        U.h('td', {}, [U.h('div', { class: 'tin-u' }, [
          tin({ id: 'iv-' + key + '-' + d.id, 'data-bind': 'hotel.inv.' + key + '.' + d.id, 'data-type': 'num', 'data-min': '0', 'aria-label': d.id + ' ' + d.tr + (m3 ? ' — m³/yıl' : ' — yıllık tutar, TL'), placeholder: '0' }, v[d.id]),
          U.h('span', { class: 'unit', text: m3 ? 'm³' : 'TL' })
        ])]),
        outCell('ivo-' + key + '-' + d.id)
      ]));
    });
  }

  function methodOptions() { return X().WASTE_METHODS.map(function (m) { return { value: m.id, label: m.tr }; }); }
  function renderWaste() {
    var host = U.el('waste_rows'); if (!host || !X()) { return; }
    U.clear(host);
    var v = st().hotel.inv.waste || {}, opts = methodOptions();
    X().WASTE.forEach(function (w) {
      var r = v[w.id] || {};
      var sel = tsel({ id: 'ivm-waste-' + w.id, 'data-bind': 'hotel.inv.waste.' + w.id + '.method', 'data-type': 'select', 'data-default': w.def, 'aria-label': w.ewc + ' ' + w.tr + ' — bertaraf yöntemi' }, opts, r.method || w.def);
      host.appendChild(U.h('tr', { class: w.extra ? 'extra' : null }, [
        U.h('td', { class: 'code', text: w.ewc }),
        U.h('th', { scope: 'row', class: 'nm', text: w.tr }),
        U.h('td', {}, [tin({ id: 'iv-waste-' + w.id, 'data-bind': 'hotel.inv.waste.' + w.id + '.kg', 'data-type': 'num', 'data-min': '0', 'aria-label': w.ewc + ' ' + w.tr + ' — kg/yıl', placeholder: '0' }, r.kg)]),
        U.h('td', { class: 'l' }, [sel]),
        outCell('ivo-waste-' + w.id)
      ]));
    });
  }

  function renderFert() {
    var host = U.el('fert_rows'); if (!host || !X()) { return; }
    U.clear(host);
    var v = st().hotel.inv.fert || {};
    X().FERT.forEach(function (d) {
      var r = v[d.id] || {};
      host.appendChild(U.h('tr', {}, [
        U.h('td', { class: 'code', text: d.id }),
        U.h('th', { scope: 'row', class: 'nm', text: d.tr }),
        U.h('td', {}, [tin({ id: 'iv-fert-' + d.id, 'data-bind': 'hotel.inv.fert.' + d.id + '.kg', 'data-type': 'num', 'data-min': '0', 'aria-label': d.id + ' ' + d.tr + ' — kg/yıl', placeholder: '0' }, r.kg)]),
        U.h('td', {}, [tin({ id: 'ivn-fert-' + d.id, class: 'tin sm', 'data-bind': 'hotel.inv.fert.' + d.id + '.n', 'data-type': 'num', 'data-min': '0', 'data-max': '100', 'aria-label': d.id + ' ' + d.tr + ' — azot oranı, %', placeholder: root.NUM.format(d.n * 100, 1) }, r.n)]),
        outCell('ivo-fert-' + d.id)
      ]));
    });
  }

  function renderDevices() {
    var host = U.el('dev_rows'); if (!host || !X()) { return; }
    U.clear(host);
    var rows = st().hotel.inv.devices, kinds = X().EQUIPMENT.map(function (e) { return { value: e.id, label: e.tr }; });
    rows.forEach(function (d, i) {
      var p = 'hotel.inv.devices.' + i + '.', n = 'Cihaz ' + (i + 1);
      host.appendChild(U.h('tr', {}, [
        U.h('td', { class: 'l' }, [tsel({ id: 'dv-k-' + i, 'data-bind': p + 'kind', 'data-type': 'select', 'aria-label': n + ': cihaz türü' }, kinds, d.kind)]),
        U.h('td', { class: 'l' }, [gasSelect({ id: 'dv-g-' + i, class: 'tsel', 'data-bind': p + 'gas', 'data-type': 'select', 'aria-label': n + ': gaz' }, d.gas, true)]),
        U.h('td', { class: 'l' }, [tin({ id: 'dv-p-' + i, 'data-bind': p + 'place', 'data-type': 'text', maxlength: '80', 'aria-label': n + ': yer', placeholder: 'ör. ana mutfak' }, d.place, true)]),
        U.h('td', {}, [tin({ id: 'dv-c-' + i, class: 'tin sm', 'data-bind': p + 'count', 'data-type': 'int', 'data-min': '0', 'aria-label': n + ': adet', placeholder: '1' }, d.count)]),
        U.h('td', {}, [tin({ id: 'dv-q-' + i, class: 'tin sm', 'data-bind': p + 'chargeKg', 'data-type': 'num', 'data-min': '0', 'data-digits': '3', 'aria-label': n + ': kurulu şarj, kg/adet', placeholder: '—' }, d.chargeKg)]),
        U.h('td', {}, [tin({ id: 'dv-t-' + i, class: 'tin sm', 'data-bind': p + 'topupKg', 'data-type': 'num', 'data-min': '0', 'data-digits': '3', 'aria-label': n + ': yıllık dolum, kg', placeholder: '—' }, d.topupKg)]),
        outCell('dvo-' + i),
        delCell('data-del-dev', i, n + ' satırını sil')
      ]));
    });
    U.show('dev_empty', !rows.length);
    var add = U.el('add_dev'); if (add) { add.hidden = rows.length >= M.LIMITS.devices; }
  }

  function freightOptions(list) { return list.map(function (x) { return { value: x.id, label: x.tr }; }); }
  function renderSuppliers() {
    var host = U.el('sup_rows'); if (!host || !X()) { return; }
    U.clear(host);
    var rows = st().hotel.inv.suppliers, F = X().FREIGHT, veh = freightOptions(F.vehicles), fu = freightOptions(F.fuels);
    rows.forEach(function (r, i) {
      var p = 'hotel.inv.suppliers.' + i + '.', n = 'Tedarikçi ' + (i + 1);
      host.appendChild(U.h('tr', {}, [
        U.h('td', { class: 'l' }, [tin({ id: 'sp-g-' + i, 'data-bind': p + 'group', 'data-type': 'text', maxlength: '80', 'aria-label': n + ': ürün grubu', placeholder: 'ör. kırmızı et' }, r.group, true)]),
        U.h('td', { class: 'l' }, [tin({ id: 'sp-f-' + i, 'data-bind': p + 'firm', 'data-type': 'text', maxlength: '80', 'aria-label': n + ': firma', placeholder: '—' }, r.firm, true)]),
        U.h('td', {}, [tin({ id: 'sp-km-' + i, class: 'tin sm', 'data-bind': p + 'km', 'data-type': 'num', 'data-min': '0', 'aria-label': n + ': tek yön mesafe, km', placeholder: '0' }, r.km)]),
        U.h('td', { class: 'l' }, [tsel({ id: 'sp-v-' + i, 'data-bind': p + 'vehicle', 'data-type': 'select', 'aria-label': n + ': araç' }, veh, r.vehicle)]),
        U.h('td', { class: 'l' }, [tsel({ id: 'sp-fu-' + i, 'data-bind': p + 'fuel', 'data-type': 'select', 'aria-label': n + ': yakıt' }, fu, r.fuel)]),
        U.h('td', { class: 'ck' }, [U.h('input', { type: 'checkbox', id: 'sp-c-' + i, 'data-bind': p + 'cold', 'data-type': 'bool', 'aria-label': n + ': soğuk zincir', checked: !!r.cold })]),
        U.h('td', {}, [tin({ id: 'sp-n-' + i, class: 'tin sm', 'data-bind': p + 'trips', 'data-type': 'int', 'data-min': '0', 'aria-label': n + ': yıllık sefer', placeholder: '0' }, r.trips)]),
        U.h('td', {}, [tin({ id: 'sp-l-' + i, class: 'tin sm', 'data-bind': p + 'loadT', 'data-type': 'num', 'data-min': '0', 'data-digits': '3', 'aria-label': n + ': sefer başına yük, ton', placeholder: '—' }, r.loadT)]),
        U.h('td', {}, [tin({ id: 'sp-a-' + i, class: 'tin sm', 'data-bind': p + 'annualT', 'data-type': 'num', 'data-min': '0', 'aria-label': n + ': yıllık toplam, ton', placeholder: '—' }, r.annualT)]),
        outCell('spo-' + i),
        delCell('data-del-sup', i, n + ' satırını sil')
      ]));
    });
    U.show('sup_empty', !rows.length);
    var add = U.el('add_sup'); if (add) { add.hidden = rows.length >= M.LIMITS.suppliers; }
  }

  function renderTravel() {
    var host = U.el('trv_rows'); if (!host || !X()) { return; }
    U.clear(host);
    var rows = st().hotel.inv.travel, D = X();
    var kinds = D.TRAVEL.kinds.map(function (k) { return { value: k.id, label: k.tr }; });
    var countries = D.HOTEL_STAY.map(function (c) { return { value: c.id, label: c.tr }; });
    rows.forEach(function (r, i) {
      var p = 'hotel.inv.travel.' + i + '.', n = 'Seyahat ' + (i + 1), hotel = (D.travelKind[r.kind] || {}).mode === 'hotel';
      var kindSel = tsel({ id: 'tr-k-' + i, 'data-bind': p + 'kind', 'data-type': 'select', 'data-rerender': 'travel', 'aria-label': n + ': tür' }, kinds, r.kind);
      host.appendChild(U.h('tr', { class: hotel ? 'stay' : null }, [
        U.h('td', {}, [kindSel]),
        U.h('td', { class: 'l' }, [tin({ id: 'tr-d-' + i, 'data-bind': p + 'desc', 'data-type': 'text', maxlength: '80', 'aria-label': n + ': açıklama', placeholder: 'kim / neden' }, r.desc, true)]),
        U.h('td', { class: 'l' }, [hotel ? U.h('span', { class: 'mini', text: '—' })
          : tin({ id: 'tr-f-' + i, 'data-bind': p + 'from', 'data-type': 'text', maxlength: '80', 'aria-label': n + ': nereden', placeholder: 'ör. Antalya' }, r.from, true)]),
        U.h('td', { class: 'l' }, [hotel ? tsel({ id: 'tr-c-' + i, 'data-bind': p + 'country', 'data-type': 'select', 'aria-label': n + ': konaklanan ülke' }, countries, r.country)
          : tin({ id: 'tr-t-' + i, 'data-bind': p + 'to', 'data-type': 'text', maxlength: '80', 'aria-label': n + ': nereye', placeholder: 'ör. Berlin' }, r.to, true)]),
        U.h('td', {}, [tin({ id: 'tr-n-' + i, class: 'tin sm', 'data-bind': p + 'n', 'data-type': 'int', 'data-min': '0', 'aria-label': n + (hotel ? ': oda sayısı' : ': kişi sayısı'), placeholder: '1' }, r.n)]),
        U.h('td', {}, [hotel
          ? tin({ id: 'tr-ng-' + i, class: 'tin sm', 'data-bind': p + 'nights', 'data-type': 'int', 'data-min': '0', 'aria-label': n + ': gece', placeholder: 'gece' }, r.nights)
          : tin({ id: 'tr-km-' + i, class: 'tin sm', 'data-bind': p + 'km', 'data-type': 'num', 'data-min': '0', 'aria-label': n + ': tek yön mesafe, km', placeholder: 'km' }, r.km)]),
        U.h('td', { class: 'ck' }, [hotel ? U.h('span', { class: 'mini', text: '—' })
          : U.h('input', { type: 'checkbox', id: 'tr-rt-' + i, 'data-bind': p + 'rt', 'data-type': 'bool', 'aria-label': n + ': gidiş-dönüş', checked: r.rt !== false })]),
        outCell('tro-' + i),
        delCell('data-del-trv', i, n + ' satırını sil')
      ]));
    });
    U.show('trv_empty', !rows.length);
    var add = U.el('add_trv'); if (add) { add.hidden = rows.length >= M.LIMITS.travel; }
  }

  function renderIso() {
    if (!X() || !U.el('fs-iso')) { return; }
    renderCoded('goods', X().GOODS, 'goods_rows');
    renderCoded('capital', X().CAPITAL, 'capital_rows');
    renderCoded('services', X().SERVICES, 'services_rows');
    renderWaste(); renderFert(); renderDevices(); renderSuppliers(); renderTravel();
  }

  function renderSplit() {
    var host = U.el('a_split_rows'); if (!host) { return; }
    U.clear(host);
    M.AGENCY_SEG_IDS.forEach(function (k) {
      var tr = NS.agency.SEG_TR[k], a = st().agency.splitRows[k];
      host.appendChild(U.h('tr', {}, [
        U.h('th', { scope: 'row', text: tr }),
        U.h('td', { class: 'ip' }, [input({ id: 'a_n_' + k, class: 'tin', 'data-bind': 'agency.splitRows.' + k + '.n', 'data-type': 'int', 'data-min': '0', 'aria-label': tr + ' oda-gece', placeholder: '0' }, a.n)]),
        U.h('td', { class: 'ip' }, [input({ id: 'a_c_' + k, class: 'tin', 'data-bind': 'agency.splitRows.' + k + '.c', 'data-type': 'num', 'data-min': '0', 'aria-label': tr + ' katsayı' }, a.c)]),
        U.h('td', { id: 'as_' + k, text: '—' })
      ]));
    });
  }

  // ------------------------------------------------------------------ bir kez kurulanlar
  function renderMeasures() {
    var host = U.el('measures'); if (!host) { return; }
    U.clear(host);
    var list = root.MEASURES.list;
    MEASURE_GROUPS.forEach(function (g) {
      var items = list.filter(function (m) { return m.group === g[0]; });
      if (!items.length) { return; }
      var box = U.h('fieldset', { class: 'fs' }, [U.h('legend', { text: g[1] })]);
      var checks = U.h('div', { class: 'checks' });
      items.forEach(function (m) {
        checks.appendChild(U.h('label', { class: 'chk mchk', id: 'mrow_' + m.id }, [
          U.h('input', { type: 'checkbox', 'data-measure': m.id, id: 'm_' + m.id }),
          U.h('span', {}, [U.h('b', { text: m.tr }), U.h('small', { text: m.note })]),
          U.h('span', { class: 'w', id: 'mw_' + m.id, text: '—' })
        ]));
        if (m.id === 'pv') {
          checks.appendChild(U.h('div', { class: 'grid sub-params' }, [
            field('GES kurulu gücü', 'h_pv_kwp', input({ id: 'h_pv_kwp', 'data-bind': 'hotel.pv.kwp', 'data-type': 'num', 'data-min': '0', placeholder: 'ör. 250' }, null), 'kWp'),
            field('GES birim yatırım', 'h_pv_cost', input({ id: 'h_pv_cost', 'data-bind': 'hotel.pv.costTlPerKwp', 'data-type': 'num', 'data-min': '0' }, null), 'TL/kWp')
          ]));
        }
      });
      box.appendChild(checks);
      host.appendChild(box);
    });
  }

  function renderTaxonomy() {
    var host = U.el('tax_checks'); if (!host) { return; }
    U.clear(host);
    M.TAXONOMY.forEach(function (t) {
      host.appendChild(U.h('label', { class: 'chk' }, [
        U.h('input', { type: 'checkbox', 'data-tax': t.id, id: t.id }),
        U.h('span', {}, [U.h('b', { text: t.title }), t.detail ? U.h('small', { text: t.detail }) : null]),
        U.h('span', { class: 'w', text: t.w + ' puan' })
      ]));
    });
  }

  function staticOptions() {
    options(U.el('h_segment'), root.BENCH.segments.map(function (s) { return { value: s.id, label: s.tr }; }), 'resort5');
    options(U.el('h_verify'), Object.keys(M.VERIFY).map(function (k) { return { value: k, label: M.VERIFY[k] }; }), 'none');
    options(U.el('h_country'), M.countryOptions(), 'Turkey');
    renderSplit();
    renderMeasures();
    renderTaxonomy();
  }

  function syncRegions() {
    var s = st(), sel = U.el('h_region'); if (!sel) { return; }
    var regs = M.regionOptions(s.hotel.country);
    options(sel, regs, s.hotel.region);
    U.show('f_region', regs.length > 1);
  }

  // ------------------------------------------------------------------ durum → ekran
  function fill() {
    var s = st(), active = doc.activeElement;
    syncRegions();
    Array.prototype.forEach.call(doc.querySelectorAll('[data-bind]'), function (e) {
      var path = e.getAttribute('data-bind'), type = e.getAttribute('data-type'), v = M.getPath(s, path);
      if (type === 'bool') { e.checked = !!v; return; }
      if (type === 'radio') { e.checked = (e.value === v); return; }
      if (e.tagName === 'SELECT') {
        if (v !== undefined && v !== null) { e.value = String(v); }
        else if (e.hasAttribute('data-default')) { e.value = e.getAttribute('data-default'); }   // boş seçim: formdaki varsayılan
        return;
      }
      if (e === active) { return; }                                   // yazılan alana dokunma
      e.value = display(type, v, e);
      markInvalid(e, null);
    });
    Array.prototype.forEach.call(doc.querySelectorAll('[data-measure]'), function (e) { e.checked = s.hotel.measures.indexOf(e.getAttribute('data-measure')) >= 0; });
    Array.prototype.forEach.call(doc.querySelectorAll('[data-tax]'), function (e) { e.checked = !!s.hotel.taxonomy[e.getAttribute('data-tax')]; });
  }

  /** Tüm dinamik listeleri çiz ve değerleri doldur (yükleme, örnek, kayıt açma) */
  function renderAll() {
    renderLedger(); renderMarket(); renderRefs(); renderLaundry(); renderSplit(); renderIso();
    fill();
  }

  function init(opts) {
    U = NS.ui; M = NS.model; api = opts;
    staticOptions();
    var app = U.el('app') || doc.body;
    app.addEventListener('input', onInput);
    app.addEventListener('change', onChange);
    app.addEventListener('focusout', onBlur);
    app.addEventListener('click', onClick);
    renderAll();
  }

  NS.form = { init: init, renderAll: renderAll, renderLedger: renderLedger, fill: fill, syncRegions: syncRegions,
              parseFor: parseFor, display: display, isHeating: isHeating };
})(typeof globalThis !== 'undefined' ? globalThis : self);
