// client/icons/icon.svg → icon-192.png, icon-512.png (Playwright로 렌더). 아이콘을 바꿨을 때만 실행.
// 사용: node tools/makeIcons.cjs
const path = require('node:path');
const fs = require('node:fs');
const { chromium } = require('playwright');
(async () => {
  const dir = path.join(__dirname, '..', 'client', 'icons');
  const svg = fs.readFileSync(path.join(dir, 'icon.svg'), 'utf8');
  const browser = await chromium.launch();
  for (const size of [192, 512]) {
    const page = await browser.newPage({ viewport: { width: size, height: size } });
    await page.setContent(`<html><body style="margin:0">${svg.replace('<svg ', `<svg width="${size}" height="${size}" `)}</body></html>`);
    await page.screenshot({ path: path.join(dir, `icon-${size}.png`) });
    await page.close();
  }
  await browser.close();
  console.log('icons written');
})();
