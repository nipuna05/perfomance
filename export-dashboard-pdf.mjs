import { chromium } from 'playwright';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const inputPath = process.argv[2] || path.join(__dirname, '..', '..', '..', '..', 'scratchpad', 'flexforce-perf-dashboard.html');
const outputPath = process.argv[3] || path.join(__dirname, 'reports', 'FlexForce_Performance_Dashboard.pdf');

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await page.goto(`file:///${path.resolve(inputPath).replace(/\\/g, '/')}`, { waitUntil: 'networkidle' });
  await page.pdf({
    path: outputPath,
    format: 'A4',
    landscape: true,
    printBackground: true,
    margin: { top: '12mm', bottom: '12mm', left: '8mm', right: '8mm' },
  });
  await browser.close();
  console.log('PDF written to:', outputPath);
})();
