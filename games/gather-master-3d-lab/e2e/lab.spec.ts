import { expect, test, type Page } from '@playwright/test';
import { writeFileSync } from 'node:fs';

// 휴대폰(390×844)과 iPad(820×1180) 모사 화면에서 동작 전환·터치 회전·렌더 수치를 확인하고 캡처를 남겨요.
const OUT = '../gather-master/docs/3d-lab';
const VIEWS = [
  { name: 'phone-390', width: 390, height: 844, scale: 3 },
  { name: 'ipad-820', width: 820, height: 1180, scale: 2 },
] as const;

type Stats = Record<string, number | string | boolean>;
const stats = (page: Page) => page.evaluate(() => window.__lab!.stats() as unknown as Record<string, number | string | boolean>);

for (const view of VIEWS) {
  test.describe(view.name, () => {
    test.use({ viewport: { width: view.width, height: view.height }, deviceScaleFactor: view.scale, hasTouch: true, isMobile: true });

    test(`동작 4개·생물 2개 전환, 터치 회전, 수치 기록 (${view.name})`, async ({ page }) => {
      const problems: string[] = [];
      page.on('console', (m) => { if (m.type() === 'error') problems.push(m.text()); });
      page.on('pageerror', (e) => problems.push(e.message));

      await page.goto('./');
      await expect.poll(async () => Number(await page.locator('canvas#stage').getAttribute('data-frames'))).toBeGreaterThan(30);
      const record: Record<string, Stats> = {};

      for (const action of ['idle', 'walk', 'chop', 'mine'] as const) {
        await page.locator(`[data-hero="${action}"]`).tap();
        await expect(page.locator(`[data-hero="${action}"]`)).toHaveAttribute('aria-pressed', 'true');
        if (action === 'chop' || action === 'mine') {
          const before = (await stats(page)).impacts as number;
          await expect.poll(async () => (await stats(page)).impacts as number, { timeout: 15_000 }).toBeGreaterThan(before);
        } else {
          await page.waitForTimeout(action === 'walk' ? 2500 : 1200);
        }
        await page.waitForTimeout(1100); // fps 창 1초가 지나게
        record[action] = await stats(page);
        await page.screenshot({ path: `${OUT}/${view.name}-${action}.png` });
      }

      await page.locator('[data-critter="idle"]').tap();
      await expect(page.locator('[data-critter="idle"]')).toHaveAttribute('aria-pressed', 'true');
      await page.locator('[data-critter="follow"]').tap();
      await expect(page.locator('[data-critter="follow"]')).toHaveAttribute('aria-pressed', 'true');

      // 한 손가락 끌기로 카메라가 돌아가는지(CDP 터치 이벤트)
      const az0 = (await stats(page)).azimuth as number;
      const cdp = await page.context().newCDPSession(page);
      const y = Math.round(view.height * 0.4);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 100, y }] });
      for (let i = 1; i <= 10; i++) {
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 100 + i * 18, y }] });
      }
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await page.waitForTimeout(600);
      const az1 = (await stats(page)).azimuth as number;
      expect(Math.abs(az1 - az0)).toBeGreaterThan(0.2);
      record.touchRotate = { before: az0, after: az1 };

      writeFileSync(`${OUT}/${view.name}-stats.json`, JSON.stringify(record, null, 2) + '\n');
      for (const s of Object.values(record)) {
        if (typeof s.calls === 'number') expect(s.calls).toBeLessThanOrEqual(150);
        if (typeof s.triangles === 'number') expect(s.triangles).toBeLessThanOrEqual(300_000);
      }
      expect(problems).toEqual([]);
    });
  });
}
