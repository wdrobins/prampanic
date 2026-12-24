import { expect, test, type Page } from '@playwright/test';

function captureConsoleErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('pageerror', (error) => errors.push(error.message));
  return errors;
}

async function startCanonicalFirstWalk(page: Page): Promise<void> {
  await page.goto('/?e2e=1');
  await expect(page.getByTestId('title-screen')).toBeVisible();
  await page.getByTestId('title-start').click();
  await expect(page.getByTestId('first-walk-screen')).toBeVisible();
  await expect(page.getByTestId('first-walk-hud')).toContainText('LULU:');
}

async function canvasPoint(
  page: Page,
  xFraction: number,
  yFraction: number
): Promise<{ x: number; y: number }> {
  const box = await page.locator('canvas').boundingBox();
  if (!box) throw new Error('Gameplay canvas was not laid out.');
  return { x: box.x + box.width * xFraction, y: box.y + box.height * yFraction };
}

test.describe('First Walk player path', () => {
  test('persists the manual mute control without asserting host audio output', async ({ page }) => {
    // This path deliberately reloads the PWA shell before starting Phaser; on
    // constrained CI runners that lifecycle can exceed Playwright's 30s default.
    test.setTimeout(60_000);
    await page.goto('/?e2e=1');
    const titleMute = page.getByTestId('title-audio-mute');
    await expect(titleMute).toHaveAttribute('aria-pressed', 'false');
    await titleMute.click();
    await expect(titleMute).toHaveAttribute('aria-pressed', 'true');
    await page.reload();
    await expect(page.getByTestId('title-audio-mute')).toHaveAttribute('aria-pressed', 'true');
    await page.getByTestId('title-audio-mute').click();
    await startCanonicalFirstWalk(page);
    const walkMute = page.getByTestId('audio-mute');
    await expect(walkMute).toHaveAttribute('aria-pressed', 'false');
    await walkMute.click();
    await expect(walkMute).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('first-walk-screen')).toHaveAttribute('data-audio-muted', 'true');
  });

  test('takes the title CTA into the canonical First Walk at 390×844 without console errors', async ({
    page
  }) => {
    const errors = captureConsoleErrors(page);

    await startCanonicalFirstWalk(page);
    await expect(page.locator('canvas')).toHaveAttribute('width', '390');
    await expect(page.locator('canvas')).toHaveAttribute('height', '844');
    await expect(page.getByTestId('control-steer-left')).toHaveCount(0);
    await expect(page.getByTestId('control-steer-right')).toHaveCount(0);
    await expect(page.getByTestId('shush-button')).toHaveCount(0);
    expect(
      await page
        .getByTestId('first-walk-hud')
        .evaluate((node: Element) => node.getBoundingClientRect().width)
    ).toBeLessThanOrEqual(1);
    await expect(page.getByTestId('first-walk-hud')).toContainText('Next feed');
    expect(errors).toEqual([]);
  });

  test('uses a real canvas left drag to steer and slows when the thumb lifts', async ({ page }) => {
    await startCanonicalFirstWalk(page);
    const start = await canvasPoint(page, 0.2, 0.45);
    const end = await canvasPoint(page, 0.48, 0.45);
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    await page.mouse.move(end.x, end.y, { steps: 4 });
    await expect(page.getByTestId('first-walk-screen')).toHaveAttribute('data-control-steer', '1');
    await page.mouse.up();
    await expect(page.getByTestId('first-walk-screen')).toHaveAttribute('data-control-steer', '0');
    await expect(page.getByTestId('first-walk-screen')).toHaveAttribute(
      'data-control-smooth',
      'true'
    );
  });

  test('lets the semantic pause button pause and resume the player path', async ({ page }) => {
    await startCanonicalFirstWalk(page);
    const pause = page.getByRole('button', { name: 'Pause walk' });
    await pause.click();
    await expect(page.getByTestId('first-walk-hud')).toContainText('PAUSED');
    await pause.click();
    await expect(page.getByTestId('first-walk-hud')).toContainText('Next feed');
  });

  test('uses a finger drag on the real route then exposes the actual collision cue and HUD state', async ({
    page
  }) => {
    const errors = captureConsoleErrors(page);
    await startCanonicalFirstWalk(page);

    const start = await canvasPoint(page, 0.2, 0.45);
    const centre = await canvasPoint(page, 0.35, 0.45);
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    await page.mouse.move(centre.x, centre.y, { steps: 2 });
    await page.waitForTimeout(400);
    await expect(page.getByTestId('first-walk-screen')).toHaveAttribute('data-control-steer', '1');
    await expect(page.getByTestId('first-walk-screen')).toHaveAttribute(
      'data-pram-x',
      /2[5-9][0-9]|3[0-3][0-9]/
    );
    await page.mouse.up();

    const screen = page.getByTestId('first-walk-screen');
    await expect(screen).toHaveAttribute('data-control-smooth', 'true');
    await expect(screen).toHaveAttribute('data-collision-count', '1');
    await expect(screen).toHaveAttribute('data-collision-cue', 'true');
    await expect(page.getByTestId('first-walk-hud')).toContainText('BUMP! Smooth it out');
    await page.screenshot({ path: 'test-results/first-walk-real-route-collision.png' });
    expect(errors).toEqual([]);
  });

  test('keeps right-zone shush and pram peek isolated with cooldown and cancellation cleanup', async ({
    page
  }) => {
    const errors = captureConsoleErrors(page);
    await startCanonicalFirstWalk(page);
    const right = await canvasPoint(page, 0.82, 0.42);
    await page.mouse.click(right.x, right.y);
    await expect(page.getByTestId('first-walk-screen')).toHaveAttribute(
      'data-shush-ready',
      'false'
    );
    await page.mouse.click(right.x, right.y);
    await expect(page.getByTestId('first-walk-screen')).toHaveAttribute(
      'data-shush-ready',
      'false'
    );

    const pram = await canvasPoint(page, 0.5, 0.765);
    await page.mouse.click(pram.x, pram.y);
    await expect(page.getByTestId('first-walk-screen')).toHaveAttribute('data-peek-active', 'true');
    await page
      .locator('canvas')
      .dispatchEvent('pointerdown', { pointerId: 91, clientX: right.x, clientY: right.y });
    await page
      .locator('canvas')
      .dispatchEvent('pointercancel', { pointerId: 91, clientX: right.x, clientY: right.y });
    await expect(page.getByTestId('first-walk-screen')).toHaveAttribute('data-control-steer', '0');
    expect(errors).toEqual([]);
  });

  for (const viewport of [
    { width: 360, height: 640 },
    { width: 412, height: 915 },
    { width: 900, height: 844 }
  ]) {
    test(`keeps canvas HUD and semantic pause target usable at ${viewport.width}×${viewport.height}`, async ({
      page
    }) => {
      await page.setViewportSize(viewport);
      await startCanonicalFirstWalk(page);
      const pause = page.getByRole('button', { name: 'Pause walk' });
      const box = await pause.boundingBox();
      expect(box?.width).toBeGreaterThanOrEqual(44);
      expect(box?.height).toBeGreaterThanOrEqual(44);
      expect(
        await page
          .getByTestId('first-walk-hud')
          .evaluate((node: Element) => node.getBoundingClientRect().width)
      ).toBeLessThanOrEqual(1);
      await page.screenshot({
        path: `test-results/first-walk-${viewport.width}x${viewport.height}.png`
      });
    });
  }

  test('shows the win result from the public test control', async ({ page }) => {
    const errors = captureConsoleErrors(page);

    await startCanonicalFirstWalk(page);
    await page.getByTestId('e2e-finish-win').evaluate((button: HTMLElement) => button.click());
    await expect(page.getByTestId('result-screen')).toContainText('Home before the feed');
    await expect(page.getByTestId('result-next')).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('shows loss and returns to a fresh First Walk through retry', async ({ page }) => {
    const errors = captureConsoleErrors(page);

    await startCanonicalFirstWalk(page);
    await page.getByTestId('e2e-finish-loss').evaluate((button: HTMLElement) => button.click());
    await expect(page.getByTestId('result-screen')).toContainText('Lulu woke up');
    await page.getByTestId('result-retry').click();
    await expect(page.getByTestId('first-walk-screen')).toBeVisible();
    await expect(page.getByTestId('first-walk-hud')).toContainText('LULU: Sleeping');
    expect(errors).toEqual([]);
  });
});
