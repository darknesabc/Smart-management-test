// 가정통신문 (업무 페이지 보고 · 시험 › 가정통신문) — index.html 이 탭을 처음 열 때 불러와요. 서버 함수: work_step65.sql · 67(학부모 페이지) · 69(양식 고르기) · 70(이름) · 73(2쪽 뽑은 기록) · 74(영어단어 · 아이젠 점수) · 76(학년)
//  · 종이 모양 = bg1~3.webp(PPT 원본에서 바뀌는 글자만 뺀 그림) 위에 글자 · 사진을 그림 → PDF 도 같은 그림
//  · 학생 사진 · 스캔본은 이 창 안에서만 씀 (새로고침하면 사라짐). [올리기]를 누르면 완성된 통신문만 비공개 저장소 letters 에 올라감
//  · 점수 계산은 index.html 의 edCompute 그대로 (X.edu), 취침은 순찰 화면과 같은 기록(work_letter_sleep)
window.RLLetter = (function () {
  'use strict';
  let X = null, root = null;                                        // X = index.html 이 넘겨주는 도구
  const BASE = new URL('.', document.currentScript.src).href;
  const PW = 595.25, PH = 841.87, PX = 1654, PY = 2339, K = PX / PW; // A4 (pt) · 200dpi
  const CLS = ['HS', '서/의치대', '연고대', '블루', '그린'], GRADES = ['고1', '고2', '고3', 'N수'];
  const EDU_NAME = { '전자기기 부정사용': '학습목적 외 전자기기 부정 사용', '취침강제하원(7회)': '취침 강제하원(당일 7회)' };
  const L = { mon: null, floor: null, data: null, busy: '', err: '', hall: 'all', t: '', cls: '', st: '', grades: new Set(['고1', '고2', '고3']),
    halls: {}, pin: new Map(), scans: new Map(), loose: [], dirty: false, only: false, seq: 0, board: null, files: {}, pubErr: '', print: null, printErr: '' };

  // ---------- 작은 도구 ----------
  const E = (v) => X.esc(v), $q = (s) => root.querySelector(s);
  const clsOf = (c) => /^HS/i.test(c || '') ? 'HS' : (c || '');
  // 통신문에 쓰는 이름: 명렬의 앞머리(X_) · 꼬리(A, _B, 2) · 괄호를 뺌. ⚠ 서버의 work_letter_name_ (work_step70.sql) 과 똑같아야 해요
  const nameOf = (n) => {
    const r = String(n || '').normalize('NFC').trim(), a = r.replace(/\([^()]*\)/g, '').trim();
    if (/[가-힣]/.test(a)) return a.replace(/^[^가-힣]+/, '').replace(/[^가-힣]+$/, '');
    return r.replace(/^[A-Za-z0-9]_ */, '').replace(/[ _][A-Z]$/, '');      // 영문 이름은 앞머리와 띄어 쓴 꼬리만
  };
  const hallOf = (seat) => (/^(\d+-\d+)/.exec(seat || '') || [])[1] || '기타';
  const md = (d) => `${+d.slice(5, 7)}/${+d.slice(8, 10)}`;
  const tick = () => new Promise(r => setTimeout(r));
  const rpc = async (fn, a) => { const { data, error } = await X.db.rpc(fn, a); if (error) throw error; return data; };
  const fail = (e) => X.toast(X.isNetErr(e) ? '인터넷 연결을 확인해 주세요.' : (e && e.code === 'PGRST202') ? 'work_step65.sql 을 먼저 실행해 주세요.' : (e && e.message) || '하지 못했어요.', { err: true });
  const safe = (s) => String(s).replace(/[\\/:*?"<>|]/g, '');
  // 주 이름: 그 주 목요일이 속한 달의 몇 번째 목요일인지 (1/4~1/10 → 1월1주차)
  function weekName(mon) { const th = X.addDays(mon, 3); return `${+th.slice(5, 7)}월${Math.ceil(+th.slice(8, 10) / 7)}주차`; }
  const yearOf = (mon) => X.addDays(mon, 3).slice(0, 4);
  const label = () => ((L.data && L.data.week.label) || '').trim() || weekName(L.mon);

  const libs = {};
  const script = (f, get) => libs[f] ||= new Promise((ok, no) => { if (get()) return ok(get()); const s = document.createElement('script'); s.src = BASE + f; s.onload = () => ok(get()); s.onerror = () => { delete libs[f]; s.remove(); no(new Error(`letter 폴더의 ${f} 를 불러오지 못했어요.`)); }; document.head.appendChild(s); });
  const pdfLib = () => script('pdf-lib.min.js', () => window.PDFLib), qrLib = () => script('qrcode.js', () => window.qrcode), jsqr = () => script('jsQR.js', () => window.jsQR), packer = () => script('pack.js?v=2', () => window.RLPack);
  let pdfjsP = null;
  const pdfjs = () => pdfjsP ||= import(BASE + 'pdf.min.mjs').then(m => { m.GlobalWorkerOptions.workerSrc = BASE + 'pdf.worker.min.mjs'; return m; }).catch(e => { pdfjsP = null; throw new Error('letter 폴더의 pdf.min.mjs 를 불러오지 못했어요.'); });
  let kitP = null;                                                   // 글꼴 5개 + 배경 3장 + 한 줄 평가 없는 3쪽(bg3b)
  function kit() {
    return kitP ||= (async () => {
      const fonts = [['RL3', 'Light'], ['RL5', 'Medium'], ['RL7', 'ExtraBold'], ['RL8', 'Heavy'], ['RL9', 'Black']].map(async ([n, f]) => { const x = new FontFace(n, `url("${BASE}SCDream${f}.woff2")`); document.fonts.add(await x.load()); });
      const bg = ['1', '2', '3', '3b'].map(async i => { const r = await fetch(`${BASE}bg${i}.webp`); if (!r.ok) throw new Error(); return createImageBitmap(await r.blob()); });
      await Promise.all(fonts); return Promise.all(bg);
    })().catch(() => { kitP = null; throw new Error('letter 폴더의 글꼴이나 배경 그림을 불러오지 못했어요.'); });
  }

  // ---------- 자료 ----------
  const refDay = (mon) => { const sun = X.addDays(mon, 6); return sun < X.S.today ? sun : X.S.today; };
  const alive = (s) => s.name && !s.left && s.status !== '입학예정' && s.status !== '잔여석';          // 반별 평균은 이 학생들만
  const isPre = (s) => !!s.name && !s.left && s.status === '입학예정';                                 // 명단에는 나오지만 2쪽 인쇄만 (완성 파일 · 올리기 · 사진 짝짓기에서 뺌)
  // 한 층의 그 주 지각 · 취침 · 교육점수
  async function floorStats(floor, mon) {
    const ref = refDay(mon), m0 = ref.slice(0, 7) + '-01', months = [...new Set([mon.slice(0, 7) + '-01', m0])], from = mon < m0 ? mon : m0;
    const sl = await rpc('work_letter_sleep', { p_from: from, p_to: ref, p_floor: floor }), out = {};
    const get = (id) => out[id] ||= { late: 0, sleep: 0, sleepMon: 0, items: [], total: 0 };
    for (const m of months) {
      const by = X.edu(m, await rpc('work_edu_month', { p_month: m, p_floor: floor, p_cum: X.EDU_CUM }));
      Object.entries(by).forEach(([id, o]) => {
        const s = get(id);
        s.late += o.ev.filter(e => e.day.slice(0, 7) === m.slice(0, 7) && e.day >= mon && e.day <= ref && (e.reason === '지각' || e.reason === '무단지각')).length;
        if (m !== m0) return;
        const g = {}; o.ev.filter(e => e.day <= ref).forEach(e => { const x = g[e.reason] ||= { reason: e.reason, pts: 0, cum: e.cum }; x.pts += e.pts; });
        s.items = Object.values(g).sort((a, b) => b.cum - a.cum || b.pts - a.pts); s.total = s.items.reduce((a, x) => a + x.pts, 0);
      });
    }
    Object.entries(sl || {}).forEach(([id, d]) => Object.entries(d).forEach(([day, n]) => { const s = get(id); if (day >= mon) s.sleep += n; if (day >= m0) s.sleepMon += n; }));
    return out;
  }
  async function load(force) {
    const mon = L.mon, floor = X.S.floor, my = ++L.seq, live = () => my === L.seq;
    if (!force && L.data && L.data.mon === mon && L.data.floor === floor) return draw();
    L.floor = floor; L.data = null; L.err = ''; L.hall = 'all'; L.t = '';
    const say = (t) => { if (!live()) return; L.busy = t; const el = root && $q('[data-say]'); if (el) el.textContent = t; };
    say('학생 자료를 불러오는 중…'); draw();
    try {
      const ref = refDay(mon), days = Array.from({ length: 7 }, (_, i) => X.addDays(mon, i));
      const sheets = await Promise.all(days.map(d => rpc('work_sheet', { p_day: d, p_floor: floor })));
      const base = sheets[days.indexOf(ref)] || sheets[0];
      const list = (base.students || []).filter(s => alive(s) || isPre(s)).map(s => ({ pre: isPre(s), id: String(s.student_id), seat: s.seat_no || '', name: s.name, teacher: s.teacher || '', grade: s.grade || '', cls: s.class || '', hall: hallOf(s.seat_no), sched: {} })).sort((a, b) => X.cmpSeat(a.seat, b.seat));
      const byId = Object.fromEntries(list.map(s => [s.id, s]));
      sheets.forEach((sh, d) => (sh.sched || []).forEach(x => {
        const s = byId[x.student_id]; if (!s) return;
        const slot = x.period <= 3 ? 0 : x.period <= 6 ? 1 : 2, t = x.source !== 'lecture' && /병원|치과|의원|진료|검진|상담|심리|가족|개인/.test(x.title || '') ? '개인 일정' : (x.title || '스케줄');   // 병원 · 상담 등은 이름을 안 씀
        const c = s.sched[slot + '-' + d] ||= []; if (!c.includes(t)) c.push(t);
      }));
      say('출결 · 순찰 · 교육점수를 불러오는 중…');
      const [stats, saved, form, sc, gr] = await Promise.all([floorStats(floor, mon), rpc('work_letter_load', { p_mon: mon, p_ids: list.map(s => s.id) }),
        rpc('work_letter_form', { p_mon: mon }).catch(e => { if (e.code === 'PGRST202') return { full: true, fresh: true, note: true, off: true }; throw e; }),
        getScores(mon, list.map(s => s.id)).catch(() => noSc({ err: true })),
        rpc('work_letter_grades', { p_floor: floor }).catch(e => { if (e.code === 'PGRST202') return { grades: {}, none: [], off: true }; throw e; })]);          // 점수를 못 받아도 2쪽 인쇄 등은 그대로 되게
      if (!live()) return;
      const w = saved.week || {}; list.forEach(s => { if (gr.grades[s.id] !== undefined) s.grade = gr.grades[s.id]; });      // 학년은 명렬에서 찾은 것 (work_step76.sql)
      list.forEach(s => { Object.assign(s, stats[s.id] || { late: 0, sleep: 0, sleepMon: 0, items: [], total: 0 }); const n = (saved.notes || {})[s.id] || []; s.n1 = n[0] || ''; s.n2 = n[1] || ''; });
      L.data = { mon, floor, ref, list, byId, week: { label: w.label || '', plan: w.plan || '', at: w.at || null, by: w.by || '' }, form, sc, gr, scAt: Date.now(), avg: w.avg || null, avgAt: w.avg_at || null };
      L.dirty = false; L.busy = ''; L.board = null; L.files = {}; L.pubErr = ''; L.print = null; L.printErr = ''; draw(); loadBoard(); loadPrint();
      if (!L.data.avg || L.data.avg.to < ref) await calcAvg(my, { [floor]: { stats, students: base.students || [] } });
    } catch (e) { if (!live()) return; L.busy = ''; L.err = X.isNetErr(e) ? '인터넷 연결을 확인해 주세요.' : e.code === 'PGRST202' ? 'work_step65.sql 을 먼저 실행해 주세요.' : (e.message || '불러오지 못했어요.'); draw(); }
  }
  // ---------- 영어단어 · 아이젠 (work_step74.sql) ----------
  //  그 주 월~일에 본 시험. 저장해 두지 않고 새로 받음 → 미리보기 · 만들기 · 올리기 · 공개 직전에도 다시 받아서 늘 지금 점수
  //  본인 점수 칸: 'avg' = 본 시험의 평균 / 만점, 'sum' = 점수 합 / 만점 합. 과목마다 여기만 바꾸면 돼요 (득점률 · 반별 평균은 어느 쪽이든 같음)
  const SC_MODE = { word: 'avg', eisen: 'sum', eisen_p: 'sum' }, EIS = [['eisen', '아이젠 공통'], ['eisen_p', '아이젠 확통']];
  const noSc = (x) => ({ rows: {}, miss: {}, avg: {}, old: {}, own_old: 0, avg_old: 0, ...x });
  async function getScores(mon, ids) {
    try { return await rpc('work_letter_scores', { p_mon: mon, p_ids: ids }); }
    catch (e) { if (e.code === 'PGRST202') return noSc({ off: true }); throw e; }
  }
  async function freshScores() {     // 바뀌었으면 true
    const D = L.data; if (!D) return false; D.scAt = Date.now(); const n = await getScores(D.mon, D.list.map(s => s.id));
    if (L.data !== D || JSON.stringify(n) === JSON.stringify(D.sc)) return false; D.sc = n; return true;
  }
  const r1 = (v) => Math.round(v * 10) / 10, scPct = (v) => r1(v).toFixed(1) + '%';
  const scOf = (s, k) => { const x = (L.data.sc.rows[s.id] || {})[k]; if (!x) return null; const d = SC_MODE[k] === 'avg' ? x[2] : 1; return { got: r1(x[0] / d), full: r1(x[1] / d), pct: x[0] / x[1] * 100 }; };
  const scKinds = (s) => { const e = EIS.filter(([k]) => scOf(s, k)); return [['word', '영어단어'], ...(e.length ? e : [['', '아이젠']])]; };      // 점수가 있는 아이젠만. 없으면 '아이젠 -'
  const scTxt = (s, k) => { const x = scOf(s, k); return x ? `${x.got} / ${x.full}` : '-'; };
  const scMiss = (s) => L.data.sc.miss[s.id] || 0;                    // 층에서 본 단어 시험인데 빈칸. 아이젠은 안 하는 학생이 있어서 안 셈
  const scUsed = (s) => { const own = L.data.sc.rows[s.id] || {}; return { p_own: own, p_avg: Object.fromEntries(Object.entries(L.data.sc.avg).filter(([k]) => k === 'word' || own[k])) }; };
  // 반별 평균: 전 층(샘플 층 빼고) 재원생 기준. 한 번 계산하면 서버에 저장해서 모든 담임이 같은 값을 씀
  async function calcAvg(my, have) {
    const D = L.data, mon = D.mon, sum = Object.fromEntries(CLS.map(c => [c, [0, 0, 0]]));
    const say = (t) => { L.avgBusy = t; const el = root && $q('[data-avg]'); if (el) el.innerHTML = avgText(); };
    try {
      for (const f of X.floors) {
        say(`반별 평균 계산 중… (${f}층)`);
        const h = (have || {})[f] || { students: (await rpc('work_sheet', { p_day: D.ref, p_floor: f })).students || [], stats: await floorStats(f, mon) };
        if (my !== L.seq) return;
        h.students.filter(alive).forEach(s => { const g = sum[clsOf(s.class)]; if (!g) return; const v = h.stats[s.student_id] || { late: 0, sleep: 0 }; g[0]++; g[1] += v.late; g[2] += v.sleep; });
      }
      const pick = (i) => Object.fromEntries(CLS.map(c => [c, sum[c][0] ? Math.round(sum[c][i] / sum[c][0] * 10) / 10 : null]));
      const avg = { to: D.ref, late: pick(1), sleep: pick(2) };
      await rpc('work_letter_avg_save', { p_mon: mon, p_avg: avg });
      if (my !== L.seq) return; D.avg = avg; D.avgAt = new Date().toISOString(); say('');
    } catch (e) { if (my !== L.seq) return; say(''); fail(e); }
  }
  const avgText = () => L.avgBusy ? E(L.avgBusy) : L.data && L.data.avg ? `반별 평균: ${md(L.data.avg.to)}까지 기록으로 계산함 <button type="button" class="link-btn" data-a="avg">다시 계산</button>` : '반별 평균: 아직 없음 <button type="button" class="link-btn" data-a="avg">계산하기</button>';

  function targets() {
    if (!L.data) return [];
    const only = L.only && !L.data.form.full && L.data.list.some(s => full(s) && !s.pre);          // [이 학생만 보기] = 처음 받는 학생만
    return L.data.list.filter(s => gOn(s) && (L.hall === 'all' || s.hall === L.hall) && (!L.t || s.teacher === L.t) && (!L.cls || clsOf(s.cls) === L.cls) && (!only || full(s) && !s.pre) && (!L.st || (L.st === 'pre') === s.pre));
  }

  // ---------- 사진 ----------
  //  관마다 { ids: 올릴 때의 학생(좌석 순), photos: 찍은 순서, absent: 사진 없는 학생, whole: 전체사진 }. 짝은 볼 때마다 계산. pin = 학번으로 맞았거나 직접 고른 사진
  function match(hall) {
    const h = L.halls[hall], out = {}; if (!h) return { map: out, left: 0 };
    let k = 0; h.ids.forEach(id => { if (L.pin.has(id) || h.absent.has(id)) return; if (k < h.photos.length) out[id] = k++; });
    return { map: out, left: h.photos.length - k };
  }
  function photoOf(s) { if (L.pin.has(s.id)) return L.pin.get(s.id); const h = L.halls[s.hall]; if (!h) return null; const i = match(s.hall).map[s.id]; return i === undefined ? null : h.photos[i]; }
  // 찍은 시각: JPEG 안의 EXIF(DateTimeOriginal). 없으면 빈칸 → 파일 이름 순서
  async function shotAt(file) {
    try {
      const v = new DataView(await file.slice(0, 262144).arrayBuffer()); if (v.getUint16(0) !== 0xFFD8) return '';
      let p = 2;
      while (p < v.byteLength - 4) {
        const mk = v.getUint16(p), len = v.getUint16(p + 2);
        if (mk === 0xFFE1 && v.getUint32(p + 4) === 0x45786966) {
          const t = p + 10, le = v.getUint16(t) === 0x4949, u16 = (o) => v.getUint16(t + o, le), u32 = (o) => v.getUint32(t + o, le);
          const find = (ifd, tag) => { for (let i = 0, n = u16(ifd); i < n; i++) { const o = ifd + 2 + i * 12; if (u16(o) === tag) return o; } return 0; };
          const str = (o) => { let s = ''; for (let i = 0, a = u32(o + 8); i < 19; i++) s += String.fromCharCode(v.getUint8(t + a + i)); return s; };
          const ex = find(u32(4), 0x8769); const o = ex && find(u32(ex + 8), 0x9003); return o ? str(o) : '';
        }
        if ((mk & 0xFF00) !== 0xFF00 || mk === 0xFFDA) break; p += 2 + len;
      }
    } catch (e) {}
    return '';
  }
  async function shrink(file) {
    let b; try { b = await createImageBitmap(file); } catch (e) { throw new Error(`"${file.name}" 사진을 열 수 없어요. ${/hei[cf]$/i.test(file.name) ? '아이폰 HEIC 사진이에요. JPG로 바꿔 주세요.' : 'JPG나 PNG 사진인지 확인해 주세요.'}`); }
    const r = Math.min(1, 1400 / Math.max(b.width, b.height)), c = document.createElement('canvas'); c.width = Math.round(b.width * r); c.height = Math.round(b.height * r);
    c.getContext('2d').drawImage(b, 0, 0, c.width, c.height); b.close();
    const blob = await new Promise(ok => c.toBlob(ok, 'image/jpeg', .88)); return { blob, url: URL.createObjectURL(blob) };
  }
  async function addPhotos(files) {
    if (L.busy) return;
    const ids = L.data.byId, pins = [], wholes = [], rest = [];
    files.forEach(f => {
      const n = f.name.normalize('NFC').replace(/\.[^.]+$/, ''), id = (n.match(/\d+/g) || []).find(x => ids[x]), w = /^(\d+-\d+)관/.exec(n);
      if (id) pins.push([id, f]); else if (w) wholes.push([w[1], f]); else rest.push(f);
    });
    if (rest.length && L.hall === 'all') return X.toast('먼저 관을 하나 골라 주세요. 사진을 그 관의 좌석 순서대로 짝지어요.', { err: true });
    const total = files.length; let done = 0; const step = async (f) => { busy(`사진 여는 중… ${++done}/${total}`); return shrink(f); };
    try {
      for (const [id, f] of pins) L.pin.set(id, await step(f));
      for (const [h, f] of wholes) hallBox(h).whole = await step(f);
      if (rest.length) {
        const h = hallBox(L.hall), ks = await Promise.all(rest.map(async f => ({ f, t: await shotAt(f) })));
        const timed = ks.every(k => k.t); ks.sort((a, b) => (timed ? a.t.localeCompare(b.t) : 0) || a.f.name.localeCompare(b.f.name, 'ko', { numeric: true }));
        const ph = []; for (const k of ks) ph.push(await step(k.f));
        const now = targets().filter(s => full(s) && !s.pre).map(s => s.id);
        if (h.photos.length && !confirm(`${L.hall}관에 이미 넣은 사진 ${h.photos.length}장이 있어요.\n[확인] 새 사진 ${ph.length}장으로 바꾸기\n[취소] 그대로 두기`)) return busy('');
        now.forEach(id => { const s = ids[id]; if (s.hall === L.hall && !pins.some(p => p[0] === id)) L.pin.delete(id); });
        h.photos = ph; h.ids = now; h.absent = new Set();
        const m = match(L.hall), none = now.filter(id => m.map[id] === undefined && !L.pin.has(id)).length;
        X.toast(m.left || none ? `사진 ${ph.length}장 · 학생 ${now.length}명이라 수가 달라요. 어긋난 곳부터 고쳐 주세요.` : `사진 ${ph.length}장을 ${timed ? '찍은 시각' : '파일 이름'} 순서대로 짝지었어요. 맞는지 확인해 주세요.`, m.left || none ? { err: true } : {});
      } else X.toast(`사진 ${pins.length + wholes.length}장을 이름으로 짝지었어요.`);
    } catch (e) { fail(e); }
    busy('');
  }
  const hallBox = (h) => L.halls[h] ||= { ids: [], photos: [], absent: new Set(), whole: null };

  // ---------- 이번 주 양식 (work_step69.sql) ----------
  const UP = 144 / K;                                                // 한 줄 평가를 숨기면 그 아래를 이만큼(pt) 올림 (bg3b.webp 도 같은 만큼 올린 그림)
  //  3쪽만 보내는 주에도 처음 받는 학생(1~3쪽을 받은 적 없음, 서버가 알려 줌)은 1~3쪽. [처음 받는 학생]을 3쪽만으로 고르면 모두 3쪽
  const full = (s) => L.data.form.full || L.data.form.fresh && (s.pre || !!(L.files[s.id] || {}).new);
  const pagesOf = (s) => full(s) ? [1, 2, 3] : [3];                  // 보낼 쪽
  const noNote = () => !L.data.form.note;
  async function saveForm(k, v) {
    const D = L.data, f = { ...D.form, [k]: v };
    try { busy('저장하는 중…'); await rpc('work_letter_form_save', { p_mon: D.mon, p_full: f.full, p_fresh: f.fresh, p_note: f.note }); D.form = f; const n = L.board ? L.board.floors.reduce((a, x) => a + x.up, 0) : 0; X.toast(n ? `바꿨어요. 이미 올린 ${n}명은 예전 양식 그대로예요. 바꾸려면 다시 [올리기]를 해 주세요.` : '바꿨어요. 다음 주도 이대로 이어져요.', { ms: 7000 }); } catch (e) { fail(e); }
    busy('');
  }

  // ---------- 차주 일정표 ----------
  //  한 줄 = 일정 하나. "1월 12일 화요일 14시 설명회 연사 : 홍길동 장소 : 203호" → 날짜 · 시간 · 내용 · 연사 · 장소로 나눔. 안 맞는 줄은 그대로 한 줄로 (빠지지 않음)
  const PLAN_MAX = 8, DOW = '일월화수목금토';
  function planRows(text, mon) {
    const lines = String(text || '').split('\n').map(t => t.replace(/\s+/g, ' ').trim()).filter(Boolean), warn = [], head = { who: '', at: '' };
    const wd = '(?: ?\\(?([월화수목금토일])(?:요일\\)?|\\)|(?=[ ~]|$)))?', dayRe = new RegExp(`^(\\d{1,2})(?:월 ?|[/.] ?)(\\d{1,2})일?(?![\\d시:])${wd}(?: ?[~–-] ?(?:(\\d{1,2})(?:월 ?|[/.] ?))?(\\d{1,2})일?(?![\\d시:])${wd})?[ ,]*`);
    const one = '(?:(?:오전|오후|낮|저녁) ?)?\\d{1,2}(?:시(?: ?\\d{1,2}분| ?반(?= |$|[~–-]))?|:\\d{2})', timeRe = new RegExp(`^${one}(?: ?[~–-] ?${one}| ?부터)?(?=[ ,]|$)[ ,]*`);
    const day = (m, d, w) => {
      m = +m; d = +d; if (m < 1 || m > 12 || d < 1 || d > 31) return null;
      let y = +mon.slice(0, 4); if (m < +mon.slice(5, 7) - 6) y++; const real = DOW[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
      if (w && w !== real) warn.push(`${m}월 ${d}일은 ${real}요일이에요. 요일을 확인해 주세요.`);
      return { m, d, w: w || real };
    };
    const rows = lines.slice(0, PLAN_MAX).map(raw => {
      let t = raw.replace(/^[-•·*▶▪■□○●] ?/, ''), date = '', time = '', who = '', at = '';
      const d = dayRe.exec(t), a = d && day(d[1], d[2], d[3]);
      if (a) { const b = d[5] ? day(d[4] || d[1], d[5], d[6]) : 0; if (b !== null) { date = !b ? `${a.m}월 ${a.d}일 (${a.w})` : `${a.m}월 ${a.d}${b.m === a.m ? '' : '일'}~${b.m === a.m ? '' : b.m + '월 '}${b.d}일 (${a.w}~${b.w})`; t = t.slice(d[0].length); } }
      const h = timeRe.exec(t); if (h) { time = h[0].replace(/[ ,]+$/, ''); t = t.slice(h[0].length); }
      const cut = t.split(/(?:^|[ ,/|(])(연사|강사|발표자|장소|위치) ?[:：] ?/); let body = cut[0];
      for (let i = 1; i < cut.length; i += 2) { const k = /장소|위치/.test(cut[i]) ? 'at' : 'who', v = cut[i + 1].replace(/[ ,/|]+$/, ''); head[k] = head[k] && head[k] !== cut[i] ? { who: '연사', at: '장소' }[k] : cut[i]; if (k === 'at') at = at ? `${at}, ${v}` : v; else who = who ? `${who}, ${v}` : v; }
      body = body.replace(/^[ :,/|-]+|[ ,/|-]+$/g, '');
      return date || time || who || at ? { date, time, body, who, at } : { note: raw };
    });
    if (lines.length > PLAN_MAX) warn.push(`${PLAN_MAX}줄까지만 들어가요. 뒤의 ${lines.length - PLAN_MAX}줄은 빠져요.`);
    const has = (k) => rows.some(x => x[k]), cols = [['date', '날짜'], ['time', '시간'], ['body', '내용'], ['who', head.who || '연사'], ['at', head.at || '장소']].filter(([k]) => k === 'body' ? rows.some(x => !x.note) : has(k));
    return { rows, cols, warn };
  }
  function drawPlan(c, T, bottom) {   // 칸 위쪽 661pt ~ bottom. 줄 수에 맞춰 높이와 글씨 크기를 정함
    const { rows, cols } = planRows(L.data.week.plan, L.data.mon); if (!rows.length) return;
    const X0 = 42, X1 = 558, y0 = 668, hh = cols.length ? 17 : 0, ink = '#1A1A1A', blue = '#1F5F9F', room = bottom - 7 - y0 - hh; let h = Math.min(23, room / rows.length), z = Math.max(7.6, Math.min(9.6, h * .5));
    const mw = (t, bold) => { c.font = `${bold ? 'bold ' : ''}${z}px RL3, Pretendard, sans-serif`; return c.measureText(t).width; };
    const cap = { date: 140, time: 92, who: 100, at: 110 }, W = {}; let left = X1 - X0;
    cols.forEach(([k, n]) => { if (k !== 'body') left -= W[k] = Math.min(cap[k], Math.max(mw(n, true), ...rows.map(x => mw(x[k] || '', k === 'date'))) + 18); }); W.body = left;
    const long = (r) => r.note ? mw(r.note) > (X1 - X0 - 18) * 1.1 : mw(r.body) > (W.body - 16) * 1.1, w8 = rows.map(r => long(r) ? 1.6 : 1), sum = w8.reduce((a, v) => a + v, 0);   // 긴 줄은 칸을 높여 두 줄로
    h = Math.min(23, room / sum); z = Math.max(7.2, Math.min(z, h * .62)); const H = hh + h * sum;
    c.fillStyle = '#fff'; c.fillRect(X0, y0, X1 - X0, H); if (hh) { c.fillStyle = '#E4EDF7'; c.fillRect(X0, y0, X1 - X0, hh); }
    const line = (x1, y1, x2, y2, col = '#CBD6E2') => { c.strokeStyle = col; c.lineWidth = .6; c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke(); };
    let x = X0; cols.forEach(([k, n], i) => { T(n, x + W[k] / 2, y0 + hh / 2 + .4, 8.6, 'RL5', blue); if (i) line(x, y0, x, y0 + hh); x += W[k]; });
    const text = (t, x, y, max, o) => {                                            // 길면 두 줄로, 그래도 길면 줄여서
      const w = mw(t, o.bold), sp = [...t.matchAll(/ /g)].map(m => m.index); if (w <= max || !sp.length || w < max * 1.1) return T(t, x, y, z, 'RL3', o.color || ink, { ...o, max });
      const at = sp.reduce((a, b) => Math.abs(b - t.length / 2) < Math.abs(a - t.length / 2) ? b : a), z2 = Math.min(z, h * .68); T(t.slice(0, at), x, y - h * .37, z2, 'RL3', o.color || ink, { ...o, max }); T(t.slice(at + 1), x, y + h * .4, z2, 'RL3', o.color || ink, { ...o, max });
    };
    let yy = y0 + hh; rows.forEach((r, i) => {
      const y = yy, rh = h * w8[i], m = y + rh / 2 + .3; yy += rh; line(X0, y, X1, y);
      if (r.note) return text(r.note, X0 + 9, m, X1 - X0 - 18, { align: 'left' });
      let x = X0; cols.forEach(([k], j) => { if (j) line(x, y, x, y + rh); if (r[k]) k === 'body' ? text(r[k], x + 9, m, W[k] - 16, { align: 'left' }) : text(r[k], x + W[k] / 2, m, W[k] - 8, k === 'date' ? { bold: true, color: blue } : {}); x += W[k]; });
    });
    line(X0, y0, X1, y0, '#7FA3C7'); line(X0, y0 + H, X1, y0 + H, '#7FA3C7');
  }
  function planView(text) {           // 입력 칸 아래 미리보기
    const { rows, cols, warn } = planRows(text, L.data.mon); if (!rows.length) return '';
    return `<div class="lt-w"><table class="lt-t">${cols.length ? `<thead><tr>${cols.map(x => `<th>${x[1]}</th>`).join('')}</tr></thead>` : ''}<tbody>${rows.map(r => r.note ? `<tr><td colspan="${cols.length || 1}">${E(r.note)}</td></tr>` : `<tr>${cols.map(([k]) => `<td${k === 'body' ? '' : ' style="white-space:nowrap"'}>${E(r[k])}</td>`).join('')}</tr>`).join('')}</tbody></table></div>${warn.map(w => `<p class="meta2" style="margin-top:6px"><b style="color:var(--late)">${E(w)}</b></p>`).join('')}`;
  }

  // ---------- 종이 그리기 ----------
  function pen(c) {
    c.setTransform(K, 0, 0, K, 0, 0); c.textBaseline = 'middle';
    return (t, x, y, size, font, color, o = {}) => {
      t = String(t ?? ''); if (!t) return 0; const set = (z) => { c.font = `${o.bold ? 'bold ' : ''}${z}px ${font}, Pretendard, sans-serif`; };
      set(size); let w = c.measureText(t).width; if (o.max && w > o.max) { set(size * o.max / w); w = o.max; }
      c.fillStyle = color; c.textAlign = o.align || 'center'; c.fillText(t, x, y); return w;
    };
  }
  async function cover(c, p, x, y, w, h) {
    c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip();
    if (!p) { c.fillStyle = '#EEF2F7'; c.fillRect(x, y, w, h); c.restore(); return false; }
    const b = await createImageBitmap(p.blob), r = Math.max(w / b.width, h / b.height); c.imageSmoothingQuality = 'high';
    c.drawImage(b, x + (w - b.width * r) / 2, y + (h - b.height * r) / 2, b.width * r, b.height * r); b.close(); c.restore(); return true;
  }
  async function page(n, s, noQr, bare) { // noQr = 완성본: 2쪽 QR 을 안 그림 (QR 은 인쇄용 종이에만). bare = 배경 없이 (학부모 페이지용)
    const bg = await kit(), cv = document.createElement('canvas'); cv.width = PX; cv.height = PY;
    const c = cv.getContext('2d'); if (!bare) c.drawImage(bg[n === 3 && noNote() ? 3 : n - 1], 0, 0, PX, PY); const T = pen(c), D = L.data, name = nameOf(s.name), blue = '#1F5F9F', ink = '#1A1A1A';
    if (n < 3) { const f = n === 1 ? 'RL5' : 'RL7'; [s.seat, s.id, name].forEach((v, i) => T(v, 485.5, [34.6, 57.2, 79.8][i], 11, f, blue, { max: 126 })); }
    if (n === 1) {
      T(`겨울방학, 목표를 향한 “${name}”의`, 298, 140.5, 36, 'RL8', '#1F3A93', { max: 535 }); T('도전을 함께합니다.', 298, 184, 36, 'RL8', '#1F3A93');
      const h = L.halls[s.hall];
      if (!await cover(c, photoOf(s), 99.2, 270, 183.5, 298)) T('사진 없음', 191, 419, 12, 'RL5', '#8A97A8');
      if (!await cover(c, h && h.whole, 325, 270, 183.5, 298)) T('사진 없음', 416.7, 419, 12, 'RL5', '#8A97A8');
      T(`러셀대치학원 담임 ${nameOf(s.teacher)} 드림`, 298, 678, 20, 'RL3', '#0F2F57', { bold: true, max: 500 });
    }
    if (n === 2 && !noQr) {
      const q = (await qrLib())(0, 'M'); q.addData(`RLW|${D.mon}|${s.id}`); q.make();
      const m = q.getModuleCount(), W = 42, u = W / (m + 4), x0 = 508, y0 = 742; c.fillStyle = '#fff'; c.fillRect(x0, y0, W, W); c.fillStyle = '#000';
      for (let i = 0; i < m; i++) for (let j = 0; j < m; j++) if (q.isDark(i, j)) c.fillRect(x0 + (j + 2) * u, y0 + (i + 2) * u, u + .06, u + .06);
    }
    if (n === 3) {
      if (!full(s)) { c.fillStyle = '#fff'; c.fillRect(528, 809, 30, 14); }                        // 3쪽만 보낼 때는 아래 '03' 을 지움
      const sp = (t) => t.length <= 3 ? [...t].join(' ') : t;
      T(yearOf(D.mon) + '년', 51.8, 21.6, 7.6, 'RL9', '#fff'); T(label(), 50.6, 39, 9.4, 'RL9', '#fff', { max: 62 });
      T(sp(name), 390.8, 47.6, 11, 'RL3', ink, { bold: true, max: 52 }); T(s.cls || '-', 459, 47.6, 11, 'RL3', ink, { bold: true, max: 56 }); T(sp(nameOf(s.teacher)), 528, 47.6, 11, 'RL3', ink, { bold: true, max: 52 });
      if (noNote()) c.translate(0, -UP);
      const lx = { align: 'left', max: 368 }; if (!noNote()) { T(s.n1, 188, 82.8, 8.8, 'RL3', ink, { ...lx, bold: true }); T(s.n2, 188, 101.5, 8.8, 'RL3', ink, lx); }
      T(s.late + '회', 106.5, 203, 17, 'RL9', ink); T(s.sleep + '회', 216, 203, 17, 'RL9', ink);
      const KS = scKinds(s), bx = [41.7, 269.6], cw = (bx[1] - bx[0]) / KS.length;          // 영어단어 + 이 학생이 본 아이젠만
      if (KS.length > 1 && KS[1][0]) {          // 배경의 '아이젠' 글자와 칸 줄을 덮고 다시 그림
        c.fillStyle = '#F9FBFC'; c.fillRect(43.4, 291, 224.6, 74); c.fillStyle = '#ADC6E2'; KS.slice(1).forEach((_, i) => c.fillRect(bx[0] + cw * (i + 1) - .5, 292.6, 1, 70.8));
        KS.forEach(([, t], i) => T(t, bx[0] + cw * (i + .5), 305, KS.length > 2 ? 8.2 : 8.6, 'RL5', ink));
        c.fillStyle = '#fff'; c.fillRect(387.4, 287, 162.3, 102.6); c.fillStyle = '#E6E9F0'; for (let i = 0; i < 5; i++) c.fillRect(387, 303 + i * 17.4, 163, .8);
        const tw = 163.6 / KS.length; KS.slice(1).forEach((_, i) => c.fillRect(386.4 + tw * (i + 1), 286.2, .8, 104)); KS.forEach(([, t], i) => T(t, 386.4 + tw * (i + .5), 294.6, KS.length > 2 ? 7 : 7.6, 'RL3', ink, { max: tw - 5 }));
      }
      KS.forEach(([k], i) => {
        const x0 = KS[1][0] ? bx[0] + cw * (i + .5) : i ? 216 : 107, x = k && scOf(s, k); if (!x) return T('-', x0, 338, 17, 'RL9', ink);
        c.font = '17px RL9'; const a = c.measureText(String(x.got)).width, tail = ` / ${x.full}점`; c.font = '8.6px RL3'; const b = c.measureText(tail).width, z = x0 - (a + b) / 2;
        T(x.got, z, 335, 17, 'RL9', ink, { align: 'left' }); T(tail, z + a, 338, 8.6, 'RL3', ink, { align: 'left' }); T(`득점률 ${scPct(x.pct)}`, x0, 354, 7.6, 'RL3', ink);
      });
      CLS.forEach((k, i) => {
        const v = (g) => { const a = D.avg && D.avg[g] && D.avg[g][k]; return a === null || a === undefined ? '-' : a.toFixed(1) + '회'; };
        const y1 = 166.2 + i * 17.45, y2 = 311.2 + i * 17.4; T(v('late'), 426.8, y1, 7.6, 'RL3', ink); T(v('sleep'), 509.5, y1, 7.6, 'RL3', ink); const q = (g) => { const a = g && (D.sc.avg[g] || {})[k]; return a || a === 0 ? scPct(+a) : '-'; }, tw = 163.6 / KS.length; KS.forEach(([g], j) => T(q(g), KS[1][0] ? 386.4 + tw * (j + .5) : j ? 509.5 : 426.8, y2, 7.6, 'RL3', ink));
      });
      for (let r = 0; r < 3; r++) for (let d = 0; d < 7; d++) {
        const ts = s.sched[r + '-' + d]; if (!ts) continue; const x = 133.8 + d * 64.25, y = 446.6 + r * 19.45;
        let ln = ts.length === 1 && /\s/.test(ts[0]) && ts[0] !== '개인 일정' ? (() => { const a = ts[0].trim().split(/\s+/); return [a.shift(), a.join(' ')]; })() : ts.length > 2 ? [ts[0], `외 ${ts.length - 1}개`] : ts;
        ln.forEach((t, i) => T(t, x, y + (ln.length > 1 ? (i ? 4 : -4) : 0), 6.2, 'RL3', ink, { max: 60 }));
      }
      if (s.total) { const w = T('- ' + s.total, 110, 592, 17, 'RL9', '#FF0000'); T('점', 110 + w / 2 + 8, 595.5, 7.6, 'RL3', ink); }
      else { T('0', 110, 592, 17, 'RL9', ink); T('점', 122, 595.5, 7.6, 'RL3', ink); }
      const it = s.items.map(e => { const t = EDU_NAME[e.reason] || e.reason; return e.reason === '취침' ? [`당일 3회 누적된 졸음 및 취침(${e.pts})_ 총 ${s.sleepMon}회`, e.cum] : [`${t}(${e.pts})`, e.cum]; });
      const two = it.length > 3, show = it.length > 6 ? it.slice(0, 5).concat([[`외 ${it.length - 5}가지`, false]]) : it;
      if (!show.length) T('이번 달 교육점수가 없습니다.', 249, 583.7, 8.6, 'RL3', ink, { align: 'left' });
      show.forEach(([t, red], i) => {
        const x = 239 + (two && i > 2 ? 165 : 0), y = 562.8 + (i % 3) * 20.9;
        c.fillStyle = '#1B2430'; c.beginPath(); c.arc(x, y, 6.6, 0, 7); c.fill(); c.strokeStyle = '#fff'; c.lineWidth = 1.5; c.lineCap = c.lineJoin = 'round'; c.beginPath(); c.moveTo(x - 2.9, y + .2); c.lineTo(x - .8, y + 2.4); c.lineTo(x + 3, y - 2.2); c.stroke();
        T(t, x + 10, y, 8.6, 'RL3', red ? '#FF0000' : ink, { align: 'left', max: two ? 148 : 310 });
      });
      drawPlan(c, T, noNote() ? 792 + UP : 792);
    }
    return cv;
  }
  const jpg = async (cv) => { const b = await new Promise(ok => cv.toBlob(ok, 'image/jpeg', .9)); cv.width = cv.height = 0; return new Uint8Array(await b.arrayBuffer()); };
  async function putPage(doc, bytes, w = PX, h = PY) {
    const im = await doc.embedJpg(bytes), p = doc.addPage([PW, PH]), r = Math.min(PW / w, PH / h); p.drawImage(im, { x: (PW - w * r) / 2, y: (PH - h * r) / 2, width: w * r, height: h * r });
  }

  // ---------- 스캔본 ----------
  async function readScan(cv) {      // QR 찾기 → {id, mon, turn}. 전체를 줄여서 먼저, 안 되면 네 귀퉁이를 크게
    const Q = await jsqr(), W = cv.width, H = cv.height, tries = [[0, 0, W, H, 1400 / Math.max(W, H)]];
    const cw = Math.round(W * .4), ch = Math.round(H * .3); [[W - cw, H - ch], [0, 0], [0, H - ch], [W - cw, 0]].forEach(([x, y]) => { tries.push([x, y, cw, ch, 1], [x, y, cw, ch, 1.8]); });
    for (const [x, y, w, h, r] of tries) {
      const t = document.createElement('canvas'); t.width = Math.round(w * r); t.height = Math.round(h * r); const c = t.getContext('2d', { willReadFrequently: true }); c.drawImage(cv, x, y, w, h, 0, 0, t.width, t.height);
      const d = c.getImageData(0, 0, t.width, t.height), q = Q(d.data, t.width, t.height), m = q && /^RLW\|(\d{4}-\d\d-\d\d)\|(.+)$/.exec(q.data);
      if (m) { const a = q.location.topLeftCorner, b = q.location.topRightCorner; const at = (p) => [x + p.x / r, y + p.y / r], l = q.location; return { mon: m[1], id: m[2], quad: [l.topLeftCorner, l.topRightCorner, l.bottomRightCorner, l.bottomLeftCorner].map(at), turn: (Math.round(Math.atan2(b.y - a.y, b.x - a.x) / (Math.PI / 2)) + 4) % 4 }; }
    }
    return null;
  }
  function turned(cv, k) {           // k × 90° 돌아가 있던 종이를 바로 세움
    if (!k) return cv; const o = document.createElement('canvas'), odd = k % 2; o.width = odd ? cv.height : cv.width; o.height = odd ? cv.width : cv.height;
    const c = o.getContext('2d'); c.translate(o.width / 2, o.height / 2); c.rotate(-k * Math.PI / 2); c.drawImage(cv, -cv.width / 2, -cv.height / 2); return o;
  }
  // QR 지우기: 네 꼭짓점을 조금 키운 자리만 둘레의 종이색으로 덮음 (비스듬한 종이도 그 모양대로)
  function wipe(cv, quad) {
    const c = cv.getContext('2d'), cx = quad.reduce((a, p) => a + p[0], 0) / 4, cy = quad.reduce((a, p) => a + p[1], 0) / 4, big = (k) => quad.map(([x, y]) => [cx + (x - cx) * k, cy + (y - cy) * k]);
    const ring = big(1.2), px = []; ring.forEach(([x0, y0], i) => { const [x1, y1] = ring[(i + 1) % 4]; for (let t = 0; t < 1; t += .04) { const x = Math.round(x0 + (x1 - x0) * t), y = Math.round(y0 + (y1 - y0) * t); if (x >= 0 && y >= 0 && x < cv.width && y < cv.height) px.push([...c.getImageData(x, y, 1, 1).data]); } });
    px.sort((a, b) => (b[0] + b[1] + b[2]) - (a[0] + a[1] + a[2])); const m = px[Math.floor(px.length / 3)] || [255, 255, 255];      // 밝은 쪽 = 종이 (글씨 · 줄은 어두움)
    c.fillStyle = `rgb(${m[0]},${m[1]},${m[2]})`; c.beginPath(); big(1.1).forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.closePath(); c.fill();
  }
  // QR 을 못 읽은 종이: 바로 선 종이의 오른쪽 아래에서 어두운 네모 덩어리를 찾음 (흐려도 됨). 없으면 null (아무것도 안 지움)
  function guessQr(cv) {
    const kx = cv.width / PW, ky = cv.height / PH, x0 = 485, y0 = 712, n = 45, h = 42, c = cv.getContext('2d'), sum = new Float64Array(n * h), all = new Uint32Array(n * h);
    const d = c.getImageData(Math.round(x0 * kx), Math.round(y0 * ky), Math.round(n * 2 * kx), Math.round(h * 2 * ky)), W = d.width;
    for (let y = 0; y < d.height; y++) for (let x = 0; x < W; x++) { const i = (y * W + x) * 4, g = Math.min(h - 1, Math.floor(y / ky / 2)) * n + Math.min(n - 1, Math.floor(x / kx / 2)); all[g]++; sum[g] += d.data[i] + d.data[i + 1] + d.data[i + 2]; }
    const paper = [...sum].map((v, i) => v / (all[i] || 1)).sort((a, b) => b - a)[Math.floor(n * h / 5)], on = new Uint8Array(n * h);
    // 3×3 칸(6pt) 평균이 종이보다 뚜렷이 어두운 곳만 — 손글씨 한 줄 · 밑줄은 안 걸림
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < n - 1; x++) { let s = 0, t = 0; for (let v = -1; v < 2; v++) for (let u = -1; u < 2; u++) { s += sum[(y + v) * n + x + u]; t += all[(y + v) * n + x + u]; } if (s < t * paper * .78) on[y * n + x] = 1; }
    let best = null;                                                // 이어진 덩어리 가운데 가장 큰 것
    on.forEach((v, k) => { if (v !== 1) return; const st = [k], b = { n: 0, a: 1e9, b: 1e9, e: -1, f: -1 }; on[k] = 2;
      while (st.length) { const q = st.pop(), x = q % n, y = (q - x) / n; b.n++; b.a = Math.min(b.a, x); b.e = Math.max(b.e, x); b.b = Math.min(b.b, y); b.f = Math.max(b.f, y); [q - 1, q + 1, q - n, q + n].forEach(m => { if (on[m] === 1) { on[m] = 2; st.push(m); } }); }
      if (!best || b.n > best.n) best = b; });
    if (!best) return null; const w = (best.e - best.a + 1) * 2, g = (best.f - best.b + 1) * 2; if (w < 22 || g < 22 || w > 56 || g > 56 || best.n < (best.e - best.a + 1) * (best.f - best.b + 1) * .6) return null;
    const X0 = (x0 + best.a * 2 - 1) * kx, X1 = (x0 + best.e * 2 + 3) * kx, Y0 = (y0 + best.b * 2 - 1) * ky, Y1 = (y0 + best.f * 2 + 3) * ky; return [[X0, Y0], [X1, Y0], [X1, Y1], [X0, Y1]];
  }
  async function redo(x, fn) {       // 못 찾은 종이 한 장을 다시 그림 (돌리기 · QR 지우기)
    const b = await createImageBitmap(x.blob); let cv = document.createElement('canvas'); cv.width = b.width; cv.height = b.height; cv.getContext('2d').drawImage(b, 0, 0); b.close();
    cv = fn(cv) || cv; x.blob = await new Promise(ok => cv.toBlob(ok, 'image/jpeg', .9)); URL.revokeObjectURL(x.url); x.url = URL.createObjectURL(x.blob); x.w = cv.width; x.h = cv.height;
  }
  async function addScans(files) {
    if (L.busy) return;
    let ok = 0, no = 0, other = 0, dup = 0, n = 0, early = 0;
    if (!L.board) await loadBoard();
    // 2쪽은 첫 통신문에만 들어가요 → 아직 1~3쪽을 받은 적 없는 학생은 예전 주에 미리 인쇄한 종이도 맞는 종이
    const first = (s) => s.pre || !!(L.files[s.id] || {}).new;
    const take = async (cv, from) => {
      busy(`스캔본 읽는 중… ${++n}장`); const q = await readScan(cv), st = q && L.data.byId[q.id], good = st && (q.mon === L.mon || q.mon < L.mon && first(st));
      if (q) wipe(cv, q.quad);
      const t = turned(cv, q ? q.turn : 0), w = t.width, h = t.height, blob = await new Promise(r => t.toBlob(r, 'image/jpeg', .85)), x = { blob, w, h, url: URL.createObjectURL(blob), from, wiped: !!q };
      if (good) { if (L.scans.has(q.id)) dup++; L.scans.set(q.id, x); ok++; if (q.mon !== L.mon) early++; } else { x.why = q ? (q.mon !== L.mon ? `${md(q.mon)} 주에 인쇄한 종이` : '이 층에 없는 학생') : 'QR을 못 읽음'; L.loose.push(x); q ? other++ : no++; }
    };
    busy('스캔본 여는 중…');
    try {
      for (const f of files) {
        if (/\.pdf$/i.test(f.name) || f.type === 'application/pdf') {
          const lib = await pdfjs(), doc = await lib.getDocument({ data: await f.arrayBuffer(), isEvalSupported: false }).promise;
          for (let i = 1; i <= doc.numPages; i++) {
            const p = await doc.getPage(i), v0 = p.getViewport({ scale: 1 }), v = p.getViewport({ scale: 2339 / Math.max(v0.width, v0.height) }), cv = document.createElement('canvas'); cv.width = Math.round(v.width); cv.height = Math.round(v.height);
            await p.render({ canvasContext: cv.getContext('2d'), viewport: v }).promise; await take(cv, `${f.name} ${i}쪽`); p.cleanup(); await tick();
          }
          await doc.destroy();
        } else {
          let b; try { b = await createImageBitmap(f); } catch (e) { throw new Error(`"${f.name}" 파일을 열 수 없어요. PDF · JPG · PNG 만 돼요.`); }
          const r = Math.min(1, 2339 / Math.max(b.width, b.height)), cv = document.createElement('canvas'); cv.width = Math.round(b.width * r); cv.height = Math.round(b.height * r); cv.getContext('2d').drawImage(b, 0, 0, cv.width, cv.height); b.close(); await take(cv, f.name);
        }
      }
      X.toast(`${ok}장을 학생과 짝지었어요.${dup ? ` 같은 학생 ${dup}장은 나중 것으로 바꿨어요.` : ''}${early ? ` 미리 인쇄한 종이 ${early}장도 들어 있어요.` : ''}${no + other ? ` 못 찾은 ${no + other}장은 아래에서 골라 주세요.` : ''}`, no + other ? { err: true } : {});
    } catch (e) { fail(e); }
    busy('');
  }

  // ---------- 내보내기 ----------
  async function studentPages(doc, s) {
    if (!full(s)) return putPage(doc, await jpg(await page(3, s)));
    await putPage(doc, await jpg(await page(1, s))); const sc = L.scans.get(s.id);
    if (sc) await putPage(doc, new Uint8Array(await sc.blob.arrayBuffer()), sc.w, sc.h); else await putPage(doc, await jpg(await page(2, s, true)));
    await putPage(doc, await jpg(await page(3, s)));
  }
  const fileHead = () => safe(`가정통신문_${label()}_${L.hall === 'all' ? L.floor + '층' : L.hall + '관'}${L.t ? '_' + L.t : ''}`);
  // 만들기 전 확인: 저장 안 한 것 · 빈 곳. 계속해도 되면 true
  async function ready(list, p2, word = '만들까요') {
    const no = (t) => { X.toast(t, { err: true }); return false; };
    if (!list.length) return no('고른 학생이 없어요.');
    if (L.dirty) return no('주 이름 · 차주 일정을 먼저 저장해 주세요.');
    try { await flushNotes(); if (!p2) await freshScores(); } catch (e) { fail(e); return false; }
    if (!L.data.form.full && L.data.form.fresh && !L.board) return no(L.pubErr || '처음 받는 학생을 확인하고 있어요. 잠시 뒤 다시 눌러 주세요.');
    if (p2) return true;
    const all3 = list.filter(full), miss = [[all3.filter(s => !photoOf(s)).length, '학생 사진'], [all3.filter(s => !(L.halls[s.hall] || {}).whole).length, '전체사진'], [!noNote() && list.filter(s => !s.n1 && !s.n2).length, '한 줄 평가'], [all3.filter(s => !L.scans.has(s.id)).length, '2쪽 스캔본']].filter(x => x[0]);
    if (L.avgBusy) return no('반별 평균을 계산하고 있어요. 끝난 뒤 다시 눌러 주세요.');
    if (!L.data.avg) miss.push([list.length, '반별 평균']); if (!L.data.week.plan) miss.push([list.length, '차주 일정']); const nm = list.filter(scMiss).length; if (nm) miss.push([nm, '영어단어 빠진 점수 (그 시험은 빼고 계산해요)']);
    return !miss.length || confirm(`아직 빈 곳이 있어요.\n${miss.map(([n, t]) => `· ${t}: ${n}명`).join('\n')}\n\n이대로 ${word}?`);
  }
  //  학년 체크: 체크한 학년만. 학년을 못 찾은 학생('')은 빼고 화면에 알림, '학년 모름'을 체크하면 들어감
  const gOn = (s) => L.grades.has(s.grade) || !s.grade && L.data.gr.off;
  function gradeBox() {
    const G = L.data.gr, box = (t) => `<p style="border:1px solid var(--late);border-radius:12px;padding:10px 14px;background:#fff">${t}</p>`;
    if (G.off) return box('<b style="color:var(--late)">학년 체크가 제대로 안 걸려요.</b> work_step76.sql 을 실행해 주세요. 그 전에는 체크를 끈 학년도 같이 나올 수 있어요.');
    return G.none.length ? box(`<b style="color:var(--late)">3~7층에서 학년을 못 찾은 학생 ${G.none.length}명은 ${L.grades.has('') ? '지금 같이 나와요.' : '빠져 있어요.'}</b> 명렬 시트의 학년 칸을 채우고 [명렬 갱신]을 누르거나, 위의 [학년 모름]을 체크하면 같이 나와요.<br><span class="meta2">${G.none.slice(0, 30).map(x => E(`${x.seat} ${x.name}${x.raw ? ` (${x.raw})` : ''}`)).join(', ')}${G.none.length > 30 ? ` 외 ${G.none.length - 30}명` : ''}</span>`) : '';
  }
  const gradeWarn = () => L.data.gr.off ? '\n\n⚠ work_step76.sql 을 아직 실행하지 않아서 체크를 끈 학년도 섞여 있을 수 있어요.' : L.data.gr.none.length && !L.grades.has('') ? `\n\n⚠ 학년을 못 찾은 학생 ${L.data.gr.none.length}명은 빠져 있어요.` : '';
  const gradeSay = (l) => l[0] && l[0].grade !== undefined ? [...GRADES, ''].map(g => [g, l.filter(x => x.grade === g).length]).filter(x => x[1]).map(([g, n]) => `${g || '학년 모름'} ${n}명`).join(', ') : '';
  const enrolled = () => targets().filter(s => !s.pre), PRE_NO = '입학예정 학생은 2쪽 인쇄만 돼요. 나머지는 명렬에서 신규로 바뀐 뒤에 할 수 있어요.';
  async function exportAs(kind) {
    if (kind === 'p2') { const l = targets().filter(full); return await ready(l, true) && printP2(l, fileHead() + '_2쪽인쇄용.pdf'); }
    const list = enrolled(); if (!list.length && targets().length) return X.toast(PRE_NO, { err: true }); if (!await ready(list)) return;
    busy('PDF 만드는 중…');
    try {
      const { PDFDocument } = await pdfLib(); let zip = null, all = null;
      if (kind === 'zip') zip = new (await X.loadJSZip())(); else all = await PDFDocument.create();
      for (let i = 0; i < list.length; i++) {
        const s = list[i]; busy(`PDF 만드는 중… ${i + 1}/${list.length}`); await tick();
        if (kind === 'one') await studentPages(all, s);
        else { const d = await PDFDocument.create(); await studentPages(d, s); zip.file(safe(`${s.seat}_${nameOf(s.name)}_${s.id}.pdf`), await d.save()); }
      }
      busy('파일로 묶는 중…');
      const blob = zip ? await zip.generateAsync({ type: 'blob' }) : new Blob([await all.save()], { type: 'application/pdf' });
      X.download({ blob, name: fileHead() + (zip ? '_학생별.zip' : '_전체.pdf') }); X.toast(`${list.length}명 파일을 내려받았어요.`);
    } catch (e) { fail(e); }
    busy('');
  }
  // ---------- 2쪽 인쇄 (work_step73.sql) ----------
  //  뽑은 학생을 서버에 남겨서, 다음에는 새로 들어왔거나 좌석 · 이름이 바뀐 학생만 뽑을 수 있게 함 (다른 PC 에서도 이어짐)
  async function loadPrint() {
    const D = L.data; if (!D) return;
    try { const v = await rpc('work_letter_print_list', { p_mon: D.mon, p_grades: [...L.grades] }); if (L.data !== D) return; L.print = v; L.printErr = ''; }
    catch (e) { if (L.data !== D) return; L.print = null; L.printErr = X.isNetErr(e) ? '인터넷 연결을 확인해 주세요.' : e.code === 'PGRST202' ? 'work_step73.sql 을 실행하면 추가분만 뽑을 수 있어요.' : (e.message || '불러오지 못했어요.'); }
    if (!L.busy) draw();
  }
  const why = (x) => !x.at ? '새로 추가' : x.was_seat !== x.seat ? '좌석 바뀜' : x.was_name !== x.name ? '이름 바뀜' : '';
  // 배경은 파일에 한 번만 넣고 학생마다 글자 · QR 만 얹음 (3~7층 전체도 한 파일로 가볍게)
  async function p2Pdf(list) {
    const { PDFDocument } = await pdfLib(), d = await PDFDocument.create(), bg = (await kit())[1], c = document.createElement('canvas'); c.width = PX; c.height = PY; c.getContext('2d').drawImage(bg, 0, 0, PX, PY);
    const back = await d.embedJpg(await jpg(c)), areas = [[1165, 50, 370, 210], [1400, 2050, 140, 140]];      // 좌석 · 학번 · 이름 / QR (그림 점 기준)
    for (let i = 0; i < list.length; i++) {
      if (i % 10 === 0) { busy(`2쪽 만드는 중… ${i + 1}/${list.length}`); await tick(); }
      const cv = await page(2, list[i], false, true), p = d.addPage([PW, PH]); p.drawImage(back, { x: 0, y: 0, width: PW, height: PH });
      for (const [x, y, w, h] of areas) {
        const o = document.createElement('canvas'); o.width = w; o.height = h; o.getContext('2d').drawImage(cv, -x, -y);
        const b = await new Promise(ok => o.toBlob(ok, 'image/png')); p.drawImage(await d.embedPng(await b.arrayBuffer()), { x: x / K, y: PH - (y + h) / K, width: w / K, height: h / K });
      }
      cv.width = cv.height = 0;
    }
    busy('파일로 묶는 중…'); return new Blob([await d.save()], { type: 'application/pdf' });
  }
  async function printP2(list, name) {
    try {
      const blob = await p2Pdf(list); let bad = '';
      if (L.print) try { await rpc('work_letter_print_save', { p_items: list.map(s => ({ id: s.id, seat: s.seat, name: nameOf(s.name) })) }); } catch (e) { bad = ' 뽑은 기록은 남기지 못했어요. 다음 추가분에 이 학생들이 또 나올 수 있어요.'; }
      X.download({ blob, name }); X.toast(`2쪽 ${list.length}명을 내려받았어요.${bad}`, bad ? { err: true, ms: 9000 } : {});
    } catch (e) { fail(e); }
    L.busy = ''; await loadPrint(); draw();
  }
  async function printAll(add) {      // 3~7층. add = 추가분만. 누를 때 명단을 새로 읽음
    busy('명단을 확인하는 중…'); await loadPrint(); L.busy = ''; if (!L.print) { draw(); return X.toast(L.printErr, { err: true }); }
    const list = L.print.list.filter(x => !add || why(x)).sort((a, b) => X.cmpSeat(a.seat, b.seat)); draw();
    if (!list.length) return X.toast(add ? '새로 뽑을 학생이 없어요.' : '학생이 없어요.');
    const by = [3, 4, 5, 6, 7].map(f => [f, list.filter(x => x.seat.startsWith(f + '-')).length]).filter(x => x[1]).map(([f, n]) => `${f}층 ${n}명`).join(', '), gs = gradeSay(list);
    if (!confirm(`2쪽 ${add ? '추가분' : '3~7층 전체'} ${list.length}명을 뽑을까요?\n${by}${gs ? `\n${gs}` : ''}\n좌석 순서대로 한 파일로 나와요.${gradeWarn()}`)) return;
    const t = X.S.today, was = L.print; await printP2(list, safe(`가정통신문_2쪽인쇄용_${add ? '추가분' : '3~7층전체'}_${+t.slice(5, 7)}월${+t.slice(8, 10)}일_${list.length}명.pdf`));
    if (add && (was.gone.length || list.some(x => x.at))) printList(was);          // 예전 종이를 빼야 하는 학생이 있으면 바로 보여 줌
  }
  function printList(P = L.print) {    // 추가 · 바뀜 · 빠짐 보기 (나눠 줄 때 뺄 종이 찾기)
    const add = P.list.filter(x => why(x)), tb = (h, rows) => `<div class="lt-w" style="max-height:34vh;overflow:auto"><table class="lt-t"><thead><tr>${h.map(x => `<th>${x}</th>`).join('')}</tr></thead><tbody>${rows.map(a => `<tr>${a.map(v => `<td>${E(v)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
    const old = [...P.gone.map(x => [x.seat, x.name, x.off ? `체크를 끈 학년 (${x.grade || '학년 모름'})` : '명단에서 빠짐']), ...add.filter(x => x.at).map(x => [x.was_seat, x.was_name, `${why(x)} → ${x.seat} ${x.name}`])].sort((a, b) => X.cmpSeat(a[0], b[0]));
    X.modal('2쪽 인쇄', '추가할 종이와 뺄 종이', `<h3 style="margin:0">추가로 뽑을 학생 ${add.length}명</h3>${add.length ? tb(['좌석', '이름', '이유'], add.map(x => [x.seat, x.name, why(x) + (x.pre ? ' (입학예정)' : '')])) : '<p>없어요.</p>'}
      <h3 style="margin:0">이미 뽑은 것 중 뺄 종이 ${old.length}장</h3>${old.length ? tb(['종이의 좌석', '종이의 이름', '이유'], old) : '<p>없어요.</p>'}${P.gone.length ? '<p class="meta2">빠진 학생 종이를 치웠으면 화면의 [빠진 학생 정리]를 눌러 주세요.</p>' : ''}${add.some(x => x.at) ? '<p class="meta2">좌석 · 이름이 바뀐 학생은 추가분을 뽑고 나면 이 목록에서 없어져요. 지금 보면서 예전 종이를 빼 주세요.</p>' : ''}
      <button type="button" class="btn-line" data-x style="align-self:flex-end">닫기</button>`, 720);
  }
  function printBox() {
    const P = L.print; if (!P) return `<p class="meta2">${E(L.printErr || '뽑은 기록을 불러오는 중이에요…')}</p>`;
    const add = P.list.filter(x => why(x)), nw = add.filter(x => !x.at).length, ch = add.length - nw, done = P.list.length - nw, gOff = P.gone.filter(x => x.off).length;
    return `<div style="border-top:1px solid var(--line2);padding-top:10px;display:flex;flex-direction:column;gap:8px"><b>3~7층 한 번에 뽑기 <span class="meta2" style="font-weight:400">(입학예정 포함)</span></b>
      <p class="meta2">뽑음 ${done}명 · 안 뽑음 ${nw}명${ch ? ` · <b style="color:var(--late)">뽑은 뒤 좌석 · 이름 바뀜 ${ch}명</b>` : ''}${P.gone.length > gOff ? ` · <b style="color:var(--late)">뽑은 뒤 명단에서 빠짐 ${P.gone.length - gOff}명</b>` : ''}${gOff ? ` · <b style="color:var(--late)">뽑았는데 체크를 끈 학년 ${gOff}명</b>` : ''}</p>
      <div class="lt-r"><button type="button" class="btn-dark" data-a="padd" ${add.length ? '' : 'disabled'}>추가분만 인쇄 (${add.length}명)</button><button type="button" class="btn-line" data-a="pall">3~7층 전체 인쇄</button>${done && add.length || P.gone.length ? '<button type="button" class="btn-line" data-a="plist">추가 · 뺄 종이 보기</button>' : ''}${P.gone.length ? '<button type="button" class="btn-line" data-a="pgone">빠진 학생 정리</button>' : ''}</div>
      ${P.last ? `<p class="meta2">마지막: ${E(new Date(P.last.at).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }))} ${E(P.last.by || '')} ${P.last.n}명 <button type="button" class="link-btn" data-a="pundo">이 기록 취소</button></p>` : ''}</div>`;
  }
  // ---------- 학부모 페이지 (work_step67.sql · 서버 함수 letter-open · parent 폴더) ----------
  //  올리기(up) → 확인 → 공개(open). 3~7층을 한 번에 공개하고, 그때 지난주 것은 지움
  const BUCKET = 'letters', FULL = 900 * 1048576, mb = (n) => n >= 1048576 * 1000 ? (n / 1073741824).toFixed(2) + 'GB' : Math.round(n / 1048576) + 'MB';
  const linkOf = (code) => new URL('../parent/#' + code, BASE).href;
  async function loadBoard() {
    const D = L.data; if (!D) return;
    try {
      const [b, f] = await Promise.all([rpc('work_letter_board', { p_mon: D.mon, p_grades: [...L.grades] }), rpc('work_letter_files', { p_mon: D.mon, p_floor: D.floor })]);
      if (L.data !== D) return; L.board = b; L.files = f || {}; L.pubErr = '';
    } catch (e) { if (L.data !== D) return; L.board = null; L.files = {}; L.pubErr = X.isNetErr(e) ? '인터넷 연결을 확인해 주세요.' : e.code === 'PGRST202' ? 'work_step67.sql 을 실행하면 쓸 수 있어요.' : (e.message || '불러오지 못했어요.'); }
    if (!L.busy) draw();
  }
  async function bundle(s) {          // 한 명 → 파일 하나
    const P = await packer(), sc = L.scans.get(s.id), out = [null, null, null];
    for (const n of pagesOf(s)) {
      let cv; if (n === 2 && sc) { const b = await createImageBitmap(sc.blob); cv = document.createElement('canvas'); cv.width = b.width; cv.height = b.height; cv.getContext('2d').drawImage(b, 0, 0); b.close(); }
      else cv = await page(n, s, true, n !== 2);
      out[n - 1] = await P.shrink(cv, n === 2); cv.width = cv.height = 0;
    }
    return P.pack(out, noNote());
  }
  async function measure() {          // 서버에 안 올리고 크기만
    const list = enrolled().filter(s => !(L.files[s.id] || {}).skip); if (!list.length && targets().length) return X.toast(PRE_NO, { err: true }); if (!await ready(list, false, '재 볼까요')) return;
    try {
      let sum = 0, max = 0, n = 0;
      for (const s of list) { busy(`크기 재는 중… ${++n}/${list.length}`); const b = await bundle(s); sum += b.size; max = Math.max(max, b.size); await tick(); }
      const avg = sum / n, all = L.board ? L.board.floors.reduce((a, f) => a + f.n - f.skip, 0) : 0;
      busy(''); X.modal('학부모 페이지', '올릴 때 용량', `<p>고른 ${n}명: 모두 <b>${mb(sum)}</b> · 한 명 평균 <b>${Math.round(avg / 1024)}KB</b> · 가장 큰 것 ${Math.round(max / 1024)}KB</p>${all ? `<p>3~7층 ${all}명이면 한 주 약 <b>${mb(avg * all)}</b>, 새 주를 올리는 동안은 두 주치가 겹쳐 약 <b>${mb(avg * all * 2)}</b> (무료 저장 1GB)</p><p>한 달 4번 · 모두 두 번씩 받으면 약 <b>${mb(avg * all * 8)}</b> (무료 내려받기 5GB)</p>` : ''}<p class="meta2">서버에는 아무것도 올리지 않았어요.</p><button type="button" class="btn-line" data-x style="align-self:flex-end">닫기</button>`, 520);
    } catch (e) { busy(''); fail(e); }
  }
  async function upload() {
    const D = L.data, all = enrolled(); if (!L.board) return X.toast(L.pubErr || '잠시 뒤 다시 눌러 주세요.', { err: true }); if (!all.length && targets().length) return X.toast(PRE_NO, { err: true });
    const has = (s) => L.files[s.id] || {}, skip = all.filter(s => has(s).skip);
    // 새로고침 뒤 사진 · 스캔본 없이 다시 올려서 빈 것으로 덮는 일을 막음
    const lose = all.filter(s => full(s) && !has(s).skip && has(s).st && (has(s).photo && !photoOf(s) || has(s).scan && !L.scans.has(s.id)));
    let list = all.filter(s => !has(s).skip && !lose.includes(s)); const again = list.filter(s => has(s).st);
    if (!list.length) return X.toast(lose.length ? '이미 사진 · 스캔본이 있게 올린 학생들이에요. 고치려면 사진과 스캔본을 다시 넣어 주세요.' : '올릴 학생이 없어요.', { err: true });
    if (again.length && !confirm(`이미 올린 ${again.length}명도 다시 올릴까요? 다시 올리면 [공개]를 다시 눌러야 보여요.\n[확인] 모두 다시 올리기\n[취소] 아직 안 올린 학생만`)) list = list.filter(s => !has(s).st);
    if (!list.length) return X.toast('새로 올릴 학생이 없어요.');
    if (!await ready(list, false, '올릴까요')) return;
    let n = 0, used = L.board.used, err = null; const q = [...list], t0 = Date.now();
    const put = async (s, body, f3, sc) => {
      const path = `${D.mon}/${D.floor}/${crypto.randomUUID()}`, old = has(s).path;
      for (let i = 0; ; i++) { const { error } = await X.db.storage.from(BUCKET).upload(path, body, { contentType: 'application/octet-stream', cacheControl: '0' }); if (!error) break; if (i > 1) throw error; await new Promise(r => setTimeout(r, 1500 * (i + 1))); }
      try { await rpc('work_letter_put', { p_mon: D.mon, p_student_id: s.id, p_path: path, p_label: label(), p_photo: f3 && !!photoOf(s), p_scan: f3 && L.scans.has(s.id), ...(D.form.off ? {} : { p_full: f3 }) }); }
      catch (e) { X.db.storage.from(BUCKET).remove([path]).catch(() => {}); throw e; }
      if (!D.sc.off) await rpc('work_letter_score_mark', { p_mon: D.mon, p_student_id: s.id, p_path: path, ...sc }).catch(() => {});      // 못 남기면 '점수 바뀜'으로 보일 뿐
      if (old) X.db.storage.from(BUCKET).remove([old]).catch(() => {});      // 못 지워도 청소가 나중에 지움
      used += body.size; n++; const left = Math.round((Date.now() - t0) / n * (list.length - n) / 60000); busy(`올리는 중… ${n}/${list.length}${left ? ` · 약 ${left}분 남음` : ''}`);
    };
    busy(`올리는 중… 0/${list.length}`);
    const run = async () => { while (q.length && !err) { const s = q.shift(); try { if (used > FULL) throw new Error('저장 공간이 거의 찼어요. 지난주 것을 먼저 지워 주세요.'); const f3 = full(s), sc = scUsed(s); await put(s, await bundle(s), f3, sc); } catch (e) { err ||= e; } } };
    await Promise.all([run(), run(), run()]);
    await freshScores().catch(() => {}); L.busy = ''; await loadBoard();
    if (err) fail(err); X.toast(`${n}명을 올렸어요.${err ? ` ${list.length - n}명은 못 올렸어요. 다시 누르면 남은 학생만 올릴 수 있어요. (${err.message || '오류'})` : ' 확인한 뒤 [공개]를 눌러 주세요.'}${skip.length ? ` 종이 전달 ${skip.length}명은 뺐어요.` : ''}${lose.length ? ` 사진 · 스캔본이 지금 없는 ${lose.length}명은 예전에 올린 것을 그대로 뒀어요.` : ''}`, { err: !!err, ms: 9000 });
  }
  async function sweep() { const { error } = await X.db.functions.invoke('letter-open', { body: { sweep: true } }); if (error) X.toast('지난 파일은 한 시간 안에 자동으로 지워져요.'); }
  async function publish() {
    try { await freshScores(); } catch (e) { return fail(e); } const { own_old: o1, avg_old: o2 } = L.data.sc; if (o1 || o2) draw();
    const b = L.board, up = b.floors.reduce((a, f) => a + f.up - f.open - f.held, 0); if (!up) return X.toast('새로 공개할 통신문이 없어요.', { err: true });
    const lines = b.floors.map(f => `· ${f.floor}층: ${f.up - f.held} / ${f.n - f.skip}명${f.held ? ` (내림 ${f.held}명)` : ''}${f.nophoto || f.noscan ? ` · 사진 없음 ${f.nophoto} · 스캔 없음 ${f.noscan}` : ''}`).join('\n');
    const n3 = b.floors[0] && b.floors[0].full === undefined ? undefined : b.floors.reduce((a, f) => a + f.full, 0);
    const late = b.floors.filter(f => f.up < f.n - f.skip).map(f => `${f.floor}층 ${f.n - f.skip - f.up}명`);
    if (!confirm(`${label()} 통신문${n3 === undefined ? '' : ` (1~3쪽 ${n3}명 · 3쪽만 ${b.floors.reduce((a, f) => a + f.up, 0) - n3}명)`} ${up}명을 학부모에게 공개할까요?\n\n${lines}\n\n${late.length ? `⚠ 아직 안 올린 학생: ${late.join(', ')}\n나중에 올리고 [공개]를 또 누를 수 있지만, 모든 층을 같이 공개하려면 [취소]를 누르세요.\n\n` : ''}${o1 ? `⚠ 올린 뒤 본인 점수가 바뀐 학생 ${o1}명: 예전 점수로 나가요. 고치려면 [취소]를 누르고 다시 올려 주세요.\n\n` : ''}${o2 ? `⚠ 올린 뒤 반별 평균만 바뀐 학생 ${o2}명: 예전 평균으로 나가요.\n\n` : ''}공개하면 바로 볼 수 있고, 지난주 통신문${b.old ? ` ${b.old}명분` : ''}은 지워져요.${b.off - b.off_open > 0 ? `\n\n올렸지만 학년 체크를 끈 ${b.off - b.off_open}명은 공개하지 않아요.` : ''}${gradeWarn()}`)) return;
    try { busy('공개하는 중…'); const r = await rpc('work_letter_publish', { p_mon: L.data.mon, ...(L.data.gr.off ? {} : { p_grades: [...L.grades] }) }); X.toast(`${r.opened}명을 공개했어요.`); if (r.old) await sweep(); } catch (e) { fail(e); }
    L.busy = ''; await loadBoard();
  }
  async function act(word, fn) { try { busy(word); await fn(); } catch (e) { fail(e); } L.busy = ''; await loadBoard(); }
  async function viewUp(s) {
    try {
      busy('올린 것을 받는 중…'); const P = await packer(), { data, error } = await X.db.storage.from(BUCKET).download(L.files[s.id].path); if (error) throw new Error('올린 파일을 받지 못했어요.');
      const u = (await P.open(await data.arrayBuffer(), BASE)).map(c => c.toDataURL('image/jpeg', .85));
      busy(''); X.modal(`${s.seat} · ${label()}`, `${nameOf(s.name)} 올린 통신문`, `<div class="lt-pv">${u.map((x, i) => `<img src="${x}" alt="통신문 ${i + 1}번째 장">`).join('')}</div><button type="button" class="btn-line" data-x style="align-self:flex-end">닫기</button>`, 1500);
    } catch (e) { busy(''); fail(e); }
  }
  async function links(pick) {      // 문자 사이트에 올릴 엑셀 (3~7층 전체)
    try {
      busy('링크를 모으는 중…'); const rows = await rpc('work_letter_links', { p_mon: L.data.mon, p_grades: [...L.grades], p_pick: pick });
      busy(''); if (!rows.length) return X.toast({ unseen: '아직 안 본 집이 없어요.', new: '새로 링크를 보낼 학생이 없어요.' }[pick] || '학생이 없어요.');
      const Z = await X.loadXlsx(), ws = Z.utils.aoa_to_sheet([['좌석', '이름', '학부모 연락처', '전용 링크'], ...rows.map(r => [r.seat, nameOf(r.name), String(r.phone || ''), linkOf(r.code)])]); ws['!cols'] = [{ wch: 10 }, { wch: 10 }, { wch: 16 }, { wch: 60 }];
      const wb = Z.utils.book_new(); Z.utils.book_append_sheet(wb, ws, '링크');
      X.download({ blob: new Blob([Z.write(wb, { type: 'array', bookType: 'xlsx' })], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), name: safe(`통신문링크_${label()}${{ unseen: '_안본집', new: '_새학생' }[pick] || ''}.xlsx`) });
      const no = rows.filter(r => !r.phone).length; X.toast(`${rows.length}명 링크를 내려받았어요.${no ? ` 연락처가 없는 학생이 ${no}명 있어요.` : ''} 보낸 뒤 파일은 지워 주세요.`, { ms: 7000 });
    } catch (e) { busy(''); fail(e); }
  }
  async function recode(s) {
    if (!confirm(`${nameOf(s.name)} 학생의 링크를 새로 만들까요?\n예전 링크는 바로 열리지 않아요.`)) return;
    try { busy('새 링크를 만드는 중…'); const c = await rpc('work_letter_recode', { p_student_id: s.id }); busy(''); X.modal(`${s.seat} ${nameOf(s.name)}`, '새 링크', `<p>이 링크를 학부모님께 보내 주세요. 예전 링크는 막혔어요.</p><input class="sms-in" readonly style="width:100%;height:40px" value="${E(linkOf(c))}" onclick="this.select()"><button type="button" class="btn-line" data-x style="align-self:flex-end">닫기</button>`, 560); } catch (e) { busy(''); fail(e); }
  }
  const ST = { up: ['공개 전', 'var(--sub)'], open: ['공개', 'var(--ok)'], held: ['내림', 'var(--late)'] };
  function pubPanel() {
    const b = L.board, no = L.data.form.full || targets().some(full) ? 5 : 3; if (!b) return `<section class="panel" style="grid-column:1/-1"><h2>${no}. 학부모 페이지</h2><p class="meta2">${E(L.pubErr || '불러오는 중이에요…')}</p></section>`;
    const sum = (k) => b.floors.reduce((a, f) => a + f[k], 0), wait = sum('up') - sum('open') - sum('held');
    return `<section class="panel" style="grid-column:1/-1"><h2>${no}. 학부모 페이지</h2>
      <p class="sms-note">[올리기]는 지금 고른 학생을 비공개로 올려요. 층을 바꿔 가며 모두 올린 뒤 [공개]를 누르면 <b>3~7층이 한 번에</b> 보여요. 공개하면 지난주 것은 지워지고, 그대로 두어도 2주 뒤 닫혀요.</p>
      <div class="lt-r"><button type="button" class="btn-dark" data-a="up">올리기</button><button type="button" class="btn-line" data-a="size">용량만 재기</button><span style="width:12px"></span><button type="button" class="btn-dark" data-a="pub" ${wait ? '' : 'disabled'}>공개 (${wait}명)</button><button type="button" class="btn-line" data-a="unpub" ${sum('open') ? '' : 'disabled'}>모두 내리기</button><span style="width:12px"></span><button type="button" class="btn-line" data-a="links">링크 엑셀</button><button type="button" class="btn-line" data-a="newlinks">새 학생만 엑셀</button><button type="button" class="btn-line" data-a="unseen" ${sum('open') ? '' : 'disabled'}>안 본 집만 엑셀</button></div>
      <div class="lt-w"><table class="lt-t" style="min-width:560px"><thead><tr><th>층</th><th>학생</th><th>올림</th><th>공개</th><th>학부모가 봄</th><th>사진 · 스캔 없음</th><th>종이 전달</th><th>용량</th></tr></thead><tbody>${b.floors.map(f => `<tr class="num"><td><b>${f.floor}층</b></td><td>${f.n}명</td><td>${f.up}명${f.up && f.full !== undefined && f.full !== f.up ? ` (1~3쪽 ${f.full})` : ''}${f.held ? ` (내림 ${f.held})` : ''}</td><td>${f.open}명</td><td>${f.seen}명</td><td>${f.nophoto} · ${f.noscan}</td><td>${f.skip}명</td><td>${mb(f.bytes)}</td></tr>`).join('')}</tbody></table></div>
      <p class="meta2">저장 공간 ${mb(b.used)} / 1GB${b.used > 750 * 1048576 ? ' <b style="color:var(--late)">거의 찼어요</b>' : ''}${b.old ? ` · 지난주 것 ${b.old}명분이 아직 있어요 (공개하면 지워져요)` : ''}${b.off ? `<br><b style="color:var(--late)">체크를 끈 학년인데 올린 통신문이 ${b.off}명 있어요.</b> ${b.off_open ? `그중 ${b.off_open}명은 이미 공개돼 있어요. 내리려면 그 학년을 체크하고 [내리기]를 눌러 주세요.` : '[공개]를 눌러도 공개되지 않아요.'}` : ''}</p></section>`;
  }
  function pubCell(s) {
    if (s.pre) return '<span class="meta2">입학한 뒤에</span>'; if (!L.board) return ''; const f = L.files[s.id] || {}, btn = (k, t) => `<button type="button" class="lt-s" data-r="${k}">${t}</button>`;
    if (f.skip) return `<b>종이로 전달</b><div class="lt-r" style="margin-top:4px">${btn('unskip', '페이지로 바꾸기')}</div>`;
    const st = f.st ? `<b style="color:${ST[f.st][1]}">${ST[f.st][0]}</b>${f.st === 'open' ? `<br><span class="meta2">${f.first ? new Date(f.first).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }) + ' 봄' : '아직 안 봄'}</span>` : ''}` : '<span class="meta2">안 올림</span>', o = f.st && L.data.sc.old[s.id], old = o ? `<br><b style="color:var(--late);font-size:12px">올린 뒤 ${o === 'own' ? '점수' : '반 평균'} 바뀜</b>` : '';
    return `${st}${old}<div class="lt-r" style="margin-top:4px;gap:4px">${f.st ? btn('vup', '올린 것') : ''}${f.st === 'held' ? btn('unhold', '다시 준비') : f.st ? btn('hold', '내리기') : ''}${btn('recode', '새 링크')}${btn('skip', '종이로')}</div>`;
  }

  async function exportPhotos() {    // 다음에 다시 짝짓지 않게: 파일 이름에 학번을 붙여 내려받기
    try {
      const zip = new (await X.loadJSZip())(); let n = 0;
      L.data.list.forEach(s => { const p = photoOf(s); if (p) { zip.file(safe(`${s.seat}_${s.id}.jpg`), p.blob); n++; } });
      Object.entries(L.halls).forEach(([h, x]) => { if (x.whole && h.startsWith(L.floor + '-')) { zip.file(`${h}관.jpg`, x.whole.blob); n++; } });
      if (!n) return X.toast('내려받을 사진이 없어요.', { err: true });
      X.download({ blob: await zip.generateAsync({ type: 'blob' }), name: safe(`통신문사진_${label()}_${L.floor}층.zip`) });
    } catch (e) { fail(e); }
  }

  // ---------- 저장 ----------
  const pend = new Map();
  function noteChanged(s) { s.unsaved = true; clearTimeout((pend.get(s) || {}).t); const mon = L.data.mon; pend.set(s, { mon, t: setTimeout(() => saveNote(s).catch(fail), 1200) }); }
  async function saveNote(s) {
    const p = pend.get(s); if (!p) return; clearTimeout(p.t); const a = s.n1, b = s.n2;
    await rpc('work_letter_note_save', { p_mon: p.mon, p_student_id: s.id, p_line1: a, p_line2: b });
    if (s.n1 === a && s.n2 === b && pend.get(s) === p) { pend.delete(s); s.unsaved = false; const el = root.querySelector(`[data-ns="${CSS.escape(s.id)}"]`); if (el) el.textContent = a || b ? '저장됨' : ''; }
  }
  async function flushNotes() { for (const s of [...pend.keys()]) await saveNote(s); }
  async function saveWeek() {
    const w = L.data.week, a = $q('#ltLabel').value.trim(), b = $q('#ltPlan').value.replace(/\s+$/, '');
    try { const r = await rpc('work_letter_week_save', { p_mon: L.data.mon, p_label: a, p_plan: b, p_seen: w.at }); Object.assign(w, { label: a, plan: b, at: r.at, by: r.by }); L.dirty = false; X.toast('저장했어요.'); draw(); } catch (e) { fail(e); }
  }

  // ---------- 화면 ----------
  const CSS_ = `#viewLetter .lt-g{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:12px}#viewLetter .panel{display:flex;flex-direction:column;gap:10px}#viewLetter .panel h2{margin:0}
#viewLetter .lt-r{display:flex;gap:8px;flex-wrap:wrap;align-items:center}#viewLetter p{margin:0;line-height:1.6;word-break:keep-all}
.lt-t{width:100%;border-collapse:collapse;background:#fff;font-size:13px}.lt-t th,.lt-t td{border-bottom:1px solid var(--line2);padding:8px 10px;text-align:left;vertical-align:middle}.lt-t th{background:#F4F5F7;color:var(--sub);font-size:12px;white-space:nowrap}
.lt-w{overflow-x:auto;border:1px solid var(--line);border-radius:14px}.lt-ph{width:54px;height:88px;border-radius:6px;object-fit:cover;background:#EEF0F3;display:block}.lt-no{display:flex;align-items:center;justify-content:center;color:var(--sub);font-size:12px;border:1px dashed #C9CED6}
.lt-t .sms-in{width:100%;min-width:260px;height:36px}.lt-t .sms-in+.sms-in{margin-top:4px}.lt-s{min-height:32px;padding:0 10px;border-radius:8px;border:1px solid #D5D9E0;background:#fff;font-size:12px;white-space:nowrap}
.lt-pv{display:flex;gap:12px;overflow:auto;max-height:78vh}.lt-pv img{width:calc(33.33% - 8px);min-width:300px;height:auto;align-self:flex-start;border:1px solid var(--line);flex:none}.lt-ls{display:flex;gap:10px;flex-wrap:wrap}.lt-ls>div{border:1px solid var(--line);border-radius:10px;padding:8px;width:190px;display:flex;flex-direction:column;gap:6px;font-size:12px}.lt-ls img{width:100%;height:120px;object-fit:cover;object-position:top}
@media (max-width:899px){#viewLetter .lt-g{grid-template-columns:minmax(0,1fr)}}`;
  function busy(t) { L.busy = t; const el = root && $q('[data-say]'); if (!t) return draw(); if (el) el.textContent = t; root.querySelectorAll('button,input,select,textarea').forEach(b => { b.disabled = true; }); }
  function draw() {
    if (!root) return; const D = L.data, dis = L.busy ? 'disabled' : '', sun = X.addDays(L.mon, 6);
    const top = `<div class="toolbar"><button type="button" class="icon-btn" data-a="prev" aria-label="전주" ${dis}>‹</button><b class="num">${X.dayLabel(L.mon)} ~ ${X.dayLabel(sun)}</b><button type="button" class="icon-btn" data-a="next" aria-label="다음 주" ${dis || (X.addDays(L.mon, 7) > X.S.today ? 'disabled' : '')}>›</button>
      <button type="button" class="btn-line" data-a="reload" ${dis}>새로 불러오기</button><span class="meta2" role="status" data-say>${E(L.busy)}</span></div>`;
    if (!D) { root.innerHTML = top + `<div class="empty-note">${L.err ? E(L.err) : '불러오는 중이에요…'}</div>`; return; }
    const list = targets(), uniq = (f) => [...new Set(D.list.map(f).filter(Boolean))], halls = uniq(s => s.hall), hb = L.halls[L.hall], m = L.hall === 'all' ? null : match(L.hall);
    const opt = (a, cur, all) => `<option value="">${all}</option>` + a.map(v => `<option ${v === cur ? 'selected' : ''}>${E(v)}</option>`).join('');
    const nPre = list.filter(s => s.pre).length, nP = list.filter(s => full(s) && photoOf(s)).length, nS = list.filter(s => full(s) && L.scans.has(s.id)).length, nN = list.filter(s => !s.pre && (s.n1 || s.n2)).length, F = D.form, A = F.full || list.some(full), L3 = list.filter(s => full(s) && !s.pre), fresh = F.full ? [] : D.list.filter(s => !s.pre && gOn(s) && full(s)), off = F.off || L.busy ? 'disabled' : '';
    root.innerHTML = top + `
    <div class="toolbar"><div class="halls"><button type="button" data-hall="all" class="${L.hall === 'all' ? 'on' : ''}">전체</button>${halls.map(h => `<button type="button" data-hall="${E(h)}" class="${h === L.hall ? 'on' : ''}">${E(h)}관</button>`).join('')}</div>
      <label class="ctl">담임 <select data-f="t">${opt(uniq(s => s.teacher).sort(), L.t, '전체')}</select></label><label class="ctl">반 <select data-f="cls">${opt(uniq(s => clsOf(s.cls)).sort(), L.cls, '전체')}</select></label>
      ${GRADES.map(g => `<label class="chk"><input type="checkbox" data-g1="${g}" ${L.grades.has(g) ? 'checked' : ''}> ${g}</label>`).join('')}${D.gr.none.length ? `<label class="chk"><input type="checkbox" data-g1="" ${L.grades.has('') ? 'checked' : ''}> 학년 모름</label>` : ''}<label class="ctl">구분 <select data-f="st"><option value="">전체</option><option value="in" ${L.st === 'in' ? 'selected' : ''}>재원생만</option><option value="pre" ${L.st === 'pre' ? 'selected' : ''}>입학예정만</option></select></label><b class="num">${list.length}명${nPre ? ` (입학예정 ${nPre}명)` : ''}</b></div>${gradeBox()}
    <div class="lt-g">
      <section class="panel"><h2>1. 이번 주 공통 내용</h2>
        <div class="lt-r"><label class="ctl">보낼 쪽 <select data-form="full" ${off}><option value="1" ${F.full ? 'selected' : ''}>1~3쪽 모두</option><option value="" ${F.full ? '' : 'selected'}>3쪽만</option></select></label><label class="ctl">${F.full ? '' : `처음 받는 학생 <select data-form="fresh" ${off}><option value="1" ${F.fresh ? 'selected' : ''}>첫 통신문은 1~3쪽</option><option value="" ${F.fresh ? '' : 'selected'}>똑같이 3쪽만</option></select></label><label class="ctl">`}3쪽 한 줄 평가 <select data-form="note" ${off}><option value="1" ${F.note ? 'selected' : ''}>보이기</option><option value="" ${F.note ? '' : 'selected'}>숨기기</option></select></label></div>
        <p class="meta2">${F.off ? 'work_step69.sql 을 실행하면 고를 수 있어요.' : '고르면 바로 저장되고, 다음 주도 이대로 이어져요. 미리보기 · PDF · 학부모 페이지에 똑같이 들어가요.'}</p>
        ${fresh.length ? `<div class="lt-r"><b>${L.floor}층에서 처음 받는 학생 ${fresh.length}명은 1~3쪽이에요.</b><label class="chk"><input type="checkbox" data-only ${L.only ? 'checked' : ''} ${dis}> 이 학생만 보기</label><button type="button" class="lt-s" data-a="allp3">모두 3쪽만으로</button></div>` : ''}
        <label class="ctl">주 이름 <input class="sms-in" id="ltLabel" maxlength="20" value="${E(D.week.label)}" placeholder="${weekName(L.mon)}" style="width:150px;height:38px"></label>
        <label class="meta2" for="ltPlan">차주 일정표 (8줄까지, 모든 학생에게 똑같이 들어가요). 한 줄에 일정 하나씩 쓰면 표로 나눠져요.</label><textarea class="sms-in" id="ltPlan" maxlength="1000" rows="5" placeholder="1월 12일 화요일 14시 입시 설명회 연사 : 홍길동 장소 : 203호" style="width:100%;height:auto;padding:10px">${E(D.week.plan)}</textarea><div data-plan>${planView(L.draft ? L.draft[1] : D.week.plan)}</div>
        <div class="lt-r"><span class="meta2" data-avg>${avgText()}</span><button type="button" class="btn-dark" data-a="week" style="margin-left:auto">저장</button></div></section>
      ${A ? `<section class="panel"><h2>2. 사진</h2>
        <p class="sms-note">관을 고르고 좌석 순서대로 찍은 사진을 한꺼번에 넣어요. 결석한 학생은 아래 표에서 [사진 없음]을 누르면 뒤 사진이 한 칸씩 밀려요.<br>사진은 [올리기] 전까지 서버에 올라가지 않아요. 새로고침하면 사라지니 [짝지은 사진 내려받기]로 보관해 두세요. 그 파일을 다시 넣으면 자동으로 짝지어져요.</p>
        <div class="lt-r"><button type="button" class="btn-dark" data-pick="photos">학생 사진 넣기</button><button type="button" class="btn-line" data-pick="whole" ${L.hall === 'all' ? 'disabled title="관을 먼저 골라 주세요"' : ''}>전체사진 넣기 (1장)</button><button type="button" class="btn-line" data-a="photozip">짝지은 사진 내려받기</button>
          ${hb && hb.whole ? `<img class="lt-ph" src="${hb.whole.url}" alt="${E(L.hall)}관 전체사진" style="width:44px;height:60px">` : ''}</div>
        <p class="meta2">${L.hall === 'all' ? '관을 고르면 사진을 넣을 수 있어요. 이름에 학번이 있는 사진은 전체에서도 돼요.' : m.left > 0 ? `<b style="color:var(--late)">사진이 ${m.left}장 남아요. 잘못 들어간 사진을 [이 사진 빼기] 해 주세요.</b>` : `사진 ${nP}명 / ${L3.length}명`}</p></section>
      <section class="panel"><h2>3. 2쪽 인쇄하고 스캔 넣기</h2>
        <p class="sms-note">2쪽을 인쇄해서 손으로 쓴 뒤, 한꺼번에 스캔한 PDF나 사진을 넣어요. 종이의 QR로 학생을 찾고, 완성 파일에서는 QR을 지워요. 순서가 섞이거나 거꾸로 스캔해도 괜찮아요. 인쇄는 꼭 [2쪽 인쇄용 PDF]로 해 주세요.${nPre ? '<br><b>입학예정 학생도 미리 인쇄할 수 있어요.</b> 그 종이는 입학한 뒤 첫 통신문을 만드는 주에 스캔하면 돼요.' : ''}</p>
        <div class="lt-r"><button type="button" class="btn-dark" data-a="p2">2쪽 인쇄용 PDF (지금 고른 ${list.filter(full).length}명)</button><button type="button" class="btn-line" data-pick="scan">스캔본 넣기</button><span class="meta2">스캔 ${nS}명 / ${L3.length}명</span></div>
        ${printBox()}
        ${L.loose.length ? `<div class="lt-ls">${L.loose.map((x, i) => `<div><img src="${x.url}" alt="못 찾은 스캔본"><span>${E(x.from)}<br><b style="color:var(--late)">${E(x.why)}</b></span><select data-loose="${i}" aria-label="학생 고르기"><option value="">학생 고르기</option>${D.list.map(s => `<option value="${E(s.id)}">${E(s.seat)} ${E(s.name)}</option>`).join('')}</select><div class="lt-r"><button type="button" class="lt-s" data-spin="${i}">돌리기</button><button type="button" class="lt-s" data-drop="${i}">버리기</button></div></div>`).join('')}</div>` : ''}</section>` : ''}
      <section class="panel"><h2>${A ? 4 : 2}. 완성 파일 받기</h2>
        <p class="sms-note">${A ? '1쪽 + 손으로 쓴 2쪽 + 3쪽을 합쳐요.' + (F.full ? '' : ' 처음 받는 학생이 아니면 3쪽만 들어가요.') : '3쪽만 들어가요. 사진과 스캔본은 넣지 않아도 돼요.'} ${D.sc.off ? '<b>work_step74.sql 을 실행하면 영어단어 · 아이젠 점수가 들어가요.</b>' : D.sc.err ? '<b style="color:var(--late)">영어단어 · 아이젠 점수를 불러오지 못했어요. 새로고침해 주세요.</b>' : `영어단어 · 아이젠은 ${md(L.mon)}~${md(X.addDays(L.mon, 6))}에 본 시험이에요. 점수가 없으면 "-"로 나와요.`} 학생 이름과 사진이 들어가니 다 쓴 파일은 지워 주세요.</p>
        <div class="lt-r"><button type="button" class="btn-dark" data-a="zip">학생별 PDF (zip)</button><button type="button" class="btn-line" data-a="one">하나로 합친 PDF</button><span class="meta2">${F.note ? `한 줄 평가 ${nN}명 / ${list.length - nPre}명` : '한 줄 평가 숨김'}</span></div></section>
      ${pubPanel()}
    </div>
    <div class="lt-w"><table class="lt-t"><thead><tr><th>좌석</th><th>이름</th>${F.full ? '' : '<th>보낼 쪽</th>'}${A ? '<th>사진</th>' : ''}${F.note ? '<th>한 줄 평가 (첫 줄은 굵게)</th>' : ''}<th>이번 주</th>${A ? '<th>2쪽 스캔</th>' : ''}<th>학부모 페이지</th><th></th></tr></thead><tbody>${list.map(s => {
      const p = photoOf(s), h = L.halls[s.hall], ab = h && h.absent.has(s.id), auto = p && !L.pin.has(s.id);
      return `<tr data-id="${E(s.id)}"><td class="num"><b>${E(s.seat)}</b></td><td><b>${E(s.name)}</b>${s.pre ? ' <span class="meta2" style="border:1px solid var(--line);border-radius:6px;padding:1px 6px;white-space:nowrap">입학예정</span>' : ''}<br><span class="meta2">${E([s.grade, s.cls].filter(Boolean).join(' · '))}<br>${E(s.teacher)}</span></td>
        ${F.full ? '' : `<td style="white-space:nowrap">${full(s) ? '<b>1~3쪽</b><br><span class="meta2">처음 받음</span>' : '3쪽만'}${F.fresh && L.board && !s.pre ? `<div style="margin-top:4px"><button type="button" class="lt-s" data-r="${full(s) ? 'top3' : 'tofull'}">${full(s) ? '3쪽만으로' : '1~3쪽으로'}</button></div>` : ''}</td>`}
        ${!A ? '' : !full(s) || s.pre ? '<td></td>' : `<td><div style="display:flex;gap:8px;align-items:center">${p ? `<img class="lt-ph" src="${p.url}" alt="" loading="lazy">` : '<span class="lt-ph lt-no">없음</span>'}<div style="display:flex;flex-direction:column;gap:4px">${ab ? '<button type="button" class="lt-s" data-r="back">사진 있음</button>' : auto ? '<button type="button" class="lt-s" data-r="absent">사진 없음</button><button type="button" class="lt-s" data-r="out">이 사진 빼기</button>' : ''}<button type="button" class="lt-s" data-r="pin">${p ? '다른 사진' : '사진 고르기'}</button></div></div></td>`}
        ${!F.note ? '' : s.pre ? '<td></td>' : `<td><input class="sms-in" data-n="n1" maxlength="60" value="${E(s.n1)}" placeholder="첫 줄" aria-label="${E(s.name)} 한 줄 평가 첫 줄"><input class="sms-in" data-n="n2" maxlength="60" value="${E(s.n2)}" placeholder="둘째 줄 (없어도 돼요)" aria-label="${E(s.name)} 한 줄 평가 둘째 줄"><span class="meta2" data-ns="${E(s.id)}">${s.unsaved ? '저장 중…' : ''}</span></td>`}
        <td class="num" style="white-space:nowrap">${s.pre ? '' : `지각 ${s.late}회<br>취침 ${s.sleep}회<br>교육 ${s.total}점<br>단어 ${scTxt(s, 'word')}${EIS.map(([k, t]) => scOf(s, k) ? `<br>${t.slice(4)} ${scTxt(s, k)}` : '').join('')}${scMiss(s) ? `<br><b style="color:var(--late)">단어 빈칸 ${scMiss(s)}개</b>` : ''}`}</td>${!A ? '' : !full(s) ? '<td></td>' : `<td>${L.scans.has(s.id) ? '<b style="color:var(--ok)">있음</b> <button type="button" class="lt-s" data-r="unscan">빼기</button>' : '<span class="meta2">없음</span>'}</td>`}<td>${pubCell(s)}</td><td><button type="button" class="lt-s" data-r="view">미리보기</button>${full(s) ? ' <button type="button" class="lt-s" data-r="p2one">2쪽만 인쇄</button>' : ''}</td></tr>`; }).join('') || '<tr><td colspan="8">해당하는 학생이 없어요.</td></tr>'}</tbody></table></div>`;
    if (L.draft) { $q('#ltLabel').value = L.draft[0]; $q('#ltPlan').value = L.draft[1]; }
    if (!L.dirty) L.draft = null;
    if (L.busy) busy(L.busy);
  }
  function pick(accept, multi, fn) { const i = document.createElement('input'); i.type = 'file'; i.accept = accept; i.multiple = multi; i.onchange = () => { const f = [...i.files]; if (f.length) fn(f); }; i.click(); }
  async function view(s) {
    try {
      busy('미리보기를 그리는 중…'); if (pagesOf(s).includes(3)) await freshScores(); const u = [];
      for (const n of pagesOf(s)) { const sc = n === 2 && L.scans.get(s.id); u.push(sc ? sc.url : (await page(n, s, true)).toDataURL('image/jpeg', .85)); }
      busy(''); X.modal(`${s.seat} · ${label()}`, `${nameOf(s.name)} 미리보기`, `<div class="lt-pv">${u.map((x, i) => `<img src="${x}" alt="통신문 ${i + 1}번째 장">`).join('')}</div><button type="button" class="btn-line" data-x style="align-self:flex-end">닫기</button>`, 1500);
    } catch (e) { busy(''); fail(e); }
  }
  const okLeave = () => !L.dirty || confirm('저장 안 한 주 이름 · 차주 일정이 있어요. 버리고 옮길까요?');
  const dropDraft = () => { L.dirty = false; L.draft = null; };
  function clearScans() { L.scans.clear(); L.loose = []; }
  async function go(n) {
    if (!okLeave()) return; if (L.scans.size && !confirm('다른 주로 가면 넣은 스캔본이 사라져요. 옮길까요?')) return;
    try { await flushNotes(); } catch (e) { return fail(e); } dropDraft(); clearScans(); L.mon = X.addDays(L.mon, n); load();
  }
  function bind() {
    root.addEventListener('click', async (ev) => {
      const b = ev.target.closest('button'); if (!b || L.busy && !L.err) return; const D = L.data, d = b.dataset;
      if (d.hall) { L.hall = d.hall; return draw(); }
      if (d.a === 'prev') return go(-7); if (d.a === 'next') return go(7);
      if (d.a === 'reload') { if (!okLeave()) return; try { await flushNotes(); } catch (e) { return fail(e); } dropDraft(); return load(true); }
      if (d.a === 'week') return saveWeek(); if (d.a === 'avg') { if (!L.avgBusy) calcAvg(L.seq); return; }
      if (d.a === 'allp3') { const ids = D.list.filter(x => !x.pre && gOn(x) && full(x)).map(x => x.id); return confirm(`${D.floor}층에서 처음 받는 학생 ${ids.length}명을 이미 받은 것으로 하고 3쪽만 보낼까요?`) && act('바꾸는 중…', () => rpc('work_letter_full', { p_mon: D.mon, p_ids: ids, p_on: false })); }
      if (d.a === 'padd') return printAll(true); if (d.a === 'pall') return printAll(false); if (d.a === 'plist') return printList();
      if (d.a === 'pundo' || d.a === 'pgone') {
        const ids = d.a === 'pgone' ? L.print.gone.map(x => x.id) : null; if (!confirm(ids ? `뽑았는데 지금 명단에 없는 ${ids.length}명(빠진 학생 · 체크를 끈 학년)의 종이를 치웠나요?\n이 목록에서 지워요.` : `마지막에 뽑은 ${L.print.last.n}명의 기록을 취소할까요?\n이 학생들이 다시 추가분에 나와요.`)) return;
        try { busy('바꾸는 중…'); await rpc('work_letter_print_undo', { p_ids: ids }); } catch (e) { fail(e); } L.busy = ''; await loadPrint(); return draw();
      }
      if (d.a === 'photozip') return exportPhotos(); if (['p2', 'zip', 'one'].includes(d.a)) return exportAs(d.a);
      if (d.a === 'up') return upload(); if (d.a === 'size') return measure(); if (d.a === 'pub') return publish(); if (d.a === 'links') return links('all'); if (d.a === 'newlinks') return links('new'); if (d.a === 'unseen') return links('unseen');
      if (d.a === 'unpub') return confirm('이번 주 통신문을 모두 내릴까요? 학부모가 바로 볼 수 없게 돼요. 이미 저장한 파일은 되돌릴 수 없어요.') && act('내리는 중…', () => rpc('work_letter_state', { p_mon: D.mon, p_ids: null, p_to: 'up' }));
      if (d.pick === 'photos') return pick('image/*', true, addPhotos); if (d.pick === 'scan') return pick('application/pdf,image/*', true, addScans);
      if (d.pick === 'whole') { const h = L.hall; return pick('image/*', false, async ([f]) => { try { busy('사진 여는 중…'); hallBox(h).whole = await shrink(f); } catch (e) { fail(e); } busy(''); }); }
      if (d.spin) { const x = L.loose[+d.spin]; busy('돌리는 중…'); try { await redo(x, cv => turned(cv, 3)); } catch (e) { fail(e); } return busy(''); }
      if (d.drop) { L.loose.splice(+d.drop, 1); return draw(); }
      const tr = b.closest('tr[data-id]'); if (!tr || !d.r) return; const s = D.byId[tr.dataset.id], h = L.halls[s.hall];
      if (d.r === 'top3' || d.r === 'tofull') return act('바꾸는 중…', () => rpc('work_letter_full', { p_mon: D.mon, p_ids: [s.id], p_on: d.r === 'tofull' }));
      if (d.r === 'p2one') return printP2([s], safe(`가정통신문_2쪽인쇄용_${s.seat}_${nameOf(s.name)}.pdf`));
      if (d.r === 'view') return view(s); if (d.r === 'vup') return viewUp(s); if (d.r === 'recode') return recode(s);
      if (d.r === 'hold' || d.r === 'unhold') return act('바꾸는 중…', () => rpc('work_letter_state', { p_mon: D.mon, p_ids: [s.id], p_to: d.r === 'hold' ? 'held' : 'up' }));
      if (d.r === 'skip' && !confirm(`${nameOf(s.name)} 학생을 종이 전달로 바꿀까요?\n올린 통신문은 바로 지워지고 링크도 열리지 않아요.`)) return; if (d.r === 'skip' || d.r === 'unskip') return act('바꾸는 중…', () => rpc('work_letter_skip', { p_student_id: s.id, p_on: d.r === 'skip' })); if (d.r === 'unscan') { L.scans.delete(s.id); return draw(); }
      if (d.r === 'absent') h.absent.add(s.id); if (d.r === 'back') h.absent.delete(s.id); if (d.r === 'out') h.photos.splice(match(s.hall).map[s.id], 1);
      if (d.r === 'pin') return pick('image/*', false, async ([f]) => { try { const p = await shrink(f), mm = match(s.hall).map[s.id]; if (mm !== undefined) h.photos.splice(mm, 1); L.pin.set(s.id, p); } catch (e) { fail(e); } draw(); });
      draw();
    });
    root.addEventListener('input', (ev) => {
      const t = ev.target;
      if (t.id === 'ltLabel' || t.id === 'ltPlan') { L.dirty = true; L.draft = [$q('#ltLabel').value, $q('#ltPlan').value]; if (t.id === 'ltPlan') $q('[data-plan]').innerHTML = planView(t.value); }
      if (t.dataset.n) { const s = L.data.byId[t.closest('tr').dataset.id]; s[t.dataset.n] = t.value; root.querySelector(`[data-ns="${CSS.escape(s.id)}"]`).textContent = '저장 중…'; noteChanged(s); }
    });
    root.addEventListener('change', (ev) => {
      const t = ev.target, d = t.dataset;
      if ('only' in d) { L.only = t.checked; return draw(); } if (d.form) return saveForm(d.form, !!t.value); if (d.f) { L[d.f] = t.value; draw(); } if ('g1' in d) { t.checked ? L.grades.add(d.g1) : L.grades.delete(d.g1); draw(); loadBoard(); loadPrint(); }
      if (d.loose && t.value) {
        const x = L.loose[+d.loose], id = t.value; if (L.scans.has(id) && !confirm('이 학생은 이미 스캔본이 있어요. 바꿀까요?')) { t.value = ''; return; }
        L.loose.splice(+d.loose, 1); L.scans.set(id, x); if (x.wiped) return draw();
        busy('QR 지우는 중…'); let q = null;
        redo(x, cv => { q = guessQr(cv); if (q) wipe(cv, q); }).then(() => { if (!q) X.toast('QR 자리를 찾지 못해 그대로 두었어요. [미리보기]로 확인해 주세요.', { err: true }); }).catch(fail).finally(() => busy(''));
      }
    });
    window.addEventListener('beforeunload', (ev) => { if (L.dirty || pend.size || L.scans.size || L.pin.size || Object.values(L.halls).some(h => h.photos.length)) { ev.preventDefault(); ev.returnValue = ''; } });
  }
  return {
    open(ctx, el) {
      if (!X) { X = ctx; root = el; const st = document.createElement('style'); st.textContent = CSS_; document.head.appendChild(st); bind(); }
      if (!L.mon) { L.mon = X.wkMonOf(X.S.today); }
      if (L.floor !== null && L.floor !== X.S.floor) { dropDraft(); clearScans(); flushNotes().catch(fail); }
      if (L.busy && L.floor === X.S.floor) return;
      if (L.data && L.data.mon === L.mon && L.data.floor === X.S.floor) {
        if (!root.firstElementChild) draw();
        // 점수 탭에 다녀왔을 수 있으니 점수만 다시 받음. 글을 쓰는 중이면 값만 바꿔 둠
        if (!L.busy && Date.now() - L.data.scAt > 5e3) freshScores().then(ch => { if (ch && !L.busy && !(root.contains(document.activeElement) && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName))) draw(); }).catch(() => {});
        return;
      }
      load();
    },
    _t: { L, match, page, readScan, wipe, guessQr, weekName, shotAt, planRows },            // 시험용
  };
})();
