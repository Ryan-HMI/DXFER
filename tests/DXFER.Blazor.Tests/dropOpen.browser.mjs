import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? "playwright");
const url = new URL(process.env.DXFER_QA_URL ?? "http://127.0.0.1:5037");
assert.ok(["localhost", "127.0.0.1"].includes(url.hostname));

const line = [0, "LINE", 8, "0", 10, 2, 20, 3, 11, 12, 21, 3];
const circle = [0, "CIRCLE", 8, "0", 10, 2, 20, 5, 40, 1];
const drawing = (...entities) => [0, "SECTION", 2, "ENTITIES", ...entities.flat(), 0, "ENDSEC", 0, "EOF", ""].join("\n");
const first = { name: "Plate A.DXF", text: drawing(line, circle) };
const second = { name: "Tube.dxf", text: drawing(line) };
const browser = await chromium.launch();
try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.route("**/*", route => {
        const request = route.request();
        if (new URL(request.url()).origin !== url.origin) return route.abort();
        const headers = request.headers();
        if (process.env.DXFER_QA_KEY) headers["X-DXFER-API-Key"] = process.env.DXFER_QA_KEY;
        return route.continue({ headers });
    });
    page.setDefaultTimeout(6000);
    await page.goto(url.href);
    const ready = () => page.waitForFunction(() =>
        document.querySelector("input[type=file]:enabled")?._blazorInputFileNextFileId !== undefined &&
        document.querySelector("canvas.drawing-canvas[data-entity-count]"));
    await ready();
    const drag = (type, files = [first], repeat = false) => page.evaluate(({type, files, repeat}) => {
        const dataTransfer = new DataTransfer();
        for (const {name, text} of files) dataTransfer.items.add(new File([text], name, {type: "application/octet-stream"}));
        if (!files.length) dataTransfer.setData("text/plain", "not a file");
        const e = new DragEvent(type, { dataTransfer, bubbles: true, cancelable: true });
        document.querySelector("canvas.drawing-canvas").dispatchEvent(e);
        if (repeat) document.querySelector("canvas.drawing-canvas").dispatchEvent(e);
        return e.defaultPrevented;
    }, { type, files, repeat });
    const drop = async (...files) => assert(await drag("drop", files), "File drop must not navigate away");
    const status = page.locator(".dxfer-command-prompt");
    const current = async (name, count) => {
        await page.waitForFunction(({ name, count }) =>
            document.querySelector(".document-filename")?.textContent.trim() === name &&
            document.querySelector("canvas.drawing-canvas")?.dataset.entityCount === String(count), {name, count});
        assert.equal(page.url(), url.href);
        await ready();
    };
    const cue = page.locator("[data-drawing-drop]");
    assert.equal(await drag("dragover", []), false);
    assert(await drag("dragover"), "File drag must be accepted");
    await cue.waitFor();
    await drag("dragleave");
    await cue.waitFor({ state: "hidden" });
    assert(await drag("drop", [first], true));
    await cue.filter({ hasText: /already opening/i }).waitFor();
    await current(first.name, 2);
    await drop(first, second);
    await cue.filter({ hasText: /one file/i }).waitFor();
    await drop({ ...first, name: "skip.txt" });
    await cue.filter({ hasText: /DXF/i }).waitFor();
    await current(first.name, 2);
    await drop({ ...first, name: "external.dwg" });
    await status.filter({ hasText: "DWG selected" }).waitFor();
    await current(first.name, 2);
    await drop({ ...first, name: "empty.dxf", text: drawing() });
    await status.filter({ hasText: "No supported DXF" }).waitFor();
    await current(first.name, 2);

    await page.getByRole("button", {name: "Repair geometry", exact: true}).click();
    const modal = page.locator("dialog.dxfer-cleanup[open]");
    await modal.waitFor();
    await drop(second);
    assert(await modal.isVisible());
    await page.keyboard.press("Escape");
    await modal.waitFor({ state: "detached" });
    await current(first.name, 2);

    await page.getByRole("button", {name: "Open application menu"}).click();
    await page.locator(".app-menu-parent").filter({hasText: "Cleanup"}).hover();
    await page.locator(".app-submenu").getByRole("button", {name: "Rotate 90 CW", exact: true}).click();
    await page.locator(".document-change-state").filter({ hasText: /modified|unsaved/i }).waitFor();
    for (const accept of [false, true]) {
        const confirm = page.waitForEvent("dialog");
        const dropping = drop(second);
        const question = await confirm;
        assert.match(question.message(), /unsaved changes/i);
        await (accept ? question.accept() : question.dismiss());
        await dropping;
        await current(accept ? second.name : first.name, accept ? 1 : 2);
    }
    await page.locator("input[type=file]").setInputFiles({
        name: first.name, mimeType: "application/dxf", buffer: Buffer.from(first.text)
    });
    await current(first.name, 2);
    await page.setViewportSize({ width: 360, height: 800 });
    await drag("dragover");
    await cue.waitFor();
    const box = await cue.boundingBox();
    assert(box.x >= 0 && box.x + box.width <= 360);
    // Use an actual on-disk file through Chromium's drag input path as well
    // as synthetic events. This exercises the browser's protected file list.
    const session = await page.context().newCDPSession(page);
    const file = fileURLToPath(new URL("../fixtures/cut-length/rectangle-lines-hole-inches.dxf", import.meta.url));
    for (const type of ["dragEnter", "dragOver", "drop"]) {
        await session.send("Input.dispatchDragEvent", {
            type, x: 190, y: 300,
            data: { items: [], files: [file], dragOperationsMask: 1 }
        });
    }
    await session.detach();
    await current("rectangle-lines-hole-inches.dxf", 5);
    await status.filter({hasText: "Loaded 5"}).waitFor();
    await cue.waitFor({ state: "hidden" });
    assert.deepEqual(errors, []);
    console.log("PASS: local DXFER drop, invalid payloads, modal and dirty protections, picker, narrow view");
} finally {
    await browser.close();
}
