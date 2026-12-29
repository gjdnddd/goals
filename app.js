// 6대 목표 일기 — 화면. 사진 기능 없음. HQ 달성 횟수 줄은 2단계(아직 없음).
(function () {
  const Core = window.GoalsCore, Store = window.GoalsStore;
  const HOME = { id: 'main', label: '홈', color: '#4a4f8f' };
  const VIRTUE = { id: 'virtues', label: '13덕목', color: '#3a3f7c' };
  const isTab = id => id === 'main' || id === 'virtues' || Core.AREAS.some(a => a.id === id);
  let weekStart = '', openVirtue = 0;
  const $ = id => document.getElementById(id);
  let data = Core.emptyData(), tab = 'main', notice = '';
  let sheetKind = 'goal', editing = null, finishing = null, finalPrev = '', link = Store.getKey() ? 'wait' : 'nokey';

  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const today = () => { const d = new Date(Date.now() - new Date().getTimezoneOffset() * 60000); return d.toISOString().slice(0, 10); };
  const def = id => Core.AREAS.find(a => a.id === id);
  const area = id => data.areas.find(a => a.id === id);

  function renderTabs() {
    $('tabs').innerHTML = [HOME, VIRTUE].concat(Core.AREAS).map(a => {
      const on = a.id === tab;
      return `<button type="button" data-tab="${a.id}" ${on ? 'aria-current="page"' : ''} style="${on ? `background:${a.color};border-color:${a.color}` : ''}">${esc(a.label)}</button>`;
    }).join('');
  }

  function renderHome() {
    const cards = Core.AREAS.map(d => {
      const a = area(d.id), g = Core.homeGoal(a), star = !!Core.featuredGoal(a);
      return `<button type="button" class="card" data-tab="${d.id}">
        <span class="tag" style="background:${d.color}">${star ? '★ ' : ''}${esc(d.label)}</span>
        <span class="card-title ${g ? '' : 'empty'}">${g ? esc(g.title) : a.goals.length ? '진행 중 목표 없음' : '목표 미수립'}</span>
        <span class="card-meta">${g ? `${Core.PERIODS[g.period]} · ${Core.monthLabel(g.set_date)} 수립` : '+ 버튼으로 첫 목표 적기'}</span>
      </button>`;
    }).join('');
    return `<p class="hint">★는 대표로 고른 목표, 나머지는 가장 최근에 세운 진행 중 목표예요. 누르면 그 분야로 가요.</p><div class="grid">${cards}</div>`;
  }

  function renderArea(id) {
    const d = def(id), a = area(id);
    const goals = Core.activeGoals(a), ended = Core.endedGoals(a), logs = Core.logsNewestFirst(a);
    const memo = g => g.note ? `<span class="memo">${esc(g.note)}</span>` : '';
    const final = `<section class="final" aria-label="최종목표" style="border-color:${d.color}">
      <span class="label" style="color:${d.color}">최종목표<button type="button" class="link" data-action="final">${a.final_goal ? '고치기' : '적기'}</button></span>
      ${a.final_goal ? `<p>${esc(a.final_goal)}</p>` : '<p class="empty">아직 적지 않았어요.</p>'}
    </section>`;
    const goalList = goals.length ? `<ol>${goals.map(g => `<li class="goal">
        <span class="chip" style="background:${d.soft}">${Core.PERIODS[g.period]}</span>
        <div class="goal-body">
          <span class="goal-title">${esc(g.title)}</span>
          ${memo(g)}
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
    const home = tab === 'main', virtue = tab === 'virtues';
    $('head-kicker').textContent = virtue ? '2027 · 13덕목' : '2026 · 6대 목표';
    $('head-title').textContent = home ? '나의 목표 일기' : virtue ? '하루 점검' : def(tab).label;
    $('head-sub').textContent = home ? '여섯 분야의 지금 목표를 한눈에' : virtue ? '한 주에 한 덕목, 매일 열셋을 돌아봐요' : '최종목표 아래로 세운 목표와 기록이 쌓여요';
    $('fab').hidden = virtue;
    $('main').innerHTML = (home ? renderHome() : virtue ? renderVirtues() : renderArea(tab)) + (notice ? `<p class="status" role="alert">${esc(notice)}</p>` : '') +
      `<p class="status">${esc(linkText())} <button type="button" class="link" data-action="connect">연결 설정</button></p>`;
  }

  function go(id) {
    tab = isTab(id) ? id : 'main';
    weekStart = ''; openVirtue = 0;
    if (location.hash.slice(1) !== tab) history.replaceState(null, '', tab === 'main' ? location.pathname : '#' + tab);
    render(); window.scrollTo(0, 0);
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
    return r;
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
      if (tab === 'virtues') notice = e.message || '저장하지 못했어요';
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
    $('finish-fields').hidden = kind !== 'finish';
    $('final-fields').hidden = kind !== 'final';
    $('sheet-title').textContent = kind === 'final' ? `${def(tab).label} 최종목표` : kind === 'connect' ? '연결 설정' : kind === 'edit' ? '목표 수정'
      : kind === 'finish' ? (finishing.status === 'done' ? '완료로' : '중단으로') + ' 기록에 옮기기' : '새 목표';
  }
  function openSheet(kind) {
    $('sheet-form').reset();
    $('sheet-err').textContent = '';
    $('f-area').value = def(tab) ? tab : Core.AREAS[0].id;
    $('f-set-date').value = today();
    if (kind === 'final') { finalPrev = area(tab).final_goal; $('f-final').value = finalPrev; }
    if (kind === 'connect') $('f-key').value = Store.getKey();
    if (kind === 'edit') { $('f-period').value = editing.period; $('f-goal-title').value = editing.title; $('f-set-date').value = editing.set_date; $('f-goal-note').value = editing.note || ''; }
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
  $('sheet').addEventListener('close', () => { if (sheetKind === 'finish') render(); });
  $('fab').addEventListener('click', () => openSheet('goal'));
  $('sheet-cancel').addEventListener('click', () => $('sheet').close());
  $('sheet-form').addEventListener('submit', async e => {
    e.preventDefault();
    $('sheet-err').textContent = '';
    if (sheetKind === 'connect') {
      Store.setKey($('f-key').value.trim());
      link = Store.getKey() ? 'wait' : 'nokey';
      const r = await doSync();
      if (r.state === 'badkey') $('sheet-err').textContent = '접속 키가 맞지 않아요';
      else $('sheet').close();
      return;
    }
    const areaId = $('f-area').value;
    const ok = commit(() => {
      if (sheetKind === 'edit') return Core.opEdit(tab, editing.id, { period: $('f-period').value, title: $('f-goal-title').value, set_date: $('f-set-date').value, note: $('f-goal-note').value }, editing);
      if (sheetKind === 'goal') return Core.opGoal(areaId, { period: $('f-period').value, title: $('f-goal-title').value, set_date: $('f-set-date').value, note: $('f-goal-note').value.trim() });
      if (sheetKind === 'finish') return Core.opStatus(tab, finishing.id, finishing.status, { date: $('f-end-date').value, note: $('f-end-note').value, prevNote: finishing.prevNote });
      return Core.opFinal(tab, $('f-final').value, finalPrev);
    });
    if (ok) { $('sheet').close(); if (sheetKind === 'goal' && tab !== areaId) go(areaId); }
  });

  render();
  window.addEventListener('online', doSync);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') doSync(); });
  Store.load().then(r => {
    data = r.data;
    notice = r.error;
    render();
    doSync();
  });
})();
