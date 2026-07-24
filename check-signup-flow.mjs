import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const creds = JSON.parse(fs.readFileSync(path.join(__dirname, '.credentials.local.json'), 'utf-8'));

(async () => {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
  const page = await context.newPage();

  await page.goto(`${creds.baseUrl}/sign-in`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1000);

  const bodyText = await page.locator('body').innerText();
  console.log('=== Sign-in page visible text ===');
  console.log(bodyText.slice(0, 1500));

  const links = await page.locator('a').evaluateAll(els => els.map(e => ({ text: e.textContent?.trim(), href: e.getAttribute('href') })));
  console.log('\n=== Links on sign-in page ===');
  console.log(JSON.stringify(links.filter(l => l.text || l.href), null, 2));

  const buttons = await page.locator('button').evaluateAll(els => els.map(e => e.textContent?.trim()).filter(Boolean));
  console.log('\n=== Buttons on sign-in page ===');
  console.log(JSON.stringify(buttons, null, 2));

  await browser.close();
})();
