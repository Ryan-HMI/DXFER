import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import http from 'node:http';

const base = process.env.DXFER_QA_URL;
const sourcePath = process.env.DXFER_QA_SOURCE;
const output = process.env.DXFER_QA_OUTPUT;
assert.ok(base && sourcePath && output, 'DXFER_QA_URL, DXFER_QA_SOURCE and new DXFER_QA_OUTPUT required');
assert.ok(['localhost', '127.0.0.1'].includes(new URL(base).hostname), 'loopback candidate only');
assert.equal(new URL(base).protocol, 'http:');
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const source = await readFile(sourcePath);
const sourceHash = hash(source);
const text = source.toString('utf8');
assert.ok(Buffer.from(text).equals(source), 'source is lossless UTF-8');
const expectedHash = process.env.DXFER_QA_SOURCE_SHA256;
if (expectedHash) assert.equal(sourceHash, expectedHash);

// Keep offsets for surgical in-memory negative controls; do not retain thumbnail pairs.
function* records(dxf) {
    let offset = 0, section, current, sectionNamePending = false;
    while (offset < dxf.length) {
        let codeEnd = dxf.indexOf('\n', offset);
        if (codeEnd < 0) {
            assert.equal(dxf.slice(offset).trim(), '', 'complete DXF pairs');
            break;
        }
        const valueStart = codeEnd + 1;
        let valueEnd = dxf.indexOf('\n', valueStart);
        if (valueEnd < 0) valueEnd = dxf.length;
        const codeText = dxf.slice(offset, codeEnd).trim();
        assert.match(codeText, /^\d+$/, 'numeric DXF group code');
        const code = Number(codeText);
        const value = dxf.slice(valueStart, valueEnd).trim();
        const pair = { code, value, valueStart, valueEnd: dxf[valueEnd - 1] === '\r' ? valueEnd - 1 : valueEnd };
        offset = valueEnd + 1;
        if (code === 0) {
            if (current) yield current;
            current = undefined;
            sectionNamePending = value === 'SECTION';
            if (value === 'SECTION' || value === 'ENDSEC') section = undefined;
            else if (value !== 'EOF') current = { type: value, section, fields: [] };
        } else if (sectionNamePending && code === 2) {
            section = value;
            sectionNamePending = false;
        } else if (current && ['SPLINE', 'DICTIONARY', 'SUN'].includes(current.type)) {
            current.fields.push(pair);
        }
    }
    if (current) yield current;
}

const parsed = [...records(text)];
function splines(dxf) {
    const entities = [...records(dxf)].filter(r => r.section === 'ENTITIES');
    assert.equal(entities.length, 7, 'exactly seven source entities');
    assert.ok(entities.every(r => r.type === 'SPLINE'), 'all entities remain SPLINE');
    return entities.map(({ fields }) => {
        const numbers = code => fields.filter(p => p.code === code).map(p => {
            const number = Number(p.value);
            assert.ok(Number.isFinite(number));
            return number === 0 ? 0 : number;
        });
        const x = numbers(10), y = numbers(20), z = numbers(30), weights = numbers(41);
        assert.equal(x.length, y.length);
        assert.ok(z.length === 0 || z.length === x.length);
        assert.ok(weights.length === 0 || weights.length === x.length);
        assert.equal(numbers(71).length, 1);
        assert.equal(numbers(73)[0], x.length, 'declared control count');
        const knots = numbers(40);
        assert.equal(numbers(72)[0], knots.length, 'declared knot count');
        return { degree: numbers(71)[0], knots,
            controlPoints: x.map((v, i) => [v, y[i], z[i] ?? 0]),
            weights: weights.length ? weights : x.map(() => 1) };
    });
}
const originalCurves = splines(text);
const dictionary = parsed.find(r => r.section === 'OBJECTS' && r.type === 'DICTIONARY'
    && r.fields.some(p => p.code === 330 && p.value === '0'));
