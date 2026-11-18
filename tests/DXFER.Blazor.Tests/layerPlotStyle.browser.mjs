import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
const base = process.env.DXFER_QA_URL ?? 'http://127.0.0.1:5296';
assert.ok(['localhost', '127.0.0.1'].includes(new URL(base).hostname));
assert.ok(process.env.DXFER_QA_SOURCE && process.env.DXFER_QA_OUTPUT);
const source = await readFile(process.env.DXFER_QA_SOURCE);
const output = process.env.DXFER_QA_OUTPUT;
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const pairs = text => {
    const lines = text.replaceAll('\r', '').trimEnd().split('\n');
    return Array.from({ length: lines.length / 2 }, (_, i) => [Number(lines[i * 2]), lines[i * 2 + 1].trim()]);
};
const splines = text => {
    const records = [];
    let current;
    for (const [code, value] of pairs(text)) {
        if (code === 0) {
            current = value === 'SPLINE' ? [] : undefined;
            if (current) records.push(current);
        } else if (current && [10, 20, 30, 40, 41, 71].includes(code)) {
            const number = Number(value);
            current.push([code, number === 0 ? 0 : number]);
        }
    }
    return records;
};
const originalCurves = splines(source.toString());
assert.ok(originalCurves.length > 0);
await mkdir(output, { recursive: false });
const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome' });
const report = { sourceHash: hash(source), curves: originalCurves.length, screenshots: [], api: null };
try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
    const errors = [];
    const offOrigin = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.route('**/*', route => {
        const url = new URL(route.request().url());
        if (url.origin === new URL(base).origin || ['data:', 'blob:'].includes(url.protocol)) return route.continue();
        offOrigin.push(url.origin);
        return route.abort();
    });
    const canvas = page.locator('canvas.drawing-canvas');
    const waitCount = n => page.waitForFunction(count => document.querySelector('canvas.drawing-canvas')?.dataset.entityCount === String(count), n);
    const open = (name, buffer) => page.locator('input[type=file]').setInputFiles({ name, mimeType: 'application/dxf', buffer });
    const download = async () => {
        await page.getByRole('button', { name: 'Open application menu' }).click();
        await page.getByRole('button', { name: 'File', exact: true }).hover();
        const pending = page.waitForEvent('download');
        await page.getByRole('button', { name: 'Download DXF', exact: true }).click();
        return readFile(await (await pending).path());
    };
    await page.goto(base);
    await waitCount(0);
    await open('plot-style-flat.dxf', source);
    await waitCount(originalCurves.length);
    const first = await download();
    // Writer emits explicit unit weights; coordinates, degree and knots must stay exact.
    const geometry = curves => curves.map(curve => curve.filter(([code]) => code !== 41));
    assert.deepEqual(geometry(splines(first.toString())), geometry(originalCurves));
    const weights = curve => {
        const explicit = curve.filter(([code]) => code === 41).map(([, value]) => value);
        return explicit.length ? explicit : Array(curve.filter(([code]) => code === 10).length).fill(1);
    };
    assert.deepEqual(splines(first.toString()).map(weights), originalCurves.map(weights));
    await writeFile(`${output}/download.dxf`, first, { flag: 'wx' });
    for (const width of [1440, 390]) {
        await page.setViewportSize({ width, height: 900 });
        await page.goto(base);
        await waitCount(0);
        await open('plot-style-flat.dxf', source);
        await waitCount(originalCurves.length);
        await page.waitForTimeout(250);
        const path = `${output}/flat-${width}.png`;
        await page.screenshot({ path });
        const colors = await canvas.evaluate(c => {
            const pixels = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
            const colors = new Set();
            for (let i = 0; i < pixels.length; i += 4) colors.add(`${pixels[i]},${pixels[i + 1]},${pixels[i + 2]}`);
            return colors.size;
        });
        assert.ok(colors > 10, 'canvas contains rendered geometry');
        report.screenshots.push({ width, path, colors });
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(base);
    await waitCount(0);
    await open('roundtrip.dxf', first);
    await waitCount(originalCurves.length);
    assert.deepEqual(splines((await download()).toString()), splines(first.toString()));
    const unsafe = Buffer.from(source.toString().replace(/390\s*\r?\nF\s*\r?\n/, '347\nBAD\n'));
    assert.notEqual(hash(unsafe), hash(source));
    await open('unsafe-reference.dxf', unsafe);
    await page.locator('.dxfer-command-prompt').filter({ hasText: 'Production cleanup requires review' }).waitFor();
    assert.equal(await canvas.getAttribute('data-entity-count'), String(originalCurves.length));
    const afterRefusal = await download();
    assert.equal(hash(afterRefusal), hash(first), 'refusal preserves exact previous export');
    const normalized = await page.request.post(`${base}/api/dxfer/normalize`, {
        multipart: { dxf: { name: 'flat.dxf', mimeType: 'application/dxf', buffer: source } }
    });
    assert.equal(normalized.status(), 200);
    const result = await normalized.json();
    assert.equal(splines(result.normalizedDxf).length, originalCurves.length);
    assert.ok(result.boundingWidth > 0 && result.boundingHeight > 0);
    assert.equal(result.cutLengthInches, null);
    assert.match(result.cutLengthReviewReason, /Spline/);
    assert.deepEqual(Object.values(result.productionCleanup), [0, 0, 0, 0, 0, 0]);
    const refused = await page.request.post(`${base}/api/dxfer/normalize`, {
        multipart: { dxf: { name: 'unsafe.dxf', mimeType: 'application/dxf', buffer: unsafe } }
    });
    assert.equal(refused.status(), 400);
    assert.deepEqual(errors, []);
    assert.deepEqual(offOrigin, []);
    report.api = { boundingWidth: result.boundingWidth, boundingHeight: result.boundingHeight,
        cutLengthInches: result.cutLengthInches, cutLengthReviewReason: result.cutLengthReviewReason,
        cleanup: result.productionCleanup, refusedStatus: refused.status() };
    report.downloadHash = hash(first);
    assert.equal(hash(await readFile(process.env.DXFER_QA_SOURCE)), hash(source));
    await writeFile(`${output}/report.json`, JSON.stringify(report, null, 2), { flag: 'wx' });
    console.log('PASS local Open, exact spline export/reopen, desktop/narrow canvas, API bounds and reference refusal. No Sync callback.');
} finally {
    await browser.close();
}
