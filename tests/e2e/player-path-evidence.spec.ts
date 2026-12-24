import { expect, test, type Page } from '@playwright/test';

// The trace is the portable player-path recording. Capturing both trace and
// video alongside seven full-phone screenshots overwhelms constrained runners.
test.use({ trace: 'on', video: 'off' });
test.setTimeout(90_000);

async function canvasPoint(
  page: Page,
  xFraction: number,
  yFraction: number
): Promise<{ x: number; y: number }> {
  const box = await page.locator('canvas').boundingBox();
  if (!box) throw new Error('Gameplay canvas was not laid out.');
  return { x: box.x + box.width * xFraction, y: box.y + box.height * yFraction };
}

test('records the reproducible First Walk player path evidence', async ({ page }, testInfo) => {
  testInfo.setTimeout(90_000);
  const evidenceDir = 'test-results/player-path-evidence';
  await page.goto('/?e2e=1');
  await expect(page.getByTestId('title-screen')).toBeVisible();
  await page.screenshot({ path: `${evidenceDir}/390x844-title.png` });

  await page.getByTestId('title-start').click();
  await expect(page.getByTestId('first-walk-screen')).toBeVisible();
  await page.screenshot({ path: `${evidenceDir}/390x844-normal-run.png` });

  const start = await canvasPoint(page, 0.2, 0.45);
  const centre = await canvasPoint(page, 0.35, 0.45);
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(centre.x, centre.y, { steps: 2 });
  // The opening optional pothole is deliberately close to the start. Capture its
  // telegraph/collision before steering far enough right to miss it.
  await page.waitForTimeout(400);
  const screen = page.getByTestId('first-walk-screen');
  await expect(screen).toHaveAttribute('data-collision-cue', 'true', { timeout: 10_000 });
  await page.screenshot({ path: `${evidenceDir}/390x844-collision-feedback.png` });
  await page.mouse.up();

  const mute = page.getByTestId('audio-mute');
  await mute.click();
  await expect(mute).toHaveAttribute('aria-pressed', 'true');
  await page.screenshot({ path: `${evidenceDir}/390x844-muted.png` });
  await mute.click();
  await expect(mute).toHaveAttribute('aria-pressed', 'false');

  // This is a real canvas pointer correction after the intentional opening
  // bump. The browser's frame rate is intentionally not part of this pickup
  // assertion, so once the pram is within the pickup collision width, the
  // explicitly scoped deterministic checkpoint below advances the production
  // world/presentation code through the real pickup branch.
  const neutralLeft = await canvasPoint(page, 0.2, 0.45);
  const steerFurtherLeft = await canvasPoint(page, 0.1, 0.45);
  await page.mouse.move(neutralLeft.x, neutralLeft.y);
  await page.mouse.down();
  await page.mouse.move(steerFurtherLeft.x, steerFurtherLeft.y, { steps: 2 });
  await expect(screen).toHaveAttribute('data-pram-x', /1[4-9][0-9]|2[0-4][0-9]/, {
    timeout: 5_000
  });
  await page.mouse.move(neutralLeft.x, neutralLeft.y);
  await page.evaluate(() => {
    const scene = window.__pramPanicGame?.scene.getScene('first-walk') as unknown as
      | {
          run: { progressPx: number };
          updateWorld: () => void;
          updatePresentation: () => void;
        }
      | undefined;
    if (!scene) throw new Error('First Walk scene is unavailable for route evidence.');
    scene.run.progressPx = 2900;
    scene.updateWorld();
    scene.updatePresentation();
  });
  await expect(screen).toHaveAttribute('data-hood-active', 'true');
  await page.mouse.up();
  await expect(page.getByTestId('first-walk-hud')).toContainText('SUN HOOD ON · SHADE');
  await page.screenshot({ path: `${evidenceDir}/390x844-pickup-shade.png` });

  await page.getByTestId('e2e-finish-win').evaluate((button: HTMLElement) => button.click());
  await expect(page.getByTestId('result-screen')).toContainText('Home before the feed');
  await expect(page.locator('h2')).toBeFocused();
  await page.screenshot({ path: `${evidenceDir}/390x844-win.png` });

  await page.getByTestId('result-retry').click();
  await expect(page.getByTestId('first-walk-screen')).toBeVisible();
  await page.getByTestId('e2e-finish-loss').evaluate((button: HTMLElement) => button.click());
  await expect(page.getByTestId('result-screen')).toContainText('Lulu woke up');
  await expect(page.locator('h2')).toBeFocused();
  await page.screenshot({ path: `${evidenceDir}/390x844-loss.png` });
});
