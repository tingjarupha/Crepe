/* order-ui.js — หน้าเลือกเครปหน้าเดียว (1. Crepe · 2. Topping หวาน/คาว · 3. Sauce) + แถบราคาติดล่าง + ตะกร้า ใช้ร่วม index.html (ลูกค้า/kiosk) และ staff.html (สั่งแทน D16)
 *
 * OrderUI.mount(el, opts) -> { setMenu(menu, sets), markSoldOut(names, ids), reset(), destroy() }
 *   markSoldOut: ถ้ามี ids (array ไม่ว่าง) ทำเครื่องหมายด้วย id อย่างเดียว (กันชื่อซ้ำ เช่น วานิลลา แป้ง/ท็อปปิ้ง) ไม่งั้น fallback ชื่อ
 *   opts.menu            {แป้ง:[{id,name,price,available,group}], ไส้:[...], ซอส:[...]}  group = 'หวาน'|'คาว'|'' (ใช้กับไส้)  (response ของ action menu)
 *   opts.sets            [{name,b:id,f:[id..],s:[id..]}]  เมนูแนะนำจาก server (กด = ติ๊กให้ แล้วแก้ต่อได้ · ราคาคำนวณจากเมนู)
 *   opts.rules           RULES จาก server (maxItems, nicknameMax) — ท็อปปิ้ง/ซอสไม่จำกัดจำนวน
 *   opts.showPaidToggle  true = มีช่องติ๊ก "รับเงินแล้ว" (สั่งแทนโดยคนขาย)
 *   opts.requireNick     true = ต้องใส่ชื่อเล่นก่อน [ไปจ่ายเงิน]/[ส่งออเดอร์] (มือถือ + kiosk · คนขายสั่งแทนไม่บังคับ)
 *   opts.onSubmit(payload) -> Promise<response>   payload = {clientOrderId, items:[{b,f:[id..],s:[id..]}], nickname, paid?}
 *                         reject/throw = เน็ตล้ม (UI แสดงข้อความและใช้ clientOrderId เดิมเมื่อกดซ้ำ)
 *   opts.onSuccess(res, payload)   หน้าที่ของผู้เรียกคือไปหน้าถัดไปแล้วเรียก reset()
 *   opts.errorText(res) -> string|null   แทนข้อความ error ของ server (เช่น kiosk bad_pin)
 *   opts.pay             {promptpay:'0812345678'} (D25 · เฉพาะหน้ามือถือ ไม่ใช่ kiosk/คนขาย) — มีค่า = ตะกร้ามีปุ่ม "ไปจ่ายเงิน" → หน้าจ่าย (QR พร้อมเพย์ + แนบสลิป) → ส่งออเดอร์ได้เมื่อแนบแล้ว
 *   opts.refreshMenu()   -> Promise  (เรียกก่อนไปหน้าจ่ายเพื่อเช็คของหมด · ผู้เรียก setMenu เอง) · payload เพิ่ม slip:{data,mime}, payTotal
 * รอบ 15 (D27): attachSlip อ่าน QR บนสลิปด้วย jsqr.js (lazy — โหลดเมื่อเข้าหน้าจ่ายเท่านั้น) · payload เพิ่ม slipQr (สตริง QR ดิบเมื่อผ่านรูปแบบสลิป ไม่งั้น '') · ไม่เก็บลง localStorage
 * OrderUI.promptpayPayload(phone, amount) -> สตริง EMVCo PromptPay (ใช้ทดสอบ)
 * ค่าจากผู้ใช้/ชีตทุกตัวผ่าน escHtml ก่อนเข้า innerHTML
 */
