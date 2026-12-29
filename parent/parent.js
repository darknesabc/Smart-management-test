// 가정통신문 학부모 페이지. 서버는 letter-open (Edge Function), 그림 풀기는 ../letter/pack.js
//  · 링크 코드는 주소의 # 뒤에 있어 GitHub 서버로 보내지지 않아요
//  · 버튼을 눌러야 받아요 (카카오톡 미리보기나 실수로 연 것에 전송량을 안 씀)
//  · 받은 파일은 이 휴대폰 브라우저에 한 벌만 남겨 다시 열 때 또 받지 않아요. 열 때마다 서버에 먼저 물어봐서, 내린 것은 지우고 안 보여 줘요
(() => {
  'use strict';
  const API = 'https://kqxhxrbpxwdmuvcyhcua.supabase.co/functions/v1/letter-open', KEY = 'sb_publishable_T9CnSuoTX52psrp5vZbYuA_6ZTCTlZM';
  const $ = (id) => document.getElementById(id), UA = navigator.userAgent, KAKAO = /KAKAOTALK/i.test(UA), IOS = /iPhone|iPad|iPod/.test(UA);
  const codeNow = () => { let h = location.hash.slice(1); try { h = decodeURIComponent(h); } catch (e) {} return h.toUpperCase().replace(/[^0-9A-Z]/g, ''); };
  const NONE = '지금 볼 수 있는 통신문이 없습니다. 보관 기간이 지났거나 링크가 바뀌었을 수 있습니다. 가장 최근에 받으신 링크로 다시 열어 주세요. 계속 열리지 않으면 담임 선생님께 새 링크를 요청해 주세요.';
  let now = null, urls = [];

  const say = (t) => { $('msg').textContent = t; };
  const cacheKey = (code) => new URL('saved/' + code, location.href).href;
  const box = async () => { try { return await caches.open('rl-letter'); } catch (e) { return null; } };
  async function forget(code) { const c = await box(); if (c) await c.delete(cacheKey(code)).catch(() => {}); }

  async function load(code) {
    let r; try { r = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: KEY }, body: JSON.stringify({ code }) }); } catch (e) { throw new Error('인터넷 연결을 확인한 뒤 다시 눌러 주세요.'); }
    const j = await r.json().catch(() => ({}));
    if (r.status === 429) throw new Error('잘못된 링크로 여러 번 열어 잠시 막혔습니다. 10분 뒤에 다시 열어 주세요.');
    if (r.status === 404 && j.reason === 'none') { await forget(code); throw new Error(NONE); }
    if (!r.ok || !j.url) throw new Error('잠시 문제가 생겼습니다. 조금 뒤 다시 눌러 주세요.');
    const c = await box(), old = c && await c.match(cacheKey(code)).catch(() => null);
    if (old && old.headers.get('X-V') === j.v) return { ...j, buf: await old.arrayBuffer() };
    let f; try { f = await fetch(j.url); } catch (e) { throw new Error('인터넷 연결을 확인한 뒤 다시 눌러 주세요.'); }
    if (!f.ok) throw new Error('통신문을 받지 못했습니다. 다시 눌러 주세요.');
    const buf = await f.arrayBuffer();
    if (c) await c.put(cacheKey(code), new Response(buf.slice(0), { headers: { 'X-V': j.v } })).catch(() => {});
    return { ...j, buf };
  }
  const jpg = (cv) => new Promise(ok => cv.toBlob(ok, 'image/jpeg', .88));

  async function show() {
    const code = codeNow(), b = $('open'); if (code.length !== 12) return say(NONE);
    b.disabled = true; say('통신문을 여는 중입니다…');
    try {
      const j = await load(code), cvs = await RLPack.open(j.buf, '../letter/'), blobs = [];
      for (const cv of cvs) { blobs.push(await jpg(cv)); cv.width = cv.height = 0; }
      if (code !== codeNow()) return reset();
      now = { ...j, buf: null, blobs };
      urls.forEach(u => URL.revokeObjectURL(u)); urls = blobs.map(x => URL.createObjectURL(x));
      $('title').textContent = `${j.name} 학생 ${j.label} 가정통신문`;
      const s = new Date(j.mon + 'T00:00:00Z'), e = new Date(+s + 6 * 864e5), md = (d) => `${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일`;
      say(`${md(s)} ~ ${md(e)}`);
      $('pages').replaceChildren(...urls.map((u, i) => { const m = new Image(); m.src = u; m.alt = `통신문 ${i + 1}번째 장`; return m; }));
      b.hidden = true; $('bar').hidden = false;
      $('tip').textContent = KAKAO ? '저장이 안 되면 카카오톡 메뉴에서 [다른 브라우저로 열기]를 눌러 주세요.' : '다음 주 통신문이 올라올 때까지 볼 수 있습니다.';
    } catch (e) { say(e.message || '열지 못했습니다. 다시 눌러 주세요.'); }
    b.disabled = false;
  }

  let libP = null;
  const pdfLib = () => libP ||= new Promise((ok, no) => { const s = document.createElement('script'); s.src = '../letter/pdf-lib.min.js'; s.onload = () => ok(window.PDFLib); s.onerror = () => { libP = null; s.remove(); no(new Error()); }; document.head.appendChild(s); });
  let file = null;
  async function save() {
    const b = $('save'), tip = $('tip'); b.disabled = true;
    try {
      if (!file) {
        tip.textContent = 'PDF를 만드는 중입니다…';
        const { PDFDocument } = await pdfLib(), d = await PDFDocument.create();
        for (const x of now.blobs) { const im = await d.embedJpg(await x.arrayBuffer()); d.addPage([595.25, 841.87]).drawImage(im, { x: 0, y: 0, width: 595.25, height: 841.87 }); }
        file = new File([await d.save()], `가정통신문_${now.name}_${now.label}.pdf`.replace(/[\\/:*?"<>|]/g, ''), { type: 'application/pdf' });
      }
      if (IOS && navigator.canShare && navigator.canShare({ files: [file] })) {
        try { await navigator.share({ files: [file] }); tip.textContent = '[파일에 저장]을 고르면 휴대폰에 남습니다.'; }
        catch (e) { tip.textContent = e.name === 'AbortError' ? '저장을 취소했습니다.' : 'PDF가 준비됐습니다. 버튼을 한 번 더 눌러 주세요.'; }
      } else {
        const a = document.createElement('a'), u = URL.createObjectURL(file); a.href = u; a.download = file.name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000);
        tip.textContent = KAKAO ? '저장이 안 되면 카카오톡 메뉴에서 [다른 브라우저로 열기]를 눌러 주세요.' : 'PDF를 저장했습니다. 다운로드 폴더를 확인해 주세요.';
      }
    } catch (e) { tip.textContent = 'PDF를 만들지 못했습니다. 다시 눌러 주세요.'; }
    b.disabled = false;
  }
  function reset() { now = null; file = null; urls.forEach(u => URL.revokeObjectURL(u)); urls = []; $('pages').replaceChildren(); $('bar').hidden = true; $('open').hidden = false; $('open').disabled = false; $('title').textContent = '이번 주 가정통신문'; say('아래 버튼을 누르면 자녀의 통신문이 열립니다.'); if (codeNow().length !== 12) { $('open').hidden = true; say(NONE); } }
  $('open').onclick = show; $('save').onclick = save; window.addEventListener('hashchange', reset); reset();
})();
