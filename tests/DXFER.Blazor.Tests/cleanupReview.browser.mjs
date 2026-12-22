import assert from "node:assert/strict";
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? "playwright");
const url = process.env.DXFER_QA_URL ?? "http://127.0.0.1:5037";
assert.ok(["localhost", "127.0.0.1"].includes(new URL(url).hostname));

// Two tiny gaps on either side of one line, an isolated collapsed handle,
// two unused layers (one hidden), and a locked layer that must stay.
const source = [
  0, "SECTION", 2, "HEADER", 9, "$INSUNITS", 70, 1, 0, "ENDSEC",
  0, "SECTION", 2, "TABLES", 0, "TABLE", 2, "LAYER", 70, 4,
  0, "LAYER", 2, "CUT", 70, 0, 62, 7,
  0, "LAYER", 2, "Empty", 70, 0, 62, 4,
  0, "LAYER", 2, "Hidden", 70, 0, 62, -3,
  0, "LAYER", 2, "Locked", 70, 4, 62, 2, 0, "ENDTAB", 0, "ENDSEC",
  0, "SECTION", 2, "ENTITIES",
  0, "LINE", 8, "CUT", 10, 0, 20, 0, 11, 1, 21, 0,
  0, "LINE", 8, "CUT", 10, 1.00004, 20, 0, 11, 2, 21, 0,
  0, "LINE", 8, "CUT", 10, 2.00005, 20, 0, 11, 3, 21, 1,
  0, "SPLINE", 8, "CUT", 70, 8, 71, 3, 72, 8, 73, 4, 74, 0,
  40, 0, 40, 0, 40, 0, 40, 0, 40, 1, 40, 1, 40, 1, 40, 1,
  10, 0, 20, 2, 10, 0, 20, 2, 10, 1, 20, 3, 10, 2, 20, 2,
  0, "ENDSEC", 0, "EOF", ""
].join("\n");

const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.goto(url);
  await page.waitForFunction(() => document.querySelector("input[type=file]")?._blazorInputFileNextFileId !== undefined);
  await page.locator("input[type=file]").setInputFiles({
    name: "repairs.dxf", mimeType: "application/dxf", buffer: Buffer.from(source)
  });
  await page.waitForFunction(() => document.querySelector("canvas.drawing-canvas")?.dataset.entityCount === "4");
  page.setDefaultTimeout(5000);
  const dialog = page.locator("dialog.dxfer-cleanup");
  const button = name => page.getByRole("button", { name, exact: true });
  const expectText = text => dialog.getByText(text, { exact: true }).waitFor();
  const closed = () => dialog.waitFor({ state: "detached" });
  const repair = () => button("Repair geometry").click();
  const layers = () => button("Delete unused layers").click();

  await repair();
  await expectText("3 / 3");
  await dialog.locator(".locate").filter({ hasText: "Merge endpoints" }).first().click();
  await expectText("Coincident");
  await button("Original").click();
  await dialog.locator(".gap-detail:not(.resolved)").waitFor();
  assert.equal(await dialog.locator(".gap-detail circle").count(), 2);
  await button("Preview").click();
  await expectText("Coincident");
  const input = dialog.locator("#repair-tolerance");
  await input.fill("0");
  await dialog.locator(".empty").waitFor();
  assert.ok(await dialog.locator(".commit").isDisabled());
  await input.fill("0.0001");
  await button("Scan").click();
  await page.keyboard.press("Escape");
  await closed();
  assert.equal(await page.evaluate(() => document.activeElement.ariaLabel), "Repair geometry");

  await repair();
  await expectText("3 / 3");
  await dialog.locator(".repair-row input").first().uncheck();
  await expectText("2 / 3");
  await page.waitForFunction(() => document.querySelector("[data-all]")?.indeterminate);
  await button("Apply 2").click();
  await closed();
  await repair();
  await expectText("1 / 1");
  await expectText("Rebuild spline");
  await button("Cancel").click();
  await closed();
  await button("Undo").click();
  await repair();
  await expectText("3 / 3");
  await button("Apply 3").click();
  await closed();
  await repair();
  await dialog.locator(".empty").waitFor();
  await button("Cancel").click();
  await closed();

  await layers();
  await expectText("0 / 2");
  assert.deepEqual(await dialog.locator(".layer-row input").evaluateAll(nodes => nodes.map(n => n.ariaLabel)), ["Empty", "Hidden"]);
  await dialog.locator("[data-all]").check();
  await expectText("2 / 2");
  await dialog.getByRole("checkbox", { name: "Hidden" }).uncheck();
  await expectText("1 / 2");
  await button("Delete 1").click();
  await closed();
  const layer = name => button("Layer " + name);
  await layer("Empty").waitFor({ state: "detached" });
  await layer("Hidden").waitFor();
  await button("Undo").click();
  await layer("Empty").waitFor();
  await layers();
  await dialog.locator("[data-all]").check();
  await button("Delete 2").click();
  await closed();
  await layer("Hidden").waitFor({ state: "detached" });
  for (const name of ["CUT", "Locked", "0"]) await layer(name).waitFor();
  assert.equal(await page.locator("canvas.drawing-canvas").getAttribute("data-entity-count"), "4");
  assert.deepEqual(errors, []);
  console.log("Repair review and batch unused layers passed.");
} finally {
  await browser.close();
}
