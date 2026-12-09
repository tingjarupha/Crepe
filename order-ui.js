/* order-ui.js — ตัวเลือก 3 ขั้น + ตะกร้า ใช้ร่วม index.html (ลูกค้า/kiosk) และ staff.html (สั่งแทน D16)
 *
 * OrderUI.mount(el, opts) -> { setMenu(menu), markSoldOut(names, ids), reset(), destroy() }
 *   markSoldOut: ถ้ามี ids (array ไม่ว่าง) ทำเครื่องหมายด้วย id อย่างเดียว (กันชื่อซ้ำ เช่น วานิลลา แป้ง/ท็อปปิ้ง) ไม่งั้น fallback ชื่อ
 *   opts.menu            {แป้ง:[{id,name,price,available}], ไส้:[...], ซอส:[...]}  (response ของ action menu)
 *   opts.rules           RULES จาก server (maxItems, maxFillings, minFillings, nicknameMax)
 *   opts.showPaidToggle  true = มีช่องติ๊ก "รับเงินแล้ว" (สั่งแทนโดยคนขาย)
 *   opts.onSubmit(payload) -> Promise<response>   payload = {clientOrderId, items:[{b,f:[id..],s:[id..]}], nickname, paid?}
 *                         reject/throw = เน็ตล้ม (UI แสดงข้อความและใช้ clientOrderId เดิมเมื่อกดซ้ำ)
 *   opts.onSuccess(res, payload)   หน้าที่ของผู้เรียกคือไปหน้าถัดไปแล้วเรียก reset()
 *   opts.errorText(res) -> string|null   แทนข้อความ error ของ server (เช่น kiosk bad_pin)
 * ค่าจากผู้ใช้/ชีตทุกตัวผ่าน escHtml ก่อนเข้า innerHTML
 */
