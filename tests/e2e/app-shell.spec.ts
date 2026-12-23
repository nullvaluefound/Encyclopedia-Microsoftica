import {startAtlas} from './navigation';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { expect, type Page, test } from '@playwright/test';
import { contentSecurityPolicy } from '../../config/security-headers';

const axePath = createRequire(import.meta.url).resolve('axe-core/axe.min.js');
const expectedDigest = readFileSync(new URL('../../src/generated/content/file-open.digest.txt', import.meta.url), 'utf8').trim();

const metadata = JSON.parse(readFileSync(new URL('../../content/packs/file-open/pack.json', import.meta.url), 'utf8'));
const fixtures = [
  { name: 'wide', width: 1440, height: 900 },
  { name: 'compact', width: 1280, height: 800 },
  { name: 'desktop-boundary', width: 1200, height: 720 },
  { name: 'tablet-boundary', width: 1199, height: 800 },
  { name: 'tablet', width: 768, height: 1024 },
  { name: 'two-hundred-percent-reflow', width: 640, height: 800 },
  { name: 'phone', width: 390, height: 844 },
  { name: 'four-hundred-percent-reflow', width: 320, height: 800 },
] as const;

async function expectNoAxeViolations(page: Page) {
  const violations = await page.evaluate(async () => {
    const axe = (window as unknown as {
      axe: { run: (root: Document, options: { runOnly: string[] }) => Promise<{ violations: unknown[] }> };
    }).axe;
    return (await axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] })).violations;
  });
  expect(violations).toEqual([]);
}

test('production response and runtime remain local and capability-constrained', async ({ page, baseURL }) => {
  const requests: Array<{ method: string; url: string }> = [];
  page.on('request', (request) => requests.push({ method: request.method(), url: request.url() }));
  const outstanding=new Set<object>();
  let last=Date.now();
  page.on('request',r=>{outstanding.add(r);last=Date.now();});
  page.on('requestfinished',r=>{outstanding.delete(r);last=Date.now();});
  page.on('requestfailed',r=>{outstanding.delete(r);last=Date.now();});
  const [response]=await Promise.all([
    page.waitForResponse(r=>r.request().isNavigationRequest()),startAtlas(page),
  ]);
  await expect(page.locator('.cm-content')).toBeVisible();
  // Canonical hash replacement can interrupt a browser's lifecycle event.
  // Keep watching the real network through startup and 500 ms of quiet.
  await expect.poll(()=>outstanding.size===0&&Date.now()-last>=500).toBe(true);

  expect(response?.headers()['content-security-policy']).toBe(contentSecurityPolicy);
  for (const request of requests) {
    const url = new URL(request.url);
    expect(url.origin).toBe(baseURL);
    expect(request.method).toBe('GET');
    expect(url.pathname === '/' || url.pathname === '/atlas.svg' || url.pathname.startsWith('/assets/')).toBe(true);
  }
  const serviceWorkerCount = await page.evaluate(async () =>
    'serviceWorker' in navigator ? (await navigator.serviceWorker.getRegistrations()).length : 0,
  );
  expect(serviceWorkerCount).toBe(0);
  const releaseIdentity = page.locator('[data-content-digest]');
  await expect(releaseIdentity).toHaveAttribute('data-content-digest', expectedDigest);
  await expect(releaseIdentity).toContainText(`${metadata.packId}@${metadata.version}`);
  await expect(releaseIdentity).toContainText('Schema 1');
  await expect(releaseIdentity).toContainText('App 1.0.0');
  await expect(releaseIdentity).toContainText(expectedDigest.slice(0, 19));
});

