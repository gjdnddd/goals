// 6대 목표 일기 — 데이터 규칙(화면과 분리). 브라우저와 node 테스트에서 같이 쓴다.
(function (root) {
  const AREAS = [
    { id: 'parenting', label: '육아', color: '#b5523b', soft: '#efc9bd' },
    { id: 'home', label: '가정', color: '#8a6626', soft: '#ead9b8' },
    { id: 'time', label: '시간관리', color: '#3b5a9c', soft: '#c6d2ec' },
    { id: 'health', label: '건강관리', color: '#2f7a5f', soft: '#bfe0d2' },
    { id: 'invest', label: '투자', color: '#5a4a9c', soft: '#d3cbef' },
    { id: 'kindness', label: '선행', color: '#a4466b', soft: '#eec3d3' }
  ];
  const PERIODS = { monthly: '월간', quarterly: '분기', half: '반기', yearly: '연간' };
  const STATUS = { active: '진행 중', done: '완료', dropped: '중단' };
  // 기록 종류: 일기 + 고리 점검 주기(주간·월간·반기·연간). 옛 'review'는 월간 점검으로 읽는다.
  const KINDS = { diary: '일기', weekly: '주간 점검', monthly: '월간 점검', half: '반기 점검', yearly: '연간 점검' };
  const kindOf = k => (k === 'review' ? 'monthly' : KINDS[k] ? k : 'diary');
  const DATE = /^\d{4}-\d{2}-\d{2}$/;

  // ── 13덕목 하루 점검(프랭클린). 한 주에 한 덕목 중점, 13주에 한 바퀴. 덕목 번호는 1~13. ──
  const VIRTUE_START = '2027-01-04'; // 월요일, 절제부터
  const VIRTUES = [
    ['절제', '배부르도록 먹지 말고, 취하도록 마시지 않는다.'],
    ['침묵', '나와 남에게 도움 되지 않는 말은 하지 않는다. 쓸데없는 말을 피한다.'],
    ['질서', '물건은 제자리에, 일은 정해진 때에 한다.'],
    ['결단', '해야 할 일은 하기로 마음먹고, 마음먹은 일은 반드시 해낸다.'],
    ['절약', '나와 남에게 도움 되지 않는 데 돈을 쓰지 않는다. 낭비하지 않는다.'],
    ['근면', '시간을 헛되이 쓰지 않는다. 늘 쓸모 있는 일을 하고, 필요 없는 행동은 끊는다.'],
    ['진실', '남을 속이지 않는다. 바르고 공정하게 생각하고, 생각한 대로 말한다.'],
    ['정의', '남에게 해를 끼치지 않고, 해야 할 도리를 빠뜨려 손해를 주지 않는다.'],
    ['중용', '극단을 피한다. 억울한 일을 당해도 원한을 품지 않는다.'],
    ['청결', '몸과 옷, 사는 곳을 깨끗하게 한다.'],
    ['평정', '사소한 일이나 피할 수 없는 일에 마음이 흔들리지 않는다.'],
    ['순결', '몸과 마음을 함부로 쓰지 않고, 나와 남의 평판을 해치지 않는다.'],
    ['겸손', '예수와 소크라테스를 본받는다.']
  ].map(([name, motto], i) => ({ no: i + 1, name, motto }));
  const DAY_MS = 86400000;
  const utc = date => Date.parse(date + 'T00:00:00Z');
  const addDays = (date, n) => new Date(utc(date) + n * DAY_MS).toISOString().slice(0, 10);
  const mondayOf = date => addDays(date, -((new Date(utc(date)).getUTCDay() + 6) % 7));
  const koreaToday = () => new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10);
  const realDate = d => DATE.test(d) && !Number.isNaN(utc(d)) && addDays(d, 0) === d;
  // 그 날짜가 든 주의 중점 덕목, 몇 바퀴째, 13주 중 몇째 주. 시작 전 날짜는 첫 주로 본다.
  function virtueWeek(date) {
    const n = Math.max(0, Math.round((utc(mondayOf(date)) - utc(VIRTUE_START)) / (7 * DAY_MS)));
    return { virtue: VIRTUES[n % 13], round: Math.floor(n / 13) + 1, week: (n % 13) + 1 };
  }
  // 점검한 날이면 { marks, note }, 아직이면 null. marks가 비면 다 지킨 날.
  function virtueDay(data, date) {
    const day = data.virtues && data.virtues.days && data.virtues.days[date];
    return day ? { marks: Array.isArray(day.marks) ? day.marks : [], note: String(day.note || '') } : null;
  }
  const makeVirtueOp = (type, rest) => ({ opId: newId('o'), type, ...rest });
  const opVirtueMark = (date, virtue, on) => makeVirtueOp('setVirtueMark', { date, virtue, on: !!on });
  const opVirtueChecked = (date, on) => makeVirtueOp('setVirtueChecked', { date, on: !!on });
  // 하루치를 통째로 저장(저녁 점검). note를 빼면 있던 메모를 둔다.
  const opVirtueDay = (date, marks, note) => makeVirtueOp('setVirtueDay', { date, marks, ...(note === undefined ? {} : { note }) });
  const isVirtueNo = n => Number.isInteger(n) && n >= 1 && n <= 13;
  const isObject = v => !!v && typeof v === 'object' && !Array.isArray(v);

  function applyVirtueOp(data, op, today) {
    if (!realDate(op.date)) throw new Error('날짜를 확인하세요');
    if (op.date < VIRTUE_START) throw new Error('13덕목 점검은 2027-01-04부터예요');
    if (op.date > today) throw new Error('아직 오지 않은 날이에요');
    if (data.virtues !== undefined && (!isObject(data.virtues) || (data.virtues.days !== undefined && !isObject(data.virtues.days)))) throw new Error('자료 형식 오류');
    const cur = virtueDay(data, op.date);
    let marks = cur ? cur.marks : [], note = cur ? cur.note : '', checked = true;
    if (op.type === 'setVirtueMark') {
      if (!isVirtueNo(op.virtue) || typeof op.on !== 'boolean') throw new Error('덕목 번호를 확인하세요');
      if (!op.on && !cur) return false;
      marks = marks.filter(n => n !== op.virtue).concat(op.on ? [op.virtue] : []);
    } else if (op.type === 'setVirtueChecked') {
      if (typeof op.on !== 'boolean') throw new Error('자료 형식 오류');
      if (op.on === !!cur) return false;
      if (!op.on && (marks.length || note)) throw new Error('점이나 메모가 있는 날은 점검 표시를 지울 수 없어요');
      checked = op.on;
    } else {
      if (!Array.isArray(op.marks) || !op.marks.every(isVirtueNo)) throw new Error('덕목 번호를 확인하세요');
      marks = [...new Set(op.marks)];
      if (op.note !== undefined) note = text(op.note, 500, '메모');
    }
    marks = [...marks].sort((a, b) => a - b);
    if (checked && cur && note === cur.note && marks.join() === cur.marks.join()) return false;
    if (!data.virtues) data.virtues = {};
    if (!data.virtues.days) data.virtues.days = {};
    if (checked) data.virtues.days[op.date] = { marks, ...(note ? { note } : {}) };
    else delete data.virtues.days[op.date];
    touch(data);
    return true;
  }

  // ── 나폴레온 힐 하루 3분 루틴: 선언문(아침·밤 두 번) · 아침(자기암시·작은 행동·떠올림) · 저녁(오늘 지켰나·한 일·잘한 일 3가지) · 주간 점검 ──
  // 자기암시 낭독 문장과 '오늘 지켰나' 항목은 원노트 발췌(성공의 법칙)에서. 저장은 번호로 하므로 순서를 바꾸지 않는다.
  const AFFIRMATION = '나는 내 목표를 달성할 충분한 능력이 있으며, 매일 꾸준한 행동을 통해 성장하고 있다.';
  const KEEPS = [
    '5초 안에 시작했다',
    '감정·딴짓 앞에서 3초 멈췄다',
    '50분 몰입했다',
    '골든타임엔 1순위 과제만 했다',
    '잡념은 키워드만 적고 바로 돌아왔다',
    '지루한 일에 의미를 붙였다',
    '유혹을 차단할 환경을 미리 만들었다'
  ];
  const isKeepNo = n => Number.isInteger(n) && n >= 1 && n <= KEEPS.length;
  const keptList = v => [...new Set((Array.isArray(v) ? v : []).filter(isKeepNo))].sort((a, b) => a - b);
  // 선언문을 아직 안 고쳤으면 아래 문장(2026-12-30 마스터가 고른 B안)을 보여 준다. 자료에는 고쳤을 때만 저장.
  const DEFAULT_DECLARATION = '2027년, 나는 매일 새벽 4시에 일어나 그 시간으로 가족의 자가와 경제적 자유를 만든다. 대가는 유튜브와 늦은 폰을 끊는 것이고, 계획은 매일 작은 행동 하나를 끝내는 것이다.';
  const DAILY_START = '2026-12-28'; // 이 날(월) 이후만 기록
  const WEEK_QUESTIONS = [
    '목표가 문제인가, 지금 계획이 문제인가?',
    '행동 단위가 너무 큰가?',
    '필요한 지식이나 도움이 부족한가?',
    '이번 주에는 무엇을 더 작게 시험할 수 있는가?',
    '다음 점검 전까지 할 최소 행동은?'
  ];
  const str = v => (typeof v === 'string' ? v : '');
  const trimEnd = list => { const a = list.slice(); while (a.length && !a[a.length - 1]) a.pop(); return a; };
  function declaration(data) {
    const d = data.declaration;
    return isObject(d) && typeof d.text === 'string' && d.text ? d.text : DEFAULT_DECLARATION;
  }
  // 기록한 날이면 { read(아침), readNight(밤), affirm, action, pictured, done, wins, kept }, 아니면 null.
  function dailyDay(data, date) {
    const d = isObject(data.daily) && isObject(data.daily.days) ? data.daily.days[date] : null;
    if (!isObject(d)) return null;
    return { read: d.read === true, readNight: d.readNight === true, affirm: d.affirm === true,
      action: str(d.action), pictured: d.pictured === true, done: str(d.done),
      wins: (Array.isArray(d.wins) ? d.wins : []).slice(0, 3).map(str), kept: keptList(d.kept) };
  }
  // 그 주(월요일 날짜)의 질문 5개 답. 안 했으면 null.
  function weekCheck(data, monday) {
    const w = isObject(data.daily) && isObject(data.daily.weeks) ? data.daily.weeks[monday] : null;
    if (!isObject(w)) return null;
    const answers = (Array.isArray(w.answers) ? w.answers : []).slice(0, 5).map(str);
    while (answers.length < 5) answers.push('');
    return { answers };
  }
  const opDeclaration = (value, prev) => makeVirtueOp('setDeclaration', { text: String(value || '').trim(), prev: String(prev || '') });
  // fields: read, readNight, affirm, pictured(참·거짓), action, done(글), wins(글 3개까지), keep({no, on} 하나). 보낸 칸만 바뀐다.
  const opDailyDay = (date, fields) => makeVirtueOp('setDailyDay', { date, ...fields });
  const opWeekCheck = (week, answers) => makeVirtueOp('setWeekCheck', { week, answers });
  const ROUTINE_TYPES = ['setDeclaration', 'setDailyDay', 'setWeekCheck'];

  function applyRoutineOp(data, op, today) {
    const fmt = () => new Error('자료 형식 오류');
    if (data.daily !== undefined && (!isObject(data.daily) || (data.daily.days !== undefined && !isObject(data.daily.days)) ||
        (data.daily.weeks !== undefined && !isObject(data.daily.weeks)))) throw fmt();
    const box = key => { if (!data.daily) data.daily = {}; if (!data.daily[key]) data.daily[key] = {}; return data.daily[key]; };
    if (op.type === 'setDeclaration') {
      if (data.declaration !== undefined && !isObject(data.declaration)) throw fmt();
      const next = text(op.text, 300, '선언문'), shown = declaration(data);
      if ((next || DEFAULT_DECLARATION) === shown) return false;
      if (shown !== String(op.prev || '')) throw new Error('다른 곳에서 먼저 고쳐서 덮어쓰지 않았어요');
      if (next && next !== DEFAULT_DECLARATION) data.declaration = { text: next, updated_at: new Date().toISOString() };
      else delete data.declaration; // 비우면 처음 문장으로
    } else if (op.type === 'setDailyDay') {
      if (!realDate(op.date) || op.date < DAILY_START) throw new Error('날짜를 확인하세요');
      if (op.date > today) throw new Error('아직 오지 않은 날이에요');
      const cur = dailyDay(data, op.date) || { read: false, readNight: false, affirm: false, action: '', pictured: false, done: '', wins: [], kept: [] };
      const next = { ...cur };
      let any = false;
      for (const k of ['read', 'readNight', 'affirm', 'pictured']) if (op[k] !== undefined) { if (typeof op[k] !== 'boolean') throw fmt(); next[k] = op[k]; any = true; }
      if (op.action !== undefined) { next.action = text(op.action, 200, '작은 행동'); any = true; }
      if (op.done !== undefined) { next.done = text(op.done, 1000, '한 일'); any = true; }
      if (op.wins !== undefined) {
        if (!Array.isArray(op.wins) || op.wins.length > 3) throw fmt();
        next.wins = op.wins.map(w => text(w, 200, '잘한 일')); any = true;
      }
      // 항목 하나씩 켜고 끈다(다른 기기에서 켠 것을 덮어쓰지 않게).
      if (op.keep !== undefined) {
        if (!isObject(op.keep) || !isKeepNo(op.keep.no) || typeof op.keep.on !== 'boolean') throw fmt();
        next.kept = keptList(cur.kept.filter(n => n !== op.keep.no).concat(op.keep.on ? [op.keep.no] : [])); any = true;
      }
      if (!any) throw fmt();
      const compact = d => {
        const o = {}, wins = trimEnd(d.wins);
        if (d.read) o.read = true;
        if (d.readNight) o.readNight = true;
        if (d.affirm) o.affirm = true;
        if (d.action) o.action = d.action;
        if (d.pictured) o.pictured = true;
        if (d.done) o.done = d.done;
        if (wins.length) o.wins = wins;
        if (d.kept.length) o.kept = d.kept;
        return o;
      };
      const before = compact(cur), after = compact(next);
      if (JSON.stringify(before) === JSON.stringify(after)) return false;
      const days = box('days');
      if (Object.keys(after).length) days[op.date] = after; else delete days[op.date];
    } else {
      if (!realDate(op.week) || mondayOf(op.week) !== op.week || op.week < mondayOf(DAILY_START)) throw new Error('주를 확인하세요');
      if (op.week > today) throw new Error('아직 오지 않은 주예요');
      if (!Array.isArray(op.answers) || op.answers.length > 5) throw fmt();
      const answers = trimEnd(op.answers.map(a => text(a, 500, '점검 답')));
      const cur = weekCheck(data, op.week), curAnswers = cur ? trimEnd(cur.answers) : null;
      if (cur ? JSON.stringify(curAnswers) === JSON.stringify(answers) : !answers.length) return false;
      const weeks = box('weeks');
      if (answers.length) weeks[op.week] = { answers }; else delete weeks[op.week];
    }
    touch(data);
    return true;
  }

  function emptyData() {
    return { version: 1, updated_at: '', areas: AREAS.map(a => ({ id: a.id, label: a.label, final_goal: '', goals: [], logs: [] })) };
  }

  // 받은 자료를 검사하고 빠진 분야·칸을 채운다. 모르는 분야는 버리지 않고 그대로 둔다.
  function normalize(data) {
    if (!data || typeof data !== 'object' || !Array.isArray(data.areas)) throw new Error('자료 형식 오류');
    const byId = new Map(data.areas.map(a => [a.id, a]));
    const known = AREAS.map(def => {
      const a = byId.get(def.id) || {};
      return {
        ...a,
        id: def.id,
        label: def.label,
        final_goal: typeof a.final_goal === 'string' ? a.final_goal : '',
        goals: (Array.isArray(a.goals) ? a.goals : []).filter(g => g && g.id && PERIODS[g.period] && DATE.test(g.set_date)),
        logs: (Array.isArray(a.logs) ? a.logs : []).filter(l => l && l.id && DATE.test(l.date)).map(l => ({ ...l, kind: kindOf(l.kind) }))
      };
    });
    const extra = data.areas.filter(a => !AREAS.some(def => def.id === a.id));
    return { ...data, version: 1, areas: known.concat(extra) };
  }

  // 수립순: 수립 날짜가 빠른 것부터, 같은 날이면 먼저 적은 것부터.
  function goalsInOrder(area) {
    return area.goals.map((g, i) => ({ g, i }))
      .sort((x, y) => x.g.set_date.localeCompare(y.g.set_date) || x.i - y.i).map(x => x.g);
  }
  // 기록: 최신 날짜가 위로, 같은 날이면 나중에 적은 것이 위로.
  function logsNewestFirst(area) {
    return area.logs.map((l, i) => ({ l, i }))
      .sort((x, y) => y.l.date.localeCompare(x.l.date) || y.i - x.i).map(x => x.l);
  }
  // 진행 중이면 "목표" 목록, 완료·중단이면 "기록"으로 옮겨 간다. 메모(note)는 목표에 붙어 같이 다닌다.
  const isActive = g => g.status === 'active';
  function activeGoals(area) { return goalsInOrder(area).filter(isActive); }
  // 기록: 끝난 날짜가 최근인 것이 위로(날짜 없이 끝난 옛 목표는 수립 날짜로), 같은 날이면 나중 것이 위로.
  function endedGoals(area) {
    return area.goals.map((g, i) => ({ g, i, d: g.ended_date || g.set_date })).filter(x => !isActive(x.g))
      .sort((x, y) => y.d.localeCompare(x.d) || y.i - x.i).map(x => x.g);
  }
  // 홈 카드: 그 분야에서 가장 최근에 세운 진행 중 목표 1개(없으면 null).
  function latestGoal(area) {
    const list = activeGoals(area);
    return list.length ? list[list.length - 1] : null;
  }

  // 홈 카드: 대표로 고른 진행 중 목표. 안 골랐거나 기록으로 갔거나 없어졌으면 가장 최근 목표.
  function featuredGoal(area) { return area.goals.find(g => g.id === area.featured_goal_id && isActive(g)) || null; }
  function homeGoal(area) { return featuredGoal(area) || latestGoal(area); }

  function newId(prefix) {
    return prefix + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }
  // ── 바뀐 것 한 건(op). 저장할 때 전체를 덮어쓰지 않고 op만 보내 최신본에 얹는다(화면·서버 같이 씀). ──
  const ID = /^[a-z]_[a-z0-9]{1,40}$/;
  const text = (v, max, name) => {
    const s = String(v ?? '').trim();
    if (s.length > max) throw new Error(`${name}이(가) 너무 길어요`);
    return s;
  };
  const makeOp = (type, area, rest) => ({ opId: newId('o'), type, area, ...rest });

  function opGoal(area, { period, title, set_date, note = '' }) {
    return makeOp('addGoal', area, { goal: { id: newId('g'), period, title, set_date, status: 'active', note } });
  }
  function opLog(area, { date, title, body = '', kind = 'diary', goal_id = null }) {
    return makeOp('addLog', area, { log: { id: newId('l'), date, title, body, kind: kindOf(kind), goal_id } });
  }
  // prev: 고치기 시작할 때 보이던 글. 그 사이 다른 기기에서 바뀌었으면 덮어쓰지 않는다.
  const opFinal = (area, value, prev) => makeOp('setFinalGoal', area, { text: String(value || '').trim(), prev: String(prev || '') });
  // 완료·중단: 끝난 날짜와 메모를 같이 저장(기록으로 옮겨 감). 진행 중: 목표 목록으로 돌아감.
  // prevNote: 창을 열 때 보이던 메모(그 사이 다른 기기에서 바뀌었으면 덮어쓰지 않는다).
  const opStatus = (area, id, status, extra) => makeOp('setStatus', area, { id, status,
    ...(extra ? { date: extra.date, note: String(extra.note ?? '').trim(), prev_note: String(extra.prevNote ?? '') } : {}) });

  // prev: 고치기 시작할 때 보이던 값(다른 기기에서 먼저 바뀌었으면 덮어쓰지 않는다).
  const EXTRA = { milestone: '중간 행동지표', fallback: '바꿀 방법' };
  const pick = g => ({ period: g.period, title: g.title, set_date: g.set_date, note: String(g.note ?? ''),
    milestone: String(g.milestone ?? ''), fallback: String(g.fallback ?? '') });
  const opEdit = (area, id, fields, prev) => makeOp('updateGoal', area, { id, goal: pick({ ...fields, title: String(fields.title || '').trim(), note: String(fields.note ?? '').trim(),
    milestone: String(fields.milestone ?? '').trim(), fallback: String(fields.fallback ?? '').trim() }), prev: pick(prev) });
  const opDelete = (area, id) => makeOp('deleteGoal', area, { id });
  const opFeatured = (area, id) => makeOp('setFeatured', area, { id: id || '' });

  // 바꾼 게 있으면 true, 이미 반영돼 있으면 false, 잘못된 것은 오류. 다른 항목은 건드리지 않는다.
  function applyOp(data, op, today = koreaToday()) {
    if (op && ['setVirtueMark', 'setVirtueChecked', 'setVirtueDay'].includes(op.type)) return applyVirtueOp(data, op, today);
    if (op && ROUTINE_TYPES.includes(op.type)) return applyRoutineOp(data, op, today);
    if (!op || !AREAS.some(a => a.id === op.area)) throw new Error('분야를 찾을 수 없음');
    const area = find(data, op.area);
    if (op.type === 'addGoal') {
      const g = op.goal || {};
      if (!PERIODS[g.period]) throw new Error('기간을 고르세요');
      const title = text(g.title, 200, '목표');
      if (!title) throw new Error('목표를 적어 주세요');
      if (!DATE.test(g.set_date)) throw new Error('수립 날짜를 확인하세요');
      if (!ID.test(g.id) || !STATUS[g.status]) throw new Error('자료 형식 오류');
      if (area.goals.some(x => x && x.id === g.id)) return false;
      area.goals.push({ id: g.id, period: g.period, title, set_date: g.set_date, status: g.status, note: text(g.note, 1000, '비고') });
    } else if (op.type === 'addLog') {
      const l = op.log || {};
      if (!DATE.test(l.date)) throw new Error('날짜를 확인하세요');
      const title = text(l.title, 200, '제목');
      if (!title) throw new Error('제목을 적어 주세요');
      if (!ID.test(l.id)) throw new Error('자료 형식 오류');
      if (area.logs.some(x => x && x.id === l.id)) return false;
      area.logs.push({ id: l.id, date: l.date, title, body: text(l.body, 4000, '내용'), kind: kindOf(l.kind), goal_id: ID.test(l.goal_id) ? l.goal_id : null });
    } else if (op.type === 'setFinalGoal') {
      const next = text(op.text, 1000, '최종목표'), cur = area.final_goal || '';
      if (cur === next) return false;
      if (cur !== String(op.prev || '')) throw new Error('다른 곳에서 먼저 고쳐서 덮어쓰지 않았어요');
      area.final_goal = next;
    } else if (op.type === 'setStatus') {
      if (!STATUS[op.status]) throw new Error('상태 오류');
      const goal = area.goals.find(g => g && g.id === op.id);
      if (!goal) throw new Error('목표를 찾을 수 없음');
      const ended = op.status !== 'active';
      if (ended && op.date !== undefined && !DATE.test(op.date)) throw new Error('끝난 날짜를 확인하세요');
      // 메모는 창을 연 뒤 다른 곳에서 바뀌지 않았을 때만 바꾼다(옛 화면은 메모를 보내지 않음).
      const note = op.note === undefined ? undefined : text(op.note, 1000, '메모');
      if (note !== undefined && note !== (goal.note || '') && (goal.note || '') !== String(op.prev_note ?? '')) throw new Error('메모를 다른 곳에서 먼저 고쳐서 덮어쓰지 않았어요');
      const date = ended ? (op.date !== undefined ? op.date : goal.ended_date) : undefined;
      if (goal.status === op.status && goal.ended_date === date && (note === undefined || note === (goal.note || ''))) return false;
      goal.status = op.status;
      if (date) goal.ended_date = date; else delete goal.ended_date;
      if (note !== undefined) goal.note = note;
    } else if (op.type === 'updateGoal') {
      const next = op.goal || {}, prev = op.prev || {};
      if (!PERIODS[next.period]) throw new Error('기간을 고르세요');
      const title = text(next.title, 200, '목표');
      if (!title) throw new Error('목표를 적어 주세요');
      if (!DATE.test(next.set_date)) throw new Error('수립 날짜를 확인하세요');
      const goal = area.goals.find(g => g && g.id === op.id);
      if (!goal) throw new Error('목표를 찾을 수 없음');
      // 메모는 새 화면만 보낸다. 옛 화면이 보낸 수정은 메모를 건드리지 않는다.
      const withNote = next.note !== undefined, note = withNote ? text(next.note, 1000, '메모') : (goal.note || '');
      // 새 칸도 보낸 화면의 것만 바꾼다. 창을 연 뒤 다른 곳에서 바뀌었으면 덮어쓰지 않는다.
      const extra = {};
      for (const [k, name] of Object.entries(EXTRA)) {
        if (next[k] === undefined) continue;
        const value = text(next[k], 1000, name), cur = goal[k] || '';
        if (value === cur) continue;
        if (prev[k] !== undefined && value === prev[k]) continue; // 이 화면에서는 안 고친 칸
        if (prev[k] !== undefined && cur !== prev[k]) throw new Error('다른 곳에서 먼저 고쳐서 덮어쓰지 않았어요');
        extra[k] = value;
      }
      if (goal.period === next.period && goal.title === title && goal.set_date === next.set_date && (goal.note || '') === note && !Object.keys(extra).length) return false;
      if (goal.period !== prev.period || goal.title !== prev.title || goal.set_date !== prev.set_date ||
          (withNote && prev.note !== undefined && (goal.note || '') !== prev.note && (goal.note || '') !== note)) throw new Error('다른 곳에서 먼저 고쳐서 덮어쓰지 않았어요');
      Object.assign(goal, { period: next.period, title, set_date: next.set_date });
      if (withNote) goal.note = note;
      for (const [k, value] of Object.entries(extra)) { if (value) goal[k] = value; else delete goal[k]; }
    } else if (op.type === 'deleteGoal') {
      const i = area.goals.findIndex(g => g && g.id === op.id);
      if (i < 0) return false;
      area.goals.splice(i, 1);
      for (const l of area.logs) if (l && l.goal_id === op.id) l.goal_id = null;
      if (area.featured_goal_id === op.id) delete area.featured_goal_id;
    } else if (op.type === 'setFeatured') {
      if (op.id && !area.goals.some(g => g && g.id === op.id)) throw new Error('목표를 찾을 수 없음');
      if ((area.featured_goal_id || '') === (op.id || '')) return false;
      if (op.id) area.featured_goal_id = op.id; else delete area.featured_goal_id;
    } else throw new Error('알 수 없는 변경');
    touch(data);
    return true;
  }
  const run = (data, op) => { applyOp(data, op); return data; };
  function addGoal(data, areaId, fields) { return run(data, opGoal(areaId, fields)); }
  function addLog(data, areaId, fields) { return run(data, opLog(areaId, fields)); }
  function setFinalGoal(data, areaId, value) { return run(data, opFinal(areaId, value, find(data, areaId).final_goal)); }
  function setStatus(data, areaId, goalId, status) { return run(data, opStatus(areaId, goalId, status)); }
  // 분야나 칸이 없으면 만든다. 형식이 다른 값이 들어 있으면 지우지 않고 오류.
  function find(data, areaId) {
    let area = data.areas.find(a => a && a.id === areaId);
    if (!area) {
      const def = AREAS.find(a => a.id === areaId);
      if (!def) throw new Error('분야를 찾을 수 없음');
      area = { id: def.id, label: def.label, final_goal: '', goals: [], logs: [] };
      data.areas.push(area);
    }
    for (const key of ['goals', 'logs']) {
      if (area[key] === undefined) area[key] = [];
      if (!Array.isArray(area[key])) throw new Error('자료 형식 오류');
    }
    return area;
  }
  function touch(data) { data.updated_at = new Date().toISOString(); return data; }

  function monthLabel(date) { const [y, m] = date.split('-'); return `${y}년 ${Number(m)}월`; }

  const api = { AFFIRMATION, KEEPS, DEFAULT_DECLARATION, DAILY_START, WEEK_QUESTIONS, declaration, dailyDay, weekCheck, opDeclaration, opDailyDay, opWeekCheck, VIRTUES, VIRTUE_START, addDays, mondayOf, virtueWeek, virtueDay, opVirtueMark, opVirtueChecked, opVirtueDay, AREAS, PERIODS, STATUS, KINDS, emptyData, normalize, goalsInOrder, activeGoals, endedGoals, logsNewestFirst, latestGoal, featuredGoal, homeGoal, opEdit, opDelete, opFeatured, addGoal, addLog, setFinalGoal, setStatus, opGoal, opLog, opFinal, opStatus, applyOp, monthLabel };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.GoalsCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
