import assert from "node:assert/strict";
import test from "node:test";
import { sampleControlSpline } from "../../src/DXFER.Blazor/wwwroot/canvas/splineGeometry.js";
import {
  applyDraftDimensionValue,
  adjustPolygonSideCount,
  applyConstraintVisibilityState,
  applyGeometryDragPreview,
  applyLockedDraftDimensions,
  createDrawingCanvas,
  applyDirectSelectionClick,
  applyPolarSnapIfRequested,
  canExtendDimensionSelection,
  clearTransientDimensionInputs,
  clampDimensionInputScreenPoint,
  getAlignedRectangleCorners,
  getAngleDimensionScreenGeometry,
  getArcAngleDimensionScreenGeometry,
  getCenterRectangleCorners,
  getCenterCirclePreviewDimensions,
  getConstraintGlyphGroups,
  getConstraintGlyphIcon,
  getConstraintGlyphLeader,
  getVisibleConstraintGlyphGroups,
  getDefaultActiveDimensionKey,
  getEntityRenderLineDash,
  getVisibleDimensionDescriptors,
  getConstructionToggleRequest,
  getDynamicSketchSnapHit,
  getAddSplinePointRequest,
  getCenterPointArc,
  getChainedSketchToolDraft,
  getConstraintGlyphGroupHit,
  getDimensionAnchorUpdateRequest,
  getDimensionDisplayText,
  getDimensionLinearScreenGeometry,
  getDimensionInputClassName,
  getDimensionPlacementRequest,
  getDimensionRenderStyle,
  getDimensionSelectionKey,
  isDimensionReferenceSetComplete,
  markDimensionInputsToSkipNextBlurCommit,
  getCenteredAxisDiameterPoints,
  getEllipseAxisDiameterPoints,
  getFitViewForDocument,
  getEllipseFromPoints,
  getSketchDiagnosticEntityIds,
  getSketchDimensionState,
  getPersistentDimensionDescriptors,
  getPersistentDimensionCommitValue,
  getPolygonWorldPoints,
  getPolygonGuideCircleWorldPoints,
  getPendingPersistentDimensionEditId,
  getRadialDimensionScreenGeometry,
  getRadialDimensionPreference,
  getPolygonControlCircleWorldPoints,
  getSketchToolDimensionLocks,
  getModifyToolDimensionLocks,
  getSketchToolPreviewMarkerPoints,
  getSketchChainContextFromCommittedTool,
  getModifyToolPointCount,
  getSketchToolPointCount,
  getPostCommitSketchToolState,
  getPersistentSplineTangentHandlesForEntity,
  getSplineFitWorldPoints,
  getSplineTangentHandles,
  shouldShowPersistentSplineHandles,
  getTangentArc,
  getTangentArcFallbackPreviewPoints,
  getPointTargetMarker,
  getPowerTrimCrossingRequests,
  getNextDimensionKey,
  getNextSketchToolDimensionFocusKey,
  getPowerTrimRequestMode,
  getPowerTrimRequest,
  getSplitAtPointRequest,
  getThreePointCircle,
  getThreePointArc,
  getThreePointArcConstructionState,
  getThreePointArcPreviewDimensions,
  getLinearDimensionScreenGeometry,
  findNearestTarget,
  finishGeometryDrag,
  releaseDimensionDraftSelection,
  resolveActiveDimensionKey,
  isDynamicTargetCurrentToPointer,
  isInferenceGuideWithinScreenDistance,
  isTargetEligibleForConstraintTool,
  isPanPointerDownForTool,
  prepareSelectionForToolEntry,
  pruneExpiredAcquiredSnapPoints,
  shouldAutoSelectDimensionInputValue,
  shouldCommitDimensionInputOnChange,
  shouldCommitDimensionInputOnBlur,
  shouldDrawSelectionTargetOverlay,
  shouldPreserveDraftDimensionsForNextPoint,
  shouldRefreshDimensionInputValue,
  setHoveredTarget,
  syncActiveSelectionWithSelectedKeys,
  tryToggleSketchChainToolAtPoint
} from "../../src/DXFER.Blazor/wwwroot/drawingCanvas.js";

function createRecordingCanvas() {
  const calls = [];
  const contextTarget = {
    calls,
    createRadialGradient: () => ({ addColorStop() {} }),
    measureText: text => ({ width: String(text).length * 7 })
  };
  const context = new Proxy(contextTarget, {
    get(target, property) {
      if (property in target) {
        return target[property];
      }

      return (...args) => {
        calls.push({ method: String(property), args });
      };
    },
    set(target, property, value) {
      target[property] = value;
      return true;
    }
  });
  const canvas = {
    width: 0,
    height: 0,
    clientWidth: 640,
    clientHeight: 480,
    dataset: {},
    style: { touchAction: "" },
    getContext: () => context,
    addEventListener: () => {},
    removeEventListener: () => {},
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 640, height: 480 })
  };

  return { canvas, context };
}

function withCanvasRuntime(callback) {
  const previousWindow = globalThis.window;
  globalThis.window = {
    devicePixelRatio: 1,
    addEventListener: () => {},
    removeEventListener: () => {},
    requestAnimationFrame: action => {
      action();
      return 1;
    }
  };

  try {
    return callback();
  } finally {
    if (previousWindow === undefined) {
      delete globalThis.window;
    } else {
      globalThis.window = previousWindow;
    }
  }
}

for (const [kind, anchor, value] of [
  ["HorizontalDistance", { x: 1.5, y: -1 }, 3],
  ["VerticalDistance", { x: 4, y: 2 }, 4]
]) {
  test(`${kind} canvas paints projected guides through high-DPI resize`, () => withCanvasRuntime(() => {
    const { canvas, context } = createRecordingCanvas();
    let resize;
    window.addEventListener = (name, callback) => {
      if (name === "resize") resize = callback;
    };
    const instance = createDrawingCanvas(canvas, {});
    const document = {
      entities: [
        { id: "a", kind: "point", points: [{ x: 0, y: 0 }] },
        { id: "b", kind: "point", points: [{ x: 3, y: 4 }] }
      ],
      bounds: { minX: 0, minY: 0, maxX: 3, maxY: 4 },
      dimensions: [{ id: "distance", kind, referenceKeys: ["a", "b"], value, anchor }]
    };
    const before = structuredClone(document);
    const assertPainted = () => {
      const state = {
        document,
        view: {
          scale: Number(canvas.dataset.scale),
          offsetX: Number(canvas.dataset.offsetX),
          offsetY: Number(canvas.dataset.offsetY)
        }
      };
      const [dimension] = getPersistentDimensionDescriptors(state);
      const geometry = getDimensionLinearScreenGeometry(state, dimension.geometry, 7);
      for (const segment of geometry.extensionSegments.concat(geometry.dimensionSegments)) {
        assert.ok(context.calls.some((call, index) => call.method === "moveTo"
          && call.args[0] === segment.start.x && call.args[1] === segment.start.y
          && context.calls[index + 1]?.method === "lineTo"
          && context.calls[index + 1].args[0] === segment.end.x
          && context.calls[index + 1].args[1] === segment.end.y));
      }
      assert.ok(context.calls.some(call => call.method === "fillText"
        && call.args[0] === String(value) && call.args[1] === dimension.point.x
        && call.args[2] === dimension.point.y + 0.5));
    };
    context.calls.length = 0;
    instance.setDocument(document, true);
    assertPainted();
    context.calls.length = 0;
    window.devicePixelRatio = 2;
    canvas.clientWidth = 320;
    canvas.clientHeight = 240;
    canvas.getBoundingClientRect = () => ({ left: 0, top: 0, width: 320, height: 240 });
    resize();
    assert.equal(canvas.width, 640);
    assert.equal(canvas.height, 480);
    assertPainted();
    assert.deepEqual(document, before);
    instance.dispose();
  }));
}

test("DXF dashed linetype renders with a canvas dash pattern", () => {
  assert.deepEqual(
    getEntityRenderLineDash({ lineTypeName: "DASHED", isConstruction: false }, []),
    [9, 5]);

  assert.deepEqual(
    getEntityRenderLineDash({ lineTypeName: "CONTINUOUS", isConstruction: false }, []),
    []);

  assert.deepEqual(
    getEntityRenderLineDash({ lineTypeName: "DASHDOT", isConstruction: false }, []),
    [10, 4, 2, 4]);
});

test("construction geometry uses wider screen-space gaps regardless of imported linetype", () => {
  for (const lineTypeName of [undefined, "CONTINUOUS", "DASHED", "CENTER"]) {
    assert.deepEqual(getEntityRenderLineDash({ isConstruction: true, lineTypeName }), [8, 9]);
  }
  assert.deepEqual(getEntityRenderLineDash({ isConstruction: false }, [6, 4]), [6, 4]);
});

test("blank document fit uses a sane default sketch scale", () => {
  const view = getFitViewForDocument(
    {
      entities: [],
      bounds: { minX: 0, minY: 0, maxX: 0, maxY: 0 }
    },
    { width: 1200, height: 800 });

  assert.equal(view.scale, 24);
  assert.equal(view.offsetX, 600);
  assert.equal(view.offsetY, 400);
});

test("clearing grain direction removes the canvas grain flag", () => withCanvasRuntime(() => {
  const { canvas, context } = createRecordingCanvas();
  const canvasInstance = createDrawingCanvas(canvas, {});

  canvasInstance.setGrainDirection("GlobalX", 0);
  assert.equal(canvas.dataset.grainDirection, "globalx");
  assert.equal(canvas.dataset.grainAngleDegrees, "0");
  assert.equal(context.calls.some(call => call.method === "fillText" && String(call.args[0]).startsWith("GRAIN X")), true);

  context.calls.length = 0;
  canvasInstance.setGrainDirection("None", null);

  assert.equal(canvas.dataset.grainDirection, "none");
  assert.equal(canvas.dataset.grainAngleDegrees, "");
  assert.equal(context.calls.some(call => call.method === "fillText" && String(call.args[0]).startsWith("GRAIN")), false);

  canvasInstance.dispose();
}));

test("direct click selects an unselected target and makes it active", () => {
  const state = {
    selectedKeys: new Set(),
    activeSelectionKey: null
  };

  const changed = applyDirectSelectionClick(state, "line-a");

  assert.equal(changed, true);
  assert.deepEqual(Array.from(state.selectedKeys), ["line-a"]);
  assert.equal(state.activeSelectionKey, "line-a");
});

test("direct click on selected inactive target makes it active", () => {
  const state = {
    selectedKeys: new Set(["line-a", "line-b"]),
    activeSelectionKey: "line-a"
  };

  const changed = applyDirectSelectionClick(state, "line-b");

  assert.equal(changed, true);
  assert.deepEqual(Array.from(state.selectedKeys), ["line-a", "line-b"]);
  assert.equal(state.activeSelectionKey, "line-b");
});

test("direct click on active target deselects it and clears active", () => {
  const state = {
    selectedKeys: new Set(["line-a", "line-b"]),
    activeSelectionKey: "line-b"
  };

  const changed = applyDirectSelectionClick(state, "line-b");

  assert.equal(changed, true);
  assert.deepEqual(Array.from(state.selectedKeys), ["line-a"]);
  assert.equal(state.activeSelectionKey, null);
});

test("active selection clears when box deselect removes it", () => {
  const state = {
    selectedKeys: new Set(["line-a"]),
    activeSelectionKey: "line-b"
  };

  const changed = syncActiveSelectionWithSelectedKeys(state);

  assert.equal(changed, true);
  assert.equal(state.activeSelectionKey, null);
});

test("draft line dimension preserves direction when length is typed", () => {
  const state = {
    activeTool: "line",
    toolDraft: {
      points: [{ x: 0, y: 0 }],
      previewPoint: { x: 3, y: 4 }
    }
  };

  const changed = applyDraftDimensionValue(state, "length", 10);

  assert.equal(changed, true);
  assert.deepEqual(state.toolDraft.previewPoint, { x: 6, y: 8 });
});

test("draft ellipse dimensions use major and minor diameters", () => {
  const state = {
    activeTool: "ellipse",
    toolDraft: {
      points: [{ x: 0, y: 0 }, { x: 4, y: 0 }],
      previewPoint: { x: 0, y: 2 }
    }
  };

  assert.equal(applyDraftDimensionValue(state, "minor", 6), true);
  assert.deepEqual(state.toolDraft.previewPoint, { x: 0, y: 3 });

  assert.equal(applyDraftDimensionValue(state, "major", 12), true);
  assert.deepEqual(state.toolDraft.points[1], { x: 6, y: 0 });
  assert.deepEqual(state.toolDraft.dimensionValues, { minor: 6, major: 12 });
});

test("ellipse helper builds ratio and elliptical arc parameter", () => {
  const ellipse = getEllipseFromPoints(
    { x: 0, y: 0 },
    { x: 4, y: 0 },
    { x: 0, y: 2 },
    { x: 0, y: 2 });

  assert.equal(ellipse.majorLength, 4);
  assert.equal(ellipse.minorLength, 2);
  assert.equal(ellipse.minorRadiusRatio, 0.5);
  assert.equal(ellipse.endParameterDegrees, 90);
});

test("ellipse axis dimension helpers use full diameter endpoints", () => {
  const ellipse = getEllipseFromPoints(
    { x: 0, y: 0 },
    { x: 4, y: 0 },
    { x: 0, y: 2 });

  const major = getEllipseAxisDiameterPoints(ellipse, "major");
  const minor = getEllipseAxisDiameterPoints(ellipse, "minor");

  assert.deepEqual(major.start, { x: -4, y: 0 });
  assert.deepEqual(major.end, { x: 4, y: 0 });
  assert.deepEqual(minor.start, { x: 0, y: -2 });
  assert.deepEqual(minor.end, { x: 0, y: 2 });
});

test("ellipse major preview uses centered diameter endpoints before minor point", () => {
  const major = getCenteredAxisDiameterPoints(
    { x: 0, y: 0 },
    { x: 4, y: 0 });

  assert.deepEqual(major.start, { x: -4, y: 0 });
  assert.deepEqual(major.end, { x: 4, y: 0 });
});

test("creation tool point counts cover remaining sketch tools", () => {
  assert.equal(getSketchToolPointCount("ellipse"), 3);
  assert.equal(getSketchToolPointCount("ellipticalarc"), 4);
  assert.equal(getSketchToolPointCount("inscribedpolygon"), 2);
  assert.equal(getSketchToolPointCount("circumscribedpolygon"), 2);
  assert.equal(getSketchToolPointCount("conic"), 3);
  assert.equal(getSketchToolPointCount("spline"), Number.MAX_SAFE_INTEGER);
  assert.equal(getSketchToolPointCount("splinecontrolpoint"), Number.MAX_SAFE_INTEGER);
  assert.equal(getSketchToolPointCount("slot"), 3);
});

test("spline fit preview interpolates every fit point", () => {
  const fitPoints = [
    { x: 0, y: 0 },
    { x: 1, y: 2 },
    { x: 3, y: 1 },
    { x: 5, y: 4 },
    { x: 7, y: 0 },
    { x: 8, y: 1 }
  ];

  const samples = getSplineFitWorldPoints(fitPoints, 12);

  assert.equal(samples.length > fitPoints.length, true);
  for (const point of fitPoints) {
    assert.equal(
      samples.some(sample => distanceBetweenTestPoints(sample, point) <= 0.000001),
      true,
      `expected spline preview to pass through ${JSON.stringify(point)}`);
  }

  assert.deepEqual(samples[0], fitPoints[0]);
  assert.deepEqual(samples.at(-1), fitPoints.at(-1));
});

test("spline tangent handles are generated only from endpoint fit point neighbors", () => {
  const fitPoints = [
    { x: 0, y: 0 },
    { x: 1, y: 2 },
    { x: 3, y: 1 },
    { x: 5, y: 4 },
    { x: 7, y: 0 }
  ];

  const handles = getSplineTangentHandles(fitPoints);

  assert.equal(handles.length, 2);
  assert.deepEqual(handles[0].point, fitPoints[0]);
  assert.equal(handles[0].backward, null);
  assert.ok(handles[0].forward);
  assert.deepEqual(handles[1].point, fitPoints.at(-1));
  assert.ok(handles.at(-1).backward);
  assert.equal(handles.at(-1).forward, null);
  assert.equal(handles.some(handle => handle.point === fitPoints[2]), false);
});

test("sample-only spline entities do not advertise uneditable tangent handles", () => {
  const spline = {
    id: "spline-a",
    kind: "spline",
    points: [
      { x: 0, y: 0 },
      { x: 1, y: 1 },
      { x: 2, y: 0 },
      { x: 3, y: 1 }
    ]
  };

  const handles = getPersistentSplineTangentHandlesForEntity(spline);

  assert.deepEqual(handles, []);
});

test("persistent spline edit handles display only while the spline is selected", () => {
  const spline = {
    id: "spline-a",
    kind: "spline",
    points: [
      { x: 0, y: 0 },
      { x: 2, y: 2 },
      { x: 4, y: -1 },
      { x: 6, y: 0 }
    ],
    fitPoints: [
      { x: 0, y: 0 },
      { x: 2, y: 2 },
      { x: 4, y: -1 },
      { x: 6, y: 0 }
    ]
  };
  const state = createHitTestState([spline]);

  assert.equal(shouldShowPersistentSplineHandles(state, spline), false);

  state.selectedKeys = new Set(["spline-a"]);
  assert.equal(shouldShowPersistentSplineHandles(state, spline), true);

  state.selectedKeys = new Set(["spline-a|point|fit-1|2|2"]);
  assert.equal(shouldShowPersistentSplineHandles(state, spline), true);
});

test("window and crossing boxes track the pointer, skip locked shapes and preserve geometry", () => withCanvasRuntime(() => {
  const { canvas, context } = createRecordingCanvas();
  const listeners = new Map();
  canvas.addEventListener = (name, callback) => listeners.set(name, callback);
  const instance = createDrawingCanvas(canvas, { invokeMethodAsync: async () => {} });
  const doc = {
    bounds: { minX: 0, minY: 0, maxX: 20, maxY: 16 },
    entities: [
      { id: "line", kind: "line", points: [{ x: 2, y: 5 }, { x: 4, y: 4 }] },
      { id: "poly", kind: "polyline", points: [{ x: 5, y: 4 }, { x: 6, y: 5 }, { x: 7, y: 4 }] },
      { id: "tri", kind: "polygon", points: [{ x: 9, y: 4 }, { x: 10, y: 6 }, { x: 11, y: 4 }] },
      { id: "spline", kind: "spline", points: [{ x: 12, y: 4 }, { x: 15, y: 6 }, { x: 18, y: 5 }] },
      { id: "circle", kind: "circle", center: { x: 4, y: 9 }, radius: 1 },
      { id: "arc", kind: "arc", center: { x: 8, y: 9 }, radius: 1, startAngleDegrees: 0, endAngleDegrees: 90 },
      { id: "ellipse", kind: "ellipse", center: { x: 12, y: 9 }, majorAxisEndPoint: { x: 2, y: 0 },
        minorRadiusRatio: 0.5, startAngleDegrees: 0, endAngleDegrees: 360 },
      { id: "pt", kind: "point", points: [{ x: 16, y: 9 }] },
      { id: "locked", kind: "line", points: [{ x: 2, y: 11 }, { x: 6, y: 11 }], isLocked: true },
      { id: "through", kind: "line", points: [{x: 0, y: 12}, {x: 20, y: 12}] }
    ]
  };
  const before = structuredClone(doc);
  instance.setDocument(doc, true);
  const scale = Number(canvas.dataset.scale);
  const fire = (type, x, y, ctrlKey = false) => listeners.get(type)({
    pointerId: 1, button: 0, pointerType: "mouse", ctrlKey, preventDefault() {},
    clientX: Number(canvas.dataset.offsetX) + x * scale, clientY: Number(canvas.dataset.offsetY) - y * scale
  });
  const inside = doc.entities.slice(0, 8).map(e => e.id);
  fire("pointerdown", 1, 14);
  fire("pointermove", 6, 10);
  assert.equal(canvas.dataset.selectionBoxMode, "add:window");
  assert.equal(instance.getSelectedKeys().length, 0);
  const outline = () => context.calls.filter(c => c.method === "strokeRect").at(-1).args;
  assertApproxEqual(outline()[2], 5 * scale);
  fire("pointermove", 19, 2);
  assertApproxEqual(outline()[2], 18 * scale);
  fire("pointerup", 19, 2);
  assert.deepEqual(instance.getSelectedKeys(), inside);
  fire("pointerdown", 19, 14, true);
  fire("pointermove", 1, 2, true);
  assert.equal(canvas.dataset.selectionBoxMode, "deselect:crossing");
  fire("pointerup", 1, 2, true);
  assert.deepEqual(instance.getSelectedKeys(), []);
  fire("pointerdown", 19, 14);
  fire("pointermove", 1, 2);
  fire("pointerup", 1, 2);
  assert.deepEqual(instance.getSelectedKeys(), [...inside, "through"]);
  assert.equal(canvas.dataset.selectionBoxMode, "");
  assert.deepEqual(doc, before);
  instance.dispose();
}));

