// 미등원 설문 페이지 · 서버 함수는 work_step84.sql, 85(밤 10시 이후 = 다음 날)
(() => {
  'use strict';
  const SB_URL = 'https://kqxhxrbpxwdmuvcyhcua.supabase.co';
  const SB_KEY = 'sb_publishable_T9CnSuoTX52psrp5vZbYuA_6ZTCTlZM';   // 공개용 키 (업무 페이지와 같음)
  const $ = id => document.getElementById(id);
  const F = ['room', 'seat', 'name', 'reason', 'arrival'];
  let busy = false;

  async function rpc(fn, body) {
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 15000);
    try {
      const r = await fetch(`${SB_URL}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { apikey: SB_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}), signal: ctl.signal, cache: 'no-store' });
      if (!r.ok) throw new Error('http ' + r.status);
      return await r.json();
    } finally { clearTimeout(t); }
  }
  const dayText = d => { const [y, m, n] = d.split('-').map(Number); return `${m}월 ${n}일 ${'일월화수목금토'[new Date(Date.UTC(y, m - 1, n)).getUTCDay()]}요일`; };
  const seatOf = v => { const s = v.normalize('NFKC').replace(/[\s-]/g, '').toUpperCase(), m = s.match(/^([A-Z])(\d{1,2})$/); return m ? m[1] + m[2].padStart(2, '0') : s; };
  const nameOf = v => v.normalize('NFC').replace(/\s+/g, ' ').trim();

  function box(a, b) { const el = $('box'); el.replaceChildren(); el.hidden = !a; [a, b].filter(Boolean).forEach(t => { const p = document.createElement('p'); p.textContent = t; el.append(p); }); }
  function mark(id, msg) { const e = $('e-' + id); e.hidden = !msg; e.textContent = msg || ''; $(id).setAttribute('aria-invalid', msg ? 'true' : 'false'); }
  function setBusy(on, b) { busy = on; $('send').disabled = $('force').disabled = on; if (b) b.textContent = on ? '보내는 중' : b.dataset.t; }

  function showDay(d) { $('day').textContent = `${d.late ? '내일' : '오늘'}(${dayText(d.day)})`; $('late').hidden = !d.late; }
  async function loadRooms() {
    const sel = $('room'), keep = sel.value;
    try {
      const d = await rpc('work_survey_web_rooms');
      if (!d.rooms.length) throw new Error('empty');
      sel.replaceChildren(new Option('선택', ''));
      d.rooms.forEach(r => { const [f, g] = r.split('-'); sel.append(new Option(`${f}층 ${g}관 (${r})`, r)); });
      sel.value = keep || ''; showDay(d);
      box();
      return true;
    } catch (e) {
      sel.replaceChildren(new Option('불러오지 못함', ''));
      box('설문을 불러오지 못했습니다.', '인터넷 연결을 확인하고 [다시 불러오기]를 눌러 주세요. 계속 안 되면 담임 선생님께 연락해 주세요.');
      return false;
    }
  }
  async function start() {
    const b = $('send'); setBusy(true); b.textContent = '불러오는 중';
    const ok = await loadRooms();
    setBusy(false); b.dataset.t = b.textContent = ok ? '제출하기' : '다시 불러오기'; b.dataset.load = ok ? '' : '1';
  }

  function read() {
    $('seat').value = seatOf($('seat').value);
    const v = { room: $('room').value, seat: $('seat').value, name: nameOf($('name').value), reason: $('reason').value, arrival: $('arrival').value };
    const err = {
      room: v.room ? '' : '관을 골라 주세요.',
      seat: !v.seat ? '좌석번호를 써 주세요.' : /^[A-Z]\d{2}$/.test(v.seat) ? '' : 'A07처럼 써 주세요.',
      name: [...v.name].length >= 2 && !/[<>]/.test(v.name) ? '' : '학생 이름을 써 주세요.',
      reason: v.reason ? '' : '사유를 골라 주세요.', arrival: v.arrival ? '' : '등원 예정 시간을 골라 주세요.'
    };
    F.forEach(k => mark(k, err[k]));
    const bad = F.find(k => err[k]); if (bad) { $(bad).focus(); return null; }
    return v;
  }

  async function send(force) {
    if (busy) return;
    const btn = force ? $('force') : $('send');
    if (!force && btn.dataset.load) return start();
    const v = read(); if (!v) return;
    box(); setBusy(true, btn);
    let r;
    try { r = await rpc('work_survey_web_submit', { p_room: v.room, p_seat: v.seat, p_name: v.name, p_reason: v.reason, p_arrival: v.arrival, p_force: !!force }); }
    catch (e) { box('제출이 됐는지 확인하지 못했습니다.', '인터넷 연결을 확인하고 다시 눌러 주세요. 바로 다시 누르면 두 번 접수되지 않습니다.'); return; }
    finally { setBusy(false, btn); }
    if (r.ok) return done(v, r);
    $('force').hidden = !r.can_force;
    if (r.reason === 'mismatch') {
      box('좌석과 이름이 맞지 않습니다.', r.can_force ? '관, 좌석번호, 이름을 다시 확인해 주세요. 모두 맞다면 [이대로 제출하기]를 누르세요. 선생님이 확인합니다.' : '관, 좌석번호, 이름을 다시 확인해 주세요.');
      ['room', 'seat', 'name'].forEach(k => $(k).setAttribute('aria-invalid', 'true'));
    } else if (r.reason === 'nocheck') box('지금은 이름을 확인할 수 없습니다.', '내용이 맞는지 보고 [이대로 제출하기]를 누르세요. 선생님이 확인합니다.');
    else if (r.reason === 'busy') box('제출이 몰려 잠시 막혔습니다.', '10분 뒤 다시 제출해 주세요. 급하면 담임 선생님께 연락해 주세요.');
    else box('입력한 내용을 다시 확인해 주세요.');
  }

  function done(v, r) {
    $('form').hidden = true; $('done').hidden = false;
    $('done-p').textContent = r.checked ? '좌석과 이름이 확인됐습니다.' : '좌석과 이름은 선생님이 확인합니다.';
    const dl = $('sum'); dl.replaceChildren();
    [['설문 날짜', dayText(r.day) + (r.late ? ' (내일)' : '')], ['낸 시각', r.time], ['좌석', v.room + v.seat], ['이름', v.name], ['사유', v.reason.split(' (')[0]], ['등원 예정', v.arrival]].forEach(([a, b]) => {
      const t = document.createElement('dt'), d = document.createElement('dd'); t.textContent = a; d.textContent = b; dl.append(t, d);
    });
    scrollTo(0, 0); $('done-h').focus();
  }

  $('send').dataset.t = '제출하기'; $('force').dataset.t = $('force').textContent;
  $('form').addEventListener('submit', e => { e.preventDefault(); send(false); });
  $('force').addEventListener('click', () => send(true));
  $('seat').addEventListener('blur', () => { $('seat').value = seatOf($('seat').value); });
  F.forEach(k => $(k).addEventListener('input', () => mark(k, '')));
  $('again').addEventListener('click', () => { $('form').reset(); F.forEach(k => mark(k, '')); box(); $('force').hidden = true; $('done').hidden = true; $('form').hidden = false; start(); });
  // 열어 둔 채 밤 10시나 자정을 넘긴 화면: 다시 볼 때 날짜만 새로
  document.addEventListener('visibilitychange', () => { if (!document.hidden && !busy && !$('form').hidden) rpc('work_survey_web_rooms').then(showDay).catch(() => {}); });
  start();
})();
