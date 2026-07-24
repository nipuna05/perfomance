import { chromium } from 'playwright';

const filePath = 'C:/Users/NIPUNA~1/AppData/Local/Temp/claude/C--Users-NipunaSenanayake/36c902f9-9898-4c00-a6a0-0976be0c926b/scratchpad/flexforce-perf-dashboard.html';

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await page.goto('file:///' + filePath, { waitUntil: 'networkidle' });
  await page.emulateMedia({ media: 'print' });
  await page.setViewportSize({ width: 1123, height: 794 });
  const widths = await page.evaluate(() => {
    const tables = Array.from(document.querySelectorAll('table.detail'));
    return tables.map((t) => ({
      width: t.getBoundingClientRect().width,
      scrollWidth: t.scrollWidth,
      cols: t.querySelectorAll('th').length,
    }));
  });
  console.log(JSON.stringify(widths, null, 2));
  console.log('viewport width for reference:', 1123);
  await browser.close();
})();
