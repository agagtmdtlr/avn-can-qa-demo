import { test, expect, type Page } from '@playwright/test';
import fs from 'node:fs';

const TOTAL = 7;
const { macros } = JSON.parse(fs.readFileSync('macros/regression.json', 'utf-8'));
const ready = (page: Page) => expect(page.locator('body')).toHaveAttribute('data-ready', 'true', { timeout: 15_000 });

test('첫 화면의 버튼으로 열고 방향키로 넘긴다', async ({ page }) => {
  await page.goto('/index.html');
  await page.getByTestId('open-slides').click();
  await expect(page).toHaveURL(/slides\.html/);
  const count = page.getByTestId('count');
  await expect(count).toHaveText(`1 / ${TOTAL}`);

  // 빠르게 눌러도 누른 만큼 넘어간다
  for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowRight');
  await expect(count).toHaveText(`4 / ${TOTAL}`);
  await expect(page.getByTestId('result-title')).toBeInViewport({ ratio: 1 });
  await page.keyboard.press('ArrowLeft');
  await expect(count).toHaveText(`3 / ${TOTAL}`);
  await page.keyboard.press('End');
  await expect(count).toHaveText(`${TOTAL} / ${TOTAL}`);
  await page.waitForTimeout(800);
  await expect(count).toHaveText(`${TOTAL} / ${TOTAL}`);
  await page.reload();
  await expect(count).toHaveText(`${TOTAL} / ${TOTAL}`);
});

test('결과 슬라이드는 첫 화면의 결과표와 같다', async ({ page }) => {
  const read = (id: string) => page.getByTestId(id).locator('td').allInnerTexts();
  await page.goto('/index.html');
  await expect(page.getByTestId('results-summary')).toContainText('18번 재생해 16번 통과했고', { timeout: 15_000 });
  const demo = await read('results-table');
  await page.goto('/slides.html');
  await ready(page);
  expect(await read('slide-results')).toEqual(demo);
  await expect(page.getByTestId('result-title')).toHaveText('18번 재생해 2건만 실패했어요');
});

for (const [name, viewport] of Object.entries({
  '컴퓨터': { width: 1366, height: 680 },
  '휴대폰': { width: 390, height: 760 }
})) {
  test(`글자가 잘리거나 가로로 넘치지 않는다 (${name})`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    await page.setViewportSize(viewport);
    await page.goto('/slides.html');
    await ready(page);
    const over = await page.locator('.paper').evaluateAll((papers, isPhone) => papers.map(p => [
      p.scrollWidth - p.clientWidth, isPhone ? 0 : p.scrollHeight - p.clientHeight
    ]), name === '휴대폰');
    expect(over).toEqual(Array(TOTAL).fill([0, 0]));
    expect(errors).toEqual([]);
  });
}

test('PDF는 한 장이 한 쪽이다', async ({ page }) => {
  await page.addInitScript(() => { window.print = () => { document.body.dataset.printed = document.body.dataset.ready ?? 'early'; }; });
  await page.goto('/slides.html');
  await page.getByTestId('pdf').click(); // 결과가 채워지기 전에 눌러도 다 채운 뒤에 인쇄 창을 연다
  await expect(page.locator('body')).toHaveAttribute('data-printed', 'true', { timeout: 15_000 });
  const pdf = (await page.pdf({ preferCSSPageSize: true, printBackground: true })).toString('latin1');
  expect(pdf.match(/\/Type\s*\/Page\b(?!s)/g)).toHaveLength(TOTAL);
});

test('횟수 그래프는 결과표에서 센 값과 같다', async ({ page }) => {
  await page.goto('/slides.html');
  await ready(page);
  const runs = await page.getByTestId('slide-results').locator('tbody td').count();
  const failed = await page.getByTestId('slide-results').locator('td', { hasText: '실패' }).count();
  const totals = await page.getByTestId('chart').locator('.bar > b').allInnerTexts();
  const n = macros.length;
  expect(totals).toEqual([`${n}번`, `${n}번`, `${2 * n}번`, `${n}번`, `${3 * n}번`, `${n + failed}번`]);
  await expect(page.getByTestId('effort-title')).toHaveText(`손이 가는 횟수가 ${runs}번에서 ${n + failed}번으로 줄어요`);
});
