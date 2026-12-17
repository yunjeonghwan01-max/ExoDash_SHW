'use strict';
// =====================================================================
//  랭킹 화면: 메인의 TOP 10, 결과 화면의 이름 등록. 저장과 전송은 board.js
// =====================================================================
const Ranking = (() => {
  const $ = id => document.getElementById(id), NAME = LS_PREFIX + 'name';
  let entry = null, mine = null;                              // entry: 아직 등록하지 않은 이번 판, mine: 방금 올린 기록
  function list(ol, n) {
    const top = Board.top(n);
    ol.replaceChildren(...top.map((e, i) => {
      const li = document.createElement('li'), add = (tag, text) => { const x = document.createElement(tag); x.textContent = text; li.appendChild(x); };
      li.className = mine && e.cid === mine.cid ? 'me' : ''; add('i', i + 1); add('span', e.name); add('b', e.score + ' PT'); return li;
    }));
    if (!top.length) { const li = document.createElement('li'); li.className = 'empty'; li.textContent = '첫 번째 주인공이 되어 보세요!'; ol.appendChild(li); }
  }
  function draw() {
    list($('titleBoard'), 10); list($('resBoard'), 5);
    document.querySelectorAll('.rank-status').forEach(x => { x.textContent = { online: '● ONLINE', connecting: '연결 중…', error: '● OFFLINE', local: '이 기기' }[Board.status]; x.dataset.s = Board.status; });
  }
  // 결과 화면이 열릴 때: 점수가 있으면 이름을 받는다. 한 판에 한 번만
  function offer(race, s) {
    mine = null; entry = race.score > 0 && !LAB.DEV ? { score: race.score, dist: Math.max(0, Math.round((race.player.x - START_X) / PX_PER_M)), kmh: s.maxKmh } : null;
    $('rankForm').classList.toggle('hidden', !entry); $('resRank').classList.add('hidden');
    try { $('rankName').value = localStorage.getItem(NAME) || ''; } catch (e) { /* 저장이 막힌 브라우저 */ }
  }
  $('rankForm').addEventListener('submit', e => {
    e.preventDefault(); const name = $('rankName').value.trim(); if (!entry) return;
    if (!name) { $('rankName').focus(); return; }
    try { localStorage.setItem(NAME, name); } catch (err) { /* 저장이 막힌 브라우저 */ }
    const r = Board.add(Object.assign({ name }, entry)); entry = null; mine = r.entry;
    $('rankName').blur(); $('rankForm').classList.add('hidden'); $('resRank').classList.remove('hidden');
    $('resRankMsg').textContent = r.rank > 100 ? '등록했어요!' : `🏆 ${r.rank}위로 등록했어요!`; draw();
  });
  Board.onChange(draw); draw();
  return { offer };
})();