test("pointer snaps do not compare every sampled spline with every other spline", () => {
  // Count geometry access instead of relying on machine-dependent elapsed time.
  let reads = 0;
  const entities = Array.from({ length: 96 }, (_, i) => {
    const points = Array.from({ length: 26 }, (_, j) => ({ x: 4 * i + j / 25, y: 5 + j / 50 }));
    return { id: "s" + i, kind: "spline", get points() { reads++; return points; } };
  });
  const state = createHitTestState(entities);
  assert.equal(findNearestTarget(state, { x: 480, y: 50 })?.key, "s12|point|start|48|5");
  assert.equal(findNearestTarget(state, { x: 501, y: 5 }), null);
  assert.ok(reads < entities.length * 16, `expected local snap work, got ${reads} geometry reads`);
});

test("snap search keeps crossing ordinals, locked references and moved geometry current", () => {
  const beam = { id: "beam", kind: "line", points: [{ x: 0, y: 5 }, { x: 10, y: 5 }] };
  const guide = { id: "guide", kind: "polyline", isLocked: true,
    points: [{ x: 2, y: 2 }, { x: 2, y: 9 }, { x: 7, y: 9 }, { x: 7, y: 2 }] };
  const state = createHitTestState([beam, guide]);
  assert.equal(findNearestTarget(state, { x: 70, y: 50 })?.key, "beam|point|intersection-guide-1|7|5");
  assert.equal(findNearestTarget(state, { x: 70, y: 10 }), null);
  guide.points[2].x = guide.points[3].x = 8;
  assert.equal(findNearestTarget(state, { x: 70, y: 50 })?.key, "beam");
  state.view = { scale: 20, offsetX: -50, offsetY: 120 };
  assert.equal(findNearestTarget(state, { x: 110, y: 20 })?.key, "beam|point|intersection-guide-1|8|5");
});

test("snap search retains arc centers and selected control grips outside the displayed curve", () => {
  const arc = { id: "arc", kind: "arc", center: { x: 5, y: 6 }, radius: 5, startAngleDegrees: 30, endAngleDegrees: 40 };
  const controls = [{ x: 10, y: 2 }, { x: 12, y: 8 }, { x: 14, y: 2 }];
  const spline = { id: "s", kind: "spline", startTangentControlPointIndex: 1, controlPoints: controls,
    points: [{ x: 10, y: 2 }, { x: 12, y: 5 }, { x: 14, y: 2 }] };
  const state = createHitTestState([spline, arc]);
  assert.equal(findNearestTarget(state, { x: 50, y: 40 })?.key, "arc|point|center|5|6");
  assert.equal(findNearestTarget(state, { x: 120, y: 20 }), null);
  state.selectedKeys = new Set(["s"]);
  assert.equal(findNearestTarget(state, { x: 120, y: 20 })?.label, "control-1");
  const handle = getPersistentSplineTangentHandlesForEntity(spline)[0].forward;
  assert.equal(findNearestTarget(state, { x: handle.x * 10, y: 100 - handle.y * 10 })?.label, "tangent-start");
});

test("snap search includes tangent contacts and an endpoint exactly at pixel tolerance", () => {
  const state = createHitTestState([
    { id: "base", kind: "line", points: [{ x: 1, y: 1 }, { x: 12, y: 1 }] },
    { id: "round", kind: "circle", center: { x: 4, y: 3 }, radius: 2, isLocked: true }
  ]);
  assert.equal(findNearestTarget(state, { x: 40, y: 90 })?.label, "tangent-round");
  assert.equal(findNearestTarget(state, { x: 128, y: 90 })?.label, "end");
});

test("selected spline fit points are selectable point targets", () => {
  const spline = {
    id: "spline-a",
    kind: "spline",
    points: [
      { x: 0, y: 0 },
      { x: 2, y: 2 },
      { x: 4, y: -1 },
      { x: 6, y: 0 }
    ],
    fitPoints: [
      { x: 0, y: 0 },
      { x: 2, y: 2 },
      { x: 4, y: -1 },
      { x: 6, y: 0 }
    ]
  };

  const state = createHitTestState([spline]);
  state.selectedKeys = new Set(["spline-a"]);

  const target = findNearestTarget(state, { x: 20, y: 80 });

  assert.equal(target?.kind, "point");
  assert.equal(target?.key, "spline-a|point|fit-1|2|2");
});

test("unselected spline fit points are hidden from point targeting", () => {
  const spline = {
    id: "spline-a",
    kind: "spline",
    points: [
      { x: 0, y: 0 },
      { x: 2, y: 2 },
      { x: 4, y: -1 },
      { x: 6, y: 0 }
    ],
    fitPoints: [
      { x: 0, y: 0 },
      { x: 2, y: 2 },
      { x: 4, y: -1 },
      { x: 6, y: 0 }
    ]
  };

  const target = findNearestTarget(createHitTestState([spline]), { x: 20, y: 80 });

  assert.notEqual(target?.key, "spline-a|point|fit-1|2|2");
});

test("add spline point request targets clicked fit spline projection", () => {
  const spline = {
    id: "spline-a",
    kind: "spline",
    points: [{ x: 0, y: 0 }, { x: 10, y: 0 }],
    fitPoints: [{ x: 0, y: 0 }, { x: 10, y: 0 }]
  };
  const state = createHitTestState([spline]);

  const request = getAddSplinePointRequest(state, { x: 45, y: 98 });

  assert.equal(request.targetKey, "spline-a");
  assertApproxEqual(request.point.x, 4.5);
  assertApproxEqual(request.point.y, 0);
});

test("selected add spline point request ignores unselected overlapping splines", () => {
  const unselected = {
    id: "unselected",
    kind: "spline",
    points: [{ x: 0, y: 0 }, { x: 10, y: 0 }],
    fitPoints: [{ x: 0, y: 0 }, { x: 10, y: 0 }]
  };
  const selected = {
    id: "selected",
    kind: "spline",
    points: [{ x: 0, y: 4 }, { x: 10, y: 4 }],
    fitPoints: [{ x: 0, y: 4 }, { x: 10, y: 4 }]
  };
  const state = createHitTestState([unselected, selected]);
  state.selectedKeys = new Set(["selected"]);

  const request = getAddSplinePointRequest(state, { x: 45, y: 58 }, true);

  assert.equal(request.targetKey, "selected");
  assertApproxEqual(request.point.x, 4.5);
  assertApproxEqual(request.point.y, 4);
});

test("spline endpoint tangent handles are selectable point targets", () => {
  const spline = {
    id: "spline-a",
    kind: "spline",
    points: [
      { x: 0, y: 0 },
      { x: 4, y: 0 },
      { x: 8, y: 2 }
    ],
    fitPoints: [
      { x: 0, y: 0 },
      { x: 4, y: 0 },
      { x: 8, y: 2 }
    ]
  };
  const state = createHitTestState([spline]);
  state.selectedKeys = new Set(["spline-a"]);

  const target = findNearestTarget(state, { x: 10, y: 100 });

  assert.equal(target?.kind, "point");
  assert.equal(target?.key, "spline-a|point|tangent-start|1|0");
});

test("unselected spline tangent handles are hidden from point targeting", () => {
  const spline = {
    id: "spline-a",
    kind: "spline",
    points: [
      { x: 0, y: 0 },
      { x: 4, y: 0 },
      { x: 8, y: 2 }
    ],
    fitPoints: [
      { x: 0, y: 0 },
      { x: 4, y: 0 },
      { x: 8, y: 2 }
    ],
    startTangentHandle: { x: 0.4, y: 0 }
  };

  const target = findNearestTarget(createHitTestState([spline]), { x: 1.5, y: 100 });

  assert.notEqual(target?.key, "spline-a|point|tangent-start|0.4|0");
});

test("spline tangent handle target wins over nearby fit point when grabbing handle", () => {
  const spline = {
    id: "spline-a",
    kind: "spline",
    points: [
      { x: 0, y: 0 },
      { x: 4, y: 0 },
      { x: 8, y: 2 }
    ],
    fitPoints: [
      { x: 0, y: 0 },
      { x: 4, y: 0 },
      { x: 8, y: 2 }
    ],
    startTangentHandle: { x: 0.4, y: 0 }
  };
  const state = createHitTestState([spline]);
  state.selectedKeys = new Set(["spline-a"]);

  const target = findNearestTarget(state, { x: 1.5, y: 100 });

  assert.equal(target?.kind, "point");
  assert.equal(target?.key, "spline-a|point|tangent-start|0.4|0");
});

test("spline fit point drag preview moves the fit point", () => {
  const document = {
    entities: [{
      id: "spline-a",
      kind: "spline",
      points: [
        { x: 0, y: 0 },
        { x: 4, y: 0 },
        { x: 8, y: 2 }
      ],
      fitPoints: [
        { x: 0, y: 0 },
        { x: 4, y: 0 },
        { x: 8, y: 2 }
      ]
    }]
  };

  const preview = applyGeometryDragPreview(
    document,
    "spline-a|point|fit-1|4|0",
    { x: 4, y: 0 },
    { x: 4, y: 2 });

  assert.deepEqual(preview.entities[0].fitPoints[1], { x: 4, y: 2 });
  assert.deepEqual(document.entities[0].fitPoints[1], { x: 4, y: 0 });
});

test("spline tangent handle drag preview edits the handle without moving fit points", () => {
  const document = {
    entities: [{
      id: "spline-a",
      kind: "spline",
      points: [
        { x: 0, y: 0 },
        { x: 4, y: 0 },
        { x: 8, y: 2 }
      ],
      fitPoints: [
        { x: 0, y: 0 },
        { x: 4, y: 0 },
        { x: 8, y: 2 }
      ],
      startTangentHandle: { x: 1, y: 0 },
      endTangentHandle: { x: 7, y: 1.5 }
    }]
  };

  const preview = applyGeometryDragPreview(
    document,
    "spline-a|point|tangent-start|1|0",
    { x: 1, y: 0 },
    { x: 1, y: 1 });

  assert.deepEqual(preview.entities[0].startTangentHandle, { x: 1, y: 1 });
  assert.deepEqual(document.entities[0].fitPoints[1], { x: 4, y: 0 });
  assert.deepEqual(preview.entities[0].fitPoints, document.entities[0].fitPoints);
  assert.notDeepEqual(preview.entities[0].points, document.entities[0].points);
});

test("same-key hover refreshes when drag preview swaps spline geometry", () => {
  const originalSpline = {
    id: "spline-a",
    kind: "spline",
    points: [
      { x: 0, y: 0 },
      { x: 4, y: 0 },
      { x: 8, y: 2 }
    ],
    fitPoints: [
      { x: 0, y: 0 },
      { x: 4, y: 0 },
      { x: 8, y: 2 }
    ],
    startTangentHandle: { x: 1, y: 0 }
  };
  const previewSpline = {
    ...originalSpline,
    points: [
      { x: 0, y: 0 },
      { x: 3, y: 1 },
      { x: 8, y: 2 }
    ],
    startTangentHandle: { x: 1, y: 1 }
  };
  const state = createCanvasInteractionState([originalSpline]);
  const selectionKey = "spline-a|point|tangent-start|1|0";
  const originalTarget = {
    kind: "point",
    key: selectionKey,
    entityId: "spline-a",
    entity: originalSpline,
    label: "tangent-start",
    point: { x: 1, y: 0 }
  };
  const previewTarget = {
    ...originalTarget,
    entity: previewSpline,
    point: { x: 1, y: 1 }
  };

  assert.equal(setHoveredTarget(state, originalTarget), true);
  state.document = { entities: [previewSpline] };

  assert.equal(setHoveredTarget(state, previewTarget), true);
  assert.equal(state.hoveredTarget.entity, previewSpline);
  assert.deepEqual(state.hoveredTarget.point, { x: 1, y: 1 });
});

test("spline fit point drag preview preserves independent endpoint tangent handles", () => {
  const document = {
    entities: [{
      id: "spline-a",
      kind: "spline",
      points: [
        { x: 0, y: 0 },
        { x: 4, y: 0 },
        { x: 8, y: 2 }
      ],
      fitPoints: [
        { x: 0, y: 0 },
        { x: 4, y: 0 },
        { x: 8, y: 2 }
      ],
      startTangentHandle: { x: 1, y: 0 },
      endTangentHandle: { x: 7, y: 1.5 }
    }]
  };

  const preview = applyGeometryDragPreview(
    document,
    "spline-a|point|fit-1|4|0",
    { x: 4, y: 0 },
    { x: 4, y: 2 });

  assert.deepEqual(preview.entities[0].fitPoints[1], { x: 4, y: 2 });
  assert.deepEqual(preview.entities[0].startTangentHandle, { x: 1, y: 0 });
  assert.deepEqual(preview.entities[0].endTangentHandle, { x: 7, y: 1.5 });
});

test("polygon helper distinguishes inscribed and circumscribed radii", () => {
  const inscribed = getPolygonWorldPoints({ x: 0, y: 0 }, { x: 10, y: 0 }, false);
  const circumscribed = getPolygonWorldPoints({ x: 0, y: 0 }, { x: 10, y: 0 }, true);

  assert.equal(inscribed.length, 6);
  assert.equal(circumscribed.length, 6);
  assertApproxEqual(Math.hypot(inscribed[0].x, inscribed[0].y), 10);
  assertApproxEqual(Math.hypot(circumscribed[0].x, circumscribed[0].y), 10 / Math.cos(Math.PI / 6));
});

test("polygon preview guide circle follows the picked radius or apothem", () => {
  const guide = getPolygonGuideCircleWorldPoints({ x: 2, y: 3 }, { x: 7, y: 3 });

  assert.equal(guide.length > 16, true);
  for (const point of guide) {
    assertApproxEqual(distanceBetweenTestPoints(point, { x: 2, y: 3 }), 5);
  }
});

test("persistent polygon control circle follows stored center and radius", () => {
  const guide = getPolygonControlCircleWorldPoints({
    id: "poly-a",
    kind: "polygon",
    center: { x: 2, y: 3 },
    radius: 5,
    points: getPolygonWorldPoints({ x: 2, y: 3 }, { x: 7, y: 3 })
  });

  assert.equal(guide.length > 16, true);
  for (const point of guide) {
    assertApproxEqual(distanceBetweenTestPoints(point, { x: 2, y: 3 }), 5);
  }
});

test("draft polygon side dimension is permanent editable state", () => {
  const state = {
    activeTool: "inscribedpolygon",
    toolDraft: {
      points: [{ x: 0, y: 0 }],
      previewPoint: { x: 10, y: 0 },
      dimensionValues: {}
    }
  };

  const changed = applyDraftDimensionValue(state, "sides", 8);

  assert.equal(changed, true);
  assert.equal(state.toolDraft.polygonSideCount, 8);
  assert.deepEqual(state.toolDraft.dimensionValues, { sides: 8 });
  assert.deepEqual(state.toolDraft.previewPoint, { x: 10, y: 0 });
});

test("polygon wheel changes side count without locking dimension input", () => {
  const state = {
    activeTool: "inscribedpolygon",
    toolDraft: {
      points: [{ x: 0, y: 0 }],
      previewPoint: { x: 10, y: 0 },
      dimensionValues: { radius: 10 },
      polygonSideCount: 6
    }
  };

  const changed = adjustPolygonSideCount(state, -120);

  assert.equal(changed, true);
  assert.equal(state.toolDraft.polygonSideCount, 7);
  assert.deepEqual(state.toolDraft.dimensionValues, { radius: 10 });
});

test("polygon placement supports shifted vertical polar snap", () => {
  const state = {
    polarSnapIncrementDegrees: 15,
    view: { scale: 10 },
    toolDraft: {
      points: [{ x: 0, y: 0 }]
    }
  };

  const snapped = applyPolarSnapIfRequested(
    state,
    { x: 0.3, y: 10 },
    "inscribedpolygon",
    { shiftKey: true });

  assertApproxEqual(snapped.x, 0);
  assertApproxEqual(snapped.y, Math.hypot(0.3, 10));
});

test("draft midpoint line dimension uses full mirrored line length", () => {
  const state = {
    activeTool: "midpointline",
    toolDraft: {
      points: [{ x: 10, y: 10 }],
      previewPoint: { x: 13, y: 14 }
    }
  };

  const changed = applyDraftDimensionValue(state, "length", 10);

  assert.equal(changed, true);
  assert.deepEqual(state.toolDraft.previewPoint, { x: 13, y: 14 });
});

test("draft circle diameter updates half-sized radius along current direction", () => {
  const state = {
    activeTool: "centercircle",
    toolDraft: {
      points: [{ x: 5, y: 5 }],
      previewPoint: { x: 8, y: 9 }
    }
  };

  const changed = applyDraftDimensionValue(state, "diameter", 10);

  assert.equal(changed, true);
  assert.deepEqual(state.toolDraft.previewPoint, { x: 8, y: 9 });
  assert.deepEqual(getSketchToolDimensionLocks(state.toolDraft), { keys: ["diameter"], values: [10] });
});

test("circle creation preview measures diameter and leaves arc radius semantics intact", () => {
  const state = createHitTestState([]);
  const dimensions = getCenterCirclePreviewDimensions(state, { x: 5, y: 5 }, { x: 8, y: 9 });
  assert.equal(dimensions.length, 1);
  assert.equal(dimensions[0].key, "diameter");
  assert.equal(dimensions[0].label, "Diameter");
  assert.equal(dimensions[0].value, 10);
  assert.equal(applyDraftDimensionValue({activeTool: "centercircle", toolDraft: {
    points: [{x: 0, y: 0}], previewPoint: {x: 1, y: 0}
  }}, "diameter", 0), false);
});

test("draft rectangle dimensions preserve dragged quadrant", () => {
  const state = {
    activeTool: "twopointrectangle",
    toolDraft: {
      points: [{ x: 10, y: 10 }],
      previewPoint: { x: 8, y: 13 }
    }
  };

  assert.equal(applyDraftDimensionValue(state, "width", 6), true);
  assert.deepEqual(state.toolDraft.previewPoint, { x: 4, y: 13 });

  assert.equal(applyDraftDimensionValue(state, "height", 4), true);
  assert.deepEqual(state.toolDraft.previewPoint, { x: 4, y: 14 });
});