assert.ok(dictionary, 'owned root dictionary exists');
const rootKey = dictionary.fields.find(p => p.code === 3);
const sun = parsed.find(r => r.section === 'OBJECTS' && r.type === 'SUN');
assert.ok(rootKey && sun, 'root key and SUN metadata exist in exact source');
const sunOwner = sun.fields.find(p => p.code === 330);
assert.ok(sunOwner && sunOwner.value !== '0');
const mutate = (pair, value) => Buffer.from(text.slice(0, pair.valueStart) + value + text.slice(pair.valueEnd));
const negatives = [
    { name: 'unknown-root-key', bytes: mutate(rootKey, 'DXFER_QA_UNSUPPORTED_ROOT') },
    { name: 'sun-bad-owner', bytes: mutate(sunOwner, '0') }
];
for (const negative of negatives) {
    assert.notEqual(hash(negative.bytes), sourceHash);
    assert.deepEqual(splines(negative.bytes.toString()), originalCurves, 'negative changes metadata only');
}

await mkdir(output, { recursive: false, mode: 0o700 });
const save = (name, data) => writeFile(output + '/' + name, data, { flag: 'wx', mode: 0o600 });
const report = { candidateUrl: base, installedBuildClaim: false,
    syncFixture: 'unsigned synthetic loopback HTTP download, exact source bytes',
    realCustomerSaveToSyncTested: false, saveToSync: false,
    screenshotsUseDefaultPaletteState: true, sourcePath, sourceHash,
    sourceBytes: source.length, splineCount: originalCurves.length, screenshots: [], local: [], sync: [],
    negatives: [], downloads: [], callbacks: [], pageErrors: [], offOrigin: [] };
