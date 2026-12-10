/* order-ui.js — หน้าเลือกเครปหน้าเดียว (1. Crepe · 2. Topping หวาน/คาว · 3. Sauce) + แถบราคาติดล่าง + ตะกร้า ใช้ร่วม index.html (ลูกค้า/kiosk) และ staff.html (สั่งแทน D16)
 *
 * OrderUI.mount(el, opts) -> { setMenu(menu, sets), markSoldOut(names, ids), reset(), destroy() }
 *   markSoldOut: ถ้ามี ids (array ไม่ว่าง) ทำเครื่องหมายด้วย id อย่างเดียว (กันชื่อซ้ำ เช่น วานิลลา แป้ง/ท็อปปิ้ง) ไม่งั้น fallback ชื่อ
 *   opts.menu            {แป้ง:[{id,name,price,available,group}], ไส้:[...], ซอส:[...]}  group = 'หวาน'|'คาว'|'' (ใช้กับไส้)  (response ของ action menu)
 *   opts.sets            [{name,b:id,f:[id..],s:[id..]}]  เมนูแนะนำจาก server (กด = ติ๊กให้ แล้วแก้ต่อได้ · ราคาคำนวณจากเมนู)
 *   opts.rules           RULES จาก server (maxItems, nicknameMax) — ท็อปปิ้ง/ซอสไม่จำกัดจำนวน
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
    '.oui-sec{margin:14px 0 8px;padding-bottom:4px;border-bottom:2px solid #e6d6bb}',
    '.oui-sec:first-child{margin-top:4px}',
    '.oui-h{font-size:20px;font-weight:800}',
    '.oui-sec .oui-hint{margin-left:8px}',
    '.oui-sub{font-size:16px;font-weight:700;color:#8a5a22;margin:10px 0 6px}',
    '.oui-opts{display:grid;grid-template-columns:repeat(auto-fill,minmax(155px,1fr));gap:8px}',
    '.oui-bar{position:sticky;bottom:0;z-index:5;display:flex;align-items:center;gap:8px;margin-top:14px;padding:10px 12px;background:#FBF3E4;border-top:2px solid #e6d6bb;box-shadow:0 -4px 10px rgba(0,0,0,.08)}',
    '.oui-bar .bp{flex:1;font-size:18px;white-space:nowrap}',
    '.oui-bar .bp b{font-size:26px;color:#8a5a22}',
    '.oui-bar .oui-btn{flex:none;padding:10px 12px}',
    '.oui-opt{display:flex;align-items:center;gap:8px;min-height:56px;padding:8px 8px;background:#fff;border:2px solid #e6d6bb;border-radius:12px;font-size:16px;cursor:pointer}',
    '.oui-opt input{width:22px;height:22px;flex:none;accent-color:#2B2B2B;margin:0}',
    '.oui-opt .nm{flex:1;min-width:0;overflow-wrap:break-word;word-break:normal;line-height:1.3}',
    '.oui-opt .nm small{display:block;font-size:13px;color:#6b5a45;line-height:1.25}',
    '.oui-nw{white-space:nowrap}',
    '.oui-wd{display:inline-block;max-width:100%}',
    '.oui-setbtn{font-family:inherit;text-align:left;width:100%;color:inherit}',
    '.oui-setbtn .nm{font-weight:700}',
    '.oui-opt .pr{color:#8a5a22;font-weight:700;white-space:nowrap;flex:none;font-size:15px}',
    '.oui-opt.on{border-color:#2B2B2B;background:#fff7e8}',
    '.oui-qty{flex-direction:column;align-items:stretch;gap:6px;cursor:default}',
    '.oui-qty .qh{display:flex;gap:6px;align-items:baseline;justify-content:space-between;line-height:1.3}',
    '.oui-qty .qc{display:flex;align-items:center;justify-content:space-between;gap:4px}',
    '.oui-qty .qn{flex:1;text-align:center;font-size:22px;font-weight:800}',
    '.oui-qbtn{min-height:44px;min-width:44px;border-radius:10px;border:2px solid #2B2B2B;background:#fff;color:#2B2B2B;font-size:24px;font-weight:800;line-height:1;cursor:pointer;padding:0}',
    '.oui-qbtn:disabled{opacity:.35;cursor:not-allowed}',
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

  function fillLabel(f, menu) {
    var nm = String(f.name).trim(), n = 0, arr = (menu && menu['ไส้']) || [];
    for (var i = 0; i < arr.length; i++) if (String(arr[i].name).trim() === nm) n++;
    return n >= 2 ? f.name + '(' + f.price + ')' : f.name;
  }

  // label ท็อปปิ้งของ 1 ชิ้น: จัดกลุ่มตาม id ตามลำดับที่ปรากฏครั้งแรก · จำนวน > 1 = ×n (ยังไม่ escape)
  function fillsText(fList, menu) {
    var order = [], cnt = {};
    (fList || []).forEach(function (f) {
      var k = (f.id !== undefined && f.id !== null) ? 'i' + f.id : 'n' + f.name;
      if (!cnt[k]) { cnt[k] = { f: f, n: 0 }; order.push(k); }
      cnt[k].n++;
    });
    return order.map(function (k) { return fillLabel(cnt[k].f, menu) + (cnt[k].n > 1 ? '\u00d7' + cnt[k].n : ''); });
  }

  function mount(el, opts) {
    injectCss();
    var menu = opts.menu || {};
    var rules = opts.rules || {};
    var sets = opts.sets || [];
    var maxItems = rules.maxItems || 10;
    var nickMax = rules.nicknameMax || 20;
    var st;

    function fresh() {
      return { view: 'pick', b: null, f: [], s: [], cart: [], nick: '', paid: false, sending: false, msg: '', pendingId: null };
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
    // เมนูพิเศษราคาเหมา: ตรงสูตร = ท็อปปิ้ง multiset + ซอส set เท่ากันพอดี (แป้งอะไรก็ได้) · wildcard 'any' = prefix ชื่อท็อปปิ้ง 1 ตัวต่อ prefix
    // ignoreSauce: ราคาเหมาไม่สนซอส (เจ้าของ 2026-12-10) · กรอบเข้ม/กดซ้ำยังเทียบซอสพอดี
    function matchSet(sp, fIds, sIds, ignoreSauce) {
      var cnt = {}, j, k;
      fIds.forEach(function (id) { cnt[id] = (cnt[id] || 0) + 1; });
      var spf = sp.f || [];
      for (j = 0; j < spf.length; j++) { if (!cnt[spf[j]]) return false; cnt[spf[j]]--; }
      var any = sp.any || [], used = {}, rem = 0;
      var keys = Object.keys(cnt);
      for (j = 0; j < keys.length; j++) {
        for (var c = 0; c < cnt[keys[j]]; c++) {
          rem++;
          var x = find(keys[j]), nm = x ? String(x.name).trim() : '', ok = false;
          for (k = 0; k < any.length; k++) { if (!used[k] && nm.indexOf(any[k]) === 0) { used[k] = true; ok = true; break; } }
          if (!ok) return false;
        }
      }
      if (rem !== any.length) return false;
      if (ignoreSauce) return true;
      var sps = sp.s || [];
      if (sIds.length !== sps.length) return false;
      return sps.every(function (id) { return sIds.indexOf(id) >= 0; });
    }
    function minBase() {
      var m = null;
      (menu['แป้ง'] || []).forEach(function (x) { if (typeof x.price === 'number' && (m === null || x.price < m)) m = x.price; });
      return m;
    }
    function specialFor(it) {
      for (var i = 0; i < sets.length; i++) {
        if (sets[i].price !== undefined && matchSet(sets[i], it.f, it.s || [], true)) return sets[i];
      }
      return null;
    }
    function itemPrice(it) {
      var sp = specialFor(it), mb = minBase(), bb = find(it.b);
      if (sp && bb && mb !== null) return sp.price + (bb.price - mb);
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
      var b = find(it.b), fs = fillsText(it.f.map(function (id) { var x = find(id); return x || { id: id, name: '?' }; }), menu);
      var ss = (it.s || []).map(function (id) { var x = find(id); return x ? x.name : '?'; });
      return (specialFor(it) ? '\u2605 ' : '') + escHtml(b ? b.name : '?') + ' · ' + (fs.length ? fs.map(escHtml).join('+') : 'ไม่ใส่ท็อปปิ้ง') + ' · ' +
        (ss.length ? 'ซอส: ' + ss.map(escHtml).join('+') : 'ไม่ใส่ซอส');
    }
    function cartTotal() { return st.cart.reduce(function (a, it) { return a + itemPrice(it); }, 0); }
    function anyBad() { return st.cart.some(itemBad); }

    function optHtml(type, name, it, checked, priceText) {
      var off = !it.available;
      return '<label class="oui-opt' + (checked ? ' on' : '') + (off ? ' off' : '') + '">' +
        '<input type="' + type + '" name="' + name + '" value="' + escHtml(it.id) + '"' + (checked ? ' checked' : '') + (off ? ' disabled' : '') + '>' +
        '<span class="nm">' + escHtml(it.name) + (it.available ? '' : ' (หมด)') + '</span>' +
        (priceText ? '<span class="pr">' + escHtml(priceText) + '</span>' : '') + '</label>';
    }

    function qtyOf(id) { var n = 0; st.f.forEach(function (x) { if (x === id) n++; }); return n; }
    function qtyHtml(it) {
      var n = qtyOf(it.id), off = !it.available, mx = (rules && rules.maxQty) || 10;
      return '<div class="oui-opt oui-qty' + (n > 0 ? ' on' : '') + (off ? ' off' : '') + '" data-qid="' + escHtml(it.id) + '">' +
        '<div class="qh"><span class="nm">' + escHtml(it.name) + (off ? ' (หมด)' : '') + '</span><span class="pr">+' + escHtml(String(it.price)) + '/ลูก</span></div>' +
        '<div class="qc"><button type="button" class="oui-qbtn" data-act="qdec" data-id="' + escHtml(it.id) + '" aria-label="ลด"' + (off || n <= 0 ? ' disabled' : '') + '>\u2212</button>' +
        '<span class="qn">' + n + '</span>' +
        '<button type="button" class="oui-qbtn" data-act="qinc" data-id="' + escHtml(it.id) + '" aria-label="เพิ่ม"' + (off || n >= mx ? ' disabled' : '') + '>+</button></div></div>';
    }

    // ราคาท็อปปิ้งที่ต่างกัน (> 0) น้อย→มาก รวมตัวที่หมด · ถ้าไม่มี → ''
    function toppingRange() {
      var seen = {}, ps = [];
      (menu['ไส้'] || []).forEach(function (it) {
        if (typeof it.price === 'number' && it.price > 0 && !seen[it.price]) { seen[it.price] = true; ps.push(it.price); }
      });
      ps.sort(function (a, b) { return a - b; });
      return ps.length ? ' (' + ps.map(function (x) { return '+' + x; }).join('/') + ')' : '';
    }
    function secHead(n, id, title, hint) {
      return '<div class="oui-sec"><span class="oui-h" id="' + id + '">' + escHtml(n + '. ' + title) + '</span>' +
        '<span class="oui-hint">' + escHtml(hint) + '</span></div>';
    }

    function sameSet(a, b) {
      if (a.length !== b.length) return false;
      var ca = {}, cb = {};
      a.forEach(function (x) { ca[x] = (ca[x] || 0) + 1; });
      b.forEach(function (x) { cb[x] = (cb[x] || 0) + 1; });
      return Object.keys(ca).every(function (k) { return ca[k] === cb[k]; });
    }
    // ชิ้นที่กดกรอบเซ็ตแล้วได้ · wildcard = รสแรกที่มีขายตามลำดับเมนู · null = ของหมด (หา wildcard ไม่ได้)
    function composeSet(x) {
      var f = (x.f || []).slice();
      var any = x.any || [];
      for (var k = 0; k < any.length; k++) {
        var pick = null, arr = menu['ไส้'] || [];
        for (var i = 0; i < arr.length; i++) {
          if (arr[i].available && String(arr[i].name).trim().indexOf(any[k]) === 0) { pick = arr[i]; break; }
        }
        if (!pick) return null;
        f.push(pick.id);
      }
      return { b: x.b, f: f, s: (x.s || []).slice() };
    }
    function setBad(x) {
      var c = composeSet(x);
      return !c || itemBad(c);
    }
    function setPriceText(x) {
      if (x.price !== undefined) { var mb = minBase(), bb = find(x.b); return x.price + ((bb && mb !== null) ? bb.price - mb : 0); }
      return itemPrice(composeSet(x) || { b: x.b, f: x.f || [], s: x.s || [] });
    }
    function specialHint() {
      var mb = minBase(), ds = [], seen = {};
      (menu['แป้ง'] || []).forEach(function (x) {
        var d = typeof x.price === 'number' && mb !== null ? x.price - mb : 0;
        if (d > 0 && !seen[d]) { seen[d] = true; ds.push(d); }
      });
      ds.sort(function (a, b) { return a - b; });
      return 'เมนูพิเศษ · ราคาเหมา' + (ds.length ? ' · เปลี่ยนแป้ง ' + ds.map(function (d) { return '+' + d; }).join('/') : '');
    }
    // ชื่อเซ็ต "นูเทลล่า+ฝอยทอง+..." — แต่ละท่อนเป็น inline-block → ขึ้นบรรทัดใหม่หลัง '+' ก่อน
    // (ท่อนเดียวยาวเกินการ์ดยังตัดในท่อนได้ ไม่ล้น) · textContent เท่าเดิม
    function nameHtml(name) {
      var parts = String(name).split('+');
      // ช่องว่างหน้าท่อน ("a + b") ต้องอยู่นอก span — ใน inline-block มันถูกตัดทิ้งที่ต้นบรรทัด
      return parts.map(function (p, k) {
        var m = /^(\s*)([\s\S]*)$/.exec(p);
        return escHtml(m[1]) + '<span class="oui-wd">' + escHtml(m[2] + (k < parts.length - 1 ? '+' : '')) + '</span>';
      }).join('');
    }
    function setHtml(x, i) {
      var bad = setBad(x);
      var on = !bad && st.b === x.b && matchSet(x, st.f, st.s);
      var firstB = (menu['แป้ง'] || [])[0];
      var bn = find(x.b), sub = [];
      if (bn && firstB && bn.id !== firstB.id) sub.push(escHtml(bn.name));
      // ชื่อซอสแต่ละตัวไม่ตัดกลางคำ — ขึ้นบรรทัดใหม่ได้แค่หลัง '+'
      if ((x.s || []).length) sub.push('ซอส: ' + x.s.map(function (id) { var o = find(id); return '<span class="oui-nw">' + escHtml(o ? o.name : '?') + '</span>'; }).join('+<wbr>'));
      if (bad) sub.push('(มีของหมด)');
      return '<button type="button" class="oui-opt oui-setbtn' + (on ? ' on' : '') + (bad ? ' off' : '') + '" data-act="set" data-i="' + i + '"' + (bad ? ' disabled' : '') + '>' +
        '<span class="nm">' + nameHtml(x.name) + (sub.length ? '<small>' + sub.join(' · ') + '</small>' : '') + '</span>' +
        '<span class="pr">' + setPriceText(x) + '฿</span></button>';
    }

    function renderPick() {
      var price = itemPrice({ b: st.b, f: st.f, s: st.s });
      var h = '<div class="oui">';
      var hasSp = sets.some(function (x) { return x.price !== undefined; });
      if (hasSp) {
        h += '<div class="oui-sec"><span class="oui-h" id="oui-hs">★ Special</span><span class="oui-hint">' + escHtml(specialHint()) + '</span></div>';
        h += '<div class="oui-opts" id="oui-os">';
        sets.forEach(function (x, i) { if (x.price !== undefined) h += setHtml(x, i); });
        h += '</div>';
      }
      if (sets.some(function (x) { return x.price === undefined; })) {
        h += '<div class="oui-sec"><span class="oui-h" id="oui-h0">★ Recommended</span><span class="oui-hint">เมนูแนะนำ · กดแล้วแก้ต่อได้</span></div>';
        h += '<div class="oui-opts" id="oui-o0">';
        sets.forEach(function (x, i) { if (x.price === undefined) h += setHtml(x, i); });
        h += '</div>';
      }
      // แป้งถูกสุด = ราคาเริ่มต้น (ไม่แสดงราคาบนกรอบ) · ตัวอื่นแสดง +ส่วนต่าง · ราคาที่คิดจริงยังเป็นราคาแป้งเต็ม (D3)
      var bases = (menu['แป้ง'] || []).map(function (it) { return it.price; }).filter(function (p) { return typeof p === 'number'; });
      var base = bases.length ? Math.min.apply(null, bases) : null;
      h += secHead(1, 'oui-h1', 'Crepe', base === null ? 'เลือกแป้ง' : 'เลือกแป้ง (เริ่มต้น ' + base + ' บาท)');
      h += '<div class="oui-opts" id="oui-o1">';
      (menu['แป้ง'] || []).forEach(function (it) { h += optHtml('radio', 'b', it, st.b === it.id, (base === null || it.price === base) ? '' : '+' + (it.price - base)); });
      h += '</div>';
      h += secHead(2, 'oui-h2', 'Topping' + toppingRange(), 'เลือกได้หลายอย่าง');
      var tops = menu['ไส้'] || [];
      var anyGroup = tops.some(function (it) { return it.group === 'หวาน' || it.group === 'คาว'; });
      var sections = anyGroup ? [['หวาน', 'หวาน'], ['คาว', 'คาว'], ['', 'อื่นๆ']] : [['*', '']];
      sections.forEach(function (sec) {
        var arr = tops.filter(function (it) {
          if (sec[0] === '*') return true;
          var g = (it.group === 'หวาน' || it.group === 'คาว') ? it.group : '';
          return g === sec[0];
        });
        if (!arr.length) return;
        if (sec[1]) h += '<div class="oui-sub" data-sub="' + escHtml(sec[1]) + '">' + escHtml(sec[1]) + '</div>';
        h += '<div class="oui-opts">';
        arr.forEach(function (it) { h += it.qty ? qtyHtml(it) : optHtml('checkbox', 'f', it, st.f.indexOf(it.id) >= 0, '+' + it.price); });
        h += '</div>';
      });
      h += secHead(3, 'oui-h3', 'Sauce (Free)', 'ฟรี · เลือกได้หลายอย่าง');
      h += '<div class="oui-opts" id="oui-o3">';
      (menu['ซอส'] || []).forEach(function (it) { h += optHtml('checkbox', 's', it, st.s.indexOf(it.id) >= 0, it.price > 0 ? '+' + it.price : ''); });
      h += '</div>';
      h += '<div class="oui-bar" id="oui-bar"><div class="bp">ชิ้นนี้ <b id="oui-price">' + price + '</b>฿</div>';
      if (st.cart.length) h += '<button type="button" class="oui-btn" data-act="tocart">ตะกร้า (' + st.cart.length + ')</button>';
      h += '<button type="button" class="oui-btn pri" data-act="add"' + (st.b ? '' : ' disabled') + '>เพิ่มลงตะกร้า</button></div></div>';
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
      if (st.view === 'cart' && !st.cart.length) { st.view = 'pick'; }
      if (st.view === 'cart') renderCart(); else renderPick();
    }

    function startPick() { st.view = 'pick'; st.b = null; st.f = []; st.s = []; }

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

    function scrollTop() { try { root.scrollTo(0, 0); } catch (e) { /* ignore */ } }

    function onClick(ev) {
      var t = ev.target;
      while (t && t !== el && !(t.getAttribute && t.getAttribute('data-act'))) t = t.parentNode;
      if (!t || t === el) return;
      var act = t.getAttribute('data-act');
      if (t.disabled) return;
      if (act === 'set') {
        var sx = sets[parseInt(t.getAttribute('data-i'), 10)];
        if (!sx || setBad(sx)) return;
        // กดเซ็ตที่ตรงอยู่แล้ว (กรอบเข้ม) ซ้ำ = ล้างชิ้นที่กำลังเลือก · ถ้าแก้ไปแล้ว (กรอบจาง) = ใส่ชุดเซ็ตคืน
        if (st.b === sx.b && matchSet(sx, st.f, st.s)) { st.b = null; st.f = []; st.s = []; }
        else { var cs = composeSet(sx); st.b = cs.b; st.f = cs.f; st.s = cs.s; }
        render();
      } else if (act === 'qinc' || act === 'qdec') {
        var qid = t.getAttribute('data-id'), qx = find(qid), mx = (rules && rules.maxQty) || 10;
        if (!qx || !qx.available) return;
        if (act === 'qinc') { if (qtyOf(qid) < mx) st.f.push(qid); }
        else { var qi = st.f.lastIndexOf(qid); if (qi >= 0) st.f.splice(qi, 1); }
        render();
      } else if (act === 'tocart') { st.view = 'cart'; render(); scrollTop(); }
      else if (act === 'add') {
        if (st.cart.length >= maxItems || !st.b) return;
        st.cart.push({ b: st.b, f: st.f.slice(), s: st.s.slice() });
        changed(); startPick(); st.view = 'cart'; render(); scrollTop();
      } else if (act === 'more') { startPick(); render(); scrollTop(); }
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
        if (t.checked && i < 0) st.f.push(t.value);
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
      setMenu: function (m, s) { menu = m || {}; if (s !== undefined) sets = s || []; render(); },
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

  root.OrderUI = { mount: mount, fillLabel: fillLabel, fillsText: fillsText, escHtml: escHtml, newId: newId };
})(typeof window !== 'undefined' ? window : this);