test("draft aligned rectangle length preserves baseline direction", () => {
  const state = {
    activeTool: "alignedrectangle",
    toolDraft: {
      points: [{ x: 1, y: 2 }],
      previewPoint: { x: 4, y: 6 }
    }
  };

  const changed = applyDraftDimensionValue(state, "length", 10);

  assert.equal(changed, true);
  assert.deepEqual(state.toolDraft.previewPoint, { x: 7, y: 10 });
});

test("draft aligned rectangle depth preserves side of baseline", () => {
  const state = {
    activeTool: "alignedrectangle",
    toolDraft: {
      points: [{ x: 0, y: 0 }, { x: 4, y: 0 }],
      previewPoint: { x: 4, y: 3 }
    }
  };

  const changed = applyDraftDimensionValue(state, "depth", 5);

  assert.equal(changed, true);
  assert.deepEqual(state.toolDraft.previewPoint, { x: 4, y: 5 });
});

test("aligned rectangle corners project depth perpendicular to baseline", () => {
  const corners = getAlignedRectangleCorners(
    { x: 0, y: 0 },
    { x: 4, y: 0 },
    { x: 3, y: 2 }
  );

  assert.deepEqual(corners, [
    { x: 0, y: 0 },
    { x: 4, y: 0 },
    { x: 4, y: 2 },
    { x: 0, y: 2 }
  ]);
});

test("center rectangle corners mirror the corner across center", () => {
  const corners = getCenterRectangleCorners(
    { x: 10, y: 10 },
    { x: 13, y: 14 }
  );

  assert.deepEqual(corners, [
    { x: 7, y: 6 },
    { x: 13, y: 6 },
    { x: 13, y: 14 },
    { x: 7, y: 14 }
  ]);
});

test("three point circle returns circumcenter and radius", () => {
  const circle = getThreePointCircle(
    { x: 0, y: 1 },
    { x: 1, y: 0 },
    { x: -1, y: 0 }
  );

  assertApproxEqual(circle.center.x, 0);
  assertApproxEqual(circle.center.y, 0);
  assertApproxEqual(circle.radius, 1);
});

test("three point circle rejects collinear points", () => {
  assert.equal(getThreePointCircle(
    { x: 0, y: 0 },
    { x: 1, y: 1 },
    { x: 2, y: 2 }
  ), null);
});

test("three point arc returns arc through the selected through point", () => {
  const arc = getThreePointArc(
    { x: 1, y: 0 },
    { x: 0, y: 1 },
    { x: -1, y: 0 }
  );

  assertApproxEqual(arc.center.x, 0);
  assertApproxEqual(arc.center.y, 0);
  assertApproxEqual(arc.radius, 1);
  assertApproxEqual(arc.startAngleDegrees, 0);
  assertApproxEqual(arc.endAngleDegrees, 180);
});

test("three point arc chooses the sweep containing the through point", () => {
  const arc = getThreePointArc(
    { x: 1, y: 0 },
    { x: 0, y: -1 },
    { x: -1, y: 0 }
  );

  assertApproxEqual(arc.center.x, 0);
  assertApproxEqual(arc.center.y, 0);
  assertApproxEqual(arc.radius, 1);
  assertApproxEqual(arc.startAngleDegrees, 180);
  assertApproxEqual(arc.endAngleDegrees, 360);
});

test("three point arc preview prompts only radius", () => {
  const state = createHitTestState([]);
  const dimensions = getThreePointArcPreviewDimensions(
    state,
    { x: 1, y: 0 },
    { x: Math.SQRT1_2, y: Math.SQRT1_2 },
    { x: 0, y: 1 }
  );

  assert.deepEqual(dimensions.map(dimension => dimension.key), ["radius"]);
  assertApproxEqual(dimensions[0].value, 1);
  assert.equal(Number.isFinite(dimensions[0].point.x), true);
  assert.equal(Number.isFinite(dimensions[0].point.y), true);
});

test("three point arc sweep dimension updates the preview endpoint", () => {
  const state = {
    activeTool: "threepointarc",
    toolDraft: {
      points: [{ x: 1, y: 0 }, { x: Math.SQRT1_2, y: Math.SQRT1_2 }],
      previewPoint: { x: 0, y: 1 },
      dimensionValues: {}
    }
  };

  assert.equal(applyDraftDimensionValue(state, "sweep", 120), true);

  const arc = getThreePointArc(
    state.toolDraft.points[0],
    state.toolDraft.points[1],
    state.toolDraft.previewPoint);
  const arcState = getThreePointArcConstructionState(
    state.toolDraft.points[0],
    state.toolDraft.points[1],
    state.toolDraft.previewPoint);

  assertApproxEqual(arc.radius, 1);
  assertApproxEqual(arcState.sweepDegrees, 120);
});

test("three point arc radius dimension updates the preview radius", () => {
  const state = {
    activeTool: "threepointarc",
    toolDraft: {
      points: [{ x: 1, y: 0 }, { x: 0, y: 1 }],
      previewPoint: { x: -1, y: 0 },
      dimensionValues: {}
    }
  };

  assert.equal(applyDraftDimensionValue(state, "radius", 2), true);

  const arc = getThreePointArc(
    state.toolDraft.points[0],
    state.toolDraft.points[1],
    state.toolDraft.previewPoint);

  assertApproxEqual(arc.radius, 2);
});

test("three point arc rejects collinear points", () => {
  assert.equal(getThreePointArc(
    { x: 0, y: 0 },
    { x: 1, y: 1 },
    { x: 2, y: 2 }
  ), null);
});

test("center point arc uses start radius and end angle", () => {
  const arc = getCenterPointArc(
    { x: 0, y: 0 },
    { x: 2, y: 0 },
    { x: 0, y: 5 }
  );

  assertApproxEqual(arc.center.x, 0);
  assertApproxEqual(arc.center.y, 0);
  assertApproxEqual(arc.radius, 2);
  assertApproxEqual(arc.startAngleDegrees, 0);
  assertApproxEqual(arc.endAngleDegrees, 90);
});

test("center point arc chooses clockwise shortest visual sweep", () => {
  const arc = getCenterPointArc(
    { x: 0, y: 0 },
    { x: 2, y: 0 },
    { x: 0, y: -5 }
  );

  assertApproxEqual(arc.center.x, 0);
  assertApproxEqual(arc.center.y, 0);
  assertApproxEqual(arc.radius, 2);
  assertApproxEqual(arc.startAngleDegrees, 270);
  assertApproxEqual(arc.endAngleDegrees, 360);
});

test("center point arc uses clockwise shortest visual sweep past zero", () => {
  const arc = getCenterPointArc(
    { x: 0, y: 0 },
    { x: 0, y: 2 },
    { x: 5, y: 0 }
  );

  assertApproxEqual(arc.startAngleDegrees, 0);
  assertApproxEqual(arc.endAngleDegrees, 90);
});

test("center point arc rejects degenerate radius", () => {
  assert.equal(getCenterPointArc(
    { x: 0, y: 0 },
    { x: 0, y: 0 },
    { x: 0, y: 5 }
  ), null);
});

test("tangent arc uses start tangent and endpoint", () => {
  const arc = getTangentArc(
    { x: 0, y: 0 },
    { x: 1, y: 0 },
    { x: 2, y: 2 }
  );

  assertApproxEqual(arc.center.x, 0);
  assertApproxEqual(arc.center.y, 2);
  assertApproxEqual(arc.radius, 2);
  assertApproxEqual(arc.startAngleDegrees, 270);
  assertApproxEqual(arc.endAngleDegrees, 360);
});

test("tangent arc rejects parallel tangent and chord", () => {
  assert.equal(getTangentArc(
    { x: 0, y: 0 },
    { x: 1, y: 0 },
    { x: 2, y: 0 }
  ), null);
});

test("line chain hover toggles to a tangent arc draft and back to a line draft", () => {
  const chainContext = getSketchChainContextFromCommittedTool(
    "line",
    [{ x: 0, y: 0 }, { x: 4, y: 0 }]
  );
  const state = {
    activeTool: "line",
    sketchChainContext: chainContext,
    sketchChainVertexHovering: false,
    toolDraft: {
      points: [{ x: 4, y: 0 }],
      previewPoint: { x: 6, y: 0 }
    },
    dimensionInputs: new Map(),
    acquiredSnapPoints: [{ label: "end", point: { x: 4, y: 0 } }],
    view: {
      scale: 10,
      offsetX: 0,
      offsetY: 100
    }
  };

  assert.equal(tryToggleSketchChainToolAtPoint(state, { x: 70, y: 100 }), false);
  assert.equal(state.activeTool, "line");

  const chainVertexTarget = {
    kind: "point",
    point: { x: 4, y: 0 },
    label: "end"
  };

  assert.equal(tryToggleSketchChainToolAtPoint(state, { x: 40, y: 100 }, chainVertexTarget), true);
  assert.equal(state.activeTool, "tangentarc");
  assert.deepEqual(state.toolDraft.points, [{ x: 4, y: 0 }, { x: 8, y: 0 }]);
  assert.equal(state.toolDraft.previewPoint, null);
  assert.equal(state.sketchChainVertexHovering, true);
  assert.deepEqual(state.acquiredSnapPoints, []);

  assert.equal(tryToggleSketchChainToolAtPoint(state, { x: 40, y: 100 }, chainVertexTarget), false);
  assert.equal(state.activeTool, "tangentarc");
  assert.equal(tryToggleSketchChainToolAtPoint(state, { x: 80, y: 100 }), false);
  assert.equal(state.sketchChainVertexHovering, false);

  assert.equal(tryToggleSketchChainToolAtPoint(state, { x: 40, y: 100 }, chainVertexTarget), true);
  assert.equal(state.activeTool, "line");
  assert.deepEqual(state.toolDraft.points, [{ x: 4, y: 0 }]);
});

test("committed tangent arc chain continues from the arc endpoint", () => {
  const chainContext = getSketchChainContextFromCommittedTool(
    "tangentarc",
    [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 2, y: 2 }]
  );

  const lineDraft = getChainedSketchToolDraft("tangentarc", "line", chainContext);
  assert.deepEqual(lineDraft.points, [{ x: 2, y: 2 }]);

  const arcDraft = getChainedSketchToolDraft("line", "tangentarc", chainContext);
  assert.equal(arcDraft.points.length, 2);
  assert.deepEqual(arcDraft.points[0], { x: 2, y: 2 });
  assert.ok(distanceBetweenTestPoints(arcDraft.points[0], arcDraft.points[1]) > 0);
});

test("tangent arc commit returns to line from the arc endpoint", () => {
  const state = getPostCommitSketchToolState(
    "tangentarc",
    [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 2, y: 2 }],
    true
  );

  assert.equal(state.activeTool, "line");
  assert.equal(state.toolDraft.points.length, 1);
  assert.deepEqual(state.toolDraft.points[0], { x: 2, y: 2 });
  assert.equal(state.toolDraft.previewPoint, null);
  assert.equal(state.sketchChainVertexHovering, false);
  assert.equal(state.sketchChainToggleRequiresExit, true);
});

test("tangent arc preview does not mark the tangent control point as a vertex", () => {
  const markers = getSketchToolPreviewMarkerPoints(
    "tangentarc",
    [{ x: 4, y: 0 }, { x: 8, y: 0 }]
  );

  assert.deepEqual(markers, [{ x: 4, y: 0 }]);
});

test("tangent arc invalid fallback does not draw the mirrored tangent-control segment", () => {
  assert.deepEqual(
    getTangentArcFallbackPreviewPoints(
      { x: 4, y: 0 },
      { x: 8, y: 0 },
      { x: 5, y: 0 }
    ),
    [{ x: 4, y: 0 }, { x: 5, y: 0 }]
  );

  assert.deepEqual(
    getTangentArcFallbackPreviewPoints(
      { x: 4, y: 0 },
      { x: 8, y: 0 },
      { x: 4, y: 0 }
    ),
    []
  );
});

test("tangent arc radius key-in updates the preview and creates a radius lock", () => {
  const state = {
    activeTool: "tangentarc",
    toolDraft: {
      points: [{ x: 0, y: 0 }, { x: 1, y: 0 }],
      previewPoint: { x: 2, y: 2 },
      dimensionValues: {}
    }
  };

  assert.equal(applyDraftDimensionValue(state, "radius", 5), true);

  const arc = getTangentArc(
    state.toolDraft.points[0],
    state.toolDraft.points[1],
    state.toolDraft.previewPoint
  );

  assertApproxEqual(arc.radius, 5);
  assert.deepEqual(getSketchToolDimensionLocks(state.toolDraft), {
    keys: ["radius"],
    values: [5]
  });
});

test("center point arc sweep dimension updates the preview endpoint", () => {
  const state = {
    activeTool: "centerpointarc",
    toolDraft: {
      points: [{ x: 0, y: 0 }, { x: 1, y: 0 }],
      previewPoint: { x: 0, y: 1 },
      dimensionValues: {}
    }
  };

  assert.equal(applyDraftDimensionValue(state, "sweep", 120), true);

  const arc = getCenterPointArc(
    state.toolDraft.points[0],
    state.toolDraft.points[1],
    state.toolDraft.previewPoint);

  assertApproxEqual(getPositiveTestSweep(arc.startAngleDegrees, arc.endAngleDegrees), 120);
});

test("chain tool toggle is suppressed until the pointer leaves the committed vertex", () => {
  const state = {
    ...getPostCommitSketchToolState(
      "line",
      [{ x: 0, y: 0 }, { x: 4, y: 0 }]
    ),
    dimensionInputs: new Map(),
    acquiredSnapPoints: [],
    view: {
      scale: 10,
      offsetX: 0,
      offsetY: 100
    }
  };
  const chainVertexTarget = {
    kind: "point",
    point: { x: 4, y: 0 },
    label: "end"
  };

  assert.equal(tryToggleSketchChainToolAtPoint(state, { x: 40, y: 100 }, chainVertexTarget), false);
  assert.equal(state.activeTool, "line");
  assert.equal(state.sketchChainToggleRequiresExit, true);

  assert.equal(tryToggleSketchChainToolAtPoint(state, { x: 70, y: 100 }), false);
  assert.equal(state.sketchChainToggleRequiresExit, false);

  assert.equal(tryToggleSketchChainToolAtPoint(state, { x: 40, y: 100 }, chainVertexTarget), true);
  assert.equal(state.activeTool, "tangentarc");
});

test("line chain hover toggles at the committed vertex even without a point target hit", () => {
  const state = {
    ...getPostCommitSketchToolState(
      "line",
      [{ x: 0, y: 0 }, { x: 4, y: 0 }]
    ),
    dimensionInputs: new Map(),
    acquiredSnapPoints: [],
    view: {
      scale: 10,
      offsetX: 0,
      offsetY: 100
    }
  };

  assert.equal(tryToggleSketchChainToolAtPoint(state, { x: 70, y: 100 }), false);
  assert.equal(state.sketchChainToggleRequiresExit, false);
  assert.equal(tryToggleSketchChainToolAtPoint(state, { x: 40, y: 100 }, null), true);
  assert.equal(state.activeTool, "tangentarc");
});

test("line after tangent arc snaps along the arc endpoint tangent", () => {
  const chainContext = getSketchChainContextFromCommittedTool(
    "tangentarc",
    [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 2, y: 2 }]
  );
  const state = {
    activeTool: "line",
    document: { entities: [] },
    acquiredSnapPoints: [],
    sketchChainContext: chainContext,
    toolDraft: {
      points: [{ x: 2, y: 2 }]
    },
    view: {
      scale: 10,
      offsetX: 0,
      offsetY: 100
    }
  };

  const hit = getDynamicSketchSnapHit(state, { x: 20.5, y: 50 });

  assert.equal(hit.target.label, "tangent-chain");
  assert.equal(getPointTargetMarker(hit.target), "tangent");
  assertApproxEqual(hit.target.point.x, 2);
  assertApproxEqual(hit.target.point.y, 5);
});

test("line started on straight geometry gets a perpendicular snap", () => {
  const edge = {
    id: "edge",
    kind: "line",
    points: [{ x: 0, y: 0 }, { x: 10, y: 0 }]
  };
  const state = {
    activeTool: "line",
    document: { entities: [edge] },
    acquiredSnapPoints: [],
    toolDraft: {
      points: [{ x: 4, y: 0 }],
      startSnapTarget: {
        kind: "entity",
        key: "edge",
        entityId: "edge",
        entity: edge,
        snapPoint: { x: 4, y: 0 }
      }
    },
    view: {
      scale: 10,
      offsetX: 0,
      offsetY: 100
    }
  };

  const hit = getDynamicSketchSnapHit(state, { x: 40.5, y: 60 });

  assert.equal(hit.target.label, "perpendicular-edge");
  assertApproxEqual(hit.target.point.x, 4);
  assertApproxEqual(hit.target.point.y, 4);
  assert.deepEqual(hit.target.guides.map(guide => guide.orientation), ["segment"]);
});

test("line started on a polygon side gets a perpendicular snap from that side", () => {
  const polygon = {
    id: "poly",
    kind: "polygon",
    points: [{ x: -5, y: -5 }, { x: 5, y: -5 }, { x: 5, y: 5 }, { x: -5, y: 5 }]
  };
  const state = {
    activeTool: "line",
    document: { entities: [polygon] },
    acquiredSnapPoints: [],
    toolDraft: {
      points: [{ x: 5, y: 2 }],
      startSnapTarget: {
        kind: "entity",
        key: "poly",
        entityId: "poly",
        entity: polygon,
        snapPoint: { x: 5, y: 2 }
      }
    },
    view: {
      scale: 10,
      offsetX: 0,
      offsetY: 100
    }
  };

  const hit = getDynamicSketchSnapHit(state, { x: 80, y: 80.5 });

  assert.equal(hit.target.label, "perpendicular-poly");
  assertApproxEqual(hit.target.point.x, 8);
  assertApproxEqual(hit.target.point.y, 2);
});

test("line started on circular geometry gets a normal snap", () => {
  const circle = {
    id: "hole",
    kind: "circle",
    center: { x: 0, y: 0 },
    radius: 5
  };
  const state = {
    activeTool: "line",
    document: { entities: [circle] },
    acquiredSnapPoints: [],
    toolDraft: {
      points: [{ x: 3, y: 4 }],
      startSnapTarget: {
        kind: "entity",
        key: "hole",
        entityId: "hole",
        entity: circle,
        snapPoint: { x: 3, y: 4 }
      }
    },
    view: {
      scale: 10,
      offsetX: 0,
      offsetY: 100
    }
  };

  const hit = getDynamicSketchSnapHit(state, { x: 60, y: 20 });

  assert.equal(hit.target.label, "normal-hole");
  assertApproxEqual(hit.target.point.x, 6);
  assertApproxEqual(hit.target.point.y, 8);
  assert.deepEqual(hit.target.guides.map(guide => guide.orientation), ["segment"]);
});

test("locked draft dimensions reapply after cursor movement", () => {
  const state = {
    activeTool: "line",
    toolDraft: {
      points: [{ x: 0, y: 0 }],
      previewPoint: { x: 0, y: 2 },
      dimensionValues: { length: 10 }
    }
  };

  const changed = applyLockedDraftDimensions(state);

  assert.equal(changed, true);
  assert.deepEqual(state.toolDraft.previewPoint, { x: 0, y: 10 });
});

test("offset draft dimension keeps the side pick independent of the keyed distance", () => {
  const state = createHitTestState([
    {
      id: "edge",
      kind: "line",
      points: [{ x: 0, y: 0 }, { x: 10, y: 0 }]
    }
  ]);
  state.activeTool = "offset";
  state.selectedKeys = new Set(["edge"]);
  state.toolDraft = {
    points: [],
    previewPoint: { x: 2, y: 3 },
    dimensionValues: {}
  };

  const changed = applyDraftDimensionValue(state, "offset", 5);

  assert.equal(changed, true);
  assertApproxEqual(state.toolDraft.previewPoint.x, 2);
  assertApproxEqual(state.toolDraft.previewPoint.y, 3);
  assert.equal(state.toolDraft.dimensionValues.offset, 5);
});

