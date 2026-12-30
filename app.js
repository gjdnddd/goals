// 6대 목표 일기 — 화면. 사진 기능 없음. HQ 달성 횟수 줄은 2단계(아직 없음).
(function () {
  const Core = window.GoalsCore, Store = window.GoalsStore, Mirror = window.GoalsMirror;
  const HOME = { id: 'main', label: '홈', color: '#4a4f8f' };
  const VIRTUE = { id: 'virtues', label: '13덕목', color: '#3a3f7c' };
  const TODAY = { id: 'today', label: '오늘', color: '#8a6626' };
  const isTab = id => id === 'main' || id === 'virtues' || id === 'today' || Core.AREAS.some(a => a.id === id);
  let weekStart = '', openVirtue = 0;
  // 오늘 탭: 보고 있는 날짜, 저장 전 적던 글(체크를 눌러 화면이 다시 그려져도 남게).
  let dayDate = '', declPrev = '';
  const drafts = {}, weekDrafts = {};
  const $ = id => document.getElementById(id);
  let data = Core.emptyData(), tab = 'main', notice = '';
  let sheetKind = 'goal', editing = null, finishing = null, finalPrev = '', link = Store.getKey() ? 'wait' : 'nokey';

  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const today = () => { const d = new Date(Date.now() - new Date().getTimezoneOffset() * 60000); return d.toISOString().slice(0, 10); };
  const def = id => Core.AREAS.find(a => a.id === id);
  const area = id => data.areas.find(a => a.id === id);

  function renderTabs() {
    $('tabs').innerHTML = [HOME, TODAY, VIRTUE].concat(Core.AREAS).map(a => {
      const on = a.id === tab;
      return `<button type="button" data-tab="${a.id}" ${on ? 'aria-current="page"' : ''} style="${on ? `background:${a.color};border-color:${a.color}` : ''}">${esc(a.label)}</button>`;
    }).join('');
  }

  // ── 위쪽 탭 줄 넘기기(PC): 화살표 · 마우스 끌기 · 키보드 좌우. 폰 터치는 브라우저 그대로. ──
  const nav = $('tabs');
  function navArrows() {
    const over = nav.scrollWidth > nav.parentElement.clientWidth + 1;
    nav.classList.toggle('over', over);
    $('nav-prev').hidden = $('nav-next').hidden = !over;
    $('nav-prev').disabled = nav.scrollLeft <= 1;
    $('nav-next').disabled = nav.scrollLeft >= nav.scrollWidth - nav.clientWidth - 1;
  }
  // 고른 탭이 가려져 있으면 보이는 곳까지 옮긴다.
  function showTab() {
    navArrows();
    const on = nav.querySelector('[aria-current]');
    if (!on) return;
    const box = nav.getBoundingClientRect(), r = on.getBoundingClientRect();
    if (r.left < box.left) nav.scrollLeft -= box.left - r.left + 16;
    else if (r.right > box.right) nav.scrollLeft += r.right - box.right + 16;
    navArrows();
  }
  for (const [id, dir] of [['nav-prev', -1], ['nav-next', 1]])
    $(id).addEventListener('click', () => nav.scrollBy({ left: dir * nav.clientWidth * 0.7, behavior: 'smooth' }));
  nav.addEventListener('scroll', navArrows);
  window.addEventListener('resize', navArrows);
  if (document.fonts) document.fonts.ready.then(showTab);
  let drag = null, dragged = false;
  nav.addEventListener('pointerdown', e => {
    dragged = false;
    if (e.pointerType === 'mouse' && e.button === 0) drag = { x: e.clientX, left: nav.scrollLeft };
  });
  window.addEventListener('pointermove', e => {
    if (!drag) return;
    const dx = e.clientX - drag.x;
    if (Math.abs(dx) > 5) { dragged = true; nav.classList.add('drag'); }
    if (dragged) nav.scrollLeft = drag.left - dx;
  });
  for (const type of ['pointerup', 'pointercancel']) window.addEventListener(type, () => { drag = null; nav.classList.remove('drag'); });
  // 끌고 놓을 때 생기는 클릭은 탭 선택으로 치지 않는다.
  nav.addEventListener('click', e => { if (dragged) { e.stopPropagation(); e.preventDefault(); dragged = false; } }, true);
  document.addEventListener('keydown', e => {
    if ((e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    if ($('sheet').open || e.target.closest('input, textarea, select')) return;
    const ids = [...nav.querySelectorAll('[data-tab]')].map(b => b.dataset.tab);
    const next = ids[ids.indexOf(tab) + (e.key === 'ArrowRight' ? 1 : -1)];
    if (next) { e.preventDefault(); go(next); }
  });

  function renderHome() {
    const cards = Core.AREAS.map(d => {
      const a = area(d.id), g = Core.homeGoal(a), star = !!Core.featuredGoal(a);
      return `<button type="button" class="card" data-tab="${d.id}">
        <span class="tag" style="background:${d.color}">${star ? '★ ' : ''}${esc(d.label)}</span>
        <span class="card-title ${g ? '' : 'empty'}">${g ? esc(g.title) : a.goals.length ? '진행 중 목표 없음' : '목표 미수립'}</span>
        <span class="card-meta">${g ? `${Core.PERIODS[g.period]} · ${Core.monthLabel(g.set_date)} 수립` : '+ 버튼으로 첫 목표 적기'}</span>
      </button>`;
    }).join('');
    const now = today(), day = Core.dailyDay(data, now);
    const readBtn = (k, label) => { const on = !!(day && day[k]);
      return `<button type="button" class="read ${on ? 'done' : ''}" data-daily="${k}" data-date="${now}" aria-pressed="${on}">${on ? '✓' : '☐'} ${label}</button>`; };
    const decl = `<section class="decl" aria-label="나의 선언문">
        <span class="decl-lab">나의 선언문<button type="button" class="link" data-action="decl">고치기</button></span>
        <p>${esc(Core.declaration(data))}</p>
        <span class="reads">${readBtn('read', '아침에 읽음')}${readBtn('readNight', '밤에 읽음')}</span>
      </section>`;
    return `${decl}<p class="hint">★는 대표로 고른 목표, 나머지는 가장 최근에 세운 진행 중 목표예요. 누르면 그 분야로 가요.</p><div class="grid">${cards}</div>`;
  }

  function renderArea(id) {
    const d = def(id), a = area(id);
    const goals = Core.activeGoals(a), ended = Core.endedGoals(a), logs = Core.logsNewestFirst(a);
    const memo = g => g.note ? `<span class="memo">${esc(g.note)}</span>` : '';
    const plan = g => [['중간 행동지표', g.milestone], ['안 되면 이렇게 바꾼다', g.fallback]]
      .map(([k, v]) => v ? `<span class="memo"><b>${k}</b> ${esc(v)}</span>` : '').join('');
    const final = `<section class="final" aria-label="최종목표" style="border-color:${d.color}">
      <span class="label" style="color:${d.color}">최종목표<button type="button" class="link" data-action="final">${a.final_goal ? '고치기' : '적기'}</button></span>
      ${a.final_goal ? `<p>${esc(a.final_goal)}</p>` : '<p class="empty">아직 적지 않았어요.</p>'}
    </section>`;
    const goalList = goals.length ? `<ol>${goals.map(g => `<li class="goal">
        <span class="chip" style="background:${d.soft}">${Core.PERIODS[g.period]}</span>
        <div class="goal-body">
          <span class="goal-title">${esc(g.title)}</span>
          ${memo(g)}
          ${plan(g)}
          <span class="goal-meta">${Core.monthLabel(g.set_date)} 수립</span>
          <span class="goal-actions">
            <button type="button" class="link" data-action="feature" data-id="${esc(g.id)}" aria-pressed="${g.id === a.featured_goal_id}">${g.id === a.featured_goal_id ? '★ 대표' : '☆ 대표로'}</button>
            <button type="button" class="link" data-action="edit" data-id="${esc(g.id)}">수정</button>
            <button type="button" class="link danger" data-action="delete" data-id="${esc(g.id)}">삭제</button>
          </span>
        </div>
        <select aria-label="${esc(g.title)} 상태" data-goal="${esc(g.id)}">${Object.entries(Core.STATUS).map(([k, v]) => `<option value="${k}" ${k === g.status ? 'selected' : ''}>${v}</option>`).join('')}</select>
      </li>`).join('')}</ol>`
      : `<p class="empty-box">${a.goals.length ? '진행 중인 목표가 없어요. 끝난 목표는 아래 기록에 있어요.' : '아직 세운 목표가 없어요. 아래 + 버튼으로 첫 목표를 적어 보세요.'}</p>`;
    // 기록: 완료·중단으로 옮겨 온 목표. (예전에 직접 쓴 기록이 있으면 그 아래에 그대로 보여 준다.)
    const endedList = ended.map(g => {
      const [, m, day] = (g.ended_date || g.set_date).split('-'), done = g.status === 'done';
      return `<article class="ended ${done ? 'done' : 'dropped'}">
        <div class="date-row"><span class="day" style="border-color:${d.soft}">${Number(day)}</span><span class="mon">${Number(m)}월${g.ended_date ? '' : ' 수립'}</span><span class="review-tag">${done ? '✓ 완료' : '중단'}</span></div>
        <h3>${esc(g.title)}</h3>${g.note ? `<p>${esc(g.note)}</p>` : ''}
        <span class="goal-meta">${Core.PERIODS[g.period]} · ${Core.monthLabel(g.set_date)} 수립</span>
        <span class="goal-actions">
          <button type="button" class="link" data-action="restore" data-id="${esc(g.id)}">진행 중으로 되돌리기</button>
          <button type="button" class="link" data-action="edit" data-id="${esc(g.id)}">수정</button>
          <button type="button" class="link danger" data-action="delete" data-id="${esc(g.id)}">삭제</button>
        </span>
      </article>`;
    }).join('');
    const logList = logs.map(l => {
      const [, m, day] = l.date.split('-');
      const review = l.kind !== 'diary';
      return `<article class="${review ? 'review' : ''}">
        <div class="date-row"><span class="day" style="border-color:${d.soft}">${Number(day)}</span><span class="mon">${Number(m)}월</span>${review ? `<span class="review-tag">${Core.KINDS[l.kind]}</span>` : ''}</div>
        <h3>${esc(l.title)}</h3>${l.body ? `<p>${esc(l.body)}</p>` : ''}
      </article>`;
    }).join('');
    const records = endedList + logList || '<p class="hint">아직 기록이 없어요. 목표를 완료나 중단으로 바꾸면 여기로 옮겨 와요.</p>';
    return `${final}<h2>목표 · 세운 순서</h2>${goalList}<h2>기록</h2>${records}`;
  }

  // 13덕목: 프랭클린 수첩처럼 13줄 × 월~일. 어긴 칸에 점, 맨 아래 '점검' 줄 ✓.
  function renderVirtues() {
    const now = today(), started = now >= Core.VIRTUE_START;
    const current = Core.mondayOf(started ? now : Core.VIRTUE_START);
    if (!weekStart || weekStart > current) weekStart = current;
    const days = Array.from({ length: 7 }, (_, i) => Core.addDays(weekStart, i));
    const info = Core.virtueWeek(weekStart), focus = info.virtue;
    const md = d => `${Number(d.slice(5, 7))}월 ${Number(d.slice(8))}일`;
    const open = d => d >= Core.VIRTUE_START && d <= now;
    const records = days.map(d => Core.virtueDay(data, d));
    const head = days.map((d, i) => `<th scope="col" class="${d === now ? 'today' : ''}">${'월화수목금토일'[i]}<small>${Number(d.slice(8))}</small></th>`).join('');
    const rows = Core.VIRTUES.map(v => `<tr class="${v.no === focus.no ? 'focus' : ''}">
      <th scope="row"><button type="button" data-virtue="${v.no}">${v.name}</button></th>${days.map((d, i) => {
        const on = !!records[i] && records[i].marks.includes(v.no);
        return `<td><button type="button" data-mark="${v.no}" data-date="${d}" aria-pressed="${on}" aria-label="${md(d)} ${v.name}" ${open(d) ? '' : 'disabled'}>${on ? '<i></i>' : ''}</button></td>`;
      }).join('')}</tr>`).join('');
    const checks = days.map((d, i) => `<td><button type="button" data-check="${d}" aria-pressed="${!!records[i]}" aria-label="${md(d)} 점검 표시" ${open(d) ? '' : 'disabled'}>${records[i] ? '✓' : ''}</button></td>`).join('');
    const picked = openVirtue ? Core.VIRTUES[openVirtue - 1] : null;
    const notes = days.map((d, i) => records[i] && records[i].note ? `<p><b>${md(d)}</b> ${esc(records[i].note)}</p>` : '').join('');
    return `<section class="focus-card" aria-label="이번 주 덕목">
        <span>${!started ? '1월 4일부터 시작' : weekStart === current ? '이번 주 덕목' : '지난 주 덕목'} · ${info.round > 1 ? info.round + '바퀴 ' : ''}${info.week}/13주</span>
        <strong>${focus.name}</strong>
        <p>${focus.motto}</p>
      </section>
      <div class="week-nav">
        <button type="button" class="link" data-week="-7" ${weekStart > Core.VIRTUE_START ? '' : 'disabled'}>‹ 지난주</button>
        <b>${md(days[0])} ~ ${md(days[6])}</b>
        <button type="button" class="link" data-week="7" ${weekStart < current ? '' : 'disabled'}>다음 주 ›</button>
      </div>
      <div class="book"><table>
        <thead><tr><td></td>${head}</tr></thead>
        <tbody>${rows}</tbody>
        <tfoot><tr><th scope="row">점검</th>${checks}</tr></tfoot>
      </table></div>
      ${picked ? `<p class="motto"><b>${picked.name}</b> ${picked.motto}</p>` : ''}
      <p class="hint center">어긴 칸을 누르면 점이 찍혀요. 다 지킨 날은 ‘점검’ 칸만 눌러요.</p>
      ${notes ? `<div class="notes">${notes}</div>` : ''}`;
  }

  // 오늘 3분: 아침(선언문·작은 행동·떠올리기) · 저녁(한 일·잘한 일 3가지·13덕목) · 주 1회 질문 5개.
  function renderToday() {
    const now = today();
    if (!dayDate || dayDate > now || dayDate < Core.DAILY_START) dayDate = now < Core.DAILY_START ? Core.DAILY_START : now;
    const d = dayDate, rec = Core.dailyDay(data, d) || { read: false, readNight: false, affirm: false, action: '', pictured: false, done: '', wins: [], kept: [] };
    const dr = drafts[d] || {};
    const val = k => (dr[k] !== undefined ? dr[k] : rec[k]);
    const win = i => (dr.wins && dr.wins[i] !== undefined ? dr.wins[i] : rec.wins[i] || '');
    const ck = (k, label) => `<button type="button" class="step" data-daily="${k}" data-date="${d}" aria-pressed="${rec[k]}"><span class="ck ${rec[k] ? 'on' : ''}">${rec[k] ? '✓' : ''}</span><span>${label}</span></button>`;
    const md = x => `${Number(x.slice(5, 7))}월 ${Number(x.slice(8))}일 (${'일월화수목금토'[new Date(x + 'T00:00:00Z').getUTCDay()]})`;
    let virtue;
    if (d >= Core.VIRTUE_START) {
      const v = Core.virtueDay(data, d), focus = Core.virtueWeek(d).virtue;
      virtue = `<div class="box"><div class="t">13덕목 · 어긴 것만 점 <small>이번 주 중점: ${focus.name}</small></div>
        <div class="vrow">${Core.VIRTUES.map(x => { const on = !!v && v.marks.includes(x.no);
          return `<button type="button" class="${x.no === focus.no ? 'focus' : ''}" data-mark="${x.no}" data-date="${d}" aria-pressed="${on}" aria-label="${x.name}">${x.name}${on ? '<i></i>' : ''}</button>`; }).join('')}</div>
        <button type="button" class="step" data-check="${d}" aria-pressed="${!!v}"><span class="ck ${v ? 'on' : ''}">${v ? '✓' : ''}</span><span>오늘 13덕목 점검함 (다 지켰으면 이것만)</span></button>
        <p class="hint">13덕목 탭과 같은 기록이에요.</p></div>`;
    } else virtue = `<p class="hint">13덕목 점검은 2027년 1월 4일부터 여기에도 나와요.</p>`;
    const keeps = Core.KEEPS.map((label, i) => { const on = rec.kept.includes(i + 1);
      return `<button type="button" class="step" data-keep="${i + 1}" data-date="${d}" aria-pressed="${on}"><span class="ck ${on ? 'on' : ''}">${on ? '✓' : ''}</span><span>${label}</span></button>`; }).join('');
    const monday = Core.mondayOf(d), wk = Array.from({ length: 7 }, (_, i) => Core.addDays(monday, i));
    const reads = wk.filter(x => (Core.dailyDay(data, x) || {}).read).length, nights = wk.filter(x => (Core.dailyDay(data, x) || {}).readNight).length, dones = wk.filter(x => (Core.dailyDay(data, x) || {}).done).length;
    const saved = (Core.weekCheck(data, monday) || { answers: ['', '', '', '', ''] }).answers, wd = weekDrafts[monday] || [];
    const questions = Core.WEEK_QUESTIONS.map((q, i) => `<label class="q"><b>${i + 1}.</b> ${q}
        <input class="tf" data-wdraft="${i}" data-week="${monday}" maxlength="500" value="${esc(wd[i] !== undefined ? wd[i] : saved[i])}" placeholder="안 적어도 돼요"></label>`).join('');
    return `<div class="week-nav">
        <button type="button" class="link" data-day="-1" ${d > Core.DAILY_START ? '' : 'disabled'}>‹ 전날</button>
        <b>${md(d)}${d === now ? ' · 오늘' : ''}</b>
        <button type="button" class="link" data-day="1" ${d < now ? '' : 'disabled'}>다음 날 ›</button>
      </div>
      <section class="decl small" aria-label="나의 선언문"><span class="decl-lab">나의 선언문</span><p>${esc(Core.declaration(data))}</p></section>
      <div class="box"><div class="t">☀ 아침 <small>기상 직후 1분</small></div>
        ${ck('read', '선언문을 소리 내어 읽었다')}
        ${ck('affirm', `자기암시를 낭독했다<small class="say">“${Core.AFFIRMATION}”</small>`)}
        <label class="q">오늘의 가장 작은 행동 1개 <small>(5초 안에 시작)</small>
          <input class="tf" data-draft="action" data-date="${d}" maxlength="200" value="${esc(val('action'))}" placeholder="예: 50분 집중 1번 + 책 20쪽"></label>
        ${ck('pictured', '그 행동을 하는 장면을 짧게 떠올렸다')}
      </div>
      <div class="box"><div class="t">🌙 저녁 <small>7시 반 · 듀엣과 함께</small></div>
        <span class="q"><span>오늘 지켰나 <small>${rec.kept.length}/${Core.KEEPS.length}</small></span></span>
        <div class="keeps">${keeps}</div>
        <label class="q">한 일 (실행 증거)
          <textarea class="tf" data-draft="done" data-date="${d}" maxlength="1000" placeholder="오늘 실제로 한 것">${esc(val('done'))}</textarea></label>
        <span class="q">오늘 잘한 일 3가지</span>
        ${[0, 1, 2].map(i => `<span class="num"><span>${i + 1}</span><input class="tf" data-draft="win" data-i="${i}" data-date="${d}" maxlength="200" value="${esc(win(i))}" aria-label="잘한 일 ${i + 1}"></span>`).join('')}
        <button type="button" class="btn" data-save="day" data-date="${d}">오늘 기록 저장</button>
      </div>
      <div class="box"><div class="t">🛏 밤 <small>잠들기 직전</small></div>
        ${ck('readNight', '선언문을 소리 내어 한 번 더 읽었다')}
      </div>
      ${virtue}
      <h2>이번 주 점검 <small class="sub">${Number(monday.slice(5, 7))}/${Number(monday.slice(8))} ~ · 선언문 아침 ${reads}/7 · 밤 ${nights}/7 · 실행 증거 ${dones}/7</small></h2>
      <div class="box">${questions}
        <button type="button" class="btn" data-save="week" data-week="${monday}">주간 점검 저장</button>
      </div>`;
  }

  function linkText() {
    const n = Store.pending(), wait = n ? ` · 보낼 것 ${n}건` : '';
    if (link === 'nokey') return '이 기기에만 저장 중' + wait;
    if (link === 'badkey') return '접속 키가 맞지 않아요' + wait;
    if (link === 'offline') return '서버에 연결하지 못했어요' + wait;
    if (link === 'wait') return '확인하는 중…';
    return '저장소와 맞춰짐' + wait;
  }

  function render() {
    renderTabs();
    navArrows();
    const home = tab === 'main', virtue = tab === 'virtues', daily = tab === 'today';
    $('head-kicker').textContent = virtue ? '2027 · 13덕목' : daily ? '나폴레온 힐 · 하루 3분' : '2026 · 6대 목표';
    $('head-title').textContent = home ? '나의 목표 일기' : virtue ? '하루 점검' : daily ? '오늘 3분' : def(tab).label;
    $('head-sub').textContent = home ? '여섯 분야의 지금 목표를 한눈에' : virtue ? '한 주에 한 덕목, 매일 열셋을 돌아봐요' : daily ? '아침 1분, 저녁 2분, 주 1회 점검' : '최종목표 아래로 세운 목표와 기록이 쌓여요';
    $('fab').hidden = virtue || daily;
    $('main').innerHTML = (home ? renderHome() : virtue ? renderVirtues() : daily ? renderToday() : renderArea(tab)) + (notice ? `<p class="status" role="alert">${esc(notice)}</p>` : '') +
      `<p class="status">${esc(linkText())} <button type="button" class="link" data-action="connect">연결 설정</button></p>`;
  }

  function go(id) {
    tab = isTab(id) ? id : 'main';
    weekStart = ''; openVirtue = 0; dayDate = '';
    if (location.hash.slice(1) !== tab) history.replaceState(null, '', tab === 'main' ? location.pathname : '#' + tab);
    render(); showTab(); window.scrollTo(0, 0);
  }
  const fromHash = location.hash.slice(1);
  if (isTab(fromHash)) tab = fromHash;

  async function doSync() {
    const r = await Store.sync();
    link = r.state;
    if (r.data) data = r.data;
    // 반영 못 한 글은 사라지지 않게 화면에 남겨 보여 준다.
    if (r.rejected.length) notice = r.rejected.map(x => {
      const o = x.op || {}, lost = (o.goal && o.goal.title) || (o.log && o.log.title) || o.text || o.date || '';
      return `반영 안 됨: ${x.reason}${lost ? ` — "${lost}"` : ''}`;
    }).join('\n');
    render();
    // 위젯용 복사본: 서버 최신본을 받았거나, 접속 키 없이 이 기기에만 저장할 때 올린다.
    if (r.state === 'ok' || r.state === 'nokey') Mirror.push(data, today(), r.state === 'nokey').then(showWidget);
    return r;
  }

  function showWidget() {
    const s = Mirror.state(), id = Mirror.id();
    $('w-id').value = id;
    $('w-state').textContent = s === 'notoken' ? '위젯 연결: GitHub 토큰을 넣고 저장하세요. 접속 키는 없어도 돼요.'
      : s === 'badtoken' ? '위젯 연결: 토큰이 맞지 않거나 gist 권한이 없어요.'
      : s === 'fail' ? '위젯 연결: 기스트에 올리지 못했어요.'
      : id ? '위젯에 아래 기스트 ID를 한 번 입력하세요.' : '저장하면 기스트 ID가 여기에 나와요.';
  }

  function commit(makeOp) {
    const before = JSON.stringify(data);
    try {
      const op = makeOp();
      Core.applyOp(data, op);
      Store.save(op, data);
    } catch (e) {
      data = JSON.parse(before);
      $('sheet-err').textContent = e.message || '저장하지 못했어요';
      if (tab === 'virtues' || tab === 'today' || tab === 'main') notice = e.message || '저장하지 못했어요';
      render();
      return false;
    }
    notice = '';
    render();
    doSync();
    return true;
  }

  // ── 쓰기 창 ──
  function setKind(kind) {
    sheetKind = kind;
    $('area-field').hidden = kind !== 'goal';
    $('connect-fields').hidden = kind !== 'connect';
    $('goal-fields').hidden = kind !== 'goal' && kind !== 'edit';
    $('plan-fields').hidden = kind !== 'edit';
    $('finish-fields').hidden = kind !== 'finish';
    $('final-fields').hidden = kind !== 'final';
    $('decl-fields').hidden = kind !== 'decl';
    $('sheet-title').textContent = kind === 'decl' ? '나의 선언문' : kind === 'final' ? `${def(tab).label} 최종목표` : kind === 'connect' ? '연결 설정' : kind === 'edit' ? '목표 수정'
      : kind === 'finish' ? (finishing.status === 'done' ? '완료로' : '중단으로') + ' 기록에 옮기기' : '새 목표';
  }
  function openSheet(kind) {
    $('sheet-form').reset();
    $('sheet-err').textContent = '';
    $('f-area').value = def(tab) ? tab : Core.AREAS[0].id;
    $('f-set-date').value = today();
    if (kind === 'final') { finalPrev = area(tab).final_goal; $('f-final').value = finalPrev; }
    if (kind === 'connect') { $('f-key').value = Store.getKey(); showWidget(); }
    if (kind === 'decl') { declPrev = Core.declaration(data); $('f-decl').value = declPrev; }
    if (kind === 'edit') { $('f-period').value = editing.period; $('f-goal-title').value = editing.title; $('f-set-date').value = editing.set_date; $('f-goal-note').value = editing.note || ''; $('f-milestone').value = editing.milestone || ''; $('f-fallback').value = editing.fallback || ''; }
    if (kind === 'finish') { $('finish-goal').textContent = finishing.title; $('f-end-date').value = today(); $('f-end-note').value = finishing.prevNote; }
    setKind(kind);
    $('sheet').showModal();
  }

  $('f-area').innerHTML = Core.AREAS.map(a => `<option value="${a.id}">${a.label}</option>`).join('');
  $('f-period').innerHTML = Object.entries(Core.PERIODS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('');

  document.addEventListener('click', e => {
    const t = e.target.closest('[data-tab]');
    if (t) return go(t.dataset.tab);
    if (e.target.closest('[data-action="final"]')) return openSheet('final');
    if (e.target.closest('[data-action="connect"]')) return openSheet('connect');
    if (e.target.closest('[data-action="decl"]')) return openSheet('decl');
    const r = e.target.closest('button[data-daily], button[data-keep], button[data-day], button[data-save]');
    if (r) {
      const d = r.dataset;
      if (d.daily) return commit(() => Core.opDailyDay(d.date, { [d.daily]: r.getAttribute('aria-pressed') !== 'true' }));
      if (d.keep) return commit(() => Core.opDailyDay(d.date, { keep: { no: Number(d.keep), on: r.getAttribute('aria-pressed') !== 'true' } }));
      if (d.day) { dayDate = Core.addDays(dayDate, Number(d.day)); return render(); }
      if (d.save === 'day') {
        const dr = drafts[d.date] || {}, rec = Core.dailyDay(data, d.date) || { action: '', done: '', wins: [] };
        const wins = [0, 1, 2].map(i => (dr.wins && dr.wins[i] !== undefined ? dr.wins[i] : rec.wins[i] || ''));
        const fields = { action: dr.action !== undefined ? dr.action : rec.action, done: dr.done !== undefined ? dr.done : rec.done, wins };
        if (commit(() => Core.opDailyDay(d.date, fields))) { delete drafts[d.date]; notice = '오늘 기록을 저장했어요'; render(); }
        return;
      }
      if (d.save === 'week') {
        const saved = (Core.weekCheck(data, d.week) || { answers: ['', '', '', '', ''] }).answers, wd = weekDrafts[d.week] || [];
        const answers = saved.map((a, i) => (wd[i] !== undefined ? wd[i] : a));
        if (commit(() => Core.opWeekCheck(d.week, answers))) { delete weekDrafts[d.week]; notice = '주간 점검을 저장했어요'; render(); }
        return;
      }
    }
    const v = e.target.closest('button[data-mark], button[data-check], button[data-week], button[data-virtue]');
    if (v) {
      const d = v.dataset, on = v.getAttribute('aria-pressed') !== 'true';
      if (d.mark) return commit(() => Core.opVirtueMark(d.date, Number(d.mark), on));
      if (d.check) return commit(() => Core.opVirtueChecked(d.check, on));
      if (d.week) weekStart = Core.addDays(weekStart, Number(d.week));
      else openVirtue = openVirtue === Number(d.virtue) ? 0 : Number(d.virtue);
      return render();
    }
    const b = e.target.closest('button[data-id]');
    if (b) {
      const a = area(tab), g = a.goals.find(x => x.id === b.dataset.id);
      if (!g) return;
      if (b.dataset.action === 'feature') return commit(() => Core.opFeatured(tab, a.featured_goal_id === g.id ? '' : g.id));
      if (b.dataset.action === 'restore') return commit(() => Core.opStatus(tab, g.id, 'active'));
      if (b.dataset.action === 'edit') { editing = { ...g }; return openSheet('edit'); }
      if (b.dataset.action === 'delete' && window.confirm(`정말 지울까요?\n${g.title}`)) commit(() => Core.opDelete(tab, g.id));
    }
  });
  // 완료·중단을 고르면 끝난 날짜·메모 창을 연다(저장하면 기록으로 옮겨 감, 닫으면 그대로).
  document.addEventListener('change', e => {
    const s = e.target.closest('select[data-goal]');
    if (!s) return;
    const g = area(tab).goals.find(x => x.id === s.dataset.goal);
    if (!g) return;
    if (s.value === 'active') return commit(() => Core.opStatus(tab, g.id, 'active'));
    finishing = { id: g.id, title: g.title, status: s.value, prevNote: g.note || '' };
    openSheet('finish');
  });
  // 오늘 탭에서 적는 글은 저장 버튼을 누를 때까지 화면 메모리에 둔다.
  document.addEventListener('input', e => {
    const t = e.target;
    if (t.dataset.draft) {
      const dr = drafts[t.dataset.date] || (drafts[t.dataset.date] = {});
      if (t.dataset.draft === 'win') { if (!dr.wins) dr.wins = []; dr.wins[Number(t.dataset.i)] = t.value; } else dr[t.dataset.draft] = t.value;
    } else if (t.dataset.wdraft) {
      const wd = weekDrafts[t.dataset.week] || (weekDrafts[t.dataset.week] = []);
      wd[Number(t.dataset.wdraft)] = t.value;
    }
  });
  $('sheet').addEventListener('close', () => { if (sheetKind === 'finish') render(); });
  $('w-copy').addEventListener('click', () => { $('w-id').select(); navigator.clipboard.writeText($('w-id').value).then(() => { $('w-state').textContent = '복사했어요'; }); });
  $('fab').addEventListener('click', () => openSheet('goal'));
  $('sheet-cancel').addEventListener('click', () => $('sheet').close());
  $('sheet-form').addEventListener('submit', async e => {
    e.preventDefault();
    $('sheet-err').textContent = '';
    if (sheetKind === 'connect') {
      Store.setKey($('f-key').value.trim());
      Mirror.setToken($('f-token').value.trim());
      link = Store.getKey() ? 'wait' : 'nokey';
      const r = await doSync();
      if (r.state === 'badkey') $('sheet-err').textContent = '접속 키가 맞지 않아요';
      else $('sheet').close();
      return;
    }
    const areaId = $('f-area').value;
    const ok = commit(() => {
      if (sheetKind === 'edit') return Core.opEdit(tab, editing.id, { period: $('f-period').value, title: $('f-goal-title').value, set_date: $('f-set-date').value, note: $('f-goal-note').value, milestone: $('f-milestone').value, fallback: $('f-fallback').value }, editing);
      if (sheetKind === 'goal') return Core.opGoal(areaId, { period: $('f-period').value, title: $('f-goal-title').value, set_date: $('f-set-date').value, note: $('f-goal-note').value.trim() });
      if (sheetKind === 'decl') return Core.opDeclaration($('f-decl').value, declPrev);
      if (sheetKind === 'finish') return Core.opStatus(tab, finishing.id, finishing.status, { date: $('f-end-date').value, note: $('f-end-note').value, prevNote: finishing.prevNote });
      return Core.opFinal(tab, $('f-final').value, finalPrev);
    });
    if (ok) { $('sheet').close(); if (sheetKind === 'goal' && tab !== areaId) go(areaId); }
  });

  render();
  showTab();
  window.addEventListener('online', doSync);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') doSync(); });
  Store.load().then(r => {
    data = r.data;
    notice = r.error;
    render();
    doSync();
  });
})();