await save('started.json', JSON.stringify({ ...report, startedUtc: new Date().toISOString() }, null, 2));
const token = 'unsigned-synthetic-display-metadata-download-only';
const fixture = http.createServer(async (req, res) => {
    if (req.method !== 'GET') {
        report.callbacks.push({ method: req.method, url: req.url });
        for await (const chunk of req) { /* Never accept writes, even to the synthetic fixture. */ }
        return res.writeHead(403).end('Read-only synthetic fixture');
    }
    const url = new URL(req.url, 'http://127.0.0.1');
    if (url.pathname !== '/source.dxf' || url.searchParams.get('editToken') !== token)
        return res.writeHead(404).end();
    report.downloads.push({ path: url.pathname, bytes: source.length, sha256: sourceHash });
    res.writeHead(200, { 'Content-Type': 'application/dxf', 'Content-Length': source.length,
        'Content-Disposition': 'attachment; filename="surface-flattened.dxf"', 'Cache-Control': 'no-store' }).end(source);
});
await new Promise((resolve, reject) => { fixture.once('error', reject); fixture.listen(0, '127.0.0.1', resolve); });
const fixtureBase = 'http://127.0.0.1:' + fixture.address().port;
const launch = normalize => base + '/?' + new URLSearchParams({
    syncBaseUrl: fixtureBase, artifactId: '1', jobId: 'display-metadata-loopback-qa',
    editToken: token, downloadUrl: fixtureBase + '/source.dxf?editToken=' + token,
    autoNormalize: String(normalize), saveToSync: 'false'
});
let browser, page;
try {
    const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
    browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome' });
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true,
        serviceWorkers: 'block' });
    await context.route('**/*', route => {
        const url = new URL(route.request().url());
        if (url.origin === new URL(base).origin || ['blob:', 'data:'].includes(url.protocol)) return route.continue();
        report.offOrigin.push(url.origin);
        return route.abort();
    });
    page = await context.newPage();
    page.setDefaultTimeout(120_000);
    page.on('pageerror', error => report.pageErrors.push(error.message));
    const canvas = page.locator('canvas.drawing-canvas');
    const waitCount = count => page.waitForFunction(n =>
        document.querySelector('canvas.drawing-canvas')?.dataset.entityCount === String(n), count, { timeout: 120_000 });
    const open = (name, buffer) => page.locator('input[type=file]').setInputFiles({ name, mimeType: 'application/dxf', buffer });
    const download = async () => {
        await page.getByRole('button', { name: 'Open application menu' }).click();
        await page.getByRole('button', { name: 'File', exact: true }).hover();
        const pending = page.waitForEvent('download');
        await page.getByRole('button', { name: 'Download DXF', exact: true }).click();
        const file = await pending;
        return { bytes: await readFile(await file.path()), name: file.suggestedFilename() };
    };
    const pixels = () => canvas.evaluate(c => {
        const data = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
        const colors = new Set();
        let geometryPixels = 0, minX = c.width, minY = c.height, maxX = -1, maxY = -1;
        for (let i = 0; i < data.length; i += 4) {
            const [r, g, b] = data.subarray(i, i + 3);
            colors.add(r + ',' + g + ',' + b);
            // Default geometry stroke #94a3b8, distinct from background and red/green origin axes.
            if (r >= 90 && r <= 155 && g >= 100 && g <= 175 && b >= 120 && b <= 195
                && g > r && b > g && b - r < 65) {
                const x = (i / 4) % c.width, y = Math.floor(i / 4 / c.width);
                geometryPixels++; minX = Math.min(minX, x); maxX = Math.max(maxX, x);
                minY = Math.min(minY, y); maxY = Math.max(maxY, y);
            }
        }
        const box = c.getBoundingClientRect();
        return { width: c.width, height: c.height, colors: colors.size, geometryPixels,
            geometryBounds: { minX, minY, maxX, maxY },
            visible: box.width > 100 && box.height > 100 && box.left >= 0 && box.right <= innerWidth + 1 };
    });
    const screenshot = async name => {
        await page.getByRole('button', { name: 'Fit', exact: true }).click();
        await page.mouse.move(2, 2);
        await page.waitForTimeout(250);
        const metrics = await pixels();
        assert.ok(metrics.visible && metrics.colors > 10 && metrics.geometryPixels > 100, 'visible nonblank spline canvas');
        const bounds = metrics.geometryBounds;
        assert.ok(bounds.maxX - bounds.minX > 40 && bounds.maxY - bounds.minY > 40, 'geometry spans both axes');
        assert.ok(bounds.minX > 1 && bounds.minY > 1 && bounds.maxX < metrics.width - 2
            && bounds.maxY < metrics.height - 2, 'fitted spline geometry is not cropped');
        const path = output + '/' + name + '.png';
        await page.screenshot({ path });
        report.screenshots.push({ path, ...metrics });
    };
    const normalize = bytes => page.request.post(base + '/api/dxfer/normalize', {
        timeout: 120_000, multipart: { dxf: { name: 'surface-flattened.dxf', mimeType: 'application/dxf', buffer: bytes } }
    });

    console.log('API normalize: exact source bytes=' + source.length);
    const apiResponse = await normalize(source);
    assert.equal(apiResponse.status(), 200, '30 MB source accepted by API');
    const api = await apiResponse.json();
    const normalizedCurves = splines(api.normalizedDxf);
    const basis = curves => curves.map(({ degree, knots, weights }) => ({ degree, knots, weights }));
    assert.deepEqual(basis(normalizedCurves), basis(originalCurves), 'normalization preserves exact spline basis');
    assert.ok(api.boundingWidth > 0 && api.boundingHeight > 0);
    assert.equal(api.cutLengthInches, null);
    assert.equal(api.closedContourCount, null);
    assert.match(api.cutLengthReviewReason, /Spline/);
    assert.match(api.contourReviewReason, /Spline/);
    assert.ok(Object.values(api.productionCleanup).every(value => value === 0));
    await save('api-normalized.dxf', api.normalizedDxf);
    report.api = { status: apiResponse.status(), boundingWidth: api.boundingWidth, boundingHeight: api.boundingHeight,
        rotationDegrees: api.rotationDegrees, originShiftX: api.originShiftX, originShiftY: api.originShiftY,
        cutLengthInches: api.cutLengthInches, cutLengthReviewReason: api.cutLengthReviewReason,
        closedContourCount: api.closedContourCount, contourReviewReason: api.contourReviewReason,
        productionCleanup: api.productionCleanup, normalizedHash: hash(api.normalizedDxf) };
    await apiResponse.dispose();

    let first;
    for (const width of [1440, 390]) {
        console.log('Local upload/display/download/reopen: width=' + width);
        await page.setViewportSize({ width, height: 900 });
        await page.goto(base);
        await waitCount(0);
        const blank = await pixels();
        await open('surface-flattened.dxf', source);
        await waitCount(7);
        await screenshot('local-' + width);
        assert.ok(report.screenshots.at(-1).geometryPixels > blank.geometryPixels + 100, 'geometry exceeds empty canvas');
        const exported = await download();
        assert.deepEqual(splines(exported.bytes.toString()), originalCurves, 'exact source knots/control points/weights');
        first ??= exported.bytes;
        assert.equal(hash(exported.bytes), hash(first), 'viewport does not alter export');
        await save('local-' + width + '.dxf', exported.bytes);
        await page.goto(base);
        await waitCount(0);
        await open('roundtrip.dxf', exported.bytes);
        await waitCount(7);
        assert.deepEqual(splines((await download()).bytes.toString()), originalCurves, 'reopen is exact');
        report.local.push({ width, exportedHash: hash(exported.bytes), reopenedExact: true });
    }

    await page.setViewportSize({ width: 1440, height: 900 });
    for (const negative of negatives) {
        console.log('Metadata refusal/preserved drawing: ' + negative.name);
        await page.goto(base);
        await waitCount(0);
        await open('retained.dxf', first);
        await waitCount(7);
        assert.equal(await page.locator('.dxfer-command-prompt').filter({ hasText: 'Production cleanup requires review' }).count(), 0);
        const before = await download();
        await open(negative.name + '.dxf', negative.bytes);
        await page.locator('.dxfer-command-prompt').filter({ hasText: 'Production cleanup requires review' }).waitFor();
        assert.equal(await canvas.getAttribute('data-entity-count'), '7');
        const after = await download();
        assert.equal(hash(after.bytes), hash(before.bytes), 'refusal retains exact previous export');
        assert.equal(after.name, before.name, 'refusal does not relabel drawing');
        const refused = await normalize(negative.bytes);
        assert.equal(refused.status(), 400);
        const refusal = await refused.json();
        assert.match(refusal.error, /Production cleanup requires review/);
        assert.ok(!('normalizedDxf' in refusal));
        report.negatives.push({ name: negative.name, mutatedHash: hash(negative.bytes), apiStatus: refused.status(),
            retainedExportHash: hash(after.bytes), retainedFilename: after.name });
        await refused.dispose();
        await page.screenshot({ path: output + '/' + negative.name + '.png' });
    }

    for (const autoNormalize of [false, true]) {
        for (const width of [1440, 390]) {
            console.log('Synthetic Sync download: normalize=' + autoNormalize + ' width=' + width);
            await page.setViewportSize({ width, height: 900 });
            const beforeRequests = report.downloads.length;
            await page.goto(launch(autoNormalize));
            await waitCount(7);
            assert.equal(report.downloads.length, beforeRequests + 1, 'server downloaded exact fixture once');
            assert.equal(await page.locator('.dxfer-sync-control-bar [role=status]').textContent(), 'External save only');
            assert.equal(await page.locator('.dxfer-sync-send-button').count(), 0);
            assert.equal(await page.getByRole('button', { name: 'Save to Sync', exact: true, includeHidden: true }).count(), 0);
            await screenshot('sync-' + autoNormalize + '-' + width);
            const exported = await download();
            const expected = autoNormalize ? normalizedCurves : originalCurves;
            assert.deepEqual(splines(exported.bytes.toString()), expected, 'Sync geometry matches exact corresponding import path');
            await save('sync-' + autoNormalize + '-' + width + '.dxf', exported.bytes);
            await page.goto(base);
            await waitCount(0);
            await open('sync-roundtrip.dxf', exported.bytes);
            await waitCount(7);
            assert.deepEqual(splines((await download()).bytes.toString()), expected, 'Sync export/reopen is exact');
            report.sync.push({ width, autoNormalize, source: 'download', fixtureBytes: source.length,
                exportedHash: hash(exported.bytes), reopenedExact: true });
        }
    }
    assert.deepEqual(report.callbacks, [], 'zero Sync writes, including to fake Sync');
    assert.deepEqual(report.pageErrors, []);
    assert.deepEqual(report.offOrigin, []);
    assert.equal(hash(await readFile(sourcePath)), sourceHash, 'original source remains untouched');
    report.originalSourcePreserved = true;
    report.passed = true;
    report.completedUtc = new Date().toISOString();
    await save('report.json', JSON.stringify(report, null, 2));
    console.log('PASS exact 7-spline local/API/Sync-download replay; desktop/narrow pixel proof; export/reopen; two safe refusals; zero Sync writes.');
    console.log('Evidence: ' + output);
} catch (error) {
    report.passed = false;
    report.failure = error.stack ?? String(error);
    if (page && !page.isClosed()) await page.screenshot({ path: output + '/failure.png' }).catch(() => {});
    await save('failure.json', JSON.stringify(report, null, 2));
    throw error;
} finally {
    await browser?.close();
    fixture.closeAllConnections();
    await new Promise(resolve => fixture.close(resolve));
    assert.equal(hash(await readFile(sourcePath)), sourceHash, 'original source hash unchanged after run');
}