test("rotate draft dimension accepts signed angle input", () => {
  const state = {
    activeTool: "rotate",
    toolDraft: {
      points: [{ x: 0, y: 0 }, { x: 4, y: 0 }],
      previewPoint: null,
      dimensionValues: {}
    }
  };

  const changed = applyDraftDimensionValue(state, "angle", -30);

  assert.equal(changed, true);
  assert.equal(state.toolDraft.dimensionValues.angle, -30);
  assertApproxEqual(state.toolDraft.previewPoint.x, 3.4641016151);
  assertApproxEqual(state.toolDraft.previewPoint.y, -2);
});

test("modify tool dimension locks include signed rotate angles", () => {
  const locks = getModifyToolDimensionLocks({
    dimensionValues: {
      angle: -45,
      ignored: Number.NaN,
      zero: 0
    }
  });

  assert.deepEqual(locks.keys, ["angle"]);
  assert.deepEqual(locks.values, [-45]);
});

test("sketch tool dimension locks only include finite positive values", () => {
  const locks = getSketchToolDimensionLocks({
    dimensionValues: {
      length: 12.5,
      height: 0,
      ignored: Number.NaN,
      width: "7"
    }
  });

  assert.deepEqual(locks.keys, ["length", "width"]);
  assert.deepEqual(locks.values, [12.5, 7]);
});

test("polygon side count draft exports as side lock without mutating dimension input", () => {
  const locks = getSketchToolDimensionLocks({
    polygonSideCount: 8,
    dimensionValues: {
      radius: 10
    }
  });

  assert.deepEqual(locks.keys, ["radius", "sides"]);
  assert.deepEqual(locks.values, [10, 8]);
});

test("shift is polar snap instead of pan while sketch tools are active", () => {
  assert.equal(isPanPointerDownForTool({ button: 0, shiftKey: true }, "line"), false);
  assert.equal(isPanPointerDownForTool({ button: 0, shiftKey: true }, "select"), false);
  assert.equal(isPanPointerDownForTool({ button: 1, shiftKey: false }, "line"), true);
  assert.equal(isPanPointerDownForTool({ button: 2, shiftKey: false }, "line"), false);
});

test("rotate target point supports polar snap from the rotation center", () => {
  const state = {
    activeTool: "rotate",
    view: { scale: 100 },
    polarSnapIncrementDegrees: 15,
    toolDraft: {
      points: [{ x: 0, y: 0 }, { x: 4, y: 0 }],
      previewPoint: null
    }
  };

  const snapped = applyPolarSnapIfRequested(state, { x: 3, y: 3.2 }, "rotate", { shiftKey: true });

  assertApproxEqual(snapped.x, Math.hypot(3, 3.2) * Math.SQRT1_2);
  assertApproxEqual(snapped.y, Math.hypot(3, 3.2) * Math.SQRT1_2);
});

test("dynamic inferred target is hidden when cursor moves away from it", () => {
  const state = {
    pointerScreenPoint: { x: 100, y: 100 },
    view: {
      scale: 1,
      offsetX: 0,
      offsetY: 0
    }
  };

  const target = {
    dynamic: true,
    point: { x: 0, y: 0 }
  };

  assert.equal(isDynamicTargetCurrentToPointer(state, target), false);
  state.pointerScreenPoint = { x: 3, y: -4 };
  assert.equal(isDynamicTargetCurrentToPointer(state, target), true);
  assert.equal(isDynamicTargetCurrentToPointer(state, { dynamic: false, point: { x: 0, y: 0 } }), true);
});

test("three point circle snaps the third point to line tangency", () => {
  const state = createHitTestState([
    {
      id: "edge",
      kind: "line",
      points: [{ x: -10, y: 2 }, { x: 10, y: 2 }]
    }
  ]);
  state.activeTool = "threepointcircle";
  state.toolDraft = {
    points: [{ x: 0, y: 0 }, { x: 4, y: 0 }],
    previewPoint: null
  };

  const target = findNearestTarget(state, { x: 20, y: 80 });

  assert.equal(target.dynamic, true);
  assert.equal(target.label.startsWith("circle-tangent-edge"), true);
  assertApproxEqual(target.point.x, 2);
  assertApproxEqual(target.point.y, 2);
});

test("three point circle snaps the third point to curve tangency", () => {
  const tangentPoint = { x: Math.SQRT1_2, y: Math.SQRT1_2 };
  const newCircleCenter = { x: 3 * Math.SQRT1_2, y: 3 * Math.SQRT1_2 };
  const perpendicular = { x: -Math.SQRT1_2, y: Math.SQRT1_2 };
  const state = createHitTestState([
    {
      id: "hole",
      kind: "circle",
      center: { x: 0, y: 0 },
      radius: 1
    }
  ]);
  state.view.scale = 20;
  state.activeTool = "threepointcircle";
  state.toolDraft = {
    points: [
      {
        x: newCircleCenter.x + (2 * perpendicular.x),
        y: newCircleCenter.y + (2 * perpendicular.y)
      },
      {
        x: newCircleCenter.x - (2 * perpendicular.x),
        y: newCircleCenter.y - (2 * perpendicular.y)
      }
    ],
    previewPoint: null
  };

  const target = findNearestTarget(state, {
    x: tangentPoint.x * state.view.scale,
    y: state.view.offsetY - (tangentPoint.y * state.view.scale)
  });

  assert.equal(target.dynamic, true);
  assert.equal(target.label.startsWith("circle-tangent-hole"), true);
  assertApproxEqual(target.point.x, tangentPoint.x);
  assertApproxEqual(target.point.y, tangentPoint.y);
});

test("line polar snap is ortho only near an ortho axis by default", () => {
  const state = {
    polarSnapIncrementDegrees: 15,
    view: {
      scale: 1
    },
    toolDraft: {
      points: [{ x: 0, y: 0 }]
    }
  };
  const nearHorizontal = { x: 10, y: 3 };
  const nearRadius = Math.hypot(nearHorizontal.x, nearHorizontal.y);

  const ortho = applyPolarSnapIfRequested(state, nearHorizontal, "line", { shiftKey: false });
  assertApproxEqual(ortho.x, nearRadius);
  assertApproxEqual(ortho.y, 0);

  const free = applyPolarSnapIfRequested(state, { x: 10, y: 8 }, "line", { shiftKey: false });
  assert.deepEqual(free, { x: 10, y: 8 });

  const fine = applyPolarSnapIfRequested(state, nearHorizontal, "line", { shiftKey: true });
  assertApproxEqual(fine.x, Math.cos(Math.PI / 12) * nearRadius);
  assertApproxEqual(fine.y, Math.sin(Math.PI / 12) * nearRadius);
});

test("ellipse polar snap uses the center while placing the major axis", () => {
  const state = {
    view: {
      scale: 1
    },
    toolDraft: {
      points: [{ x: 0, y: 0 }]
    }
  };
  const nearHorizontal = { x: 10, y: 3 };
  const nearRadius = Math.hypot(nearHorizontal.x, nearHorizontal.y);

  const snapped = applyPolarSnapIfRequested(state, nearHorizontal, "ellipse", { shiftKey: false });

  assertApproxEqual(snapped.x, nearRadius);
  assertApproxEqual(snapped.y, 0);
});

test("aligned rectangle polar snap uses the last placed point for depth", () => {
  const state = {
    view: {
      scale: 1
    },
    toolDraft: {
      points: [{ x: 0, y: 0 }, { x: 10, y: 0 }]
    }
  };
  const nearVerticalFromBaselineEnd = { x: 13, y: 10 };
  const radius = Math.hypot(3, 10);

  const snapped = applyPolarSnapIfRequested(state, nearVerticalFromBaselineEnd, "alignedrectangle", { shiftKey: false });

  assertApproxEqual(snapped.x, 10);
  assertApproxEqual(snapped.y, radius);
});

test("dimension active key defaults and cycles through all visible dimensions", () => {
  const dimensions = [{ key: "width" }, { key: "height" }];

  assert.equal(getDefaultActiveDimensionKey(dimensions, null), "width");
  assert.equal(getDefaultActiveDimensionKey(dimensions, "height"), "height");
  assert.equal(getDefaultActiveDimensionKey(dimensions, "radius"), "width");
  assert.equal(getNextDimensionKey(dimensions, "width", false), "height");
  assert.equal(getNextDimensionKey(dimensions, "height", false), "width");
  assert.equal(getNextDimensionKey(dimensions, "width", true), "height");
});

test("pending dimension focus waits until requested key becomes visible", () => {
  const pending = resolveActiveDimensionKey([], null, "depth");

  assert.deepEqual(pending, {
    activeKey: null,
    pendingKey: "depth"
  });

  assert.deepEqual(
    resolveActiveDimensionKey([{ key: "length" }, { key: "depth" }], null, pending.pendingKey),
    {
      activeKey: "depth",
      pendingKey: null
    });
});

test("focused dimension key stays active when no pending focus is waiting", () => {
  assert.deepEqual(
    resolveActiveDimensionKey([{ key: "length" }, { key: "depth" }], "length", null, "depth"),
    {
      activeKey: "depth",
      pendingKey: null
    });
});

test("pending dimension focus wins over stale focused key during command phase change", () => {
  assert.deepEqual(
    resolveActiveDimensionKey([{ key: "length" }, { key: "depth" }], "length", "depth", "length"),
    {
      activeKey: "depth",
      pendingKey: null
    });
});

test("sequential sketch tools preserve first keyed dimension and request the next input on click", () => {
  const ellipseNextPoints = [{ x: 0, y: 0 }, { x: 5, y: 0 }];
  const alignedRectangleNextPoints = [{ x: 0, y: 0 }, { x: 5, y: 0 }];

  assert.equal(shouldPreserveDraftDimensionsForNextPoint("ellipse", ellipseNextPoints), true);
  assert.equal(getNextSketchToolDimensionFocusKey("ellipse", ellipseNextPoints), "minor");
  assert.equal(shouldPreserveDraftDimensionsForNextPoint("alignedrectangle", alignedRectangleNextPoints), true);
  assert.equal(getNextSketchToolDimensionFocusKey("alignedrectangle", alignedRectangleNextPoints), "depth");
});

test("visible dimension descriptors preserve drawn order instead of map insertion order", () => {
  const state = {
    visibleDimensionKeys: ["length", "depth"],
    dimensionInputs: new Map([
      ["depth", {}],
      ["length", {}]
    ])
  };

  assert.deepEqual(getVisibleDimensionDescriptors(state), [{ key: "length" }, { key: "depth" }]);
});

test("focused dimension input keeps typed locks but refreshes live preview when unlocked", () => {
  assert.equal(shouldRefreshDimensionInputValue(true, true), false);
  assert.equal(shouldRefreshDimensionInputValue(true, false), true);
  assert.equal(shouldRefreshDimensionInputValue(false, true), true);
  assert.equal(shouldRefreshDimensionInputValue(true, false, true), false);

  assert.equal(shouldAutoSelectDimensionInputValue(true, false, false, true), true);
  assert.equal(shouldAutoSelectDimensionInputValue(true, true, false, true), false);
  assert.equal(shouldAutoSelectDimensionInputValue(true, false, true, true), false);
  assert.equal(shouldAutoSelectDimensionInputValue(true, false, false, false), false);
  assert.equal(shouldCommitDimensionInputOnBlur(false, false, false), false);
  assert.equal(shouldCommitDimensionInputOnBlur(false, false, true), true);
  assert.equal(shouldCommitDimensionInputOnBlur(true, false, true), false);
  assert.equal(shouldCommitDimensionInputOnBlur(false, true, true), false);
  assert.equal(shouldCommitDimensionInputOnChange(false, false), false);
  assert.equal(shouldCommitDimensionInputOnChange(false, true), true);
  assert.equal(shouldCommitDimensionInputOnChange(true, true), false);
});

test("dimension drag marks persistent inputs to skip synthetic blur commits", () => {
  const draftInput = { dataset: {} };
  const persistentInput = { dataset: {} };
  const state = {
    dimensionInputs: new Map([["draft", draftInput]]),
    persistentDimensionInputs: new Map([["persistent", persistentInput]])
  };

  markDimensionInputsToSkipNextBlurCommit(state);

  assert.equal(draftInput.dataset.skipNextBlurCommit, "true");
  assert.equal(draftInput.dataset.skipNextChangeCommit, "true");
  assert.equal(persistentInput.dataset.skipNextBlurCommit, "true");
  assert.equal(persistentInput.dataset.skipNextChangeCommit, "true");
});

test("inference guides stop rendering after a maximum screen distance", () => {
  const state = {
    view: {
      scale: 1,
      offsetX: 0,
      offsetY: 0
    }
  };

  assert.equal(isInferenceGuideWithinScreenDistance(
    state,
    { orientation: "vertical", point: { x: 0, y: 0 } },
    { x: 0, y: 100 },
    120
  ), true);
  assert.equal(isInferenceGuideWithinScreenDistance(
    state,
    { orientation: "vertical", point: { x: 0, y: 0 } },
    { x: 0, y: 200 },
    120
  ), false);
  assert.equal(isInferenceGuideWithinScreenDistance(
    state,
    { orientation: "segment", start: { x: 0, y: 0 }, point: { x: 200, y: 0 } },
    { x: 100, y: 0 },
    120
  ), true);
  assert.equal(isInferenceGuideWithinScreenDistance(
    state,
    { orientation: "segment", start: { x: 0, y: 0 }, point: { x: 400, y: 0 } },
    { x: 200, y: 0 },
    120
  ), false);
});

test("two acquired ortho projection keeps both guides when it lands on highlighted geometry", () => {
  const state = {
    activeTool: "line",
    document: {
      entities: [
        {
          id: "horizontal",
          kind: "line",
          points: [{ x: 0, y: 10 }, { x: 30, y: 10 }]
        }
      ]
    },
    acquiredSnapPoints: [
      { label: "lower", point: { x: 20, y: 0 } },
      { label: "left", point: { x: 0, y: 10 } }
    ],
    view: {
      scale: 10,
      offsetX: 0,
      offsetY: 200
    },
    toolDraft: {
      points: [{ x: -5, y: -5 }]
    }
  };
  const highlightedTarget = {
    entity: state.document.entities[0],
    snapPoint: { x: 20, y: 10 }
  };

  const hit = getDynamicSketchSnapHit(state, { x: 200, y: 100 }, highlightedTarget);

  assert.equal(hit.target.point.x, 20);
  assert.equal(hit.target.point.y, 10);
  assert.deepEqual(hit.target.guides.map(guide => guide.orientation).sort(), ["horizontal", "vertical"]);
});

test("used acquired ortho projection refreshes its inactivity timer", () => {
  const now = performance.now();
  const state = {
    activeTool: "line",
    document: {
      entities: [
        {
          id: "horizontal",
          kind: "line",
          points: [{ x: 0, y: 10 }, { x: 30, y: 10 }]
        }
      ]
    },
    acquiredSnapPoints: [
      { key: "lower", label: "lower", point: { x: 20, y: 0 }, acquiredAt: now - 2500 }
    ],
    view: {
      scale: 10,
      offsetX: 0,
      offsetY: 200
    },
    toolDraft: {
      points: [{ x: -5, y: -5 }]
    }
  };
  const highlightedTarget = {
    entity: state.document.entities[0],
    snapPoint: { x: 20, y: 10 }
  };
  const previousTimestamp = state.acquiredSnapPoints[0].acquiredAt;

  const hit = getDynamicSketchSnapHit(state, { x: 200, y: 100 }, highlightedTarget);

  assert.equal(hit.target.point.x, 20);
  assert.equal(hit.target.point.y, 10);
  assert.ok(state.acquiredSnapPoints[0].acquiredAt > previousTimestamp);
  assert.equal(pruneExpiredAcquiredSnapPoints(state, state.acquiredSnapPoints[0].acquiredAt + 2500), false);
  assert.deepEqual(state.acquiredSnapPoints.map(point => point.key), ["lower"]);
});

test("dimension input screen position is clamped inside the canvas", () => {
  const state = {
    canvas: {
      getBoundingClientRect: () => ({ width: 300, height: 200 })
    },
    pixelRatio: 1
  };

  assert.deepEqual(clampDimensionInputScreenPoint(state, { x: 150, y: 100 }, 50, 20), { x: 150, y: 100 });
  assert.deepEqual(clampDimensionInputScreenPoint(state, { x: -40, y: 250 }, 50, 20), { x: 50, y: 180 });
  assert.deepEqual(clampDimensionInputScreenPoint(state, { x: 360, y: -25 }, 50, 20), { x: 250, y: 20 });
});

test("empty persistent dimension edit reverts instead of committing zero", () => {
  assert.deepEqual(getPersistentDimensionCommitValue("", 20), { shouldCommit: false, value: 20 });
  assert.deepEqual(getPersistentDimensionCommitValue("0", 20), { shouldCommit: false, value: 20 });
  assert.deepEqual(getPersistentDimensionCommitValue("12.5", 20), { shouldCommit: true, value: 12.5 });
});

test("transient dimension cleanup removes live draft inputs", () => {
  const removed = [];
  const lengthInput = {
    dataset: {},
    remove: () => removed.push("length")
  };
  const heightInput = {
    dataset: {},
    remove: () => removed.push("height")
  };
  const state = {
    activeDimensionKey: "length",
    dimensionInputs: new Map([
      ["length", lengthInput],
      ["height", heightInput]
    ])
  };

  clearTransientDimensionInputs(state);

  assert.deepEqual(removed, ["length", "height"]);
  assert.equal(state.dimensionInputs.size, 0);
  assert.equal(state.activeDimensionKey, null);
  assert.equal(lengthInput.dataset.skipNextBlurCommit, "true");
  assert.equal(heightInput.dataset.skipNextChangeCommit, "true");
});

test("dimension placement request returns selected references and anchor point", () => {
  const state = {
    activeTool: "dimension",
    dimensionDraft: {
      selectionKeys: ["edge"],
      radialDiameter: false
    },
    view: {
      scale: 2,
      offsetX: 10,
      offsetY: 30
    }
  };

  const request = getDimensionPlacementRequest(state, { x: 14, y: 22 });

  assert.deepEqual(request.selectionKeys, ["edge"]);
  assert.deepEqual(request.anchor, { x: 2, y: 4 });
  assert.equal(request.radialDiameter, false);
});

test("dimension tool entry clears existing canvas selection", () => {
  const state = {
    selectedKeys: new Set(["edge-a", "edge-b"]),
    activeSelectionKey: "edge-b"
  };

  const changed = prepareSelectionForToolEntry(state, "dimension", "select");

  assert.equal(changed, true);
  assert.equal(state.selectedKeys.size, 0);
  assert.equal(state.activeSelectionKey, null);
});

test("dimension tool entry does not clear when already dimensioning", () => {
  const state = {
    selectedKeys: new Set(["edge-a"]),
    activeSelectionKey: "edge-a"
  };

  const changed = prepareSelectionForToolEntry(state, "dimension", "dimension");

  assert.equal(changed, false);
  assert.deepEqual(Array.from(state.selectedKeys), ["edge-a"]);
  assert.equal(state.activeSelectionKey, "edge-a");
});

test("right mouse dimension release backs out the latest picked reference", () => {
  const state = {
    dimensionDraft: {
      selectionKeys: ["edge", "marker|point|mid|2|3"],
      complete: true,
      radialDiameter: false,
      anchorPoint: { x: 4, y: 5 }
    },
    dimensionInputs: new Map()
  };

  const changed = releaseDimensionDraftSelection(state);

  assert.equal(changed, true);
  assert.deepEqual(state.dimensionDraft.selectionKeys, ["edge"]);
  assert.equal(state.dimensionDraft.complete, false);
  assert.equal(state.dimensionDraft.anchorPoint, null);
});

