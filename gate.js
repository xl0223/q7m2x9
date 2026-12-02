(function () {
  'use strict';
  var SALT_HEX = '3018a145b1e1650995fd35d9c6cee683fa05a5393b83235dd263821dc7e67fde';
  var gate = document.getElementById('gate');
  var input = document.getElementById('gate-pass');
  var btn = document.getElementById('gate-go');
  var err = document.getElementById('gate-err');
  var busy = false;

  function hexToBytes(hex) {
    var out = new Uint8Array(hex.length / 2);
    for (var i = 0; i < out.length; i++) out[i] = parseInt(hex.substr(i * 2, 2), 16);
    return out;
  }

  async function deriveKey(pass) {
    var enc = new TextEncoder();
    var base = await crypto.subtle.importKey('raw', enc.encode(pass), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey(
      { name: 'PBKDF2', salt: hexToBytes(SALT_HEX), iterations: 200000, hash: 'SHA-256' },
      base,
      { name: 'AES-GCM', length: 256 },
      false,
      ['decrypt']
    );
  }

  async function tryUnlock(pass) {
    var res = await fetch('data/i.bin', { cache: 'no-store' });
    if (!res.ok) throw new Error('index missing');
    var buf = new Uint8Array(await res.arrayBuffer());
    var iv = buf.slice(0, 12);
    var tag = buf.slice(12, 28);
    var ct = buf.slice(28);
    var sealed = new Uint8Array(ct.length + tag.length);
    sealed.set(ct, 0);
    sealed.set(tag, ct.length);
    var key = await deriveKey(pass);
    var pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: iv }, key, sealed);
    return JSON.parse(new TextDecoder().decode(pt));
  }

  function loadScript(src) {
    return new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = src;
      s.onload = resolve;
      s.onerror = reject;
      document.body.appendChild(s);
    });
  }

  async function start(manifest) {
    window.__PHOTOS__ = { count: manifest.count, items: manifest.items };
    window.__MUSIC_SRC__ = manifest.tracks.map(function (t) { return t.src; });
    window.__MUSIC_META__ = manifest.tracks;
    gate.classList.add('hide');
    document.body.classList.remove('gated');
    try {
      await loadScript('fireworks.js');
      await loadScript('app.js');
    } catch (e) {
      err.textContent = '加载失败，请刷新重试';
      err.hidden = false;
    }
  }

  async function submit() {
    if (busy) return;
    var pass = (input.value || '').trim();
    if (!pass) { input.focus(); return; }
    busy = true;
    btn.disabled = true;
    err.hidden = true;
    try {
      var manifest = await tryUnlock(pass);
      try { sessionStorage.setItem('wz5key', pass); } catch (e) {}
      await start(manifest);
    } catch (e) {
      err.hidden = false;
      input.select();
      btn.disabled = false;
      busy = false;
    }
  }

  btn.addEventListener('click', submit);
  input.addEventListener('keydown', function (e) { if (e.key === 'Enter') submit(); });

  var saved = null;
  try { saved = sessionStorage.getItem('wz5key'); } catch (e) {}
  if (saved) { input.value = saved; submit(); }
  setTimeout(function () { input.focus(); }, 260);
})();
