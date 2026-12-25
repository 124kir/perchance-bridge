import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const [playwright, chrome] = process.argv.slice(2);
if (!playwright || !chrome) throw Error('Usage: node tests/prompt-lab.browser.mjs <Playwright module> <Chrome executable>');
const { chromium } = createRequire(import.meta.url)(playwright);
const browser = await chromium.launch({
    executablePath: chrome,
    args: ['--disable-background-networking', '--host-resolver-rules=MAP * ~NOTFOUND'],
});
try {
    const context = await browser.newContext({ serviceWorkers: 'block' });
    await context.route(/^https?:/, route => route.abort());
    const page = await context.newPage();
    await page.goto(new URL('../prompt-lab/index.html', import.meta.url).href);
    const columns = page.locator('#variants .variant');
    await columns.nth(1).waitFor();
    assert.equal(await page.locator('#scene option').count(), 5);
    assert.equal(await columns.first().locator('[data-strategy] option').count(), 5);
    assert.equal(await columns.first().locator('[data-strategy]').inputValue(), 'legacy');
    await page.locator('#scene').selectOption('market');
    const left = columns.first();
    await left.locator('[data-strategy]').selectOption('flux');
    const prompt = left.locator('[data-field=prompt]');
    assert.ok((await prompt.inputValue()).length > 40);
    await prompt.fill('A synthetic portrait under warm light');
    await page.locator('#preset').click();
    assert.match(await left.locator('.composed').inputValue(), /^A synthetic portrait under warm light, /);
    await prompt.fill('x'.repeat(2001));
    assert.equal(await left.locator('.copy').isDisabled(), true);
    await prompt.fill('A synthetic portrait under warm light');
    const downloading = page.waitForEvent('download');
    await page.locator('#export').click();
    const download = await downloading;
    const stream = await download.createReadStream();
    const chunks = [];
    for await (const chunk of stream) chunks.push(chunk);
    const report = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    assert.equal(report.version, 1);
    const entry = report.runs.find(run => run.scene === 'market' && run.strategy === 'flux' && run.column === 'A');
    assert.equal(entry?.prompt, 'A synthetic portrait under warm light');
    assert.match(entry.finalPrompt, /^A synthetic portrait under warm light, /);
    console.log('Prompt Lab: offline loading, five strategies, presets, limit and JSON export passed.');
} finally {
    await browser.close();
}
