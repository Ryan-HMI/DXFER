import test from "node:test";
import assert from "node:assert/strict";
import { aimPaste, createPastePlacement, pasteAnchor, pasteView } from "../../src/DXFER.Blazor/wwwroot/canvas/pastePlacement.js";

const bounds = { minX: -7, maxX: 3, minY: -10, maxY: 4 };

test("all nine source anchors follow screen order with Y increasing up", () => {
  const points = Array.from({ length: 9 }, (_, i) => pasteAnchor(bounds, i));
  assert.deepEqual(points, [4, -3, -10].flatMap(y => [-7, -2, 3].map(x => ({ x, y }))));
  assert.equal(createPastePlacement({}, null, 1), null);
});

test("custom picks stay local while the ghost is stationary, including zoom and pan", () => {
  const view = { scale: 12, offsetX: 20, offsetY: 30 };
  const paste = createPastePlacement({}, bounds, 1);
  aimPaste(paste, { x: 3, y: -5 }, false);
  assert.deepEqual(paste.delta, { x: 5, y: -2 });
  assert.deepEqual(pasteView(view, paste.delta), { scale: 12, offsetX: 80, offsetY: 54 });
  paste.picking = true;
  aimPaste(paste, { x: 1, y: 2 }, true);
  assert.deepEqual(paste.delta, { x: 5, y: -2 });
  paste.picking = false;
  aimPaste(paste, { x: 0, y: 0 }, true);
  assert.deepEqual(paste.delta, { x: -1, y: -2 });
  assert.deepEqual(view, { scale: 12, offsetX: 20, offsetY: 30 });
});

test("the committed placement does not move while awaiting the application", () => {
  const paste = createPastePlacement({}, bounds, 2);
  aimPaste(paste, { x: 3, y: 1 }, true);
  paste.pending = true;
  aimPaste(paste, { x: 30, y: 3 }, false);
  assert.deepEqual(paste.delta, { x: 5, y: 4 });
  assert.equal(paste.snapped, true);
});
