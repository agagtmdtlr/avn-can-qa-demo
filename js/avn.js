/*
 * 가상 AVN (검증 대상).
 * 녹화와 재생 도구(macro.js)는 이 파일의 내부 상태를 보지 않고, 화면에 보이는 버튼과 글자만 써요.
 */
(function (global) {
  'use strict';

  // 버전별 차이. v1.2의 결함 2건은 녹화한 매크로가 잡아내는지 보려고 일부러 심었어요.
  const BUILDS = {
    '1.0': { tiles: ['media', 'settings', 'phone', 'voice'], openDelay: 250, defects: [] },
    '1.1': { tiles: ['media', 'phone', 'voice', 'settings'], openDelay: 900, defects: [] },
    '1.2': {
      tiles: ['media', 'phone', 'voice', 'settings'],
      openDelay: 900,
      defects: ['call-covers-camera', 'no-driving-lock']
    }
  };

  const LOCK_SPEED = 10; // 이 데모에서 정한 값: 10 km/h를 넘으면 설정을 잠가요.

  const APPS = { media: '미디어', settings: '설정', phone: '전화', voice: '음성' };

  const ICONS = {
    media: '<path d="M9 18V6l11-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/>',
    settings: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
    phone: '<path d="M6 3h3l2 5-2.5 1.5a11 11 0 0 0 6 6L16 13l5 2v3a3 3 0 0 1-3 3A15 15 0 0 1 3 6a3 3 0 0 1 3-3z"/>',
    voice: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>'
  };

  const SIGNALS = [
    { group: '기어', items: [
      { testId: 'sig-gear-p', action: 'GEAR_P', text: 'P', label: '기어 P단' },
      { testId: 'sig-gear-r', action: 'GEAR_R', text: 'R', label: '기어 R단 (후진)' },
      { testId: 'sig-gear-d', action: 'GEAR_D', text: 'D', label: '기어 D단' }
    ] },
    { group: '차속', items: [
      { testId: 'sig-speed-0', action: 'SPEED_KMH', value: 0, text: '0', label: '차속 0 km/h' },
      { testId: 'sig-speed-10', action: 'SPEED_KMH', value: 10, text: '10', label: '차속 10 km/h' },
      { testId: 'sig-speed-11', action: 'SPEED_KMH', value: 11, text: '11', label: '차속 11 km/h' }
    ] },
    { group: '전화', items: [
      { testId: 'sig-call-in', action: 'CALL_IN', text: '걸려옴', label: '전화 걸려옴' }
    ] }
  ];

  const icon = name =>
    `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]}</svg>`;

  const touch = (testId, label, inner, extra = '') =>
    `<button type="button" data-testid="${testId}" data-label="${label}" ${extra}>${inner}</button>`;

  function createAvn(root, build) {
    let spec;
    let state;
    let openTimer = null;

    root.innerHTML = `
      <div class="avn" data-testid="avn"><div class="avn-screen"></div></div>
      <div class="signals" data-testid="signals">
        <p class="signals-title">차량 신호 (가상)</p>
        <div class="signals-groups">${SIGNALS.map(g => `
          <div class="signal-group"><span>${g.group}</span>${g.items.map(s =>
            `<button type="button" data-testid="${s.testId}" data-action="${s.action}" data-label="${s.label}"${
              s.value !== undefined ? ` data-value="${s.value}"` : ''}>${s.text}</button>`).join('')}</div>`).join('')}
        </div>
      </div>`;
    const avnEl = root.querySelector('.avn');
    const screenEl = root.querySelector('.avn-screen');

    // 무엇이 가장 위에 보이는가: 후방 카메라 > 전화 > 앱
    function topScreen() {
      const camera = state.gear === 'R';
      if (camera && !(state.call && spec.defects.includes('call-covers-camera'))) return 'camera';
      if (state.call) return 'call';
      return state.opening ? 'opening' : state.app;
    }

    function settingsLocked() {
      return state.speed > LOCK_SPEED && !spec.defects.includes('no-driving-lock');
    }

    const VIEWS = {
      home: () => ['홈', `<div class="tiles">${spec.tiles.map(id =>
        touch(`home-${id}`, APPS[id], `${icon(id)}<span>${APPS[id]}</span>`, `class="tile tile-${id}"`)).join('')}</div>`],
      opening: () => [APPS[state.opening], '<p class="opening">여는 중</p>'],
      media: () => ['미디어', `
        <div class="media"><div class="cover">${icon('media')}</div>
        <div><p class="big" data-testid="media-state">${state.playing ? '재생 중' : '멈춤'}</p>
        ${touch('media-play', state.playing ? '일시정지' : '재생', state.playing ? '일시정지' : '재생', 'class="pill"')}</div></div>`],
      settings: () => {
        const locked = settingsLocked();
        return ['설정', `
          <p class="notice${locked ? ' is-locked' : ''}" data-testid="settings-state">${locked ? '주행 중 조작 제한' : '조작 가능'}</p>
          <div class="row"><span>야간 화면</span>
          ${touch('settings-night', '야간 화면', `<span data-testid="night-state">${state.night ? '켜짐' : '꺼짐'}</span>`,
            `class="pill" ${locked ? 'disabled' : ''}`)}</div>`];
      },
      phone: () => ['전화', '<p class="opening">최근 통화가 없어요</p>'],
      voice: () => ['음성', '<p class="opening">말씀해 주세요</p>'],
      camera: () => ['후방 카메라', `
        <svg class="camera" viewBox="0 0 200 90" aria-hidden="true" preserveAspectRatio="none">
          <path d="M0 0h200v38H0z" fill="#8fa9a5"/><path d="M0 38h200v52H0z" fill="#59635f"/>
          <path d="M20 38h34v-18H20zM150 38h30V14h-30z" fill="#72827e"/>
          <path d="M42 88 78 42M158 88 122 42" stroke="#f0c25a" stroke-width="2.5" fill="none"/>
          <path d="M55 71h90" stroke="#d9604c" stroke-width="2.5"/><path d="M67 56h66" stroke="#f0c25a" stroke-width="2"/>
        </svg>`],
      call: () => [state.call === 'active' ? '통화 중' : '전화 수신', `
        <p class="opening">가상 발신자</p><div class="call-actions">
        ${state.call === 'active' ? '' : touch('call-accept', '전화 받기', '받기', 'class="pill"')}
        ${touch('call-end', '전화 끊기', '끊기', 'class="pill pill-end"')}</div>`]
    };

    function render() {
      const top = topScreen();
      const [title, body] = VIEWS[top]();
      const hasHome = !['home', 'camera', 'call'].includes(top);
      avnEl.dataset.screen = top;
      screenEl.innerHTML = `
        <div class="avn-bar"><span>${state.gear}단 · ${state.speed} km/h</span><span>v${build}</span></div>
        <div class="avn-title"><h3 data-testid="screen-title">${title}</h3>${hasHome ? touch('avn-home', '홈', '홈', 'class="home"') : ''}</div>
        <div class="avn-body avn-${top}">${body}</div>`;
      root.querySelectorAll('.signals button').forEach(b => {
        const { action, value } = b.dataset;
        const on = action === `GEAR_${state.gear}` || (action === 'SPEED_KMH' && Number(value) === state.speed) ||
          (action === 'CALL_IN' && Boolean(state.call));
        b.setAttribute('aria-pressed', String(on));
      });
    }

    function open(app) {
      clearTimeout(openTimer);
      state.opening = app;
      openTimer = setTimeout(() => {
        state.app = app;
        state.opening = null;
        render();
      }, spec.openDelay);
    }

    const TOUCH = {
      'avn-home': () => { clearTimeout(openTimer); state.opening = null; state.app = 'home'; },
      'media-play': () => { state.playing = !state.playing; },
      'settings-night': () => { state.night = !state.night; },
      'call-accept': () => { state.call = 'active'; },
      'call-end': () => { state.call = null; }
    };

    root.addEventListener('click', event => {
      const button = event.target.closest('button[data-testid]');
      if (!button || button.disabled) return;
      const { testid, action, value } = button.dataset;
      if (action && action.startsWith('GEAR_')) state.gear = action.slice(5);
      else if (action === 'SPEED_KMH') state.speed = Number(value);
      else if (action === 'CALL_IN') state.call = state.call || 'ringing';
      else if (testid.startsWith('home-')) open(testid.slice(5));
      else if (TOUCH[testid]) TOUCH[testid]();
      render();
    });

    function load(nextBuild) {
      if (!BUILDS[nextBuild]) throw new Error(`없는 버전이에요: ${nextBuild}`);
      clearTimeout(openTimer);
      build = nextBuild;
      spec = BUILDS[build];
      // 모든 매크로의 시작 상태: 전원 켜짐, P단, 0 km/h, 홈
      state = { gear: 'P', speed: 0, call: null, app: 'home', opening: null, playing: false, night: false };
      render();
    }

    load(build);
    return { root, screen: avnEl, load, get build() { return build; } };
  }

  global.Avn = { create: createAvn, builds: Object.keys(BUILDS) };
})(window);