test('landmarks, DOM order, and keyboard flow form a coherent shell', async ({ page }) => {
  await startAtlas(page);

  await expect(page.getByRole('banner')).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Primary navigation' })).toBeVisible();
  await expect(page.getByRole('main')).toBeVisible();
  await expect(page.getByRole('complementary')).toBeVisible();
  await expect(page.getByRole('contentinfo')).toBeVisible();
  await expect(page.locator('#top')).toHaveCount(1);
  expect(await page.locator('[data-region]').evaluateAll((elements) => elements.map((element) => element.getAttribute('data-region')))).toEqual([
    'skip',
    'header',
    'nav',
    'context',
    'main',
    'aside',
    'footer',
  ]);

  const skipLink = page.getByRole('link', { name: 'Skip to workbench' });
  await skipLink.focus();
  await expect(skipLink).toBeFocused();
  const focusStyle = await skipLink.evaluate((element) => {
    const style = getComputedStyle(element);
    return { style: style.outlineStyle, width: Number.parseFloat(style.outlineWidth) };
  });
  expect(focusStyle.style).not.toBe('none');
  expect(focusStyle.width).toBeGreaterThanOrEqual(2);
  const brandLink = page.getByRole('link', { name: 'Encyclopedia Microsoftica home' });
  const exploreLink = page.getByRole('link', { name: 'Explore' });
  expect(await brandLink.evaluate((element) => element.tabIndex)).toBe(0);
  expect(await exploreLink.evaluate((element) => element.tabIndex)).toBe(0);
  await skipLink.press('Enter');
  await expect(page.getByRole('main')).toBeFocused();
});

for (const fixture of fixtures) {
  test(`${fixture.name} fixture preserves reflow, target size, pane access, and accessibility`, async ({ page }) => {
    await page.setViewportSize({ width: fixture.width, height: fixture.height });
    await page.addInitScript({ path: axePath });
    await startAtlas(page);
    const workbench = page.getByRole('main');
    await expect(workbench).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
    await expectNoAxeViolations(page);

    if (fixture.width < 1200) {
      const contextButton = page.getByRole('button', { name: 'Dossier' });
      const position=page.locator('.context-strip .trace-position');
      await expect(position).toBeVisible();
      await expect(position).toHaveText(/^Trace 1\/8\s*Applications$/);
      await expect(page.getByText('Clean', { exact: true })).toBeVisible();
      const switcherBox = await contextButton.boundingBox();
      expect((switcherBox?.x ?? fixture.width) + (switcherBox?.width ?? 1)).toBeLessThanOrEqual(fixture.width);
      await contextButton.focus();
      await contextButton.press('Enter');
      await expect(workbench).toBeVisible();
      await expect(page.getByRole('complementary')).toBeVisible();
      await expect(contextButton).toBeFocused();
      await expectNoAxeViolations(page);

      const skipLink = page.getByRole('link', { name: 'Skip to workbench' });
      await skipLink.focus();
      await skipLink.press('Enter');
      await expect(workbench).toBeVisible();
      await expect(workbench).toBeFocused();

      const menu = page.getByRole('button', { name: /^Menu/ });
      await menu.click();
      const learnLink = page.getByRole('link', { name: 'Learn' });
      await learnLink.click();
      await expect(menu).toContainText('Learn');
      await expect(page.locator('#learning-preview')).toBeVisible();
      await expect(page.locator('#learning-preview')).toBeFocused();
      await expect(page).toHaveURL(/#\/learn\//);
      await expectNoAxeViolations(page);

      await menu.click();
      await page.getByRole('link', { name: 'Explore', exact: true }).click();
      await expect(page.locator('#architecture-workspace')).toBeVisible();
    } else {
      await expect(page.getByRole('complementary')).toBeVisible();
    }

    const interactiveTargets = page.locator('button:not(:disabled):visible, a:visible');
    // Use actual CSS pixels, avoiding the sub-1/1000px precision noise in
    // Firefox's protocol conversion from frame-relative bounding boxes.
    const smallTargets = await interactiveTargets.evaluateAll((targets) => targets.flatMap((target) => {
      const {width,height} = target.getBoundingClientRect();
      return Math.round(Math.min(width,height)*1000) < 44000 ? [{ text: target.textContent, width, height }] : [];
    }));
    expect(smallTargets).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  });
}

test('assisted display preferences retain meaning and focus', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce', forcedColors: 'active' });
  await page.setViewportSize({ width: 390, height: 844 });
  await startAtlas(page);

  await expect(page.getByText('Windows atlas ready')).toBeVisible();
  const contextButton = page.getByRole('button', { name: 'Dossier' });
  await contextButton.focus();
  await contextButton.press('Enter');
  await expect(page.getByRole('main')).toBeVisible();
  await expect(page.getByRole('complementary')).toBeVisible();
  await expect(contextButton).toBeFocused();
});