(function (root) {
  'use strict';

  var CSS = [
    '.oui{font-family:system-ui,-apple-system,"Segoe UI",Roboto,"Noto Sans Thai",sans-serif;color:#2B2B2B}',
    '.oui *{box-sizing:border-box}',
    '.oui-step{font-size:18px;font-weight:700;margin:8px 0}',
    '.oui-hint{font-size:14px;color:#6b5a45;font-weight:400}',
    '.oui-price{font-size:20px;margin:6px 0 12px;padding:8px 12px;background:#fff;border-radius:10px;border:1px solid #e6d6bb}',
    '.oui-price b{font-size:28px;color:#8a5a22}',
    '.oui-opts{display:flex;flex-direction:column;gap:8px}',
    '.oui-opt{display:flex;align-items:center;gap:12px;min-height:56px;padding:8px 14px;background:#fff;border:2px solid #e6d6bb;border-radius:12px;font-size:18px;cursor:pointer}',
    '.oui-opt input{width:24px;height:24px;flex:none;accent-color:#2B2B2B}',
    '.oui-opt .nm{flex:1}',
    '.oui-opt .pr{color:#8a5a22;font-weight:700}',
    '.oui-opt.on{border-color:#2B2B2B;background:#fff7e8}',
    '.oui-opt.off{background:#e9e4da;color:#8a8a8a;cursor:not-allowed}',
    '.oui-opt.off .pr{color:#8a8a8a}',
    '.oui-nav{display:flex;gap:10px;margin-top:14px}',
    '.oui-btn{min-height:52px;padding:10px 18px;border-radius:12px;border:2px solid #2B2B2B;background:#fff;color:#2B2B2B;font-size:18px;font-weight:700;cursor:pointer;flex:1}',
    '.oui-btn.pri{background:#2B2B2B;color:#FBF3E4}',
    '.oui-btn.brown{background:#C98A4B;border-color:#C98A4B;color:#2B2B2B}',
    '.oui-btn:disabled{opacity:.45;cursor:not-allowed}',
    '.oui-item{background:#fff;border:1px solid #e6d6bb;border-radius:12px;padding:10px 12px;margin-bottom:8px;display:flex;gap:10px;align-items:center}',
    '.oui-item .tx{flex:1;font-size:17px;line-height:1.4}',
    '.oui-item .pr{font-weight:700;color:#8a5a22;white-space:nowrap}',
    '.oui-item.bad{border-color:#b3261e;background:#fdecea}',
    '.oui-item .warn{color:#b3261e;font-weight:700;display:block}',
    '.oui-del{min-height:48px;min-width:64px;border-radius:10px;border:2px solid #b3261e;background:#fff;color:#b3261e;font-size:16px;font-weight:700;cursor:pointer}',
    '.oui-total{font-size:22px;font-weight:700;margin:10px 0;text-align:right}',
    '.oui-field{margin:10px 0}',
    '.oui-field label{display:block;font-size:16px;margin-bottom:4px}',
    '.oui-field input[type=text]{width:100%;min-height:52px;font-size:18px;padding:8px 12px;border-radius:10px;border:2px solid #e6d6bb;background:#fff}',
    '.oui-paid{display:flex;align-items:center;gap:10px;min-height:52px;font-size:18px}',
    '.oui-paid input{width:26px;height:26px}',
    '.oui-msg{margin:10px 0;padding:10px 12px;border-radius:10px;background:#fdecea;color:#8c1d18;font-size:16px;font-weight:600}',
    '.oui-msg:empty{display:none}'
  ].join('\n');

  function escHtml(s) {
    return String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function newId() {
    try { if (root.crypto && root.crypto.randomUUID) return root.crypto.randomUUID(); } catch (e) { /* fallthrough */ }
    return 'c-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 10);
  }

  function injectCss() {
    if (root.document.getElementById('oui-style')) return;
    var st = root.document.createElement('style');
    st.id = 'oui-style';
    st.textContent = CSS;
    root.document.head.appendChild(st);
  }

  function mount(el, opts) {
    injectCss();
    var menu = opts.menu || {};
    var rules = opts.rules || {};
    var maxF = rules.maxFillings || 3;
    var minF = rules.minFillings || 0;
    var maxItems = rules.maxItems || 10;
    var nickMax = rules.nicknameMax || 20;
    var st;

    function fresh() {
      return { view: 'pick', step: 1, b: null, f: [], s: [], cart: [], nick: '', paid: false, sending: false, msg: '', pendingId: null };
    }
    st = fresh();

    function find(id) {
      var cats = ['แป้ง', 'ไส้', 'ซอส'];
      for (var c = 0; c < cats.length; c++) {
        var arr = menu[cats[c]] || [];
        for (var i = 0; i < arr.length; i++) if (arr[i].id === id) return arr[i];
      }
      return null;
    }
    function itemPrice(it) {
      var p = 0, b = find(it.b);
      if (b) p += b.price;
      it.f.forEach(function (id) { var x = find(id); if (x) p += x.price; });
      (it.s || []).forEach(function (id) { var x = find(id); if (x) p += x.price; });
      return p;
    }
    function itemBad(it) {
      var ids = [it.b].concat(it.f);
      ids = ids.concat(it.s || []);
      return ids.some(function (id) { var x = find(id); return !x || !x.available; });
    }
    function itemText(it) {
      var b = find(it.b), fs = it.f.map(function (id) { var x = find(id); return x ? x.name : '?'; });
      var ss = (it.s || []).map(function (id) { var x = find(id); return x ? x.name : '?'; });
      return escHtml(b ? b.name : '?') + ' · ' + (fs.length ? fs.map(escHtml).join('+') : 'ไม่ใส่ท็อปปิ้ง') + ' · ' +
        (ss.length ? 'ซอส: ' + ss.map(escHtml).join('+') : 'ไม่ใส่ซอส');
    }
    function cartTotal() { return st.cart.reduce(function (a, it) { return a + itemPrice(it); }, 0); }
    function anyBad() { return st.cart.some(itemBad); }

    function optHtml(type, name, it, checked, forceOff) {
      var off = !it.available || forceOff;
      return '<label class="oui-opt' + (checked ? ' on' : '') + (off ? ' off' : '') + '">' +
        '<input type="' + type + '" name="' + name + '" value="' + escHtml(it.id) + '"' + (checked ? ' checked' : '') + (off ? ' disabled' : '') + '>' +
        '<span class="nm">' + escHtml(it.name) + (it.available ? '' : ' (หมด)') + '</span>' +
        '<span class="pr">' + (it.price === 0 ? 'ฟรี' : escHtml(it.price) + '฿') + '</span></label>';
    }

    function renderPick() {
      var cur = { b: st.b, f: st.f, s: st.s };
      var price = itemPrice({ b: cur.b, f: cur.f, s: cur.s });
      var h = '<div class="oui"><div class="oui-step" id="oui-step">ขั้น ' + st.step + '/3 · ';
      var opts2 = '', canNext = false;
      if (st.step === 1) {
        h += 'เลือกแป้ง</div>';
        (menu['แป้ง'] || []).forEach(function (it) { opts2 += optHtml('radio', 'b', it, st.b === it.id, false); });
        canNext = !!st.b;
      } else if (st.step === 2) {
        h += 'เลือกท็อปปิ้ง <span class="oui-hint">(' + (minF >= 1 ? minF + '–' + maxF + ' อย่าง' : 'ไม่บังคับ · สูงสุด ' + maxF + ' อย่าง') + ')</span></div>';
        (menu['ไส้'] || []).forEach(function (it) {
          var on = st.f.indexOf(it.id) >= 0;
          opts2 += optHtml('checkbox', 'f', it, on, !on && st.f.length >= maxF);
        });
        canNext = st.f.length >= minF;
      } else {
        h += 'เลือกซอส <span class="oui-hint">(ฟรี · เลือกได้หลายอย่าง · ไม่บังคับ)</span></div>';
        (menu['ซอส'] || []).forEach(function (it) { opts2 += optHtml('checkbox', 's', it, st.s.indexOf(it.id) >= 0, false); });
      }
      h += '<div class="oui-price">ชิ้นนี้ <b id="oui-price">' + price + '</b>฿</div>';
      h += '<div class="oui-opts">' + opts2 + '</div><div class="oui-nav">';
      if (st.step > 1) h += '<button type="button" class="oui-btn" data-act="back">← ย้อน</button>';
      else if (st.cart.length) h += '<button type="button" class="oui-btn" data-act="tocart">← กลับตะกร้า</button>';
      if (st.step < 3) h += '<button type="button" class="oui-btn pri" data-act="next"' + (canNext ? '' : ' disabled') + '>ถัดไป →</button>';
      else h += '<button type="button" class="oui-btn pri" data-act="add">เพิ่มลงตะกร้า</button>';
      h += '</div></div>';
      el.innerHTML = h;
    }

    function renderCart() {
      var h = '<div class="oui"><div class="oui-step">ตะกร้า (' + st.cart.length + '/' + maxItems + ' ชิ้น)</div>';
      st.cart.forEach(function (it, i) {
        var bad = itemBad(it);
        h += '<div class="oui-item' + (bad ? ' bad' : '') + '" data-i="' + i + '"><div class="tx">' + (i + 1) + ') ' + itemText(it) +
          (bad ? '<span class="warn">มีของหมด — ลบแล้วเลือกใหม่</span>' : '') + '</div>' +
          '<div class="pr">' + itemPrice(it) + '฿</div>' +
          '<button type="button" class="oui-del" data-act="del" data-i="' + i + '">ลบ</button></div>';
      });
      h += '<div class="oui-total">รวม <span id="oui-total">' + cartTotal() + '</span>฿</div>';
      h += '<div class="oui-field"><label for="oui-nick">ชื่อเล่น (ไม่บังคับ)</label><input type="text" id="oui-nick" maxlength="' + nickMax + '" autocomplete="off"></div>';
      if (opts.showPaidToggle) {
        h += '<label class="oui-paid"><input type="checkbox" id="oui-paid"' + (st.paid ? ' checked' : '') + '> รับเงินแล้ว</label>';
      }
      h += '<div class="oui-msg" id="oui-msg" role="alert">' + escHtml(st.msg) + '</div>';
      h += '<div class="oui-nav">' +
        '<button type="button" class="oui-btn" data-act="more"' + (st.cart.length >= maxItems || st.sending ? ' disabled' : '') + '>สั่งอีกชิ้น</button>' +
        '<button type="button" class="oui-btn pri" data-act="submit"' + (!st.cart.length || st.sending || anyBad() ? ' disabled' : '') + '>' +
        (st.sending ? 'กำลังส่ง…' : 'ส่งออเดอร์') + '</button></div></div>';
      el.innerHTML = h;
      el.querySelector('#oui-nick').value = st.nick;
    }

    function render() {
      if (st.view === 'cart' && !st.cart.length) { st.view = 'pick'; st.step = 1; }
      if (st.view === 'cart') renderCart(); else renderPick();
    }

    function startPick() { st.view = 'pick'; st.step = 1; st.b = null; st.f = []; st.s = []; }

    // ส่งครั้งก่อนไม่รู้ผล (เน็ตหลุด/คำตอบหาย) → server อาจสร้างออเดอร์ไปแล้ว: ต้องใช้ id เดิมต่อแม้แก้ตะกร้า/ชื่อ (D10)
    function changed() { if (!st.unknown) st.pendingId = null; st.msg = ''; }

    function submit() {
      if (st.sending || !st.cart.length || anyBad()) return;
      st.sending = true; st.msg = '';
      if (!st.pendingId) st.pendingId = newId();
      var payload = {
        clientOrderId: st.pendingId,
        items: st.cart.map(function (it) { return { b: it.b, f: it.f.slice(), s: it.s.slice() }; }),
        nickname: st.nick
      };
      if (opts.showPaidToggle) payload.paid = !!st.paid;
      render();
      var p;
      try { p = Promise.resolve(opts.onSubmit(payload)); } catch (e) { p = Promise.reject(e); }
      p.then(function (res) {
        st.sending = false;
        if (res && res.ok) { st.pendingId = null; st.unknown = false; if (opts.onSuccess) opts.onSuccess(res, payload); return; }
        // 'offline' = หน้าคนขายแปลงเน็ตล้มเป็นคำตอบ (ผลไม่รู้) · อื่นๆ = server ปฏิเสธชัดเจน ไม่ได้สร้างออเดอร์
        st.unknown = !!(res && res.error === 'offline');
        res = res || {};
        if (res.error === 'sold_out') markSoldOut(res.soldOut || [], res.soldOutIds || []);
        var custom = opts.errorText ? opts.errorText(res) : null;
        st.msg = custom || res.message || 'ส่งไม่สำเร็จ ลองใหม่';
        render();
      }, function () {
        st.sending = false; st.unknown = true;
        st.msg = 'ส่งไม่สำเร็จ ตรวจเน็ตแล้วกดส่งอีกครั้ง';
        render();
      });
    }

    function markSoldOut(names, ids) {
      var byId = !!(ids && ids.length);
      ['แป้ง', 'ไส้', 'ซอส'].forEach(function (c) {
        (menu[c] || []).forEach(function (it) {
          if (byId ? ids.indexOf(it.id) >= 0 : (names || []).indexOf(it.name) >= 0) it.available = false;
        });
      });
      // ตัวเลือกที่เลือกค้างอยู่แต่หมดแล้ว (ยังไม่ลงตะกร้า) → เอาออก
      if (st.b && !(find(st.b) || {}).available) st.b = null;
      st.f = st.f.filter(function (id) { var x = find(id); return x && x.available; });
      st.s = st.s.filter(function (id) { var x = find(id); return x && x.available; });
      render();
    }

    function onClick(ev) {
      var t = ev.target;
      while (t && t !== el && !(t.getAttribute && t.getAttribute('data-act'))) t = t.parentNode;
      if (!t || t === el) return;
      var act = t.getAttribute('data-act');
      if (t.disabled) return;
      if (act === 'next') {
        if (st.step === 1 && !st.b) return;
        if (st.step === 2 && st.f.length < minF) return;
        st.step++;
        render();
      } else if (act === 'back') { st.step--; render(); }
      else if (act === 'tocart') { st.view = 'cart'; render(); }
      else if (act === 'add') {
        if (st.cart.length >= maxItems) return;
        st.cart.push({ b: st.b, f: st.f.slice(), s: st.s.slice() });
        changed(); startPick(); st.view = 'cart'; render();
      } else if (act === 'more') { startPick(); render(); }
      else if (act === 'del') {
        st.cart.splice(parseInt(t.getAttribute('data-i'), 10), 1);
        changed(); render();
      } else if (act === 'submit') submit();
    }

    function onChange(ev) {
      var t = ev.target;
      if (!t || t.tagName !== 'INPUT') return;
      if (t.name === 'b') { st.b = t.value; render(); }
      else if (t.name === 'f') {
        var i = st.f.indexOf(t.value);
        if (t.checked && i < 0 && st.f.length < maxF) st.f.push(t.value);
        else if (!t.checked && i >= 0) st.f.splice(i, 1);
        render();
      } else if (t.name === 's') {
        var j = st.s.indexOf(t.value);
        if (t.checked && j < 0) st.s.push(t.value);
        else if (!t.checked && j >= 0) st.s.splice(j, 1);
        render();
      }
      else if (t.id === 'oui-paid') st.paid = t.checked;
    }

    function onInput(ev) {
      if (ev.target && ev.target.id === 'oui-nick') { st.nick = ev.target.value; if (!st.unknown) st.pendingId = null; }
    }

    el.addEventListener('click', onClick);
    el.addEventListener('change', onChange);
    el.addEventListener('input', onInput);
    render();

    return {
      setMenu: function (m) { menu = m || {}; render(); },
      markSoldOut: markSoldOut,
      reset: function () { st = fresh(); render(); },
      destroy: function () {
        el.removeEventListener('click', onClick);
        el.removeEventListener('change', onChange);
        el.removeEventListener('input', onInput);
        el.innerHTML = '';
      }
    };
  }

  root.OrderUI = { mount: mount, escHtml: escHtml, newId: newId };
})(typeof window !== 'undefined' ? window : this);
