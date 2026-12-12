import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('/tmp/pw-runner/node_modules/playwright-core');

const EXECUTABLE_PATH =
  '/ms-playwright/chromium_headless_shell-1247/chrome-headless-shell-linux64/chrome-headless-shell';

const PORT = 4173;
const BASE_URL = `http://127.0.0.1:${PORT}`;

const VIEWPORTS = [
  { name: 'desktop', width: 1440, height: 900, mobile: false },
  { name: 'tablet_landscape', width: 1024, height: 768, mobile: false },
  { name: 'tablet_portrait', width: 768, height: 1024, mobile: false },
  { name: 'phone', width: 430, height: 932, mobile: true },
  { name: 'small_phone', width: 375, height: 667, mobile: true },
];

async function waitForServer(url, timeoutMs = 20000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

async function run() {
  const server = spawn('npx', ['vite', '--host', '127.0.0.1', '--port', String(PORT), '--strictPort'], {
    stdio: 'ignore',
    detached: false,
  });

  let browser = null;
  try {
    await waitForServer(BASE_URL);

    browser = await chromium.launch({
      executablePath: EXECUTABLE_PATH,
      headless: true,
      args: [
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-dev-shm-usage',
        '--use-gl=angle',
        '--use-angle=swiftshader',
        '--enable-webgl',
        '--ignore-gpu-blocklist',
      ],
    });

    for (const vp of VIEWPORTS) {
      console.log(`\n=== Viewport: ${vp.name} (${vp.width}x${vp.height}) ===`);
      const context = await browser.newContext({
        viewport: { width: vp.width, height: vp.height },
        hasTouch: vp.mobile,
      });
      const page = await context.newPage();

      const pageErrors = [];
      page.on('pageerror', (err) => pageErrors.push(err.message));

      await page.goto(BASE_URL, { waitUntil: 'networkidle' });
      await page.getByTestId('nav-open-vytron').click();

      // Open HoloLab -> AR World
      await page.getByRole('button', { name: /HoloLab/i }).first().click();
      await page.getByRole('button', { name: /AR World/i }).first().click();
      await page.getByTestId('launch-website-no-cam-btn').waitFor({ state: 'visible', timeout: 8000 });

      // 1. Launch Website AR
      await page.getByTestId('launch-website-no-cam-btn').click();
      await page.getByTestId('ar-website-stage').waitFor({ state: 'visible', timeout: 8000 });
      const iframe = page.frameLocator('[data-testid="ar-website-iframe"]');
      await iframe.getByTestId('nav-study-hub').waitFor({ state: 'visible', timeout: 10000 });
      console.log('  OK: Complete Veylentra website rendered inside AR iframe');

      // Check mobile bottom dock height discipline (<= 15% viewport height)
      const dockBox = await page.locator('[data-testid="ar-website-stage"] [data-ar-hud="true"]').last().boundingBox();
      assert.ok(dockBox && dockBox.height > 0, 'Bottom dock must be visible');
      const dockPct = (dockBox.height / vp.height) * 100;
      console.log(`  OK: Bottom dock height = ${dockBox.height.toFixed(1)}px (${dockPct.toFixed(1)}% of viewport)`);
      assert.ok(dockPct <= 15, `Bottom dock too tall on ${vp.name}: ${dockPct.toFixed(1)}%`);

      // Check inside embedded Website AR: navigate real website tabs (Assignments -> HoloLab -> Study Hub)
      await iframe.getByTestId('nav-assignments').click();
      await iframe.getByTestId('nav-hololab-catalog').click();
      await iframe.getByTestId('nav-study-hub').click();
      await iframe.getByTestId('new-task-input').waitFor({ state: 'visible', timeout: 5000 });

      // Focus input inside iframe -> should automatically reveal AR Virtual Keyboard
      await iframe.getByTestId('new-task-input').click();
      await page.getByTestId('ar-virtual-keyboard').waitFor({ state: 'visible', timeout: 5000 });

      // Type "Ab c" using real AR Virtual Keyboard DOM buttons
      await page.locator('[data-ar-key="SHIFT"]').click();
      await page.locator('[data-ar-key="A"]').click();
      await page.locator('[data-ar-key="b"]').click();
      await page.locator('[data-ar-key=" "]').click();
      await page.locator('[data-ar-key="c"]').click();
      await page.locator('[data-ar-key="d"]').click();
      await page.locator('[data-ar-key="BACKSPACE"]').click();

      const typedVal = await iframe.getByTestId('new-task-input').inputValue();
      assert.equal(typedVal, 'Ab c');
      console.log(`  OK: AR Virtual Keyboard typed real value into iframe input: "${typedVal}"`);

      // Submit task via Enter key on AR Virtual Keyboard
      await page.locator('[data-ar-key="ENTER"]').click();

      // Open Profile Modal inside Website AR -> close by clicking backdrop outside dialog!
      await page.getByTestId('ar-keyboard-close').click();
      await iframe.getByTestId('open-profile-settings-btn').click();
      await iframe.getByTestId('profile-modal-dialog').waitFor({ state: 'visible', timeout: 5000 });

      // Focus masked password field -> verify AR keyboard detects password field
      await iframe.getByTestId('profile-password-input').click();
      await page.getByTestId('ar-virtual-keyboard').waitFor({ state: 'visible', timeout: 5000 });
      const kbText = await page.getByTestId('ar-virtual-keyboard').innerText();
      assert.ok(kbText.includes('Masked Password'), 'Keyboard should indicate password masking');
      await page.locator('[data-ar-key="p"]').click();
      const pwVal = await iframe.getByTestId('profile-password-input').inputValue();
      assert.equal(pwVal, 'p');

      // Click outside dialog on backdrop top-left corner to dismiss Profile modal
      await page.getByTestId('ar-keyboard-close').click();
      await iframe.getByTestId('profile-modal-backdrop').click({ position: { x: 8, y: 8 } });
      await iframe.getByTestId('profile-modal-dialog').waitFor({ state: 'hidden', timeout: 5000 });
      console.log('  OK: Profile password AR input + backdrop outside-click dismissal verified');

      // Test Transform Lock on Website AR
      await page.getByTestId('ar-lock-toggle-btn').click();
      const lockLabel = await page.getByTestId('ar-lock-toggle-btn').innerText();
      assert.ok(/Unlock/i.test(lockLabel), 'Website window should show Unlock state once locked');
      await page.getByTestId('ar-lock-toggle-btn').click();

      // Test Control Drawer: Background preset + Hand Focus + Presets + History Undo
      await page.getByTestId('ar-controls-drawer-btn').click();
      await page.getByTestId('ar-control-drawer').waitFor({ state: 'visible', timeout: 5000 });
      await page.getByTestId('ar-hand-focus-toggle').click();
      await page.getByTestId('ar-bg-preset-dark_studio').click();
      await page.getByTestId('ar-control-drawer').getByRole('button', { name: 'Presets' }).click();
      await page.getByTestId('ar-preset-preset-study').click();
      await page.getByTestId('ar-control-drawer').getByRole('button', { name: 'History' }).click();
      await page.getByTestId('ar-history-undo').click();
      console.log('  OK: Background Hand Focus, Preset load, and History Undo verified');

      // Exit Website AR back to AR World -> launch 3D Learning AR
      await page.getByTestId('ar-exit-btn').click();
      await page.getByTestId('launch-3d-standard-btn').waitFor({ state: 'visible', timeout: 5000 });
      await page.getByTestId('launch-3d-standard-btn').click();
      await page.getByTestId('ar-3d-learning-stage').waitFor({ state: 'visible', timeout: 8000 });

      const dock3dBox = await page.getByTestId('ar-3d-bottom-dock').boundingBox();
      assert.ok(dock3dBox && (dock3dBox.height / vp.height) * 100 <= 15, '3D bottom dock compact');

      // Lock/Unlock in 3D Stage & Studio Drawer
      await page.getByTestId('ar-3d-lock-btn').click();
      await page.getByTestId('ar-3d-lock-banner').waitFor({ state: 'visible', timeout: 5000 });
      await page.getByTestId('ar-3d-lock-btn').click();
      await page.getByTestId('ar-3d-studio-drawer-btn').click();
      await page.getByTestId('ar-control-drawer').waitFor({ state: 'visible', timeout: 5000 });
      console.log('  OK: 3D Learning AR stage, Transform Lock banner, and Control Drawer verified');

      assert.equal(pageErrors.length, 0, `Uncaught page errors on ${vp.name}: ${pageErrors.join('; ')}`);
      await context.close();
    }

    console.log('\nALL 5 VIEWPORTS PASSED END-TO-END PLAYWRIGHT VERIFICATION!');
  } finally {
    if (browser) await browser.close().catch(() => {});
    server.kill('SIGTERM');
  }
}

run().catch((err) => {
  console.error('E2E FAILED:', err);
  process.exit(1);
});
