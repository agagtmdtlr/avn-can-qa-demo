/* 첫 화면: 5단계 안내, 결과표, 직접 녹화해 보기 */
(async function () {
  'use strict';

  const $ = id => document.getElementById(id);
  const esc = value => String(value).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const VERDICT = { pass: ['통과', 'tag'], fail: ['실패', 'tag tag-fail'], stopped: ['중단', 'tag tag-human'] };
  const tag = verdict => `<span class="${VERDICT[verdict][1]}">${VERDICT[verdict][0]}</span>`;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  let macros;
  try {
    const response = await fetch('macros/regression.json');
    if (!response.ok) throw new Error(response.status);
    macros = (await response.json()).macros;
  } catch {
    $('scene-title').textContent = '매크로 파일을 불러오지 못했어요';
    $('scene-body').textContent = '파일을 바로 열었다면 npm start로 실행한 주소에서 열어 주세요.';
    $('results-summary').textContent = '매크로 파일이 없어 재생하지 못했어요.';
    return;
  }

  const stepRow = (step, state = '') => `
    <li class="${state}"><span class="kind ${step.action === 'TOUCH' ? 'touch' : ''}">${step.action === 'TOUCH' ? '터치' : '신호'}</span>
    <span>${esc(step.label)}</span><span class="tick">${state.includes('done') ? '✓' : ''}</span></li>`;

  // ---------------------------------------------------------------- 5단계 안내
  const hero = macros.find(m => m.id === 'M-02');
  const check = hero.checks[0];
  const bench = $('tour-bench');
  const avn = Avn.create(bench, '1.0');
  bench.inert = true; // 안내에서는 자동으로만 움직여요.
  const finger = document.createElement('div');
  finger.className = 'finger';
  finger.hidden = true;
  bench.append(finger);

  const CANCELLED = Symbol('cancelled');
  let run = 0;        // 장면을 바꾸면 이전 장면의 움직임을 멈춰요.
  let current = 0;
  let paused = false;
  let auto = !calm;
  let sceneDone = false;

  async function wait(ms, id) {
    let left = calm ? Math.min(ms, 60) : ms;
    while (left > 0 || paused) {
      await new Promise(resolve => setTimeout(resolve, 40));
      if (id !== run) throw CANCELLED;
      if (!paused) left -= 40;
    }
    if (id !== run) throw CANCELLED;
  }

  async function press(node, id) {
    const box = bench.getBoundingClientRect();
    const r = node.getBoundingClientRect();
    finger.hidden = false;
    finger.style.left = `${r.left - box.left + r.width / 2}px`;
    finger.style.top = `${r.top - box.top + r.height / 2}px`;
    await wait(560, id);
    finger.classList.add('press');
    await wait(170, id);
    finger.classList.remove('press');
  }

  const caption = value => { $('tour-caption').innerHTML = value; };
  const panel = html => { $('scene-panel').innerHTML = html; };
  const macroSteps = active => `<ol class="steps">${hero.steps.map((s, i) =>
    stepRow(s, i < active ? 'done' : i === active ? 'now' : 'todo')).join('')}</ol>`;

  /** v1.0 홈 화면에서 설정 버튼이 있던 위치 */
  function recordedPosition() {
    avn.load('1.0');
    return Macro.positionOf(avn, Macro.find(bench, 'home-settings'));
  }

  function replayOnStage(build, id) {
    return Macro.replay(avn, build, hero, {
      timeout: 1800,
      beforeStep: async (step, index, button) => {
        if (id !== run) throw CANCELLED;
        panel(macroSteps(index));
        await press(button, id);
      },
      afterStep: async (step, index) => {
        panel(macroSteps(index + 1));
        await wait(260, id);
      }
    });
  }

  const SCENES = [
    {
      tab: '녹화',
      title: '평소처럼 누르면 순서가 기록돼요',
      body: '음악을 틀고 달리면서 설정을 여는 상황이에요. 화면 터치와 함께 기어, 차속 신호도 한 순서로 남겨요.',
      async play(id) {
        avn.load('1.0');
        caption('<b>v1.0</b> 녹화 중');
        panel('<ol class="steps" id="rec"></ol>');
        const stop = Macro.record(avn, step => {
          const list = $('rec');
          if (!list) return;
          list.insertAdjacentHTML('beforeend', stepRow(step, 'fresh'));
        });
        try {
          await wait(700, id);
          for (const step of hero.steps) {
            let node;
            while (!(node = Macro.find(bench, step.testId))) await wait(60, id);
            await press(node, id);
            node.click();
            await wait(330, id);
          }
        } finally { stop(); }
        caption(`<b>v1.0</b> ${hero.steps.length}단계를 녹화했어요`);
        await wait(1900, id);
      }
    },
    {
      tab: '매크로',
      title: '좌표가 아니라 버튼 이름으로 저장해요',
      body: '새 버전에서 버튼이 옮겨져도 같은 버튼을 찾을 수 있어요. 테스트 스크립트는 이 파일을 그대로 읽어요.',
      file: true,
      async play(id) {
        const point = recordedPosition();
        const pct = n => `${Math.round(n * 100)}%`;
        const target = hero.steps.at(-1);
        panel(`<table class="facts"><caption hidden>설정 버튼을 누른 기록</caption>
          <tr><th scope="row">누른 위치</th><td class="drop">가로 ${pct(point.x)}, 세로 ${pct(point.y)}</td><td>버림</td></tr>
          <tr><th scope="row">누른 버튼</th><td>${esc(target.testId)} (${esc(target.label)})</td><td class="good">저장</td></tr>
          <tr><th scope="row">기다린 시간</th><td class="drop">몇 초</td><td>버림</td></tr></table>
          <p class="say">기다린 시간도 저장하지 않아요. 재생할 때 다음 버튼이 보이면 바로 눌러요.</p>`);
        $('tour-file').innerHTML = `<p>macros/regression.json (일부)</p><pre>${hero.steps.map(s =>
          `{ "action": "${s.action}", "testId": "<mark>${s.testId}</mark>" }`).join('\n')}</pre>
          <p>Playwright 테스트 스크립트</p><pre>for (const step of macro.steps) {
  await page.getByTestId(<mark>step.testId</mark>).click();
}</pre>`;
        caption('매크로 파일 하나를 화면 재생과 테스트가 함께 써요');
        await wait(8500, id);
      }
    },
    {
      tab: '기대 결과',
      title: '무엇이 맞는지는 사람이 정해요',
      body: '녹화에는 누른 순서만 남아요. 그때 보인 화면이 맞는 화면인지는 사양을 읽은 사람이 정해 붙여요.',
      async play(id) {
        avn.load('1.0');
        finger.hidden = true;
        // 녹화를 마친 화면까지 빠르게 다시 눌러요.
        for (const s of hero.steps) {
          let node;
          while (!(node = Macro.find(bench, s.testId))) await wait(40, id);
          node.click();
        }
        let state;
        while (!(state = Macro.find(bench, check.testId))) await wait(40, id);
        state.classList.add('focus-ring');
        caption('<b>v1.0</b> 확인할 곳을 골랐어요');
        panel(`<table class="facts">
          <tr><th scope="row">확인할 곳</th><td>${esc(check.where)}</td></tr>
          <tr><th scope="row">기대 결과</th><td><b>${esc(check.text)}</b></td></tr>
          <tr><th scope="row">근거</th><td>${esc(hero.why)} 이 데모에서 정한 규칙이에요.</td></tr></table>
          <p class="say"><span class="tag tag-human">사람이 정함</span></p>`);
        await wait(6500, id);
      }
    },
    {
      tab: '재생',
      title: '버튼이 옮겨져도 그대로 재생돼요',
      body: 'v1.1은 버튼 위치가 바뀌고 앱이 더 늦게 열려요. 기능은 그대로라서 결과도 같아야 해요.',
      async play(id) {
        const point = recordedPosition();
        avn.load('1.1');
        const wrong = Macro.buttonAt(avn, point);
        caption('<b>v1.1</b> 재생 중');
        const result = await replayOnStage('1.1', id);
        if (id !== run) throw CANCELLED;
        finger.hidden = true;
        caption(`<b>v1.1</b> ${tag(result.verdict)}`);
        $('scene-panel').insertAdjacentHTML('beforeend', `<p class="say">설정 화면이 열릴 때까지 ${(result.waited / 1000).toFixed(1)}초 기다렸다가 확인했어요.${
          wrong ? ` 좌표로 재생했다면 설정 대신 <b>${esc(wrong.dataset.label)}</b> 버튼을 눌렀을 거예요.` : ''}</p>`);
        await wait(6000, id);
      }
    },
    {
      tab: '판정',
      title: '달라진 곳을 찾으면 사람이 볼 차례예요',
      body: 'v1.2에는 결함을 일부러 심었어요. 같은 매크로를 재생하면 기대와 다른 곳이 드러나요.',
      async play(id) {
        caption('<b>v1.2</b> 재생 중');
        const result = await replayOnStage('1.2', id);
        if (id !== run) throw CANCELLED;
        finger.hidden = true;
        const got = result.checks[0];
        Macro.find(bench, check.testId)?.classList.add('focus-ring');
        caption(`<b>v1.2</b> ${tag(result.verdict)}`);
        panel(`<table class="facts">
          <tr><th scope="row">확인한 곳</th><td>${esc(check.where)}</td></tr>
          <tr><th scope="row">기대 결과</th><td>${esc(check.text)}</td></tr>
          <tr><th scope="row">실제 결과</th><td class="${got.ok ? 'good' : 'bad'}">${esc(got.actual)}</td></tr>
          <tr><th scope="row">재현 순서</th><td>${hero.steps.map(s => esc(s.label)).join(' → ')}</td></tr></table>
          <p class="say"><span class="tag tag-human">사람이 판단</span> 결함인지, 사양이 바뀐 것인지 확인하고 제보해요.</p>`);
        await wait(1200, id);
      }
    }
  ];

  $('tabs').innerHTML = SCENES.map((s, i) => `<li><button type="button" data-scene="${i}">${i + 1} ${s.tab}</button></li>`).join('');

  function paintControls() {
    [...$('tabs').children].forEach((li, i) => {
      li.className = i < current ? 'done' : '';
      if (i === current) li.firstChild.setAttribute('aria-current', 'step');
      else li.firstChild.removeAttribute('aria-current');
    });
    $('prev').disabled = current === 0;
    $('next').disabled = current === SCENES.length - 1;
    const ended = sceneDone && current === SCENES.length - 1;
    const playing = !paused && !sceneDone;
    $('toggle').textContent = ended ? '처음부터 보기' : playing ? '멈춤' : '이어서 재생';
    $('toggle').dataset.state = ended ? 'ended' : playing ? 'playing' : 'paused';
  }

  async function show(index) {
    const id = ++run;
    current = index;
    paused = false;
    sceneDone = false;
    const scene = SCENES[index];
    $('scene-title').textContent = scene.title;
    $('scene-body').textContent = scene.body;
    // 파일을 보여 줄 때도 AVN 위치를 재야 해서 자리만 숨겨요.
    $('tour-file').hidden = !scene.file;
    bench.style.cssText = scene.file ? 'position:absolute;visibility:hidden;width:480px;left:-9999px' : '';
    finger.hidden = true;
    panel('');
    paintControls();
    try {
      await scene.play(id);
    } catch (error) {
      if (error === CANCELLED) return;
      throw error;
    }
    if (id !== run) return;
    sceneDone = true;
    if (auto && index < SCENES.length - 1) show(index + 1);
    else paintControls();
  }

  // 직접 고른 단계는 그 단계만 재생하고 멈춰요.
  const pick = index => { auto = false; show(index); };
  $('tabs').addEventListener('click', e => { const b = e.target.closest('[data-scene]'); if (b) pick(Number(b.dataset.scene)); });
  $('prev').addEventListener('click', () => pick(current - 1));
  $('next').addEventListener('click', () => pick(current + 1));
  $('toggle').addEventListener('click', () => {
    if (!sceneDone) { paused = !paused; if (!paused) auto = !calm; paintControls(); return; }
    auto = !calm;
    show(current === SCENES.length - 1 ? 0 : current + 1);
  });
  show(0);

  // ---------------------------------------------------------------- 결과표
  const offstage = build => Avn.create(document.createElement('div'), build);

  function reportHtml(macro, result) {
    const rows = result.checks.filter(c => !c.ok).map(c => `
      <tr><th scope="row">${esc(c.where)}</th><td>기대: ${esc(c.text)}</td><td class="bad">실제: ${esc(c.actual)}</td></tr>`).join('');
    const stopped = result.verdict === 'stopped'
      ? `<tr><th scope="row">멈춘 곳</th><td colspan="2">${result.stoppedAt + 1}번째 단계의 ${esc(macro.steps[result.stoppedAt].label)} 버튼이 보이지 않았어요.</td></tr>` : '';
    return `<details class="report"><summary>${macro.id ? `${esc(macro.id)} ` : ''}${esc(macro.title)}: v${result.build} ${VERDICT[result.verdict][0]}</summary>
      <table class="facts">${rows}${stopped}
      <tr><th scope="row">재현 순서</th><td colspan="2">${macro.steps.map(s => esc(s.label)).join(' → ')}</td></tr>
      ${macro.why ? `<tr><th scope="row">근거</th><td colspan="2">${esc(macro.why)}</td></tr>` : ''}
      <tr><th scope="row">사람이 볼 것</th><td colspan="2">결함인지, 사양이 바뀐 것인지</td></tr></table></details>`;
  }

  async function runAll() {
    $('rerun').disabled = true;
    $('reports').innerHTML = '';
    $('results-summary').textContent = '재생하고 있어요.';
    $('results-body').innerHTML = macros.map(m => `
      <tr><th scope="row"><span class="id">${esc(m.id)}</span>${esc(m.title)}</th>${Avn.builds.map(b =>
        `<td data-cell="${m.id}/${b}"><span class="tag tag-wait">재생 중</span></td>`).join('')}</tr>`).join('');
    const failures = [];
    let count = 0;
    await Promise.all(macros.flatMap(m => Avn.builds.map(async b => {
      const result = await Macro.replay(offstage(b), b, m);
      count += 1;
      document.querySelector(`[data-cell="${m.id}/${b}"]`).innerHTML = tag(result.verdict);
      if (result.verdict !== 'pass') failures.push([m, result]);
    })));
    failures.sort((a, b) => (a[0].id + a[1].build).localeCompare(b[0].id + b[1].build));
    const where = [...new Set(failures.map(([, r]) => `v${r.build}`))].join(', ');
    $('results-summary').textContent = failures.length
      ? `${count}번 재생해 ${count - failures.length}번 통과했고, ${where}에서 ${failures.length}건이 기대와 달랐어요. 아래 항목을 누르면 근거를 볼 수 있어요.`
      : `${count}번 재생해 모두 통과했어요.`;
    $('reports').innerHTML = failures.map(([m, r]) => reportHtml(m, r)).join('');
    $('rerun').disabled = false;
  }
  $('rerun').addEventListener('click', runAll);
  runAll();

  // ---------------------------------------------------------------- 직접 녹화해 보기
  const own = Avn.create($('try-bench'), '1.0');
  const READABLE = { 'screen-title': '맨 위 화면', 'settings-state': '설정 상태', 'media-state': '미디어 상태', 'night-state': '야간 화면 상태' };
  let steps = [];
  let stopRecording = null;

  function ownMacro() {
    const checks = [...document.querySelectorAll('#try-options input:checked')].map(i => ({
      testId: i.value, text: i.dataset.text, where: READABLE[i.value]
    }));
    return { id: '', title: '직접 녹화한 매크로', steps, checks };
  }

  $('try-record').addEventListener('click', async () => {
    if (!stopRecording) {
      steps = [];
      own.load('1.0');
      $('try-steps').innerHTML = '';
      $('try-result').innerHTML = '';
      $('try-checks').hidden = true;
      $('try-guide').textContent = '녹화 중이에요. AVN 버튼이나 차량 신호를 눌러 보세요.';
      $('try-record').textContent = '녹화 끝내기';
      stopRecording = Macro.record(own, step => {
        steps.push(step);
        $('try-steps').insertAdjacentHTML('beforeend', stepRow(step, 'fresh'));
      });
      return;
    }
    stopRecording();
    stopRecording = null;
    $('try-record').textContent = '다시 녹화';
    if (!steps.length) { $('try-guide').textContent = '누른 버튼이 없어요. 다시 녹화해 주세요.'; return; }
    while (own.screen.dataset.screen === 'opening') await new Promise(resolve => setTimeout(resolve, 40));
    $('try-guide').textContent = `${steps.length}단계를 녹화했어요. 이제 기대 결과를 골라 주세요.`;
    $('try-options').innerHTML = Object.keys(READABLE).map(id => [id, Macro.text(Macro.find(own.root, id))])
      .filter(([, value]) => value)
      .map(([id, value], i) => `<label><input type="checkbox" value="${id}" data-text="${esc(value)}" ${i === 0 ? 'checked' : ''}>${READABLE[id]}: <b>${esc(value)}</b></label>`).join('');
    $('try-checks').hidden = false;
  });

  $('try-run').addEventListener('click', async () => {
    const macro = ownMacro();
    if (!macro.checks.length) { $('try-result').textContent = '기대 결과를 하나 이상 골라 주세요.'; return; }
    $('try-run').disabled = true;
    $('try-result').textContent = '세 버전에서 재생하고 있어요.';
    const results = await Promise.all(Avn.builds.map(b => Macro.replay(offstage(b), b, macro)));
    $('try-result').innerHTML = `<p class="say">${results.map(r => `v${r.build} ${tag(r.verdict)}`).join(' &nbsp; ')}</p>${
      results.filter(r => r.verdict !== 'pass').map(r => reportHtml(macro, r)).join('')}`;
    $('try-run').disabled = false;
  });

  $('try-save').addEventListener('click', () => {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([JSON.stringify({ ...ownMacro(), id: 'M-07' }, null, 2)], { type: 'application/json' }));
    link.download = 'macro.json';
    link.click();
    URL.revokeObjectURL(link.href);
  });
})();
