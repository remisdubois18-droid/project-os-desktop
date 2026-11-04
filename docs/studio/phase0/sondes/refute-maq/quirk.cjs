const { chromium } = require('/home/user/project-os-desktop/node_modules/playwright');
(async () => {
  const b = await chromium.launch();
  for (const f of process.argv.slice(2)) {
    const p = await (await b.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
    await p.goto('file://' + f + '#comparer'); await p.waitForTimeout(150);
    console.log(f.split('/').pop(), await p.evaluate(() => ({ mode: document.compatMode, td: getComputedStyle(document.querySelector('.table td')).fontSize, th: getComputedStyle(document.querySelector('.table th')).fontSize, body: getComputedStyle(document.body).fontSize, h: document.documentElement.scrollHeight })));
  }
  await b.close();
})();
