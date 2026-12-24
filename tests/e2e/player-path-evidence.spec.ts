import { expect, test, type Page } from '@playwright/test';

// The trace is the portable player-path recording. Capturing both trace and
// video alongside seven full-phone screenshots overwhelms constrained runners.
test.use({ trace: 'on', video: 'off' });
test.setTimeout(180_000);

async function canvasPoint(
  page: Page,
  xFraction: number,
  yFraction: number
): Promise<{ x: number; y: number }> {
  const box = await page.locator('canvas').boundingBox();
  if (!box) throw new Error('Gameplay canvas was not laid out.');
  return { x: box.x + box.width * xFraction, y: box.y + box.height * yFraction };
}

async function startFirstWalk(page: Page): Promise<void> {
  // Accelerated simulated time keeps this normal public-input route practical
  // when the configured two CI workers share a constrained browser runner.
  await page.goto('/?e2e=1&timeScale=max');
  await expect(page.getByTestId('title-screen')).toBeVisible();
  await page.getByTestId('title-start').click();
  await expect(page.getByTestId('first-walk-screen')).toBeVisible();
}

async function steerAlongPublicRoute(page: Page, xFraction: number): Promise<void> {
  const start = await canvasPoint(page, 0.3, 0.7);
  const destination = await canvasPoint(page, xFraction, 0.7);
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(destination.x, destination.y, { steps: 2 });
}

async function selectSmoothPaceWithPublicTap(page: Page): Promise<void> {
  // A left-zone pointer tap travels through the same canvas pointerdown/up
  // handlers as a player releasing a drag, selecting the normal smooth pace
  // before the accelerated evidence clock can advance a pushed route.
  const point = await canvasPoint(page, 0.3, 0.7);
  await page.mouse.click(point.x, point.y);
}

test.describe('natural public-pointer outcomes', () => {
  test.describe.configure({ mode: 'serial' });

  test('records a natural public-pointer First Walk win', async ({ page }) => {
    const evidenceDir = 'test-results/player-path-evidence';
    await startFirstWalk(page);
    await page.screenshot({ path: `${evidenceDir}/390x844-normal-run.png` });
    const screen = page.getByTestId('first-walk-screen');

    // Move left via the actual canvas control and keep that public pointer held
    // for the full route. This naturally avoids the centre pothole and kerb.
    await steerAlongPublicRoute(page, 0.1);
    await expect(screen).toHaveAttribute('data-control-steer', '-1');
    await expect(page.getByTestId('result-screen')).toContainText('Home before the feed', {
      timeout: 75_000
    });
    await page.mouse.up();
    await expect(page.locator('h2')).toBeFocused();
    await page.screenshot({ path: `${evidenceDir}/390x844-win.png` });
  });

  test('records a natural public-pointer First Walk loss when the feed clock expires', async ({
    page
  }) => {
    const evidenceDir = 'test-results/player-path-evidence';
    await startFirstWalk(page);
    // A real left-zone tap selects the normal smooth pace. That path is
    // deliberately safe but too slow to beat the live feed clock.
    await selectSmoothPaceWithPublicTap(page);
    await expect(page.getByTestId('first-walk-screen')).toHaveAttribute(
      'data-control-smooth',
      'true'
    );
    await expect(page.getByTestId('result-screen')).toContainText('Lulu woke up', {
      timeout: 60_000
    });
    await expect(page.locator('h2')).toBeFocused();
    await page.screenshot({ path: `${evidenceDir}/390x844-loss.png` });
  });
});
