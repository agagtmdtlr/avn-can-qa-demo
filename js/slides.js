/* 슬라이드 보기: 넘기기, PDF 저장, 데모와 같은 매크로 파일로 화면과 결과 채우기 */
(function () {
  'use strict';

  const $ = id => document.getElementById(id);
  const esc = value => String(value).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const VERDICT = { pass: ['통과', 'tag'], fail: ['실패', 'tag tag-fail'], stopped: ['중단', 'tag tag-human'] };
  const tag = verdict => `<span class="${VERDICT[verdict][1]}">${VERDICT[verdict][0]}</span>`;

  // ---------------------------------------------------------------- 넘기기
  const track = $('track');
  const slides = [...track.children];
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  let current = 0;

  $('tabs').innerHTML = slides.map((s, i) => `<li><button type="button" data-slide="${i}">${s.dataset.name}</button></li>`).join('');

  function paint() {
    [...$('tabs').children].forEach((li, i) => {
      li.className = i < current ? 'done' : '';
      if (i === current) li.firstChild.setAttribute('aria-current', 'step');
      else li.firstChild.removeAttribute('aria-current');
    });
    $('prev').disabled = current === 0;
    $('next').disabled = current === slides.length - 1;
    $('count').textContent = `${current + 1} / ${slides.length}`;
    history.replaceState(null, '', `#${current + 1}`);
  }

  function go(index, behavior = calm.matches ? 'auto' : 'smooth') {
    current = Math.max(0, Math.min(slides.length - 1, index));
    track.scrollTo({ left: current * track.clientWidth, behavior });
    paint();
  }

  // 손가락으로 넘겼을 때는 움직임이 멈춘 뒤의 장을 현재 장으로 삼아요.
  let settle;
  track.addEventListener('scroll', () => {
    clearTimeout(settle);
    settle = setTimeout(() => {
      const shown = Math.round(track.scrollLeft / track.clientWidth);
      if (shown !== current) { current = shown; paint(); }
    }, 120);
  });
  addEventListener('resize', () => go(current, 'auto'));
  addEventListener('hashchange', () => go((Number(location.hash.slice(1)) || 1) - 1));

  $('tabs').addEventListener('click', e => { const b = e.target.closest('[data-slide]'); if (b) go(Number(b.dataset.slide)); });
  $('prev').addEventListener('click', () => go(current - 1));
  $('next').addEventListener('click', () => go(current + 1));
  addEventListener('keydown', e => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const onControl = e.target.closest?.('button, a');
    const moves = { ArrowRight: 1, ArrowLeft: -1, PageDown: 1, PageUp: -1, ' ': onControl ? 0 : e.shiftKey ? -1 : 1 };
    if (moves[e.key]) go(current + moves[e.key]);
    else if (e.key === 'Home') go(0);
    else if (e.key === 'End') go(slides.length - 1);
    else return;
    e.preventDefault();
  });
  go((Number(location.hash.slice(1)) || 1) - 1, 'auto');

  // ---------------------------------------------------------------- 화면과 결과
  const matrix = (macros, cell) => `
    <thead><tr><th scope="col">확인할 상황</th>${Avn.builds.map(b => `<th scope="col">v${b}</th>`).join('')}</tr></thead>
    <tbody>${macros.map(m => `<tr><th scope="row"><span class="id">${esc(m.id)}</span>${esc(m.title)}</th>${
      Avn.builds.map(b => `<td data-cell="${m.id}/${b}">${cell}</td>`).join('')}</tr>`).join('')}</tbody>`;

  const place = (id, build, label) => {
    const root = $(id);
    root.inert = true; // 보여 주기만 해요.
    root.setAttribute('role', 'img');
    root.setAttribute('aria-label', label);
    return Avn.create(root, build);
  };

  function fillIdea(hero) {
    const target = hero.steps.at(-1);
    const before = place('idea-old', '1.0', `v1.0 홈 화면의 ${target.label} 버튼`);
    const after = place('idea-new', '1.1', `v1.1 홈 화면에서 자리가 바뀐 ${target.label} 버튼`);
    const pressed = Macro.find(before.root, target.testId);
    const byPosition = Macro.buttonAt(after, Macro.positionOf(before, pressed));
    pressed.classList.add('right');
    Macro.find(after.root, target.testId).classList.add('right');
    $('idea-old-note').innerHTML = `<b>v1.0 녹화</b> <span class="key">${esc(target.label)}</span>`;
    $('idea-new-note').innerHTML = `<b>v1.1 재생</b> <span class="key">이름으로: ${esc(target.label)}</span>`;
    if (byPosition && byPosition.dataset.testid !== target.testId) {
      byPosition.classList.add('wrong');
      $('idea-new-note').insertAdjacentHTML('beforeend', ` &nbsp;<span class="key key-wrong">위치로: ${esc(byPosition.dataset.label)}</span>`);
    }
  }

  async function fillFlow(hero) {
    const check = hero.checks[0];
    $('flow-case').textContent = `예시는 "${hero.title}"예요. ${hero.why}`.replace(/(\d) km/g, '$1\u00a0km');
    $('flow-record-note').textContent = `v1.0에서 ${hero.steps.length}단계를 평소처럼 눌러요.`;
    $('flow-file').innerHTML = `<div>${hero.steps.map(s => `<code>${esc(s.testId)}</code>`).join('')}</div>
      <p>기대: ${esc(check.text)}</p>`;

    // 녹화 중 미디어를 재생한 순간
    const recording = place('flow-record', '1.0', 'v1.0에서 미디어 재생 버튼을 누르는 화면');
    const [open, play] = hero.steps;
    Macro.find(recording.root, open.testId).click();
    let button;
    while (!(button = Macro.find(recording.root, play.testId))) await new Promise(r => setTimeout(r, 40));
    button.click();
    const at = Macro.positionOf(recording, Macro.find(recording.root, play.testId));
    const finger = document.createElement('div');
    finger.className = 'finger';
    finger.style.left = `${at.x * 100 + 13}%`; // 버튼 글자를 가리지 않게 조금 비켜 둬요.
    finger.style.top = `${at.y * 100 + 4}%`;
    recording.root.append(finger);

    const replayed = await Promise.all([['flow-replay', '1.1'], ['flow-judge', '1.2']].map(async ([id, build]) => {
      const avn = place(id, build, `v${build}에서 매크로를 재생한 뒤의 설정 화면`);
      const result = await Macro.replay(avn, build, hero);
      Macro.find(avn.root, check.testId)?.classList.add(result.verdict === 'pass' ? 'right' : 'wrong');
      return [id, result];
    }));
    for (const [id, result] of replayed) $(`${id}-tag`).innerHTML = tag(result.verdict);
  }

  async function fillResults(macros) {
    $('result').innerHTML = matrix(macros, '<span class="tag tag-wait">재생 중</span>');
    const results = await Promise.all(macros.flatMap(macro => Avn.builds.map(async build => {
      const result = await Macro.replay(Avn.create(document.createElement('div'), build), build, macro);
      $('result').querySelector(`[data-cell="${macro.id}/${build}"]`).innerHTML = tag(result.verdict);
      return { macro, ...result };
    })));
    fillEffort(macros, results);
    const missed = results.filter(r => r.verdict !== 'pass');
    $('result-title').textContent = missed.length
      ? `${results.length}번 재생해 ${missed.length}건만 실패했어요`
      : `${results.length}번 재생해 모두 통과했어요`;
    $('result-fails').innerHTML = missed.map(r => `
      <div class="miss"><b>v${r.build} ${esc(r.macro.title)}</b>${r.checks.filter(c => !c.ok).map(c =>
        `기대: ${esc(c.text)} / 실제: ${esc(c.actual)}`).join('<br>') || '버튼을 찾지 못해 멈췄어요.'}</div>`).join('');
  }

  /** 손이 가는 횟수. 수동은 항목 × 버전, 자동화는 항목당 녹화 1번과 실패 판단을 버전마다 쌓아 세요. */
  function fillEffort(macros, results) {
    const rows = Avn.builds.map((build, i) => ({
      build,
      manual: macros.length * (i + 1),
      record: macros.length, // 첫 버전에서 한 번만 녹화해요.
      judge: results.filter(r => r.verdict !== 'pass' && Avn.builds.indexOf(r.build) <= i).length
    }));
    const last = rows.at(-1);
    const max = last.manual;
    const height = n => `style="height:${(n / max) * 100}%"`;
    const part = (n, kind = '') => (n ? `<i class="${kind}" style="flex-grow:${n}"></i>` : '');
    $('chart').innerHTML = `
      <p class="legend"><b>손이 가는 횟수 (누적)</b><span class="manual">수동 확인</span><span>자동화: 녹화</span><span class="judge">자동화: 실패 판단</span></p>
      <div class="plot">
        ${rows.map(r => `<div class="grid" style="bottom:${(r.manual / max) * 100}%"><span>${r.manual}</span></div>`).join('')}
        ${rows.map(r => `<div class="group">
          <div class="bar manual" ${height(r.manual)}><b>${r.manual}번</b>${part(r.manual)}</div>
          <div class="bar" ${height(r.record + r.judge)}><b>${r.record + r.judge}번</b>${part(r.judge, 'judge')}${part(r.record)}</div>
          <span>v${r.build}까지</span></div>`).join('')}
      </div>
      <div class="chart-foot"></div>`;
    $('effort-title').textContent = `손이 가는 횟수가 ${last.manual}번에서 ${last.record + last.judge}번으로 줄어요`;
    $('effort-note').textContent = `v${last.build}까지 매크로가 대신 재생한 횟수는 ${results.length}번이에요. 화면이 크게 바뀌면 다시 녹화하는 횟수가 더해져요.`;
  }

  async function fill() {
    const response = await fetch('macros/regression.json');
    if (!response.ok) throw new Error(response.status);
    const { macros } = await response.json();
    const hero = macros.find(m => m.id === 'M-02');
    $('todo').innerHTML = matrix(macros, '<span class="box"></span>');
    $('todo-count').textContent = `이 데모의 확인 항목 ${macros.length}개도 버전이 ${Avn.builds.length}개면 ${macros.length * Avn.builds.length}번이에요.`;
    fillIdea(hero);
    await Promise.all([fillFlow(hero), fillResults(macros)]);
    document.body.dataset.ready = 'true';
  }

  const ready = fill().catch(() => {
    $('result-title').textContent = '매크로 파일을 불러오지 못했어요';
  });

  // 결과가 다 채워진 뒤에 인쇄 창을 열어요. 거기서 "PDF로 저장"을 고르면 돼요.
  $('pdf').addEventListener('click', async () => {
    $('pdf').disabled = true;
    await ready;
    $('pdf').disabled = false;
    print();
  });
})();