(function (root) {
  'use strict';

  // D26: รูปเซ็ต จับคู่ด้วยชื่อเซ็ต "ตรงทุกตัวอักษร" (ชื่อในแท็บเซ็ต) — ชื่อไม่ตรง = ไม่มีรูป
  var SET_IMGS = {
    'นูเทลล่า+ฝอยทอง+กล้วย+เยลลี่': 'img/set-06.jpg',
    'ไส้กรอก+ปูอัด+ชีส+หมูสับ': 'img/set-07.jpg',
    'นูเทลล่า+ฝอยทอง+มาชเมลโล่+เรนโบว์': 'img/set-08.jpg',
    'ปูอัด+โบโลน่า+ชีส+หมูสับ': 'img/set-09.jpg',
    'ปูอัด+ยำสาหร่าย+ไข่กุ้ง+ชีส': 'img/set-10.jpg',
    'หมูสับ+ไข่+ชีส+หมูหยอง': 'img/set-11.jpg',
    'ไข่+ปูอัด+ชีส+ไข่กุ้ง': 'img/set-12.jpg',
    'นูเทลล่า+ฝอยทอง+เยลลี่+โอริโอ้': 'img/set-13.jpg',
    'ไอศกรีม 1 ลูก+เรนโบว์+อัลมอนด์+ฝอยทอง+ลูกเกด': 'img/set-16.jpg',
    'เนยถั่ว+นูเทลล่า+กล้วย+ฝอยทอง': 'img/set-02.jpg',
    'พริกเผา+ปูอัด+ยำสาหร่าย+ไข่กุ้ง+หมูสับ': 'img/set-04.jpg',
    'นูเทลล่า+เนยถั่ว+กล้วย+ฝอยทอง+เยลลี่+ลูกเกด': 'img/set-14.jpg',
    'แฮม+ปูอัด+ไส้กรอก+ชีส': 'img/set-15.jpg',
    'พริกเผา + หมูหยอง': 'img/set-17.jpg',
    'นูเทลล่า + กล้วย': 'img/set-18.jpg',
    'ไข่+ปูอัด+ชีส+หมูสับ': 'img/set-21.jpg'
  };
  function setImg(name) { return Object.prototype.hasOwnProperty.call(SET_IMGS, name) ? SET_IMGS[name] : null; }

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
    '.oui-setbtn{align-items:flex-start;align-content:flex-start}',
    '.oui-setbtn.oui-hasimg{flex-wrap:wrap}',
    '.oui-img{display:block;width:100%;height:auto;aspect-ratio:4/3;object-fit:cover;border-radius:8px}',
    '.oui-opt.off .oui-img{filter:grayscale(1);opacity:.5}',
    '.oui-sec.oui-hsp2{border-bottom:0;padding-bottom:0}',
    '.oui-sec.oui-hsp2 .oui-h{display:block;background:#2B2B2B;color:#FBF3E4;border-radius:10px;padding:6px 10px}',
    '.oui-sec.oui-hsp2 .oui-hint{display:block;margin:4px 0 0;font-size:13px;color:#6b5a45;background:transparent}',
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
    '.oui-msg{white-space:pre-line}',
    '.oui-msg:empty{display:none}',
    '.oui-field input[aria-invalid=true]{border-color:#8c1d18}',
    '.oui-nickmsg{margin-top:4px;color:#8c1d18;font-size:16px;font-weight:600}',
    '.oui-nickmsg:empty{display:none}',
    '.oui-note{margin:10px 0;padding:10px 12px;border-radius:10px;background:#fff3cd;color:#6b4e00;font-size:16px;font-weight:600}',
    '.oui-qrbox{background:#fff;border:1px solid #e6d6bb;border-radius:12px;padding:12px;text-align:center;margin:10px 0}',
    '.oui-qrbox img.qr{width:min(100%,260px);height:auto;image-rendering:pixelated;display:block;margin:8px auto}',
    '.oui-qrbox .tip{font-size:15px;color:#6b5a45;line-height:1.4;margin:6px 0}',
    '.oui-qrbox a.sv{display:inline-flex;align-items:center;justify-content:center;min-height:48px;padding:8px 14px;border-radius:12px;border:2px solid #2B2B2B;color:#2B2B2B;font-weight:700;text-decoration:none;background:#fff}',
    '.oui-slipbox{background:#fff;border:1px solid #e6d6bb;border-radius:12px;padding:12px;margin:10px 0;text-align:center}',
    '.oui-slipbox img.prev{max-width:100%;max-height:200px;border-radius:8px;display:block;margin:8px auto;border:1px solid #e6d6bb}',
    '.oui-slipbox .sm{font-size:15px;color:#6b5a45;margin:6px 0}',
    '.oui-slipbox .sm.bad{color:#8c1d18;font-weight:700}',
    '.oui-file{position:absolute;width:1px;height:1px;opacity:0;overflow:hidden;pointer-events:none}',
    'label.oui-btn{display:flex;align-items:center;justify-content:center;text-align:center}'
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

  // ---------- PromptPay (EMVCo) ----------
  function crc16(str) {
    var crc = 0xFFFF;
    for (var i = 0; i < str.length; i++) {
      crc ^= (str.charCodeAt(i) & 0xFF) << 8;
      for (var b = 0; b < 8; b++) crc = (crc & 0x8000) ? (((crc << 1) ^ 0x1021) & 0xFFFF) : ((crc << 1) & 0xFFFF);
    }
    var h = crc.toString(16).toUpperCase();
    return '0000'.slice(h.length) + h;
  }
  function tlv(id, v) { return id + ('0' + v.length).slice(-2) + v; }
  // เบอร์ 10 หลักขึ้นต้น 0 → 0066 + เบอร์ตัด 0 · ยอดทศนิยม 2 ตำแหน่ง · CRC16-CCITT(0xFFFF) ตัวพิมพ์ใหญ่
  function promptpayPayload(phone, amount) {
    var target = '0066' + String(phone).replace(/[^0-9]/g, '').replace(/^0/, '');
    var data = tlv('00', '01') + tlv('01', '12') + tlv('29', tlv('00', 'A000000677010111') + tlv('01', target)) +
      tlv('58', 'TH') + tlv('53', '764') + tlv('54', Number(amount).toFixed(2)) + '6304';
    return data + crc16(data);
  }

  // ---------- D27: อ่าน QR สลิป ----------
  // ตรวจรูปแบบสลิปไทย (TLV + CRC16) ฝั่งเว็บ — ใช้แค่ตัดสินคำเตือน · server ตรวจซ้ำเองเสมอ
  function tlvParse(s) {
    var out = [], i = 0;
    while (i < s.length) {
      if (i + 4 > s.length) return null;
      var t = s.substr(i, 2), l = s.substr(i + 2, 2);
      if (!/^\d\d$/.test(t) || !/^\d\d$/.test(l)) return null;
      var n = parseInt(l, 10), v = s.substr(i + 4, n);
      if (v.length !== n) return null;
      out.push({ t: t, v: v });
      i += 4 + n;
    }
    return out;
  }
  function slipQrOk(s) {
    try {
      if (typeof s !== 'string' || s.length < 20 || s.length > 300) return false;
      var top = tlvParse(s);
      if (!top || top.length < 3 || top[0].t !== '00') return false;
      var last = top[top.length - 1];
      if (last.t !== '91' || last.v.length !== 4 || crc16(s.slice(0, -4)).toLowerCase() !== last.v.toLowerCase()) return false;
      var th = false, k;
      for (k = 0; k < top.length; k++) if (top[k].t === '51' && top[k].v === 'TH') th = true;
      if (!th) return false;
      var sub = tlvParse(top[0].v);
      if (!sub) return false;
      var m = {};
      for (k = 0; k < sub.length; k++) { if (Object.prototype.hasOwnProperty.call(m, sub[k].t)) return false; m[sub[k].t] = sub[k].v; }
      return m['00'] === '000001' && /^\d{3}$/.test(m['01'] || '') && /^[A-Za-z0-9]{1,40}$/.test(m['02'] || '');
    } catch (e) { return false; }
  }
  // โหลด jsqr.js ครั้งเดียวต่อหน้า (lazy) · คืน Promise<boolean> ไม่ reject
  // ล้มครั้งหนึ่งไม่ cache ถาวร: ล้ม = ล้าง jsqrP + ลบ <script> เสีย แล้ว attachSlip ครั้งถัดไปลองใหม่ได้ · render() (retry=false) ไม่ลองใหม่เอง กัน 404 ถาวรวนลูป · ระหว่างโหลด (jsqrP ยังอยู่) ไม่ยิงซ้ำ
  var jsqrP = null, jsqrFailed = false;
  function ensureJsqr(retry) {
    if (jsqrP) return jsqrP;
    if (typeof root.jsQR === 'function') { jsqrP = Promise.resolve(true); return jsqrP; }
    if (jsqrFailed && !retry) return Promise.resolve(false);
    jsqrFailed = false;
    var p = new Promise(function (resolve) {
      var sc = null;
      function bad() {
        jsqrFailed = true; jsqrP = null;
        try { if (sc && sc.parentNode) sc.parentNode.removeChild(sc); } catch (e) { /* ignore */ }
        resolve(false);
      }
      try {
        sc = root.document.createElement('script');
        sc.src = 'jsqr.js'; sc.async = true; sc.id = 'oui-jsqr';
        sc.onload = function () { if (typeof root.jsQR === 'function') resolve(true); else bad(); };
        sc.onerror = bad;
        root.document.head.appendChild(sc);
      } catch (e) { bad(); }
    });
    if (!jsqrFailed) jsqrP = p;
    return p;
  }
  function waitJsqr(ms) {
    return Promise.race([ensureJsqr(true), new Promise(function (r) { setTimeout(function () { r(false); }, ms); })]);
  }
  function qrFromCanvas(cv) {
    try {
      var id = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height);
      var r = root.jsQR(id.data, id.width, id.height, { inversionAttempts: 'dontInvert' });
      return (r && typeof r.data === 'string') ? r.data : '';
    } catch (e) { return ''; }
  }
  // cv1000 = canvas ที่ย่อแล้ว (≤1000px) · ไม่ผ่านรูปแบบสลิป + รูปต้นฉบับใหญ่กว่า 1000 → ลองที่ด้านยาว ≤2000px อีกรอบ · ล้ม = ''
  function readSlipQr(cv1000, img, w, h) {
    try {
      var q = qrFromCanvas(cv1000);
      if (slipQrOk(q)) return q;
      if (Math.max(w, h) > 1000) {
        var k2 = Math.min(1, 2000 / Math.max(w, h));
        var cw2 = Math.max(1, Math.round(w * k2)), ch2 = Math.max(1, Math.round(h * k2));
        var c2 = root.document.createElement('canvas');
        c2.width = cw2; c2.height = ch2;
        var x2 = c2.getContext('2d');
        x2.fillStyle = '#fff'; x2.fillRect(0, 0, cw2, ch2);
        x2.drawImage(img, 0, 0, cw2, ch2);
        q = qrFromCanvas(c2);
        if (slipQrOk(q)) return q;
      }
    } catch (e) { /* ล้ม = ไม่พบ */ }
    return '';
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
      return { view: 'pick', b: null, f: [], s: [], cart: [], nick: '', paid: false, sending: false, msg: '', pendingId: null, checking: false, slip: null, slipPrev: '', slipMsg: '', slipBusy: false, restored: false, paycartAt: 0 };
    }
    st = fresh();
    var slipTok = 0; // m4: ตัวนับการแนบสลิป — callback ของรอบเก่า (token ไม่ตรง) ทิ้ง ไม่แตะ st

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
    // ชื่อเมนูที่หมด (available=false) ในตะกร้า ไม่ซ้ำ ตามลำดับที่เจอ
    function soldOutNames() {
      var out = [];
      st.cart.forEach(function (it) {
        [it.b].concat(it.f, it.s || []).forEach(function (id) {
          var x = find(id), nm = x ? (x.available ? null : x.name) : null;
          if (nm && out.indexOf(nm) < 0) out.push(nm);
        });
      });
      return out;
    }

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
      var im = setImg(x.name);
      return '<button type="button" class="oui-opt oui-setbtn' + (im ? ' oui-hasimg' : '') + (on ? ' on' : '') + (bad ? ' off' : '') + '" data-act="set" data-i="' + i + '"' + (bad ? ' disabled' : '') + '>' +
        (im ? '<img class="oui-img" src="' + escHtml(im) + '" alt="" width="360" height="270" decoding="async" onerror="this.remove()">' : '') +
        '<span class="nm">' + nameHtml(x.name) + (sub.length ? '<small>' + sub.join(' · ') + '</small>' : '') + '</span>' +
        '<span class="pr">' + setPriceText(x) + '฿</span></button>';
    }

    function renderPick() {
      var price = itemPrice({ b: st.b, f: st.f, s: st.s });
      var h = '<div class="oui">';
      var hasSp = sets.some(function (x) { return x.price !== undefined; });
      if (hasSp) {
        var prices = [];
        sets.forEach(function (x) { if (x.price !== undefined && prices.indexOf(x.price) < 0) prices.push(x.price); });
        prices.sort(function (a, b) { return a - b; });
        prices.forEach(function (P, gi) {
          var pid = String(P).replace('.', '_');
          h += '<div class="oui-sec oui-hsp2"><span class="oui-h oui-hsp" id="oui-hs-' + pid + '">★ Special ' + escHtml(String(P)) + '฿</span>' +
            (gi === 0 ? '<span class="oui-hint">' + escHtml(specialHint()) + '</span>' : '') + '</div>';
          h += '<div class="oui-opts" id="oui-os-' + pid + '">';
          [true, false].forEach(function (wantImg) {
            sets.forEach(function (x, i) { if (x.price === P && !!setImg(x.name) === wantImg) h += setHtml(x, i); });
          });
          h += '</div>';
        });
      }
      if (sets.some(function (x) { return x.price === undefined; })) {
        h += '<div class="oui-sec oui-hsp2"><span class="oui-h" id="oui-h0">★ Recommended</span><span class="oui-hint">เมนูแนะนำ · กดแล้วแก้ต่อได้</span></div>';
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
      h += '<div class="oui-field"><label for="oui-nick">ชื่อเล่น' + (opts.requireNick ? '' : ' (ไม่บังคับ)') + '</label><input type="text" id="oui-nick" maxlength="' + nickMax + '" autocomplete="off" aria-describedby="oui-nickmsg"><div class="oui-nickmsg" id="oui-nickmsg" role="alert"></div></div>';
      if (opts.showPaidToggle) {
        h += '<label class="oui-paid"><input type="checkbox" id="oui-paid"' + (st.paid ? ' checked' : '') + '> รับเงินแล้ว</label>';
      }
      h += '<div class="oui-msg" id="oui-msg" role="alert">' + escHtml(st.msg) + '</div>';
      h += '<div class="oui-nav">' +
        '<button type="button" class="oui-btn" data-act="more"' + (st.cart.length >= maxItems || st.sending || st.checking ? ' disabled' : '') + '>สั่งอีกชิ้น</button>';
      if (opts.pay) {
        h += '<button type="button" class="oui-btn pri" data-act="topay" id="oui-topay"' + (!st.cart.length || st.checking || anyBad() ? ' disabled' : '') + '>' +
          (st.checking ? 'กำลังตรวจสอบ…' : 'ไปจ่ายเงิน') + '</button></div></div>';
      } else {
        h += '<button type="button" class="oui-btn pri" data-act="submit"' + (!st.cart.length || st.sending || anyBad() ? ' disabled' : '') + '>' +
          (st.sending ? 'กำลังส่ง…' : 'ส่งออเดอร์') + '</button></div></div>';
      }
      el.innerHTML = h;
      el.querySelector('#oui-nick').value = st.nick;
    }

    // ---------- หน้าจ่ายเงิน (D25 · เฉพาะ opts.pay) ----------
    var qrCache = { key: '', url: '' };
    function qrDataUrl(payload) {
      if (qrCache.key === payload) return qrCache.url;
      var url = '';
      try {
        var q = root.qrcode(0, 'M');
        q.addData(payload); q.make();
        var n = q.getModuleCount(), cell = 6, pad = 4, size = (n + pad * 2) * cell;
        var cv = root.document.createElement('canvas');
        cv.width = size; cv.height = size;
        var cx = cv.getContext('2d');
        cx.fillStyle = '#fff'; cx.fillRect(0, 0, size, size);
        cx.fillStyle = '#000';
        for (var r = 0; r < n; r++) for (var c = 0; c < n; c++) if (q.isDark(r, c)) cx.fillRect((c + pad) * cell, (r + pad) * cell, cell, cell);
        url = cv.toDataURL('image/png');
      } catch (e) { url = ''; }
      qrCache = { key: payload, url: url };
      return url;
    }
    function renderPay() {
      var total = cartTotal();
      var payload = promptpayPayload(opts.pay.promptpay, total);
      var url = qrDataUrl(payload);
      var h = '<div class="oui"><div class="oui-step">ชำระเงิน</div>';
      h += '<div class="oui-total" style="text-align:left">ยอดที่ต้องโอน <b id="oui-paytotal" style="font-size:30px;color:#8a5a22">' + total + '</b>฿</div>';
      h += '<div class="oui-qrbox" id="oui-qr" data-payload="' + escHtml(payload) + '" data-amount="' + total + '">';
      if (url) {
        h += '<img class="qr" id="oui-qr-img" alt="QR พร้อมเพย์" src="' + url + '">' +
          '<a class="sv" id="oui-qr-save" download="QR-จ่ายเครป.png" href="' + url + '">บันทึกรูป QR</a>' +
          '<div class="tip">กดค้างที่รูปเพื่อบันทึก แล้วเปิดในแอปธนาคาร (สแกนจากรูป)</div>';
      } else h += '<div class="oui-msg" style="display:block">สร้าง QR ไม่สำเร็จ ลองโหลดหน้าใหม่</div>';
      h += '</div>';
      h += '<div class="oui-slipbox"><div style="font-weight:700">โอนแล้ว แนบสลิปการโอน</div>' +
        '<label class="oui-btn" for="oui-slipfile" id="oui-slipbtn">' + (st.slipBusy ? 'กำลังย่อรูป…' : (st.slip && !st.slip.qr ? '📎 เปลี่ยนรูป' : '📎 แนบสลิป')) + '</label>' +
        '<input type="file" accept="image/*" id="oui-slipfile" class="oui-file"' + (st.slipBusy ? ' disabled' : '') + '>';
      if (st.slipPrev) h += '<img class="prev" id="oui-slipprev" alt="สลิปที่แนบ" src="' + st.slipPrev + '"><div class="sm" id="oui-slipok">แนบสลิปแล้ว</div>';
      if (st.slip && !st.slip.qr && !st.slipBusy) h += '<div class="sm bad" id="oui-slipnoqr" role="alert">⚠ รูปนี้ดูไม่เหมือนสลิป กรุณาแนบสลิปเต็มใบที่เห็น QR</div>';
      if (st.slipMsg) h += '<div class="sm bad" id="oui-slipmsg" role="alert">' + escHtml(st.slipMsg) + '</div>';
      h += '</div>';
      var soNames = soldOutNames();
      if (soNames.length) h += '<div class="oui-msg" id="oui-soldout-pay" role="alert" style="display:block">' +
        escHtml('⚠ ' + soNames.join(', ') + (st.unknown
          ? ' หมดแล้ว — แนบสลิปส่งได้เลย คนขายจะคุยเรื่องเปลี่ยนไส้/คืนเงิน'
          : ' หมดแล้ว — ถ้ายังไม่โอน กด "← กลับไปแก้ตะกร้า" · ถ้าโอนแล้ว แนบสลิปส่งได้เลย คนขายจะคุยเรื่องเปลี่ยนไส้/คืนเงิน')) + '</div>';
      if (st.restored && !st.slip) h += '<div class="oui-note" id="oui-restored">กลับมาแล้ว — ถ้าโอนไปแล้ว ไม่ต้องโอนซ้ำ แนบสลิปได้เลย</div>';
      if (st.unknown) h += '<div class="oui-note" id="oui-unknown">ยังไม่รู้ผลการส่ง กด "ส่งออเดอร์" อีกครั้ง (ไม่ต้องโอนซ้ำ)</div>';
      h += '<div class="oui-msg" id="oui-msg" role="alert">' + escHtml(st.msg) + '</div>';
      h += '<div class="oui-nav">' +
        '<button type="button" class="oui-btn" data-act="payback"' + (st.sending || st.unknown ? ' disabled' : '') + '>← กลับไปแก้ตะกร้า</button>' +
        '<button type="button" class="oui-btn pri" data-act="submit" id="oui-send"' + (!st.slip || st.sending || st.slipBusy ? ' disabled' : '') + '>' +
        (st.sending ? 'กำลังส่ง…' : 'ส่งออเดอร์') + '</button></div></div>';
      el.innerHTML = h;
    }

    // ย่อสลิปในเครื่อง: ด้านยาว ≤ 1000px · JPEG q 0.7 (~150 KB) — ถอดรหัสไม่ได้ → ข้อความให้แคปหน้าจอแนบใหม่
    function attachSlip(file) {
      st.slipMsg = ''; st.msg = '';
      if (!file) return;
      var tok = ++slipTok;
      st.slipBusy = true; render();
      function fail() { if (tok !== slipTok) return; st.slipBusy = false; st.slip = null; st.slipPrev = ''; st.slipMsg = 'เปิดรูปนี้ไม่ได้ ลองแคปหน้าจอสลิปแล้วแนบใหม่'; render(); }
      var fr;
      try { fr = new root.FileReader(); } catch (e) { fail(); return; }
      fr.onerror = fail;
      fr.onload = function () {
        if (tok !== slipTok) return;
        var img = new root.Image();
        img.onerror = fail;
        img.onload = function () {
          if (tok !== slipTok) return;
          try {
            var w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
            if (!w || !h) { fail(); return; }
            var k = Math.min(1, 1000 / Math.max(w, h));
            var cw = Math.max(1, Math.round(w * k)), ch = Math.max(1, Math.round(h * k));
            var cv = root.document.createElement('canvas');
            cv.width = cw; cv.height = ch;
            var cx = cv.getContext('2d');
            cx.fillStyle = '#fff'; cx.fillRect(0, 0, cw, ch); // PNG โปร่งใส → พื้นขาว (JPEG ไม่มี alpha)
            cx.drawImage(img, 0, 0, cw, ch);
            var url = cv.toDataURL('image/jpeg', 0.7);
            var data = url.slice(url.indexOf(',') + 1);
            if (!data) { fail(); return; }
            // ช่วงอ่าน QR ยัง slipBusy (ปุ่มส่งปิด) · รอ lib ได้สูงสุด 8 วิ ล้ม/เกิน = ไม่พบ QR (ห้ามกันลูกค้า)
            waitJsqr(8000).then(function (ok) {
              if (tok !== slipTok) return;
              var qr = '';
              if (ok) qr = readSlipQr(cv, img, w, h);
              st.slip = { data: data, mime: 'image/jpeg', qr: qr }; st.slipPrev = url; st.slipBusy = false; st.slipMsg = '';
              render();
            });
          } catch (e) { fail(); }
        };
        img.src = String(fr.result);
      };
      try { fr.readAsDataURL(file); } catch (e) { fail(); }
    }

    // บังคับชื่อเล่นเฉพาะที่หน้าตะกร้า — หน้าจ่ายห้ามกัน (ลูกค้าโอนแล้วต้องส่งได้เสมอ · ตะกร้าเก่าที่กู้มาอาจไม่มีชื่อ)
    function nickMissing() {
      if (!opts.requireNick || st.view !== 'cart' || st.nick.trim()) return false;
      var inp = el.querySelector('#oui-nick'), m = el.querySelector('#oui-nickmsg');
      if (inp && m) { m.textContent = 'กรุณาใส่ชื่อเล่น'; inp.setAttribute('aria-invalid', 'true'); inp.focus(); inp.scrollIntoView({ block: 'center' }); }
      return true;
    }

    function toPay() {
      if (st.checking || !st.cart.length || anyBad() || nickMissing()) return;
      st.checking = true; st.msg = ''; render();
      var p;
      try { p = Promise.resolve(opts.refreshMenu ? opts.refreshMenu() : null); } catch (e) { p = Promise.reject(e); }
      p.then(function () {
        st.checking = false;
        if (anyBad()) { st.msg = 'มีของหมดในตะกร้า ลบแล้วเลือกใหม่ก่อนจ่ายเงิน'; render(); return; }
        if (opts.requireNick && !st.nick.trim()) { render(); nickMissing(); return; } // ลบชื่อระหว่างรอเช็คเมนู
        st.view = 'pay'; st.msg = ''; st.paycartAt = Date.now(); render(); scrollTop();
      }, function () {
        st.checking = false; st.msg = 'ตรวจสอบเมนูไม่สำเร็จ ตรวจเน็ตแล้วกดอีกครั้ง'; render();
      });
    }

    function render() {
      if ((st.view === 'cart' || st.view === 'pay') && !st.cart.length) { st.view = 'pick'; }
      if (st.view === 'pay' && !opts.pay) st.view = 'cart';
      if (st.view === 'pay') renderPay(); else if (st.view === 'cart') renderCart(); else renderPick();
      paycartSync();
      if (st.view === 'pay') ensureJsqr(); // D27: lazy — โหลดเฉพาะเมื่อเข้าหน้าจ่าย (รวมตอนกู้ตะกร้า)
    }

    // M2: จำตะกร้าตอนอยู่หน้าจ่าย (เฉพาะ opts.pay) — โหลดหน้าใหม่แล้วไม่ต้องสั่งใหม่ · ไม่เก็บสลิป · อายุ 2 ชม.
    var PAYCART_KEY = 'crepe_paycart', PAYCART_MAX_MS = 2 * 3600 * 1000;
    function lsRaw(op, k, v) {
      try { var ls = root.localStorage; if (op === 'get') return ls.getItem(k); if (op === 'set') ls.setItem(k, v); else ls.removeItem(k); } catch (e) { /* ignore */ }
      return null;
    }
    function paycartSync() {
      if (!opts.pay) return;
      if (st.view !== 'pay') { lsRaw('del', PAYCART_KEY); return; }
      if (!st.paycartAt) st.paycartAt = Date.now();
      lsRaw('set', PAYCART_KEY, JSON.stringify({ v: 1, at: st.paycartAt, cart: st.cart, nick: st.nick, pendingId: st.pendingId, unknown: !!(st.unknown || st.sending), pp: opts.pay.promptpay }));
    }
    function paycartRestore() {
      var raw = lsRaw('get', PAYCART_KEY);
      if (!raw) return;
      var d = null;
      try { d = JSON.parse(raw); } catch (e) { d = null; }
      var okShape = d && d.v === 1 && typeof d.at === 'number' && Array.isArray(d.cart) && d.cart.length >= 1 && d.cart.length <= maxItems &&
        (Date.now() - d.at) <= PAYCART_MAX_MS && d.cart.every(function (it) {
          return it && typeof it.b === 'string' && Array.isArray(it.f) && Array.isArray(it.s) &&
            it.f.every(function (x) { return typeof x === 'string'; }) && it.s.every(function (x) { return typeof x === 'string'; });
        });
      if (!okShape) { lsRaw('del', PAYCART_KEY); return; }
      st.cart = d.cart.map(function (it) { return { b: it.b, f: it.f.slice(), s: it.s.slice() }; });
      st.nick = typeof d.nick === 'string' ? d.nick.slice(0, nickMax) : '';
      st.pendingId = typeof d.pendingId === 'string' && d.pendingId ? d.pendingId : null;
      st.unknown = !!d.unknown && !!st.pendingId;
      st.paycartAt = d.at;
      // n2: ของหมด (available=false) → อยู่หน้าจ่าย + ป้ายเตือน (renderPay) · รหัสหายจากเมนูแล้ว → ไปหน้าตะกร้าเหมือนเดิม
      if (st.cart.some(function (it) { return [it.b].concat(it.f, it.s || []).some(function (id) { return !find(id); }); })) { st.view = 'cart'; return; }
      st.view = 'pay'; st.restored = true;
    }

    function startPick() { st.view = 'pick'; st.b = null; st.f = []; st.s = []; }

    // ส่งครั้งก่อนไม่รู้ผล (เน็ตหลุด/คำตอบหาย) → server อาจสร้างออเดอร์ไปแล้ว: ต้องใช้ id เดิมต่อแม้แก้ตะกร้า/ชื่อ (D10)
    // แก้ตะกร้า = ล้างสลิปที่แนบ (ยอดเปลี่ยน สลิปเดิมใช้ไม่ได้ · D25)
    function changed() { if (!st.unknown) st.pendingId = null; st.msg = ''; st.slip = null; st.slipPrev = ''; st.slipMsg = ''; slipTok++; st.slipBusy = false; st.restored = false; }

    function submit() {
      if (st.sending || !st.cart.length) return;
      if (opts.pay) { if (!st.slip || st.view !== 'pay') return; } // มือถือ: ต้องแนบสลิป · โอนแล้ว ของหมดไม่ขวาง (server รับไว้)
      else if (anyBad() || nickMissing()) return;
      st.sending = true; st.msg = '';
      if (!st.pendingId) st.pendingId = newId();
      var payload = {
        clientOrderId: st.pendingId,
        items: st.cart.map(function (it) { return { b: it.b, f: it.f.slice(), s: it.s.slice() }; }),
        nickname: st.nick
      };
      if (opts.showPaidToggle) payload.paid = !!st.paid;
      if (opts.pay) { payload.slip = { data: st.slip.data, mime: st.slip.mime }; payload.slipQr = st.slip.qr || ''; payload.payTotal = cartTotal(); }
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
        if (opts.pay && !st.unknown) st.msg += '\nถ้าโอนเงินแล้ว แจ้งคนขายพร้อมสลิป';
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
      } else if (act === 'topay') toPay();
      else if (act === 'payback') { if (st.sending || st.unknown) return; slipTok++; st.slipBusy = false; st.restored = false; st.view = 'cart'; st.msg = ''; render(); scrollTop(); }
      else if (act === 'submit') submit();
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
      else if (t.id === 'oui-slipfile') { var fl = t.files && t.files[0]; attachSlip(fl); }
    }

    function onInput(ev) {
      if (ev.target && ev.target.id === 'oui-nick') {
        st.nick = ev.target.value; if (!st.unknown) st.pendingId = null;
        var m = el.querySelector('#oui-nickmsg');
        if (m && m.textContent && st.nick.trim()) { m.textContent = ''; ev.target.removeAttribute('aria-invalid'); }
      }
    }

    el.addEventListener('click', onClick);
    el.addEventListener('change', onChange);
    el.addEventListener('input', onInput);
    if (opts.pay) paycartRestore();
    render();

    return {
      setMenu: function (m, s, pay) { menu = m || {}; if (s !== undefined) sets = s || []; if (pay && opts.pay && pay.promptpay) opts.pay = pay; render(); },
      markSoldOut: markSoldOut,
      getView: function () { return st.view; },
      reset: function () { slipTok++; st = fresh(); render(); },
      destroy: function () {
        el.removeEventListener('click', onClick);
        el.removeEventListener('change', onChange);
        el.removeEventListener('input', onInput);
        el.innerHTML = '';
      }
    };
  }

  root.OrderUI = { mount: mount, fillLabel: fillLabel, fillsText: fillsText, escHtml: escHtml, newId: newId, promptpayPayload: promptpayPayload, slipQrOk: slipQrOk };
})(typeof window !== 'undefined' ? window : this);
