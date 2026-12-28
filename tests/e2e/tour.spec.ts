import { test, expect } from '@playwright/test';

for (const [name, viewport] of Object.entries({
  '컴퓨터': { width: 1280, height: 900 },
  '휴대폰': { width: 390, height: 844 }
})) {
  test.describe(`첫 화면 (${name})`, () => {
    test.use({ viewport });

    test('5단계가 저절로 이어지고 v1.1은 통과, v1.2는 실패로 끝난다', async ({ page }) => {
      test.setTimeout(120_000);
      const errors: string[] = [];
      page.on('pageerror', e => errors.push(e.message));
      page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });

      await page.goto('/index.html');
      const title = page.getByTestId('scene-title');
      const tour = page.getByTestId('tour');
      const slow = { timeout: 40_000 };
      await expect(title).toHaveText('평소처럼 누르면 순서가 기록돼요');
      await expect(tour).toContainText('6단계를 녹화했어요', slow);
      await expect(title).toHaveText('좌표가 아니라 버튼 이름으로 저장해요', slow);
      await expect(title).toHaveText('무엇이 맞는지는 사람이 정해요', slow);
      await expect(title).toHaveText('버튼이 옮겨져도 그대로 재생돼요', slow);
      await expect(tour).toContainText('v1.1 통과', slow);
      await expect(tour).toContainText('좌표로 재생했다면 설정 대신 전화 버튼을 눌렀을 거예요');
      await expect(tour).toContainText('v1.2 실패', slow);
      await expect(page.getByTestId('scene-panel')).toContainText('조작 가능');
      await expect(page.getByTestId('tour-toggle')).toHaveText('처음부터 보기');

      expect(errors).toEqual([]);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      expect(overflow, '가로로 넘치지 않는다').toBeLessThanOrEqual(0);
    });

    test('결과표에는 v1.2의 2건만 실패로 나온다', async ({ page }) => {
      await page.goto('/index.html');
      await expect(page.getByTestId('results-summary')).toContainText('18번 재생해 16번 통과했고, v1.2에서 2건', { timeout: 15_000 });
      const failed = page.getByTestId('results-table').locator('td', { hasText: '실패' });
      await expect(failed).toHaveCount(2);
      await expect(page.locator('[data-cell="M-02/1.2"]')).toHaveText('실패');
      await expect(page.locator('[data-cell="M-03/1.2"]')).toHaveText('실패');
    });
  });
}

test('멈추면 그 장면에 머물고, 단계를 고르면 그 단계만 재생한다', async ({ page }) => {
  await page.goto('/index.html');
  const toggle = page.getByTestId('tour-toggle');
  await toggle.click();
  await expect(toggle).toHaveText('이어서 재생');
  const before = await page.getByTestId('scene-panel').innerText();
  await page.waitForTimeout(2500);
  expect(await page.getByTestId('scene-panel').innerText()).toBe(before);

  await page.getByRole('button', { name: '3 기대 결과' }).click();
  await expect(page.getByTestId('scene-title')).toHaveText('무엇이 맞는지는 사람이 정해요');
  await expect(toggle).toHaveText('이어서 재생', { timeout: 15_000 });
  await expect(page.getByTestId('scene-title')).toHaveText('무엇이 맞는지는 사람이 정해요');
});

test('예전 주소의 결함 모드는 상세 콘솔로 이어진다', async ({ page }) => {
  await page.goto('/?bug=1');
  await expect(page).toHaveURL(/console\.html\?bug=1$/);
});
