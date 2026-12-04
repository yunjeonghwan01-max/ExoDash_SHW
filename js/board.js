// 전시회 랭킹전 로컬 리더보드 (이 기기 브라우저에만 저장)
// 항목: { name, score, dist, kmh, skill, date }
const Board = (() => {
  const KEY = 'ballRush.board.v1';
  const MAX = 100; // 저장 개수 상한
  let list = [];
  try { const raw = JSON.parse(localStorage.getItem(KEY) || '[]'); if (Array.isArray(raw)) list = raw; } catch (e) { list = []; }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(list)); } catch (e) { /* storage blocked */ } }
  return {
    // 추가하고 그 기록의 순위(1부터)와 항목을 돌려준다
    add(entry) {
      const e = Object.assign({ date: Date.now() }, entry);
      list.push(e);
      list.sort((a, b) => b.score - a.score || a.date - b.date);
      const rank = list.indexOf(e) + 1;
      if (list.length > MAX) list.length = MAX;
      save();
      return { rank, entry: e };
    },
    top(n = 10) { return list.slice(0, n); },
    count() { return list.length; },
    clear() { list = []; save(); },
  };
})();
