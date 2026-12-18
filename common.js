// 학생 화면과 교사 화면이 함께 쓰는 도구
(function () {
  var C = window.ESCAPE_CONFIG || {};
  var enc = new TextEncoder();

  function b64ToBytes(s) {
    var bin = atob(s), a = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i);
    return a;
  }
  function hasCrypto() {
    return !!(window.crypto && window.crypto.subtle);
  }
  async function sha256Hex(str) {
    var h = await crypto.subtle.digest('SHA-256', enc.encode(str));
    return Array.from(new Uint8Array(h)).map(function (b) { return b.toString(16).padStart(2, '0'); }).join('');
  }
  // 정답으로 암호를 푼다. 틀린 정답이면 null.
  async function decryptBox(box, code) {
    try {
      var base = await crypto.subtle.importKey('raw', enc.encode(code), 'PBKDF2', false, ['deriveKey']);
      var key = await crypto.subtle.deriveKey(
        { name: 'PBKDF2', salt: enc.encode(box.salt), iterations: box.iter, hash: 'SHA-256' },
        base, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
      var pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64ToBytes(box.iv) }, key, b64ToBytes(box.ct));
      return new TextDecoder().decode(pt);
    } catch (e) {
      return null;
    }
  }
  // '100m', ' 050 ' 같은 입력을 숫자만 남겨 '100', '50'으로
  function normNum(s) {
    return String(s == null ? '' : s).replace(/[^0-9]/g, '').replace(/^0+(?=\d)/, '');
  }
  function escapeHtml(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  // 앱스크립트와 주고받기. text/plain POST라서 CORS 사전요청이 생기지 않는다.
  async function api(payload, timeoutMs) {
    if (!C.API_URL) return { ok: false, error: 'no-api' };
    var ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var t = ctrl ? setTimeout(function () { ctrl.abort(); }, timeoutMs || 15000) : null;
    try {
      var r = await fetch(C.API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(payload),
        redirect: 'follow',
        signal: ctrl ? ctrl.signal : undefined,
      });
      var text = await r.text();
      try { return JSON.parse(text); } catch (e) { return { ok: false, error: 'bad-response' }; }
    } catch (e) {
      return { ok: false, error: 'network' };
    } finally {
      if (t) clearTimeout(t);
    }
  }
  function rid() {
    var a = new Uint8Array(8);
    if (window.crypto && crypto.getRandomValues) crypto.getRandomValues(a);
    else for (var i = 0; i < 8; i++) a[i] = Math.floor(Math.random() * 256);
    return Array.from(a).map(function (b) { return b.toString(16).padStart(2, '0'); }).join('');
  }
  function fmtDuration(ms) {
    if (ms == null || isNaN(ms) || ms < 0) return '';
    var s = Math.round(ms / 1000), m = Math.floor(s / 60);
    return m + '분 ' + String(s % 60).padStart(2, '0') + '초';
  }
  window.EscapeCommon = {
    C: C, hasCrypto: hasCrypto, sha256Hex: sha256Hex, decryptBox: decryptBox,
    normNum: normNum, escapeHtml: escapeHtml, api: api, rid: rid, fmtDuration: fmtDuration,
  };
})();
