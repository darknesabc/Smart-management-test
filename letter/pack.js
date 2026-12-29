// 가정통신문 한 명 = 파일 하나. 업무 페이지(올리기 · 확인)와 학부모 페이지(보기)가 같이 써요
//  모양: [배경 번호, 1쪽 크기, 2쪽 크기, 3쪽 크기] (4바이트 숫자 4개) + WebP. 크기 0 = 그 쪽은 안 보냄 (3쪽만 보내는 주)
//  1 · 3쪽은 배경이 비치는 그림이라 볼 때 bg1 · bg3 위에 겹쳐 그려요 (배경은 학생마다 저장 안 함)
//  ⚠ 배경 그림을 바꿀 때: 예전 파일은 두고 새 이름으로 올린 뒤 아래 BG 에 번호를 추가하고 NOW 를 바꿔요 (NOW = [한 줄 평가 보이기, 숨기기])
window.RLPack = (function () {
  'use strict';
  const W = 1240, H = 1754, NOW = [1, 2], BG = { 1: ['bg1.webp', 'bg3.webp'], 2: ['bg1.webp', 'bg3b.webp'] };
  const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  async function shrink(cv, white) {         // 큰 종이 → 150dpi WebP
    const c = canvas(W, H), x = c.getContext('2d'); if (white) { x.fillStyle = '#fff'; x.fillRect(0, 0, W, H); }
    const r = Math.min(W / cv.width, H / cv.height); x.imageSmoothingQuality = 'high'; x.drawImage(cv, (W - cv.width * r) / 2, (H - cv.height * r) / 2, cv.width * r, cv.height * r);
    const b = await new Promise(ok => c.toBlob(ok, 'image/webp', .8)); c.width = c.height = 0;
    if (!b || b.type !== 'image/webp') throw new Error('이 브라우저에서는 올릴 수 없어요. 크롬이나 엣지로 열어 주세요.');
    return b;
  }
  function pack(blobs, noNote) {         // blobs = [1쪽, 2쪽, 3쪽], 안 보내는 쪽은 null
    const h = new DataView(new ArrayBuffer(16)); h.setUint32(0, NOW[noNote ? 1 : 0]); blobs.forEach((b, i) => h.setUint32(4 + i * 4, b ? b.size : 0)); return new Blob([h.buffer, ...blobs.filter(Boolean)], { type: 'application/octet-stream' }); }
  async function open(buf, base) {           // → 완성된 canvas (보낸 쪽만)
    const v = new DataView(buf), bg = BG[v.getUint32(0)], n = [4, 8, 12].map(i => v.getUint32(i));
    if (!bg || !n[2] || 16 + n[0] + n[1] + n[2] !== buf.byteLength) throw new Error('파일이 올바르지 않아요.');
    const img = (blob) => new Promise((ok, no) => { const u = URL.createObjectURL(blob), i = new Image(); i.onload = () => { ok(i); setTimeout(() => URL.revokeObjectURL(u), 5000); }; i.onerror = () => no(new Error('그림을 열지 못했어요.')); i.src = u; });
    const back = async (f) => { const r = await fetch(base + f); if (!r.ok) throw new Error('배경을 불러오지 못했어요.'); return img(await r.blob()); };
    let at = 16; const part = n.map(k => new Blob([buf.slice(at, at += k)], { type: 'image/webp' }));
    const [b1, b3, ...p] = await Promise.all([n[0] ? back(bg[0]) : null, back(bg[1]), ...part.map(b => b.size ? img(b) : null)]);
    return p.map((im, i) => { if (!im) return null; const c = canvas(W, H), x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, W, H); x.imageSmoothingQuality = 'high'; if (i !== 1) x.drawImage(i ? b3 : b1, 0, 0, W, H); x.drawImage(im, 0, 0); return c; }).filter(Boolean);
  }
  return { shrink, pack, open, W, H };
})();
