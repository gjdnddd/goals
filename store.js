// 저장 담당. 바뀐 것(op)을 이 기기 대기줄에 먼저 적고, 연결돼 있으면 서버 최신본에 얹어 보낸다.
// 접속 키는 코드에 넣지 않는다 — 기기마다 한 번 입력해 이 기기에만 보관.
(function (root) {
  const API = 'https://asia-northeast3-infin-stock-bot.cloudfunctions.net';
  const KEY = 'goals_diary_v1', QUEUE = KEY + '_queue', SECRET = KEY + '_key';

  function createStore({ Core, storage, fetch, api = API }) {
    let chain = Promise.resolve();

    // 못 읽은 자료는 지우지 않고 옆에 남긴다.
    function read(name, check) {
      const saved = storage.getItem(name);
      if (!saved) return { value: null };
      try { return { value: check(JSON.parse(saved)) }; }
      catch (_) {
        storage.setItem(name + '_broken_' + Date.now(), saved);
        storage.removeItem(name);
        return { value: null, broken: true };
      }
    }
    const readQueue = () => read(QUEUE, q => { if (!Array.isArray(q)) throw new Error(); return q; }).value || [];
    const writeQueue = q => storage.setItem(QUEUE, JSON.stringify(q));
    const getKey = () => storage.getItem(SECRET) || '';
    const setKey = k => (k ? storage.setItem(SECRET, k) : storage.removeItem(SECRET));

    // 아직 못 보낸 것을 받은 자료 위에 다시 얹는다.
    function withPending(data) {
      for (const op of readQueue()) { try { Core.applyOp(data, op); } catch (_) { /* 서버가 판단 */ } }
      return data;
    }

    async function load() {
      const cached = read(KEY, Core.normalize);
      let data = cached.value;
      if (!data) {
        try {
          const res = await fetch('data.json', { cache: 'no-store' });
          if (res.ok) data = Core.normalize(await res.json());
        } catch (_) { /* 파일로 바로 열면 data.json을 못 읽음 → 빈 자료로 시작 */ }
      }
      return { data: withPending(data || Core.emptyData()), error: cached.broken ? '이 기기 저장 자료를 읽지 못했어요' : '' };
    }

    // 화면 자료보다 대기줄을 먼저 적는다.
    function save(op, data) {
      writeQueue(readQueue().concat(op));
      storage.setItem(KEY, JSON.stringify(data));
    }

    async function exchange() {
      const rejected = [];
      for (;;) {
        const key = getKey();
        if (!key) return { state: 'nokey', rejected };
        const sent = readQueue().slice(0, 50);
        let body;
        try {
          const res = sent.length
            ? await fetch(api + '/goals-write', { method: 'POST', headers: { 'X-API-Key': key, 'Content-Type': 'application/json' }, body: JSON.stringify({ ops: sent }) })
            : await fetch(api + '/goals-read', { headers: { 'X-API-Key': key }, cache: 'no-store' });
          if (res.status === 401) return { state: 'badkey', rejected };
          if (!res.ok) return { state: 'offline', rejected };
          body = await res.json();
          Core.normalize(body.data);
        } catch (_) { return { state: 'offline', rejected }; }
        for (const r of body.rejected || []) rejected.push({ reason: r.reason, op: sent.find(o => o.opId === r.opId) });
        const done = new Set(sent.map(o => o.opId));
        writeQueue(readQueue().filter(o => !done.has(o.opId)));
        const data = Core.normalize(body.data);
        storage.setItem(KEY, JSON.stringify(data));
        if (!readQueue().length) return { state: 'ok', data, rejected };
      }
    }
    // 보내기는 한 번에 하나씩.
    function sync() {
      const next = chain.then(exchange).then(r => ({ ...r, data: r.data && withPending(r.data), pending: readQueue().length }));
      chain = next.catch(() => {});
      return next;
    }

    return { load, save, sync, getKey, setKey, pending: () => readQueue().length };
  }

  if (typeof module === 'object' && module.exports) module.exports = { createStore };
  else root.GoalsStore = createStore({ Core: root.GoalsCore, storage: root.localStorage, fetch: (...a) => root.fetch(...a) });
})(typeof window !== 'undefined' ? window : globalThis);
