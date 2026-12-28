/* Soprano e Acordes CCB — Pro (R$ 9,90, pagamento único)
   Grátis: soprano + acordes ao fundo e soprano + acordes suaves.
   Pro: solo + tônica/baixo, só solo, fingerstyle completo.
   PWA: Pix + código da tabela de licenças (mesmo Apps Script dos outros apps).
   Android/Play: compra direta pela Google Play (sem Pix), produto pro_modos. */
(function () {
  'use strict';
  const CFG = {
    app: 'soprano-acordes',
    scriptUrl: 'https://script.google.com/macros/s/AKfycbwx_CEnVMpRdDSI1mkXNNoLwQLf0X_0gCHZRuWYfosaGGJUz3bxhFyc-zOviWb64sVH/exec',
    pixKey: 'meuidwp@duck.com', pixName: 'WESLEY PHILIP A CAPUCHO', pixCity: 'SAO SEBASTIAO',
    price: 9.90, whatsapp: '5512974087661'
  };
  const FREE_MODES = ['sacordes', 'sacordes_suave'];
  const PRO_MODES = ['simple', 'soponly', 'full'];
  const $ = s => document.querySelector(s);
  const PRO = { ok: false, code: '', dev: '', pendingMode: null };
  const native = () => !!(window.AndroidBridge && AndroidBridge.buyPro);
  const isNativeApp = () => native() || !!window.AndroidApp || location.hostname === 'app.local';

  function save() { try { if (PRO.ok) localStorage.setItem('sopranoPro', JSON.stringify({ code: PRO.code, dev: PRO.dev, last: Date.now() })); else localStorage.removeItem('sopranoPro'); } catch (e) { } }
  function load() { try { const s = JSON.parse(localStorage.getItem('sopranoPro') || 'null'); if (s && s.code) { PRO.ok = true; PRO.code = s.code; PRO.dev = s.dev || ''; } } catch (e) { } }
  async function device() {
    let st = ''; try { st = localStorage.getItem('sopranoProDev') || ''; } catch (e) { }
    if (!st) {
      const fp = [navigator.platform, screen.width + 'x' + screen.height, Intl.DateTimeFormat().resolvedOptions().timeZone, navigator.language, navigator.hardwareConcurrency].join('|');
      let h = '';
      try { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(fp)); h = [...new Uint8Array(b)].slice(0, 12).map(x => x.toString(16).padStart(2, '0')).join(''); }
      catch (e) { h = Math.random().toString(16).slice(2); }
      st = 'w-' + h; try { localStorage.setItem('sopranoProDev', st); } catch (e) { }
    }
    return st;
  }
  async function call(body) {
    const ctl = new AbortController(), to = setTimeout(() => ctl.abort(), 20000);
    try {
      const r = await fetch(CFG.scriptUrl, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(Object.assign({ app: CFG.app }, body)), signal: ctl.signal, redirect: 'follow' });
      return await r.json();
    } finally { clearTimeout(to); }
  }
  const MSG = { invalido: 'Código não encontrado. Confira se digitou certo.', bloqueado: 'Este código foi bloqueado. Fale com o suporte.', outro_dispositivo: 'Este código já foi usado em outro aparelho.', servidor: 'Erro no servidor. Tente de novo.' };
  function crc16(s) { let c = 0xFFFF; for (let i = 0; i < s.length; i++) { c ^= s.charCodeAt(i) << 8; for (let j = 0; j < 8; j++) c = (c & 0x8000) ? ((c << 1) ^ 0x1021) & 0xFFFF : (c << 1) & 0xFFFF; } return c.toString(16).toUpperCase().padStart(4, '0'); }
  function pixPayload() {
    const clean = (t, n) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9 ]/g, '').toUpperCase().slice(0, n);
    const f = (id, v) => id + String(v.length).padStart(2, '0') + v;
    const mai = f('00', 'br.gov.bcb.pix') + f('01', CFG.pixKey);
    const p = f('00', '01') + f('26', mai) + f('52', '0000') + f('53', '986') + f('54', CFG.price.toFixed(2)) + f('58', 'BR') + f('59', clean(CFG.pixName, 25)) + f('60', clean(CFG.pixCity, 15)) + f('62', f('05', '***')) + '6304';
    return p + crc16(p);
  }
  function copy(txt, msg) { const done = () => { const m = $('#proMsg'); if (m) m.textContent = msg; }; if (navigator.clipboard) navigator.clipboard.writeText(txt).then(done, done); else done(); }

  function refresh() {
    const b = $('#proBtn'); if (b) b.textContent = PRO.ok ? '⭐ Pro ativo' : '⭐ Pro';
    document.querySelectorAll('#mode option').forEach(o => {
      if (PRO_MODES.includes(o.value)) o.textContent = o.textContent.replace(/ 🔒 Pro$/, '') + (PRO.ok ? '' : ' 🔒 Pro');
    });
  }
  function unlock(code) {
    PRO.ok = true; PRO.code = code || PRO.code; save(); refresh();
    const m = $('#proMsg'); if (m) m.textContent = 'Pro ativado! Obrigado pelo apoio ✓';
    setTimeout(() => { const md = $('#proModal'); if (md) md.classList.remove('show'); }, 900);
    if (PRO.pendingMode) {
      const sel = $('#mode'); const want = PRO.pendingMode; PRO.pendingMode = null;
      if (sel && PRO_MODES.includes(want)) { sel.value = want; sel.dispatchEvent(new Event('change')); }
    }
  }
  async function render() {
    const box = $('#proBody'); if (!box) return;
    const what = '<p class="footnote">Grátis: <b>soprano + acordes ao fundo</b> e <b>soprano + acordes suaves</b>.<br>Pro: <b>solo + tônica/baixo</b>, <b>só solo</b> e <b>fingerstyle completo</b> (com destaque por voz).</p>';
    if (PRO.ok) { box.innerHTML = '<p>✓ Pro ativo. Todos os modos estão liberados.</p>' + what; return; }
    if (isNativeApp()) {
      box.innerHTML = '<p>Os modos Pro são liberados com pagamento único de <b>R$ 9,90</b> pela Google Play.</p>' + what +
        '<div class="recrow"><button id="proBuy">Comprar Pro — R$ 9,90</button><button id="proRestore">Restaurar compra</button></div>' +
        '<p class="footnote" id="proMsg" aria-live="polite"></p>';
      $('#proBuy').onclick = () => { $('#proMsg').textContent = 'Abrindo a Google Play…'; try { AndroidBridge.buyPro(); } catch (e) { $('#proMsg').textContent = 'Compra indisponível neste aparelho.'; } };
      $('#proRestore').onclick = () => { $('#proMsg').textContent = 'Consultando a Google Play…'; try { AndroidBridge.restorePro(); } catch (e) { $('#proMsg').textContent = 'Sem conexão com a Google Play.'; } };
      return;
    }
    const dev = await device();
    box.innerHTML = '<p>Os modos Pro são liberados com pagamento único via Pix · <b>R$ 9,90</b>.</p>' + what +
      '<p><b>1. Pague via Pix</b></p><div class="recrow"><button id="proCopyPix">Copiar Pix copia e cola</button><button id="proCopyKey">Copiar chave</button></div>' +
      '<p class="footnote">Chave: ' + CFG.pixKey + '</p>' +
      '<p><b>2. Envie o comprovante</b></p><div class="recrow"><a class="btnlink" id="proWa" target="_blank" rel="noopener">Enviar no WhatsApp</a></div>' +
      '<p class="footnote">Você recebe um código de uso único, válido neste aparelho.</p>' +
      '<p><b>3. Digite o código</b></p><div class="recrow"><input id="proCode" placeholder="PRO-XXXX-XXXX" autocapitalize="characters" autocomplete="off" style="flex:2;padding:10px;border-radius:10px;background:#111;color:#fff;border:1px solid #3a3a3a"><button id="proGo">Ativar</button></div>' +
      '<p class="footnote" id="proMsg" aria-live="polite"></p>';
    $('#proCopyPix').onclick = () => copy(pixPayload(), 'Pix copia e cola copiado! Cole no app do seu banco.');
    $('#proCopyKey').onclick = () => copy(CFG.pixKey, 'Chave Pix copiada!');
    $('#proWa').href = 'https://wa.me/' + CFG.whatsapp + '?text=' + encodeURIComponent('Olá! Paguei o Pro do Soprano e Acordes CCB via Pix (R$ 9,90). Segue o comprovante. (aparelho ' + dev.slice(0, 10) + ')');
    $('#proGo').onclick = async () => {
      const m = $('#proMsg'); const code = $('#proCode').value.trim();
      if (!code) { m.textContent = 'Digite o código.'; return; }
      m.textContent = 'Verificando…';
      try {
        const r = await call({ acao: 'ativar', codigo: code, dispositivo: dev });
        if (r && r.ok) { PRO.dev = dev; unlock(code.toUpperCase()); }
        else m.textContent = MSG[r && r.erro] || 'Não foi possível ativar.';
      } catch (e) { m.textContent = 'Sem conexão com o servidor. Conecte-se à internet e tente de novo.'; }
    };
  }
  function open(pendingMode) {
    if (pendingMode) PRO.pendingMode = pendingMode;
    const md = $('#proModal'); if (md) { md.classList.add('show'); render(); }
  }

  window.DHPro = {
    FREE_MODES, PRO_MODES,
    isPro: () => PRO.ok,
    isFreeMode: m => FREE_MODES.includes(m),
    open, refresh,
    /* true se pode usar; se for modo Pro sem Pro, abre o paywall e devolve false */
    guard(mode) { if (PRO.ok || FREE_MODES.includes(mode)) return true; open(mode); return false; }
  };
  window.__proResult = function (ok, msg) {
    if (ok) unlock('GOOGLE PLAY');
    else { const m = $('#proMsg'); if (m) m.textContent = msg || 'Não foi possível concluir. Tente de novo.'; }
  };
  load();
  document.addEventListener('DOMContentLoaded', () => {
    refresh();
    const b = $('#proBtn'); if (b) b.onclick = () => open(null);
    if (native()) { try { AndroidBridge.checkPro(); } catch (e) { } }
  });
})();
