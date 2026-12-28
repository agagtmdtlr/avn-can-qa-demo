/*
 * 녹화와 재생 도구. 화면에 보이는 버튼 이름(data-testid)과 글자만 써요.
 * 저장 형식은 spec/tc-rules.json의 steps와 같아서 Playwright도 같은 파일을 읽어요.
 */
(function (global) {
  'use strict';

  const find = (root, testId) => root.querySelector(`[data-testid="${testId}"]`);
  const text = node => (node ? node.textContent.trim() : null);

  /** 버튼을 누를 때마다 onStep을 불러요. 누른 위치는 비교용으로만 함께 알려 줘요. */
  function record(avn, onStep) {
    function capture(event) {
      const button = event.target.closest('button[data-testid]');
      if (!button || button.disabled) return;
      const { testid, action, value, label } = button.dataset;
      const step = { action: action || 'TOUCH', testId: testid, label };
      if (value !== undefined) step.value = Number(value);
      onStep(step, positionOf(avn, button));
    }
    // 화면이 바뀌기 전에 읽어야 해서 capture 단계에서 받아요.
    avn.root.addEventListener('click', capture, true);
    return () => avn.root.removeEventListener('click', capture, true);
  }

  function positionOf(avn, node) {
    const box = avn.screen.getBoundingClientRect();
    const r = node.getBoundingClientRect();
    if (!box.width) return null;
    return { x: (r.left + r.width / 2 - box.left) / box.width, y: (r.top + r.height / 2 - box.top) / box.height };
  }

  /** 좌표로 재생했다면 눌렸을 버튼. 버튼 이름으로 저장하는 이유를 보여 줄 때 써요. */
  function buttonAt(avn, point) {
    const box = avn.screen.getBoundingClientRect();
    const x = box.left + point.x * box.width;
    const y = box.top + point.y * box.height;
    return [...avn.screen.querySelectorAll('button[data-testid]')].find(b => {
      const r = b.getBoundingClientRect();
      return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
    }) || null;
  }

  /** 조건이 맞을 때까지 짧게 다시 확인해요. 시간이 지나면 null을 돌려줘요. */
  async function until(check, timeout) {
    const start = performance.now();
    for (;;) {
      const value = check();
      if (value) return value;
      if (performance.now() - start >= timeout) return null;
      await new Promise(resolve => setTimeout(resolve, 40));
    }
  }

  /**
   * 매크로 재생.
   * verdict: pass(기대와 같음) / fail(기대와 다름) / stopped(버튼을 찾지 못해 끝까지 못 감)
   */
  async function replay(avn, build, macro, { timeout = 2500, beforeStep, afterStep } = {}) {
    avn.load(build);
    let start = performance.now();
    for (const [index, step] of macro.steps.entries()) {
      const button = await until(() => {
        const node = find(avn.root, step.testId);
        return node && !node.disabled ? node : null;
      }, timeout);
      if (!button) {
        return { build, verdict: 'stopped', stoppedAt: index, checks: [], waited: 0 };
      }
      if (beforeStep) await beforeStep(step, index, button);
      find(avn.root, step.testId).click();
      start = performance.now();
      if (afterStep) await afterStep(step, index);
    }
    const checks = [];
    for (const check of macro.checks) {
      const ok = await until(() => text(find(avn.root, check.testId)) === check.text, timeout);
      checks.push({ ...check, ok: Boolean(ok), actual: text(find(avn.root, check.testId)) ?? '화면에 없음' });
    }
    return {
      build,
      verdict: checks.every(c => c.ok) ? 'pass' : 'fail',
      checks,
      waited: performance.now() - start // 마지막으로 누른 뒤 확인을 마칠 때까지
    };
  }

  global.Macro = { record, replay, positionOf, buttonAt, find, text };
})(window);
