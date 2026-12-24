// 6대 목표 일기 — 화면. 사진 기능 없음. HQ 달성 횟수 줄은 2단계(아직 없음).
(function () {
  const Core = window.GoalsCore, Store = window.GoalsStore;
  const HOME = { id: 'main', label: '홈', color: '#4a4f8f' };
  const $ = id => document.getElementById(id);
  let data = Core.emptyData(), tab = 'main', notice = '';
  let sheetKind = 'goal', editing = null, finalPrev = '', link = Store.getKey() ? 'wait' : 'nokey';

  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const today = () => { const d = new Date(Date.now() - new Date().getTimezoneOffset() * 60000); return d.toISOString().slice(0, 10); };
  const def = id => Core.AREAS.find(a => a.id === id);
  const area = id => data.areas.find(a => a.id === id);

  function renderTabs() {
    $('tabs').innerHTML = [HOME].concat(Core.AREAS).map(a => {
      const on = a.id === tab;
      return `<button type="button" data-tab="${a.id}" ${on ? 'aria-current="page"' : ''} style="${on ? `background:${a.color};border-color:${a.color}` : ''}">${esc(a.label)}</button>`;
    }).join('');
  }

  function renderHome() {
    const cards = Core.AREAS.map(d => {
      const g = Core.homeGoal(area(d.id)), star = !!Core.featuredGoal(area(d.id));
      return `<button type="button" class="card" data-tab="${d.id}">
        <span class="tag" style="background:${d.color}">${star ? '★ ' : ''}${esc(d.label)}</span>
        <span class="card-title ${g ? '' : 'empty'}">${g ? esc(g.title) : '목표 미수립'}</span>
        <span class="card-meta">${g ? `${Core.PERIODS[g.period]} · ${Core.monthLabel(g.set_date)} 수립` : '+ 버튼으로 첫 목표 적기'}</span>
      </button>`;
    }).join('');
    return `<p class="hint">★는 대표로 고른 목표, 나머지는 가장 최근 목표예요. 누르면 그 분야로 가요.</p><div class="grid">${cards}</div>`;
  }

  function renderArea(id) {
    const d = def(id), a = area(id);
    const goals = Core.goalsInOrder(a), logs = Core.logsNewestFirst(a);
    const final = `<section class="final" aria-label="최종목표" style="border-color:${d.color}">
      <span class="label" style="color:${d.color}">최종목표<button type="button" class="link" data-action="final">${a.final_goal ? '고치기' : '적기'}</button></span>
      ${a.final_goal ? `<p>${esc(a.final_goal)}</p>` : '<p class="empty">아직 적지 않았어요.</p>'}
    </section>`;
    const goalList = goals.length ? `<ol>${goals.map(g => `<li class="goal ${g.status === 'active' ? '' : 'off'}">
        <span class="chip" style="background:${d.soft}">${Core.PERIODS[g.period]}</span>
        <div class="goal-body">
          <span class="goal-title">${esc(g.title)}</span>
          <span class="goal-meta">${Core.monthLabel(g.set_date)} 수립 · ${Core.STATUS[g.status] || ''}</span>
          <span class="goal-actions">
            <button type="button" class="link" data-action="feature" data-id="${esc(g.id)}" aria-pressed="${g.id === a.featured_goal_id}">${g.id === a.featured_goal_id ? '★ 대표' : '☆ 대표로'}</button>
            <button type="button" class="link" data-action="edit" data-id="${esc(g.id)}">수정</button>
            <button type="button" class="link danger" data-action="delete" data-id="${esc(g.id)}">삭제</button>
          </span>
        </div>
        <select aria-label="${esc(g.title)} 상태" data-goal="${esc(g.id)}">${Object.entries(Core.STATUS).map(([k, v]) => `<option value="${k}" ${k === g.status ? 'selected' : ''}>${v}</option>`).join('')}</select>
      </li>`).join('')}</ol>`
      : '<p class="empty-box">아직 세운 목표가 없어요. 아래 + 버튼으로 첫 목표를 적어 보세요.</p>';
    const logList = logs.length ? logs.map(l => {
      const [, m, day] = l.date.split('-');
      const review = l.kind !== 'diary';
      return `<article class="${review ? 'review' : ''}">
        <div class="date-row"><span class="day" style="border-color:${d.soft}">${Number(day)}</span><span class="mon">${Number(m)}월</span>${review ? `<span class="review-tag">${Core.KINDS[l.kind]}</span>` : ''}</div>
        <h3>${esc(l.title)}</h3>${l.body ? `<p>${esc(l.body)}</p>` : ''}
      </article>`;
    }).join('') : '<p class="hint">아직 기록이 없어요.</p>';
    return `${final}<h2>목표 · 세운 순서</h2>${goalList}<h2>기록</h2>${logList}`;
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
    const home = tab === 'main';
    $('head-title').textContent = home ? '나의 목표 일기' : def(tab).label;
    $('head-sub').textContent = home ? '여섯 분야의 지금 목표를 한눈에' : '최종목표 아래로 세운 목표와 기록이 쌓여요';
    $('main').innerHTML = (home ? renderHome() : renderArea(tab)) + (notice ? `<p class="status" role="alert">${esc(notice)}</p>` : '') +
      `<p class="status">${esc(linkText())} <button type="button" class="link" data-action="connect">연결 설정</button></p>`;
  }

  function go(id) {
    tab = id === 'main' || def(id) ? id : 'main';
    if (location.hash.slice(1) !== tab) history.replaceState(null, '', tab === 'main' ? location.pathname : '#' + tab);
    render(); window.scrollTo(0, 0);
  }
  const fromHash = location.hash.slice(1);
  if (def(fromHash)) tab = fromHash;

  async function doSync() {
    const r = await Store.sync();
    link = r.state;
    if (r.data) data = r.data;
    // 반영 못 한 글은 사라지지 않게 화면에 남겨 보여 준다.
    if (r.rejected.length) notice = r.rejected.map(x => {
      const o = x.op || {}, lost = (o.goal && o.goal.title) || (o.log && o.log.title) || o.text || '';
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
    const write = kind === 'goal' || kind === 'log';
    $('kind-seg').hidden = !write;
    $('area-field').hidden = !write;
    $('connect-fields').hidden = kind !== 'connect';
    document.querySelectorAll('#kind-seg button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.kind === kind)));
    $('goal-fields').hidden = kind !== 'goal' && kind !== 'edit';
    $('log-fields').hidden = kind !== 'log';
    $('final-fields').hidden = kind !== 'final';
    $('sheet-title').textContent = kind === 'final' ? `${def(tab).label} 최종목표` : kind === 'connect' ? '연결 설정' : kind === 'edit' ? '목표 수정' : '새로 쓰기';
  }
  function openSheet(kind) {
    $('sheet-form').reset();
    $('sheet-err').textContent = '';
    $('f-area').value = tab === 'main' ? Core.AREAS[0].id : tab;
    $('f-set-date').value = today();
    $('f-log-date').value = today();
    if (kind === 'final') { finalPrev = area(tab).final_goal; $('f-final').value = finalPrev; }
    if (kind === 'connect') $('f-key').value = Store.getKey();
    if (kind === 'edit') { $('f-period').value = editing.period; $('f-goal-title').value = editing.title; $('f-set-date').value = editing.set_date; }
    setKind(kind);
    $('sheet').showModal();
  }

  $('f-area').innerHTML = Core.AREAS.map(a => `<option value="${a.id}">${a.label}</option>`).join('');
  $('f-kind').innerHTML = Object.entries(Core.KINDS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('');
  $('f-period').innerHTML = Object.entries(Core.PERIODS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('');

  document.addEventListener('click', e => {
    const t = e.target.closest('[data-tab]');
    if (t) return go(t.dataset.tab);
    if (e.target.closest('[data-action="final"]')) return openSheet('final');
    if (e.target.closest('[data-action="connect"]')) return openSheet('connect');
    const b = e.target.closest('button[data-id]');
    if (b) {
      const a = area(tab), g = a.goals.find(x => x.id === b.dataset.id);
      if (!g) return;
      if (b.dataset.action === 'feature') return commit(() => Core.opFeatured(tab, a.featured_goal_id === g.id ? '' : g.id));
      if (b.dataset.action === 'edit') { editing = { ...g }; return openSheet('edit'); }
      if (b.dataset.action === 'delete' && window.confirm(`정말 지울까요?\n${g.title}`)) commit(() => Core.opDelete(tab, g.id));
      return;
    }
    const k = e.target.closest('#kind-seg [data-kind]');
    if (k) setKind(k.dataset.kind);
  });
  document.addEventListener('change', e => {
    const s = e.target.closest('select[data-goal]');
    if (s) commit(() => Core.opStatus(tab, s.dataset.goal, s.value));
  });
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
      if (sheetKind === 'edit') return Core.opEdit(tab, editing.id, { period: $('f-period').value, title: $('f-goal-title').value, set_date: $('f-set-date').value }, editing);
      if (sheetKind === 'goal') return Core.opGoal(areaId, { period: $('f-period').value, title: $('f-goal-title').value, set_date: $('f-set-date').value });
      if (sheetKind === 'log') return Core.opLog(areaId, { date: $('f-log-date').value, title: $('f-log-title').value, body: $('f-log-body').value, kind: $('f-kind').value });
      return Core.opFinal(tab, $('f-final').value, finalPrev);
    });
    if (ok) { $('sheet').close(); if (sheetKind !== 'final' && tab !== areaId) go(areaId); }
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