test("dimension tool can extend a selected line to an angle dimension", () => {
  const state = createHitTestState([
    {
      id: "horizontal",
      kind: "line",
      points: [{ x: 0, y: 0 }, { x: 10, y: 0 }]
    },
    {
      id: "vertical",
      kind: "line",
      points: [{ x: 0, y: 0 }, { x: 0, y: 10 }]
    }
  ]);

  assert.equal(canExtendDimensionSelection(state, ["horizontal"], "vertical"), true);
});

test("dimension selection promotes line midpoint snap targets to line references", () => {
  const lineState = createHitTestState([
    {
      id: "base",
      kind: "line",
      points: [{ x: 0, y: 0 }, { x: 10, y: 0 }]
    }
  ]);
  const lineMidpointTarget = findNearestTarget(lineState, { x: 50, y: 100 });

  assert.equal(lineMidpointTarget.kind, "point");
  assert.equal(lineMidpointTarget.label, "mid");
  assert.equal(getDimensionSelectionKey(lineMidpointTarget), "base");
  assert.equal(isDimensionReferenceSetComplete(lineState, ["base"], lineMidpointTarget), true);

  const polylineState = createHitTestState([
    {
      id: "path",
      kind: "polyline",
      points: [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 5 }]
    }
  ]);
  const segmentMidpointTarget = findNearestTarget(polylineState, { x: 50, y: 100 });

  assert.equal(segmentMidpointTarget.kind, "point");
  assert.equal(segmentMidpointTarget.label, "mid-0");
  assert.equal(getDimensionSelectionKey(segmentMidpointTarget), "path|segment|0");
  assert.equal(isDimensionReferenceSetComplete(polylineState, ["path|segment|0"], segmentMidpointTarget), true);
});

test("dimension tool can extend a selected line to a point-line dimension", () => {
  const state = createHitTestState([
    {
      id: "edge",
      kind: "line",
      points: [{ x: 0, y: 0 }, { x: 10, y: 0 }]
    },
    {
      id: "marker",
      kind: "point",
      points: [{ x: 3, y: 4 }]
    }
  ]);

  assert.equal(canExtendDimensionSelection(state, ["edge"], "marker"), true);
});

test("dimension tool does not extend a selected circle with unrelated geometry", () => {
  const state = createHitTestState([
    {
      id: "hole",
      kind: "circle",
      center: { x: 0, y: 0 },
      radius: 3
    },
    {
      id: "edge",
      kind: "line",
      points: [{ x: 0, y: 0 }, { x: 10, y: 0 }]
    }
  ]);

  assert.equal(canExtendDimensionSelection(state, ["hole"], "edge"), false);
});

test("radial dimension preference defaults circles to diameter and arcs to radius", () => {
  assert.equal(getRadialDimensionPreference({ entity: { kind: "circle" } }, {}), true);
  assert.equal(getRadialDimensionPreference({ entity: { kind: "arc" } }, {}), false);
  assert.equal(getRadialDimensionPreference({ entity: { kind: "arc" } }, { shiftKey: true }), true);
});

test("dimension display text prefixes diameter and radius dimensions", () => {
  assert.equal(getDimensionDisplayText({ kind: "diameter", value: 6 }), "\u23006");
  assert.equal(getDimensionDisplayText({ kind: "radius", value: 3 }), "R3");
  assert.equal(getDimensionDisplayText({ kind: "angle", value: 72.077 }), "72.077");
});

test("angle dimension graphics use the line vertex and anchor-selected sweep", () => {
  const state = {
    view: {
      scale: 10,
      offsetX: 0,
      offsetY: 100
    }
  };
  const geometry = getAngleDimensionScreenGeometry(
    state,
    { start: { x: 0, y: 0 }, end: { x: 10, y: 0 } },
    { start: { x: 0, y: 0 }, end: { x: 0, y: 10 } },
    { x: 0, y: 0 },
    { x: 3, y: 3 });

  assert.deepEqual(geometry.vertex, { x: 0, y: 100 });
  assertApproxEqual(geometry.radius, Math.hypot(30, 30));
  assert.equal(geometry.extensionSegments.length, 2);
  assert.equal(geometry.arrows.length, 2);
  assert.ok(geometry.sweep.start < geometry.sweep.end);
});

test("angle dimension graphics keep stored supplementary side when anchor crosses acute side", () => {
  const state = {
    view: {
      scale: 10,
      offsetX: 0,
      offsetY: 100
    }
  };

  const unlocked = getAngleDimensionScreenGeometry(
    state,
    { start: { x: 0, y: 0 }, end: { x: 10, y: 0 } },
    { start: { x: 0, y: 0 }, end: { x: -10, y: 10 } },
    { x: 0, y: 0 },
    { x: 3, y: -3 });
  const locked = getAngleDimensionScreenGeometry(
    state,
    { start: { x: 0, y: 0 }, end: { x: 10, y: 0 } },
    { start: { x: 0, y: 0 }, end: { x: -10, y: 10 } },
    { x: 0, y: 0 },
    { x: 3, y: -3 },
    135);

  assertApproxEqual(Math.abs(unlocked.sweep.end - unlocked.sweep.start) * 180 / Math.PI, 45);
  assertApproxEqual(Math.abs(locked.sweep.end - locked.sweep.start) * 180 / Math.PI, 135);
});

test("diameter dimension uses an outside leader with a text gap", () => {
  const geometry = getRadialDimensionScreenGeometry(
    { x: 100, y: 100 },
    30,
    { x: 200, y: 100 },
    true
  );

  assert.deepEqual(geometry.segments, [
    { start: { x: 130, y: 100 }, end: { x: 188, y: 100 } }
  ]);
  assert.deepEqual(geometry.arrows, [
    { point: { x: 130, y: 100 }, toward: { x: 100, y: 100 } }
  ]);
});

test("radial dimension arrow flips when the text anchor is inside", () => {
  const geometry = getRadialDimensionScreenGeometry(
    { x: 100, y: 100 },
    30,
    { x: 115, y: 100 },
    false
  );

  assert.deepEqual(geometry.arrows, [
    { point: { x: 130, y: 100 }, toward: { x: 131, y: 100 } }
  ]);
});

test("arc radial dimension leader starts at the arc edge instead of crossing the center", () => {
  const geometry = getRadialDimensionScreenGeometry(
    { x: 100, y: 100 },
    30,
    { x: 105, y: 80 },
    false,
    0,
    { x: 100, y: 70 }
  );

  assert.deepEqual(geometry.arrows, [
    { point: { x: 100, y: 70 }, toward: { x: 100, y: 100 } }
  ]);
  assert.equal(geometry.segments.length, 1);
  assert.deepEqual(geometry.segments[0].start, { x: 100, y: 70 });
  assert.notDeepEqual(geometry.segments[0].start, { x: 100, y: 100 });
  assert.notDeepEqual(geometry.segments[0].end, { x: 100, y: 100 });
});

test("arc angle dimension extension lines start at arc endpoints", () => {
  const state = {
    view: {
      scale: 10,
      offsetX: 0,
      offsetY: 100
    }
  };

  const geometry = getArcAngleDimensionScreenGeometry(
    state,
    { x: 0, y: 0 },
    5,
    0,
    90,
    { x: 7, y: 7 });

  assert.deepEqual(geometry.vertex, { x: 0, y: 100 });
  assert.deepEqual(geometry.extensionSegments[0].start, { x: 50, y: 100 });
  assertApproxPoint(geometry.extensionSegments[1].start, { x: 0, y: 50 });
  assert.notDeepEqual(geometry.extensionSegments[0].start, geometry.vertex);
  assert.notDeepEqual(geometry.extensionSegments[1].start, geometry.vertex);
  assert.equal(geometry.arrows.length, 2);
});

test("acquired snap points expire after a short inactivity window", () => {
  const state = {
    acquiredSnapPoints: [
      { key: "old", label: "old", point: { x: 0, y: 0 }, acquiredAt: 0 },
      { key: "fresh", label: "fresh", point: { x: 1, y: 1 }, acquiredAt: 2500 }
    ]
  };

  const changed = pruneExpiredAcquiredSnapPoints(state, 4001);

  assert.equal(changed, true);
  assert.deepEqual(state.acquiredSnapPoints.map(point => point.key), ["fresh"]);
});

test("linear dimension graphics leave a text gap and extend past the dimension line", () => {
  const geometry = getLinearDimensionScreenGeometry(
    { x: 0, y: 20 },
    { x: 100, y: 20 },
    { x: 50, y: 0 },
    24);

  assert.equal(geometry.dimensionSegments.length, 2);
  assert.deepEqual(geometry.dimensionSegments[0], { start: { x: 0, y: 0 }, end: { x: 33, y: 0 } });
  assert.deepEqual(geometry.dimensionSegments[1], { start: { x: 67, y: 0 }, end: { x: 100, y: 0 } });
  assert.deepEqual(geometry.extensionSegments[0].end, { x: 0, y: -6 });
  assert.deepEqual(geometry.extensionSegments[1].end, { x: 100, y: -6 });
  assert.deepEqual(geometry.arrows[0], { point: { x: 0, y: 0 }, toward: { x: -1, y: 0 } });
  assert.deepEqual(geometry.arrows[1], { point: { x: 100, y: 0 }, toward: { x: 101, y: 0 } });
});

test("linear dimension graphics center the gap on the dragged text anchor", () => {
  const geometry = getLinearDimensionScreenGeometry(
    { x: 0, y: 20 },
    { x: 100, y: 20 },
    { x: 70, y: 0 },
    24);

  assert.deepEqual(geometry.dimensionSegments[0], { start: { x: 0, y: 0 }, end: { x: 53, y: 0 } });
  assert.deepEqual(geometry.dimensionSegments[1], { start: { x: 87, y: 0 }, end: { x: 100, y: 0 } });
});

test("linear dimension arrows flip outside when text cannot fit inside", () => {
  const geometry = getLinearDimensionScreenGeometry(
    { x: 0, y: 20 },
    { x: 24, y: 20 },
    { x: 12, y: 0 },
    28);

  assert.deepEqual(geometry.arrows[0], { point: { x: 0, y: 0 }, toward: { x: 1, y: 0 } });
  assert.deepEqual(geometry.arrows[1], { point: { x: 24, y: 0 }, toward: { x: 23, y: 0 } });
});

test("persistent dimension style is visually distinct from normal geometry", () => {
  const geometryStroke = "#94a3b8";
  const style = getDimensionRenderStyle(false);
  const previewStyle = getDimensionRenderStyle(true);

  assert.notEqual(style.strokeStyle.toLowerCase(), geometryStroke);
  assert.notEqual(style.strokeStyle, previewStyle.strokeStyle);
  assert.equal(Math.abs(getHexBrightness(style.strokeStyle) - getHexBrightness(geometryStroke)) >= 30, true);
});

test("selected persistent dimension style paints the full dimension differently", () => {
  const normalStyle = getDimensionRenderStyle(false);
  const selectedStyle = getDimensionRenderStyle(false, { selected: true });

  assert.notEqual(selectedStyle.strokeStyle, normalStyle.strokeStyle);
  assert.notEqual(selectedStyle.textStyle, normalStyle.textStyle);
  assert.equal(selectedStyle.lineWidth > normalStyle.lineWidth, true);
  assert.equal(selectedStyle.glow, true);
});

test("unsatisfied persistent dimension style paints red", () => {
  const normalStyle = getDimensionRenderStyle(false);
  const unsatisfiedStyle = getDimensionRenderStyle(false, { unsatisfied: true });

  assert.equal(unsatisfiedStyle.strokeStyle, "#f87171");
  assert.equal(unsatisfiedStyle.textStyle, "#fecaca");
  assert.notEqual(unsatisfiedStyle.strokeStyle, normalStyle.strokeStyle);
});

test("persistent dimension descriptors carry solver state", () => {
  const state = {
    document: {
      entities: [
        { id: "edge", kind: "line", points: [{ x: 0, y: 0 }, { x: 4, y: 0 }] }
      ],
      dimensions: [
        {
          id: "distance",
          kind: "LinearDistance",
          referenceKeys: ["edge:start", "edge:end"],
          value: 10,
          state: "Unsatisfied",
          affectedReferenceKeys: ["edge:start", "edge:end"]
        }
      ]
    },
    view: {
      scale: 10,
      offsetX: 0,
      offsetY: 0
    },
    dimensionAnchorOverrides: new Map()
  };

  const descriptors = getPersistentDimensionDescriptors(state);

  assert.equal(descriptors.length, 1);
  assert.equal(descriptors[0].state, "unsatisfied");
  assert.deepEqual(descriptors[0].affectedReferenceKeys, ["edge:start", "edge:end"]);
  assert.equal(getSketchDimensionState(state.document.dimensions[0]), "unsatisfied");
});

test("unsatisfied sketch diagnostics identify affected entity ids", () => {
  const document = {
    entities: [
      { id: "edge", kind: "line", points: [{ x: 0, y: 0 }, { x: 4, y: 0 }] },
      { id: "other", kind: "line", points: [{ x: 0, y: 5 }, { x: 4, y: 5 }] }
    ],
    dimensions: [
      {
        id: "distance",
        kind: "LinearDistance",
        state: "Unsatisfied",
        affectedReferenceKeys: ["edge:start", "edge:end"]
      }
    ],
    constraints: [
      {
        id: "parallel",
        kind: "Parallel",
        state: "Unsatisfied",
        affectedReferenceKeys: ["edge", "other"]
      }
    ]
  };

  assert.deepEqual(getSketchDiagnosticEntityIds(document), new Set(["edge", "other"]));
});

test("dimension target selection uses full-dimension painting instead of a text rectangle", () => {
  assert.equal(shouldDrawSelectionTargetOverlay({ kind: "dimension" }), false);
  assert.equal(shouldDrawSelectionTargetOverlay({ kind: "constraint" }), false);
  assert.equal(shouldDrawSelectionTargetOverlay({ kind: "entity" }), true);
});

test("persistent dimension input classes mark selected text without edit chrome", () => {
  const className = getDimensionInputClassName({
    persistent: true,
    selected: true,
    active: true,
    editing: false
  });

  assert.equal(className.includes("drawing-persistent-dimension-input-selected"), true);
  assert.equal(className.includes("drawing-persistent-dimension-input-active"), true);
  assert.equal(className.includes("drawing-dimension-input-active"), false);
});

test("persistent dimension input classes mark unsatisfied dimensions", () => {
  const className = getDimensionInputClassName({
    persistent: true,
    unsatisfied: true
  });

  assert.equal(className.includes("drawing-persistent-dimension-input-unsatisfied"), true);
});

test("new persistent dimensions are detected for immediate edit focus", () => {
  const pendingId = getPendingPersistentDimensionEditId(
    [
      { id: "existing-dim" },
      { id: "new-dim" }
    ],
    new Set(["existing-dim"]));

  assert.equal(pendingId, "new-dim");
  assert.equal(getPendingPersistentDimensionEditId([{ id: "existing-dim" }], new Set(["existing-dim"])), null);
});

test("persistent dimension commit accepts displayed prefixes", () => {
  assert.deepEqual(getPersistentDimensionCommitValue("R3.5", 1), {
    shouldCommit: true,
    value: 3.5
  });
  assert.deepEqual(getPersistentDimensionCommitValue("\u23006", 1), {
    shouldCommit: true,
    value: 6
  });
});

test("dimension anchor drag request converts screen point to world anchor", () => {
  const state = {
    view: {
      scale: 2,
      offsetX: 10,
      offsetY: 30
    }
  };

  const request = getDimensionAnchorUpdateRequest(state, "dim-a", { x: 14, y: 22 });

  assert.deepEqual(request, {
    dimensionId: "dim-a",
    anchor: { x: 2, y: 4 }
  });
});

test("persistent dimension descriptors resolve line references to overlay positions", () => {
  const state = {
    document: {
      entities: [
        {
          id: "edge",
          kind: "line",
          points: [{ x: 0, y: 0 }, { x: 3, y: 4 }]
        }
      ],
      dimensions: [
        {
          id: "dim-1",
          kind: "LinearDistance",
          referenceKeys: ["edge:start", "edge:end"],
          value: 5,
          isDriving: true
        }
      ]
    },
    view: {
      scale: 10,
      offsetX: 100,
      offsetY: 200
    }
  };

  const descriptors = getPersistentDimensionDescriptors(state);

  assert.equal(descriptors.length, 1);
  assert.equal(descriptors[0].id, "dim-1");
  assert.equal(descriptors[0].label, "Distance");
  assert.equal(descriptors[0].value, 5);
  assert.deepEqual(descriptors[0].point, { x: 115, y: 180 });
});

test("persistent dimension descriptors resolve parallel line distance references", () => {
  const state = {
    document: {
      entities: [
        {
          id: "base",
          kind: "line",
          points: [{ x: 0, y: 0 }, { x: 10, y: 0 }]
        },
        {
          id: "offset",
          kind: "line",
          points: [{ x: 2, y: 4 }, { x: 8, y: 4 }]
        }
      ],
      dimensions: [
        {
          id: "dim-offset",
          kind: "PointToLineDistance",
          referenceKeys: ["base", "offset"],
          value: 4,
          isDriving: true
        }
      ]
    },
    view: {
      scale: 10,
      offsetX: 0,
      offsetY: 100
    }
  };

  const descriptors = getPersistentDimensionDescriptors(state);

  assert.equal(descriptors.length, 1);
  assert.equal(descriptors[0].id, "dim-offset");
  assert.equal(descriptors[0].geometry.type, "linear");
  assert.deepEqual(descriptors[0].geometry.start, { x: 5, y: 4 });
  assert.deepEqual(descriptors[0].geometry.end, { x: 5, y: 0 });
  assert.equal(descriptors[0].value, 4);
});

test("persistent dimension descriptors resolve arc angle references to sweep geometry", () => {
  const state = {
    document: {
      entities: [
        {
          id: "arc-a",
          kind: "arc",
          center: { x: 0, y: 0 },
          radius: 2,
          startAngleDegrees: 0,
          endAngleDegrees: 120
        }
      ],
      dimensions: [
        {
          id: "sweep-a",
          kind: "Angle",
          referenceKeys: ["arc-a"],
          value: 120,
          anchor: { x: 1, y: 1 },
          isDriving: true
        }
      ]
    },
    dimensionAnchorOverrides: new Map(),
    view: {
      scale: 10,
      offsetX: 100,
      offsetY: 100
    }
  };

  const descriptors = getPersistentDimensionDescriptors(state);

  assert.equal(descriptors.length, 1);
  assert.equal(descriptors[0].geometry.type, "arcangle");
  assert.deepEqual(descriptors[0].geometry.center, { x: 0, y: 0 });
  assert.equal(descriptors[0].geometry.radius, 2);
  assert.equal(descriptors[0].geometry.startAngleDegrees, 0);
  assert.equal(descriptors[0].geometry.endAngleDegrees, 120);
});

test("persistent dimension descriptors resolve polyline segment endpoints", () => {
  const state = {
    document: {
      entities: [
        {
          id: "poly-a",
          kind: "polyline",
          points: [{ x: 0, y: 0 }, { x: 3, y: 0 }, { x: 3, y: 4 }]
        }
      ],
      dimensions: [
        {
          id: "dim-segment",
          kind: "LinearDistance",
          referenceKeys: ["poly-a|segment|1:start", "poly-a|segment|1:end"],
          value: 4,
          anchor: { x: 4, y: 2 }
        }
      ]
    },
    dimensionAnchorOverrides: new Map(),
    view: {
      scale: 10,
      offsetX: 0,
      offsetY: 100
    }
  };

  const descriptors = getPersistentDimensionDescriptors(state);

  assert.equal(descriptors.length, 1);
  assert.deepEqual(descriptors[0].geometry.start, { x: 3, y: 0 });
  assert.deepEqual(descriptors[0].geometry.end, { x: 3, y: 4 });
});

