import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

interface TcStep {
  action: string;
  value?: number;
  testId: string;
  label: string;
}

interface TcRule {
  id: string;
  title: string;
  category: string;
  area: string;
  severity: 'Critical' | 'Major' | 'Minor';
  priority: 'P0' | 'P1' | 'P2';
  expected: {
    activeScreen?: string;
    rearCameraVisible?: boolean;
    usmLocked?: boolean;
  };
  expectedDesc: string;
  steps: TcStep[];
}

interface TcRulesDoc {
  rules: TcRule[];
}

const rulesPath = path.resolve(process.cwd(), 'spec/tc-rules.json');
const tcRulesDoc: TcRulesDoc = JSON.parse(fs.readFileSync(rulesPath, 'utf-8'));
const bugMode = process.env.BUG_MODE ?? '0';

test.describe(`AVN·CAN SSOT E2E 검증 (bug_mode=${bugMode})`, () => {
  for (const rule of tcRulesDoc.rules) {
    test(`[${rule.id}] ${rule.title}`, async ({ page }) => {
      await page.goto(`/console.html?bug=${encodeURIComponent(bugMode)}`);
      await expect(page.getByTestId('disclaimer-banner')).toBeVisible();

      for (const step of rule.steps) {
        const target = page.getByTestId(step.testId);
        await expect(target).toBeVisible();

        if (step.action === 'SPEED_KMH' && step.testId === 'slider-speed' && step.value !== undefined) {
          await target.fill(String(step.value));
        } else {
          await target.click();
        }
      }

      if (rule.expected.activeScreen !== undefined) {
        const titleEl = page.getByTestId('active-screen-title');
        const expectedToken = rule.expected.activeScreen === 'IGN_OFF' ? 'IGN OFF' : rule.expected.activeScreen;
        await expect(titleEl, `기대 화면: ${rule.expected.activeScreen}`).toContainText(expectedToken);
      }

      if (rule.expected.rearCameraVisible !== undefined) {
        const moduleMatrix = page.getByTestId('module-badges');
        const expectedCameraState = rule.expected.rearCameraVisible ? 'VISIBLE' : 'OCCLUDED';
        await expect(moduleMatrix, `기대 CAMERA 상태: ${expectedCameraState}`).toContainText(expectedCameraState);
      }

      if (rule.expected.usmLocked !== undefined) {
        const lockBadge = page.getByTestId('usm-lock-badge');
        if (rule.expected.usmLocked) {
          await expect(lockBadge, 'USM 조작 제한(잠금)이 작동해야 함').toContainText('USM 조작 제한 (잠금)');
        } else {
          await expect(lockBadge, 'USM 조작 가능 상태여야 함').toContainText('USM 조작 가능');
        }
      }
    });
  }
});
