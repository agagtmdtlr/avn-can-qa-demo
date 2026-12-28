import { test, expect } from '@playwright/test';
import fs from 'node:fs';

const { macros } = JSON.parse(fs.readFileSync('macros/regression.json', 'utf-8'));

// 저장소에 있는 매크로가 실제 녹화 결과와 같은지 확인해요.
for (const macro of macros) {
  test(`[${macro.id}] 같은 순서로 누르면 같은 매크로가 녹화된다`, async ({ page }) => {
    await page.goto('/index.html');
    await page.getByText('직접 녹화해 보기').click();
    const area = page.getByTestId('try');
    await area.getByTestId('try-record').click();
    for (const step of macro.steps) await area.getByTestId(step.testId).click();
    await area.getByTestId('try-record').click();
    await expect(area.getByTestId('try-run')).toBeVisible();

    // 매크로와 같은 기대 결과를 골라요.
    for (const box of await area.getByRole('checkbox').all()) await box.uncheck();
    for (const check of macro.checks) {
      await area.getByRole('checkbox', { name: `${check.where}: ${check.text}`, exact: true }).check();
    }

    const downloading = page.waitForEvent('download');
    await area.getByTestId('try-save').click();
    const saved = JSON.parse(fs.readFileSync(await (await downloading).path(), 'utf-8'));
    expect(saved.steps).toEqual(macro.steps);
    expect(saved.checks).toEqual(macro.checks);

    await area.getByTestId('try-run').click();
    const failsOn12 = ['M-02', 'M-03'].includes(macro.id);
    await expect(area.getByTestId('try-result')).toContainText(`v1.0 통과   v1.1 통과   v1.2 ${failsOn12 ? '실패' : '통과'}`);
  });
}