test("persistent dimensions are selectable canvas targets", () => {
  const state = {
    activeTool: "select",
    document: {
      entities: [
        {
          id: "edge",
          kind: "line",
          points: [{ x: 0, y: 0 }, { x: 10, y: 0 }]
        }
      ],
      dimensions: [
        {
          id: "dim-edge",
          kind: "LinearDistance",
          referenceKeys: ["edge:start", "edge:end"],
          value: 10,
          anchor: { x: 5, y: 2 }
        }
      ]
    },
    dimensionAnchorOverrides: new Map(),
    acquiredSnapPoints: [],
    view: {
      scale: 10,
      offsetX: 0,
      offsetY: 100
    }
  };

  const target = findNearestTarget(state, { x: 50, y: 80 });

  assert.equal(target.kind, "dimension");
  assert.equal(target.key, "persistent-dim-edge");
});

test("persistent dimension descriptors prefer explicit anchors", () => {
  const state = {
    document: {
      entities: [],
      dimensions: [
        {
          id: "radius-1",
          kind: "Radius",
          referenceKeys: ["hole"],
          value: 2,
          anchor: { x: 7, y: 8 },
          isDriving: true
        }
      ]
    },
    view: {
      scale: 2,
      offsetX: 10,
      offsetY: 30
    }
  };

  const descriptors = getPersistentDimensionDescriptors(state);

  assert.equal(descriptors.length, 1);
  assert.equal(descriptors[0].label, "Radius");
  assert.deepEqual(descriptors[0].point, { x: 24, y: 14 });
});

test("constraint glyphs use symbolic CAD relation icons instead of letters", () => {
  assert.equal(getConstraintGlyphIcon("coincident"), "coincident");
  assert.equal(getConstraintGlyphIcon("horizontal"), "horizontal");
  assert.equal(getConstraintGlyphIcon("perpendicular"), "perpendicular");
  assert.equal(getConstraintGlyphIcon("tangent"), "tangent");
  assert.equal(getConstraintGlyphIcon("fix"), "fix");
  assert.equal(getConstraintGlyphIcon("unknown"), "");
});

test("constraint glyph groups hide until hover when show all is off", () => {
  const state = createConstraintGlyphState(false);

  assert.equal(getVisibleConstraintGlyphGroups(state).length, 0);

  state.hoveredTarget = {
    kind: "entity",
    key: "edge-a",
    entityId: "edge-a"
  };

  const groups = getVisibleConstraintGlyphGroups(state);

  assert.equal(groups.length, 1);
  assert.equal(groups[0].constraints.length, 2);
  assert.deepEqual(groups[0].constraints.map(constraint => constraint.id), ["fix-a", "horizontal-a"]);
});

test("constraint glyph groups show all constraints and keep dragged screen offsets", () => {
  const state = createConstraintGlyphState(true);
  state.constraintGroupOffsets.set("constraint-group:edge-a", { x: 24, y: -12 });

  const groups = getConstraintGlyphGroups(state);
  const visibleGroups = getVisibleConstraintGlyphGroups(state);
  const movedGroup = visibleGroups.find(group => group.key === "constraint-group:edge-a");

  assert.equal(groups.length, 2);
  assert.equal(visibleGroups.length, 2);
  assert.ok(movedGroup);
  assert.deepEqual(movedGroup.anchorScreenPoint, { x: 60, y: 90 });
  assert.deepEqual(movedGroup.point, { x: 84, y: 78 });
});

test("dragged constraint glyph groups expose leader geometry to the reference anchor", () => {
  const state = createConstraintGlyphState(true);
  state.constraintGroupOffsets.set("constraint-group:edge-a", { x: 40, y: -30 });

  const group = getConstraintGlyphGroups(state)
    .find(candidate => candidate.key === "constraint-group:edge-a");
  const leader = getConstraintGlyphLeader(group);

  assert.ok(leader);
  assert.deepEqual(leader.start, { x: 60, y: 90 });
  assert.ok(leader.end.x > leader.start.x);
  assert.ok(leader.end.y < leader.start.y);
});

test("default constraint glyph groups do not cover their anchor point", () => {
  const state = createConstraintGlyphState(true);
  const group = getConstraintGlyphGroups(state)
    .find(candidate => candidate.key === "constraint-group:edge-a");

  assert.ok(group);
  assert.equal(
    group.anchorScreenPoint.x >= group.rect.minX
      && group.anchorScreenPoint.x <= group.rect.maxX
      && group.anchorScreenPoint.y >= group.rect.minY
      && group.anchorScreenPoint.y <= group.rect.maxY,
    false);
});

test("default-position constraint glyph groups do not expose leader geometry", () => {
  const state = createConstraintGlyphState(true);
  const group = getConstraintGlyphGroups(state)
    .find(candidate => candidate.key === "constraint-group:edge-a");

  assert.equal(getConstraintGlyphLeader(group), null);
});

test("visible hover constraint glyphs are selectable when show all is off", () => {
  const state = createConstraintGlyphState(false);
  state.hoveredTarget = {
    kind: "entity",
    key: "edge-a",
    entityId: "edge-a"
  };

  const group = getVisibleConstraintGlyphGroups(state)
    .find(candidate => candidate.key === "constraint-group:edge-a");
  const hit = getConstraintGlyphGroupHit(state, {
    x: group.rect.minX + 8,
    y: group.point.y
  });

  assert.ok(hit);
  assert.equal(hit.target.kind, "constraint");
  assert.equal(hit.target.key, "constraint:fix-a");
});

test("hovered constraint targets keep their glyph group visible", () => {
  const state = createConstraintGlyphState(false);
  state.hoveredTarget = {
    kind: "constraint",
    key: "constraint:fix-a",
    constraintId: "fix-a"
  };

  const groups = getVisibleConstraintGlyphGroups(state);

  assert.equal(groups.length, 1);
  assert.equal(groups[0].key, "constraint-group:edge-a");
});

test("changing constraint visibility clears dragged glyph offsets", () => {
  const state = createConstraintGlyphState(true);
  state.constraintGroupOffsets.set("constraint-group:edge-a", { x: 24, y: -12 });
  state.constraintGroupDrag = { groupKey: "constraint-group:edge-a" };

  const changed = applyConstraintVisibilityState(state, false);

  assert.equal(changed, true);
  assert.equal(state.showAllConstraints, false);
  assert.equal(state.constraintGroupOffsets.size, 0);
  assert.equal(state.constraintGroupDrag, null);
});

test("constraint tool hover filtering matches eligible reference types", () => {
  const lineTarget = { kind: "entity", entity: { kind: "line" }, key: "edge" };
  const circleTarget = { kind: "entity", entity: { kind: "circle" }, key: "circle" };
  const arcTarget = { kind: "entity", entity: { kind: "arc" }, key: "arc" };
  const pointTarget = { kind: "point", entity: { kind: "line" }, label: "start", key: "edge|point|start|0|0" };
  const midpointTarget = { kind: "point", entity: { kind: "line" }, label: "mid", key: "edge|point|mid|5|0" };

  assert.equal(isTargetEligibleForConstraintTool("tangent", lineTarget), true);
  assert.equal(isTargetEligibleForConstraintTool("tangent", circleTarget), true);
  assert.equal(isTargetEligibleForConstraintTool("tangent", pointTarget), false);
  assert.equal(isTargetEligibleForConstraintTool("concentric", circleTarget), true);
  assert.equal(isTargetEligibleForConstraintTool("concentric", arcTarget), true);
  assert.equal(isTargetEligibleForConstraintTool("concentric", lineTarget), false);
  assert.equal(isTargetEligibleForConstraintTool("coincident", pointTarget), true);
  assert.equal(isTargetEligibleForConstraintTool("coincident", midpointTarget), false);
  assert.equal(isTargetEligibleForConstraintTool("horizontal", lineTarget), true);
  assert.equal(isTargetEligibleForConstraintTool("horizontal", pointTarget), true);
  assert.equal(isTargetEligibleForConstraintTool("horizontal", circleTarget), false);
});

test("point target marker uses a dedicated tangent snap symbol", () => {
  assert.equal(getPointTargetMarker({ label: "tangent-hole-0" }), "tangent");
  assert.equal(getPointTargetMarker({ label: "circle-tangent-edge-0" }), "tangent");
  assert.equal(getPointTargetMarker({ label: "mid" }), "midpoint");
  assert.equal(getPointTargetMarker({ label: "quadrant-0" }), "point");
});

test("geometry drag preview moves one line endpoint", () => {
  const document = {
    entities: [
      {
        id: "edge",
        kind: "line",
        points: [{ x: 0, y: 0 }, { x: 10, y: 0 }]
      }
    ],
    dimensions: [],
    constraints: []
  };

  const preview = applyGeometryDragPreview(
    document,
    "edge|point|start|0|0",
    { x: 0, y: 0 },
    { x: 2, y: 3 });

  assert.deepEqual(preview.entities[0].points, [{ x: 2, y: 3 }, { x: 10, y: 0 }]);
  assert.deepEqual(document.entities[0].points, [{ x: 0, y: 0 }, { x: 10, y: 0 }]);
});

test("geometry drag preview keeps coincident endpoints welded", () => {
  const document = {
    entities: [
      {
        id: "base",
        kind: "line",
        points: [{ x: 0, y: 0 }, { x: 10, y: 0 }]
      },
      {
        id: "upright",
        kind: "line",
        points: [{ x: 10, y: 0 }, { x: 10, y: 5 }]
      }
    ],
    dimensions: [],
    constraints: [
      {
        id: "join",
        kind: "coincident",
        referenceKeys: ["base:end", "upright:start"],
        state: "satisfied"
      }
    ]
  };

  const preview = applyGeometryDragPreview(
    document,
    "base|point|end|10|0",
    { x: 10, y: 0 },
    { x: 12, y: 3 });

  assert.deepEqual(preview.entities[0].points, [{ x: 0, y: 0 }, { x: 12, y: 3 }]);
  assert.deepEqual(preview.entities[1].points, [{ x: 12, y: 3 }, { x: 10, y: 5 }]);
});

test("geometry drag preview blocks fixed references", () => {
  const document = {
    entities: [
      {
        id: "edge",
        kind: "line",
        points: [{ x: 0, y: 0 }, { x: 10, y: 0 }]
      }
    ],
    dimensions: [],
    constraints: [
      {
        id: "fix-edge",
        kind: "fix",
        referenceKeys: ["edge"],
        state: "satisfied"
      }
    ]
  };

  const preview = applyGeometryDragPreview(
    document,
    "edge|point|mid|5|0",
    { x: 5, y: 0 },
    { x: 7, y: 3 });

  assert.equal(preview, null);
});

test("geometry drag preview propagates equal line constraints", () => {
  const document = {
    entities: [
      {
        id: "source",
        kind: "line",
        points: [{ x: 0, y: 0 }, { x: 10, y: 0 }]
      },
      {
        id: "peer",
        kind: "line",
        points: [{ x: 0, y: 5 }, { x: 6, y: 5 }]
      }
    ],
    dimensions: [],
    constraints: [
      {
        id: "equal",
        kind: "equal",
        referenceKeys: ["source", "peer"],
        state: "satisfied"
      }
    ]
  };

  const preview = applyGeometryDragPreview(
    document,
    "source|point|end|10|0",
    { x: 10, y: 0 },
    { x: 14, y: 0 });

  assert.deepEqual(preview.entities[0].points, [{ x: 0, y: 0 }, { x: 14, y: 0 }]);
  assert.deepEqual(preview.entities[1].points, [{ x: 0, y: 5 }, { x: 14, y: 5 }]);
});

test("geometry drag preview propagates concentric constraints", () => {
  const document = {
    entities: [
      {
        id: "source",
        kind: "circle",
        center: { x: 0, y: 0 },
        radius: 4
      },
      {
        id: "peer",
        kind: "arc",
        center: { x: 0, y: 0 },
        radius: 2,
        startAngleDegrees: 0,
        endAngleDegrees: 90
      }
    ],
    dimensions: [],
    constraints: [
      {
        id: "concentric",
        kind: "concentric",
        referenceKeys: ["source", "peer"],
        state: "satisfied"
      }
    ]
  };

  const preview = applyGeometryDragPreview(
    document,
    "source|point|center|0|0",
    { x: 0, y: 0 },
    { x: 2, y: 3 });

  assert.deepEqual(preview.entities[0].center, { x: 2, y: 3 });
  assert.deepEqual(preview.entities[1].center, { x: 2, y: 3 });
});

test("geometry drag preview propagates midpoint constraints", () => {
  const document = {
    entities: [
      {
        id: "edge",
        kind: "line",
        points: [{ x: 0, y: 0 }, { x: 10, y: 0 }]
      },
      {
        id: "mid",
        kind: "point",
        points: [{ x: 5, y: 0 }]
      }
    ],
    dimensions: [],
    constraints: [
      {
        id: "midpoint",
        kind: "midpoint",
        referenceKeys: ["mid", "edge"],
        state: "satisfied"
      }
    ]
  };

  const preview = applyGeometryDragPreview(
    document,
    "edge|point|end|10|0",
    { x: 10, y: 0 },
    { x: 14, y: 0 });

  assert.deepEqual(preview.entities[0].points, [{ x: 0, y: 0 }, { x: 14, y: 0 }]);
  assert.deepEqual(preview.entities[1].points, [{ x: 7, y: 0 }]);
});

test("geometry drag preview propagates tangent constraints", () => {
  const document = {
    entities: [
      {
        id: "edge",
        kind: "line",
        points: [{ x: -5, y: 0 }, { x: 5, y: 0 }]
      },
      {
        id: "circle",
        kind: "circle",
        center: { x: 0, y: 2 },
        radius: 2
      }
    ],
    dimensions: [],
    constraints: [
      {
        id: "tangent",
        kind: "tangent",
        referenceKeys: ["edge", "circle"],
        state: "satisfied"
      }
    ]
  };

  const preview = applyGeometryDragPreview(
    document,
    "circle|point|quadrant-90|0|4",
    { x: 0, y: 4 },
    { x: 0, y: 5 });

  assert.deepEqual(preview.entities[1].radius, 3);
  assert.deepEqual(preview.entities[0].points, [{ x: -5, y: -1 }, { x: 5, y: -1 }]);
});

test("finishing geometry drag keeps the final preview until server confirmation", () => {
  const originalDocument = {
    entities: [{
      id: "edge",
      kind: "line",
      points: [{ x: 0, y: 0 }, { x: 10, y: 0 }]
    }],
    dimensions: [],
    constraints: []
  };
  const previewDocument = applyGeometryDragPreview(
    originalDocument,
    "edge|point|end|10|0",
    { x: 10, y: 0 },
    { x: 14, y: 0 });
  const calls = [];
  const state = {
    activeTool: "select",
    acquiredSnapPoints: [],
    document: previewDocument,
    hoveredTarget: null,
    selectedKeys: new Set(),
    activeSelectionKey: null,
    geometryDrag: {
      pointerId: 1,
      targetKey: "edge|point|end|10|0",
      startScreenPoint: { x: 10, y: 0 },
      currentScreenPoint: { x: 20, y: 0 },
      startWorldPoint: { x: 10, y: 0 },
      currentWorldPoint: { x: 14, y: 0 },
      originalDocument,
      constrainToCurrentVector: false,
      moved: true
    },
    view: {
      scale: 1,
      offsetX: 0,
      offsetY: 0
    },
    canvas: {
      dataset: {},
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 600 })
    },
    dotnetRef: {
      invokeMethodAsync: (...args) => {
        calls.push(args);
        return Promise.resolve();
      }
    }
  };

  assert.equal(finishGeometryDrag(state, { x: 20, y: 0 }, { pointerId: 1 }), true);
  assert.notEqual(state.document, originalDocument);
  assert.deepEqual(state.document.entities[0].points, [{ x: 0, y: 0 }, { x: 20, y: 0 }]);
  assert.equal(state.geometryDrag, null);
  assert.equal(calls.some(call => call[0] === "OnGeometryDragRequested"), true);
});

test("geometry drag preview translates a line midpoint", () => {
  const document = {
    entities: [
      {
        id: "edge",
        kind: "line",
        points: [{ x: 0, y: 0 }, { x: 10, y: 0 }]
      }
    ],
    dimensions: [],
    constraints: []
  };

  const preview = applyGeometryDragPreview(
    document,
    "edge|point|mid|5|0",
    { x: 5, y: 0 },
    { x: 7, y: 3 });

  assert.deepEqual(preview.entities[0].points, [{ x: 2, y: 3 }, { x: 12, y: 3 }]);
});

test("geometry drag preview translates dimension anchors for moved geometry", () => {
  const document = {
    entities: [
      {
        id: "edge",
        kind: "line",
        points: [{ x: 0, y: 0 }, { x: 10, y: 0 }]
      }
    ],
    dimensions: [
      {
        id: "dim-edge",
        kind: "lineardistance",
        referenceKeys: ["edge:start", "edge:end"],
        value: 10,
        anchor: { x: 5, y: 2 }
      }
    ],
    constraints: []
  };

  const preview = applyGeometryDragPreview(
    document,
    "edge|point|mid|5|0",
    { x: 5, y: 0 },
    { x: 7, y: 3 });

  assert.deepEqual(preview.dimensions[0].anchor, { x: 7, y: 5 });
  assert.deepEqual(document.dimensions[0].anchor, { x: 5, y: 2 });
});

test("geometry drag preview translates a dimensioned line when endpoint edit would break length", () => {
  const document = {
    entities: [
      {
        id: "edge",
        kind: "line",
        points: [{ x: 0, y: 0 }, { x: 10, y: 0 }]
      }
    ],
    dimensions: [
      {
        id: "dim-edge",
        kind: "lineardistance",
        referenceKeys: ["edge:start", "edge:end"],
        value: 10,
        anchor: { x: 5, y: 2 },
        isDriving: true
      }
    ],
    constraints: []
  };

  const preview = applyGeometryDragPreview(
    document,
    "edge|point|end|10|0",
    { x: 10, y: 0 },
    { x: 14, y: 0 });

  assert.deepEqual(preview.entities[0].points, [{ x: 4, y: 0 }, { x: 14, y: 0 }]);
  assert.deepEqual(preview.dimensions[0].anchor, { x: 9, y: 2 });
  assert.deepEqual(document.entities[0].points, [{ x: 0, y: 0 }, { x: 10, y: 0 }]);
});

test("geometry drag preview translates a dimensioned circle when radius edit would break radius", () => {
  const document = {
    entities: [
      {
        id: "circle",
        kind: "circle",
        center: { x: 0, y: 0 },
        radius: 3
      }
    ],
    dimensions: [
      {
        id: "circle-radius",
        kind: "radius",
        referenceKeys: ["circle"],
        value: 3,
        anchor: { x: 3, y: 1 },
        isDriving: true
      }
    ],
    constraints: []
  };

  const preview = applyGeometryDragPreview(
    document,
    "circle|point|quadrant-0|3|0",
    { x: 3, y: 0 },
    { x: 5, y: 0 });

  assert.deepEqual(preview.entities[0].center, { x: 2, y: 0 });
  assert.equal(preview.entities[0].radius, 3);
  assert.deepEqual(preview.dimensions[0].anchor, { x: 5, y: 1 });
});

