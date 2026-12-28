import { test, expect, type Page } from '@playwright/test';
import fs from 'node:fs';

interface Step { action: string; testId: string; label: string; value?: number }
interface Check { testId: string; text: string; where: string }
interface MacroDef { id: string; title: string; steps: Step[]; checks: Check[] }

const { macros }: { macros: MacroDef[] } = JSON.parse(fs.readFileSync('macros/regression.json', 'utf-8'));

/** 녹화한 단계를 그대로 눌러요. 고정된 시간을 기다리지 않고, click()이 버튼이 보일 때까지 기다려요. */
async function replay(page: Page, build: string, macro: MacroDef) {
  await page.goto(`/avn.html?build=${build}`);
  for (const step of macro.steps) {
    await test.step(step.label, () => page.getByTestId(step.testId).click());
  }
}

for (const build of ['1.0', '1.1']) {
  test.describe(`녹화 매크로 재생 v${build}`, () => {
    for (const macro of macros) {
      test(`[${macro.id}] ${macro.title}`, async ({ page }) => {
        await replay(page, build, macro);
        for (const check of macro.checks) {
          await expect(page.getByTestId(check.testId), check.where).toHaveText(check.text);
        }
      });
    }
  });
}

// v1.2에는 결함을 일부러 심었어요. 매크로가 그 2건만 찾아내는지 확인해요.
const PLANTED: Record<string, string> = {
  'M-02': '조작 가능',
  'M-03': '전화 수신'
};

test.describe('심어 둔 결함 찾기 v1.2', () => {
  for (const macro of macros) {
    const actual = PLANTED[macro.id];
    test(`[${macro.id}] ${actual ? '결함을 찾는다' : '통과한다'}`, async ({ page }) => {
      await replay(page, '1.2', macro);
      for (const check of macro.checks) {
        const shown = page.getByTestId(check.testId);
        await expect(shown, check.where).toHaveText(actual ?? check.text);
        if (actual) expect(actual).not.toBe(check.text);
      }
    });
  }
});
