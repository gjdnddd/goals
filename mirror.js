// 홈 화면 위젯용 복사본. 서버와 맞춘 뒤, 위젯에 보일 내용만 비공개 기스트에 올린다(위젯은 기스트 ID만으로 읽음).
// 토큰은 코드에 넣지 않는다 — 이 화면에서 넣은 것, 없으면 같은 기기 HQ앱에 저장해 둔 것을 쓴다.
(function (root) {
  const FILE = 'goals_widget.json', API = 'https://api.github.com/gists';
  const ID = 'goals_widget_gist', SENT = 'goals_widget_sent', TOKEN = 'goals_widget_token';

  // 위젯에 필요한 것만: 선언문, 최근 3일 기록·13덕목, 분야별 대표 목표. 긴 일기·메모는 넣지 않는다.
  function summary(Core, data, today) {
    const days = {}, virtues = {};
    for (let i = 0; i < 3; i++) {
      const date = Core.addDays(today, -i);
      const d = Core.dailyDay(data, date), v = Core.virtueDay(data, date);
      if (d) days[date] = d;
      if (v) virtues[date] = v.marks;
    }
    const goals = Core.AREAS.map(a => {
      const area = data.areas.find(x => x.id === a.id), g = area && Core.homeGoal(area);
      return { id: a.id, title: g ? g.title : '' };
    });
    return { version: 1, declaration: Core.declaration(data), days, virtues, goals };
  }

  function createMirror({ Core, storage, fetch }) {
    let state = '', chain = Promise.resolve();
    const token = () => {
      const own = storage.getItem(TOKEN);
      if (own) return own;
      try { return JSON.parse(storage.getItem('hq_state')).gistToken || ''; } catch (_) { return ''; }
    };
    async function call(url, method, body) {
      const res = await fetch(url, {
        method, cache: 'no-store',
        headers: { Authorization: 'token ' + token(), Accept: 'application/vnd.github+json' },
        ...(body ? { body: JSON.stringify(body) } : {})
      });
      if (!res.ok) throw Object.assign(new Error('gist ' + res.status), { status: res.status });
      return res.json();
    }
    // 다른 기기에서 이미 만든 기스트가 있으면 그것을 쓴다.
    async function findId() {
      for (let page = 1; page <= 3; page++) {
        const list = await call(`${API}?per_page=100&page=${page}`, 'GET');
        const hit = list.find(g => g.files && g.files[FILE] && !g.public);
        if (hit) return hit.id;
        if (list.length < 100) break;
      }
      return '';
    }
    async function send(data, today) {
      if (!token()) return (state = 'notoken');
      const content = JSON.stringify(summary(Core, data, today));
      let id = storage.getItem(ID) || '';
      if (id && storage.getItem(SENT) === content) return (state = 'ok');
      try {
        const files = { [FILE]: { content } };
        if (!id) id = await findId();
        if (id) await call(`${API}/${id}`, 'PATCH', { files });
        else id = (await call(API, 'POST', { description: '6대 목표 위젯용', public: false, files })).id;
        storage.setItem(ID, id);
        storage.setItem(SENT, content);
        return (state = 'ok');
      } catch (e) {
        if (e.status === 404) storage.removeItem(ID); // 지워진 기스트: 다음에 새로 찾는다
        return (state = e.status === 401 || e.status === 403 ? 'badtoken' : 'fail');
      }
    }
    return {
      push(data, today) { const next = chain.then(() => send(data, today)); chain = next.catch(() => {}); return next; },
      id: () => storage.getItem(ID) || '',
      state: () => state,
      setToken(t) { if (t) { storage.setItem(TOKEN, t); storage.removeItem(SENT); } }
    };
  }

  if (typeof module === 'object' && module.exports) module.exports = { createMirror, summary };
  else root.GoalsMirror = createMirror({ Core: root.GoalsCore, storage: root.localStorage, fetch: (...a) => root.fetch(...a) });
})(typeof window !== 'undefined' ? window : globalThis);