test("geometry drag preview applies free motion for point-to-line distance dimensions", () => {
  const document = {
    entities: [
      {
        id: "base",
        kind: "line",
        points: [{ x: 0, y: 0 }, { x: 10, y: 0 }]
      },
      {
        id: "offset",
        kind: "line",
        points: [{ x: 0, y: 5 }, { x: 10, y: 5 }]
      }
    ],
    dimensions: [
      {
        id: "offset-distance",
        kind: "pointtolinedistance",
        referenceKeys: ["base", "offset"],
        value: 5,
        anchor: { x: 5, y: 2.5 },
        isDriving: true
      }
    ],
    constraints: []
  };

  const preview = applyGeometryDragPreview(
    document,
    "offset|point|mid|5|5",
    { x: 5, y: 5 },
    { x: 8, y: 7 });

  assert.deepEqual(preview.entities[1].points, [{ x: 3, y: 5 }, { x: 13, y: 5 }]);
  assert.deepEqual(preview.dimensions[0].anchor, { x: 6.5, y: 2.5 });
});

test("geometry drag preview translates an arc with a driving sweep dimension", () => {
  const document = {
    entities: [
      {
        id: "arc",
        kind: "arc",
        center: { x: 0, y: 0 },
        radius: 3,
        startAngleDegrees: 0,
        endAngleDegrees: 90
      }
    ],
    dimensions: [
      {
        id: "sweep",
        kind: "angle",
        referenceKeys: ["arc"],
        value: 90,
        anchor: { x: 2, y: 2 },
        isDriving: true
      }
    ],
    constraints: []
  };

  const preview = applyGeometryDragPreview(
    document,
    "arc|point|end|0|3",
    { x: 0, y: 3 },
    { x: 1, y: 4 });

  assert.deepEqual(preview.entities[0].center, { x: 1, y: 1 });
  assert.equal(preview.entities[0].radius, 3);
  assert.equal(preview.entities[0].endAngleDegrees, 90);
  assert.deepEqual(preview.dimensions[0].anchor, { x: 3, y: 3 });
});

test("geometry drag preview resizes an undimensioned rectangle edge using only perpendicular motion", () => {
  const document = createUndimensionedRectanglePreviewDocument();

  const preview = applyGeometryDragPreview(
    document,
    "rect-4|point|mid|0|2.5",
    { x: 0, y: 2.5 },
    { x: 2, y: 1.5 });

  assert.deepEqual(preview.entities.map(entity => entity.points), [
    [{ x: 2, y: 0 }, { x: 10, y: 0 }],
    [{ x: 10, y: 0 }, { x: 10, y: 5 }],
    [{ x: 10, y: 5 }, { x: 2, y: 5 }],
    [{ x: 2, y: 5 }, { x: 2, y: 0 }]
  ]);
});

test("geometry drag preview resizes an undimensioned rectangle corner as a rectangle", () => {
  const document = createUndimensionedRectanglePreviewDocument();

  const preview = applyGeometryDragPreview(
    document,
    "rect-1|point|start|0|0",
    { x: 0, y: 0 },
    { x: 2, y: -1 });

  assert.deepEqual(preview.entities.map(entity => entity.points), [
    [{ x: 2, y: -1 }, { x: 10, y: -1 }],
    [{ x: 10, y: -1 }, { x: 10, y: 5 }],
    [{ x: 10, y: 5 }, { x: 2, y: 5 }],
    [{ x: 2, y: 5 }, { x: 2, y: -1 }]
  ]);
});

test("geometry drag preview translates dimensioned rectangle edge as a rigid rectangle", () => {
  const document = createDimensionedRectanglePreviewDocument();

  const preview = applyGeometryDragPreview(
    document,
    "rect-3",
    { x: 5, y: 5 },
    { x: 7, y: 8 });

  assert.deepEqual(preview.entities.map(entity => entity.points), [
    [{ x: 2, y: 3 }, { x: 12, y: 3 }],
    [{ x: 12, y: 3 }, { x: 12, y: 8 }],
    [{ x: 12, y: 8 }, { x: 2, y: 8 }],
    [{ x: 2, y: 8 }, { x: 2, y: 3 }]
  ]);
  assert.deepEqual(preview.dimensions.map(dimension => dimension.anchor), [
    { x: 7, y: 4.2 },
    { x: 11.4, y: 5.5 }
  ]);
});

test("geometry drag preview translates filleted dimensioned rectangle edge with radius dimension", () => {
  const document = createFilletedDimensionedRectanglePreviewDocument();

  const preview = applyGeometryDragPreview(
    document,
    "rect-3",
    { x: 5, y: 5 },
    { x: 7, y: 8 });

  assert.deepEqual(preview.entities[4].center, { x: 3, y: 7 });
  assert.equal(preview.entities[4].radius, 1);
  assert.deepEqual(preview.dimensions.map(dimension => dimension.anchor), [
    { x: 7, y: 4.2 },
    { x: 11.4, y: 5.5 },
    { x: 2, y: 8 }
  ]);
});

test("geometry drag preview translates chamfered dimensioned rectangle edge with bridge dimension", () => {
  const document = createChamferedDimensionedRectanglePreviewDocument();

  const preview = applyGeometryDragPreview(
    document,
    "rect-3",
    { x: 5, y: 5 },
    { x: 7, y: 8 });

  assert.deepEqual(preview.entities[4].points, [{ x: 3, y: 8 }, { x: 2, y: 7 }]);
  assert.deepEqual(preview.dimensions.map(dimension => dimension.anchor), [
    { x: 7, y: 4.2 },
    { x: 11.4, y: 5.5 },
    { x: 3, y: 9 }
  ]);
});

test("geometry drag preview translates dimensioned rectangle vertex as a rigid rectangle", () => {
  const document = createDimensionedRectanglePreviewDocument();

  const preview = applyGeometryDragPreview(
    document,
    "rect-2|point|end|10|5",
    { x: 10, y: 5 },
    { x: 12, y: 8 });

  assert.deepEqual(preview.entities.map(entity => entity.points), [
    [{ x: 2, y: 3 }, { x: 12, y: 3 }],
    [{ x: 12, y: 3 }, { x: 12, y: 8 }],
    [{ x: 12, y: 8 }, { x: 2, y: 8 }],
    [{ x: 2, y: 8 }, { x: 2, y: 3 }]
  ]);
  assert.deepEqual(preview.dimensions.map(dimension => dimension.anchor), [
    { x: 7, y: 4.2 },
    { x: 11.4, y: 5.5 }
  ]);
});

test("geometry drag preview keeps partially dimensioned rectangle coherent in free direction", () => {
  const document = createPartiallyDimensionedRectanglePreviewDocument();

  const preview = applyGeometryDragPreview(
    document,
    "rect-3",
    { x: 5, y: 5 },
    { x: 2, y: 8 });

  assert.deepEqual(preview.entities.map(entity => entity.points), [
    [{ x: -3, y: 0 }, { x: 7, y: 0 }],
    [{ x: 7, y: 0 }, { x: 7, y: 8 }],
    [{ x: 7, y: 8 }, { x: -3, y: 8 }],
    [{ x: -3, y: 8 }, { x: -3, y: 0 }]
  ]);
  assert.deepEqual(preview.dimensions.map(dimension => dimension.anchor), [
    { x: 2, y: 1.2 }
  ]);
});

test("geometry drag preview translates partially dimensioned rectangle in constrained direction", () => {
  const document = createPartiallyDimensionedRectanglePreviewDocument();

  const preview = applyGeometryDragPreview(
    document,
    "rect-4|point|mid|0|2.5",
    { x: 0, y: 2.5 },
    { x: -3, y: 2.5 });

  assert.deepEqual(preview.entities.map(entity => entity.points), [
    [{ x: -3, y: 0 }, { x: 7, y: 0 }],
    [{ x: 7, y: 0 }, { x: 7, y: 5 }],
    [{ x: 7, y: 5 }, { x: -3, y: 5 }],
    [{ x: -3, y: 5 }, { x: -3, y: 0 }]
  ]);
  assert.deepEqual(preview.dimensions.map(dimension => dimension.anchor), [
    { x: 2, y: 1.2 }
  ]);
});

test("geometry drag preview decomposes partially dimensioned rectangle vertex drag", () => {
  const document = createPartiallyDimensionedRectanglePreviewDocument();

  const preview = applyGeometryDragPreview(
    document,
    "rect-3|point|end|0|5",
    { x: 0, y: 5 },
    { x: -3, y: 8 });

  assert.deepEqual(preview.entities.map(entity => entity.points), [
    [{ x: -3, y: 0 }, { x: 7, y: 0 }],
    [{ x: 7, y: 0 }, { x: 7, y: 8 }],
    [{ x: 7, y: 8 }, { x: -3, y: 8 }],
    [{ x: -3, y: 8 }, { x: -3, y: 0 }]
  ]);
  assert.deepEqual(preview.dimensions.map(dimension => dimension.anchor), [
    { x: 2, y: 1.2 }
  ]);
});

test("geometry drag preview updates ellipse major and minor handles", () => {
  const document = {
    entities: [
      {
        id: "ellipse",
        kind: "ellipse",
        center: { x: 0, y: 0 },
        majorAxisEndPoint: { x: 4, y: 0 },
        minorRadiusRatio: 0.5,
        startAngleDegrees: 0,
        endAngleDegrees: 360
      }
    ],
    dimensions: [],
    constraints: []
  };

  const majorPreview = applyGeometryDragPreview(
    document,
    "ellipse|point|quadrant-0|4|0",
    { x: 4, y: 0 },
    { x: 6, y: 0 });

  assert.deepEqual(majorPreview.entities[0].majorAxisEndPoint, { x: 6, y: 0 });
  assert.equal(majorPreview.entities[0].minorRadiusRatio, 2 / 6);

  const minorPreview = applyGeometryDragPreview(
    document,
    "ellipse|point|quadrant-90|0|2",
    { x: 0, y: 2 },
    { x: 0, y: 3 });

  assert.equal(minorPreview.entities[0].minorRadiusRatio, 0.75);
});

test("geometry drag preview translates a dimensioned ellipse when axis edit would break axis", () => {
  const document = {
    entities: [
      {
        id: "ellipse",
        kind: "ellipse",
        center: { x: 0, y: 0 },
        majorAxisEndPoint: { x: 4, y: 0 },
        minorRadiusRatio: 0.5,
        startAngleDegrees: 0,
        endAngleDegrees: 360
      }
    ],
    dimensions: [
      {
        id: "ellipse-major",
        kind: "lineardistance",
        referenceKeys: ["ellipse|point|major-start|-4|0", "ellipse|point|major-end|4|0"],
        value: 8,
        anchor: { x: 0, y: 3 },
        isDriving: true
      }
    ],
    constraints: []
  };

  const preview = applyGeometryDragPreview(
    document,
    "ellipse|point|quadrant-0|4|0",
    { x: 4, y: 0 },
    { x: 6, y: 0 });

  assert.deepEqual(preview.entities[0].center, { x: 2, y: 0 });
  assert.deepEqual(preview.entities[0].majorAxisEndPoint, { x: 4, y: 0 });
  assert.deepEqual(preview.dimensions[0].anchor, { x: 2, y: 3 });
});

test("geometry drag preview translates whole ellipse and dimension anchors", () => {
  const document = {
    entities: [
      {
        id: "ellipse",
        kind: "ellipse",
        center: { x: 1, y: 2 },
        majorAxisEndPoint: { x: 4, y: 0 },
        minorRadiusRatio: 0.5,
        startAngleDegrees: 0,
        endAngleDegrees: 360
      }
    ],
    dimensions: [
      {
        id: "ellipse-major",
        kind: "lineardistance",
        referenceKeys: ["ellipse|point|major-start|-3|2", "ellipse|point|major-end|5|2"],
        value: 8,
        anchor: { x: 1, y: 4 }
      }
    ],
    constraints: []
  };

  const preview = applyGeometryDragPreview(
    document,
    "ellipse",
    { x: 1, y: 2 },
    { x: 4, y: 6 });

  assert.deepEqual(preview.entities[0].center, { x: 4, y: 6 });
  assert.deepEqual(preview.entities[0].majorAxisEndPoint, { x: 4, y: 0 });
  assert.deepEqual(preview.dimensions[0].anchor, { x: 4, y: 8 });
});

test("geometry drag preview translates polygon center and dimension anchors", () => {
  const document = {
    entities: [
      {
        id: "polygon",
        kind: "polygon",
        center: { x: 0, y: 0 },
        radius: 5,
        rotationAngleDegrees: 30,
        sideCount: 6,
        points: [{ x: 5, y: 0 }, { x: 2.5, y: 4.33 }, { x: -2.5, y: 4.33 }]
      }
    ],
    dimensions: [
      {
        id: "polygon-radius",
        kind: "radius",
        referenceKeys: ["polygon"],
        value: 5,
        anchor: { x: 5, y: 0 }
      }
    ],
    constraints: []
  };

  const preview = applyGeometryDragPreview(
    document,
    "polygon|point|center|0|0",
    { x: 0, y: 0 },
    { x: 3, y: 4 });

  assert.deepEqual(preview.entities[0].center, { x: 3, y: 4 });
  assert.equal(preview.entities[0].radius, 5);
  assert.equal(preview.entities[0].rotationAngleDegrees, 30);
  assert.deepEqual(preview.dimensions[0].anchor, { x: 8, y: 4 });
});

test("geometry drag preview translates polygon midpoint and dimension anchors", () => {
  const document = {
    entities: [
      {
        id: "polygon",
        kind: "polygon",
        center: { x: 0, y: 0 },
        radius: 5,
        rotationAngleDegrees: 30,
        sideCount: 6,
        points: [{ x: 5, y: 0 }, { x: 2.5, y: 4.33 }, { x: -2.5, y: 4.33 }]
      }
    ],
    dimensions: [
      {
        id: "polygon-radius",
        kind: "radius",
        referenceKeys: ["polygon"],
        value: 5,
        anchor: { x: 5, y: 0 }
      }
    ],
    constraints: []
  };

  const preview = applyGeometryDragPreview(
    document,
    "polygon|point|mid-0|3.75|2.165064",
    { x: 3.75, y: 2.165064 },
    { x: 6.75, y: 6.165064 });

  assert.deepEqual(preview.entities[0].center, { x: 3, y: 4 });
  assert.deepEqual(preview.entities[0].points[0], { x: 8, y: 4 });
  assert.equal(preview.entities[0].radius, 5);
  assert.equal(preview.entities[0].rotationAngleDegrees, 30);
  assert.deepEqual(preview.dimensions[0].anchor, { x: 8, y: 4 });
});

test("geometry drag preview translates whole polygon from edge selection", () => {
  const document = {
    entities: [
      {
        id: "polygon",
        kind: "polygon",
        center: { x: 0, y: 0 },
        radius: 5,
        rotationAngleDegrees: 30,
        sideCount: 6,
        points: [{ x: 5, y: 0 }, { x: 2.5, y: 4.33 }, { x: -2.5, y: 4.33 }]
      }
    ],
    dimensions: [
      {
        id: "polygon-count",
        kind: "count",
        referenceKeys: ["polygon"],
        value: 6,
        anchor: { x: 0, y: -3 }
      }
    ],
    constraints: []
  };

  const preview = applyGeometryDragPreview(
    document,
    "polygon",
    { x: 5, y: 0 },
    { x: 8, y: 4 });

  assert.deepEqual(preview.entities[0].center, { x: 3, y: 4 });
  assert.equal(preview.entities[0].radius, 5);
  assert.equal(preview.entities[0].rotationAngleDegrees, 30);
  assert.deepEqual(preview.dimensions[0].anchor, { x: 3, y: 1 });
});

test("point sketch tool needs one click", () => {
  assert.equal(getSketchToolPointCount("point"), 1);
  assert.equal(getSketchToolPointCount("tangentarc"), 3);
  assert.equal(getSketchToolPointCount("centerrectangle"), 2);
});

test("modify tools expose expected point counts", () => {
  assert.equal(getModifyToolPointCount("addsplinepoint"), 1);
  assert.equal(getModifyToolPointCount("offset"), 1);
  assert.equal(getModifyToolPointCount("translate"), 2);
  assert.equal(getModifyToolPointCount("mirror"), 2);
  assert.equal(getModifyToolPointCount("rotate"), 3);
  assert.equal(getModifyToolPointCount("scale"), 3);
  assert.equal(getModifyToolPointCount("circularpattern"), 3);
});

test("persistent point entity is selected by id and exposes a snap point", () => {
  const state = createHitTestState([
    {
      id: "point-a",
      kind: "point",
      points: [{ x: 5, y: 2 }]
    }
  ]);

  const target = findNearestTarget(state, { x: 50, y: 80 });

  assert.equal(target.key, "point-a");
  assert.equal(target.kind, "entity");
  assert.deepEqual(target.snapPoint, { x: 5, y: 2 });
});

test("split at point request projects clicked line point", () => {
  const state = createHitTestState([
    {
      id: "edge",
      kind: "line",
      points: [{ x: 0, y: 0 }, { x: 10, y: 0 }]
    }
  ]);
  state.activeTool = "splitatpoint";

  const request = getSplitAtPointRequest(state, { x: 40, y: 100 });

  assert.equal(request.targetKey, "edge");
  assertApproxEqual(request.point.x, 4);
  assertApproxEqual(request.point.y, 0);
});

test("power trim request targets clicked entity with projected point", () => {
  const state = createHitTestState([
    {
      id: "edge",
      kind: "line",
      points: [{ x: 0, y: 0 }, { x: 10, y: 0 }]
    }
  ]);
  state.activeTool = "powertrim";

  const request = getPowerTrimRequest(state, { x: 40, y: 100 });

  assert.equal(request.targetKey, "edge");
  assertApproxEqual(request.point.x, 4);
  assertApproxEqual(request.point.y, 0);
});

test("power trim request preserves off-end line edge pick for extend", () => {
  const state = createHitTestState([
    {
      id: "edge",
      kind: "line",
      points: [{ x: 0, y: 0 }, { x: 10, y: 0 }]
    }
  ]);
  state.activeTool = "powertrim";

  const request = getPowerTrimRequest(state, { x: 109, y: 100 });

  assert.equal(request.targetKey, "edge");
  assertApproxEqual(request.point.x, 10.9);
  assertApproxEqual(request.point.y, 0);
});

test("power trim request uses extended off-end tolerance for line extend picks", () => {
  const state = createHitTestState([
    {
      id: "edge",
      kind: "line",
      points: [{ x: 0, y: 0 }, { x: 10, y: 0 }]
    }
  ]);
  state.activeTool = "powertrim";

  const request = getPowerTrimRequest(state, { x: 114, y: 100 });
  const mode = getPowerTrimRequestMode(state, { x: 114, y: 100 });

  assert.equal(request.targetKey, "edge");
  assert.equal(mode, "extend");
  assertApproxEqual(request.point.x, 11.4);
  assertApproxEqual(request.point.y, 0);
});

test("power trim request mode classifies on-edge picks as trim", () => {
  const state = createHitTestState([
    {
      id: "edge",
      kind: "line",
      points: [{ x: 0, y: 0 }, { x: 10, y: 0 }]
    }
  ]);
  state.activeTool = "powertrim";

  const mode = getPowerTrimRequestMode(state, { x: 40, y: 100 });

  assert.equal(mode, "trim");
});

test("power trim request preserves off-end polyline edge pick for extend", () => {
  const state = createHitTestState([
    {
      id: "edge",
      kind: "polyline",
      points: [{ x: 0, y: 0 }, { x: 5, y: 0 }, { x: 10, y: 0 }]
    }
  ]);
  state.activeTool = "powertrim";

  const request = getPowerTrimRequest(state, { x: 109, y: 100 });

  assert.equal(request.targetKey, "edge");
  assertApproxEqual(request.point.x, 10.9);
  assertApproxEqual(request.point.y, 0);
});

