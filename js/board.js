// 온라인 랭킹. ?lab 실험 모드에서는 연결하지 않는다
// - js/firebase-config.js 에 설정이 있으면 Firebase Firestore(온라인, 모든 기기 공유)
// - 없거나 연결 전이면 이 기기 localStorage(오프라인)
// 항목: { name, score(PT), dist(m), kmh(최고), skill(안 씀), cid, date }  (cid = 이 기기에서 만든 기록 표시용 id)
// 화면 코드는 동기 API(add/top/count)만 쓰고, 온라인 목록이 바뀌면 onChange 콜백으로 다시 그린다.
const Board = (() => {
  const KEY = LS_PREFIX + 'board.v1';
  const MAX = 100;            // 보관/표시 개수 상한 (온라인은 상위 100개만 구독)
  const SDK = '10.12.2';      // Firebase JS SDK 버전 (compat)
  const cfg = window.FIREBASE_CONFIG || {};
  const online = !!(cfg.apiKey && cfg.projectId) && !LAB.DEV;
  const season = String(cfg.season || 'default').replace(/[^A-Za-z0-9_-]/g, '') || 'default';
  const COLLECTION = 'board_' + season;

  let list = [];
  let status = online ? 'connecting' : 'local'; // local | connecting | online | error
  let col = null;
  const listeners = [];

  const sortList = () => list.sort((a, b) => b.score - a.score || a.date - b.date);
  function loadLocal() {
    try {
      const raw = JSON.parse(localStorage.getItem(online ? KEY + '.' + COLLECTION : KEY) || '[]');
      if (Array.isArray(raw)) list = raw;
    } catch (e) { list = []; }
    sortList();
  }
  function saveLocal() {
    try { localStorage.setItem(online ? KEY + '.' + COLLECTION : KEY, JSON.stringify(list)); } catch (e) { /* storage blocked */ }
  }
  function emit() { for (const fn of listeners) { try { fn(); } catch (e) { console.error(e); } } }
  function setStatus(s) { if (status !== s) { status = s; emit(); } }

  function loadScript(src) {
    return new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = src; s.async = true; s.onload = res; s.onerror = () => rej(new Error('load ' + src));
      document.head.appendChild(s);
    });
  }

  async function connect() {
    try {
      const base = `https://www.gstatic.com/firebasejs/${SDK}/`;
      await loadScript(base + 'firebase-app-compat.js');
      await loadScript(base + 'firebase-firestore-compat.js');
      const app = firebase.apps.length ? firebase.app() : firebase.initializeApp(cfg);
      const db = app.firestore();
      // 전시장 와이파이가 끊겨도 기록이 사라지지 않게: 오프라인 저장 후 재연결 시 자동 전송
      try { await db.enablePersistence({ synchronizeTabs: true }); } catch (e) { /* 다른 탭 / 미지원 브라우저 */ }
      col = db.collection(COLLECTION);
      col.orderBy('score', 'desc').limit(MAX).onSnapshot(snap => {
        list = snap.docs.map(d => {
          const v = d.data();
          return {
            name: v.name, score: v.score, dist: v.dist, kmh: v.kmh, skill: v.skill || null, cid: v.cid || d.id,
            date: v.date && v.date.toMillis ? v.date.toMillis() : Date.now(),
          };
        });
        sortList();
        saveLocal();
        status = 'online';
        emit();
      }, err => { console.warn('[Board] 구독 실패', err); setStatus('error'); });
    } catch (e) {
      console.warn('[Board] Firebase 연결 실패 → 로컬 기록 사용', e);
      setStatus('error');
    }
  }

  loadLocal();
  if (online) connect();

  return {
    // 추가하고 그 기록의 순위(1부터)와 항목을 돌려준다. 온라인이면 상위 100 밖은 rank = MAX + 1
    add(entry) {
      const e = Object.assign({ date: Date.now(), cid: Math.random().toString(36).slice(2, 12) }, entry);
      e.name = String(e.name || 'PLAYER').slice(0, 8);
      list.push(e);
      sortList();
      const idx = list.indexOf(e);
      const rank = idx + 1;
      if (list.length > MAX) list.length = MAX;
      saveLocal();
      if (col) {
        col.add({
          name: e.name, score: Math.floor(e.score), dist: Math.floor(e.dist), kmh: Math.round(e.kmh),
          skill: e.skill || null, cid: e.cid, date: firebase.firestore.FieldValue.serverTimestamp(),
        }).catch(err => { console.warn('[Board] 기록 전송 실패', err); setStatus('error'); });
      }
      return { rank: idx < 0 ? MAX + 1 : rank, entry: e };
    },
    top(n = 10) { return list.slice(0, n); },
    count() { return list.length; },
    // 온라인 기록은 보안 규칙상 브라우저에서 지울 수 없다 → false 반환 (시즌 변경으로 초기화)
    clear() { if (online) return false; list = []; saveLocal(); return true; },
    onChange(fn) { listeners.push(fn); },
    get online() { return online; },
    get status() { return status; },
    get season() { return season; },
  };
})();