test("power trim request preserves off-end spline edge pick for extend", () => {
  const state = createHitTestState([
    {
      id: "edge",
      kind: "spline",
      points: [{ x: 0, y: 0 }, { x: 5, y: 0 }, { x: 10, y: 0 }]
    }
  ]);
  state.activeTool = "powertrim";

  const request = getPowerTrimRequest(state, { x: 109, y: 100 });

  assert.equal(request.targetKey, "edge");
  assertApproxEqual(request.point.x, 10.9);
  assertApproxEqual(request.point.y, 0);
});

for (const start of [true, false]) {
  test(`curved spline off-${start ? "start" : "end"} pointer click dispatches the extension request`, () => withCanvasRuntime(() => {
    const { canvas } = createRecordingCanvas();
    const listeners = new Map();
    canvas.addEventListener = (name, callback) => listeners.set(name, callback);
    const callbacks = [];
    const instance = createDrawingCanvas(canvas, {
      invokeMethodAsync: (method, ...args) => { callbacks.push({ method, args }); return Promise.resolve(); }
    });
    const controls = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 3, y: 1 }, { x: 4, y: 1 }];
    const knots = [0, 0, 0, 0, 1, 1, 1, 1];
    const document = { entities: [{ id: "spline", kind: "spline", degree: 3, controlPoints: controls,
      knots, weights: [1, 1, 1, 1], points: sampleControlSpline(controls, 3, knots, [1, 1, 1, 1]) }],
      bounds: { minX: 0, minY: 0, maxX: 4, maxY: 1 } };
    const before = structuredClone(document);
    instance.setDocument(document, true);
    instance.setActiveTool("powertrim");
    const scale = Number(canvas.dataset.scale);
    const raw = { x: (start ? 0 : 4) + (start ? -14 : 14) / scale, y: (start ? 0 : 1) + 3 / scale };
    const event = { pointerId: 1, button: 0, pointerType: "mouse", preventDefault() {},
      clientX: raw.x * scale + Number(canvas.dataset.offsetX),
      clientY: Number(canvas.dataset.offsetY) - raw.y * scale };
    listeners.get("pointerdown")(event);
    listeners.get("pointerup")(event);
    const requests = callbacks.filter(call => call.method === "OnPowerTrimRequested");
    assert.equal(requests.length, 1);
    assert.equal(requests[0].args[0], "spline");
    assertApproxPoint({ x: requests[0].args[1], y: requests[0].args[2] }, raw);
    assert.deepEqual(document, before);
    instance.dispose();
  }));

  for (const scale of [10, 100, 1000]) {
    test(`curved spline off-${start ? "start" : "end"} pick reaches core unchanged at scale ${scale}`, () => {
      const controls = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 3, y: 1 }, { x: 4, y: 1 }];
      const knots = [0, 0, 0, 0, 1, 1, 1, 1];
      const entity = { id: "spline", kind: "spline", degree: 3, controlPoints: controls,
        knots, weights: [1, 1, 1, 1], points: sampleControlSpline(controls, 3, knots, [1, 1, 1, 1]) };
      const state = createHitTestState([entity]);
      state.activeTool = "powertrim";
      state.view.scale = scale;
      const endpoint = entity.points.at(start ? 0 : -1);
      const raw = { x: endpoint.x + (start ? -14 : 14) / scale, y: endpoint.y + 3 / scale };
      const screen = { x: raw.x * scale, y: 100 - raw.y * scale };
      const original = JSON.stringify(state.document);
      const request = getPowerTrimRequest(state, screen);
      assert.equal(request?.targetKey, "spline");
      assert.equal(getPowerTrimRequestMode(state, screen), "extend");
      assertApproxPoint(request.point, raw);
      assert.equal(JSON.stringify(state.document), original);
    });
  }
}

test("power trim request preserves off-end arc edge pick for extend", () => {
  const state = createHitTestState([
    {
      id: "arc",
      kind: "arc",
      center: { x: 0, y: 0 },
      radius: 10,
      startAngleDegrees: 0,
      endAngleDegrees: 90
    }
  ]);
  state.activeTool = "powertrim";
  const raw = {
    x: 10 * Math.cos(95 * Math.PI / 180),
    y: 10 * Math.sin(95 * Math.PI / 180)
  };

  const request = getPowerTrimRequest(state, { x: raw.x * 10, y: 100 - raw.y * 10 });

  assert.equal(request.targetKey, "arc");
  assertApproxEqual(request.point.x, raw.x);
  assertApproxEqual(request.point.y, raw.y);
});

test("power trim request preserves off-end elliptical arc edge pick for extend", () => {
  const state = createHitTestState([
    {
      id: "ellipse",
      kind: "ellipse",
      center: { x: 0, y: 0 },
      majorAxisEndPoint: { x: 10, y: 0 },
      minorRadiusRatio: 0.5,
      startParameterDegrees: 0,
      endParameterDegrees: 90
    }
  ]);
  state.activeTool = "powertrim";
  const raw = {
    x: 10 * Math.cos(95 * Math.PI / 180),
    y: 5 * Math.sin(95 * Math.PI / 180)
  };

  const request = getPowerTrimRequest(state, { x: raw.x * 10, y: 100 - raw.y * 10 });

  assert.equal(request.targetKey, "ellipse");
  assertApproxEqual(request.point.x, raw.x);
  assertApproxEqual(request.point.y, raw.y);
});

test("power trim request projects closed circle edge picks instead of preserving raw extend picks", () => {
  const state = createHitTestState([
    {
      id: "circle",
      kind: "circle",
      center: { x: 0, y: 0 },
      radius: 5
    }
  ]);
  state.activeTool = "powertrim";

  const request = getPowerTrimRequest(state, { x: 54, y: 96 });

  assert.equal(request.targetKey, "circle");
  assertApproxEqual(Math.hypot(request.point.x, request.point.y), 5);
  assert.notEqual(request.point.x, 5.4);
  assert.notEqual(request.point.y, 0.4);
});

test("power trim request projects closed polygon edge picks instead of preserving raw extend picks", () => {
  const state = createHitTestState([
    {
      id: "polygon",
      kind: "polygon",
      points: [
        { x: -5, y: -5 },
        { x: 5, y: -5 },
        { x: 5, y: 5 },
        { x: -5, y: 5 }
      ]
    }
  ]);
  state.activeTool = "powertrim";

  const request = getPowerTrimRequest(state, { x: 20, y: 46 });

  assert.equal(request.targetKey, "polygon");
  assertApproxEqual(request.point.x, 2);
  assertApproxEqual(request.point.y, 5);
});

test("power trim request uses projected ellipse edge point for near-edge clicks", () => {
  const state = createHitTestState([
    {
      id: "ellipse",
      kind: "ellipse",
      center: { x: 0, y: 0 },
      majorAxisEndPoint: { x: 4, y: 0 },
      minorRadiusRatio: 0.5,
      startAngleDegrees: 0,
      endAngleDegrees: 360
    }
  ]);
  state.activeTool = "powertrim";

  const request = getPowerTrimRequest(state, { x: 28, y: 80 });

  assert.equal(request.targetKey, "ellipse");
  assert.equal(request.point.y < 2, true);
  assert.notEqual(request.point.y, 2);
});

test("power trim request prefers ellipse edge over coincident cutter endpoint", () => {
  const state = createHitTestState([
    {
      id: "ellipse",
      kind: "ellipse",
      center: { x: 0, y: 0 },
      majorAxisEndPoint: { x: 5, y: 0 },
      minorRadiusRatio: 0.5,
      startAngleDegrees: 0,
      endAngleDegrees: 360
    },
    {
      id: "cutter",
      kind: "line",
      points: [{ x: 0, y: 0 }, { x: 2.5, y: 2.165064 }]
    }
  ]);
  state.activeTool = "powertrim";

  const request = getPowerTrimRequest(state, { x: 25, y: 78.34936 });

  assert.equal(request.targetKey, "ellipse");
  assertApproxEqual(request.point.x, 2.5, 0.01);
  assertApproxEqual(request.point.y, 2.165064, 0.01);
});

test("power trim drag request captures crossed line targets", () => {
  const state = createHitTestState([
    {
      id: "first",
      kind: "line",
      points: [{ x: 2, y: -2 }, { x: 2, y: 2 }]
    },
    {
      id: "second",
      kind: "line",
      points: [{ x: 6, y: -2 }, { x: 6, y: 2 }]
    },
    {
      id: "arc",
      kind: "arc",
      center: { x: 8, y: 0 },
      radius: 1,
      startAngleDegrees: 0,
      endAngleDegrees: 90
    }
  ]);
  state.activeTool = "powertrim";

  const requests = getPowerTrimCrossingRequests(state, [
    { x: 0, y: 100 },
    { x: 80, y: 100 }
  ]);

  assert.deepEqual(requests.map(request => request.targetKey), ["first", "second"]);
  assertApproxEqual(requests[0].point.x, 2);
  assertApproxEqual(requests[0].point.y, 0);
  assertApproxEqual(requests[1].point.x, 6);
  assertApproxEqual(requests[1].point.y, 0);
});

test("ellipse entity edge is hoverable from sampled geometry", () => {
  const state = createHitTestState([
    {
      id: "ellipse",
      kind: "ellipse",
      center: { x: 0, y: 0 },
      majorAxisEndPoint: { x: 4, y: 0 },
      minorRadiusRatio: 0.5,
      startAngleDegrees: 0,
      endAngleDegrees: 360
    }
  ]);

  const target = findNearestTarget(state, { x: 28, y: 86 });

  assert.equal(target.key, "ellipse");
  assert.equal(target.kind, "entity");
  assertApproxEqual(target.snapPoint.x, 2.8, 0.2);
  assertApproxEqual(target.snapPoint.y, 1.4, 0.2);
});

test("power trim drag request captures crossed curve targets", () => {
  const state = createHitTestState([
    {
      id: "hole",
      kind: "circle",
      center: { x: 4, y: 0 },
      radius: 1
    }
  ]);
  state.activeTool = "powertrim";

  const requests = getPowerTrimCrossingRequests(state, [
    { x: 0, y: 100 },
    { x: 80, y: 100 }
  ]);

  assert.deepEqual(requests.map(request => request.targetKey), ["hole"]);
});

test("construction toggle request targets the hovered entity while construction tool is active", () => {
  const state = createHitTestState([
    {
      id: "edge",
      kind: "line",
      points: [{ x: 0, y: 0 }, { x: 10, y: 0 }]
    }
  ]);
  state.activeTool = "construction";

  const request = getConstructionToggleRequest(state, { x: 40, y: 100 });

  assert.deepEqual(request, { targetKey: "edge" });
});

test("construction toggle request is inactive outside the construction tool", () => {
  const state = createHitTestState([
    {
      id: "edge",
      kind: "line",
      points: [{ x: 0, y: 0 }, { x: 10, y: 0 }]
    }
  ]);

  assert.equal(getConstructionToggleRequest(state, { x: 40, y: 100 }), null);
});

function createConstraintGlyphState(showAllConstraints) {
  return {
    showAllConstraints,
    hoveredTarget: null,
    constraintGroupOffsets: new Map(),
    document: {
      entities: [
        {
          id: "edge-a",
          kind: "line",
          points: [{ x: 0, y: 0 }, { x: 4, y: 0 }]
        },
        {
          id: "edge-b",
          kind: "line",
          points: [{ x: 0, y: 2 }, { x: 4, y: 2 }]
        }
      ],
      constraints: [
        {
          id: "horizontal-a",
          kind: "Horizontal",
          referenceKeys: ["edge-a"],
          state: "Satisfied"
        },
        {
          id: "fix-a",
          kind: "Fix",
          referenceKeys: ["edge-a"],
          state: "Satisfied"
        },
        {
          id: "vertical-b",
          kind: "Vertical",
          referenceKeys: ["edge-b"],
          state: "Satisfied"
        }
      ]
    },
    view: {
      scale: 10,
      offsetX: 40,
      offsetY: 90
    }
  };
}

function createDimensionedRectanglePreviewDocument() {
  return {
    entities: [
      {
        id: "rect-1",
        kind: "line",
        points: [{ x: 0, y: 0 }, { x: 10, y: 0 }]
      },
      {
        id: "rect-2",
        kind: "line",
        points: [{ x: 10, y: 0 }, { x: 10, y: 5 }]
      },
      {
        id: "rect-3",
        kind: "line",
        points: [{ x: 10, y: 5 }, { x: 0, y: 5 }]
      },
      {
        id: "rect-4",
        kind: "line",
        points: [{ x: 0, y: 5 }, { x: 0, y: 0 }]
      }
    ],
    dimensions: [
      {
        id: "width",
        kind: "lineardistance",
        referenceKeys: ["rect-1:start", "rect-1:end"],
        value: 10,
        anchor: { x: 5, y: 1.2 },
        isDriving: true
      },
      {
        id: "height",
        kind: "lineardistance",
        referenceKeys: ["rect-2:start", "rect-2:end"],
        value: 5,
        anchor: { x: 9.4, y: 2.5 },
        isDriving: true
      }
    ],
    constraints: [
      { id: "coincident-1", kind: "coincident", referenceKeys: ["rect-1:end", "rect-2:start"], state: "satisfied" },
      { id: "coincident-2", kind: "coincident", referenceKeys: ["rect-2:end", "rect-3:start"], state: "satisfied" },
      { id: "coincident-3", kind: "coincident", referenceKeys: ["rect-3:end", "rect-4:start"], state: "satisfied" },
      { id: "coincident-4", kind: "coincident", referenceKeys: ["rect-4:end", "rect-1:start"], state: "satisfied" },
      { id: "parallel-1", kind: "parallel", referenceKeys: ["rect-1", "rect-3"], state: "satisfied" },
      { id: "parallel-2", kind: "parallel", referenceKeys: ["rect-2", "rect-4"], state: "satisfied" },
      { id: "perpendicular", kind: "perpendicular", referenceKeys: ["rect-1", "rect-2"], state: "satisfied" },
      { id: "horizontal", kind: "horizontal", referenceKeys: ["rect-1"], state: "satisfied" },
      { id: "vertical", kind: "vertical", referenceKeys: ["rect-2"], state: "satisfied" }
    ]
  };
}

function createFilletedDimensionedRectanglePreviewDocument() {
  const document = createDimensionedRectanglePreviewDocument();
  return {
    ...document,
    entities: [
      {
        id: "rect-1",
        kind: "line",
        points: [{ x: 0, y: 0 }, { x: 10, y: 0 }]
      },
      {
        id: "rect-2",
        kind: "line",
        points: [{ x: 10, y: 0 }, { x: 10, y: 5 }]
      },
      {
        id: "rect-3",
        kind: "line",
        points: [{ x: 10, y: 5 }, { x: 1, y: 5 }]
      },
      {
        id: "rect-4",
        kind: "line",
        points: [{ x: 0, y: 4 }, { x: 0, y: 0 }]
      },
      {
        id: "fillet-created",
        kind: "arc",
        center: { x: 1, y: 4 },
        radius: 1,
        startAngleDegrees: 90,
        endAngleDegrees: 180
      }
    ],
    dimensions: document.dimensions.concat({
      id: "fillet-radius",
      kind: "radius",
      referenceKeys: ["fillet-created"],
      value: 1,
      anchor: { x: 0, y: 5 },
      isDriving: false
    }),
    constraints: document.constraints
      .filter(constraint => constraint.id !== "coincident-3")
      .concat(
        { id: "fillet-edge-1", kind: "coincident", referenceKeys: ["rect-3:end", "fillet-created:start"], state: "satisfied" },
        { id: "fillet-edge-2", kind: "coincident", referenceKeys: ["rect-4:start", "fillet-created:end"], state: "satisfied" },
        { id: "fillet-tangent-1", kind: "tangent", referenceKeys: ["rect-3", "fillet-created"], state: "satisfied" },
        { id: "fillet-tangent-2", kind: "tangent", referenceKeys: ["rect-4", "fillet-created"], state: "satisfied" })
  };
}

function createChamferedDimensionedRectanglePreviewDocument() {
  const document = createDimensionedRectanglePreviewDocument();
  return {
    ...document,
    entities: [
      {
        id: "rect-1",
        kind: "line",
        points: [{ x: 0, y: 0 }, { x: 10, y: 0 }]
      },
      {
        id: "rect-2",
        kind: "line",
        points: [{ x: 10, y: 0 }, { x: 10, y: 5 }]
      },
      {
        id: "rect-3",
        kind: "line",
        points: [{ x: 10, y: 5 }, { x: 1, y: 5 }]
      },
      {
        id: "rect-4",
        kind: "line",
        points: [{ x: 0, y: 4 }, { x: 0, y: 0 }]
      },
      {
        id: "chamfer-created",
        kind: "line",
        points: [{ x: 1, y: 5 }, { x: 0, y: 4 }]
      }
    ],
    dimensions: document.dimensions.concat({
      id: "chamfer-bridge",
      kind: "lineardistance",
      referenceKeys: ["chamfer-created:start", "chamfer-created:end"],
      value: Math.SQRT2,
      anchor: { x: 1, y: 6 },
      isDriving: false
    }),
    constraints: document.constraints
      .filter(constraint => constraint.id !== "coincident-3")
      .concat(
        { id: "chamfer-edge-1", kind: "coincident", referenceKeys: ["rect-3:end", "chamfer-created:start"], state: "satisfied" },
        { id: "chamfer-edge-2", kind: "coincident", referenceKeys: ["rect-4:start", "chamfer-created:end"], state: "satisfied" })
  };
}

function createUndimensionedRectanglePreviewDocument() {
  const document = createDimensionedRectanglePreviewDocument();
  return {
    ...document,
    dimensions: []
  };
}

function createPartiallyDimensionedRectanglePreviewDocument() {
  const document = createDimensionedRectanglePreviewDocument();
  return {
    ...document,
    dimensions: document.dimensions.slice(0, 1)
  };
}

function assertApproxEqual(actual, expected, tolerance = 0.000001) {
  assert.ok(Math.abs(actual - expected) <= tolerance, `expected ${actual} to equal ${expected}`);
}

function assertApproxPoint(actual, expected, tolerance = 0.000001) {
  assertApproxEqual(actual.x, expected.x, tolerance);
  assertApproxEqual(actual.y, expected.y, tolerance);
}

function distanceBetweenTestPoints(first, second) {
  return Math.hypot(first.x - second.x, first.y - second.y);
}

function getHexBrightness(color) {
  const value = color.startsWith("#") ? color.slice(1) : color;
  const red = Number.parseInt(value.slice(0, 2), 16);
  const green = Number.parseInt(value.slice(2, 4), 16);
  const blue = Number.parseInt(value.slice(4, 6), 16);
  return (red * 0.299) + (green * 0.587) + (blue * 0.114);
}

function getPositiveTestSweep(startAngleDegrees, endAngleDegrees) {
  let sweep = (endAngleDegrees - startAngleDegrees) % 360;
  if (sweep <= 0) {
    sweep += 360;
  }

  return sweep;
}

function createHitTestState(entities) {
  return {
    activeTool: "select",
    document: { entities },
    acquiredSnapPoints: [],
    view: {
      scale: 10,
      offsetX: 0,
      offsetY: 100
    }
  };
}

function createCanvasInteractionState(entities) {
  return {
    activeTool: "select",
    activeSelectionKey: null,
    acquiredSnapPoints: [],
    canvas: {
      dataset: {},
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 600 })
    },
    document: { entities },
    hoveredTarget: null,
    selectedKeys: new Set(),
    selectionBox: null,
    showAllConstraints: false,
    showOriginAxes: false,
    view: {
      scale: 10,
      offsetX: 0,
      offsetY: 100
    }
  };
}
