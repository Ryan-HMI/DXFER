import { createCleanupReview } from "./canvas/cleanupReview.js?v=20261222-repair-review";
import { sampleControlSpline } from "./canvas/splineGeometry.js";
import { createPatternCardLayout } from "./canvas/patternFloatingCard.js?v=20261022-floating-pattern-card";
import { lineSlotDraft, lineSlotSourceIsCurrent, lineSlotPreview } from "./canvas/lineSlot.js";
import { aimPaste, createPastePlacement, pasteAnchor, pasteView } from "./canvas/pastePlacement.js";
import { measurePerimeterDistance } from "./perimeterDistance.js";
import { patternViewportGuides, patternViewportAnchors, patternSourceScreenBounds, bindPatternCenterHandle, createRadialCenterPreview } from "./canvas/patternViewport.js?v=20261022-pattern-center-snap";
import { getSnapCue } from "./canvas/snapCue.js?v=20261021-tangent-arc-quadrants";
import {
  addUniqueNumber,
  addUniquePoint,
  angleBetweenWorldLines,
  areWorldLinesParallel,
  clamp,
  closestPointOnScreenSegment,
  closestPointOnWorldSegment,
  crossPoints,
  degreesToRadians,
  distanceBetweenScreenPoints,
  distanceBetweenWorldPoints,
  dotPoints,
  dotScreenPoints,
  getCounterClockwiseDeltaDegrees,
  getParallelWorldLineDistance,
  getPositiveSweepDegrees,
  getWorldLineIntersection,
  isAngleOnArc,
  isCircleTangentToCurveAtPoint,
  isCircleTangentToLinearSegmentAtPoint,
  isFinitePositive,
  isPointOnCurvePrimitive,
  isPointOnSegmentPrimitive,
  isUnitParameter,
  midpoint,
  mirrorPoint,
  normalizeAngleDegrees,
  normalizeScreenVector,
  projectPointToWorldLine,
  radiansToDegrees,
  solveQuadratic,
  subtractPoints,
  subtractScreenPoints
} from "./canvas/geometry.js";
import {
  getLinearDimensionScreenGeometry,
  getRadialDimensionScreenGeometry
} from "./canvas/dimensions.js";
import {
  formatDimensionValue,
  getDimensionDisplayText,
  getDimensionInputClassName,
  getDimensionLabel,
  getDimensionRenderStyle,
  shouldAutoSelectDimensionInputValue,
  shouldCommitDimensionInputOnBlur,
  shouldCommitDimensionInputOnChange,
  shouldRefreshDimensionInputValue
} from "./canvas/dimensionPresentation.js?v=20261019-context-dimensions";
import {
  getDefaultActiveDimensionKey,
  getDimensionKeys,
  getNextDimensionKey,
  getPendingPersistentDimensionEditId,
  getVisibleDimensionDescriptors,
  resolveActiveDimensionKey
} from "./canvas/dimensionInputState.js";
import {
  getPersistentDimensionCommitValue
} from "./canvas/dimensionInputParsing.js?v=20261019-persistent-input-precision";
import {
  DEFAULT_DIMENSION_INPUT_SCREEN_MARGIN_X,
  DEFAULT_DIMENSION_INPUT_SCREEN_MARGIN_Y,
  getClampedDimensionInputScreenPoint
} from "./canvas/dimensionInputLayout.js";
import {
  markDimensionInputCollectionToSkipNextCommit
} from "./canvas/dimensionInputLifecycle.js";
import {
  getPointTargetMarker,
  isDynamicTargetCurrentToPointer,
  isPanPointerDownForTool,
  isTargetEligibleForConstraintTool,
  shouldDrawSelectionTargetOverlay
} from "./canvas/targets.js?v=20261022-symmetry-normal";
import {
  CONSTRAINT_KEY_PREFIX,
  POINT_KEY_SEPARATOR,
  SEGMENT_KEY_SEPARATOR,
  parsePointTargetKeyParts,
  parseSegmentTargetKeyParts
} from "./canvas/targetKeys.js";
import {
  getPowerTrimAlternateEdgeHit,
  resolveNearestTargetHit
} from "./canvas/targetResolution.js";
import { getUnobscuredViewport } from "./canvas/viewportFit.js";
import { normalizeCanvasBackground, isLightCanvasBackground, paintCanvasBackground } from "./canvasAppearance.js?v=20261018-foundry-presets";

export {
  getLinearDimensionScreenGeometry,
  getRadialDimensionScreenGeometry
} from "./canvas/dimensions.js";
export {
  getDimensionDisplayText,
  getDimensionInputClassName,
  getDimensionRenderStyle,
  shouldAutoSelectDimensionInputValue,
  shouldCommitDimensionInputOnBlur,
  shouldCommitDimensionInputOnChange,
  shouldRefreshDimensionInputValue
} from "./canvas/dimensionPresentation.js";
export {
  getDefaultActiveDimensionKey,
  getDimensionKeys,
  getNextDimensionKey,
  getPendingPersistentDimensionEditId,
  getVisibleDimensionDescriptors,
  resolveActiveDimensionKey
} from "./canvas/dimensionInputState.js";
export {
  getPersistentDimensionCommitValue
} from "./canvas/dimensionInputParsing.js?v=20261019-persistent-input-precision";
export {
  getClampedDimensionInputScreenPoint
} from "./canvas/dimensionInputLayout.js";
export {
  getPointTargetMarker,
  isDynamicTargetCurrentToPointer,
  isPanPointerDownForTool,
  isTargetEligibleForConstraintTool,
  shouldDrawSelectionTargetOverlay
} from "./canvas/targets.js?v=20261019-point-on-circle";

const DEFAULT_FIT_MARGIN = 32;
const DEFAULT_BLANK_VIEW_SCALE = 24;
const HIT_TEST_TOLERANCE = 9;
const SNAP_POINT_TOLERANCE = 8;
const PRIORITY_POINT_HIT_TOLERANCE = 4;
const STRONG_POINT_HIT_TOLERANCE = 1;
const CLICK_MOVE_TOLERANCE = 5;
const MIN_VIEW_SCALE = 0.000001;
const MAX_VIEW_SCALE = 1000000;
const FULL_CIRCLE_DEGREES = 360;
const MAX_ACQUIRED_SNAP_POINTS = 2;
const ACQUIRED_SNAP_POINT_TTL_MS = 3000;
const DYNAMIC_POINT_KEY_PREFIX = "__dynamic";
const WORLD_GEOMETRY_TOLERANCE = 0.000001;
const RELATIVE_TANGENT_TOLERANCE = 0.0001;
const ORTHO_POLAR_SNAP_TOLERANCE = 6;
const MAX_INFERENCE_GUIDE_SCREEN_DISTANCE = 360;
const DIMENSION_ARROWHEAD_SIZE = 15;
const DIMENSION_TEXT_GAP_PADDING = 5;
const DIMENSION_INPUT_LEADER_GAP = 12;
const SKETCH_CHAIN_TOGGLE_REARM_TOLERANCE = SNAP_POINT_TOLERANCE + 5;
const SKETCH_CHAIN_DIMENSION_SUPPRESS_TOLERANCE = SNAP_POINT_TOLERANCE * 3;
const CONSTRAINT_GLYPH_SIZE = 16;
const CONSTRAINT_GLYPH_GAP = 4;
const CONSTRAINT_HOVER_HOLD_MS = 1250;
const CONSTRAINT_HOVER_FADE_MS = 250;
const CONSTRAINT_GROUP_HIT_PADDING = 4;
const CONSTRAINT_LEADER_MIN_DISTANCE = 10;
const CONSTRAINT_DEFAULT_OFFSET_DISTANCE = 26;
const POWER_TRIM_PATH_MIN_SCREEN_DISTANCE = 2;
const POWER_TRIM_EXTEND_HIT_TEST_TOLERANCE = 18;
const SPLINE_TANGENT_HANDLE_SCALE = 0.25;
const SPLINE_FIT_SEGMENTS_PER_SPAN = 32;

export function createDrawingCanvas(canvas, dotnetRef, dimensionOverlay = null, constraintIcons = {}, config = {}) {
  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error("DXFER drawing canvas requires a 2D rendering context.");
  }

  const state = {
    canvas,
    context,
    dotnetRef,
    dimensionOverlay,
    constraintIcons: compileConstraintIcons(constraintIcons),
    dimensionInputs: new Map(),
    persistentDimensionInputs: new Map(),
    dimensionAnchorOverrides: new Map(),
    activeDimensionKey: null,
    pendingDimensionFocusKey: null,
    pendingPersistentDimensionEditIds: null,
    visibleDimensionKeys: [],
    dimensionDrag: null,
    geometryDrag: null,
    solverEngine: config?.solverEngine === "PlaneGCS" ? "PlaneGCS" : "Legacy",
    documentEpoch: 0,
    planeGcsDragSession: 0,
    planeGcsPreviewPending: null,
    planeGcsPreviewLatest: null,
    powerTrimDrag: null,
    suppressDimensionInputCommit: false,
    document: null,
    showOriginAxes: false,
    showAllConstraints: false,
    constraintGroupOffsets: new Map(),
    constraintGroupDrag: null,
    grainDirection: "none",
    grainAngleDegrees: null,
    constructionMode: false,
    automaticSnapConstraints: true,
    polarSnapIncrementDegrees: 15,
    activeTool: "select",
    toolDraft: createEmptyToolDraft(),
    sketchChainContext: null,
    sketchChainVertexHovering: false,
    sketchChainAutoTool: false,
    sketchChainToggleRequiresExit: false,
    dimensionDraft: createEmptyDimensionDraft(),
    acquiredSnapPoints: [],
    hoveredTarget: null,
    selectedKeys: new Set(),
    activeSelectionKey: null,
    view: {
      scale: 1,
      offsetX: 0,
      offsetY: 0
    },
    pixelRatio: 1,
    disposed: false,
    panning: false,
    lastPointerScreen: null,
    pointerScreenPoint: null,
    clickCandidate: null,
    selectionBox: null,
    previousTouchAction: canvas.style.touchAction
  };

  const resize = () => resizeCanvas(state);
  state.backgroundColor = normalizeCanvasBackground(canvas.dataset?.backgroundColor);
  state.backgroundPreset = canvas.dataset?.backgroundPreset ?? 'foundry';
  state.lightBackground = isLightCanvasBackground(state.backgroundColor);
  const onBackgroundChanged = () => {
    state.backgroundColor = normalizeCanvasBackground(canvas.dataset?.backgroundColor);
    state.backgroundPreset = canvas.dataset?.backgroundPreset ?? 'foundry';
    state.lightBackground = isLightCanvasBackground(state.backgroundColor);
    draw(state);
  };
  const onPointerMove = event => handlePointerMove(state, event);
  const onPointerDown = event => handlePointerDown(state, event);
  const onPointerUp = event => handlePointerUp(state, event);
  const onPointerCancel = event => handlePointerCancel(state, event);
  const onPointerLeave = () => handlePointerLeave(state);
  const onWheel = event => handleWheel(state, event);
  const onDoubleClick = event => handleDoubleClick(state, event);
  const onContextMenu = event => openDrawingContextMenu(state, event);
  const onKeyDown = event => handleKeyDown(state, event);
  const onBlur = () => { delete state.canvas.dataset.programmaticFocus; };

  state.canvas.style.touchAction = "none";
  state.canvas.addEventListener("pointermove", onPointerMove);
  state.canvas.addEventListener("pointerdown", onPointerDown);
  state.canvas.addEventListener("pointerup", onPointerUp);
  state.canvas.addEventListener("pointercancel", onPointerCancel);
  state.canvas.addEventListener("pointerleave", onPointerLeave);
  state.canvas.addEventListener("wheel", onWheel, { passive: false });
  state.canvas.addEventListener("dblclick", onDoubleClick);
  state.canvas.addEventListener("contextmenu", onContextMenu);
  state.canvas.addEventListener("blur", onBlur);
  state.canvas.addEventListener("dxfer-background-changed", onBackgroundChanged);
  window.addEventListener("resize", resize);
  window.addEventListener("keydown", onKeyDown);

  const resizeObserver = typeof ResizeObserver === "undefined"
    ? null
    : new ResizeObserver(resize);

  if (resizeObserver) {
    resizeObserver.observe(state.canvas);
  }

  resizeCanvas(state);

  return {
    focus() {
      focusCanvas(state.canvas);
    },
    refreshPatternControls() {
      if (state.patternControlsVisible || state.canvas.parentElement?.querySelector?.('.pattern-viewport-controls')) draw(state);
    },
    pickPatternCenter(key, additive = false) {
      pickPatternCenter(state, key, additive);
    },
    setDocument(document, fitToDocument = false) {
      state.patternLocalPreview?.reset();
      if (state.solverEngine === "PlaneGCS") {
        cancelGeometryDrag(state);
        state.clickCandidate = null;
      }
      state.documentEpoch++;
      state.document = document || null;
      if (state.toolDraft?.centerlineReferenceKey && !lineSlotSourceIsCurrent(state.document, state.toolDraft)) {
        state.toolDraft = createEmptyToolDraft();
        clearTransientDimensionInputs(state);
        slotFeedback(state, 'The centerline changed. Select the line again before setting the slot width.');
      }
      reconcileDimensionAnchorOverrides(state, fitToDocument);
      state.acquiredSnapPoints = [];
      if (fitToDocument) {
        state.toolDraft = createEmptyToolDraft();
        state.sketchChainContext = null;
        state.sketchChainVertexHovering = false;
        state.sketchChainAutoTool = false;
        state.sketchChainToggleRequiresExit = false;
        state.constraintGroupDrag = null;
        state.constraintGroupOffsets.clear();
      }
      pruneInteractionState(state, true);
      pruneConstraintGroupOffsets(state);
      if (fitToDocument) {
        clearConstraintHoverRetention(state);
        fitToExtents(state);
      }
      updateDebugAttributes(state);
      draw(state);
    },

    setSolverEngine(engine) {
      const next = engine === "PlaneGCS" ? "PlaneGCS" : "Legacy";
      if (next === state.solverEngine) return;
      cancelGeometryDrag(state);
      state.clickCandidate = null;
      state.planeGcsPreviewLatest = null;
      state.documentEpoch++;
      state.solverEngine = next;
      updateDebugAttributes(state);
      draw(state);
    },

    fitToExtents() {
      fitToExtents(state);
      updateDebugAttributes(state);
      draw(state);
    },

    setGrainDirection(direction, angleDegrees = null) {
      state.grainDirection = normalizeGrainDirection(direction);
      state.grainAngleDegrees = normalizeOptionalDegrees(angleDegrees);
      updateDebugAttributes(state);
      draw(state);
    },

    setConstructionMode(enabled) {
      state.constructionMode = Boolean(enabled);
      state.canvas.dataset.constructionMode = state.constructionMode ? "true" : "false";
      updateDebugAttributes(state);
      draw(state);
    },

    setAutomaticSnapConstraints(enabled) {
      if (state.automaticSnapConstraints === Boolean(enabled)) return;
      state.automaticSnapConstraints = Boolean(enabled);
      draw(state);
    },

    setInvertWheelZoom(enabled) {
      state.invertWheelZoom = Boolean(enabled);
    },

    setMeasurement(measurement, units) {
      state.measurement = measurement;
      state.measurementUnits = units;
      draw(state);
    },

    setCornerPreview(document, handle, value, patternEditing = false) {
      const centerDragging = state.patternLocalPreview?.busy
        || state.patternHandleBinding?.widget.dataset.centerDragging === 'true';
      if (!patternEditing) state.patternPreviewFitted = false;
      state.patternEditing = patternEditing;
      state.canvas.dataset.patternEditing = patternEditing ? "true" : "false";
      state.cornerPreview = document ? { document, handle, value } : null;
      state.canvas.dataset.cornerPreview = document ? "true" : "false";
      state.patternLocalPreview?.accept(document);
      if (patternEditing && document && !state.patternPreviewFitted) {
        if (!centerDragging) fitToExtents(state);
        state.patternPreviewFitted = true;
      }
      if (!document) {
        state.canvas.style.cursor = "";
        state.canvas.removeAttribute("title");
      }
      draw(state);
    },

    setPolarSnapIncrementDegrees(incrementDegrees) {
      state.polarSnapIncrementDegrees = normalizePolarSnapIncrement(incrementDegrees);
      updateDebugAttributes(state);
      draw(state);
    },

    clearSelection() {
      clearInteractionState(state);
      updateDebugAttributes(state);
      draw(state);
    },

    getSelectedKeys() {
      return Array.from(state.selectedKeys);
    },

    selectEntities(ids) {
      clearInteractionState(state);
      const allowed = new Set(getDocumentEntities(state.document).filter(e => !e.isLocked).map(getEntityId));
      state.selectedKeys = new Set(ids.filter(key => allowed.has(getReferenceEntityId(key)) && resolveSelectionTarget(state, key)));
      state.activeSelectionKey = Array.from(state.selectedKeys)[0] || null;
      updateDebugAttributes(state);
      draw(state);
    },

    getActiveSelectionKey() {
      return state.activeSelectionKey || null;
    },

    setOriginAxesVisible(visible) {
      state.showOriginAxes = Boolean(visible);
      updateDebugAttributes(state);
      draw(state);
    },

    setShowAllConstraints(visible) {
      applyConstraintVisibilityState(state, visible);
      state.canvas.dataset.showAllConstraints = state.showAllConstraints ? "true" : "false";
      updateDebugAttributes(state);
      draw(state);
    },

    setPasteAnchor(index) {
      positionPastePreview(state, index);
      draw(state);
    },

    setActiveTool(toolName, pasteDocument = null, ticket = 0) {
      if (state.solverEngine === "PlaneGCS") cancelGeometryDrag(state);
      clearTransientDimensionInputs(state);
      const previousTool = normalizeToolName(state.activeTool);
      const nextTool = normalizeToolName(toolName);
      const selectionCleared = prepareSelectionForToolEntry(state, nextTool, previousTool);
      const draft = getChainedSketchToolDraft(previousTool, nextTool, state.sketchChainContext);
      if (!isChainableSketchTool(previousTool) || !isChainableSketchTool(nextTool)) {
        state.sketchChainContext = null;
        state.sketchChainAutoTool = false;
        state.sketchChainToggleRequiresExit = false;
      }

      state.activeTool = nextTool;
      state.toolDraft = draft;
      state.paste = nextTool === "paste" && pasteDocument
        ? createPastePlacement(pasteDocument, getDocumentBounds(pasteDocument), ticket) : null;
      if (state.paste) {
        state.clickCandidate = null;
        state.selectionBox = null;
        setHoveredTarget(state, null);
        positionPastePreview(state, 4);
      }
      if (nextTool === 'slot') {
        if (state.selectedKeys.size) beginLineSlot(state, [...state.selectedKeys]);
        else slotFeedback(state, 'Select an existing straight line for the slot centerline.');
      }
      state.sketchChainAutoTool = false;
      state.sketchChainVertexHovering = previousTool === nextTool && state.sketchChainContext
        ? state.sketchChainVertexHovering
        : false;
      state.sketchChainToggleRequiresExit = previousTool === nextTool && state.sketchChainContext
        ? state.sketchChainToggleRequiresExit
        : false;
      state.dimensionDraft = createEmptyDimensionDraft();
      state.acquiredSnapPoints = [];
      state.canvas.dataset.activeTool = state.activeTool;
      if (selectionCleared) {
        invokeDotNet(state, "OnSelectionCleared");
      }

      updateDebugAttributes(state);
      draw(state);
    },

    dispose() {
      if (state.solverEngine === "PlaneGCS") cancelGeometryDrag(state);
      state.patternHandleBinding?.dispose();
      state.patternCardLayout?.dispose();
      state.disposed = true;
      state.measurementFeedback?.remove();
      clearConstraintHoverRetention(state);
      state.canvas.removeEventListener("pointermove", onPointerMove);
      state.canvas.removeEventListener("pointerdown", onPointerDown);
      state.canvas.removeEventListener("pointerup", onPointerUp);
      state.canvas.removeEventListener("pointercancel", onPointerCancel);
      state.canvas.removeEventListener("pointerleave", onPointerLeave);
      state.canvas.removeEventListener("wheel", onWheel);
      state.canvas.removeEventListener("dblclick", onDoubleClick);
      state.canvas.removeEventListener("contextmenu", onContextMenu);
      state.canvas.removeEventListener("blur", onBlur);
      state.canvas.removeEventListener("dxfer-background-changed", onBackgroundChanged);
      window.removeEventListener("resize", resize);
      window.removeEventListener("keydown", onKeyDown);

      if (resizeObserver) {
        resizeObserver.disconnect();
      }

      state.canvas.style.touchAction = state.previousTouchAction;
      clearDimensionInputs(state);
      clearPersistentDimensionInputs(state);
      setHoveredTarget(state, null);
      updateDebugAttributes(state);
    }
  };
}

function resizeCanvas(state) {
  if (state.disposed) {
    return;
  }

  const size = getCanvasCssSize(state);
  const pixelRatio = Math.max(1, window.devicePixelRatio || 1);
  const pixelWidth = Math.max(1, Math.floor(size.width * pixelRatio));
  const pixelHeight = Math.max(1, Math.floor(size.height * pixelRatio));

  if (state.canvas.width !== pixelWidth || state.canvas.height !== pixelHeight) {
    state.canvas.width = pixelWidth;
    state.canvas.height = pixelHeight;
  }

  state.pixelRatio = pixelRatio;
  draw(state);
}

function createEmptyToolDraft() {
  return {
    points: [],
    previewPoint: null,
    dimensionValues: {},
    polygonSideCount: null
  };
}

export function getChainedSketchToolDraft(previousTool, nextTool, chainContext) {
  if (!isChainableSketchTool(previousTool)
    || !isChainableSketchTool(nextTool)
    || !chainContext
    || !chainContext.point) {
    return createEmptyToolDraft();
  }

  if (nextTool === "line") {
    return {
      points: [copyPoint(chainContext.point)],
      previewPoint: null,
      dimensionValues: {}
    };
  }

  if (nextTool === "tangentarc" && chainContext.tangentPoint) {
    return {
      points: [copyPoint(chainContext.point), copyPoint(chainContext.tangentPoint)],
      previewPoint: null,
      dimensionValues: {}
    };
  }

  return createEmptyToolDraft();
}

export function getSketchChainContextFromCommittedTool(tool, points) {
  if (!Array.isArray(points)) {
    return null;
  }

  if (tool === "line" && points.length >= 2) {
    const start = points[0];
    const end = points[1];
    return createSketchChainContext(
      end,
      subtractPoints(end, start),
      distanceBetweenWorldPoints(start, end),
      false);
  }

  if (tool === "tangentarc" && points.length >= 3) {
    return getTangentArcChainContext(points[0], points[1], points[2]);
  }

  return null;
}

export function getPostCommitSketchToolState(tool, points, wasAutoChained = false) {
  const normalizedTool = normalizeToolName(tool);
  const chainContext = getSketchChainContextFromCommittedTool(normalizedTool, points);
  const nextTool = normalizedTool === "tangentarc" && chainContext ? "line" : normalizedTool;

  return {
    activeTool: nextTool,
    toolDraft: getChainedSketchToolDraft(normalizedTool, nextTool, chainContext),
    sketchChainContext: chainContext,
    sketchChainVertexHovering: false,
    sketchChainToggleRequiresExit: Boolean(chainContext)
  };
}

function getTangentArcChainContext(start, tangentPoint, end) {
  const arc = getTangentArc(start, tangentPoint, end);
  if (!arc) {
    return null;
  }

  const startTangent = normalizeWorldVector(subtractPoints(tangentPoint, start));
  const startRadius = subtractPoints(start, arc.center);
  const endRadius = subtractPoints(end, arc.center);
  if (!startTangent || distanceBetweenWorldPoints(arc.center, end) <= WORLD_GEOMETRY_TOLERANCE) {
    return null;
  }

  const startRadiusLength = Math.hypot(startRadius.x, startRadius.y);
  const endRadiusLength = Math.hypot(endRadius.x, endRadius.y);
  if (startRadiusLength <= WORLD_GEOMETRY_TOLERANCE || endRadiusLength <= WORLD_GEOMETRY_TOLERANCE) {
    return null;
  }

  const counterClockwiseStartTangent = {
    x: -startRadius.y / startRadiusLength,
    y: startRadius.x / startRadiusLength
  };
  const counterClockwiseEndTangent = {
    x: -endRadius.y / endRadiusLength,
    y: endRadius.x / endRadiusLength
  };
  const endTangent = dotPoints(counterClockwiseStartTangent, startTangent) >= 0
    ? counterClockwiseEndTangent
    : { x: -counterClockwiseEndTangent.x, y: -counterClockwiseEndTangent.y };

  return createSketchChainContext(
    end,
    endTangent,
    distanceBetweenWorldPoints(start, tangentPoint),
    true);
}

function createSketchChainContext(point, tangentVector, tangentLength = 1, isTangentContinuation = false) {
  const tangent = normalizeWorldVector(tangentVector);
  if (!point || !tangent) {
    return null;
  }

  const controlLength = Number.isFinite(tangentLength) && tangentLength > WORLD_GEOMETRY_TOLERANCE
    ? tangentLength
    : 1;

  return {
    point: copyPoint(point),
    tangentPoint: {
      x: point.x + tangent.x * controlLength,
      y: point.y + tangent.y * controlLength
    },
    isTangentContinuation: Boolean(isTangentContinuation)
  };
}

function isChainableSketchTool(tool) {
  return tool === "line" || tool === "tangentarc";
}

function getSketchChainToggleTool(tool) {
  const normalized = normalizeToolName(tool);
  if (normalized === "line") {
    return "tangentarc";
  }

  return normalized === "tangentarc" ? "line" : null;
}

export function tryToggleSketchChainToolAtPoint(state, screenPoint, target = null) {
  const previousTool = normalizeToolName(state && state.activeTool);
  const nextTool = getSketchChainToggleTool(previousTool);
  if (!nextTool || !state.sketchChainContext || !state.sketchChainContext.point) {
    if (state) {
      state.sketchChainVertexHovering = false;
      state.sketchChainToggleRequiresExit = false;
    }
    return false;
  }

  const chainPoint = state.sketchChainContext.point;
  const chainScreenPoint = worldToScreen(state, chainPoint);
  const chainDistance = distanceBetweenScreenPoints(screenPoint, chainScreenPoint);
  if (chainDistance > SKETCH_CHAIN_TOGGLE_REARM_TOLERANCE) {
    state.sketchChainVertexHovering = false;
    state.sketchChainToggleRequiresExit = false;
    return false;
  }

  if (state.sketchChainToggleRequiresExit) {
    state.sketchChainVertexHovering = true;
    return false;
  }

  if (!isSketchChainVertexTarget(target, chainPoint)
    && chainDistance > SNAP_POINT_TOLERANCE) {
    return false;
  }

  const firstDraftPoint = state.toolDraft && Array.isArray(state.toolDraft.points)
    ? state.toolDraft.points[0]
    : null;
  if (!sameOptionalWorldPoint(firstDraftPoint, chainPoint)) {
    state.sketchChainVertexHovering = false;
    return false;
  }

  if (chainDistance > SNAP_POINT_TOLERANCE) {
    state.sketchChainVertexHovering = false;
    return false;
  }

  if (state.sketchChainVertexHovering) {
    return false;
  }

  const draft = getChainedSketchToolDraft(previousTool, nextTool, state.sketchChainContext);
  if (!draft.points.length) {
    return false;
  }

  clearTransientDimensionInputs(state);
  state.activeTool = nextTool;
  state.toolDraft = draft;
  state.sketchChainAutoTool = nextTool === "tangentarc";
  state.sketchChainVertexHovering = true;
  state.pendingDimensionFocusKey = null;
  state.acquiredSnapPoints = [];
  if (state.canvas && state.canvas.dataset) {
    state.canvas.dataset.activeTool = state.activeTool;
  }
  if (state.dotnetRef) {
    invokeDotNet(state, "OnSketchToolModeChanged", nextTool);
  }
  return true;
}

function isSketchChainVertexTarget(target, chainPoint) {
  return Boolean(target
    && target.kind === "point"
    && target.point
    && sameOptionalWorldPoint(target.point, chainPoint));
}

function copyPoint(point) {
  return {
    x: point.x,
    y: point.y
  };
}

function normalizeWorldVector(vector) {
  if (!vector) {
    return null;
  }

  const length = Math.hypot(vector.x, vector.y);
  return length <= WORLD_GEOMETRY_TOLERANCE
    ? null
    : {
      x: vector.x / length,
      y: vector.y / length
    };
}

function createEmptyDimensionDraft() {
  return {
    selectionKeys: [],
    complete: false,
    radialDiameter: false,
    anchorPoint: null
  };
}

function canvasInk(state, dark, light) {
  return state.lightBackground ? light : dark;
}

function draw(state) {
  const { context, canvas } = state;
  const size = getCanvasCssSize(state);

  context.save();
  context.setTransform(1, 0, 0, 1, 0, 0);
  context.clearRect(0, 0, canvas.width, canvas.height);
  context.restore();

  context.save();
  context.setTransform(state.pixelRatio, 0, 0, state.pixelRatio, 0, 0);
  paintCanvasBackground(context, size.width, size.height, {preset: state.backgroundPreset, color: state.backgroundColor});

  if (state.showOriginAxes) {
    drawOriginAxes(state, size);
  } else if (canPickOrigin(state)) {
    drawPointTarget(state, { x: 0, y: 0 }, { strokeStyle: "#97a5b6", lineWidth: 1.5 });
  }

  const entities = getDocumentEntities(state.patternCenterDocument || state.cornerPreview?.document || state.document);
  const diagnosticEntityIds = getSketchDiagnosticEntityIds(state.document);
  for (const entity of entities) {
    const affectedByDiagnostics = diagnosticEntityIds.has(getEntityId(entity));
    drawEntity(state, entity, {
      strokeStyle: affectedByDiagnostics ? canvasInk(state, "#ff6c7c", "#a51628") : entity.isConstruction ? canvasInk(state, "#97a5b6", "#505050") : entity.layerColor || canvasInk(state, "#d3e1ed", "#202020"),
      lineWidth: affectedByDiagnostics ? 2.15 : entity.isConstruction ? 1.1 : 1.5,
      lineDash: getEntityRenderLineDash(entity)
    });
    if (shouldShowPersistentSplineHandles(state, entity)) {
      drawPersistentSplineTangentHandles(state, entity);
    }
    if (shouldShowPersistentCurveCenter(state, entity)) {
      const id = getEntityId(entity);
      const selected = [...(state.selectedKeys || [])].some(key => key === id || String(key).startsWith(`${id}${POINT_KEY_SEPARATOR}`));
      const color = selected ? canvasInk(state, "#66d9ff", "#005a75") : canvasInk(state, "#97a5b6", "#505050");
      const center = getEntityCenter(entity), point = worldToScreen(state, center);
      context.save();
      context.strokeStyle = color;
      context.lineWidth = 1;
      context.setLineDash([]);
      context.beginPath();
      context.moveTo(point.x - 6, point.y); context.lineTo(point.x + 6, point.y);
      context.moveTo(point.x, point.y - 6); context.lineTo(point.x, point.y + 6);
      context.stroke();
      context.restore();
      drawPointTarget(state, center, { strokeStyle: color });
    }
  }

  for (const selectedKey of state.cornerPreview ? [] : state.selectedKeys) {
    const target = resolveSelectionTarget(state, selectedKey);
    if (target && shouldDrawSelectionTargetOverlay(target) && !isDimensionTargetBeingEdited(state, target)) {
      const isActive = selectedKey === state.activeSelectionKey;
      drawTarget(state, target, {
        strokeStyle: isActive ? canvasInk(state, "#b7efff", "#004557") : canvasInk(state, "#66d9ff", "#005a75"),
        lineWidth: target.kind === "point" ? isActive ? 3 : 1.65 : isActive ? 4.5 : 2.4,
        lineDash: getTargetSelectionLineDash(target),
        glow: isActive
      });
    }
  }

  drawAcquiredSnapPoints(state);
  drawInferenceGuides(state, size);

  const powerTrimHoverMode = getPowerTrimHoverModeForState(state);
  if (!state.cornerPreview && state.hoveredTarget
    && shouldDrawSelectionTargetOverlay(state.hoveredTarget)
    && !isDimensionTargetBeingEdited(state, state.hoveredTarget)) {
    const isSelected = state.selectedKeys.has(state.hoveredTarget.key);
    const isActive = state.hoveredTarget.key === state.activeSelectionKey;
    const isPowerTrimExtendHover = powerTrimHoverMode === "extend";
    drawTarget(state, state.hoveredTarget, {
      strokeStyle: isPowerTrimExtendHover ? canvasInk(state, "#66d9ff", "#005a75") : isActive ? canvasInk(state, "#b7efff", "#004557") : isSelected ? canvasInk(state, "#66d9ff", "#005a75") : canvasInk(state, "#ffc56c", "#805000"),
      lineWidth: state.hoveredTarget.kind === "point" ? isActive ? 3 : 1.8 : isActive ? 4.5 : isSelected ? 2.5 : 3.5,
      lineDash: isPowerTrimExtendHover ? [10, 4] : getTargetSelectionLineDash(state.hoveredTarget, isSelected ? [6, 4] : []),
      glow: isActive || isPowerTrimExtendHover
    });
    if (isPowerTrimExtendHover) {
      drawPowerTrimExtendIndicator(state, state.hoveredTarget, state.pointerScreenPoint);
    }
  }

  if (state.selectionBox) {
    drawSelectionBox(state);
  }

  if (state.powerTrimDrag) {
    drawPowerTrimDrag(state);
  }

  const constraintGlyphGroups = getVisibleConstraintGlyphGroups(state);
  drawConstraintGlyphGroups(state, constraintGlyphGroups);
  drawMeasurementFeedback(state);
  const persistentDimensions = getPersistentDimensionDescriptors(state);
  drawPersistentDimensions(state, persistentDimensions);
  updatePersistentDimensionInputs(state, persistentDimensions);
  if (!state.dimensionOverlay) {
    drawPreviewDimensionFallbackLabels(state, persistentDimensions);
  }

  const previewDimensions = drawToolPreview(state);
  updateDimensionInputs(state, previewDimensions);
  if (!state.dimensionOverlay) {
    drawPreviewDimensionFallbackLabels(state, previewDimensions);
  }
  drawDimensionToolPreview(state);
  drawPatternViewportControls(state, size);
  drawGrainDirection(state, size);
  drawSnapCue(state);
  drawPastePreview(state);

  if (state.cornerPreview?.handle) {
    const point = worldToScreen(state, state.cornerPreview.handle);
    state.canvas.dataset.cornerHandleX = String(point.x);
    state.canvas.dataset.cornerHandleY = String(point.y);
    context.save();
    context.setLineDash([]);
    context.fillStyle = "#66d9ff";
    context.strokeStyle = "#17232e";
    context.lineWidth = 2;
    context.fillRect(point.x - 6, point.y - 6, 12, 12);
    context.strokeRect(point.x - 6, point.y - 6, 12, 12);
    context.restore();
  } else {
    delete state.canvas.dataset.cornerHandleX;
    delete state.canvas.dataset.cornerHandleY;
  }

  context.restore();
}

export function getCurrentSnapCue(state) {
  if (state.patternCenterSnap) {
    const {target, point, intents} = state.patternCenterSnap;
    const cue = getSnapCue({target, point, tool: 'point', pointCount: 0, intents,
      automaticConstraints: state.automaticSnapConstraints !== false, draftPoints: []});
    return cue ? {...cue, point} : null;
  }
  if (!state.pointerScreenPoint || state.panning || state.selectionBox || state.cornerPreview) return null;
  const drag = state.geometryDrag;
  const tool = drag ? "point" : getSketchCreationTool(state);
  if (!tool || tool === 'slot') return null;
  const target = drag ? drag.acceptedSnapTarget : state.toolDraft?.keyedQuadrantTarget || state.hoveredTarget;
  const point = drag ? drag.acceptedSnapPoint : state.toolDraft?.points?.length
    ? state.toolDraft.previewPoint : getTargetWorldSnapPoint(target);
  let intents = getCreationSnapIntents(state, target, point);
  if (drag) intents = intents.filter(intent => ["Coincident", "Midpoint"].includes(intent.kind));
  const cue = getSnapCue({ target, point, tool, pointCount: drag ? 0 : state.toolDraft?.points?.length || 0,
    intents, automaticConstraints: state.automaticSnapConstraints !== false, draftPoints: drag ? [] : state.toolDraft?.points });
  return cue ? { ...cue, point } : null;
}

export function resolvePatternCenterSnap(state, point, excludedIds = []) {
  const excluded = new Set(excludedIds);
  const document = state.cornerPreview?.document || state.document;
  // Use ordinary point snapping, without snapping the center to its own copies
  // or borrowing pending creation/dimension selections from another tool.
  const snapping = {...state, activeTool: 'point', toolDraft: null, geometryDrag: null,
    dimensionDraft: null, selectedKeys: [], hoveredTarget: null,
    document: {...document, entities: getDocumentEntities(document)
      .filter(e => !excluded.has(getEntityId(e)))}};
  const target = findNearestTarget(snapping, worldToScreen(state, point));
  const snapped = getTargetWorldSnapPoint(target);
  const intents = getCreationSnapIntents(snapping, target, snapped);
  if (!snapped || !intents.length) return {point, target: null, intents: []};
  return {point: snapped, target, intents};
}

export function pickPatternCenter(state, key, additive = false) {
  if (state.disposed || state.patternEditing) return false;
  const entity = getDocumentEntities(state.document).find(e => getEntityId(e) === key);
  if (!entity || getEntityKind(entity) !== 'point' || entity.isLocked) return false;
  const target = createEntityTarget(entity);
  if (!target) return false;
  if (isDimensionTool(state)) {
    const point = getEntityPoints(entity)[0];
    if (!point) return false;
    handleDimensionToolClick(state, worldToScreen(state, point), {}, target);
  } else {
    if (!additive && !getConstraintTool(state)) clearSelectedTargets(state);
    applyDirectSelectionClick(state, key);
    notifySelectionChanged(state);
  }
  updateDebugAttributes(state);
  draw(state);
  focusCanvas(state.canvas);
  return true;
}

function drawPatternViewportControls(state, size) {
  const widget = state.canvas.parentElement?.querySelector?.('.pattern-viewport-controls');
  state.patternControlsVisible = Boolean(widget);
  if (state.patternHandleBinding?.widget !== widget
    || state.patternHandleBinding?.id !== widget?.dataset.patternId) {
    state.patternHandleBinding?.dispose();
    state.patternHandleBinding = null;
    state.patternCenterPreview = null;
    if (widget) {
      const local = createRadialCenterPreview({
        getDocument: () => state.cornerPreview?.document || state.document,
        requestFrame: callback => window.requestAnimationFrame(callback),
        cancelFrame: token => window.cancelAnimationFrame(token),
        render: (point, document) => {
          state.patternCenterPreview = point;
          state.patternCenterDocument = document;
          state.canvas.dataset.patternCenterLocalPreview = document ? 'true' : 'false';
          if (point && !state.disposed) draw(state);
        }
      });
      state.patternLocalPreview = local;
      const dispose = bindPatternCenterHandle(widget, {
        select: additive => invokeDotNet(state, 'OnPatternCenterPicked', widget.dataset.patternId, additive),
        toWorld: event => {
          const rect = state.canvas.getBoundingClientRect();
          return screenToWorld(state, {x: event.clientX - rect.left, y: event.clientY - rect.top});
        },
        resolveSnap: point => {
          let members;
          try { members = JSON.parse(widget.dataset.memberIds || '[]'); }
          catch { return {point, intents: []}; }
          if (!Array.isArray(members)) return {point, intents: []};
          const snap = resolvePatternCenterSnap(state, point, [...members, widget.dataset.centerPointId]);
          state.patternCenterSnap = snap.target ? snap : null;
          return {point: snap.point, intents: state.automaticSnapConstraints === false ? [] : snap.intents};
        },
        clearSnap: () => { state.patternCenterSnap = null; },
        send: value => state.disposed ? Promise.resolve() : state.dotnetRef.invokeMethodAsync(
          'OnPatternCenterChanged', value.id, value.x, value.y, value.phase, value.creationSnaps || null),
        beginLocal: (id, center) => local.begin(id, center),
        finishLocal: point => local.finish(point),
        resetLocal: () => local.reset(),
        localBusy: () => local.busy,
        preview: point => { if (point) local.move(point); },
        onError: error => {
          if (!state.disposed) draw(state);
          console.error('Pattern center preview failed', error);
        }
      });
      state.patternHandleBinding = {widget, id: widget.dataset.patternId, dispose};
    }
  }
  if (!widget) return;
  const data = {...widget.dataset};
  if (state.patternCenterPreview) {
    data.centerX = state.patternCenterPreview.x;
    data.centerY = state.patternCenterPreview.y;
  }
  const guides = patternViewportGuides(data), anchors = patternViewportAnchors(data);
  if (!guides.length) { widget.style.visibility = 'hidden'; return; }
  const rect = state.canvas.getBoundingClientRect();
  const obstacles = getCanvasControlBounds(state);
  for (const input of state.persistentDimensionInputs?.values() || []) {
    const r = input.getBoundingClientRect();
    if (r.width && r.height) obstacles.push({ x: r.left - rect.left, y: r.top - rect.top, width: r.width, height: r.height });
  }
  widget.style.visibility = 'visible';
  if (!widget.dataset.enterBound) {
    widget.dataset.enterBound = 'true';
    widget.addEventListener('keydown', event => {
      if (event.key === 'Enter' && event.target.tagName === 'INPUT' && event.target.type !== 'checkbox') {
        event.preventDefault();
        event.target.blur();
      }
    });
  }
  const ctx = state.context;
  ctx.save();
  ctx.strokeStyle = canvasInk(state, '#66d9ff', '#005a75');
  ctx.lineWidth = 1;
  ctx.setLineDash([4, 4]);
  for (const guide of guides) {
    const start = worldToScreen(state, guide.start), end = worldToScreen(state, guide.end);
    ctx.beginPath(); ctx.moveTo(start.x, start.y); ctx.lineTo(end.x, end.y); ctx.stroke();
    if (data.patternKind === 'Radial') ctx.strokeRect(end.x - 3, end.y - 3, 6, 6);
    else {
      const length = Math.hypot(end.x - start.x, end.y - start.y);
      if (length > 1) {
        const ux = (end.x - start.x) / length, uy = (end.y - start.y) / length;
        ctx.save(); ctx.setLineDash([]);
        ctx.beginPath(); ctx.moveTo(end.x - 8 * ux + 4 * uy, end.y - 8 * uy - 4 * ux);
        ctx.lineTo(end.x, end.y); ctx.lineTo(end.x - 8 * ux - 4 * uy, end.y - 8 * uy + 4 * ux); ctx.stroke();
        ctx.restore();
      }
    }
  }
  if (data.patternKind === 'Radial') {
    const center = worldToScreen(state, guides[0].start), seed = worldToScreen(state, guides[0].end);
    const radius = Math.hypot(seed.x - center.x, seed.y - center.y) * .65;
    const start = Math.atan2(seed.y - center.y, seed.x - center.x), step = Number(data.step) * Math.PI / 180;
    if (radius > 1) {
      ctx.beginPath(); ctx.arc(center.x, center.y, radius, start, start - step, step > 0); ctx.stroke();
    }
  }
  const handle = widget.querySelector('[data-pattern-center-handle]');
  if (handle && anchors.center) {
    const center = worldToScreen(state, anchors.center);
    const width = handle.offsetWidth, height = handle.offsetHeight;
    const box = {x: center.x - width / 2, y: center.y - height / 2, width, height};
    handle.style.left = `${box.x}px`; handle.style.top = `${box.y}px`;
    handle.style.visibility = box.x < 0 || box.y < 0 || box.x + width > size.width || box.y + height > size.height ? 'hidden' : 'visible';
    obstacles.push(box);
  }
  state.patternCardLayout ??= createPatternCardLayout(state.canvas);
  state.patternCardLayout.place(widget, size, obstacles);
  for (const group of widget.querySelectorAll('[data-pattern-anchor]')) {
    if (group === handle) continue;
    const world = anchors[group.dataset.patternAnchor];
    if (!world) { group.style.visibility = 'hidden'; continue; }
    const anchor = worldToScreen(state, world);
    const box = positionSnapCue(anchor, size, group.offsetWidth, group.offsetHeight, obstacles);
    if (!box) { group.style.visibility = 'hidden'; continue; }
    group.style.left = `${box.x}px`; group.style.top = `${box.y}px`;
    group.style.visibility = 'visible';
    obstacles.push(box);
    ctx.beginPath(); ctx.moveTo(anchor.x, anchor.y);
    ctx.lineTo(Math.max(box.x, Math.min(anchor.x, box.x + box.width)), Math.max(box.y, Math.min(anchor.y, box.y + box.height)));
    ctx.stroke();
  }
  ctx.restore();
}

export function positionSnapCue(anchor, size, width, height, obstacles = []) {
  const margin = 8, gap = 22;
  if (width > size.width - margin * 2 || height > size.height - margin * 2) return null;
  const candidates = [
    { x: anchor.x + gap, y: anchor.y - height - gap },
    { x: anchor.x + gap, y: anchor.y + gap },
    { x: anchor.x - width - gap, y: anchor.y - height - gap },
    { x: anchor.x - width - gap, y: anchor.y + gap }
  ].map(p => ({ x: Math.max(margin, Math.min(p.x, size.width - width - margin)),
    y: Math.max(margin, Math.min(p.y, size.height - height - margin)), width, height }));
  const overlaps = (a, b) => a.x < b.x + b.width && a.x + a.width > b.x
    && a.y < b.y + b.height && a.y + a.height > b.y;
  const clear = candidate => !obstacles.some(obstacle => overlaps(candidate, obstacle));
  const preferred = candidates.find(clear);
  if (preferred) return preferred;
  // A free placement can be slid to a canvas or obstruction boundary.
  const xs = [...new Set([margin, size.width - width - margin, ...candidates.map(p => p.x),
    ...obstacles.flatMap(r => [r.x - width - margin, r.x + r.width + margin])])];
  const ys = [...new Set([margin, size.height - height - margin, ...candidates.map(p => p.y),
    ...obstacles.flatMap(r => [r.y - height - margin, r.y + r.height + margin])])];
  let best = null, distance = Infinity;
  for (const x of xs) for (const y of ys) {
    if (x < margin || y < margin || x + width > size.width - margin || y + height > size.height - margin) continue;
    const candidate = { x, y, width, height };
    const d = Math.hypot(x + width / 2 - anchor.x, y + height / 2 - anchor.y);
    if (d < distance && clear(candidate)) { best = candidate; distance = d; }
  }
  return best;
}

export function drawSnapCue(state) {
  const cue = getCurrentSnapCue(state);
  const text = cue?.text || "";
  if (state.canvas.dataset.snapCue !== text) {
    state.canvas.dataset.snapCue = text;
    if (text) state.canvas.setAttribute?.("aria-description", text);
    else state.canvas.removeAttribute?.("aria-description");
  }
  delete state.canvas.dataset.snapCueBox;
  // Keep accessible snap descriptions; markers/guides are drawn separately.
}

export function openCleanupReview(dialog, source) {
  return createCleanupReview(dialog, source, drawEntity, getFitViewForDocument);
}

function drawEntity(state, entity, style) {
  const { context } = state;

  context.save();
  context.strokeStyle = style.strokeStyle;
  context.lineWidth = style.lineWidth;
  context.lineCap = "round";
  context.lineJoin = "round";
  context.setLineDash(style.lineDash || []);
  if (style.glow) {
    context.shadowColor = "rgba(125, 211, 252, 0.55)";
    context.shadowBlur = 9;
  }

  if (getEntityKind(entity) === "point") {
    const point = getPointEntityLocation(entity);
    if (point) {
      drawPointTarget(state, point, style);
    }

    context.restore();
    return;
  }

  if (getEntityKind(entity) === "polygon") {
    drawPolygonControlCircle(state, entity, style);
  }

  const hasPath = buildEntityPath(state, entity);
  if (hasPath) {
    context.stroke();
  }

  context.restore();
}

export function getEntityRenderLineDash(entity, fallbackDash = []) {
  if (entity?.isConstruction) {
    return [8, 9];
  }
  const lineTypeName = getEntityLineTypeName(entity);
  if (!lineTypeName) {
    return fallbackDash;
  }

  const normalized = lineTypeName
    .trim()
    .replaceAll("_", "")
    .replaceAll("-", "")
    .toUpperCase();
  if (!normalized
    || normalized === "CONTINUOUS"
    || normalized === "BYLAYER"
    || normalized === "BYBLOCK") {
    return fallbackDash;
  }

  if (normalized.includes("PHANTOM")) {
    return [18, 5, 4, 5, 4, 5];
  }

  if (normalized.includes("CENTER")) {
    return [16, 4, 4, 4];
  }

  if (normalized.includes("DASHDOT")) {
    return [10, 4, 2, 4];
  }

  if (normalized.includes("BORDER")) {
    return [10, 4, 10, 4, 2, 4];
  }

  if (normalized.includes("HIDDEN")) {
    return [6, 4];
  }

  if (normalized.includes("DASH")) {
    return [9, 5];
  }

  return fallbackDash;
}

function drawPolygonControlCircle(state, entity, style) {
  const points = getPolygonControlCircleWorldPoints(entity);
  if (points.length < 2) {
    return;
  }

  const { context } = state;
  context.save();
  context.strokeStyle = style.strokeStyle;
  context.globalAlpha = style.glow ? 0.82 : 0.46;
  context.lineWidth = Math.max(1, (style.lineWidth || 1.5) * 0.8);
  context.setLineDash([7, 5]);
  drawWorldPolyline(state, points);
  context.restore();
}

function drawOriginAxes(state, size) {
  const { context } = state;
  const origin = worldToScreen(state, { x: 0, y: 0 });

  context.save();
  context.lineWidth = 1.25;
  context.setLineDash([4, 5]);

  context.strokeStyle = "#ef4444";
  context.beginPath();
  context.moveTo(0, origin.y);
  context.lineTo(size.width, origin.y);
  context.stroke();

  context.strokeStyle = "#22c55e";
  context.beginPath();
  context.moveTo(origin.x, 0);
  context.lineTo(origin.x, size.height);
  context.stroke();

  context.setLineDash([]);
  context.strokeStyle = "#e5e7eb";
  context.fillStyle = "#0f172a";
  context.lineWidth = 1.5;
  context.beginPath();
  context.arc(origin.x, origin.y, 4, 0, Math.PI * 2);
  context.fill();
  context.stroke();
  context.restore();
}

function drawGrainDirection(state, size) {
  const direction = normalizeGrainDirection(state.grainDirection);
  const angleDegrees = direction === "globaly"
    ? 90
    : direction === "globalx"
      ? 0
      : normalizeOptionalDegrees(state.grainAngleDegrees);
  if (angleDegrees === null) {
    return;
  }

  const { context } = state;
  const origin = { x: 20, y: size.height - 28 };
  const length = 58;
  const screenAngle = degreesToRadians(-angleDegrees);
  const end = {
    x: origin.x + Math.cos(screenAngle) * length,
    y: origin.y + Math.sin(screenAngle) * length
  };
  const label = direction === "globaly"
    ? "GRAIN Y"
    : direction === "globalx"
      ? "GRAIN X"
      : `GRAIN V ${formatDimensionValue(angleDegrees)} deg`;

  context.save();
  context.lineWidth = 2.5;
  context.strokeStyle = "#facc15";
  context.fillStyle = "#facc15";
  context.setLineDash([]);
  context.beginPath();
  context.moveTo(origin.x, origin.y);
  context.lineTo(end.x, end.y);
  context.stroke();

  const arrowAngle = Math.atan2(end.y - origin.y, end.x - origin.x);
  drawArrowHead(context, end, arrowAngle, 9);

  context.font = "600 12px Segoe UI, system-ui, sans-serif";
  context.textBaseline = "middle";
  const labelX = 20;
  const labelY = Math.max(18, size.height - 64);
  const metrics = context.measureText(label);
  context.fillStyle = "rgba(15, 23, 42, 0.82)";
  context.strokeStyle = "rgba(250, 204, 21, 0.65)";
  context.lineWidth = 1;
  context.fillRect(labelX - 6, labelY - 11, metrics.width + 12, 22);
  context.strokeRect(labelX - 6, labelY - 11, metrics.width + 12, 22);
  context.fillStyle = "#facc15";
  context.fillText(label, labelX, labelY);
  context.restore();
}

function drawArrowHead(context, point, angle, size) {
  const wingAngle = Math.PI / 12;
  context.beginPath();
  context.moveTo(point.x, point.y);
  context.lineTo(
    point.x - size * Math.cos(angle - wingAngle),
    point.y - size * Math.sin(angle - wingAngle));
  context.lineTo(
    point.x - size * Math.cos(angle + wingAngle),
    point.y - size * Math.sin(angle + wingAngle));
  context.closePath();
  context.fill();
}

function drawScreenLine(context, start, end) {
  context.beginPath();
  context.moveTo(start.x, start.y);
  context.lineTo(end.x, end.y);
  context.stroke();
}

function drawArrowhead(context, point, toward, size = 9) {
  drawArrowHead(context, point, Math.atan2(toward.y - point.y, toward.x - point.x), size);
}

function drawTarget(state, target, style) {
  if (!isDynamicTargetCurrentToPointer(state, target)) {
    return;
  }

  const { context } = state;

  if (target.kind === "point") {
    drawPointTarget(state, target.point, style, getPointTargetMarker(target));
    return;
  }

  if (target.kind === "entity" && getEntityKind(target.entity) === "point") {
    const point = target.snapPoint || getPointEntityLocation(target.entity);
    if (point) {
      drawPointTarget(state, point, style);
    }

    return;
  }

  if (target.kind === "dimension") {
    drawDimensionTarget(state, target.dimension, style);
    return;
  }

  context.save();
  context.strokeStyle = style.strokeStyle;
  context.lineWidth = style.lineWidth;
  context.lineCap = "round";
  context.lineJoin = "round";
  context.setLineDash(style.lineDash || []);

  const hasPath = target.kind === "segment"
    ? buildPolylineSegmentPath(state, target.entity, target.segmentIndex)
    : buildEntityPath(state, target.entity);
  if (hasPath) {
    context.stroke();
  }

  context.restore();

  if (getSketchCreationTool(state) && target.snapPoint) {
    drawPointTarget(state, target.snapPoint, {
      strokeStyle: style.strokeStyle,
      lineWidth: 2
    });
  }
}

function isDimensionTargetBeingEdited(state, target) {
  if (!target || target.kind !== "dimension" || !target.dimensionId || !state.persistentDimensionInputs) {
    return false;
  }

  const input = state.persistentDimensionInputs.get(target.dimensionId);
  return Boolean(input && input.dataset.dimensionEditing === "true");
}

function drawAcquiredSnapPoints(state) {
  pruneExpiredAcquiredSnapPoints(state);
  if (!getSketchCreationTool(state) || state.acquiredSnapPoints.length === 0) {
    return;
  }

  const { context } = state;
  context.save();
  context.strokeStyle = "#67e8f9";
  context.fillStyle = "#0f172a";
  context.lineWidth = 1.25;
  context.setLineDash([]);

  for (const acquired of state.acquiredSnapPoints) {
    const point = worldToScreen(state, acquired.point);
    context.beginPath();
    context.rect(point.x - 3, point.y - 3, 6, 6);
    context.fill();
    context.stroke();
  }

  context.restore();
}

function getInteractionTimestamp() {
  return typeof performance !== "undefined" && typeof performance.now === "function"
    ? performance.now()
    : Date.now();
}

export function pruneExpiredAcquiredSnapPoints(state, now = getInteractionTimestamp()) {
  if (!state || !Array.isArray(state.acquiredSnapPoints)) {
    return false;
  }

  let changed = false;
  const retained = [];
  for (const acquired of state.acquiredSnapPoints) {
    if (!acquired) {
      changed = true;
      continue;
    }

    if (!Number.isFinite(acquired.acquiredAt)) {
      acquired.acquiredAt = now;
      retained.push(acquired);
      continue;
    }

    if (now - acquired.acquiredAt <= ACQUIRED_SNAP_POINT_TTL_MS) {
      retained.push(acquired);
    } else {
      changed = true;
    }
  }

  if (changed) {
    state.acquiredSnapPoints = retained;
  }

  return changed;
}

function drawInferenceGuides(state, size) {
  const guides = state.hoveredTarget
    && isDynamicTargetCurrentToPointer(state, state.hoveredTarget)
    && Array.isArray(state.hoveredTarget.guides)
    ? state.hoveredTarget.guides
    : [];
  if (guides.length === 0) {
    return;
  }

  const { context } = state;
  context.save();
  context.strokeStyle = "#67e8f9";
  context.lineWidth = 1;
  context.setLineDash([4, 4]);

  for (const guide of guides) {
    if (!isInferenceGuideWithinScreenDistance(state, guide, state.hoveredTarget.point)) {
      continue;
    }

    const point = worldToScreen(state, guide.point);
    context.beginPath();
    if (guide.orientation === "segment" && guide.start) {
      const start = worldToScreen(state, guide.start);
      context.moveTo(start.x, start.y);
      context.lineTo(point.x, point.y);
    } else if (guide.orientation === "vertical") {
      context.moveTo(point.x, 0);
      context.lineTo(point.x, size.height);
    } else {
      context.moveTo(0, point.y);
      context.lineTo(size.width, point.y);
    }

    context.stroke();
  }

  context.restore();
}

export function isInferenceGuideWithinScreenDistance(state, guide, targetPoint, maxDistance = MAX_INFERENCE_GUIDE_SCREEN_DISTANCE) {
  if (!state || !guide || !targetPoint || !Number.isFinite(maxDistance)) {
    return false;
  }

  if (guide.orientation === "segment" && guide.start && guide.point) {
    return isWorldPointWithinScreenDistance(state, guide.start, targetPoint, maxDistance)
      && isWorldPointWithinScreenDistance(state, guide.point, targetPoint, maxDistance);
  }

  return guide.point
    ? isWorldPointWithinScreenDistance(state, guide.point, targetPoint, maxDistance)
    : true;
}

function isWorldPointWithinScreenDistance(state, first, second, maxDistance = MAX_INFERENCE_GUIDE_SCREEN_DISTANCE) {
  if (!first || !second) {
    return false;
  }

  return distanceBetweenScreenPoints(worldToScreen(state, first), worldToScreen(state, second)) <= maxDistance;
}

function drawPointTarget(state, point, style, marker = "point") {
  const { context } = state;
  const screenPoint = worldToScreen(state, point);

  context.save();
  context.strokeStyle = "#0f172a";
  context.fillStyle = style.strokeStyle;
  context.lineWidth = 1;
  context.setLineDash([]);
  if (style.glow) {
    context.shadowColor = "rgba(125, 211, 252, 0.55)";
    context.shadowBlur = 8;
  }
  if (marker === "midpoint") {
    drawMidpointTargetPath(context, screenPoint);
  } else if (marker === "tangent") {
    drawTangentTargetPath(context, screenPoint);
  } else {
    context.beginPath();
    context.arc(screenPoint.x, screenPoint.y, 3.5, 0, Math.PI * 2);
  }

  context.fill();
  context.stroke();
  context.restore();
}

function drawMidpointTargetPath(context, screenPoint) {
  const size = 5.6;
  context.beginPath();
  context.moveTo(screenPoint.x, screenPoint.y - size);
  context.lineTo(screenPoint.x + size, screenPoint.y + size * 0.72);
  context.lineTo(screenPoint.x - size, screenPoint.y + size * 0.72);
  context.closePath();
}

function drawTangentTargetPath(context, screenPoint) {
  context.beginPath();
  context.arc(screenPoint.x, screenPoint.y, 4.2, 0, Math.PI * 2);
  context.moveTo(screenPoint.x - 5.2, screenPoint.y + 5.2);
  context.lineTo(screenPoint.x + 5.2, screenPoint.y - 5.2);
}

function drawSelectionBox(state) {
  const { context, selectionBox } = state;
  if (!selectionBox) {
    return;
  }

  const rect = normalizeScreenRect(selectionBox.start, selectionBox.end);
  const isCrossing = isCrossingSelection(selectionBox);
  const isDeselect = selectionBox.operation === "deselect";
  const strokeStyle = isDeselect ? "#f97316" : isCrossing ? "#22c55e" : "#38bdf8";
  const fillStyle = isDeselect
    ? "rgba(249, 115, 22, 0.14)"
    : isCrossing
      ? "rgba(34, 197, 94, 0.14)"
      : "rgba(56, 189, 248, 0.14)";

  context.save();
  context.strokeStyle = strokeStyle;
  context.fillStyle = fillStyle;
  context.lineWidth = 1.5;
  context.setLineDash(isCrossing ? [6, 4] : []);
  context.fillRect(rect.minX, rect.minY, rect.maxX - rect.minX, rect.maxY - rect.minY);
  context.strokeRect(rect.minX, rect.minY, rect.maxX - rect.minX, rect.maxY - rect.minY);
  context.restore();
}

function drawPowerTrimDrag(state) {
  const { context, powerTrimDrag } = state;
  if (!powerTrimDrag || powerTrimDrag.points.length < 2) {
    return;
  }

  context.save();
  context.strokeStyle = "#f59e0b";
  context.lineWidth = 2.25;
  context.lineCap = "round";
  context.lineJoin = "round";
  context.setLineDash([7, 4]);
  context.beginPath();
  context.moveTo(powerTrimDrag.points[0].x, powerTrimDrag.points[0].y);
  for (let index = 1; index < powerTrimDrag.points.length; index += 1) {
    context.lineTo(powerTrimDrag.points[index].x, powerTrimDrag.points[index].y);
  }
  context.stroke();
  context.restore();
}

function drawPowerTrimExtendIndicator(state, target, screenPoint) {
  if (!target || !target.snapPoint || !screenPoint) {
    return;
  }

  const { context } = state;
  const entityKind = getEntityKind(target.entity);
  const drawCursorConnector = entityKind === "line" || entityKind === "polyline" || entityKind === "polygon";
  const endpoint = worldToScreen(state, target.snapPoint);
  context.save();
  context.strokeStyle = "#22d3ee";
  context.fillStyle = "rgba(34, 211, 238, 0.16)";
  context.lineWidth = 2;
  context.lineCap = "round";
  if (drawCursorConnector) {
    context.setLineDash([5, 4]);
    context.beginPath();
    context.moveTo(endpoint.x, endpoint.y);
    context.lineTo(screenPoint.x, screenPoint.y);
    context.stroke();
  }

  context.setLineDash([]);
  const markerPoint = drawCursorConnector ? screenPoint : endpoint;
  context.beginPath();
  context.arc(markerPoint.x, markerPoint.y, 5, 0, Math.Tau);
  context.fill();
  context.stroke();
  context.restore();
}

function drawToolPreview(state) {
  const tool = getSketchCreationTool(state);
  const modifyTool = getModifyTool(state);
  if (tool && isAddSplinePointSketchTool(tool)) {
    return drawModifyToolPreview(state, "addsplinepoint");
  }

  if (!tool && modifyTool) {
    return drawModifyToolPreview(state, modifyTool);
  }

  if (!tool || !state.toolDraft || state.toolDraft.points.length === 0
    || (!state.toolDraft.previewPoint && !(tool === 'slot' && state.toolDraft.centerlineReferenceKey))) {
    return [];
  }

  const points = state.toolDraft.points;
  const first = points[0];
  const second = points.length > 1 ? points[1] : state.toolDraft.previewPoint;
  const third = state.toolDraft.previewPoint || first;
  const { context } = state;
  const dimensions = [];
  const suppressChainDimensions = shouldSuppressSketchChainPreviewDimensions(state);

  context.save();
  context.strokeStyle = state.constructionMode ? "#67e8f9" : "#facc15";
  context.fillStyle = state.constructionMode ? "#67e8f9" : "#facc15";
  context.lineWidth = 1.5;
  context.setLineDash(getEntityRenderLineDash({ isConstruction: state.constructionMode }, [6, 4]));

  if (tool === "line") {
    const start = worldToScreen(state, first);
    const end = worldToScreen(state, second);
    context.beginPath();
    context.moveTo(start.x, start.y);
    context.lineTo(end.x, end.y);
    context.stroke();
    if (!suppressChainDimensions) {
      addLinearPreviewDimension(dimensions, state, "length", "Length", first, second);
    }
  } else if (tool === "midpointline") {
    const mirrored = mirrorPoint(first, second);
    const start = worldToScreen(state, mirrored);
    const end = worldToScreen(state, second);
    context.beginPath();
    context.moveTo(start.x, start.y);
    context.lineTo(end.x, end.y);
    context.stroke();
    addLinearPreviewDimension(dimensions, state, "length", "Length", mirrored, second);
  } else if (tool === "twopointrectangle") {
    const a = worldToScreen(state, first);
    const b = worldToScreen(state, second);
    const rect = normalizeScreenRect(a, b);
    context.strokeRect(rect.minX, rect.minY, rect.maxX - rect.minX, rect.maxY - rect.minY);
    addRectanglePreviewDimensions(dimensions, state, first, second);
  } else if (tool === "centerrectangle") {
    const corners = getCenterRectangleCorners(first, second);
    drawWorldPolyline(state, corners.concat(corners[0]));
    addRectanglePreviewDimensions(dimensions, state, corners[0], corners[2]);
  } else if (tool === "alignedrectangle") {
    if (points.length === 1) {
      const start = worldToScreen(state, first);
      const end = worldToScreen(state, second);
      context.beginPath();
      context.moveTo(start.x, start.y);
      context.lineTo(end.x, end.y);
      context.stroke();
      if (!suppressChainDimensions) {
        addLinearPreviewDimension(dimensions, state, "length", "Length", first, second);
      }
    } else {
      const corners = getAlignedRectangleCorners(first, second, third);
      drawWorldPolyline(state, corners.concat(corners[0]));
      addLinearPreviewDimension(dimensions, state, "length", "Length", first, second);
      addAlignedRectangleDepthDimension(dimensions, state, corners);
    }
  } else if (tool === "centercircle") {
    const center = worldToScreen(state, first);
    const radius = distanceBetweenWorldPoints(first, second) * state.view.scale;
    if (radius > 0) {
      context.beginPath();
      context.arc(center.x, center.y, radius, 0, Math.PI * 2);
      context.stroke();
      dimensions.push(...getCenterCirclePreviewDimensions(state, first, second));
    }
  } else if (tool === "threepointcircle") {
    if (points.length === 1) {
      drawWorldPolyline(state, [first, third]);
    } else {
      const circle = getThreePointCircle(first, second, third);
      if (circle) {
        const center = worldToScreen(state, circle.center);
        const radius = circle.radius * state.view.scale;
        context.beginPath();
        context.arc(center.x, center.y, radius, 0, Math.PI * 2);
        context.stroke();
      }
      drawWorldPolyline(state, [second, third]);
    }
  } else if (tool === "ellipse") {
    if (points.length === 1) {
      const major = getCenteredAxisDiameterPoints(first, second);
      if (major) {
        drawWorldPolyline(state, [major.start, major.end]);
        addLinearPreviewDimension(dimensions, state, "major", "Major diameter", major.start, major.end);
      }
    } else {
      const ellipse = getEllipseFromPoints(first, second, third);
      if (ellipse) {
        drawWorldPolyline(state, getEllipseWorldPoints(ellipse));
        addEllipsePreviewDimensions(dimensions, state, ellipse);
      }
    }
  } else if (tool === "threepointarc") {
    if (points.length === 1) {
      drawWorldPolyline(state, [first, third]);
    } else {
      const arc = getThreePointArc(first, second, third);
      if (arc) {
        drawWorldArcPreview(state, arc);
        dimensions.push(...getThreePointArcPreviewDimensions(state, first, second, third));
      } else {
        drawWorldPolyline(state, [second, third]);
      }
    }
  } else if (tool === "tangentarc") {
    if (points.length === 1) {
      drawWorldPolyline(state, [first, third]);
    } else {
      const arc = getTangentArc(first, second, third);
      if (arc) {
        drawWorldArcPreview(state, arc);
        if (!suppressChainDimensions) {
          addRadiusPreviewDimension(dimensions, state, arc.center, first);
        }
      } else {
        drawWorldPolyline(state, getTangentArcFallbackPreviewPoints(first, second, third));
      }
    }
  } else if (tool === "centerpointarc") {
    if (points.length === 1) {
      drawWorldPolyline(state, [first, second]);
      addRadiusPreviewDimension(dimensions, state, first, second);
    } else {
      const arc = getCenterPointArc(first, second, third);
      if (arc) {
        drawWorldArcPreview(state, arc);
        addCenterPointArcSweepPreviewDimension(dimensions, state, first, second, third);
      }
    }
  } else if (tool === "ellipticalarc") {
    if (points.length === 1) {
      drawWorldPolyline(state, [first, second]);
      addLinearPreviewDimension(dimensions, state, "major", "Major", first, second);
    } else if (points.length === 2) {
      const ellipse = getEllipseFromPoints(first, second, third);
      if (ellipse) {
        drawWorldPolyline(state, getEllipseWorldPoints(ellipse));
        addEllipsePreviewDimensions(dimensions, state, ellipse);
      }
    } else {
      const ellipse = getEllipseFromPoints(first, second, points[2], third);
      if (ellipse) {
        drawWorldPolyline(state, getEllipseWorldPoints(ellipse));
        addEllipsePreviewDimensions(dimensions, state, ellipse);
      }
    }
  } else if (tool === "conic") {
    if (points.length === 1) {
      drawWorldPolyline(state, [first, third]);
    } else {
      drawWorldPolyline(state, getQuadraticBezierWorldPoints(first, second, third));
      drawWorldPolyline(state, [first, second, third]);
    }
  } else if (tool === "inscribedpolygon" || tool === "circumscribedpolygon") {
    drawWorldPolyline(state, getPolygonGuideCircleWorldPoints(first, second));
    const polygonPoints = getPolygonWorldPoints(first, second, tool === "circumscribedpolygon", getPolygonSideCount(state));
    drawWorldPolyline(state, polygonPoints.concat(polygonPoints[0]));
    addPolygonPreviewDimension(dimensions, state, first, second, tool === "circumscribedpolygon");
  } else if (tool === "spline") {
    const draftPoints = points.concat(third).slice(0, getSketchToolPointCount(tool));
    if (draftPoints.length < 3) {
      drawWorldPolyline(state, draftPoints);
    } else {
      drawWorldPolyline(state, getSplineFitWorldPoints(draftPoints));
      drawWorldPolyline(state, draftPoints);
      drawSplineTangentHandles(state, draftPoints);
    }
  } else if (tool === "bezier" || tool === "splinecontrolpoint") {
    const draftPoints = points.concat(third).slice(0, getSketchToolPointCount(tool));
    if (draftPoints.length < 3) {
      drawWorldPolyline(state, draftPoints);
    } else {
      drawWorldPolyline(state, getCubicBezierWorldPoints(draftPoints));
      drawWorldPolyline(state, draftPoints);
    }
  } else if (tool === "slot") {
    if (state.toolDraft.centerlineReferenceKey) {
      const slot = lineSlotPreview(first, second, third);
      if (slot) {
        drawWorldPolyline(state, slot.points.concat(slot.points[0]));
        addLinearPreviewDimension(dimensions, state, 'width', 'Width', slot.widthStart, slot.widthEnd);
      } else {
        const middle = worldToScreen(state, {x: first.x / 2 + second.x / 2, y: first.y / 2 + second.y / 2});
        dimensions.push({key: 'width', label: 'Width', value: 0, point: {x: middle.x, y: middle.y - 24}});
      }
    } else if (points.length === 1) {
      drawWorldPolyline(state, [first, second]);
      addLinearPreviewDimension(dimensions, state, "length", "Length", first, second);
    } else {
      const slot = getSlotPreviewGeometry(first, second, third);
      if (slot) {
        drawWorldPolyline(state, slot.points.concat(slot.points[0]));
        addLinearPreviewDimension(dimensions, state, "length", "Length", first, second);
        addRadiusPreviewDimension(dimensions, state, first, slot.radiusPoint);
      }
    }
  }

  context.setLineDash([]);
  for (const point of getSketchToolPreviewMarkerPoints(tool, points)) {
    const marker = worldToScreen(state, point);
    context.beginPath();
    context.arc(marker.x, marker.y, 3.5, 0, Math.PI * 2);
    context.fill();
  }
  context.restore();
  return dimensions;
}

export function getSketchToolPreviewMarkerPoints(tool, points) {
  if (!Array.isArray(points)) {
    return [];
  }

  if (normalizeToolName(tool) === "tangentarc" && points.length > 1) {
    return [copyPoint(points[0])];
  }

  return points.map(copyPoint);
}

export function getTangentArcFallbackPreviewPoints(first, tangentPoint, end) {
  if (!first
    || !end
    || distanceBetweenWorldPoints(first, end) <= WORLD_GEOMETRY_TOLERANCE) {
    return [];
  }

  return [copyPoint(first), copyPoint(end)];
}

function getTargetSelectionLineDash(target, fallback = []) {
  return target && target.entity && target.entity.isConstruction
    ? getEntityRenderLineDash(target.entity)
    : fallback;
}

function drawModifyToolPreview(state, tool) {
  if (!tool || !state.toolDraft) {
    return [];
  }

  const points = state.toolDraft.previewPoint
    ? state.toolDraft.points.concat(state.toolDraft.previewPoint)
    : state.toolDraft.points;
  const { context } = state;
  const dimensions = [];

  context.save();
  context.strokeStyle = "#facc15";
  context.fillStyle = "#facc15";
  context.lineWidth = 1.5;
  context.setLineDash([6, 4]);

  if (points.length === 0 && tool !== "offset") {
    context.restore();
    return [];
  }

  if (tool === "translate" || tool === "linearpattern" || tool === "mirror") {
    drawWorldPolyline(state, points.slice(0, 2));
  } else if (tool === "rotate" || tool === "scale" || tool === "circularpattern") {
    const center = points[0];
    if (points.length >= 2) {
      drawWorldPolyline(state, [center, points[1]]);
    }
    if (points.length >= 3) {
      drawWorldPolyline(state, [center, points[2]]);
      const centerScreen = worldToScreen(state, center);
      const radius = distanceBetweenWorldPoints(center, points[1]) * state.view.scale;
      if (radius > 0) {
        context.beginPath();
        context.arc(centerScreen.x, centerScreen.y, radius, 0, Math.PI * 2);
        context.stroke();
      }
    }
    if (tool === "rotate" && points.length >= 2) {
      addRotatePreviewDimension(dimensions, state, points[0], points[1], points.length >= 3 ? points[2] : null);
    }
  } else if (tool === "offset") {
    drawOffsetModifyPreview(state, state.toolDraft.previewPoint || points[0], dimensions);
  }

  for (const point of points) {
    const marker = worldToScreen(state, point);
    context.beginPath();
    context.arc(marker.x, marker.y, 3.5, 0, Math.PI * 2);
    context.fill();
  }

  context.restore();
  return dimensions;
}

function drawOffsetModifyPreview(state, throughPoint, dimensions) {
  if (!throughPoint) {
    return;
  }

  const preview = getOffsetPreviewGeometry(state, throughPoint);
  for (const points of preview.offsetPointSets) {
    drawWorldPolyline(state, points);
  }

  const marker = worldToScreen(state, throughPoint);
  state.context.beginPath();
  state.context.arc(marker.x, marker.y, 5, 0, Math.PI * 2);
  state.context.stroke();

  if (preview.dimension) {
    dimensions.push(preview.dimension);
  }
}

export function getOffsetPreviewGeometry(state, throughPoint) {
  const ids = getOffsetPreviewTargets(state).map(t => getEntityId(t.entity)).sort();
  const requestedDistance = state.toolDraft?.dimensionValues?.offset ?? null;
  const key = JSON.stringify([ids, throughPoint.x, throughPoint.y, requestedDistance]);
  const source = state.document;
  const draft = state.toolDraft;
  const selection = JSON.stringify(ids);
  const previous = state.offsetPreviewCache;
  const cached = previous?.source === source && previous.draft === draft && previous.selection === selection
    ? previous : null;
  if (!cached || cached.key !== key) {
    // Serial responses remain useful during motion; only the next request is coalesced.
    if (!state.offsetPreviewPending && state.dotnetRef?.invokeMethodAsync) {
      state.offsetPreviewPending = true;
      const remember = result => {
        if (state.document !== source || state.toolDraft !== draft) return;
        state.offsetPreviewCache = { key, source, draft, selection, requestedDistance,
          throughPoint: { ...throughPoint }, result,
          inputResult: result?.anchor ? result : cached?.inputResult };
      };
      state.dotnetRef.invokeMethodAsync("GetOffsetPreview", ids, throughPoint, requestedDistance).then(result => {
        remember(result);
      }).catch(() => {
        remember(null);
      }).finally(() => {
        state.offsetPreviewPending = false;
        if (!state.disposed) draw(state);
      });
    }
  }
  const result = cached?.requestedDistance === requestedDistance ? cached.result : null;
  const inputResult = cached?.inputResult;
  return {
    offsetPointSets: getDocumentEntities(result?.document).map(entity => {
      const kind = getEntityKind(entity);
      if (kind === "circle") return getCircleWorldPoints(getEntityCenter(entity), getEntityRadius(entity));
      if (kind === "arc") return getArcWorldPoints(entity);
      return getEntityPoints(entity);
    }),
    dimension: inputResult?.anchor ? getOffsetPreviewDimensionDescriptor(state, inputResult.anchor,
      cached.throughPoint, requestedDistance ?? inputResult.distance) : null
  };
}

function getOffsetPreviewTargets(state) {
  if (!state || !state.selectedKeys || state.selectedKeys.size === 0) {
    return [];
  }

  const targets = [];
  const seenEntityIds = new Set();
  for (const key of state.selectedKeys) {
    const target = resolveSelectionTarget(state, key);
    if (!target || !target.entity) {
      continue;
    }

    const entityId = getEntityId(target.entity);
    if (!entityId || seenEntityIds.has(entityId)) {
      continue;
    }

    seenEntityIds.add(entityId);
    targets.push(target);
  }

  return targets;
}



function getOffsetPreviewDimensionDescriptor(state, first, second, value) {
  if (!formatDimensionValue(value)) {
    return null;
  }

  const end = worldToScreen(state, second);
  return {
    key: "offset",
    label: "Offset",
    value,
    point: {
      x: end.x + 30,
      y: end.y + 24
    }
  };
}

function getCircleWorldPoints(center, radius) {
  const points = [];
  for (let index = 0; index <= 48; index += 1) {
    points.push(pointOnCircle(center, radius, index * FULL_CIRCLE_DEGREES / 48));
  }

  return points;
}


function projectPointToWorldSegment(point, start, end) {
  const segment = subtractPoints(end, start);
  const lengthSquared = dotPoints(segment, segment);
  if (lengthSquared <= WORLD_GEOMETRY_TOLERANCE * WORLD_GEOMETRY_TOLERANCE) {
    return null;
  }

  const parameter = clamp(dotPoints(subtractPoints(point, start), segment) / lengthSquared, 0, 1);
  const closest = {
    x: start.x + segment.x * parameter,
    y: start.y + segment.y * parameter
  };
  const length = Math.sqrt(lengthSquared);
  const normal = {
    x: -segment.y / length,
    y: segment.x / length
  };
  const signedDistance = dotPoints(subtractPoints(point, closest), normal);
  return {
    point: closest,
    normal,
    signedDistance,
    distance: Math.abs(signedDistance)
  };
}

function shouldSuppressSketchChainPreviewDimensions(state) {
  if (!state
    || !state.sketchChainContext
    || !state.sketchChainContext.point
    || !state.pointerScreenPoint
    || !state.toolDraft
    || !Array.isArray(state.toolDraft.points)
    || state.toolDraft.points.length === 0
    || !sameOptionalWorldPoint(state.toolDraft.points[0], state.sketchChainContext.point)) {
    return false;
  }

  return distanceBetweenScreenPoints(
    state.pointerScreenPoint,
    worldToScreen(state, state.sketchChainContext.point)) <= SKETCH_CHAIN_DIMENSION_SUPPRESS_TOLERANCE;
}

function drawWorldPolyline(state, points) {
  if (!points || points.length < 2) {
    return;
  }

  const first = worldToScreen(state, points[0]);
  state.context.beginPath();
  state.context.moveTo(first.x, first.y);
  for (let index = 1; index < points.length; index += 1) {
    const point = worldToScreen(state, points[index]);
    state.context.lineTo(point.x, point.y);
  }
  state.context.stroke();
}

function drawSplineTangentHandles(state, fitPoints) {
  drawSplineTangentHandleSet(state, getSplineTangentHandles(fitPoints));
}

function drawPersistentSplineTangentHandles(state, entity) {
  drawPersistentSplineEditPoints(state, entity);
  drawSplineTangentHandleSet(state, getPersistentSplineTangentHandlesForEntity(entity));
}

export function shouldShowPersistentCurveCenter(state, entity) {
  const id = getEntityId(entity);
  const center = getEntityCenter(entity);
  return Boolean(id && ["circle", "arc"].includes(getEntityKind(entity))
    && center && Number.isFinite(center.x) && Number.isFinite(center.y));
}

export function shouldShowPersistentSplineHandles(state, entity) {
  const entityId = getEntityId(entity);
  if (!state || !entityId || getEntityKind(entity) !== "spline" || !state.selectedKeys) {
    return false;
  }

  if (state.selectedKeys.has(entityId)) {
    return true;
  }

  const pointKeyPrefix = `${entityId}${POINT_KEY_SEPARATOR}`;
  for (const selectedKey of state.selectedKeys) {
    if (String(selectedKey).startsWith(pointKeyPrefix)) {
      return true;
    }
  }

  return false;
}

function drawPersistentSplineEditPoints(state, entity) {
  const points = getSplineEditableSnapPoints(entity);
  if (points.length === 0) {
    return;
  }

  const { context } = state;
  context.save();
  context.strokeStyle = "rgba(103, 232, 249, 0.62)";
  context.fillStyle = "rgba(103, 232, 249, 0.24)";
  context.lineWidth = 1;
  for (const item of points) {
    const point = worldToScreen(state, item.point);
    context.beginPath();
    context.arc(point.x, point.y, 3.5, 0, Math.PI * 2);
    context.fill();
    context.stroke();
  }

  context.restore();
}

function drawSplineTangentHandleSet(state, handles) {
  if (handles.length === 0) {
    return;
  }

  const { context } = state;
  context.save();
  context.strokeStyle = "rgba(103, 232, 249, 0.58)";
  context.fillStyle = "rgba(103, 232, 249, 0.86)";
  context.lineWidth = 1;
  context.setLineDash([3, 3]);

  for (const handle of handles) {
    const point = worldToScreen(state, handle.point);
    for (const endpoint of [handle.backward, handle.forward]) {
      if (!endpoint) {
        continue;
      }

      const screenEndpoint = worldToScreen(state, endpoint);
      context.beginPath();
      context.moveTo(point.x, point.y);
      context.lineTo(screenEndpoint.x, screenEndpoint.y);
      context.stroke();
      context.fillRect(screenEndpoint.x - 2, screenEndpoint.y - 2, 4, 4);
    }
  }

  context.restore();
}

function drawWorldArcPreview(state, arc) {
  drawWorldPolyline(state, getArcWorldPoints({
    kind: "arc",
    center: arc.center,
    radius: arc.radius,
    startAngleDegrees: arc.startAngleDegrees,
    endAngleDegrees: arc.endAngleDegrees
  }));
}

function addLinearPreviewDimension(dimensions, state, key, label, first, second) {
  const value = distanceBetweenWorldPoints(first, second);
  if (!formatDimensionValue(value)) {
    return;
  }

  const start = worldToScreen(state, first);
  const end = worldToScreen(state, second);
  const midpointScreen = midpointScreenPoint(start, end);
  const normal = getScreenNormal(start, end);
  dimensions.push({
    key,
    label,
    value,
    point: {
      x: midpointScreen.x + normal.x * 18,
      y: midpointScreen.y + normal.y * 18
    }
  });
}

function addRectanglePreviewDimensions(dimensions, state, first, second) {
  const minX = Math.min(first.x, second.x);
  const maxX = Math.max(first.x, second.x);
  const minY = Math.min(first.y, second.y);
  const maxY = Math.max(first.y, second.y);
  const topLeft = worldToScreen(state, { x: minX, y: maxY });
  const topRight = worldToScreen(state, { x: maxX, y: maxY });
  const bottomLeft = worldToScreen(state, { x: minX, y: minY });
  const width = maxX - minX;
  const height = maxY - minY;

  if (formatDimensionValue(width)) {
    dimensions.push({
      key: "width",
      label: "Width",
      value: width,
      point: {
        x: (topLeft.x + topRight.x) / 2,
        y: topLeft.y - 20
      }
    });
  }

  if (formatDimensionValue(height)) {
    dimensions.push({
      key: "height",
      label: "Height",
      value: height,
      point: {
        x: bottomLeft.x - 28,
        y: (topLeft.y + bottomLeft.y) / 2
      }
    });
  }
}

function addAlignedRectangleDepthDimension(dimensions, state, corners) {
  if (!corners || corners.length < 4) {
    return;
  }

  const value = distanceBetweenWorldPoints(corners[1], corners[2]);
  if (!formatDimensionValue(value)) {
    return;
  }

  const start = worldToScreen(state, corners[1]);
  const end = worldToScreen(state, corners[2]);
  const midpointScreen = midpointScreenPoint(start, end);
  const normal = getScreenNormal(start, end);
  dimensions.push({
    key: "depth",
    label: "Depth",
    value,
    point: {
      x: midpointScreen.x + normal.x * 18,
      y: midpointScreen.y + normal.y * 18
    }
  });
}

export function getCenterCirclePreviewDimensions(state, center, edge) {
  const dimensions = [];
  const opposite = { x: 2 * center.x - edge.x, y: 2 * center.y - edge.y };
  addLinearPreviewDimension(dimensions, state, "diameter", "Diameter", opposite, edge);
  return dimensions;
}

function addRadiusPreviewDimension(dimensions, state, center, edge) {
  const value = distanceBetweenWorldPoints(center, edge);
  if (!formatDimensionValue(value)) {
    return;
  }

  const centerScreen = worldToScreen(state, center);
  const edgeScreen = worldToScreen(state, edge);
  const midpointScreen = midpointScreenPoint(centerScreen, edgeScreen);
  const normal = getScreenNormal(centerScreen, edgeScreen);
  dimensions.push({
    key: "radius",
    label: "Radius",
    value,
    point: {
      x: midpointScreen.x + normal.x * 18,
      y: midpointScreen.y + normal.y * 18
    }
  });
}

function addRotatePreviewDimension(dimensions, state, center, reference, target) {
  const radius = distanceBetweenWorldPoints(center, reference);
  if (radius <= WORLD_GEOMETRY_TOLERANCE) {
    return;
  }

  const value = target ? getSignedAngleDeltaDegrees(center, reference, target) : 0;
  const referenceScreen = worldToScreen(state, reference);
  const targetScreen = worldToScreen(state, target || reference);
  const midpointScreen = midpointScreenPoint(referenceScreen, targetScreen);
  dimensions.push({
    key: "angle",
    label: "Angle",
    value,
    point: {
      x: midpointScreen.x,
      y: midpointScreen.y - 30
    }
  });
}

function addEllipsePreviewDimensions(dimensions, state, ellipse) {
  const major = getEllipseAxisDiameterPoints(ellipse, "major");
  if (major) {
    addLinearPreviewDimension(dimensions, state, "major", "Major diameter", major.start, major.end);
  }

  const minor = getEllipseAxisDiameterPoints(ellipse, "minor");
  if (minor) {
    addLinearPreviewDimension(dimensions, state, "minor", "Minor diameter", minor.start, minor.end);
  }
}

function addPolygonPreviewDimension(dimensions, state, center, radiusPoint, circumscribed) {
  addLinearPreviewDimension(
    dimensions,
    state,
    circumscribed ? "apothem" : "radius",
    circumscribed ? "Apothem" : "Radius",
    center,
    radiusPoint);
  addPolygonSideCountPreviewDimension(dimensions, state, center, radiusPoint);
}

function addPolygonSideCountPreviewDimension(dimensions, state, center, radiusPoint) {
  const sideCount = getPolygonSideCount(state);
  if (!Number.isInteger(sideCount) || sideCount < 3) {
    return;
  }

  const centerScreen = worldToScreen(state, center);
  const edgeScreen = worldToScreen(state, radiusPoint);
  dimensions.push({
    key: "sides",
    label: "Sides",
    value: sideCount,
    point: {
      x: (centerScreen.x + edgeScreen.x) / 2,
      y: (centerScreen.y + edgeScreen.y) / 2 - 28
    }
  });
}

export function getThreePointArcPreviewDimensions(state, first, through, end) {
  const arc = getThreePointArc(first, through, end);
  if (!arc) {
    return [];
  }

  const dimensions = [];
  addArcRadiusPreviewDimension(dimensions, state, arc);
  return dimensions;
}

function addArcRadiusPreviewDimension(dimensions, state, arc) {
  if (!arc || !arc.center || !isFinitePositive(arc.radius)) {
    return;
  }

  const value = arc.radius;
  if (!formatDimensionValue(value)) {
    return;
  }

  const sweep = getPositiveSweepDegrees(arc.startAngleDegrees, arc.endAngleDegrees);
  const midAngle = arc.startAngleDegrees + sweep / 2;
  const arcPoint = pointOnCircle(arc.center, arc.radius, midAngle);
  const centerScreen = worldToScreen(state, arc.center);
  const arcScreen = worldToScreen(state, arcPoint);
  const radialDirection = normalizeScreenVector({
    x: arcScreen.x - centerScreen.x,
    y: arcScreen.y - centerScreen.y
  }) || { x: 1, y: 0 };
  dimensions.push({
    key: "radius",
    label: "Radius",
    value,
    point: {
      x: arcScreen.x + radialDirection.x * 34,
      y: arcScreen.y + radialDirection.y * 34
    }
  });
}

function addCenterPointArcSweepPreviewDimension(dimensions, state, center, startRadiusPoint, endAnglePoint) {
  const arc = getCenterPointArc(center, startRadiusPoint, endAnglePoint);
  if (!arc) {
    return;
  }

  dimensions.push({
    key: "sweep",
    label: "Sweep",
    value: getPositiveSweepDegrees(arc.startAngleDegrees, arc.endAngleDegrees),
    point: getArcSweepDimensionPoint(
      state,
      arc.center,
      arc.radius,
      arc.startAngleDegrees,
      arc.endAngleDegrees)
  });
}

function getArcSweepDimensionPoint(state, center, radius, startAngleDegrees, endAngleDegrees) {
  const startScreen = worldToScreen(state, pointOnCircle(center, radius, startAngleDegrees));
  const endScreen = worldToScreen(state, pointOnCircle(center, radius, endAngleDegrees));
  const midpointScreen = midpointScreenPoint(startScreen, endScreen);
  const centerScreen = worldToScreen(state, center);
  const direction = normalizeScreenVector(subtractScreenPoints(midpointScreen, centerScreen)) || { x: 0, y: -1 };
  return {
    x: midpointScreen.x + direction.x * 24,
    y: midpointScreen.y + direction.y * 24
  };
}

function drawPreviewDimensionFallbackLabels(state, dimensions) {
  for (const dimension of dimensions) {
    const prefix = dimension.key === "diameter" ? "\u2300" : "";
    drawFloatingDimensionLabel(state, prefix + formatDimensionValue(dimension.value), dimension.point);
  }
}

export function getPersistentDimensionDescriptors(state) {
  return getDocumentDimensions(state.document)
    .map(dimension => getPersistentDimensionDescriptor(state, dimension))
    .filter(dimension => dimension !== null);
}

function getPersistentDimensionDescriptor(state, dimension) {
  const id = getSketchItemId(dimension);
  const kind = getSketchItemKind(dimension);
  const referenceKeys = getSketchReferenceKeys(dimension);
  const value = Number(readProperty(dimension, "value", "Value"));
  const anchor = readPoint(readProperty(dimension, "anchor", "Anchor"));
  const stateText = getSketchDimensionState(dimension);
  const affectedReferenceKeys = getSketchAffectedReferenceKeys(dimension);
  if (!id || !kind || !Number.isFinite(value)) {
    return null;
  }

  const anchorPoint = getDimensionAnchorOverride(state, id) || anchor || getDimensionAnchorPoint(state, kind, referenceKeys);
  if (!anchorPoint) {
    return null;
  }

  return {
    key: `persistent-${id}`,
    id,
    kind,
    label: getDimensionLabel(kind),
    isDriving: isDrivingPreviewDimension(dimension),
    value,
    state: stateText,
    affectedReferenceKeys,
    anchorPoint,
    point: worldToScreen(state, anchorPoint),
    geometry: kind === "offset"
      ? getCircularOffsetDimensionGeometry(state, referenceKeys, anchorPoint)
        || (dimension.offsetStart && dimension.offsetEnd
          ? { type: "linear", start: dimension.offsetStart, end: dimension.offsetEnd, anchorPoint }
          : getDimensionGeometry(state, kind, referenceKeys, anchorPoint))
      : getDimensionGeometry(state, kind, referenceKeys, anchorPoint)
  };
}

function drawPersistentDimensions(state, dimensions) {
  state.context.save();
  state.context.globalCompositeOperation = "source-over";
  for (const dimension of dimensions) {
    drawDimensionGraphics(state, dimension, false, getPersistentDimensionVisualState(state, dimension));
  }
  state.context.restore();
}

function getPersistentDimensionVisualState(state, dimension) {
  const selectionKey = getPersistentDimensionSelectionKey(dimension);
  const selected = Boolean(selectionKey && state.selectedKeys && state.selectedKeys.has(selectionKey));
  const active = Boolean(selectionKey && state.activeSelectionKey === selectionKey);
  const hovered = Boolean(selectionKey
    && state.hoveredTarget
    && state.hoveredTarget.key === selectionKey
    && !isDimensionTargetBeingEdited(state, state.hoveredTarget));

  return {
    selected,
    active,
    hovered,
    unsatisfied: getSketchDimensionState(dimension) === "unsatisfied"
  };
}

function getPersistentDimensionSelectionKey(dimension) {
  if (!dimension) {
    return "";
  }

  return dimension.key || (dimension.id ? `persistent-${dimension.id}` : "");
}

function getDimensionAnchorOverride(state, id) {
  return state.dimensionAnchorOverrides && state.dimensionAnchorOverrides.has(id)
    ? state.dimensionAnchorOverrides.get(id)
    : null;
}

export function reconcileDimensionAnchorOverrides(state, reset = false) {
  if (reset) state.dimensionDrag = null;
  const ids = new Set(getDocumentDimensions(state.document).map(getSketchItemId));
  for (const id of state.dimensionAnchorOverrides.keys()) {
    // Only the live pointer gesture may mask an authoritative document anchor.
    if (id !== state.dimensionDrag?.dimensionId || !ids.has(id)) {
      state.dimensionAnchorOverrides.delete(id);
    }
  }
}

function drawDimensionToolPreview(state) {
  if (!isDimensionTool(state) || !state.dimensionDraft || !state.dimensionDraft.complete) {
    return;
  }

  const anchorPoint = state.dimensionDraft.anchorPoint
    || (state.pointerScreenPoint ? screenToWorld(state, state.pointerScreenPoint) : null);
  if (!anchorPoint) {
    return;
  }

  const descriptor = getDimensionDescriptorFromReferences(
    state,
    state.dimensionDraft.selectionKeys,
    anchorPoint,
    state.dimensionDraft.radialDiameter,
    "dimension-preview");
  if (!descriptor) {
    return;
  }

  drawDimensionGraphics(state, descriptor, true);
}

export function getDimensionDescriptorFromReferences(state, referenceKeys, anchorPoint, radialDiameter, id) {
  const model = getDimensionModelFromReferences(state, referenceKeys, radialDiameter);
  if (!model) {
    return null;
  }

  return {
    key: `preview-${id}`,
    id,
    kind: model.kind,
    label: getDimensionLabel(model.kind),
    value: model.value,
    anchorPoint,
    point: worldToScreen(state, anchorPoint),
    geometry: getDimensionGeometry(state, model.kind, model.referenceKeys, anchorPoint)
  };
}

function getDimensionModelFromReferences(state, referenceKeys, radialDiameter = false) {
  if (!Array.isArray(referenceKeys) || referenceKeys.length === 0) {
    return null;
  }

  if (referenceKeys.length === 1) {
    const reference = parseSketchReference(referenceKeys[0]);
    const entity = reference ? findDocumentEntity(state, reference.entityId) : null;
    const kind = entity ? getEntityKind(entity) : "";
    const line = resolveSketchLineReference(state, referenceKeys[0]);

    if (line) {
      const baseKey = getSketchReferenceBaseKey(reference);
      return {
        kind: "lineardistance",
        referenceKeys: [`${baseKey}:start`, `${baseKey}:end`],
        value: distanceBetweenWorldPoints(line.start, line.end)
      };
    }

    if (kind === "circle" || kind === "arc" || kind === "polygon") {
      const circleLike = resolveSketchCircleLikeReference(state, referenceKeys[0]);
      if (!circleLike) {
        return null;
      }

      const dimensionKind = kind === "circle" || radialDiameter ? "diameter" : "radius";
      return {
        kind: dimensionKind,
        referenceKeys,
        value: dimensionKind === "diameter" ? circleLike.radius * 2 : circleLike.radius
      };
    }
  }

  if (referenceKeys.length >= 2) {
    const offset = getCircularOffsetDimensionModel(state, referenceKeys);
    if (offset) return offset;
    const perimeter = getPerimeterDimensionModel(state, referenceKeys);
    if (getCirclePerimeterDimensionPairIds(state, referenceKeys)) return perimeter;
    if (perimeter) return perimeter;

    const firstPoint = resolveSketchReferencePoint(state, referenceKeys[0]);
    const secondPoint = resolveSketchReferencePoint(state, referenceKeys[1]);
    if (firstPoint && secondPoint) {
      return {
        kind: "lineardistance",
        referenceKeys: referenceKeys.slice(0, 2),
        value: distanceBetweenWorldPoints(firstPoint, secondPoint)
      };
    }

    const firstLine = resolveSketchLineReference(state, referenceKeys[0]);
    const secondLine = resolveSketchLineReference(state, referenceKeys[1]);
    if (firstLine && secondLine) {
      if (areWorldLinesParallel(firstLine, secondLine)) {
        return {
          kind: "pointtolinedistance",
          referenceKeys: referenceKeys.slice(0, 2),
          value: getParallelWorldLineDistance(firstLine, secondLine)
        };
      }

      return {
        kind: "angle",
        referenceKeys: referenceKeys.slice(0, 2),
        value: angleBetweenWorldLines(firstLine, secondLine)
      };
    }

    const line = firstLine || secondLine;
    const point = firstPoint || secondPoint;
    if (line && point) {
      return {
        kind: "pointtolinedistance",
        referenceKeys: referenceKeys.slice(0, 2),
        value: distanceBetweenWorldPoints(point, projectPointToWorldLine(point, line))
      };
    }
  }

  return null;
}

function getPerimeterDimensionModel(state, referenceKeys) {
  if (referenceKeys.length !== 2) return null;
  const curvePair = Boolean(getCirclePerimeterDimensionPairIds(state, referenceKeys));
  const hasEdge = referenceKeys.some(key => parseSketchReference(key)?.target === "entity"
    && resolveSketchLineReference(state, key));
  const keys = referenceKeys.map(key => {
    const ref = parseSketchReference(key);
    const entity = ref && findDocumentEntity(state, ref.entityId);
    if (!entity || !["circle", "arc"].includes(getEntityKind(entity))) return key;
    const target = parsePointTargetKey(state, key);
    return key === ref.entityId || (curvePair || hasEdge && getEntityKind(entity) === "circle")
      && target && isCurvePerimeterPointTarget(target)
      && !["start", "end"].includes(String(target.label).toLowerCase()) ? ref.entityId : key;
  });
  if (keys[0] === keys[1]) return null;
  if (getDocumentConstraints(state.document).some(c => String(readProperty(c, "kind", "Kind")).toLowerCase() === "offset"
    && keys.every(key => getSketchReferenceKeys(c).includes(key)))) return null;
  const geometry = keys.map(key => {
    const ref = parseSketchReference(key);
    const entity = ref && findDocumentEntity(state, ref.entityId);
    if (entity && key === ref.entityId && ["circle", "arc"].includes(getEntityKind(entity))) {
      return { ...resolveSketchCircleLikeReference(state, key), kind: getEntityKind(entity) };
    }
    const line = resolveSketchLineReference(state, key);
    if (line) return { kind: "line", ...line };
    const point = resolveSketchReferencePoint(state, key);
    return point ? { kind: "point", point } : null;
  });
  const span = measurePerimeterDistance(...geometry);
  return span ? { kind: "perimeterdistance", referenceKeys: keys, value: span.value, span } : null;
}

function getCirclePerimeterDimensionPairIds(state, referenceKeys) {
  if (referenceKeys.length !== 2) return null;
  const ids = referenceKeys.map(key => {
    const reference = parseSketchReference(key);
    const entity = reference && findDocumentEntity(state, reference.entityId);
    if (!entity || getEntityKind(entity) !== "circle" || reference.target === "center"
      || Number.isInteger(reference.segmentIndex)) return null;
    const pointTarget = parsePointTargetKey(state, key);
    if (key !== reference.entityId && (!pointTarget || !isCurvePerimeterPointTarget(pointTarget))) return null;
    return getEntityId(entity);
  });
  return ids.every(Boolean) && ids[0] !== ids[1] ? ids : null;
}

function getCircularOffsetDimensionModel(state, referenceKeys) {
  const ids = getCirclePerimeterDimensionPairIds(state, referenceKeys);
  if (!ids) return null;
  const circles = ids.map(key => {
    const circle = resolveSketchCircleLikeReference(state, key);
    return circle ? { ...circle, id: key } : null;
  });
  if (circles.some(circle => !circle)) return null;

  // Match the directional relation, never infer an offset from concentric geometry alone.
  const matches = getDocumentConstraints(state.document).filter(constraint => {
    if (getSketchItemKind(constraint) !== "offset" || getSketchConstraintState(constraint) === "suppressed") return false;
    const keys = getSketchReferenceKeys(constraint);
    return keys.length >= 2 && (keys.at(-1) === circles[0].id && keys.slice(0, -1).includes(circles[1].id)
      || keys.at(-1) === circles[1].id && keys.slice(0, -1).includes(circles[0].id));
  });
  if (matches.length !== 1) return null;
  const keys = getSketchReferenceKeys(matches[0]);
  if (keys.length !== 2) return null;
  const gap = Math.abs(circles[0].radius - circles[1].radius);
  // SketchOffsetRelation uses 1e-7 for its round-contour witness checks.
  if (!Number.isFinite(gap) || gap <= 1e-7
    || distanceBetweenWorldPoints(circles[0].center, circles[1].center) > 1e-7) return null;
  const dimensions = getDocumentDimensions(state.document).filter(dimension =>
    getSketchItemKind(dimension) === "offset"
    && getSketchReferenceKeys(dimension).length === 2
    && getSketchReferenceKeys(dimension).every((key, index) => key === keys[index]));
  if (dimensions.length > 1) return null;
  return { kind: "offset", referenceKeys: keys, value: gap };
}

function getCircularOffsetDimensionGeometry(state, referenceKeys, anchorPoint) {
  const model = getCircularOffsetDimensionModel(state, referenceKeys);
  if (!model) return null;
  const source = resolveSketchCircleLikeReference(state, model.referenceKeys[0]);
  const dependent = resolveSketchCircleLikeReference(state, model.referenceKeys[1]);
  const dx = anchorPoint.x - source.center.x, dy = anchorPoint.y - source.center.y;
  const length = Math.hypot(dx, dy);
  const direction = Number.isFinite(length) && length > 1e-7
    ? { x: dx / length, y: dy / length } : { x: 1, y: 0 };
  return {
    type: "linear",
    start: { x: source.center.x + direction.x * source.radius, y: source.center.y + direction.y * source.radius },
    end: { x: source.center.x + direction.x * dependent.radius, y: source.center.y + direction.y * dependent.radius },
    anchorPoint
  };
}

function getDimensionAnchorPoint(state, kind, referenceKeys) {
  if (kind === "radius" || kind === "diameter") {
    const circleLike = resolveSketchCircleLikeReference(state, referenceKeys[0]);
    if (!circleLike) {
      return null;
    }

    return {
      x: circleLike.center.x + circleLike.radius,
      y: circleLike.center.y
    };
  }

  if (kind === "angle") {
    const arcAngle = resolveSketchArcAngleReference(state, referenceKeys[0]);
    if (arcAngle) {
      return getArcSweepDimensionAnchorPoint(arcAngle);
    }
  }

  if (kind === "count") {
    return resolveSketchEntityAnchorPoint(state, referenceKeys[0]);
  }

  const points = referenceKeys
    .map(key => resolveSketchReferencePoint(state, key))
    .filter(point => point !== null);
  if (points.length >= 2) {
    return midpoint(points[0], points[1]);
  }

  const entityAnchors = referenceKeys
    .map(key => resolveSketchEntityAnchorPoint(state, key))
    .filter(point => point !== null);
  if (entityAnchors.length >= 2) {
    return midpoint(entityAnchors[0], entityAnchors[1]);
  }

  return points[0] || entityAnchors[0] || null;
}

function getDimensionGeometry(state, kind, referenceKeys, anchorPoint) {
  if (kind === "perimeterdistance") {
    const model = getPerimeterDimensionModel(state, referenceKeys);
    return model ? { type: "linear", start: model.span.start, end: model.span.end, anchorPoint } : null;
  }
  if (kind === "offset") {
    return getCircularOffsetDimensionGeometry(state, referenceKeys, anchorPoint);
  }

  if (kind === "radius" || kind === "diameter") {
    const circleLike = resolveSketchCircleLikeReference(state, referenceKeys[0]);
    return circleLike
      ? {
        type: "radial",
        center: circleLike.center,
        radius: circleLike.radius,
        anchorPoint,
        diameter: kind === "diameter",
        startAngleDegrees: circleLike.startAngleDegrees,
        endAngleDegrees: circleLike.endAngleDegrees
      }
      : null;
  }

  if (kind === "pointtolinedistance") {
    const firstPoint = resolveSketchReferencePoint(state, referenceKeys[0]);
    const secondPoint = resolveSketchReferencePoint(state, referenceKeys[1]);
    const firstLine = resolveSketchLineReference(state, referenceKeys[0]);
    const secondLine = resolveSketchLineReference(state, referenceKeys[1]);
    if (firstLine && secondLine && areWorldLinesParallel(firstLine, secondLine)) {
      const point = midpoint(secondLine.start, secondLine.end);
      return {
        type: "linear",
        start: point,
        end: projectPointToWorldLine(point, firstLine),
        anchorPoint
      };
    }

    const point = firstPoint || secondPoint;
    const line = firstLine || secondLine;
    if (!point || !line) {
      return null;
    }

    return {
      type: "linear",
      start: point,
      end: projectPointToWorldLine(point, line),
      anchorPoint
    };
  }

  if (kind === "angle") {
    const arcAngle = resolveSketchArcAngleReference(state, referenceKeys[0]);
    if (arcAngle) {
      return {
        type: "arcangle",
        center: arcAngle.center,
        radius: arcAngle.radius,
        startAngleDegrees: arcAngle.startAngleDegrees,
        endAngleDegrees: arcAngle.endAngleDegrees,
        anchorPoint
      };
    }

    const firstLine = resolveSketchLineReference(state, referenceKeys[0]);
    const secondLine = resolveSketchLineReference(state, referenceKeys[1]);
    return firstLine && secondLine
      ? {
        type: "angle",
        firstLine,
        secondLine,
        vertex: getWorldLineIntersection(firstLine, secondLine)
          || midpoint(
            midpoint(firstLine.start, firstLine.end),
            midpoint(secondLine.start, secondLine.end)),
        anchorPoint
      }
      : null;
  }

  const points = referenceKeys
    .map(key => resolveSketchReferencePoint(state, key))
    .filter(point => point !== null);
  if (points.length >= 2) {
    return {
      type: "linear",
      ...(kind === "horizontaldistance" ? { axis: "horizontal" }
        : kind === "verticaldistance" ? { axis: "vertical" } : {}),
      start: points[0],
      end: points[1],
      anchorPoint
    };
  }

  return null;
}

function getArcSweepDimensionAnchorPoint(arcAngle) {
  const sweep = getPositiveSweepDegrees(arcAngle.startAngleDegrees, arcAngle.endAngleDegrees);
  return pointOnCircle(arcAngle.center, arcAngle.radius * 0.7, arcAngle.startAngleDegrees + sweep / 2);
}

function drawDimensionGraphics(state, dimension, isPreview, visualState = null) {
  if (!dimension || !dimension.geometry) {
    return;
  }

  if (dimension.geometry.type === "linear") {
    drawLinearDimensionGraphics(state, dimension, isPreview, visualState);
  } else if (dimension.geometry.type === "radial") {
    drawRadialDimensionGraphics(state, dimension, isPreview, visualState);
  } else if (dimension.geometry.type === "arcangle") {
    drawArcAngleDimensionGraphics(state, dimension, isPreview, visualState);
  } else if (dimension.geometry.type === "angle") {
    drawAngleDimensionGraphics(state, dimension, isPreview, visualState);
  }
}

export function getDimensionLinearScreenGeometry(state, geometry, textWidth = 0) {
  const start = worldToScreen(state, geometry.start);
  const end = worldToScreen(state, geometry.end);
  const anchor = worldToScreen(state, geometry.anchorPoint);
  if (geometry.axis !== "horizontal" && geometry.axis !== "vertical") {
    return getLinearDimensionScreenGeometry(start, end, anchor, textWidth);
  }

  const horizontal = geometry.axis === "horizontal";
  const projectedEnd = horizontal ? { x: end.x, y: start.y } : { x: start.x, y: end.y };
  const screenGeometry = getLinearDimensionScreenGeometry(start, projectedEnd, anchor, textWidth);
  if (!screenGeometry) {
    return null;
  }

  // Reuse the extension primitive from each real reference; the two references
  // can lie on opposite sides of the dimension line through the label anchor.
  const projectedStart = horizontal ? { x: start.x, y: end.y } : { x: end.x, y: start.y };
  const reverseGeometry = getLinearDimensionScreenGeometry(end, projectedStart, anchor, textWidth);
  screenGeometry.extensionSegments[1] = reverseGeometry.extensionSegments[0];
  return screenGeometry;
}

function drawLinearDimensionGraphics(state, dimension, isPreview, visualState = null) {
  const text = getDimensionDisplayText(dimension);
  const textWidth = text ? measureDimensionCanvasText(state, text) : 0;
  const screenGeometry = getDimensionLinearScreenGeometry(state, dimension.geometry, textWidth);
  if (!screenGeometry) {
    return;
  }

  const { context } = state;
  const style = getDimensionRenderStyle(isPreview, visualState, state.lightBackground);
  context.save();
  applyDimensionGraphicsStyle(context, style);

  for (const segment of screenGeometry.extensionSegments) {
    drawScreenLine(context, segment.start, segment.end);
  }

  for (const segment of screenGeometry.dimensionSegments) {
    drawScreenLine(context, segment.start, segment.end);
  }

  for (const arrow of screenGeometry.arrows) {
    drawArrowhead(context, arrow.point, arrow.toward, DIMENSION_ARROWHEAD_SIZE);
  }

  context.restore();

  drawDimensionCanvasText(state, dimension, isPreview, visualState);
}

function drawRadialDimensionGraphics(state, dimension, isPreview, visualState = null) {
  const geometry = dimension.geometry;
  const center = worldToScreen(state, geometry.center);
  const anchor = worldToScreen(state, geometry.anchorPoint);
  const radius = geometry.radius * state.view.scale;
  const text = getDimensionDisplayText(dimension);
  const textWidth = text ? measureDimensionCanvasText(state, text) : 0;
  const edgeOverride = getArcRadialDimensionEdgeOverride(state, geometry);
  const radialGeometry = getRadialDimensionScreenGeometry(center, radius, anchor, geometry.diameter, textWidth, edgeOverride);
  const { context } = state;
  const style = getDimensionRenderStyle(isPreview, visualState, state.lightBackground);

  context.save();
  applyDimensionGraphicsStyle(context, style);

  for (const segment of radialGeometry.segments) {
    drawScreenLine(context, segment.start, segment.end);
  }

  for (const arrow of radialGeometry.arrows) {
    drawArrowhead(context, arrow.point, arrow.toward, DIMENSION_ARROWHEAD_SIZE);
  }

  context.restore();
  drawDimensionCanvasText(state, dimension, isPreview, visualState);
}

function getArcRadialDimensionEdgeOverride(state, geometry) {
  if (!geometry
    || !Number.isFinite(geometry.startAngleDegrees)
    || !Number.isFinite(geometry.endAngleDegrees)
    || !geometry.center
    || !geometry.anchorPoint
    || !isFinitePositive(geometry.radius)) {
    return null;
  }

  const anchorAngle = radiansToDegrees(Math.atan2(
    geometry.anchorPoint.y - geometry.center.y,
    geometry.anchorPoint.x - geometry.center.x));
  const clampedAngle = getClosestAngleOnSweep(anchorAngle, geometry.startAngleDegrees, geometry.endAngleDegrees);
  return worldToScreen(state, pointOnCircle(geometry.center, geometry.radius, clampedAngle));
}

function getClosestAngleOnSweep(angle, startAngle, endAngle) {
  const sweep = getPositiveSweepDegrees(startAngle, endAngle);
  const normalizedOffset = normalizeAngleDegrees(angle - startAngle);
  if (normalizedOffset <= sweep) {
    return startAngle + normalizedOffset;
  }

  return normalizedOffset - sweep < 360 - normalizedOffset
    ? startAngle + sweep
    : startAngle;
}

function drawAngleDimensionGraphics(state, dimension, isPreview, visualState = null) {
  const geometry = getAngleDimensionScreenGeometry(
    state,
    dimension.geometry.firstLine,
    dimension.geometry.secondLine,
    dimension.geometry.vertex,
    dimension.geometry.anchorPoint,
    dimension.value);
  if (!geometry) {
    return;
  }

  const { context } = state;
  const style = getDimensionRenderStyle(isPreview, visualState, state.lightBackground);
  context.save();
  applyDimensionGraphicsStyle(context, style);
  for (const segment of geometry.extensionSegments) {
    drawScreenLine(context, segment.start, segment.end);
  }

  context.beginPath();
  context.arc(geometry.vertex.x, geometry.vertex.y, geometry.radius, geometry.sweep.start, geometry.sweep.end);
  context.stroke();
  for (const arrow of geometry.arrows) {
    drawArrowhead(context, arrow.point, arrow.toward, DIMENSION_ARROWHEAD_SIZE);
  }

  context.restore();
  drawDimensionCanvasText(state, dimension, isPreview, visualState);
}

function drawArcAngleDimensionGraphics(state, dimension, isPreview, visualState = null) {
  const geometry = getArcAngleDimensionScreenGeometry(
    state,
    dimension.geometry.center,
    dimension.geometry.radius,
    dimension.geometry.startAngleDegrees,
    dimension.geometry.endAngleDegrees,
    dimension.geometry.anchorPoint);
  if (!geometry) {
    return;
  }

  const { context } = state;
  const style = getDimensionRenderStyle(isPreview, visualState, state.lightBackground);
  context.save();
  applyDimensionGraphicsStyle(context, style);
  for (const segment of geometry.extensionSegments) {
    drawScreenLine(context, segment.start, segment.end);
  }

  context.beginPath();
  context.arc(geometry.vertex.x, geometry.vertex.y, geometry.radius, geometry.sweep.start, geometry.sweep.end);
  context.stroke();
  for (const arrow of geometry.arrows) {
    drawArrowhead(context, arrow.point, arrow.toward, DIMENSION_ARROWHEAD_SIZE);
  }

  context.restore();
  drawDimensionCanvasText(state, dimension, isPreview, visualState);
}

export function getAngleDimensionScreenGeometry(state, firstLine, secondLine, vertex, anchor, targetDegrees = null) {
  if (!vertex || !anchor) {
    return null;
  }

  const screenVertex = worldToScreen(state, vertex);
  const screenAnchor = worldToScreen(state, anchor);
  const firstAxis = getScreenLineDirection(state, firstLine);
  const secondAxis = getScreenLineDirection(state, secondLine);
  if (!firstAxis || !secondAxis) {
    return null;
  }

  const anchorDirection = normalizeScreenVector(subtractScreenPoints(screenAnchor, screenVertex));
  const sweep = getAngleSweepForAnchor(firstAxis, secondAxis, anchorDirection, targetDegrees);
  if (!sweep) {
    return null;
  }

  const radius = Math.max(18, distanceBetweenScreenPoints(screenVertex, screenAnchor));
  const extensionLength = radius + 12;
  const firstExtensionEnd = pointFromScreenAngle(screenVertex, sweep.start, extensionLength);
  const secondExtensionEnd = pointFromScreenAngle(screenVertex, sweep.end, extensionLength);
  const arcStart = pointFromScreenAngle(screenVertex, sweep.start, radius);
  const arcEnd = pointFromScreenAngle(screenVertex, sweep.end, radius);
  const arrowSweep = Math.max(0.05, Math.min(0.18, Math.abs(sweep.end - sweep.start) / 5));

  return {
    vertex: screenVertex,
    radius,
    sweep,
    extensionSegments: [
      { start: screenVertex, end: firstExtensionEnd },
      { start: screenVertex, end: secondExtensionEnd }
    ],
    arrows: [
      {
        point: arcStart,
        toward: pointFromScreenAngle(screenVertex, sweep.start + arrowSweep, radius)
      },
      {
        point: arcEnd,
        toward: pointFromScreenAngle(screenVertex, sweep.end - arrowSweep, radius)
      }
    ]
  };
}

export function getArcAngleDimensionScreenGeometry(state, center, radius, startAngleDegrees, endAngleDegrees, anchor) {
  if (!center || !anchor || !isFinitePositive(radius)) {
    return null;
  }

  const screenCenter = worldToScreen(state, center);
  const screenAnchor = worldToScreen(state, anchor);
  const screenRadius = radius * state.view.scale;
  if (!isFinitePositive(screenRadius)) {
    return null;
  }

  const arcStart = worldToScreen(state, pointOnCircle(center, radius, startAngleDegrees));
  const arcEnd = worldToScreen(state, pointOnCircle(center, radius, endAngleDegrees));
  const startScreenAngle = Math.atan2(arcStart.y - screenCenter.y, arcStart.x - screenCenter.x);
  const endScreenAngle = Math.atan2(arcEnd.y - screenCenter.y, arcEnd.x - screenCenter.x);
  const sweep = getShortestScreenAngleSweep(startScreenAngle, endScreenAngle);
  const anchorDistance = distanceBetweenScreenPoints(screenCenter, screenAnchor);
  const outsideRadius = Math.max(screenRadius + 18, anchorDistance);
  const insideRadius = Math.max(18, Math.min(screenRadius - 10, anchorDistance));
  const dimensionRadius = anchorDistance < screenRadius && screenRadius > 34
    ? insideRadius
    : outsideRadius;
  const extensionPastDimension = 6;
  const startExtensionEnd = pointFromScreenAngle(
    screenCenter,
    startScreenAngle,
    dimensionRadius + Math.sign(dimensionRadius - screenRadius) * extensionPastDimension);
  const endExtensionEnd = pointFromScreenAngle(
    screenCenter,
    endScreenAngle,
    dimensionRadius + Math.sign(dimensionRadius - screenRadius) * extensionPastDimension);
  const arcDimensionStart = pointFromScreenAngle(screenCenter, sweep.start, dimensionRadius);
  const arcDimensionEnd = pointFromScreenAngle(screenCenter, sweep.end, dimensionRadius);
  const arrowSweep = Math.max(0.05, Math.min(0.18, Math.abs(sweep.end - sweep.start) / 5));

  return {
    vertex: screenCenter,
    radius: dimensionRadius,
    sweep,
    extensionSegments: [
      { start: arcStart, end: startExtensionEnd },
      { start: arcEnd, end: endExtensionEnd }
    ],
    arrows: [
      {
        point: arcDimensionStart,
        toward: pointFromScreenAngle(screenCenter, sweep.start + arrowSweep, dimensionRadius)
      },
      {
        point: arcDimensionEnd,
        toward: pointFromScreenAngle(screenCenter, sweep.end - arrowSweep, dimensionRadius)
      }
    ]
  };
}

function getScreenLineDirection(state, line) {
  if (!line || !line.start || !line.end) {
    return null;
  }

  const start = worldToScreen(state, line.start);
  const end = worldToScreen(state, line.end);
  return normalizeScreenVector({
    x: end.x - start.x,
    y: end.y - start.y
  });
}

function getAngleSweepForAnchor(firstAxis, secondAxis, anchorDirection, targetDegrees = null) {
  const firstAngles = [
    Math.atan2(firstAxis.y, firstAxis.x),
    Math.atan2(-firstAxis.y, -firstAxis.x)
  ];
  const secondAngles = [
    Math.atan2(secondAxis.y, secondAxis.x),
    Math.atan2(-secondAxis.y, -secondAxis.x)
  ];
  const anchorAngle = anchorDirection
    ? Math.atan2(anchorDirection.y, anchorDirection.x)
    : null;
  const targetRadians = normalizeAngleSpanRadians(targetDegrees);
  let best = null;

  for (const firstAngle of firstAngles) {
    for (const secondAngle of secondAngles) {
      const sweep = getShortestScreenAngleSweep(firstAngle, secondAngle);
      const measure = Math.abs(sweep.end - sweep.start);
      const containsAnchor = anchorAngle !== null && isScreenAngleWithinSweep(anchorAngle, sweep);
      const targetScore = targetRadians === null
        ? 0
        : Math.abs(measure - targetRadians) * 10000;
      const score = targetScore
        + (containsAnchor ? 0 : 1000)
        + getScreenAngleDistance(anchorAngle ?? getSweepMidAngle(sweep), getSweepMidAngle(sweep));
      if (!best || score < best.score) {
        best = { ...sweep, score };
      }
    }
  }

  return best ? { start: best.start, end: best.end } : null;
}

function getShortestScreenAngleSweep(startAngle, endAngle) {
  const fullCircle = Math.PI * 2;
  let delta = (endAngle - startAngle) % fullCircle;
  if (delta < 0) {
    delta += fullCircle;
  }

  if (delta <= Math.PI) {
    return {
      start: startAngle,
      end: startAngle + delta
    };
  }

  return {
    start: endAngle,
    end: endAngle + (fullCircle - delta)
  };
}

function isScreenAngleWithinSweep(angle, sweep) {
  const fullCircle = Math.PI * 2;
  const delta = ((angle - sweep.start) % fullCircle + fullCircle) % fullCircle;
  return delta <= Math.abs(sweep.end - sweep.start) + 0.000001;
}

function getSweepMidAngle(sweep) {
  return sweep.start + (sweep.end - sweep.start) / 2;
}

function getScreenAngleDistance(first, second) {
  const fullCircle = Math.PI * 2;
  const delta = Math.abs(((first - second) % fullCircle + fullCircle) % fullCircle);
  return Math.min(delta, fullCircle - delta);
}

function normalizeAngleSpanRadians(degrees) {
  if (!Number.isFinite(degrees)) {
    return null;
  }

  let normalized = Math.abs(degrees) % 360;
  if (normalized > 180) {
    normalized = 360 - normalized;
  }

  return normalized * Math.PI / 180;
}

function pointFromScreenAngle(origin, angle, distance) {
  return {
    x: origin.x + Math.cos(angle) * distance,
    y: origin.y + Math.sin(angle) * distance
  };
}

function drawDimensionCanvasText(state, dimension, isPreview, visualState = null) {
  const text = getDimensionDisplayText(dimension);
  if (!text || state.dimensionOverlay && !isPreview) {
    return;
  }

  drawFloatingDimensionLabel(state, text, dimension.point, getDimensionRenderStyle(isPreview, visualState, state.lightBackground));
}

function measureDimensionCanvasText(state, text) {
  if (!text || !state || !state.context) {
    return 0;
  }

  const { context } = state;
  context.save();
  context.font = "600 12px Segoe UI, system-ui, sans-serif";
  const width = context.measureText(text).width;
  context.restore();
  return width;
}

function applyDimensionGraphicsStyle(context, style) {
  context.strokeStyle = style.strokeStyle;
  context.fillStyle = style.strokeStyle;
  context.lineWidth = style.lineWidth || 1.15;
  context.setLineDash(style.lineDash || []);
  if (style.glow) {
    context.shadowColor = "rgba(125, 211, 252, 0.5)";
    context.shadowBlur = 8;
  }
}

function updatePersistentDimensionInputs(state, dimensions) {
  const overlay = state.dimensionOverlay;
  if (!overlay) {
    return;
  }

  const activeIds = new Set(dimensions.map(dimension => dimension.id));
  for (const id of Array.from(state.persistentDimensionInputs.keys())) {
    if (!activeIds.has(id)) {
      const input = state.persistentDimensionInputs.get(id);
      input.remove();
      state.persistentDimensionInputs.delete(id);
    }
  }

  if (state.dimensionAnchorOverrides) {
    for (const id of Array.from(state.dimensionAnchorOverrides.keys())) {
      if (!activeIds.has(id)) {
        state.dimensionAnchorOverrides.delete(id);
      }
    }
  }

  for (const dimension of dimensions) {
    const input = getOrCreatePersistentDimensionInput(state, dimension);
    const isFocused = document.activeElement === input;
    const isEditing = input.dataset.dimensionEditing === "true";
    const visualState = getPersistentDimensionVisualState(state, dimension);
    if (!isFocused && !isEditing) {
      input.value = getDimensionDisplayText(dimension);
    }

    input.className = getDimensionInputClassName({
      persistent: true,
      selected: visualState.selected,
      active: visualState.active,
      editing: isEditing,
      unsatisfied: visualState.unsatisfied
    });
    input.dataset.dimensionId = dimension.id;
    input.dataset.dimensionLabel = dimension.label;
    input.dataset.dimensionKind = dimension.kind;
    input.dataset.dimensionValue = String(dimension.value);
    input.readOnly = dimension.isDriving === false;
    input.dataset.dimensionDriving = String(dimension.isDriving !== false);
    input.title = `${dimension.label} (${input.readOnly ? "Driven" : "Driving"})`;
    input.setAttribute("aria-label", input.title);
    input.dataset.dimensionEditing = isEditing ? "true" : "false";
    const inputPoint = clampDimensionInputScreenPoint(state, dimension.point);
    input.style.left = `${inputPoint.x}px`;
    input.style.top = `${inputPoint.y}px`;
  }

  focusPendingPersistentDimensionEditIfNeeded(state, dimensions);
}

function getOrCreatePersistentDimensionInput(state, dimension) {
  let input = state.persistentDimensionInputs.get(dimension.id);
  if (input) {
    return input;
  }

  input = document.createElement("input");
  input.type = "text";
  input.step = "0.001";
  input.inputMode = "decimal";
  input.className = getDimensionInputClassName({ persistent: true });
  // Saved overlays are edited deliberately, outside the draft Tab cycle.
  input.tabIndex = -1;
  input.style.pointerEvents = "auto";
  input.style.zIndex = "6";
  input.title = dimension.label;
  input.setAttribute("aria-label", dimension.label);
  input.dataset.dimensionId = dimension.id;
  input.addEventListener("pointerdown", event => handlePersistentDimensionPointerDown(state, input, event));
  input.addEventListener("pointermove", event => handlePersistentDimensionPointerMove(state, input, event));
  input.addEventListener("pointerup", event => handlePersistentDimensionPointerUp(state, input, event));
  input.addEventListener("pointercancel", event => handlePersistentDimensionPointerCancel(state, input, event));
  input.addEventListener("click", event => event.stopPropagation());
  input.addEventListener("dblclick", event => handlePersistentDimensionDoubleClick(state, input, event));
  input.addEventListener("contextmenu", event => openDrawingContextMenu(state, event, input.dataset.dimensionId));
  input.addEventListener("focus", () => {
    clearDimensionInputSkipNextCommit(input);
    input.dataset.dimensionValueEdited = "false";
    input.dataset.dimensionEditing = "true";
    input.dataset.dimensionDragging = "false";
    input.classList.add("drawing-dimension-input-active");
    selectInputText(input);
  });
  input.addEventListener("blur", () => {
    const wasEditing = input.dataset.dimensionEditing === "true";
    const skipNextBlurCommit = input.dataset.skipNextBlurCommit === "true";
    input.dataset.skipNextBlurCommit = "false";
    input.dataset.dimensionEditing = "false";
    input.classList.remove("drawing-dimension-input-active");
    if (shouldCommitDimensionInputOnBlur(state.suppressDimensionInputCommit, skipNextBlurCommit, wasEditing)) {
      commitPersistentDimensionInputValue(state, input);
    }
  });
  input.addEventListener("keydown", event => handlePersistentDimensionInputKeyDown(state, input, event));
  input.addEventListener("input", () => {
    clearDimensionInputSkipNextCommit(input);
    input.dataset.dimensionValueEdited = "true";
    input.dataset.dimensionEditing = "true";
  });
  input.addEventListener("change", () => {
    const skipNextChangeCommit = input.dataset.skipNextChangeCommit === "true";
    input.dataset.skipNextChangeCommit = "false";
    if (shouldCommitDimensionInputOnChange(skipNextChangeCommit, input.dataset.dimensionEditing === "true")) {
      commitPersistentDimensionInputValue(state, input);
    }
  });

  state.dimensionOverlay.appendChild(input);
  state.persistentDimensionInputs.set(dimension.id, input);
  return input;
}

function handlePersistentDimensionPointerDown(state, input, event) {
  event.stopPropagation();
  if (!isPrimaryPointerButton(event)) {
    event.preventDefault();
    return;
  }

  const screenPoint = getPointerScreenPoint(state, event);
  state.dimensionDrag = {
    dimensionId: input.dataset.dimensionId,
    pointerId: event.pointerId,
    startScreenPoint: screenPoint,
    currentScreenPoint: screenPoint,
    moved: false
  };
  input.dataset.dimensionDragging = "false";
  capturePointer(input, event.pointerId);
  event.preventDefault();
}

function handlePersistentDimensionPointerMove(state, input, event) {
  const drag = state.dimensionDrag;
  if (!drag || drag.pointerId !== event.pointerId || drag.dimensionId !== input.dataset.dimensionId) {
    return;
  }

  const screenPoint = getPointerScreenPoint(state, event);
  drag.currentScreenPoint = screenPoint;
  drag.acceptedSnapTarget = null;
  drag.acceptedSnapPoint = null;
  if (drag.moved || distanceBetweenScreenPoints(screenPoint, drag.startScreenPoint) > CLICK_MOVE_TOLERANCE) {
    drag.moved = true;
    input.dataset.dimensionDragging = "true";
    const request = getDimensionAnchorUpdateRequest(state, drag.dimensionId, screenPoint);
    if (request && state.dimensionAnchorOverrides) {
      state.dimensionAnchorOverrides.set(request.dimensionId, request.anchor);
      draw(state);
    }
  }

  event.preventDefault();
  event.stopPropagation();
}

function handlePersistentDimensionPointerUp(state, input, event) {
  const drag = state.dimensionDrag;
  if (!drag || drag.pointerId !== event.pointerId || drag.dimensionId !== input.dataset.dimensionId) {
    event.stopPropagation();
    return;
  }

  releasePointer(input, event.pointerId);
  state.dimensionDrag = null;
  input.dataset.dimensionDragging = "false";

  if (drag.moved) {
    const request = getDimensionAnchorUpdateRequest(state, drag.dimensionId, drag.currentScreenPoint);
    if (request) {
      invokeDotNet(state, "OnSketchDimensionAnchorChanged", request.dimensionId, request.anchor.x, request.anchor.y);
    }

    focusCanvasWithoutDimensionCommit(state);
  } else {
    selectPersistentDimension(state, input.dataset.dimensionId);
    focusCanvasWithoutDimensionCommit(state);
  }

  event.preventDefault();
  event.stopPropagation();
}

function handlePersistentDimensionPointerCancel(state, input, event) {
  const drag = state.dimensionDrag;
  if (drag && drag.pointerId === event.pointerId) {
    state.dimensionDrag = null;
    state.dimensionAnchorOverrides.delete(drag.dimensionId);
    draw(state);
  }

  input.dataset.dimensionDragging = "false";
  releasePointer(input, event.pointerId);
  event.stopPropagation();
}

export function getDimensionAnchorUpdateRequest(state, dimensionId, screenPoint) {
  const id = String(dimensionId || "");
  if (!id || !screenPoint) {
    return null;
  }

  return {
    dimensionId: id,
    anchor: screenToWorld(state, screenPoint)
  };
}

function handlePersistentDimensionInputKeyDown(state, input, event) {
  event.stopPropagation();

  if (event.key === "Enter") {
    commitPersistentDimensionInputValue(state, input);
    focusCanvas(state.canvas);
    event.preventDefault();
  } else if (event.key === "Escape") {
    if (state.dimensionDrag?.dimensionId === input.dataset.dimensionId) {
      state.dimensionAnchorOverrides.delete(state.dimensionDrag.dimensionId);
      state.dimensionDrag = null;
      draw(state);
    }
    input.dataset.dimensionEditing = "false";
    focusCanvas(state.canvas);
    event.preventDefault();
  }
}

function commitPersistentDimensionInputValue(state, input) {
  if (input.readOnly) return false;
  const id = input.dataset.dimensionId;
  const commit = getPersistentDimensionCommitValue(input.value, input.dataset.dimensionValue,
    input.dataset.dimensionValueEdited === "true");
  input.dataset.dimensionValueEdited = "false";
  input.dataset.dimensionEditing = "false";
  if (!id || !commit.shouldCommit) {
    input.value = getDimensionDisplayText({
      kind: input.dataset.dimensionKind,
      value: commit.value
    });
    return false;
  }

  invokeDotNet(state, "OnSketchDimensionValueChanged", id, commit.value);
  return true;
}

function handlePersistentDimensionDoubleClick(state, input, event) {
  event.preventDefault();
  event.stopPropagation();
  if (input.readOnly) return;
  clearDimensionInputSkipNextCommit(input);
  selectPersistentDimension(state, input.dataset.dimensionId);
  focusElement(input);
  selectInputText(input);
}

function selectPersistentDimension(state, dimensionId) {
  const changed = setPersistentDimensionSelection(state, dimensionId);
  if (changed) {
    notifySelectionChanged(state);
    updateDebugAttributes(state);
    draw(state);
  }

  return changed;
}

function setPersistentDimensionSelection(state, dimensionId) {
  const id = String(dimensionId || "");
  if (!id) {
    return false;
  }

  const selectionKey = `persistent-${id}`;
  const changed = state.activeSelectionKey !== selectionKey
    || state.selectedKeys.size !== 1
    || !state.selectedKeys.has(selectionKey);
  state.selectedKeys.clear();
  state.selectedKeys.add(selectionKey);
  state.activeSelectionKey = selectionKey;
  return changed;
}

function focusPendingPersistentDimensionEditIfNeeded(state, dimensions) {
  const pendingIds = state.pendingPersistentDimensionEditIds;
  if (!pendingIds) {
    return false;
  }

  const dimensionId = getPendingPersistentDimensionEditId(dimensions, pendingIds);
  if (!dimensionId) {
    return false;
  }

  const input = state.persistentDimensionInputs.get(dimensionId);
  if (!input) {
    return false;
  }

  state.pendingPersistentDimensionEditIds = null;
  const changed = setPersistentDimensionSelection(state, dimensionId);
  if (changed) {
    notifySelectionChanged(state);
    updateDebugAttributes(state);
  }

  input.dataset.dimensionEditing = "true";
  input.className = getDimensionInputClassName({
    persistent: true,
    selected: true,
    active: true,
    editing: true
  });
  focusElement(input);
  selectInputText(input);
  requestDimensionRedraw(state);
  return true;
}

function getCurrentPersistentDimensionIds(state) {
  return new Set(getDocumentDimensions(state.document)
    .map(dimension => String(getSketchItemId(dimension) || ""))
    .filter(id => Boolean(id)));
}

function requestDimensionRedraw(state) {
  if (!state || state.disposed || typeof window === "undefined" || typeof window.requestAnimationFrame !== "function") {
    return;
  }

  window.requestAnimationFrame(() => {
    if (!state.disposed) {
      draw(state);
    }
  });
}

function clearPersistentDimensionInputs(state) {
  if (!state.persistentDimensionInputs) {
    return;
  }

  for (const input of state.persistentDimensionInputs.values()) {
    input.remove();
  }

  state.persistentDimensionInputs.clear();
}

function drawConstraintGlyphGroups(state, groups) {
  for (const group of groups) {
    drawConstraintGlyphGroup(state, group);
  }
}

function drawConstraintGlyphGroup(state, group) {
  if (!group || !Array.isArray(group.constraints) || group.constraints.length === 0 || !group.point) {
    return;
  }

  const { context } = state;
  const dragging = state.constraintGroupDrag && state.constraintGroupDrag.groupKey === group.key;
  context.save();
  context.globalAlpha *= group.hoverOpacity ?? 1;
  if (dragging) {
    context.shadowColor = "rgba(14, 165, 233, 0.45)";
    context.shadowBlur = 10;
  }

  drawConstraintGlyphLeader(state, group);

  for (let index = 0; index < group.constraints.length; index++) {
    const constraint = group.constraints[index];
    const icon = getConstraintGlyphIcon(getSketchItemKind(constraint));
    const point = getConstraintGlyphItemPoint(group, index);
    drawConstraintGlyph(state, icon, point, constraint);
  }

  context.restore();
}

function drawConstraintGlyphLeader(state, group) {
  const leader = getConstraintGlyphLeader(group);
  if (!leader) {
    return;
  }

  const { context } = state;
  context.save();
  context.strokeStyle = "rgba(143, 161, 182, 0.82)";
  context.fillStyle = "rgba(143, 161, 182, 0.82)";
  context.lineWidth = 1;
  context.setLineDash([4, 3]);
  context.beginPath();
  context.moveTo(leader.start.x, leader.start.y);
  context.lineTo(leader.end.x, leader.end.y);
  context.stroke();
  context.setLineDash([]);
  context.beginPath();
  context.arc(leader.start.x, leader.start.y, 2, 0, Math.PI * 2);
  context.fill();
  context.restore();
}

function getConstraintGlyphItemPoint(group, index) {
  const count = Math.max(1, group.constraints.length);
  const width = count * CONSTRAINT_GLYPH_SIZE + (count - 1) * CONSTRAINT_GLYPH_GAP;
  return {
    x: group.point.x - width / 2 + CONSTRAINT_GLYPH_SIZE / 2 + index * (CONSTRAINT_GLYPH_SIZE + CONSTRAINT_GLYPH_GAP),
    y: group.point.y
  };
}

export function getVisibleConstraintGlyphGroups(state, now = performance.now()) {
  const groups = getConstraintGlyphGroups(state);
  const keys = new Set(groups.map(group => group.key));
  for (const [key, deadline] of state.constraintHoverDeadlines ?? []) {
    if (!keys.has(key) || deadline <= now) state.constraintHoverDeadlines.delete(key);
  }
  if (state.showAllConstraints) {
    return groups;
  }

  return groups.flatMap(group => {
    const pinned = isConstraintGroupRelatedToTarget(group, state.hoveredTarget)
      || group.constraints.some(constraint => state.selectedKeys?.has(`${CONSTRAINT_KEY_PREFIX}${getSketchItemId(constraint)}`))
      || state.constraintGroupDrag?.groupKey === group.key;
    const deadline = state.constraintHoverDeadlines?.get(group.key) ?? 0;
    if (pinned) return [{ ...group, hoverOpacity: 1 }];
    return deadline > now
      ? [{ ...group, hoverOpacity: Math.min(1, (deadline - now) / CONSTRAINT_HOVER_FADE_MS) }]
      : [];
  });
}

export function retainDepartedConstraintGroups(state, previousTarget, nextTarget, now = performance.now()) {
  if (state.disposed || state.showAllConstraints || !previousTarget) return;
  for (const group of getConstraintGlyphGroups(state)) {
    if (isConstraintGroupRelatedToTarget(group, previousTarget)
      && !isConstraintGroupRelatedToTarget(group, nextTarget)) {
      state.constraintHoverDeadlines ??= new Map();
      state.constraintHoverDeadlines.set(group.key, now + CONSTRAINT_HOVER_HOLD_MS + CONSTRAINT_HOVER_FADE_MS);
    }
  }
}

function clearConstraintHoverRetention(state) {
  if (state.constraintHoverTimer != null) clearTimeout(state.constraintHoverTimer);
  state.constraintHoverTimer = null;
  state.constraintHoverDeadlines?.clear();
}

function scheduleConstraintHoverFade(state) {
  if (state.constraintHoverTimer != null) clearTimeout(state.constraintHoverTimer);
  state.constraintHoverTimer = null;
  if (state.disposed || !state.constraintHoverDeadlines?.size || typeof window === "undefined") return;
  const nextFade = Math.min(...state.constraintHoverDeadlines.values()) - CONSTRAINT_HOVER_FADE_MS;
  state.constraintHoverTimer = setTimeout(() => {
    state.constraintHoverTimer = null;
    if (state.disposed) return;
    draw(state);
    scheduleConstraintHoverFade(state);
  }, Math.max(16, nextFade - performance.now()));
}

export function applyConstraintVisibilityState(state, visible) {
  if (!state) {
    return false;
  }

  const nextVisible = Boolean(visible);
  const changed = state.showAllConstraints !== nextVisible;
  state.showAllConstraints = nextVisible;

  if (changed) {
    clearConstraintHoverRetention(state);
    if (state.constraintGroupOffsets && typeof state.constraintGroupOffsets.clear === "function") {
      state.constraintGroupOffsets.clear();
    }

    state.constraintGroupDrag = null;
  }

  return changed;
}

export function getConstraintGlyphGroups(state) {
  const constraints = getDocumentConstraints(state.document);
  const groupsByKey = new Map();
  for (const constraint of constraints) {
    if (!getConstraintGlyphIcon(getSketchItemKind(constraint))) {
      continue;
    }

    const isTangent = getSketchItemKind(constraint) === "tangent";
    const contact = isTangent ? getTangentContactPoint(state.document, constraint) : null;
    const anchor = contact || getConstraintAnchorPoint(state, constraint);
    if (!anchor) {
      continue;
    }

    const key = getConstraintGroupKey(constraint);
    if (!key) {
      continue;
    }

    let group = groupsByKey.get(key);
    if (!group) {
      group = {
        key,
        constraints: [],
        referenceKeys: new Set(),
        anchor: { x: 0, y: 0 },
        anchorCount: 0,
        isTangent,
        hasContact: contact !== null
      };
      groupsByKey.set(key, group);
    }

    group.constraints.push(constraint);
    group.anchor.x += anchor.x;
    group.anchor.y += anchor.y;
    group.anchorCount += 1;
    for (const relationKey of getConstraintRelationKeys(constraint)) {
      group.referenceKeys.add(relationKey);
    }
  }

  return Array.from(groupsByKey.values())
    .map(group => finalizeConstraintGlyphGroup(state, group))
    .filter(group => group !== null);
}

function finalizeConstraintGlyphGroup(state, group) {
  if (!group || group.anchorCount <= 0 || group.constraints.length === 0) {
    return null;
  }

  const anchor = {
    x: group.anchor.x / group.anchorCount,
    y: group.anchor.y / group.anchorCount
  };
  const anchorScreenPoint = worldToScreen(state, anchor);
  const storedOffset = getStoredConstraintGroupOffset(state, group.key);
  const offset = storedOffset || getDefaultConstraintGroupOffset(state, group, anchorScreenPoint);
  const point = {
    x: anchorScreenPoint.x + offset.x,
    y: anchorScreenPoint.y + offset.y
  };
  const constraints = group.constraints.slice().sort(compareConstraintsById);
  const result = {
    key: group.key,
    constraints,
    referenceKeys: Array.from(group.referenceKeys),
    anchor,
    anchorScreenPoint,
    isTangent: group.isTangent,
    hasContact: group.hasContact,
    point,
    manualOffset: storedOffset !== null
  };
  result.rect = getConstraintGlyphGroupRect(result);
  return result;
}

export function getConstraintGlyphLeader(group) {
  if (!group || !group.anchorScreenPoint || !group.point || !group.rect) {
    return null;
  }

  if (group.isTangent && !group.hasContact) {
    return null;
  }
  if (!group.manualOffset && !group.hasContact) {
    return null;
  }

  const start = group.anchorScreenPoint;
  const dx = group.point.x - start.x;
  const dy = group.point.y - start.y;
  const distance = Math.hypot(dx, dy);
  if (distance < CONSTRAINT_LEADER_MIN_DISTANCE || isPointInScreenRect(start, group.rect)) {
    return null;
  }

  const end = getScreenSegmentRectEntryPoint(start, group.point, group.rect);
  return end ? { start, end } : null;
}

function compareConstraintsById(first, second) {
  return getSketchItemId(first).localeCompare(getSketchItemId(second), undefined, { sensitivity: "base" });
}

function getConstraintGlyphGroupRect(group) {
  const count = Math.max(1, group.constraints.length);
  const width = count * CONSTRAINT_GLYPH_SIZE + (count - 1) * CONSTRAINT_GLYPH_GAP;
  return {
    minX: group.point.x - width / 2,
    minY: group.point.y - CONSTRAINT_GLYPH_SIZE / 2,
    maxX: group.point.x + width / 2,
    maxY: group.point.y + CONSTRAINT_GLYPH_SIZE / 2
  };
}

function getConstraintGroupKey(constraint) {
  const referenceKeys = getSketchReferenceKeys(constraint)
    .map(getConstraintReferenceGroupKey)
    .filter(key => key.length > 0)
    .sort();
  if (referenceKeys.length > 0) {
    const kindSuffix = getSketchItemKind(constraint) === "tangent" ? ":tangent" : "";
    return `constraint-group:${referenceKeys.join("+")}${kindSuffix}`;
  }

  const id = getSketchItemId(constraint);
  return id ? `constraint:${id}` : "";
}

function getConstraintReferenceGroupKey(referenceKey) {
  const reference = parseSketchReference(referenceKey);
  if (!reference) {
    return String(referenceKey || "").trim();
  }

  const baseKey = getSketchReferenceBaseKey(reference);
  return reference.target && reference.target !== "entity"
    ? `${baseKey}:${reference.target}`
    : baseKey;
}

function getConstraintRelationKeys(constraint) {
  const keys = new Set();
  for (const referenceKey of getSketchReferenceKeys(constraint)) {
    const rawKey = String(referenceKey || "").trim();
    if (rawKey) {
      keys.add(rawKey);
    }

    const reference = parseSketchReference(rawKey);
    if (!reference) {
      continue;
    }

    const baseKey = getSketchReferenceBaseKey(reference);
    if (reference.entityId) {
      keys.add(reference.entityId);
    }

    if (baseKey) {
      keys.add(baseKey);
    }

    if (baseKey && reference.target && reference.target !== "entity") {
      keys.add(`${baseKey}:${reference.target}`);
    }
  }

  return keys;
}

function isConstraintGroupRelatedToTarget(group, target) {
  if (!group || !target) {
    return false;
  }

  if (target.kind === "constraint" && target.constraintId) {
    return Array.isArray(group.constraints)
      && group.constraints.some(constraint => StringComparer(getSketchItemId(constraint), target.constraintId));
  }

  const relationKeys = new Set(group.referenceKeys || []);
  for (const targetKey of getConstraintTargetRelationKeys(target)) {
    if (relationKeys.has(targetKey)) {
      return true;
    }
  }

  return false;
}

function getConstraintTargetRelationKeys(target) {
  const keys = new Set();
  if (!target) {
    return keys;
  }

  if (target.key) {
    keys.add(target.key);
  }

  if (target.entityId) {
    keys.add(target.entityId);
  }

  if (target.kind === "point" && target.entityId) {
    const referenceTarget = normalizeSketchReferenceTarget(target.label);
    if (referenceTarget !== "entity") {
      keys.add(`${target.entityId}:${referenceTarget}`);
    }
  }

  if (target.kind === "segment" && target.entityId && Number.isInteger(target.segmentIndex)) {
    keys.add(`${target.entityId}${SEGMENT_KEY_SEPARATOR}${target.segmentIndex}`);
  }

  return keys;
}

function getStoredConstraintGroupOffset(state, groupKey) {
  const offset = state.constraintGroupOffsets && state.constraintGroupOffsets.get(groupKey);
  return offset && Number.isFinite(offset.x) && Number.isFinite(offset.y)
    ? offset
    : null;
}

function getDefaultConstraintGroupOffset(state, group, anchorScreenPoint) {
  const normal = getConstraintGroupReferenceNormal(state, group) || getAnchorOutwardScreenNormal(state, anchorScreenPoint) || { x: 0, y: -1 };
  return {
    x: normal.x * CONSTRAINT_DEFAULT_OFFSET_DISTANCE,
    y: normal.y * CONSTRAINT_DEFAULT_OFFSET_DISTANCE
  };
}

function getConstraintGroupReferenceNormal(state, group) {
  if (!group || !Array.isArray(group.constraints)) {
    return null;
  }

  for (const constraint of group.constraints) {
    for (const referenceKey of getSketchReferenceKeys(constraint)) {
      const line = resolveSketchReferenceHostLine(state, referenceKey);
      if (!line) {
        continue;
      }

      const normal = getScreenNormal(worldToScreen(state, line.start), worldToScreen(state, line.end));
      if (normal && Number.isFinite(normal.x) && Number.isFinite(normal.y)) {
        return normal.y > 0 ? { x: -normal.x, y: -normal.y } : normal;
      }
    }
  }

  return null;
}

function getAnchorOutwardScreenNormal(state, anchorScreenPoint) {
  if (!state || !anchorScreenPoint) {
    return null;
  }

  const size = getCanvasCssSize(state);
  const center = { x: size.width / 2, y: size.height / 2 };
  return normalizeScreenVector({
    x: anchorScreenPoint.x - center.x,
    y: anchorScreenPoint.y - center.y
  });
}

function resolveSketchReferenceHostLine(state, referenceKey) {
  const directLine = resolveSketchLineReference(state, referenceKey);
  if (directLine) {
    return directLine;
  }

  const reference = parseSketchReference(referenceKey);
  if (!reference) {
    return null;
  }

  const entity = findDocumentEntity(state, reference.entityId);
  if (!entity) {
    return null;
  }

  if (Number.isInteger(reference.segmentIndex)) {
    const points = getEntityPoints(entity);
    return reference.segmentIndex >= 0 && reference.segmentIndex < points.length - 1
      ? { start: points[reference.segmentIndex], end: points[reference.segmentIndex + 1] }
      : null;
  }

  if (getEntityKind(entity) !== "line") {
    return null;
  }

  const points = getEntityPoints(entity);
  return points.length >= 2
    ? { start: points[0], end: points[1] }
    : null;
}

function setConstraintGroupOffset(state, groupKey, offset) {
  if (!state.constraintGroupOffsets || !groupKey || !offset) {
    return false;
  }

  const x = Number(offset.x);
  const y = Number(offset.y);
  if (!Number.isFinite(x) || !Number.isFinite(y)) {
    return false;
  }

  state.constraintGroupOffsets.set(groupKey, { x, y });
  return true;
}

function pruneConstraintGroupOffsets(state) {
  if (!state.constraintGroupOffsets || state.constraintGroupOffsets.size === 0) {
    return;
  }

  const activeGroupKeys = new Set(getConstraintGlyphGroups(state).map(group => group.key));
  for (const groupKey of Array.from(state.constraintGroupOffsets.keys())) {
    if (!activeGroupKeys.has(groupKey)) {
      state.constraintGroupOffsets.delete(groupKey);
    }
  }
}

export function getConstraintGlyphGroupHit(state, screenPoint) {
  if (!screenPoint) {
    return null;
  }

  let nearestHit = null;
  for (const group of getVisibleConstraintGlyphGroups(state)) {
    const itemHit = getConstraintGlyphItemHit(group, screenPoint);
    const distance = itemHit
      ? itemHit.distance
      : getConstraintGlyphGroupScreenDistance(group, screenPoint);
    if (distance > CONSTRAINT_GROUP_HIT_PADDING) {
      continue;
    }

    if (!nearestHit || distance < nearestHit.distance) {
      nearestHit = {
        group,
        target: itemHit ? createConstraintTarget(itemHit.constraint) : null,
        distance
      };
    }
  }

  return nearestHit;
}

function getConstraintGlyphItemHit(group, screenPoint) {
  if (!group || !Array.isArray(group.constraints) || !screenPoint) {
    return null;
  }

  let nearestHit = null;
  for (let index = 0; index < group.constraints.length; index += 1) {
    const constraint = group.constraints[index];
    const point = getConstraintGlyphItemPoint(group, index);
    const rect = {
      minX: point.x - CONSTRAINT_GLYPH_SIZE / 2,
      minY: point.y - CONSTRAINT_GLYPH_SIZE / 2,
      maxX: point.x + CONSTRAINT_GLYPH_SIZE / 2,
      maxY: point.y + CONSTRAINT_GLYPH_SIZE / 2
    };
    const dx = Math.max(0, rect.minX - screenPoint.x, screenPoint.x - rect.maxX);
    const dy = Math.max(0, rect.minY - screenPoint.y, screenPoint.y - rect.maxY);
    const distance = Math.hypot(dx, dy);
    if (!nearestHit || distance < nearestHit.distance) {
      nearestHit = { constraint, distance };
    }
  }

  return nearestHit;
}

function getConstraintGlyphGroupScreenDistance(group, screenPoint) {
  if (!group || !group.rect || !screenPoint) {
    return Number.POSITIVE_INFINITY;
  }

  const dx = Math.max(0, group.rect.minX - screenPoint.x, screenPoint.x - group.rect.maxX);
  const dy = Math.max(0, group.rect.minY - screenPoint.y, screenPoint.y - group.rect.maxY);
  return Math.hypot(dx, dy);
}

function isPointInScreenRect(point, rect) {
  return point
    && rect
    && point.x >= rect.minX
    && point.x <= rect.maxX
    && point.y >= rect.minY
    && point.y <= rect.maxY;
}

function getScreenSegmentRectEntryPoint(start, end, rect) {
  if (!start || !end || !rect) {
    return null;
  }

  const dx = end.x - start.x;
  const dy = end.y - start.y;
  if (Math.hypot(dx, dy) <= CONSTRAINT_LEADER_MIN_DISTANCE) {
    return null;
  }

  const candidates = [];
  addRectIntersectionCandidate(candidates, start, dx, dy, rect, "x", rect.minX);
  addRectIntersectionCandidate(candidates, start, dx, dy, rect, "x", rect.maxX);
  addRectIntersectionCandidate(candidates, start, dx, dy, rect, "y", rect.minY);
  addRectIntersectionCandidate(candidates, start, dx, dy, rect, "y", rect.maxY);
  candidates.sort((first, second) => first.t - second.t);

  return candidates.length > 0 ? candidates[0].point : null;
}

function addRectIntersectionCandidate(candidates, start, dx, dy, rect, axis, value) {
  const denominator = axis === "x" ? dx : dy;
  if (Math.abs(denominator) <= 0.000001) {
    return;
  }

  const t = (value - (axis === "x" ? start.x : start.y)) / denominator;
  if (t <= 0 || t > 1) {
    return;
  }

  const point = {
    x: start.x + dx * t,
    y: start.y + dy * t
  };
  if (point.x < rect.minX - 0.000001
    || point.x > rect.maxX + 0.000001
    || point.y < rect.minY - 0.000001
    || point.y > rect.maxY + 0.000001) {
    return;
  }

  candidates.push({ t, point });
}

function startConstraintGroupDrag(state, candidate, screenPoint) {
  if (!candidate || !candidate.constraintGroupKey || !state.showAllConstraints) {
    return false;
  }

  const anchorScreenPoint = candidate.constraintGroupAnchorScreenPoint;
  if (!anchorScreenPoint) {
    return false;
  }

  state.constraintGroupDrag = {
    pointerId: candidate.pointerId,
    groupKey: candidate.constraintGroupKey,
    anchorScreenPoint,
    startScreenPoint: candidate.screenPoint,
    currentScreenPoint: screenPoint
  };
  updateConstraintGroupDrag(state, screenPoint);
  return true;
}

function updateConstraintGroupDrag(state, screenPoint) {
  const drag = state.constraintGroupDrag;
  if (!drag || !screenPoint) {
    return false;
  }

  drag.currentScreenPoint = screenPoint;
  return setConstraintGroupOffset(state, drag.groupKey, {
    x: screenPoint.x - drag.anchorScreenPoint.x,
    y: screenPoint.y - drag.anchorScreenPoint.y
  });
}

function getTangentContactPoint(document, constraint) {
  if (getSketchReferenceKeys(constraint).length !== 2) return null;
  const onCurve = (curve, point) => {
    if (!curve || !["circle", "arc"].includes(curve.kind)
      || Math.abs(distanceBetweenWorldPoints(curve.center, point) - curve.radius) > WORLD_GEOMETRY_TOLERANCE) return false;
    if (curve.kind === "circle") return true;
    const angle = Math.atan2(point.y - curve.center.y, point.x - curve.center.x) * 180 / Math.PI;
    return isAngleOnArc(angle, getEntityStartAngle(curve.entity), getEntityEndAngle(curve.entity));
  };
  const pair = getPreviewLineAndCircleLikeReferences(document, constraint);
  if (pair) {
    const dx = pair.line.end.x - pair.line.start.x;
    const dy = pair.line.end.y - pair.line.start.y;
    const length = Math.hypot(dx, dy);
    if (length <= WORLD_GEOMETRY_TOLERANCE) return null;
    const along = ((pair.circle.center.x - pair.line.start.x) * dx
      + (pair.circle.center.y - pair.line.start.y) * dy) / length;
    if (along < -WORLD_GEOMETRY_TOLERANCE || along > length + WORLD_GEOMETRY_TOLERANCE) return null;
    const point = { x: pair.line.start.x + along * dx / length, y: pair.line.start.y + along * dy / length };
    return onCurve(pair.circle, point) ? point : null;
  }

  const curves = getTwoPreviewCircleLikeReferences(document, constraint);
  if (!curves) return null;
  const distance = distanceBetweenWorldPoints(curves.first.center, curves.second.center);
  if (distance <= WORLD_GEOMETRY_TOLERANCE) return null;
  const ux = (curves.second.center.x - curves.first.center.x) / distance;
  const uy = (curves.second.center.y - curves.first.center.y) / distance;
  // Internal contact may lie on either side of the smaller circle's center.
  for (const sign of [1, -1]) {
    const point = { x: curves.first.center.x + sign * ux * curves.first.radius,
      y: curves.first.center.y + sign * uy * curves.first.radius };
    if (onCurve(curves.first, point) && onCurve(curves.second, point)) return point;
  }
  return null;
}

function getConstraintAnchorPoint(state, constraint) {
  const referenceKeys = getSketchReferenceKeys(constraint);
  if (getSketchConstraintKind(constraint) === "midpoint" && referenceKeys.length === 3)
    return resolveSketchReferencePoint(state, referenceKeys[0]);
  const points = referenceKeys
    .map(key => resolveSketchReferencePoint(state, key) || resolveSketchEntityAnchorPoint(state, key))
    .filter(point => point !== null);
  if (points.length === 0) {
    return null;
  }

  const sum = points.reduce((total, point) => ({
    x: total.x + point.x,
    y: total.y + point.y
  }), { x: 0, y: 0 });
  return {
    x: sum.x / points.length,
    y: sum.y / points.length
  };
}

function drawConstraintGlyph(state, icon, point, constraint) {
  if (!icon) {
    return;
  }

  const { context } = state;
  const stateText = getSketchConstraintState(constraint);
  const selected = state.selectedKeys && state.selectedKeys.has(`${CONSTRAINT_KEY_PREFIX}${getSketchItemId(constraint)}`);
  context.save();
  context.fillStyle = selected
    ? "rgba(14, 165, 233, 0.82)"
    : stateText === "unsatisfied"
    ? "rgba(127, 29, 29, 0.78)"
    : "rgba(51, 65, 85, 0.82)";
  context.strokeStyle = selected ? "#bae6fd" : stateText === "unsatisfied" ? "#f87171" : "#64748b";
  context.lineWidth = selected ? 1.35 : 1;
  context.setLineDash([]);
  context.beginPath();
  context.rect(point.x - 8, point.y - 8, 16, 16);
  context.fill();
  context.stroke();
  drawConstraintGlyphIcon(
    context,
    state.constraintIcons?.[icon],
    point,
    selected ? "#ffffff" : stateText === "unsatisfied" ? "#fecaca" : "#e2e8f0"
  );
  context.restore();
}

export function compileConstraintIcons(icons) {
  return Object.fromEntries(Object.entries(icons).map(([kind, shape]) => [kind, {
    outline: new Path2D(shape.outline),
    fill: shape.fill ? new Path2D(shape.fill) : null
  }]));
}

export function drawConstraintGlyphIcon(context, shape, point, color) {
  if (!shape) return;
  context.save();
  context.translate(point.x - 6, point.y - 6);
  context.scale(0.5, 0.5);
  context.strokeStyle = color;
  context.fillStyle = color;
  context.lineWidth = 1.6;
  context.lineCap = "round";
  context.lineJoin = "round";
  context.stroke(shape.outline);
  if (shape.fill) context.fill(shape.fill);
  context.restore();
}

export function getConstraintGlyphIcon(kind) {
  switch (kind) {
    case "offset":
      return "offset";
    case "pointonline":
    case "pointoncircle":
    case "collinear":
    case "coincident":
      return "coincident";
    case "concentric":
      return "concentric";
    case "parallel":
      return "parallel";
    case "tangent":
      return "tangent";
    case "normal":
      return "normal";
    case "symmetric":
      return "symmetric";
    case "horizontal":
      return "horizontal";
    case "vertical":
      return "vertical";
    case "perpendicular":
      return "perpendicular";
    case "equal":
      return "equal";
    case "midpoint":
      return "midpoint";
    case "fix":
      return "fix";
    default:
      return "";
  }
}

export function getConstraintGlyphText(kind) {
  return getConstraintGlyphIcon(kind);
}

function updateDimensionInputs(state, dimensions) {
  const overlay = state.dimensionOverlay;
  if (!overlay) {
    return;
  }

  const activeKeys = new Set(dimensions.map(dimension => dimension.key));
  for (const key of Array.from(state.dimensionInputs.keys())) {
    if (!activeKeys.has(key)) {
      const input = state.dimensionInputs.get(key);
      input.dimensionSymbol?.remove();
      input.remove();
      state.dimensionInputs.delete(key);
    }
  }

  state.visibleDimensionKeys = getDimensionKeys(dimensions);
  const focusedInput = getFocusedDimensionInput(state);
  const focusedDimensionKey = focusedInput && state.dimensionInputs.has(focusedInput.dataset.dimensionKey)
    ? focusedInput.dataset.dimensionKey
    : null;
  const activeResolution = resolveActiveDimensionKey(
    dimensions,
    state.activeDimensionKey,
    state.pendingDimensionFocusKey,
    focusedDimensionKey);
  state.activeDimensionKey = activeResolution.activeKey;
  state.pendingDimensionFocusKey = activeResolution.pendingKey;

  for (const dimension of dimensions) {
    const input = getOrCreateDimensionInput(state, dimension);
    const lockedValue = getLockedDraftDimensionValue(state, dimension.key);
    const hasLockedValue = Number.isFinite(lockedValue);
    const displayValue = hasLockedValue
      ? formatDimensionValue(lockedValue)
      : formatDimensionValue(dimension.value);

    const isFocused = document.activeElement === input;
    const isEditing = input.dataset.dimensionEditing === "true";
    const isActiveDimension = dimension.key === state.activeDimensionKey || dimension.key === focusedDimensionKey;
    if (shouldRefreshDimensionInputValue(isFocused, hasLockedValue, isEditing)) {
      input.value = displayValue;
      if (shouldAutoSelectDimensionInputValue(isFocused, hasLockedValue, isEditing, isActiveDimension)) {
        selectInputText(input);
      }
    }

    input.dataset.dimensionKey = dimension.key;
    input.dataset.dimensionLabel = dimension.label;
    const inputPoint = clampDimensionInputScreenPoint(state, dimension.point,
      dimension.key === "diameter" ? 64 : DEFAULT_DIMENSION_INPUT_SCREEN_MARGIN_X);
    input.style.left = `${inputPoint.x}px`;
    input.style.top = `${inputPoint.y}px`;
    if (input.dimensionSymbol) {
      input.dimensionSymbol.style.left = `${inputPoint.x - input.getBoundingClientRect().width / 2 - 9}px`;
      input.dimensionSymbol.style.top = `${inputPoint.y}px`;
    }
    input.classList.toggle("drawing-dimension-input-active", isActiveDimension);
  }

  focusActiveDimensionInputIfNeeded(state, dimensions);
}

export function clampDimensionInputScreenPoint(
  state,
  point,
  marginX = DEFAULT_DIMENSION_INPUT_SCREEN_MARGIN_X,
  marginY = DEFAULT_DIMENSION_INPUT_SCREEN_MARGIN_Y) {
  return getClampedDimensionInputScreenPoint(point, getCanvasCssSize(state), marginX, marginY);
}

function focusActiveDimensionInputIfNeeded(state, dimensions) {
  const focusedInput = getFocusedDimensionInput(state);
  if (focusedInput && state.dimensionInputs.has(focusedInput.dataset.dimensionKey)) {
    state.activeDimensionKey = focusedInput.dataset.dimensionKey || null;
    markActiveDimensionInput(state, focusedInput);
    return;
  }

  const activeKey = getDefaultActiveDimensionKey(dimensions, state.activeDimensionKey);
  if (!activeKey) {
    return;
  }

  const activeInput = state.dimensionInputs.get(activeKey);
  if (!activeInput || document.activeElement === activeInput) {
    return;
  }

  focusDimensionInput(state, activeInput, true);
}

function getOrCreateDimensionInput(state, dimension) {
  let input = state.dimensionInputs.get(dimension.key);
  if (input) {
    return input;
  }

  input = document.createElement("input");
  input.type = "number";
  input.step = "0.001";
  input.inputMode = "decimal";
  input.className = "drawing-dimension-input";
  input.style.pointerEvents = "auto";
  input.style.zIndex = "5";
  input.title = dimension.label;
  input.setAttribute("aria-label", dimension.label);
  input.addEventListener("pointerdown", event => {
    event.stopPropagation();
    focusDimensionInput(state, input, false);
  });
  input.addEventListener("pointerup", event => {
    event.stopPropagation();
  });
  input.addEventListener("click", event => {
    event.stopPropagation();
  });
  input.addEventListener("focus", () => {
    clearDimensionInputSkipNextCommit(input);
    setActiveDimensionInput(state, input);
  });
  input.addEventListener("blur", () => {
    const skipNextBlurCommit = input.dataset.skipNextBlurCommit === "true";
    input.dataset.skipNextBlurCommit = "false";
    if (shouldCommitDimensionInputOnBlur(
      state.suppressDimensionInputCommit,
      skipNextBlurCommit,
      input.dataset.dimensionEditing === "true")) {
      commitDimensionInputValue(state, input);
    }
    if (state.activeDimensionKey === input.dataset.dimensionKey) {
      state.activeDimensionKey = null;
    }
    input.classList.remove("drawing-dimension-input-active");
  });
  input.addEventListener("input", () => {
    clearDimensionInputSkipNextCommit(input);
    input.dataset.dimensionEditing = "true";
    commitDimensionInputValue(state, input, true);
  });
  input.addEventListener("keydown", event => handleDimensionInputKeyDown(state, input, event));
  input.addEventListener("change", () => {
    const skipNextChangeCommit = input.dataset.skipNextChangeCommit === "true";
    input.dataset.skipNextChangeCommit = "false";
    if (shouldCommitDimensionInputOnChange(skipNextChangeCommit, input.dataset.dimensionEditing === "true")) {
      commitDimensionInputValue(state, input);
    }
  });

  state.dimensionOverlay.appendChild(input);
  if (dimension.key === "diameter") {
    const symbol = document.createElement("span");
    symbol.className = "drawing-dimension-symbol";
    symbol.textContent = "\u2300";
    symbol.setAttribute("aria-hidden", "true");
    state.dimensionOverlay.appendChild(symbol);
    input.dimensionSymbol = symbol;
  }
  state.dimensionInputs.set(dimension.key, input);
  return input;
}

function handleDimensionInputKeyDown(state, input, event) {
  event.stopPropagation();

  if (isDimensionTypingKey(event)
    && shouldAutoSelectDimensionInputValue(
      document.activeElement === input,
      Number.isFinite(getLockedDraftDimensionValue(state, input.dataset.dimensionKey)),
      input.dataset.dimensionEditing === "true",
      state.activeDimensionKey === input.dataset.dimensionKey || document.activeElement === input)) {
    selectInputText(input);
    input.dataset.dimensionEditing = "true";
    return;
  }

  if (event.key === "Enter") {
    if (state.toolDraft?.centerlineReferenceKey && input.dataset.dimensionKey === 'width'
      && input.dataset.dimensionEditing !== 'true' && !Number.isFinite(state.toolDraft.dimensionValues.width)) {
      if (commitLineSlot(state)) focusCanvasWithoutDimensionCommit(state);
      updateDebugAttributes(state);
      draw(state);
      event.preventDefault();
      return;
    }
    // Enter on an untouched readout accepts the acquired snap. Parsing its
    // rounded display as a keyed value would move the endpoint off that snap.
    const acceptedUneditedSnap = input.dataset.dimensionEditing !== 'true'
      && !Number.isFinite(getLockedDraftDimensionValue(state, input.dataset.dimensionKey))
      && getCreationSnapIntents(state, state.hoveredTarget, state.toolDraft?.previewPoint).length > 0;
    if (!acceptedUneditedSnap && !commitDimensionInputValue(state, input)) {
      event.preventDefault();
      return;
    }
    const dimensions = getVisibleDimensionDescriptors(state);
    if (isLastDimensionInput(dimensions, input)) {
      if (commitCurrentSketchTool(state) || commitCurrentModifyTool(state)) {
        focusCanvasWithoutDimensionCommit(state);
        updateDebugAttributes(state);
        draw(state);
      } else if (advanceCurrentSketchToolPoint(state)) {
        updateDebugAttributes(state);
        draw(state);
      }
    } else {
      focusDimensionInputByKey(state, getNextDimensionKey(dimensions, input.dataset.dimensionKey, false), true);
    }
    event.preventDefault();
  } else if (event.key === "Escape") {
    cancelActiveTool(state);
    focusCanvasWithoutDimensionCommit(state);
    event.preventDefault();
  } else if (event.key === "Tab") {
    input.dataset.dimensionEditing = "false";
    input.dataset.skipNextBlurCommit = "true";
    input.dataset.skipNextChangeCommit = "true";
    const nextKey = getNextDimensionKey(getVisibleDimensionDescriptors(state), input.dataset.dimensionKey, event.shiftKey);
    focusDimensionInputByKey(
      state,
      nextKey,
      true,
      true);
    event.preventDefault();
  }
}

function commitDimensionInputValue(state, input, live = false) {
  const text = String(input.value || "").trim();
  if (state.toolDraft?.centerlineReferenceKey && input.dataset.dimensionKey === 'width') {
    state.toolDraft.slotWidthInputInvalid = !text || !Number.isFinite(Number(text)) || Number(text) <= WORLD_GEOMETRY_TOLERANCE;
  }
  if (!text) {
    input.dataset.dimensionEditing = live ? "true" : "false";
    if (clearDraftDimensionValue(state, input.dataset.dimensionKey)) {
      updateDebugAttributes(state);
      draw(state);
      return true;
    }

    return false;
  }

  if (text === "-" || text === "." || text === "-.") {
    input.dataset.dimensionEditing = "true";
    return false;
  }

  const value = Number(text);
  if (!applyDraftDimensionValue(state, input.dataset.dimensionKey, value)) {
    input.dataset.dimensionEditing = "true";
    return false;
  }

  input.dataset.dimensionEditing = live ? "true" : "false";
  updateDebugAttributes(state);
  draw(state);
  return true;
}

function setActiveDimensionInput(state, input) {
  state.activeDimensionKey = input.dataset.dimensionKey || null;
  markActiveDimensionInput(state, input);
  selectInputText(input);
}

function markActiveDimensionInput(state, input) {
  for (const candidate of state.dimensionInputs.values()) {
    candidate.classList.toggle("drawing-dimension-input-active", candidate === input);
  }
}

function getFocusedDimensionInput(state) {
  const activeElement = document.activeElement;
  if (!activeElement || !activeElement.dataset) {
    return null;
  }

  return state.dimensionInputs.get(activeElement.dataset.dimensionKey) === activeElement
    ? activeElement
    : null;
}

function focusDimensionInputByKey(state, key, selectContents, clearLock = false) {
  const input = key ? state.dimensionInputs.get(key) : null;
  if (input) {
    focusDimensionInput(state, input, selectContents, clearLock);
  }
}

function focusDimensionInput(state, input, selectContents, clearLock = false) {
  if (!input) {
    return;
  }

  state.activeDimensionKey = input.dataset.dimensionKey || null;
  if (clearLock && clearDraftDimensionValue(state, state.activeDimensionKey)) {
    input.dataset.dimensionEditing = "false";
  }
  focusElement(input);
  if (selectContents) {
    selectInputText(input);
  }
  setActiveDimensionInput(state, input);
}

function focusCanvasWithoutDimensionCommit(state) {
  markDimensionInputsToSkipNextBlurCommit(state);
  state.suppressDimensionInputCommit = true;
  try {
    focusCanvas(state.canvas);
  } finally {
    state.suppressDimensionInputCommit = false;
  }
}

export function markDimensionInputsToSkipNextBlurCommit(state) {
  markDimensionInputCollectionToSkipNextCommit(state.dimensionInputs);
  markDimensionInputCollectionToSkipNextCommit(state.persistentDimensionInputs);
}

function clearDimensionInputSkipNextCommit(input) {
  if (!input || !input.dataset) {
    return;
  }

  input.dataset.skipNextBlurCommit = "false";
  input.dataset.skipNextChangeCommit = "false";
}

function selectInputText(input) {
  if (!input || typeof input.select !== "function") {
    return;
  }

  try {
    input.select();
  } catch {
  }
}

function isDimensionTypingKey(event) {
  if (!event || event.ctrlKey || event.metaKey || event.altKey || event.key.length !== 1) {
    return false;
  }

  return /[0-9.+-]/.test(event.key);
}

function isLastDimensionInput(dimensions, input) {
  if (!input || !Array.isArray(dimensions) || dimensions.length === 0) {
    return false;
  }

  const key = input.dataset.dimensionKey;
  return dimensions[dimensions.length - 1].key === key;
}

function clearDimensionInputs(state) {
  if (!state.dimensionInputs) {
    return;
  }

  for (const input of state.dimensionInputs.values()) {
    input.dimensionSymbol?.remove();
    input.remove();
  }

  state.dimensionInputs.clear();
  state.activeDimensionKey = null;
  state.pendingDimensionFocusKey = null;
  state.visibleDimensionKeys = [];
}

export function clearTransientDimensionInputs(state) {
  markDimensionInputsToSkipNextBlurCommit(state);
  clearDimensionInputEditState(state);
  clearDimensionInputs(state);
}

function clearDimensionInputEditState(state) {
  if (!state.dimensionInputs) {
    return;
  }

  for (const input of state.dimensionInputs.values()) {
    input.dataset.dimensionEditing = "false";
  }
}

function drawFloatingDimensionLabel(state, label, point, style = null) {
  if (!label) {
    return;
  }

  const { context } = state;
  context.save();
  context.font = "650 12px Segoe UI, system-ui, sans-serif";
  context.textBaseline = "middle";
  context.textAlign = "center";

  const metrics = context.measureText(label);
  const width = Math.ceil(metrics.width) + 10;
  const height = 20;
  const x = point.x - width / 2;
  const y = point.y - height / 2;

  context.fillStyle = "rgba(15, 23, 42, 0.88)";
  context.strokeStyle = style && style.strokeStyle ? style.strokeStyle : "#38bdf8";
  context.lineWidth = 1;
  context.setLineDash([]);
  if (style && style.glow) {
    context.shadowColor = "rgba(125, 211, 252, 0.5)";
    context.shadowBlur = 8;
  }

  context.beginPath();
  context.roundRect(x, y, width, height, 3);
  context.fill();
  context.stroke();

  context.fillStyle = style && style.textStyle ? style.textStyle : "#7dd3fc";
  context.fillText(label, point.x, point.y + 0.5);
  context.restore();
}

function buildEntityPath(state, entity) {
  const kind = getEntityKind(entity);

  switch (kind) {
    case "line":
      return buildLinePath(state, entity);
    case "polyline":
      return buildPolylinePath(state, entity);
    case "polygon":
      return buildPolygonPath(state, entity);
    case "spline":
      return buildPolylinePath(state, entity);
    case "circle":
      return buildCirclePath(state, entity);
    case "arc":
      return buildArcPath(state, entity);
    case "ellipse":
      return buildEllipsePath(state, entity);
    default:
      return false;
  }
}

function buildLinePath(state, entity) {
  const points = getEntityPoints(entity);
  if (points.length < 2) {
    return false;
  }

  const start = worldToScreen(state, points[0]);
  const end = worldToScreen(state, points[1]);

  state.context.beginPath();
  state.context.moveTo(start.x, start.y);
  state.context.lineTo(end.x, end.y);
  return true;
}

function buildPolylinePath(state, entity) {
  const points = getEntityPoints(entity);
  if (points.length < 2) {
    return false;
  }

  const first = worldToScreen(state, points[0]);
  state.context.beginPath();
  state.context.moveTo(first.x, first.y);

  for (let index = 1; index < points.length; index += 1) {
    const screenPoint = worldToScreen(state, points[index]);
    state.context.lineTo(screenPoint.x, screenPoint.y);
  }

  return true;
}

function buildPolygonPath(state, entity) {
  const points = getEntityPoints(entity);
  if (points.length < 3) {
    return false;
  }

  const first = worldToScreen(state, points[0]);
  state.context.beginPath();
  state.context.moveTo(first.x, first.y);

  for (let index = 1; index < points.length; index += 1) {
    const screenPoint = worldToScreen(state, points[index]);
    state.context.lineTo(screenPoint.x, screenPoint.y);
  }

  state.context.closePath();
  return true;
}

function buildPolylineSegmentPath(state, entity, segmentIndex) {
  const points = getEntityPoints(entity);
  if (segmentIndex < 0 || segmentIndex >= points.length - 1) {
    return false;
  }

  const start = worldToScreen(state, points[segmentIndex]);
  const end = worldToScreen(state, points[segmentIndex + 1]);

  state.context.beginPath();
  state.context.moveTo(start.x, start.y);
  state.context.lineTo(end.x, end.y);
  return true;
}

function buildCirclePath(state, entity) {
  const center = getEntityCenter(entity);
  const radius = getEntityRadius(entity);

  if (!center || !isFinitePositive(radius)) {
    return false;
  }

  const screenCenter = worldToScreen(state, center);
  const screenRadius = radius * state.view.scale;

  state.context.beginPath();
  state.context.arc(screenCenter.x, screenCenter.y, screenRadius, 0, Math.PI * 2);
  return true;
}

function buildArcPath(state, entity) {
  const points = getArcWorldPoints(entity);
  if (points.length < 2) {
    return false;
  }

  const first = worldToScreen(state, points[0]);
  state.context.beginPath();
  state.context.moveTo(first.x, first.y);

  for (let index = 1; index < points.length; index += 1) {
    const screenPoint = worldToScreen(state, points[index]);
    state.context.lineTo(screenPoint.x, screenPoint.y);
  }

  return true;
}

function buildEllipsePath(state, entity) {
  const points = getEllipseWorldPointsFromEntity(entity);
  if (points.length < 2) {
    return false;
  }

  const first = worldToScreen(state, points[0]);
  state.context.beginPath();
  state.context.moveTo(first.x, first.y);

  for (let index = 1; index < points.length; index += 1) {
    const screenPoint = worldToScreen(state, points[index]);
    state.context.lineTo(screenPoint.x, screenPoint.y);
  }

  return true;
}

function pasteAim(state, screenPoint) {
  const paste = state.paste;
  if (!paste || paste.pending) return;
  const scene = paste.picking
    ? { ...state, document: paste.document, view: pasteView(state.view, paste.delta) }
    : state;
  // Dimension text and constraint glyphs aren't geometry. Locked geometry is
  // a valid destination because snapping here never adds a constraint to it.
  const { nearestPointHit: point, nearestEdgeHit: edge } =
    getNearestEntityHits(scene, screenPoint, null, false, true);
  const origin = { x: 0, y: 0 };
  let snapped = null;
  if (point && point.distance <= SNAP_POINT_TOLERANCE)
    snapped = getTargetWorldSnapPoint(point.target);
  else if (!paste.picking && distanceBetweenScreenPoints(worldToScreen(scene, origin), screenPoint) <= SNAP_POINT_TOLERANCE)
    snapped = origin;
  else if (edge && edge.distance <= HIT_TEST_TOLERANCE)
    snapped = getTargetWorldSnapPoint(edge.target);
  aimPaste(paste, snapped ?? screenToWorld(scene, screenPoint), !!snapped);
}

function positionPastePreview(state, index) {
  const paste = state.paste;
  if (!paste || paste.pending || !Number.isInteger(index) || index < 0 || index > 9) return;
  const viewport = getClearCanvasViewport(state);
  const center = { x: viewport.x + viewport.width / 2, y: viewport.y + viewport.height / 2 };
  paste.pointerId = null;
  paste.picking = false;
  paste.anchor = pasteAnchor(paste.bounds, index === 9 ? 4 : index);
  if (index === 9) {
    // Moving to the widget often leaves the ghost under the widget. Pick on
    // the original if visible, or center it when pasting into a different view.
    const p = worldToScreen(state, paste.anchor);
    const visible = Math.abs(p.x - center.x) < viewport.width / 2 && Math.abs(p.y - center.y) < viewport.height / 2;
    aimPaste(paste, visible ? paste.anchor : screenToWorld(state, center), false);
    paste.picking = true;
  } else if (state.pointerScreenPoint) {
    pasteAim(state, state.pointerScreenPoint);
  } else {
    aimPaste(paste, screenToWorld(state, center), false);
  }
}

function finishPasteClick(state, screenPoint) {
  const paste = state.paste;
  paste.pointerId = null;
  const { width, height } = getCanvasCssSize(state);
  if (paste.pending || screenPoint.x < 0 || screenPoint.y < 0 || screenPoint.x >= width || screenPoint.y >= height) return;
  pasteAim(state, screenPoint);
  if (paste.picking) {
    paste.picking = false;
    paste.snapped = false;
    invokeDotNet(state, "OnSketchToolFeedback", "Anchor set. Place the copy.");
  } else {
    paste.pending = true;
    const result = invokeDotNet(state, "OnPasteRequested", paste.ticket, paste.delta.x, paste.delta.y);
    Promise.resolve(result).then(accepted => {
      if (!accepted && state.paste === paste) paste.pending = false;
    }, () => { paste.pending = false; });
  }
  draw(state);
}

function drawPastePreview(state) {
  const { paste, context } = state;
  if (!paste) return;
  const scene = { ...state, document: paste.document, view: pasteView(state.view, paste.delta) };
  const style = { strokeStyle: canvasInk(state, "#66d9ff", "#005a75"), lineWidth: 2, lineDash: [6, 3] };
  for (const entity of getDocumentEntities(paste.document)) drawEntity(scene, entity, style);
  const { x, y } = worldToScreen(scene, paste.anchor);
  context.save();
  context.strokeStyle = paste.snapped ? canvasInk(state, "#6aefab", "#006335") : canvasInk(state, "#ffc56c", "#805000");
  context.lineWidth = 2;
  context.beginPath();
  if (paste.snapped) context.rect(x - 6, y - 6, 12, 12);
  else context.arc(x, y, 6, 0, Math.PI * 2);
  context.moveTo(x - 11, y);
  context.lineTo(x + 11, y);
  context.moveTo(x, y - 11);
  context.lineTo(x, y + 11);
  context.stroke();
  context.restore();
}

function handlePointerMove(state, event) {
  if (state.disposed) {
    return;
  }

  const screenPoint = getPointerScreenPoint(state, event);
  state.pointerScreenPoint = screenPoint;

  if (state.cornerDrag?.pointerId === event.pointerId) {
    updateCornerDrag(state, screenPoint);
    event.preventDefault();
    return;
  }

  if (state.cornerPreview?.handle) {
    const overHandle = distanceBetweenScreenPoints(screenPoint, worldToScreen(state, state.cornerPreview.handle)) <= 14;
    state.canvas.style.cursor = overHandle ? "ew-resize" : "";
    if (overHandle) state.canvas.title = "Drag horizontally to adjust corner size";
    else state.canvas.removeAttribute("title");
  }

  if (state.panning && state.lastPointerScreen) {
    state.view.offsetX += screenPoint.x - state.lastPointerScreen.x;
    state.view.offsetY += screenPoint.y - state.lastPointerScreen.y;
    state.lastPointerScreen = screenPoint;
    event.preventDefault();
    updateDebugAttributes(state);
    draw(state);
    return;
  }

  if (state.paste) {
    pasteAim(state, screenPoint);
    draw(state);
    return;
  }

  if (state.geometryDrag && state.geometryDrag.pointerId === event.pointerId) {
    updateGeometryDrag(state, screenPoint, event);
    event.preventDefault();
    updateDebugAttributes(state);
    draw(state);
    return;
  }

  if (state.constraintGroupDrag && state.constraintGroupDrag.pointerId === event.pointerId) {
    updateConstraintGroupDrag(state, screenPoint);
    event.preventDefault();
    updateDebugAttributes(state);
    draw(state);
    return;
  }

  if (isDimensionTool(state)) {
    const nearestTarget = findNearestTarget(state, screenPoint);
    setHoveredTarget(state, nearestTarget);
    if (state.dimensionDraft && state.dimensionDraft.complete) {
      state.dimensionDraft.anchorPoint = screenToWorld(state, screenPoint);
    }

    if (state.clickCandidate) {
      const moveDistance = distanceBetweenScreenPoints(screenPoint, state.clickCandidate.screenPoint);
      if (moveDistance > CLICK_MOVE_TOLERANCE) {
        state.clickCandidate.cancelled = true;
      }
    }

    updateDebugAttributes(state);
    draw(state);
    return;
  }

  if (isPowerTrimTool(state) || isSplitAtPointTool(state) || isConstructionTool(state)) {
    const nearestTarget = isPowerTrimTool(state)
      ? findNearestPowerTrimTarget(state, screenPoint)
      : findNearestTarget(state, screenPoint);
    if (setHoveredTarget(state, nearestTarget)) {
      draw(state);
    }

    if (isPowerTrimTool(state) && state.powerTrimDrag && state.powerTrimDrag.pointerId === event.pointerId) {
      updatePowerTrimDrag(state, screenPoint);
      event.preventDefault();
      updateDebugAttributes(state);
      draw(state);
      return;
    }

    if (state.clickCandidate) {
      const moveDistance = distanceBetweenScreenPoints(screenPoint, state.clickCandidate.screenPoint);
      if (moveDistance > CLICK_MOVE_TOLERANCE) {
        state.clickCandidate.cancelled = true;
        if (isPowerTrimTool(state) && state.clickCandidate.pointerId === event.pointerId) {
          startPowerTrimDrag(state, state.clickCandidate, screenPoint);
          event.preventDefault();
          updateDebugAttributes(state);
          draw(state);
          return;
        }
      }
    }

    return;
  }

  const sketchTool = getSketchCreationTool(state);
  const modifyTool = getModifyTool(state);
  if (sketchTool || modifyTool) {
    const addSplinePointSketchTool = isAddSplinePointSketchTool(sketchTool);
    const nearestTarget = modifyTool === "addsplinepoint"
      ? findNearestSelectedSplineTarget(state, screenPoint)
      : addSplinePointSketchTool
        ? findNearestSplineTarget(state, screenPoint)
        : findNearestTarget(state, screenPoint);
    setHoveredTarget(state, nearestTarget);

    if (sketchTool && !state.clickCandidate?.creationTool && !addSplinePointSketchTool && tryToggleSketchChainToolAtPoint(state, screenPoint, nearestTarget)) {
      updateDebugAttributes(state);
      draw(state);
      return;
    }

    if (modifyTool === "addsplinepoint" || addSplinePointSketchTool) {
      state.toolDraft = state.toolDraft || createEmptyToolDraft();
      state.toolDraft.points = [];
      state.toolDraft.previewPoint = getAddSplinePointPickPoint(nearestTarget);
      updateDebugAttributes(state);
      draw(state);
    } else if (modifyTool === "offset") {
      state.toolDraft = state.toolDraft || createEmptyToolDraft();
      state.toolDraft.previewPoint = getSketchWorldPoint(state, screenPoint, nearestTarget, event, modifyTool);
      applyLockedDraftDimensions(state);
      updateDebugAttributes(state);
      draw(state);
    } else if (state.toolDraft && state.toolDraft.points.length > 0) {
      state.toolDraft.keyedQuadrantTarget = null;
      state.toolDraft.previewPoint = sketchTool === 'slot' && state.toolDraft.centerlineReferenceKey
        ? screenToWorld(state, screenPoint)
        : getSketchWorldPoint(state, screenPoint, nearestTarget, event, sketchTool || modifyTool);
      if (sketchTool === "tangentarc") {
        state.toolDraft.keyedQuadrantTarget = remapKeyedArcQuadrant(nearestTarget,
          state.toolDraft.points, state.toolDraft.previewPoint, state.toolDraft.previewPoint);
      }
      if (sketchTool) {
        applyLockedDraftDimensions(state);
      }
      if (modifyTool) {
        applyLockedDraftDimensions(state);
      }
      updateDebugAttributes(state);
      draw(state);
    } else if (nearestTarget || sketchTool) {
      draw(state);
    }

    if (state.clickCandidate && !state.clickCandidate.creationTool) {
      const moveDistance = distanceBetweenScreenPoints(screenPoint, state.clickCandidate.screenPoint);
      if (moveDistance > CLICK_MOVE_TOLERANCE) {
        state.clickCandidate.cancelled = true;
      }
    }

    return;
  }

  if (state.clickCandidate) {
    const moveDistance = distanceBetweenScreenPoints(screenPoint, state.clickCandidate.screenPoint);
    if (moveDistance > CLICK_MOVE_TOLERANCE) {
      state.clickCandidate.cancelled = true;
      if (state.clickCandidate.pointerId === event.pointerId
        && state.clickCandidate.constraintGroupKey) {
        startConstraintGroupDrag(state, state.clickCandidate, screenPoint);
        event.preventDefault();
        updateDebugAttributes(state);
        draw(state);
        return;
      }

      if (state.clickCandidate.pointerId === event.pointerId
        && state.clickCandidate.target
        && canStartGeometryDrag(state, state.clickCandidate.target)) {
        startGeometryDrag(state, state.clickCandidate, screenPoint, event);
        event.preventDefault();
        updateDebugAttributes(state);
        draw(state);
        return;
      }

      if (state.clickCandidate.pointerId === event.pointerId && !state.selectionBox) {
        state.selectionBox = {
          start: state.clickCandidate.screenPoint,
          end: screenPoint,
          pointerId: event.pointerId,
          operation: getSelectionBoxOperation(event)
        };
      }
    }
  }

  if (state.selectionBox && state.selectionBox.pointerId === event.pointerId) {
    state.selectionBox.end = screenPoint;
    state.selectionBox.operation = getSelectionBoxOperation(event);
    event.preventDefault();
    updateDebugAttributes(state);
    draw(state);
    return;
  }

  const constraintGroupHit = getConstraintGlyphGroupHit(state, screenPoint);
  if (constraintGroupHit && constraintGroupHit.target) {
    if (setHoveredTarget(state, constraintGroupHit.target)) {
      draw(state);
    }

    return;
  }

  const nearestTarget = findNearestTarget(state, screenPoint);
  if (setHoveredTarget(state, nearestTarget)) {
    draw(state);
  }
}

export function contextSelectionForTarget(selectedKeys, target) {
  if (!target || target.dynamic || !target.entityId || target.entityId === "$origin") return [];
  const selected = Array.from(selectedKeys || []);
  return selected.some(key => getReferenceEntityId(key) === target.entityId) ? selected : [target.key];
}

export function openDrawingContextMenu(state, event, dimensionId = null) {
  event.preventDefault();
  event.stopPropagation();
  if (state.disposed || state.geometryDrag || state.dimensionDrag) return;
  if (state.patternEditing) {
    // The draft menu is view-only; do not replace selection with preview members.
    state.clickCandidate = null;
    invokeDotNet(state, "OnContextMenuRequested", null, [], event.clientX, event.clientY);
    return;
  }
  if (state.activeTool !== "select") return;
  const target = dimensionId ? null : findNearestTarget(state, getPointerScreenPoint(state, event));
  dimensionId ||= target?.dimensionId;
  if (dimensionId && state.persistentDimensionInputs?.has(dimensionId)) {
    const input = state.persistentDimensionInputs.get(dimensionId);
    input.dataset.skipNextBlurCommit = "true";
    input.dataset.dimensionEditing = "false";
  }
  const selection = dimensionId ? [] : contextSelectionForTarget(state.selectedKeys, target);
  const key = dimensionId ? `dimension:${dimensionId}` : target?.key || null;
  state.clickCandidate = null;
  invokeDotNet(state, "OnContextMenuRequested", key, selection, event.clientX, event.clientY);
}

function handlePointerDown(state, event) {
  if (state.disposed) {
    return;
  }

  const screenPoint = getPointerScreenPoint(state, event);
  state.pointerScreenPoint = screenPoint;
  focusCanvas(state.canvas);
  capturePointer(state.canvas, event.pointerId);

  if (isPanPointerDownForTool(event, state.activeTool)) {
    state.panning = true;
    state.lastPointerScreen = screenPoint;
    state.clickCandidate = null;
    state.selectionBox = null;
    event.preventDefault();
    return;
  }

  if (state.paste) {
    if (isPrimaryPointerButton(event) && !state.paste.pending) state.paste.pointerId = event.pointerId;
    else releasePointer(state.canvas, event.pointerId);
    event.preventDefault();
    return;
  }

  if (isSecondaryPointerButton(event) && isDimensionTool(state)) {
    if (releaseDimensionDraftSelection(state)) {
      setHoveredTarget(state, findNearestTarget(state, screenPoint));
      updateDebugAttributes(state);
      draw(state);
    }

    releasePointer(state.canvas, event.pointerId);
    event.preventDefault();
    return;
  }

  if (isPrimaryPointerButton(event)) {
    if (state.patternEditing) {
      pickPatternDirection(state, screenPoint);
      state.clickCandidate = null;
      releasePointer(state.canvas, event.pointerId);
      event.preventDefault();
      return;
    }
    if (state.cornerPreview?.handle && distanceBetweenScreenPoints(screenPoint, worldToScreen(state, state.cornerPreview.handle)) <= 14) {
      state.cornerDrag = { pointerId: event.pointerId, startX: screenPoint.x, value: state.cornerPreview.value, scale: state.view.scale };
      state.clickCandidate = null;
      event.preventDefault();
      return;
    }
    const constraintGroupHit = state.activeTool === "select"
      ? getConstraintGlyphGroupHit(state, screenPoint)
      : null;
    if (constraintGroupHit) {
      state.clickCandidate = {
        screenPoint,
        pointerId: event.pointerId,
        cancelled: false,
        constraintGroupKey: constraintGroupHit.group.key,
        constraintGroupAnchorScreenPoint: constraintGroupHit.group.anchorScreenPoint,
        constraintTarget: constraintGroupHit.target
      };
      event.preventDefault();
      return;
    }

    const dragTarget = state.activeTool === "select"
      ? findNearestTarget(state, screenPoint)
      : null;
    state.clickCandidate = {
      screenPoint,
      pointerId: event.pointerId,
      cancelled: false,
      creationTool: isAddSplinePointSketchTool(getSketchCreationTool(state)) ? null : getSketchCreationTool(state),
      target: dragTarget,
      // A grip's hit area is larger than the point; do not carry that pick offset into a snap.
      startWorldPoint: dragTarget?.kind === "point" && dragTarget.point
        ? dragTarget.point
        : screenToWorld(state, screenPoint)
    };

    if (getSketchCreationTool(state) || getModifyTool(state) || isPowerTrimTool(state) || isSplitAtPointTool(state) || isConstructionTool(state)) {
      event.preventDefault();
    }
  }
}

function handlePointerUp(state, event) {
  if (state.disposed) {
    return;
  }

  const screenPoint = getPointerScreenPoint(state, event);
  state.pointerScreenPoint = screenPoint;

  if (state.cornerDrag?.pointerId === event.pointerId) {
    updateCornerDrag(state, screenPoint);
    state.cornerDrag = null;
    releasePointer(state.canvas, event.pointerId);
    event.preventDefault();
    return;
  }

  if (state.panning) {
    state.panning = false;
    state.lastPointerScreen = null;
    releasePointer(state.canvas, event.pointerId);
    event.preventDefault();
    if (state.paste) return;

    const nearestTarget = findNearestTarget(state, screenPoint);
    if (setHoveredTarget(state, nearestTarget)) {
      draw(state);
    }

    return;
  }

  if (state.paste) {
    releasePointer(state.canvas, event.pointerId);
    if (state.paste.pointerId === event.pointerId) finishPasteClick(state, screenPoint);
    event.preventDefault();
    return;
  }

  if (state.geometryDrag && state.geometryDrag.pointerId === event.pointerId) {
    finishGeometryDrag(state, screenPoint, event);
    state.clickCandidate = null;
    const nearestTarget = findNearestTarget(state, screenPoint);
    setHoveredTarget(state, nearestTarget);
    updateDebugAttributes(state);
    draw(state);
    releasePointer(state.canvas, event.pointerId);
    event.preventDefault();
    return;
  }

  if (state.constraintGroupDrag && state.constraintGroupDrag.pointerId === event.pointerId) {
    updateConstraintGroupDrag(state, screenPoint);
    state.constraintGroupDrag = null;
    state.clickCandidate = null;
    updateDebugAttributes(state);
    draw(state);
    releasePointer(state.canvas, event.pointerId);
    event.preventDefault();
    return;
  }

  if (state.powerTrimDrag && state.powerTrimDrag.pointerId === event.pointerId) {
    updatePowerTrimDrag(state, screenPoint);
    const requests = getPowerTrimCrossingRequests(state, state.powerTrimDrag.points);
    state.powerTrimDrag = null;
    state.clickCandidate = null;
    if (requests.length > 0) {
      invokeDotNet(
        state,
        "OnPowerTrimCrossingRequested",
        requests.map(request => request.targetKey),
        flattenPointCoordinates(requests.map(request => request.point)));
    }

    const nearestTarget = findNearestTarget(state, screenPoint);
    setHoveredTarget(state, nearestTarget);
    updateDebugAttributes(state);
    draw(state);
    releasePointer(state.canvas, event.pointerId);
    event.preventDefault();
    return;
  }

  if (state.selectionBox && state.selectionBox.pointerId === event.pointerId) {
    state.selectionBox.end = screenPoint;
    state.selectionBox.operation = getSelectionBoxOperation(event);
    const changed = applyBoxSelection(state, state.selectionBox);
    state.selectionBox = null;
    state.clickCandidate = null;
    if (changed) {
      notifySelectionChanged(state);
    }

    const nearestTarget = findNearestTarget(state, screenPoint);
    setHoveredTarget(state, nearestTarget);
    updateDebugAttributes(state);
    draw(state);
    releasePointer(state.canvas, event.pointerId);
    event.preventDefault();
    return;
  }

  const candidate = state.clickCandidate;
  state.clickCandidate = null;

  // Creation is point placement, not a selection drag. Keep the pressed location
  // even when the pointer is already travelling toward the next drawing point.
  if (candidate?.creationTool && candidate.pointerId === event.pointerId) {
    if (!candidate.cancelled && candidate.creationTool === getSketchCreationTool(state)) {
      handleSketchToolClick(state, candidate.screenPoint, event);
      updateDebugAttributes(state);
      draw(state);
    }
    releasePointer(state.canvas, event.pointerId);
    event.preventDefault();
    return;
  }

  if (candidate && candidate.pointerId === event.pointerId && !candidate.cancelled) {
    const moveDistance = distanceBetweenScreenPoints(screenPoint, candidate.screenPoint);
    if (moveDistance <= CLICK_MOVE_TOLERANCE) {
      if (isSplitAtPointTool(state)) {
        const request = getSplitAtPointRequest(state, screenPoint);
        if (request) {
          invokeDotNet(state, "OnSplitAtPointRequested", request.targetKey, request.point.x, request.point.y);
        }
        updateDebugAttributes(state);
        draw(state);
        releasePointer(state.canvas, event.pointerId);
        event.preventDefault();
        return;
      }

      if (isPowerTrimTool(state)) {
        const request = getPowerTrimRequest(state, screenPoint);
        if (request) {
          invokeDotNet(state, "OnPowerTrimRequested", request.targetKey, request.point.x, request.point.y);
        }
        updateDebugAttributes(state);
        draw(state);
        releasePointer(state.canvas, event.pointerId);
        event.preventDefault();
        return;
      }

      if (isConstructionTool(state)) {
        const request = getConstructionToggleRequest(state, screenPoint);
        if (request) {
          invokeDotNet(state, "OnConstructionToggleRequested", request.targetKey);
        }
        updateDebugAttributes(state);
        draw(state);
        releasePointer(state.canvas, event.pointerId);
        event.preventDefault();
        return;
      }

      if (isDimensionTool(state)) {
        handleDimensionToolClick(state, screenPoint, event);
        updateDebugAttributes(state);
        draw(state);
        releasePointer(state.canvas, event.pointerId);
        event.preventDefault();
        return;
      }

      if (getSketchCreationTool(state)) {
        handleSketchToolClick(state, screenPoint, event);
        updateDebugAttributes(state);
        draw(state);
        releasePointer(state.canvas, event.pointerId);
        event.preventDefault();
        return;
      }

      if (getModifyTool(state)) {
        handleModifyToolClick(state, screenPoint, event);
        updateDebugAttributes(state);
        draw(state);
        releasePointer(state.canvas, event.pointerId);
        event.preventDefault();
        return;
      }

      if (candidate.constraintGroupKey) {
        if (candidate.constraintTarget && applyDirectSelectionClick(state, candidate.constraintTarget.key)) {
          notifySelectionChanged(state);
        }
        updateDebugAttributes(state);
        draw(state);
        releasePointer(state.canvas, event.pointerId);
        event.preventDefault();
        return;
      }

      const clickedTarget = findNearestTarget(state, screenPoint);
      if (clickedTarget) {
        if (applyDirectSelectionClick(state, clickedTarget.key)) {
          notifySelectionChanged(state);
        }
        updateDebugAttributes(state);
        draw(state);
      } else if (clearSelectedTargets(state)) {
        invokeDotNet(state, "OnSelectionCleared");
        updateDebugAttributes(state);
        draw(state);
      }
    }
  }

  releasePointer(state.canvas, event.pointerId);
}

function canStartGeometryDrag(state, target) {
  if (!target || target.dynamic || target.entityId === "$origin" || state.activeTool !== "select") {
    return false;
  }

  return target.kind === "point"
    || target.kind === "segment"
    || target.kind === "entity";
}

function startGeometryDrag(state, candidate, screenPoint, event = {}) {
  const target = candidate.target;
  if (!target || !canStartGeometryDrag(state, target)) {
    return false;
  }

  state.geometryDrag = {
    pointerId: candidate.pointerId,
    targetKey: target.key,
    startScreenPoint: candidate.screenPoint,
    currentScreenPoint: screenPoint,
    startWorldPoint: candidate.startWorldPoint || screenToWorld(state, candidate.screenPoint),
    currentWorldPoint: screenToWorld(state, screenPoint),
    originalDocument: state.document,
    constrainToCurrentVector: Boolean(event.shiftKey),
    moved: true
  };
  if (state.solverEngine === "PlaneGCS") {
    state.geometryDrag.planeGcsSession = ++state.planeGcsDragSession;
    state.geometryDrag.documentEpoch = state.documentEpoch;
    state.canvas.dataset.planeGcsPreviewReason = "";
    state.canvas.dataset.planeGcsPreviewEngine = "";
  }

  updateGeometryDrag(state, screenPoint, event);
  return true;
}

export function requiresSharedGeometryDragPreview(document) {
  return Boolean(document?.hasPatterns) || getDocumentConstraints(document).some(c =>
    getSketchItemKind(c) === "offset" && getSketchConstraintState(c) !== "suppressed");
}

export function updateGeometryDrag(state, screenPoint, event = {}, requestPreview = true) {
  const drag = state.geometryDrag;
  if (!drag) {
    return false;
  }

  drag.currentScreenPoint = screenPoint;
  const dragPoint = getGeometryDragWorldPoint(state, drag, screenPoint);
  drag.currentWorldPoint = dragPoint.point;
  drag.constrainToCurrentVector = Boolean(event.shiftKey);
  drag.moved = distanceBetweenScreenPoints(drag.startScreenPoint, screenPoint) > CLICK_MOVE_TOLERANCE;
  if (state.solverEngine === "PlaneGCS") {
    drag.temporarySnapIntent = getPlaneGcsDragSnapIntent(state, drag, dragPoint.target, drag.currentWorldPoint);
    if (requestPreview) requestPlaneGcsDragPreview(state, drag, dragPoint.target);
    return true;
  }
  if (requiresSharedGeometryDragPreview(drag.originalDocument)) {
    requestOffsetDragPreview(state, drag);
    return true;
  }
  const previewDocument = applyGeometryDragPreview(
    drag.originalDocument,
    drag.targetKey,
    drag.startWorldPoint,
    drag.currentWorldPoint,
    drag.constrainToCurrentVector);
  if (!previewDocument) {
    state.document = drag.originalDocument;
    setHoveredTarget(state, resolveSelectionTarget(state, drag.targetKey));
    return false;
  }

  state.document = previewDocument;
  const movedTarget = resolveSelectionTarget(state, drag.targetKey);
  const movedPoint = movedTarget?.kind === "point" ? movedTarget.point
    : getEntityKind(movedTarget?.entity) === "point" ? getPointEntityLocation(movedTarget.entity) : null;
  if (movedPoint && sameOptionalWorldPoint(movedPoint, getTargetWorldSnapPoint(dragPoint.target))) {
    drag.acceptedSnapTarget = dragPoint.target;
    drag.acceptedSnapPoint = movedPoint;
  }
  setHoveredTarget(state, dragPoint.target || resolveSelectionTarget(state, drag.targetKey));
  return true;
}

function isActivePlaneGcsPreview(state, request) {
  return !state.disposed && state.solverEngine === "PlaneGCS"
    && state.documentEpoch === request.epoch
    && state.planeGcsDragSession === request.session
    && state.geometryDrag === request.drag;
}

function isCurrentPlaneGcsPreview(state, request) {
  return isActivePlaneGcsPreview(state, request)
    && state.planeGcsPreviewLatest === request
    && request.drag.planeGcsSequence === request.sequence;
}

function requestPlaneGcsDragPreview(state, drag, snapTarget) {
  const key = JSON.stringify([drag.currentWorldPoint, drag.constrainToCurrentVector, drag.temporarySnapIntent]);
  if (drag.planeGcsPreviewKey === key) return;
  drag.planeGcsPreviewKey = key;
  drag.planeGcsSequence = (drag.planeGcsSequence || 0) + 1;
  drag.acceptedSnapTarget = null;
  drag.acceptedSnapPoint = null;
  state.planeGcsPreviewLatest = {
    drag, key, epoch: drag.documentEpoch, session: drag.planeGcsSession, sequence: drag.planeGcsSequence,
    targetKey: drag.targetKey, start: { ...drag.startWorldPoint }, end: { ...drag.currentWorldPoint },
    constrain: Boolean(drag.constrainToCurrentVector), snapTarget, temporarySnapIntent: drag.temporarySnapIntent
  };
  dispatchPlaneGcsDragPreview(state);
}

function dispatchPlaneGcsDragPreview(state) {
  const request = state.planeGcsPreviewLatest;
  if (state.planeGcsPreviewPending || !request || !isCurrentPlaneGcsPreview(state, request)) return;
  state.planeGcsPreviewPending = request;
  const apply = result => {
    if (!isActivePlaneGcsPreview(state, request)) return;
    const current = isCurrentPlaneGcsPreview(state, request);
    const validEngine = result?.engine === "PlaneGCS";
    const document = validEngine && Array.isArray(result.document?.entities) ? result.document : null;
    // One solve is in flight: show its valid result while the next pointer waits,
    // instead of starving every frame during sustained motion. Changed intent still invalidates it.
    if (!current && (!document || request.constrain !== request.drag.constrainToCurrentVector
      || JSON.stringify(request.temporarySnapIntent) !== JSON.stringify(request.drag.temporarySnapIntent))) return;
    state.document = document || request.drag.originalDocument;
    state.canvas.dataset.planeGcsPreviewEngine = typeof result?.engine === "string" ? result.engine : "";
    state.canvas.dataset.planeGcsPreviewReason = validEngine
      ? String(result.reason || "") : "PlaneGCS preview unavailable or engine mismatch.";
    const target = resolveSelectionTarget(state, request.targetKey);
    const movedPoint = target?.kind === "point" ? target.point
      : getEntityKind(target?.entity) === "point" ? getPointEntityLocation(target.entity) : null;
    let currentSnapTarget = current && request.snapTarget ? resolveSelectionTarget(state, request.snapTarget.key) : null;
    if (getEntityKind(currentSnapTarget?.entity) === "point") {
      currentSnapTarget = withSnapPoint(currentSnapTarget, getPointEntityLocation(currentSnapTarget.entity));
    }
    if (document && movedPoint && sameOptionalWorldPoint(movedPoint, getTargetWorldSnapPoint(currentSnapTarget))) {
      request.drag.acceptedSnapTarget = currentSnapTarget;
      request.drag.acceptedSnapPoint = movedPoint;
    }
    setHoveredTarget(state, currentSnapTarget || target);
    updateDebugAttributes(state);
    draw(state);
  };
  // Copy request coordinates before crossing the async boundary; never read a later pointer here.
  Promise.resolve().then(() => {
    if (!isCurrentPlaneGcsPreview(state, request)) return null;
    return invokeDotNet(state, "GetPlaneGcsDragPreview", request.targetKey, request.start, request.end, request.constrain,
      request.temporarySnapIntent);
  }).then(apply).catch(() => apply(null)).finally(() => {
    if (state.planeGcsPreviewPending !== request) return;
    state.planeGcsPreviewPending = null;
    if (state.planeGcsPreviewLatest !== request) dispatchPlaneGcsDragPreview(state);
  });
}

export function getPlaneGcsDragSnapIntent(state, drag, target, point) {
  if (!isUsableGeometryDragSnapTarget(drag, target)) return null;
  const document = state.document;
  state.document = drag.originalDocument;
  try {
    const selected = resolveSelectionTarget(state, drag.targetKey);
    const selectedPoint = persistentSnapPointKey(drag.targetKey)
      || (getEntityKind(selected?.entity) === "point" ? selected.entityId : null);
    if (!selectedPoint) return null;
    const intents = getCreationSnapIntents(state, target, point);
    if (intents.length !== 1) return null;
    const intent = intents[0];
    if (!["Coincident", "Midpoint"].includes(intent.kind) || intent.referenceKeys?.length !== 1) return null;
    const selectedReference = parseSketchReference(selectedPoint);
    const targetReference = parseSketchReference(intent.referenceKeys[0]);
    if (!selectedReference || !targetReference || selectedReference.entityId === targetReference.entityId) return null;
    return {
      id: "drag-snap",
      kind: intent.kind,
      referenceKeys: [sketchReferenceToKey(selectedReference), sketchReferenceToKey(targetReference)],
      state: "Satisfied"
    };
  } finally {
    state.document = document;
  }
}

export function requestOffsetDragPreview(state, drag) {
  const key = JSON.stringify([drag.currentWorldPoint, drag.constrainToCurrentVector]);
  drag.offsetPreviewKey = key;
  if (drag.offsetPreviewPending || drag.offsetPreviewApplied === key) return;
  drag.offsetPreviewPending = true;
  const constrain = Boolean(drag.constrainToCurrentVector);
  const invocation = invokeDotNet(state, "GetOffsetDragPreview", drag.targetKey,
    drag.startWorldPoint, drag.currentWorldPoint, Boolean(drag.constrainToCurrentVector));
  Promise.resolve(invocation).then(result => {
    if (state.geometryDrag !== drag || Boolean(drag.constrainToCurrentVector) !== constrain) return;
    drag.offsetPreviewApplied = key;
    state.document = result || drag.originalDocument;
  }).catch(() => {
    if (state.geometryDrag === drag && Boolean(drag.constrainToCurrentVector) === constrain) {
      drag.offsetPreviewApplied = key;
      state.document = drag.originalDocument;
    }
  }).finally(() => {
    drag.offsetPreviewPending = false;
    if (state.geometryDrag !== drag || state.disposed) return;
    setHoveredTarget(state, resolveSelectionTarget(state, drag.targetKey));
    if (drag.offsetPreviewKey !== key) requestOffsetDragPreview(state, drag);
    updateDebugAttributes(state);
    draw(state);
  });
}

function getGeometryDragWorldPoint(state, drag, screenPoint) {
  const fallback = screenToWorld(state, screenPoint);
  const originalDocument = state.document;
  state.document = drag.originalDocument;
  try {
    const target = findNearestTarget(state, screenPoint);
    if (isUsableGeometryDragSnapTarget(drag, target)) {
      return {
        point: getTargetWorldSnapPoint(target) || fallback,
        target
      };
    }
  } finally {
    state.document = originalDocument;
  }

  return {
    point: fallback,
    target: null
  };
}

function isUsableGeometryDragSnapTarget(drag, target) {
  if (!drag || !target || target.dynamic || target.kind === "dimension") {
    return false;
  }

  const draggedEntityId = getSelectionEntityId(drag.targetKey);
  return target.key !== drag.targetKey
    && (!draggedEntityId || !target.entityId || !StringComparer(target.entityId, draggedEntityId))
    && Boolean(getTargetWorldSnapPoint(target));
}

function getTargetWorldSnapPoint(target) {
  if (!target) {
    return null;
  }

  return target.point || target.snapPoint || null;
}

function getSelectionEntityId(selectionKey) {
  const key = String(selectionKey || "");
  const pointIndex = key.indexOf(POINT_KEY_SEPARATOR);
  if (pointIndex > 0) {
    return key.slice(0, pointIndex);
  }

  const segmentIndex = key.indexOf(SEGMENT_KEY_SEPARATOR);
  if (segmentIndex > 0) {
    return key.slice(0, segmentIndex);
  }

  return key || null;
}

export function finishGeometryDrag(state, screenPoint, event = {}) {
  const drag = state.geometryDrag;
  if (!drag) {
    return false;
  }

  const planeGcs = state.solverEngine === "PlaneGCS";
  updateGeometryDrag(state, screenPoint, event, !planeGcs);
  const endWorldPoint = drag.currentWorldPoint || screenToWorld(state, screenPoint);
  const optimisticDocument = state.document;
  const originalDocument = drag.originalDocument;

  state.geometryDrag = null;
  if (planeGcs) state.planeGcsPreviewLatest = null;
  if (drag.moved) {
    const invocation = invokeDotNet(
      state,
      "OnGeometryDragRequested",
      drag.targetKey,
      drag.startWorldPoint.x,
      drag.startWorldPoint.y,
      endWorldPoint.x,
      endWorldPoint.y,
      Boolean(drag.constrainToCurrentVector),
      planeGcs ? drag.temporarySnapIntent : null);
    if (invocation && typeof invocation.then === "function") {
      const restoreRejectedPreview = () => {
        if (planeGcs && (state.disposed || state.solverEngine !== "PlaneGCS"
          || state.documentEpoch !== drag.documentEpoch || state.planeGcsDragSession !== drag.planeGcsSession)) return;
        if (state.document === optimisticDocument) {
          state.document = originalDocument;
          pruneInteractionState(state, true);
          updateDebugAttributes(state);
          draw(state);
        }
      };
      invocation.then(accepted => {
        if (accepted === false) restoreRejectedPreview();
      }).catch(restoreRejectedPreview);
    }
  } else {
    state.document = originalDocument;
  }

  return true;
}

function cancelGeometryDrag(state) {
  if (state.solverEngine === "PlaneGCS") {
    state.planeGcsPreviewLatest = null;
    state.planeGcsDragSession++;
  }
  if (!state.geometryDrag) {
    return false;
  }

  state.document = state.geometryDrag.originalDocument;
  state.geometryDrag = null;
  return true;
}

function handleSketchToolClick(state, screenPoint, event) {
  const tool = getSketchCreationTool(state);
  if (!tool) {
    return;
  }

  if (tool === 'slot') {
    if (!state.toolDraft?.centerlineReferenceKey) {
      const {nearestEdgeHit} = getNearestEntityHits(state, screenPoint);
      const target = nearestEdgeHit?.distance <= HIT_TEST_TOLERANCE ? nearestEdgeHit.target : null;
      beginLineSlot(state, target?.entity ? [getEntityId(target.entity)] : []);
    } else {
      state.toolDraft.previewPoint = screenToWorld(state, screenPoint);
      applyLockedDraftDimensions(state);
      commitLineSlot(state);
    }
    return;
  }

  if (isAddSplinePointSketchTool(tool)) {
    commitAddSplinePointOnClickedSpline(state, screenPoint);
    return;
  }

  const clickTarget = findNearestTarget(state, screenPoint);
  setHoveredTarget(state, clickTarget);

  let worldPoint = getSketchWorldPoint(state, screenPoint, clickTarget, event);
  const originSnapUsed = Boolean(state.toolDraft?.originSnapUsed || clickTarget?.entityId === "$origin");
  state.toolDraft.originSnapUsed = originSnapUsed;
  if (getSketchToolPointCount(tool) === 1) {
    rememberCreationSnap(state, clickTarget, worldPoint);
    commitSketchToolPoints(state, tool, [worldPoint]);
    return;
  }

  if (!state.toolDraft || state.toolDraft.points.length === 0) {
    state.toolDraft = {
      points: [worldPoint],
      previewPoint: null,
      dimensionValues: {},
      creationSnaps: getCreationSnapIntents(state, clickTarget, worldPoint),
      originSnapUsed,
      startSnapTarget: getLineStartSnapTarget(tool, clickTarget, worldPoint)
    };
    setHoveredTarget(state, null);
    return;
  }

  state.toolDraft.keyedQuadrantTarget = null;
  state.toolDraft.previewPoint = worldPoint;
  applyLockedDraftDimensions(state);
  worldPoint = state.toolDraft.previewPoint;

  const previousPoint = state.toolDraft.points[state.toolDraft.points.length - 1];
  if (distanceBetweenWorldPoints(previousPoint, worldPoint) <= WORLD_GEOMETRY_TOLERANCE) {
    state.toolDraft.previewPoint = null;
    return;
  }

  rememberCreationSnap(state, clickTarget, worldPoint);

  const nextPoints = state.toolDraft.points.concat(worldPoint);
  if (isVariablePointSketchTool(tool)) {
    state.toolDraft = {
      points: nextPoints,
      previewPoint: null,
      dimensionValues: {},
      creationSnaps: state.toolDraft.creationSnaps,
      originSnapUsed
    };
    setHoveredTarget(state, null);
    return;
  }

  if (nextPoints.length < getSketchToolPointCount(tool)) {
    const dimensionValues = shouldPreserveDraftDimensionsForNextPoint(tool, nextPoints)
      ? { ...(state.toolDraft.dimensionValues || {}) }
      : {};

    state.toolDraft = {
      points: nextPoints,
      previewPoint: null,
      dimensionValues,
      creationSnaps: state.toolDraft.creationSnaps,
      originSnapUsed
    };
    state.pendingDimensionFocusKey = getNextSketchToolDimensionFocusKey(tool, nextPoints);
    setHoveredTarget(state, null);
    return;
  }

  commitSketchToolPoints(state, tool, nextPoints);
}

function rememberCreationSnap(state, target, point) {
  state.toolDraft.creationSnaps ||= [];
  for (const intent of getCreationSnapIntents(state, target, point)) {
    if (!state.toolDraft.creationSnaps.some(existing => JSON.stringify(existing) === JSON.stringify(intent)))
      state.toolDraft.creationSnaps.push(intent);
  }
}

function persistentSnapPointKey(key) {
  const reference = parseSketchReference(key);
  if (!reference) return null;
  if (reference.target !== 'entity') return sketchReferenceToKey(reference);
  return null;
}

export function getCreationSnapIntents(state, target, point) {
  const snapped = getTargetWorldSnapPoint(target);
  if (!target || !point || !snapped || !sameOptionalWorldPoint(snapped, point)) return [];
  const intent = (kind, key) => ({point: copyPoint(point), kind, referenceKeys: [key]});
  if (target.creationRelations) return target.creationRelations.map(r => ({...r, point: copyPoint(point)}));
  if (target.dynamic) return [];
  const kind = getEntityKind(target.entity);
  const pointKey = persistentSnapPointKey(target.key);
  if (pointKey) return [intent('Coincident', pointKey)];
  if (kind === 'point') return [intent('Coincident', target.entityId)];
  if (target.kind === 'point') {
    if (kind === 'line' && target.label === 'mid') return [intent('Midpoint', target.entityId)];
    const mid = kind === 'polyline' && /^mid-(\d+)$/.exec(target.label);
    if (mid) return [intent('Midpoint', `${target.entityId}|segment|${mid[1]}`)];
    const intersection = /^intersection-(.+)-\d+$/.exec(target.label || '');
    if (intersection) {
      const other = getDocumentEntities(state.document).find(e => getEntityId(e) === intersection[1]);
      if (kind === 'line' && getEntityKind(other) === 'line')
        return [intent('PointOnLine', target.entityId), intent('PointOnLine', getEntityId(other))];
    }
    return [];
  }
  if (kind === 'line' || kind === 'polyline' && target.kind === 'segment')
    return [intent('PointOnLine', target.key)];
  return [];
}

function getLineStartSnapTarget(tool, target, worldPoint) {
  if ((tool !== "line" && tool !== "midpointline")
    || !target
    || target.dynamic
    || !target.entity
    || !worldPoint) {
    return null;
  }

  const kind = getEntityKind(target.entity);
  if (kind !== "line" && kind !== "polyline" && kind !== "polygon" && kind !== "circle" && kind !== "arc") {
    return null;
  }

  const snapPoint = getTargetWorldSnapPoint(target);
  if (!snapPoint || distanceBetweenWorldPoints(worldPoint, snapPoint) > WORLD_GEOMETRY_TOLERANCE) {
    return null;
  }

  return {
    kind: target.kind,
    key: target.key,
    entityId: target.entityId,
    entity: target.entity,
    label: target.label,
    segmentIndex: target.segmentIndex,
    snapPoint: copyPoint(snapPoint)
  };
}

function handleModifyToolClick(state, screenPoint, event) {
  const tool = getModifyTool(state);
  if (!tool) {
    return false;
  }

  const clickTarget = tool === "addsplinepoint"
    ? findNearestSelectedSplineTarget(state, screenPoint)
    : findNearestTarget(state, screenPoint);
  if (clickTarget) {
    setHoveredTarget(state, clickTarget);
  }

  const worldPoint = tool === "addsplinepoint"
    ? getAddSplinePointPickPoint(clickTarget)
    : getSketchWorldPoint(state, screenPoint, clickTarget, event, tool);
  if (!worldPoint) {
    return false;
  }

  if (getModifyToolPointCount(tool) === 1) {
    const commitPoint = tool === "offset" && state.toolDraft && state.toolDraft.previewPoint
      ? state.toolDraft.previewPoint
      : worldPoint;
    commitModifyToolPoints(state, tool, [commitPoint]);
    return true;
  }

  if (!state.toolDraft || state.toolDraft.points.length === 0) {
    state.toolDraft = {
      points: [worldPoint],
      previewPoint: null,
      dimensionValues: {}
    };
    setHoveredTarget(state, null);
    return true;
  }

  const previousPoint = state.toolDraft.points[state.toolDraft.points.length - 1];
  if (distanceBetweenWorldPoints(previousPoint, worldPoint) <= WORLD_GEOMETRY_TOLERANCE) {
    state.toolDraft.previewPoint = null;
    return false;
  }

  const nextPoints = state.toolDraft.points.concat(worldPoint);
  if (nextPoints.length < getModifyToolPointCount(tool)) {
    state.toolDraft = {
      points: nextPoints,
      previewPoint: null,
      dimensionValues: {}
    };
    setHoveredTarget(state, null);
    return true;
  }

  commitModifyToolPoints(state, tool, nextPoints);
  return true;
}

function commitModifyToolPoints(state, tool, points) {
  if (!tool || !Array.isArray(points) || points.length < getModifyToolPointCount(tool)) {
    return false;
  }

  const dimensionLocks = getModifyToolDimensionLocks(state.toolDraft);
  if (tool !== "addsplinepoint" && tool !== "offset") {
    state.activeTool = "select";
    if (state.canvas && state.canvas.dataset) {
      state.canvas.dataset.activeTool = state.activeTool;
    }
  }

  // Offset keeps its side and key-in available after a rejected inset. A successful
  // server commit exits the tool and clears the draft through setActiveTool.
  if (tool !== "offset") {
    state.toolDraft = createEmptyToolDraft();
    clearTransientDimensionInputs(state);
  }
  setHoveredTarget(state, null);
  invokeDotNet(
    state,
    "OnModifyToolCommitted",
    tool,
    flattenPointCoordinates(points),
    dimensionLocks.keys,
    dimensionLocks.values);
  return true;
}

function commitCurrentModifyTool(state) {
  const tool = getModifyTool(state);
  if (!tool || !state.toolDraft || !state.toolDraft.previewPoint) {
    return false;
  }

  if (tool === "offset") {
    return commitModifyToolPoints(state, tool, [state.toolDraft.previewPoint]);
  }

  const points = state.toolDraft.points.concat(state.toolDraft.previewPoint);
  if (points.length < getModifyToolPointCount(tool)) {
    return false;
  }

  return commitModifyToolPoints(state, tool, points);
}

function getAddSplinePointPickPoint(target) {
  if (!target || getEntityKind(target.entity) !== "spline") {
    return null;
  }

  return target.snapPoint || target.point || null;
}

function commitAddSplinePointOnClickedSpline(state, screenPoint) {
  const request = getAddSplinePointRequest(state, screenPoint);
  if (!request) {
    state.toolDraft = createEmptyToolDraft();
    setHoveredTarget(state, null);
    return false;
  }

  state.toolDraft = createEmptyToolDraft();
  state.selectedKeys.clear();
  state.selectedKeys.add(request.targetKey);
  state.activeSelectionKey = request.targetKey;
  setHoveredTarget(state, request.target);
  notifySelectionChanged(state);
  invokeDotNet(state, "OnAddSplinePointRequested", request.targetKey, request.point.x, request.point.y);
  return true;
}

export function shouldPreserveDraftDimensionsForNextPoint(tool, nextPoints) {
  return Array.isArray(nextPoints)
    && nextPoints.length === 2
    && (tool === "alignedrectangle"
      || tool === "centerpointarc"
      || tool === "ellipse"
      || tool === "ellipticalarc"
      || tool === "slot");
}

export function getNextSketchToolDimensionFocusKey(tool, nextPoints) {
  if (!Array.isArray(nextPoints) || nextPoints.length !== 2) {
    return null;
  }

  if (tool === "alignedrectangle") {
    return "depth";
  }

  if (tool === "slot") {
    return "radius";
  }

  if (tool === "ellipse" || tool === "ellipticalarc") {
    return "minor";
  }

  return tool === "centerpointarc" ? "sweep" : null;
}

function handleDimensionToolClick(state, screenPoint, event, explicitTarget = null) {
  if (!isDimensionTool(state)) {
    return false;
  }

  const draft = state.dimensionDraft || createEmptyDimensionDraft();
  const target = explicitTarget || findNearestTarget(state, screenPoint);
  const selectionKey = getDimensionSelectionKey(target);
  if (draft.complete && draft.selectionKeys.length > 0) {
    if (canExtendDimensionSelection(state, draft.selectionKeys, selectionKey)) {
      return addDimensionDraftSelection(state, draft, target, selectionKey, screenPoint, event);
    }

    const request = getDimensionPlacementRequest(state, screenPoint, event);
    if (!request) {
      return false;
    }

    const attemptedPair = draft.selectionKeys.concat(selectionKey);
    if (getCirclePerimeterDimensionPairIds(state, attemptedPair)) {
      // Let core report an unsupported circle pair, not silently place the first diameter.
      request.selectionKeys = attemptedPair;
      request.radialDiameter = false;
    }

    state.pendingPersistentDimensionEditIds = getCurrentPersistentDimensionIds(state);
    clearTransientDimensionInputs(state);
    state.dimensionDraft = createEmptyDimensionDraft();
    setHoveredTarget(state, null);
    invokeDotNet(
      state,
      "OnSketchDimensionPlacementRequested",
      request.selectionKeys,
      request.anchor.x,
      request.anchor.y,
      request.radialDiameter);
    return true;
  }

  return addDimensionDraftSelection(state, draft, target, selectionKey, screenPoint, event);
}

function addDimensionDraftSelection(state, draft, target, selectionKey, screenPoint, event) {
  const existingKeys = Array.isArray(draft.selectionKeys) ? draft.selectionKeys.filter(key => Boolean(key)) : [];
  if (!canAddDimensionSelection(state, existingKeys, selectionKey)) {
    return false;
  }

  const selectionKeys = existingKeys.concat(selectionKey);
  const complete = isDimensionReferenceSetComplete(state, selectionKeys, target);
  state.dimensionDraft = {
    selectionKeys,
    complete,
    radialDiameter: draft.radialDiameter || getRadialDimensionPreference(target, event),
    anchorPoint: complete ? screenToWorld(state, screenPoint) : null
  };
  setHoveredTarget(state, target);
  return true;
}

function canAddDimensionSelection(state, selectionKeys, selectionKey) {
  if (!selectionKey) {
    return false;
  }

  const existingKeys = Array.isArray(selectionKeys) ? selectionKeys.filter(key => Boolean(key)) : [];
  if (existingKeys.includes(selectionKey) || existingKeys.length >= 2) {
    return false;
  }

  const nextKeys = existingKeys.concat(selectionKey);
  return nextKeys.length < 2 || getDimensionModelFromReferences(state, nextKeys) !== null;
}

export function releaseDimensionDraftSelection(state) {
  const draft = state.dimensionDraft || createEmptyDimensionDraft();
  const selectionKeys = Array.isArray(draft.selectionKeys)
    ? draft.selectionKeys.filter(key => Boolean(key))
    : [];
  if (selectionKeys.length === 0) {
    return false;
  }

  const nextSelectionKeys = selectionKeys.slice(0, -1);
  clearTransientDimensionInputs(state);
  state.dimensionDraft = {
    selectionKeys: nextSelectionKeys,
    complete: false,
    radialDiameter: nextSelectionKeys.length > 0 && Boolean(draft.radialDiameter),
    anchorPoint: null
  };
  return true;
}

export function canExtendDimensionSelection(state, selectionKeys, selectionKey) {
  const existingKeys = Array.isArray(selectionKeys) ? selectionKeys.filter(key => Boolean(key)) : [];
  return existingKeys.length === 1 && canAddDimensionSelection(state, existingKeys, selectionKey);
}

export function getDimensionPlacementRequest(state, screenPoint, event = {}) {
  if (!isDimensionTool(state) || !state.dimensionDraft) {
    return null;
  }

  const selectionKeys = Array.isArray(state.dimensionDraft.selectionKeys)
    ? state.dimensionDraft.selectionKeys.filter(key => Boolean(key))
    : [];
  if (selectionKeys.length === 0) {
    return null;
  }

  const circularOffset = getCircularOffsetDimensionModel(state, selectionKeys);
  const perimeter = getPerimeterDimensionModel(state, selectionKeys);
  return {
    selectionKeys: circularOffset ? circularOffset.referenceKeys : perimeter ? perimeter.referenceKeys : selectionKeys,
    anchor: screenToWorld(state, screenPoint),
    radialDiameter: !circularOffset && Boolean(state.dimensionDraft.radialDiameter || event.shiftKey)
  };
}

export function getDimensionSelectionKey(target) {
  if (!target || target.dynamic) {
    return null;
  }

  if (target.kind === "point" && target.entityId) {
    return getDimensionLineLikeReferenceFromPointTarget(target) || target.key;
  }

  if (target.kind === "entity") {
    const kind = getEntityKind(target.entity);
    return kind === "line" || kind === "circle" || kind === "arc" || kind === "point"
      ? target.key
      : null;
  }

  if (target.kind === "segment" && target.entityId && Number.isInteger(target.segmentIndex)) {
    return target.key;
  }

  return null;
}

function getDimensionLineLikeReferenceFromPointTarget(target) {
  if (!target || !target.entity || !target.entityId) {
    return null;
  }

  const kind = getEntityKind(target.entity);
  const label = String(target.label || "").toLowerCase();
  if (kind === "line" && label === "mid") {
    return target.entityId;
  }

  if (kind === "polyline") {
    const segmentIndex = parseIndexedPointLabel(label, "mid-");
    if (segmentIndex !== null) {
      return `${target.entityId}${SEGMENT_KEY_SEPARATOR}${segmentIndex}`;
    }
  }

  return null;
}

export function isDimensionReferenceSetComplete(state, selectionKeys, lastTarget) {
  if (!Array.isArray(selectionKeys) || selectionKeys.length === 0) {
    return false;
  }

  if (selectionKeys.length >= 2) {
    return getDimensionModelFromReferences(state, selectionKeys) !== null;
  }

  if (getDimensionModelFromReferences(state, selectionKeys) !== null) {
    return true;
  }

  if (!lastTarget || (lastTarget.kind !== "entity" && lastTarget.kind !== "segment")) {
    return Boolean(lastTarget
      && lastTarget.kind === "point"
      && isCurvePerimeterPointTarget(lastTarget));
  }

  const kind = getEntityKind(lastTarget.entity);
  return lastTarget.kind === "segment" || kind === "line" || kind === "circle" || kind === "arc";
}

function isCurvePerimeterPointTarget(target) {
  if (!target || target.kind !== "point" || !target.entity) {
    return false;
  }

  const kind = getEntityKind(target.entity);
  const label = String(target.label || "").split("|")[0].toLowerCase();
  return (kind === "circle" || kind === "arc") && label !== "center";
}

export function getRadialDimensionPreference(target, event = {}) {
  const kind = target && target.entity ? getEntityKind(target.entity) : "";
  if (kind === "circle") {
    return true;
  }

  return kind === "arc" && Boolean(event.shiftKey);
}

function slotFeedback(state, message) {
  if (state.canvas.dataset.slotFeedback === message) return;
  state.canvas.dataset.slotFeedback = message;
  invokeDotNet(state, 'OnSketchToolFeedback', message);
}

function beginLineSlot(state, keys) {
  const {draft, reason} = lineSlotDraft(state.document, keys);
  if (!draft) {
    state.toolDraft = createEmptyToolDraft();
    slotFeedback(state, reason);
    return false;
  }
  state.toolDraft = draft;
  state.pendingDimensionFocusKey = 'width';
  slotFeedback(state, 'Set the slot width, then click or press Enter.');
  return true;
}

function commitLineSlot(state) {
  const draft = state.toolDraft;
  if (draft?.slotWidthInputInvalid) {
    slotFeedback(state, 'Enter a valid positive slot width before committing.');
    return false;
  }
  if (!lineSlotSourceIsCurrent(state.document, draft)) {
    slotFeedback(state, 'The centerline changed. Select the line again before setting the slot width.');
    state.toolDraft = createEmptyToolDraft();
    clearTransientDimensionInputs(state);
    return false;
  }
  const slot = lineSlotPreview(...draft.points, draft.previewPoint);
  if (!slot) { slotFeedback(state, 'Slot width must be greater than zero.'); return false; }
  const keyedWidth = Number.isFinite(draft.dimensionValues.width);
  const width = keyedWidth ? draft.dimensionValues.width : slot.width;
  const reference = draft.centerlineReferenceKey;
  state.toolDraft = createEmptyToolDraft();
  clearTransientDimensionInputs(state);
  setHoveredTarget(state, null);
  invokeDotNet(state, 'CommitLineSlot', reference, width, keyedWidth);
  return true;
}

function commitCurrentSketchTool(state, allowVariablePointCommit = false) {
  const tool = getSketchCreationTool(state);
  if (!tool || !state.toolDraft || state.toolDraft.points.length === 0) {
    return false;
  }
  if (tool === 'slot') return commitLineSlot(state);

  const points = state.toolDraft.previewPoint
    ? state.toolDraft.points.concat(state.toolDraft.previewPoint)
    : state.toolDraft.points.slice();
  if (isVariablePointSketchTool(tool)) {
    if (!allowVariablePointCommit || points.length < 2) {
      return false;
    }
  } else if (!state.toolDraft.previewPoint || points.length < getSketchToolPointCount(tool)) {
    return false;
  }

  const previousPoint = points[points.length - 2] || null;
  const lastPoint = points[points.length - 1] || null;
  if (previousPoint && lastPoint && distanceBetweenWorldPoints(previousPoint, lastPoint) <= WORLD_GEOMETRY_TOLERANCE) {
    return false;
  }

  if (!isSketchToolPointSetValid(tool, points)) {
    return false;
  }

  commitSketchToolPoints(state, tool, points);
  return true;
}

function advanceCurrentSketchToolPoint(state) {
  const tool = getSketchCreationTool(state);
  if (!tool || !state.toolDraft || state.toolDraft.points.length === 0 || !state.toolDraft.previewPoint) {
    return false;
  }

  const nextPoints = state.toolDraft.points.concat(state.toolDraft.previewPoint);
  rememberCreationSnap(state, state.hoveredTarget, state.toolDraft.previewPoint);
  const originSnapUsed = Boolean(state.toolDraft.originSnapUsed || state.hoveredTarget?.entityId === "$origin");
  if (isVariablePointSketchTool(tool)) {
    const previousPoint = state.toolDraft.points[state.toolDraft.points.length - 1];
    if (distanceBetweenWorldPoints(previousPoint, state.toolDraft.previewPoint) <= WORLD_GEOMETRY_TOLERANCE) {
      return false;
    }

    state.toolDraft = {
      points: nextPoints,
      previewPoint: null,
      dimensionValues: {},
      creationSnaps: state.toolDraft.creationSnaps,
      originSnapUsed
    };
    setHoveredTarget(state, null);
    return true;
  }

  if (nextPoints.length >= getSketchToolPointCount(tool)) {
    return false;
  }

  const previousPoint = state.toolDraft.points[state.toolDraft.points.length - 1];
  if (distanceBetweenWorldPoints(previousPoint, state.toolDraft.previewPoint) <= WORLD_GEOMETRY_TOLERANCE) {
    return false;
  }

  const dimensionValues = shouldPreserveDraftDimensionsForNextPoint(tool, nextPoints)
    ? { ...(state.toolDraft.dimensionValues || {}) }
    : {};
  state.toolDraft = {
    points: nextPoints,
    previewPoint: null,
    dimensionValues,
    creationSnaps: state.toolDraft.creationSnaps,
    originSnapUsed
  };
  state.pendingDimensionFocusKey = getNextSketchToolDimensionFocusKey(tool, nextPoints);
  setHoveredTarget(state, null);
  return true;
}

function commitSketchToolPoints(state, tool, points) {
  if (!isSketchToolPointSetValid(tool, points)) {
    return false;
  }

  const dimensionLocks = getSketchToolDimensionLocks(state.toolDraft);
  rememberCreationSnap(state, state.toolDraft.keyedQuadrantTarget || state.hoveredTarget, points[points.length - 1]);
  const creationSnaps = state.toolDraft.creationSnaps || [];
  const originSnapUsed = Boolean(state.toolDraft.originSnapUsed || state.hoveredTarget?.entityId === "$origin");
  const tangentReferenceKey = tool === "centercircle"
    && state.hoveredTarget?.tangentReferenceKey
    && sameOptionalWorldPoint(points[points.length - 1], state.hoveredTarget.point)
    ? state.hoveredTarget.tangentReferenceKey : null;
  const postCommitState = getPostCommitSketchToolState(tool, points, state.sketchChainAutoTool);
  const nextTool = postCommitState.activeTool;
  const toolModeChanged = normalizeToolName(state.activeTool) !== nextTool;
  state.activeTool = nextTool;
  if (state.canvas && state.canvas.dataset) {
    state.canvas.dataset.activeTool = state.activeTool;
  }
  state.sketchChainContext = postCommitState.sketchChainContext;
  state.toolDraft = postCommitState.toolDraft;
  state.sketchChainAutoTool = false;
  state.sketchChainVertexHovering = postCommitState.sketchChainVertexHovering;
  state.sketchChainToggleRequiresExit = postCommitState.sketchChainToggleRequiresExit;
  clearTransientDimensionInputs(state);
  setHoveredTarget(state, null);
  invokeDotNet(
    state,
    "OnSketchToolCommitted",
    tool,
    flattenPointCoordinates(points),
    dimensionLocks.keys,
    dimensionLocks.values,
    tangentReferenceKey,
    originSnapUsed,
    creationSnaps);
  if (toolModeChanged) {
    invokeDotNet(state, "OnSketchToolModeChanged", nextTool);
  }

  return true;
}

function handlePointerCancel(state, event) {
  if (state.paste) state.paste.pointerId = null;
  if (state.cornerDrag) {
    invokeDotNet(state, "OnCornerSizeChanged", state.cornerDrag.value);
    state.cornerDrag = null;
  }
  cancelGeometryDrag(state);
  state.powerTrimDrag = null;
  state.constraintGroupDrag = null;
  state.panning = false;
  state.lastPointerScreen = null;
  state.pointerScreenPoint = null;
  state.clickCandidate = null;
  state.selectionBox = null;
  state.sketchChainVertexHovering = false;
  state.sketchChainToggleRequiresExit = false;
  releasePointer(state.canvas, event.pointerId);

  if (setHoveredTarget(state, null)) {
    draw(state);
  }
}

function handlePointerLeave(state) {
  if (state.panning || state.geometryDrag || state.constraintGroupDrag || state.powerTrimDrag) {
    return;
  }

  state.pointerScreenPoint = null;
  state.sketchChainVertexHovering = false;
  state.sketchChainToggleRequiresExit = false;

  if (state.selectionBox) {
    state.selectionBox = null;
    updateDebugAttributes(state);
    draw(state);
    return;
  }

  if (setHoveredTarget(state, null)) {
    draw(state);
  }
}

function handleKeyDown(state, event) {
  if (event.target?.closest?.('.dxfer-context-menu, dialog.dxfer-cleanup')) return;
  if (state.disposed || isEditableKeyTarget(event.target)) {
    return;
  }

  const activeTool = normalizeToolName(state.activeTool);
  if (event.key === "Enter" && event.target === state.canvas && state.cornerPreview && !event.repeat) {
    invokeDotNet(state, "OnCornerApplyRequested");
    event.preventDefault();
    return;
  }
  if (event.key === "Escape") {
    cancelActiveTool(state);
    event.preventDefault();
    return;
  }

  if (event.key === 'Enter' && activeTool === 'slot' && !event.repeat) {
    commitCurrentSketchTool(state);
    event.preventDefault();
    updateDebugAttributes(state);
    draw(state);
    return;
  }

  if (event.key === "Delete" && activeTool === "select" && state.selectedKeys.size > 0) {
    invokeDotNet(state, "OnDeleteSelectionRequested", Array.from(state.selectedKeys));
    event.preventDefault();
  }
}

function cancelActiveTool(state) {
  state.paste = null;
  cancelGeometryDrag(state);
  state.dimensionDrag = null;
  state.dimensionAnchorOverrides.clear();
  state.clickCandidate = null;
  state.selectionBox = null;
  state.selectedKeys.clear();
  state.activeSelectionKey = null;
  notifySelectionChanged(state);
  state.activeTool = "select";
  state.cornerDrag = null;
  state.cornerPreview = null;
  state.patternEditing = false;
  state.toolDraft = createEmptyToolDraft();
  state.powerTrimDrag = null;
  state.sketchChainContext = null;
  state.sketchChainVertexHovering = false;
  state.sketchChainAutoTool = false;
  state.sketchChainToggleRequiresExit = false;
  state.acquiredSnapPoints = [];
  state.dimensionDraft = createEmptyDimensionDraft();
  clearTransientDimensionInputs(state);
  setHoveredTarget(state, null);
  invokeDotNet(state, "OnSketchToolCanceled");
  focusCanvasWithoutDimensionCommit(state);
  updateDebugAttributes(state);
  draw(state);
  return true;
}

function updateCornerDrag(state, screenPoint) {
  const drag = state.cornerDrag;
  const value = drag.value + (screenPoint.x - drag.startX) / drag.scale;
  invokeDotNet(state, "OnCornerSizeChanged", value);
}

function handleWheel(state, event) {
  if (state.disposed) {
    return;
  }

  event.preventDefault();

  const screenPoint = getPointerScreenPoint(state, event);
  state.pointerScreenPoint = screenPoint;
  const worldPoint = screenToWorld(state, screenPoint);
  const normalizedDelta = normalizeWheelDelta(event);
  if (adjustPolygonSideCount(state, normalizedDelta)) {
    updateDebugAttributes(state);
    draw(state);
    return;
  }

  const zoomDelta = state.invertWheelZoom ? -normalizedDelta : normalizedDelta;
  const zoomFactor = clamp(Math.exp(-zoomDelta * 0.001), 0.2, 5);
  const nextScale = clamp(state.view.scale * zoomFactor, MIN_VIEW_SCALE, MAX_VIEW_SCALE);

  if (nextScale === state.view.scale) {
    return;
  }

  state.view.scale = nextScale;
  state.view.offsetX = screenPoint.x - worldPoint.x * state.view.scale;
  state.view.offsetY = screenPoint.y + worldPoint.y * state.view.scale;

  if (state.paste) pasteAim(state, screenPoint);
  else setHoveredTarget(state, findNearestTarget(state, screenPoint));
  updateDebugAttributes(state);
  draw(state);
}

function handleDoubleClick(state, event) {
  if (state.disposed || state.panning || state.selectionBox || state.paste) {
    return;
  }

  const sketchTool = getSketchCreationTool(state);
  if (isVariablePointSketchTool(sketchTool) && commitCurrentSketchTool(state, true)) {
    focusCanvasWithoutDimensionCommit(state);
    updateDebugAttributes(state);
    draw(state);
    event.preventDefault();
    return;
  }

  if (sketchTool) {
    state.toolDraft = createEmptyToolDraft();
    state.sketchChainContext = null;
    state.sketchChainVertexHovering = false;
    state.sketchChainAutoTool = false;
    state.sketchChainToggleRequiresExit = false;
    setHoveredTarget(state, null);
    updateDebugAttributes(state);
    draw(state);
    event.preventDefault();
    return;
  }

  const screenPoint = getPointerScreenPoint(state, event);
  const target = findNearestWholeEntityTarget(state, screenPoint);
  if (!target) {
    return;
  }

  state.selectedKeys.clear();
  state.selectedKeys.add(target.key);
  state.activeSelectionKey = target.key;
  setHoveredTarget(state, target);
  notifySelectionChanged(state);
  updateDebugAttributes(state);
  draw(state);
  event.preventDefault();
}

export function getCanvasControlBounds(state) {
  const canvasRect = state.canvas.getBoundingClientRect();
  const workbench = state.canvas.closest?.(".dxfer-workbench");
  const panels = workbench?.querySelectorAll(".dxfer-tool-group, .dxfer-sync-control-bar") ?? [];
  return Array.from(panels, panel => {
    const r = panel.getBoundingClientRect();
    return { x: r.left - canvasRect.left, y: r.top - canvasRect.top, width: r.width, height: r.height };
  }).filter(r => r.width > 0 && r.height > 0);
}

function getClearCanvasViewport(state) {
  return getUnobscuredViewport(getCanvasCssSize(state), getCanvasControlBounds(state));
}

function fitToExtents(state) {
  const size = getCanvasCssSize(state);
  const viewport = getClearCanvasViewport(state);
  if (!viewport) return;
  const view = getFitViewForDocument(state.patternEditing && state.cornerPreview ? state.cornerPreview.document : state.document, size, viewport);

  state.view.scale = view.scale;
  state.view.offsetX = view.offsetX;
  state.view.offsetY = view.offsetY;
  updateDebugAttributes(state);
}

export function getMeasurementFeedback(state) {
  const span = state.measurement;
  if (state.activeTool !== "measure" || !span ||
      ![span.start?.x, span.start?.y, span.end?.x, span.end?.y].every(Number.isFinite)) return null;
  const dx = span.end.x - span.start.x, dy = span.end.y - span.start.y;
  return { start: worldToScreen(state, span.start), end: worldToScreen(state, span.end),
    deltaX: dx, deltaY: dy, distance: Math.hypot(dx, dy), approximate: span.approximate === true };
}

function drawMeasurementFeedback(state) {
  const measurement = getMeasurementFeedback(state);
  if (!measurement || !state.dimensionOverlay) {
    if (state.measurementFeedback) state.measurementFeedback.hidden = true;
    return;
  }
  const {context} = state;
  const {start, end} = measurement;
  const corner = {x:end.x, y:start.y};
  context.save();
  context.lineWidth = 1.5;
  context.setLineDash([5, 4]);
  for (const [a, b, color] of [[start,corner,"#ff8790"],[corner,end,"#72d9ad"],[start,end,"#ffd078"]]) {
    context.strokeStyle = color;
    context.beginPath(); context.moveTo(a.x,a.y); context.lineTo(b.x,b.y); context.stroke();
  }
  context.setLineDash([]);
  context.fillStyle = "#ffd078";
  for (const point of [start,end]) {context.beginPath();context.arc(point.x,point.y,3,0,Math.PI*2);context.fill();}
  context.restore();

  if (!state.measurementFeedback) {
    const panel = document.createElement("div");
    panel.className = "drawing-measurement-feedback";
    panel.setAttribute("role", "status");
    panel.setAttribute("aria-label", "Viewport measurement");
    for (let i=0;i<3;i++) {
      const row=document.createElement("div");
      row.append(document.createElement("span"),document.createElement("strong"));
      panel.append(row);
    }
    state.dimensionOverlay.append(panel);
    state.measurementFeedback = panel;
  }
  const panel = state.measurementFeedback;
  panel.hidden = false;
  const units = state.measurementUnits === "Unspecified" ? "units" : state.measurementUnits;
  const format = value => `${Number(value.toFixed(5))} ${units}`;
  const rows = [["Delta X",measurement.deltaX],["Delta Y",measurement.deltaY],
    [measurement.approximate ? "Approx. shortest" : "Shortest",measurement.distance]];
  rows.forEach(([label,value],i)=>{
    panel.children[i].children[0].textContent=label;
    panel.children[i].children[1].textContent=format(value);
  });
  const viewport = getClearCanvasViewport(state) ?? {x:0,y:0,...getCanvasCssSize(state)};
  panel.style.left = `${Math.max(viewport.x+8,Math.min(end.x+18,viewport.x+viewport.width-panel.offsetWidth-8))}px`;
  panel.style.top = `${Math.max(viewport.y+8,Math.min(end.y+18,viewport.y+viewport.height-panel.offsetHeight-8))}px`;
}

export function getFitViewForDocument(document, size, viewport = null) {
  const width = Math.max(1, Number(viewport?.width ?? size?.width) || 1);
  const height = Math.max(1, Number(viewport?.height ?? size?.height) || 1);
  const x = viewport?.x ?? 0;
  const y = viewport?.y ?? 0;
  const bounds = getDocumentBounds(document);

  if (!bounds) {
    return {
      scale: DEFAULT_BLANK_VIEW_SCALE,
      offsetX: x + width / 2,
      offsetY: y + height / 2
    };
  }

  const worldWidth = Math.max(bounds.maxX - bounds.minX, 1);
  const worldHeight = Math.max(bounds.maxY - bounds.minY, 1);
  const availableWidth = Math.max(1, width - DEFAULT_FIT_MARGIN * 2);
  const availableHeight = Math.max(1, height - DEFAULT_FIT_MARGIN * 2);
  const scale = clamp(
    Math.min(availableWidth / worldWidth, availableHeight / worldHeight),
    MIN_VIEW_SCALE,
    MAX_VIEW_SCALE);
  const centerX = (bounds.minX + bounds.maxX) / 2;
  const centerY = (bounds.minY + bounds.maxY) / 2;

  return {
    scale,
    offsetX: x + width / 2 - centerX * scale,
    offsetY: y + height / 2 + centerY * scale
  };
}

function worldToScreen(state, point) {
  return {
    x: point.x * state.view.scale + state.view.offsetX,
    y: -point.y * state.view.scale + state.view.offsetY
  };
}

function screenToWorld(state, point) {
  return {
    x: (point.x - state.view.offsetX) / state.view.scale,
    y: (state.view.offsetY - point.y) / state.view.scale
  };
}

function midpointScreenPoint(first, second) {
  return {
    x: (first.x + second.x) / 2,
    y: (first.y + second.y) / 2
  };
}

function getScreenNormal(first, second) {
  const dx = second.x - first.x;
  const dy = second.y - first.y;
  const length = Math.hypot(dx, dy);
  if (length <= 0.000001) {
    return { x: 0, y: -1 };
  }

  return {
    x: -dy / length,
    y: dx / length
  };
}

export function getSketchWorldPoint(state, screenPoint, target = state.hoveredTarget, event = null, toolOverride = null) {
  const tool = toolOverride || getSketchCreationTool(state);
  const acceptedSnap = getTargetWorldSnapPoint(target);
  // A second automatic axis adjustment would invalidate the accepted target
  // and discard its persistent relation. Explicit Shift remains an override.
  if (acceptedSnap && !event?.shiftKey) return copyPoint(acceptedSnap);
  if (target && target.kind === "point" && target.point) {
    return applyPolarSnapIfRequested(state, target.point, tool, event);
  }

  if (target && target.snapPoint) {
    return applyPolarSnapIfRequested(state, target.snapPoint, tool, event);
  }

  return applyPolarSnapIfRequested(state, screenToWorld(state, screenPoint), tool, event);
}

export function findNearestTarget(state, screenPoint) {
  const constraintTool = getConstraintTool(state);
  let { nearestPointHit, nearestEdgeHit } = getNearestEntityHits(state, screenPoint, constraintTool);
  if (canPickOrigin(state)) {
    const distance = distanceBetweenScreenPoints(screenPoint, worldToScreen(state, { x: 0, y: 0 }));
    const selected = [...(state.selectedKeys || []), ...(state.dimensionDraft?.selectionKeys || [])];
    const nearestPoint = getTargetWorldSnapPoint(nearestPointHit?.target);
    const pointAlreadySelected = (constraintTool || isDimensionTool(state)) && nearestPointHit && selected.includes(nearestPointHit.target.key)
      && nearestPoint && Math.hypot(nearestPoint.x, nearestPoint.y) < 1e-9;
    if (distance <= SNAP_POINT_TOLERANCE && (!nearestPointHit || nearestPointHit.distance > SNAP_POINT_TOLERANCE || pointAlreadySelected)) {
      nearestPointHit = { target: createOriginTarget(), distance };
    }
  }

  const immediateTarget = resolveNearestTargetHit({
    nearestPointHit,
    nearestEdgeHit,
    constraintTool,
    snapPointTolerance: SNAP_POINT_TOLERANCE,
    hitTestTolerance: HIT_TEST_TOLERANCE,
    edgeFallback: false
  });
  if (getSketchCreationTool(state) === "centercircle") {
    const tangentHit = getDynamicSketchSnapHit(state, screenPoint, nearestEdgeHit?.target);
    if (tangentHit?.target.tangentReferenceKey
      && (!immediateTarget || sameOptionalWorldPoint(getTargetWorldSnapPoint(immediateTarget), tangentHit.target.point))) {
      return tangentHit.target;
    }
  }
  if (immediateTarget || constraintTool) {
    return immediateTarget;
  }

  const dimensionHit = getPersistentDimensionHit(state, screenPoint);
  const dynamicPointHit = getDynamicSketchSnapHit(state, screenPoint, nearestEdgeHit ? nearestEdgeHit.target : null);
  return resolveNearestTargetHit({
    nearestEdgeHit,
    dimensionHit,
    dynamicPointHit,
    snapPointTolerance: SNAP_POINT_TOLERANCE,
    hitTestTolerance: HIT_TEST_TOLERANCE
  });
}

function findNearestPowerTrimTarget(state, screenPoint) {
  const { nearestPointHit, nearestEdgeHit, edgeHits } = getNearestEntityHits(state, screenPoint, null, true);
  const rawPoint = screenToWorld(state, screenPoint);
  const alternateEdgeHit = getPowerTrimAlternateEdgeHit(nearestPointHit, edgeHits, {
    snapPointTolerance: SNAP_POINT_TOLERANCE,
    hitTestTolerance: HIT_TEST_TOLERANCE,
    getEntityKind
  });
  if (alternateEdgeHit) {
    return alternateEdgeHit.target;
  }

  if (nearestEdgeHit && nearestEdgeHit.distance <= HIT_TEST_TOLERANCE) {
    return nearestEdgeHit.target;
  }

  if (nearestEdgeHit
    && nearestEdgeHit.distance <= POWER_TRIM_EXTEND_HIT_TEST_TOLERANCE
    && isPowerTrimExtendPick(nearestEdgeHit.target, rawPoint)) {
    return nearestEdgeHit.target;
  }

  return nearestPointHit && nearestPointHit.distance <= SNAP_POINT_TOLERANCE
    ? nearestPointHit.target
    : null;
}

export function pickPatternDirection(state, screenPoint) {
  const widget = state.canvas.parentElement?.querySelector?.('.pattern-viewport-controls');
  const axis = widget?.dataset.patternDirectionPicking;
  if (!state.patternEditing || !['U', 'V'].includes(axis)) return false;
  // A direction pick is not a geometry selection/drag. Prefer the actual edge
  // even at its midpoint or endpoint, and allow protected reference geometry.
  const {nearestEdgeHit} = getNearestEntityHits(state, screenPoint, null, false, true);
  if (nearestEdgeHit && nearestEdgeHit.distance <= HIT_TEST_TOLERANCE)
    invokeDotNet(state, 'OnPatternDirectionPicked', widget.dataset.patternId, axis, nearestEdgeHit.target.key);
  return true;
}

// Only geometry that reaches the pick aperture can contribute a point snap.
// Keep the original order (including locked references) and test whole pairs
// so intersection keys keep their ordinal even when other crossings are far away.
function nearbySnapEntities(state, entities, screenPoint) {
  const cursor = screenToWorld(state, screenPoint);
  const reach = SNAP_POINT_TOLERANCE / state.view.scale + 2 * WORLD_GEOMETRY_TOLERANCE;
  const within = (point, margin) =>
    Math.abs(point.x - cursor.x) <= margin && Math.abs(point.y - cursor.y) <= margin;

  return entities.filter(entity => {
    const kind = getEntityKind(entity);
    if (kind === "circle" || kind === "arc") {
      const center = getEntityCenter(entity);
      const radius = getEntityRadius(entity);
      // A partial arc still exposes its center. Include the tangent tolerance.
      return center && isFinitePositive(radius) && within(center, reach + radius * (1 + RELATIVE_TANGENT_TOLERANCE));
    }
    if (kind === "ellipse") {
      const ellipse = getEllipseFromEntity(entity);
      return ellipse && within(ellipse.center, reach + Math.max(ellipse.majorLength, ellipse.minorLength));
    }
    if (kind === "point") {
      const point = getPointEntityLocation(entity);
      return point && within(point, reach);
    }

    let bounds = kind === "polygon" ? includeBoundsPoint(null, getEntityCenter(entity)) : null;
    for (const point of getEntityPoints(entity)) bounds = includeBoundsPoint(bounds, point);
    if (bounds) {
      // Segment intersections accept parameters slightly beyond either end.
      const pad = reach + WORLD_GEOMETRY_TOLERANCE * Math.max(bounds.maxX - bounds.minX, bounds.maxY - bounds.minY);
      if (cursor.x >= bounds.minX - pad && cursor.x <= bounds.maxX + pad
        && cursor.y >= bounds.minY - pad && cursor.y <= bounds.maxY + pad) return true;
    }

    // A selected spline can have editable grips outside its sampled path.
    return shouldShowPersistentSplineHandles(state, entity)
      && (getSplineEditableSnapPoints(entity).some(snap => within(snap.point, reach))
        || getSplineTangentHandleSnapPoints(entity).some(snap => within(snap.point, reach)));
  });
}

function getNearestEntityHits(state, screenPoint, constraintTool = null, includeEdgeHits = false, includeLocked = false) {
  let nearestPointHit = null;
  let nearestEdgeHit = null;
  const edgeHits = includeEdgeHits ? [] : null;

  const entities = getDocumentEntities(state.document);
  const candidates = nearbySnapEntities(state, entities, screenPoint);
  for (const entity of candidates) {
    if (entity.isLocked && !includeLocked) continue;
    const pointHit = getEntityPointHit(state, entity, screenPoint, candidates);
    if (pointHit
      && (!constraintTool || isTargetEligibleForConstraintTool(constraintTool, pointHit.target))
      && (preferRealGripAtSamePoint(state, pointHit, nearestPointHit)
        ?? (!nearestPointHit || pointHit.distance < nearestPointHit.distance))) {
      nearestPointHit = pointHit;
    }
  }

  // Dynamic inference and Power Trim also use edges outside the point aperture.
  for (const entity of entities) {
    if (entity.isLocked && !includeLocked) continue;
    const edgeHit = getEntityEdgeHit(state, entity, screenPoint);
    if (edgeHit
      && (!constraintTool || isTargetEligibleForConstraintTool(constraintTool, edgeHit.target))
      && (!nearestEdgeHit || edgeHit.distance < nearestEdgeHit.distance)) {
      nearestEdgeHit = edgeHit;
    }

    if (edgeHits && edgeHit && (!constraintTool || isTargetEligibleForConstraintTool(constraintTool, edgeHit.target))) {
      edgeHits.push(edgeHit);
    }
  }

  return { nearestPointHit, nearestEdgeHit, edgeHits };
}

function preferRealGripAtSamePoint(state, candidate, current) {
  if (state.activeTool !== "select" || !candidate || !current) return null;
  const a = getTargetWorldSnapPoint(candidate.target), b = getTargetWorldSnapPoint(current.target);
  if (!a || !b || !sameOptionalWorldPoint(a, b)) return null;
  const synthetic = target => target.kind === "point" && /^(intersection|tangent)-/.test(target.label || "");
  const candidateSynthetic = synthetic(candidate.target), currentSynthetic = synthetic(current.target);
  // A crossing is a snap location, not an editable vertex of the carrier entity.
  return candidateSynthetic !== currentSynthetic ? !candidateSynthetic : null;
}

function findNearestWholeEntityTarget(state, screenPoint) {
  let nearestTarget = null;
  let nearestDistance = Number.POSITIVE_INFINITY;

  for (const entity of getDocumentEntities(state.document)) {
    if (entity.isLocked) continue;
    const target = createEntityTarget(entity);
    if (!target) {
      continue;
    }

    const distance = getEntityScreenDistance(state, entity, screenPoint);
    if (distance < nearestDistance) {
      nearestDistance = distance;
      nearestTarget = target;
    }
  }

  return nearestDistance <= HIT_TEST_TOLERANCE ? nearestTarget : null;
}

function findNearestSelectedSplineTarget(state, screenPoint) {
  return findNearestSplineTarget(state, screenPoint, true);
}

function findNearestSplineTarget(state, screenPoint, selectedOnly = false) {
  let nearestHit = null;
  for (const entity of getDocumentEntities(state.document)) {
    if (entity.isLocked) continue;
    const id = getEntityId(entity);
    if (!id || getEntityKind(entity) !== "spline" || getEntityFitPoints(entity).length < 2) {
      continue;
    }

    if (selectedOnly && !state.selectedKeys?.has(id)) {
      continue;
    }

    const hit = getSampledCurveEdgeHit(state, entity, screenPoint);
    if (hit && (!nearestHit || hit.distance < nearestHit.distance)) {
      nearestHit = hit;
    }
  }

  return nearestHit && nearestHit.distance <= HIT_TEST_TOLERANCE
    ? nearestHit.target
    : null;
}

export function getAddSplinePointRequest(state, screenPoint, selectedOnly = false) {
  const target = findNearestSplineTarget(state, screenPoint, selectedOnly);
  const point = getAddSplinePointPickPoint(target);
  return target && point
    ? { targetKey: target.key, target, point }
    : null;
}

function getPersistentDimensionHit(state, screenPoint) {
  let nearestHit = null;
  for (const dimension of getPersistentDimensionDescriptors(state)) {
    const distance = getDimensionScreenDistance(state, dimension, screenPoint);
    if (!Number.isFinite(distance)) {
      continue;
    }

    if (!nearestHit || distance < nearestHit.distance) {
      nearestHit = {
        target: createDimensionTarget(dimension),
        distance
      };
    }
  }

  return nearestHit;
}

function getDimensionScreenDistance(state, dimension, screenPoint) {
  if (!dimension || !dimension.geometry) {
    return Number.POSITIVE_INFINITY;
  }

  const labelDistance = dimension.point
    ? getDimensionLabelScreenDistance(state, dimension, screenPoint)
    : Number.POSITIVE_INFINITY;
  const geometryDistance = getDimensionGeometryScreenDistance(state, dimension, screenPoint);
  return Math.min(labelDistance, geometryDistance);
}

function getDimensionLabelScreenDistance(state, dimension, screenPoint) {
  const text = getDimensionDisplayText(dimension);
  const width = Math.max(44, measureDimensionCanvasText(state, text) + 16);
  const height = 24;
  const dx = Math.max(0, Math.abs(screenPoint.x - dimension.point.x) - width / 2);
  const dy = Math.max(0, Math.abs(screenPoint.y - dimension.point.y) - height / 2);
  return Math.hypot(dx, dy);
}

function getDimensionGeometryScreenDistance(state, dimension, screenPoint) {
  const geometry = dimension.geometry;
  if (geometry.type === "linear") {
    const textWidth = measureDimensionCanvasText(state, getDimensionDisplayText(dimension));
    const screenGeometry = getDimensionLinearScreenGeometry(state, geometry, textWidth);
    const segments = screenGeometry
      ? screenGeometry.extensionSegments.concat(screenGeometry.dimensionSegments)
      : [];
    return getScreenSegmentsDistance(screenPoint, segments);
  }

  if (geometry.type === "radial") {
    const center = worldToScreen(state, geometry.center);
    const anchor = worldToScreen(state, geometry.anchorPoint);
    const radius = geometry.radius * state.view.scale;
    const textWidth = measureDimensionCanvasText(state, getDimensionDisplayText(dimension));
    const edgeOverride = getArcRadialDimensionEdgeOverride(state, geometry);
    const screenGeometry = getRadialDimensionScreenGeometry(center, radius, anchor, geometry.diameter, textWidth, edgeOverride);
    return getScreenSegmentsDistance(screenPoint, screenGeometry.segments);
  }

  if (geometry.type === "arcangle") {
    const angleGeometry = getArcAngleDimensionScreenGeometry(
      state,
      geometry.center,
      geometry.radius,
      geometry.startAngleDegrees,
      geometry.endAngleDegrees,
      geometry.anchorPoint);
    if (!angleGeometry) {
      return Number.POSITIVE_INFINITY;
    }

    const extensionDistance = getScreenSegmentsDistance(screenPoint, angleGeometry.extensionSegments);
    const radialDistance = Math.abs(distanceBetweenScreenPoints(screenPoint, angleGeometry.vertex) - angleGeometry.radius);
    return Math.min(extensionDistance, radialDistance);
  }

  if (geometry.type === "angle") {
    const angleGeometry = getAngleDimensionScreenGeometry(
      state,
      geometry.firstLine,
      geometry.secondLine,
      geometry.vertex,
      geometry.anchorPoint,
      dimension.value);
    if (!angleGeometry) {
      return Number.POSITIVE_INFINITY;
    }

    const extensionDistance = getScreenSegmentsDistance(screenPoint, angleGeometry.extensionSegments);
    const radialDistance = Math.abs(distanceBetweenScreenPoints(screenPoint, angleGeometry.vertex) - angleGeometry.radius);
    return Math.min(extensionDistance, radialDistance);
  }

  return Number.POSITIVE_INFINITY;
}

function getScreenSegmentsDistance(screenPoint, segments) {
  if (!Array.isArray(segments) || segments.length === 0) {
    return Number.POSITIVE_INFINITY;
  }

  return segments.reduce((nearest, segment) => {
    const projection = closestPointOnScreenSegment(screenPoint, segment.start, segment.end);
    return Math.min(nearest, projection.distance);
  }, Number.POSITIVE_INFINITY);
}

function getEntityPointHit(state, entity, screenPoint, entities) {
  if (getEntityKind(entity) === "point") {
    return getPointEntityHit(state, entity, screenPoint);
  }

  let nearestHit = null;

  for (const snapPoint of getSnapPoints(state, entity, entities)) {
    const screenSnapPoint = worldToScreen(state, snapPoint.point);
    const distance = distanceBetweenScreenPoints(screenPoint, screenSnapPoint);
    const priority = Number(snapPoint.priority || 0);
    const nearestPriority = nearestHit ? Number(nearestHit.priority || 0) : 0;
    const candidate = { target: createPointTarget(entity, snapPoint.label, snapPoint.point), distance, priority };
    if (preferRealGripAtSamePoint(state, candidate, nearestHit) ?? (!nearestHit
      || distance < nearestHit.distance
      || (priority > nearestPriority
        && distance <= PRIORITY_POINT_HIT_TOLERANCE
        && nearestHit.distance <= SNAP_POINT_TOLERANCE
        && nearestHit.distance > STRONG_POINT_HIT_TOLERANCE)
      || (Math.abs(distance - nearestHit.distance) <= 0.000001 && priority > nearestPriority))) {
      nearestHit = candidate;
    }
  }

  return nearestHit;
}

function getEntityEdgeHit(state, entity, screenPoint) {
  const kind = getEntityKind(entity);

  switch (kind) {
    case "point":
      return getPointEntityHit(state, entity, screenPoint);
    case "line":
      return getLineEdgeHit(state, entity, screenPoint);
    case "polyline":
      return getPolylineSegmentScreenHit(state, entity, screenPoint);
    case "polygon":
      return getPolygonEdgeHit(state, entity, screenPoint);
    case "spline":
      return getSampledCurveEdgeHit(state, entity, screenPoint);
    case "circle":
      return getCircleEdgeHit(state, entity, screenPoint);
    case "arc":
      return getArcEdgeHit(state, entity, screenPoint);
    case "ellipse":
      return getEllipseEdgeHit(state, entity, screenPoint);
    default:
      return null;
  }
}

export function getDynamicSketchSnapHit(state, screenPoint, highlightedTarget = null) {
  const tool = getSketchCreationTool(state);
  if (!tool) {
    return null;
  }

  const worldPoint = screenToWorld(state, screenPoint);
  const candidates = [];
  addAcquiredProjectionSnapCandidates(candidates, state, worldPoint);
  addHighlightedGeometryOrthoSnapCandidates(candidates, state, highlightedTarget);
  addLineStartGeometrySnapCandidate(candidates, state, tool, worldPoint);
  addDynamicTangentSnapCandidates(candidates, state, tool, highlightedTarget, worldPoint);
  addTangentArcQuadrantCandidates(candidates, state, tool, worldPoint);

  const hits = [];
  for (const candidate of candidates) {
    const screenCandidate = worldToScreen(state, candidate.point);
    const distance = distanceBetweenScreenPoints(screenPoint, screenCandidate);
    const priority = Number(candidate.priority || 0);
    if (distance <= SNAP_POINT_TOLERANCE) {
      hits.push({
        target: { ...createDynamicPointTarget(candidate.label, candidate.point, candidate.guides),
          ...(candidate.creationRelations ? { creationRelations: candidate.creationRelations } : {}),
          ...(candidate.tangentReferenceKey ? { tangentReferenceKey: candidate.tangentReferenceKey } : {}) },
        distance,
        priority
      });
    }
  }

  if (hits.length === 0) {
    return null;
  }

  hits.sort((first, second) =>
    second.priority - first.priority
    || first.distance - second.distance);
  return hits[0];
}

function addTangentArcQuadrantCandidates(candidates, state, tool, worldPoint) {
  const points = state.toolDraft?.points;
  if (tool !== "tangentarc" || points?.length !== 2) return;
  const keyedRadius = state.toolDraft.dimensionValues?.radius;
  const end = Number.isFinite(keyedRadius) && keyedRadius > 0
    ? getTangentArcEndPointWithRadius(points[0], points[1], worldPoint, keyedRadius)
    : worldPoint;
  if (!end) return;
  const arc = getTangentArc(points[0], points[1], end);
  if (!arc || !Number.isFinite(arc.radius)) return;
  // A candidate on this same circle keeps the start and its tangent unchanged.
  for (const angle of [0, 90, 180, 270]) {
    const point = pointOnCircle(arc.center, arc.radius, angle);
    if (distanceBetweenWorldPoints(point, points[0]) <= WORLD_GEOMETRY_TOLERANCE) continue;
    const horizontal = angle % 180 === 0;
    candidates.push({
      label: `arc-quadrant-${horizontal ? "horizontal" : "vertical"}`,
      point,
      creationRelations: [{ kind: horizontal ? "ArcQuadrantHorizontal" : "ArcQuadrantVertical", referenceKeys: [] }],
      guides: [{ orientation: "segment", start: arc.center, point }],
      priority: 12
    });
  }
}

function addAcquiredProjectionSnapCandidates(candidates, state, worldPoint) {
  pruneExpiredAcquiredSnapPoints(state);
  if (state.acquiredSnapPoints.length === 0) {
    return;
  }

  if (state.acquiredSnapPoints.length === 2) {
    const first = state.acquiredSnapPoints[0];
    const second = state.acquiredSnapPoints[1];
    addAcquiredIntersectionCandidate(candidates, state, first, second);
    addAcquiredIntersectionCandidate(candidates, state, second, first);
    addAcquiredMidpointCandidate(candidates, state, first, second);
  }

  for (const acquired of state.acquiredSnapPoints) {
    const verticalPoint = { x: acquired.point.x, y: worldPoint.y };
    if (isWorldPointWithinScreenDistance(state, acquired.point, verticalPoint)) {
      touchAcquiredSnapPoint(acquired);
      candidates.push({
        label: `project-v-${acquired.label}`,
        creationRelations: acquiredCreationRelation(acquired, 'Vertical'),
        point: verticalPoint,
        guides: [{ orientation: "vertical", point: acquired.point }],
        priority: 2
      });
    }

    const horizontalPoint = { x: worldPoint.x, y: acquired.point.y };
    if (isWorldPointWithinScreenDistance(state, acquired.point, horizontalPoint)) {
      touchAcquiredSnapPoint(acquired);
      candidates.push({
        label: `project-h-${acquired.label}`,
        creationRelations: acquiredCreationRelation(acquired, 'Horizontal'),
        point: horizontalPoint,
        guides: [{ orientation: "horizontal", point: acquired.point }],
        priority: 2
      });
    }
  }
}

function acquiredCreationRelation(acquired, kind) {
  const key = acquired.referenceKey || persistentSnapPointKey(acquired.key);
  return key ? [{kind, referenceKeys: [key]}] : [];
}

function addAcquiredMidpointCandidate(candidates, state, first, second) {
  if (distanceBetweenWorldPoints(first.point, second.point) <= WORLD_GEOMETRY_TOLERANCE) {
    return;
  }

  const point = midpoint(first.point, second.point);
  if (!isWorldPointWithinScreenDistance(state, first.point, point)
    || !isWorldPointWithinScreenDistance(state, second.point, point)) {
    return;
  }

  touchAcquiredSnapPoint(first);
  touchAcquiredSnapPoint(second);
  candidates.push({
    label: `midpoint-${first.label}-${second.label}`,
    point,
    guides: [{ orientation: "segment", start: first.point, point: second.point }],
    priority: 6
  });
}

function addAcquiredIntersectionCandidate(candidates, state, verticalSource, horizontalSource) {
  if (Math.abs(verticalSource.point.x - horizontalSource.point.x) <= WORLD_GEOMETRY_TOLERANCE
    || Math.abs(verticalSource.point.y - horizontalSource.point.y) <= WORLD_GEOMETRY_TOLERANCE) {
    return;
  }

  const point = {
    x: verticalSource.point.x,
    y: horizontalSource.point.y
  };
  if (!isWorldPointWithinScreenDistance(state, verticalSource.point, point)
    || !isWorldPointWithinScreenDistance(state, horizontalSource.point, point)) {
    return;
  }

  touchAcquiredSnapPoint(verticalSource);
  touchAcquiredSnapPoint(horizontalSource);
  candidates.push({
    label: `project-${verticalSource.label}-${horizontalSource.label}`,
    creationRelations: [...acquiredCreationRelation(verticalSource, 'Vertical'), ...acquiredCreationRelation(horizontalSource, 'Horizontal')],
    point,
    guides: [
      { orientation: "vertical", point: verticalSource.point },
      { orientation: "horizontal", point: horizontalSource.point }
    ],
    priority: 9
  });
}

function addHighlightedGeometryOrthoSnapCandidates(candidates, state, highlightedTarget) {
  if (state.acquiredSnapPoints.length === 0
    || !highlightedTarget
    || !highlightedTarget.entity
    || !highlightedTarget.snapPoint) {
    return;
  }

  const entityId = getEntityId(highlightedTarget.entity) || "entity";
  for (const acquired of state.acquiredSnapPoints) {
    const points = getEntityOrthographicSnapPoints(highlightedTarget.entity, acquired.point, highlightedTarget.snapPoint);
    for (const snap of points) {
      if (!isWorldPointWithinScreenDistance(state, acquired.point, snap.point)) {
        continue;
      }

      touchAcquiredSnapPoint(acquired);
      candidates.push({
        label: `project-${snap.orientation}-${acquired.label}-${entityId}-${snap.index}`,
        creationRelations: [
          ...acquiredCreationRelation(acquired, snap.orientation === 'vertical' ? 'Vertical' : 'Horizontal'),
          ...(getEntityKind(highlightedTarget.entity) === 'line' ? [{kind: 'PointOnLine', referenceKeys: [entityId]}] : [])
        ],
        point: snap.point,
        guides: [{ orientation: snap.orientation === "vertical" ? "vertical" : "horizontal", point: acquired.point }],
        priority: 7
      });
    }
  }
}

function touchAcquiredSnapPoint(acquired) {
  if (acquired) {
    acquired.acquiredAt = getInteractionTimestamp();
  }
}

function addLineStartGeometrySnapCandidate(candidates, state, tool, worldPoint) {
  if ((tool !== "line" && tool !== "midpointline")
    || !state.toolDraft
    || !Array.isArray(state.toolDraft.points)
    || state.toolDraft.points.length !== 1
    || !worldPoint) {
    return;
  }

  const anchor = state.toolDraft.points[0];
  const startTarget = state.toolDraft.startSnapTarget;
  if (!anchor
    || !startTarget
    || !startTarget.entity
    || !startTarget.snapPoint
    || !sameOptionalWorldPoint(anchor, startTarget.snapPoint)) {
    return;
  }

  const startSnap = getLineStartGeometrySnap(startTarget, anchor);
  if (!startSnap) {
    return;
  }

  const directions = [startSnap];
  if (startSnap.kind === "normal") {
    const entity = startTarget.entity;
    const center = getEntityCenter(entity), radius = getEntityRadius(entity);
    const angle = center && radiansToDegrees(Math.atan2(anchor.y - center.y, anchor.x - center.x));
    if (center && isFinitePositive(radius)
      && Math.abs(distanceBetweenWorldPoints(center, anchor) - radius) <= WORLD_GEOMETRY_TOLERANCE
      && (getEntityKind(entity) !== "arc" || isAngleOnArc(angle, getEntityStartAngle(entity), getEntityEndAngle(entity)))) {
      directions.push({ kind: "tangent", direction: { x: -startSnap.direction.y, y: startSnap.direction.x } });
    }
  }
  for (const snap of directions) {
    const along = dotPoints(subtractPoints(worldPoint, anchor), snap.direction);
    if (Math.abs(along) <= WORLD_GEOMETRY_TOLERANCE) continue;
    const point = { x: anchor.x + snap.direction.x * along, y: anchor.y + snap.direction.y * along };
    const entityId = startTarget.entityId || getEntityId(startTarget.entity) || "entity";
    candidates.push({ label: `${snap.kind}-${entityId}`, point,
      guides: [{ orientation: "segment", start: anchor, point }], priority: 9 });
  }
}

function getLineStartGeometrySnap(startTarget, anchor) {
  const entity = startTarget && startTarget.entity;
  const kind = getEntityKind(entity);
  if (kind === "line" || kind === "polyline" || kind === "polygon") {
    const segment = getClosestLinearSegmentAtPoint(entity, anchor, startTarget.segmentIndex);
    if (!segment) {
      return null;
    }

    const segmentDirection = normalizeWorldVector(subtractPoints(segment.end, segment.start));
    return segmentDirection
      ? {
        kind: "perpendicular",
        direction: { x: -segmentDirection.y, y: segmentDirection.x }
      }
      : null;
  }

  if (kind === "circle" || kind === "arc") {
    const center = getEntityCenter(entity);
    const direction = center ? normalizeWorldVector(subtractPoints(anchor, center)) : null;
    return direction
      ? {
        kind: "normal",
        direction
      }
      : null;
  }

  return null;
}

function getClosestLinearSegmentAtPoint(entity, point, preferredSegmentIndex = null) {
  const segments = getLinearSegments(entity);
  if (segments.length === 0 || !point) {
    return null;
  }

  if (Number.isInteger(preferredSegmentIndex)) {
    const preferred = segments.find(segment => segment.segmentIndex === preferredSegmentIndex);
    if (preferred) {
      return preferred;
    }
  }

  let closest = null;
  let closestDistance = Number.POSITIVE_INFINITY;
  for (const segment of segments) {
    const projection = closestPointOnWorldSegment(point, segment.start, segment.end);
    if (projection.distance < closestDistance) {
      closest = segment;
      closestDistance = projection.distance;
    }
  }

  return closestDistance <= WORLD_GEOMETRY_TOLERANCE ? closest : null;
}

function addDynamicTangentSnapCandidates(candidates, state, tool, highlightedTarget = null, worldPoint = null) {
  if (tool === "centercircle") {
    addCenterCircleTangentSnapCandidates(candidates, state);
    return;
  }
  if (tool === "threepointcircle") {
    addThreePointCircleTangentSnapCandidates(candidates, state, highlightedTarget);
    return;
  }

  if (tool !== "line" && tool !== "midpointline") {
    return;
  }

  if (!state.toolDraft || state.toolDraft.points.length === 0) {
    return;
  }

  const anchor = state.toolDraft.points[0];
  addSketchChainTangentSnapCandidate(candidates, state, anchor, worldPoint);

  for (const entity of getDocumentEntities(state.document)) {
    if (!isCurveEntity(entity)) {
      continue;
    }

    const entityId = getEntityId(entity) || "curve";
    const tangentPoints = getPointCurveTangentPoints(anchor, entity);
    for (let index = 0; index < tangentPoints.length; index += 1) {
      candidates.push({
        label: `tangent-${entityId}-${index}`,
        point: tangentPoints[index],
        guides: [{ orientation: "segment", start: anchor, point: tangentPoints[index] }],
        priority: 8
      });
    }
  }
}

function addCenterCircleTangentSnapCandidates(candidates, state) {
  if (state.toolDraft?.points?.length !== 1) return;
  const center = state.toolDraft.points[0];
  const add = (point, referenceKey, label) => {
    if (distanceBetweenWorldPoints(center, point) <= WORLD_GEOMETRY_TOLERANCE) return;
    candidates.push({ label: `circle-tangent-${label}`, point, tangentReferenceKey: referenceKey,
      guides: [{ orientation: "segment", start: center, point }], priority: 10 });
  };
  for (const entity of getDocumentEntities(state.document)) {
    const kind = getEntityKind(entity), id = getEntityId(entity);
    if (kind === "line" || kind === "polyline") {
      for (const segment of getLinearSegments(entity)) {
        const delta = subtractPoints(segment.end, segment.start), lengthSquared = dotPoints(delta, delta);
        if (lengthSquared <= WORLD_GEOMETRY_TOLERANCE ** 2) continue;
        const parameter = dotPoints(subtractPoints(center, segment.start), delta) / lengthSquared;
        if (parameter < 0 || parameter > 1) continue;
        const point = { x: segment.start.x + parameter * delta.x, y: segment.start.y + parameter * delta.y };
        const reference = Number.isInteger(segment.segmentIndex) ? `${id}|segment|${segment.segmentIndex}` : id;
        add(point, reference, `${id}-${segment.segmentIndex ?? "line"}`);
      }
    } else if (kind === "circle" || kind === "arc") {
      const peerCenter = getEntityCenter(entity), radius = getEntityRadius(entity);
      const direction = peerCenter && normalizeWorldVector(subtractPoints(center, peerCenter));
      if (!direction || !isFinitePositive(radius)) continue;
      for (const sign of [1, -1]) {
        const point = { x: peerCenter.x + sign * radius * direction.x, y: peerCenter.y + sign * radius * direction.y };
        const angle = radiansToDegrees(Math.atan2(point.y - peerCenter.y, point.x - peerCenter.x));
        if (kind === "arc" && !isAngleOnArc(angle, getEntityStartAngle(entity), getEntityEndAngle(entity))) continue;
        add(point, id, `${id}-${sign}`);
      }
    }
  }
}

function drawDimensionTarget(state, dimension, style) {
  if (!dimension || !dimension.point) {
    return;
  }

  const { context } = state;
  const width = Math.max(44, measureDimensionCanvasText(state, getDimensionDisplayText(dimension)) + 16);
  const height = 24;
  context.save();
  context.strokeStyle = style.strokeStyle;
  context.lineWidth = style.lineWidth;
  context.setLineDash(style.lineDash || []);
  if (style.glow) {
    context.shadowColor = "rgba(125, 211, 252, 0.55)";
    context.shadowBlur = 8;
  }

  context.strokeRect(dimension.point.x - width / 2, dimension.point.y - height / 2, width, height);
  context.restore();
}

function addSketchChainTangentSnapCandidate(candidates, state, anchor, worldPoint) {
  const chainContext = state && state.sketchChainContext;
  if (!chainContext
    || !chainContext.isTangentContinuation
    || !chainContext.point
    || !chainContext.tangentPoint
    || !worldPoint
    || !sameOptionalWorldPoint(anchor, chainContext.point)) {
    return;
  }

  const tangent = normalizeWorldVector(subtractPoints(chainContext.tangentPoint, chainContext.point));
  if (!tangent) {
    return;
  }

  const along = dotPoints(subtractPoints(worldPoint, chainContext.point), tangent);
  if (along <= WORLD_GEOMETRY_TOLERANCE) {
    return;
  }

  const point = {
    x: chainContext.point.x + tangent.x * along,
    y: chainContext.point.y + tangent.y * along
  };
  candidates.push({
    label: "tangent-chain",
    point,
    guides: [{ orientation: "segment", start: chainContext.point, point }],
    priority: 10
  });
}

function addThreePointCircleTangentSnapCandidates(candidates, state, highlightedTarget) {
  if (!highlightedTarget
    || !highlightedTarget.entity
    || !state.toolDraft
    || state.toolDraft.points.length !== 2) {
    return;
  }

  const first = state.toolDraft.points[0];
  const second = state.toolDraft.points[1];
  const entity = highlightedTarget.entity;
  const entityId = getEntityId(entity) || "entity";
  const kind = getEntityKind(entity);
  let tangentPoints = [];

  if (kind === "line" || kind === "polyline" || kind === "spline") {
    const segments = getHighlightedLinearSegments(entity, highlightedTarget);
    for (const segment of segments) {
      tangentPoints = tangentPoints.concat(getThreePointCircleLinearTangentPoints(first, second, segment));
    }
  } else if (kind === "circle" || kind === "arc") {
    tangentPoints = getThreePointCircleCurveTangentPoints(first, second, entity);
  }

  for (let index = 0; index < tangentPoints.length; index += 1) {
    const point = tangentPoints[index];
    candidates.push({
      label: `circle-tangent-${entityId}-${index}`,
      point,
      guides: [{ orientation: "segment", start: first, point }],
      priority: 8
    });
  }
}

function getHighlightedLinearSegments(entity, highlightedTarget) {
  const segments = getLinearSegments(entity);
  if (highlightedTarget
    && highlightedTarget.kind === "segment"
    && Number.isInteger(highlightedTarget.segmentIndex)) {
    return segments.filter(segment => segment.segmentIndex === highlightedTarget.segmentIndex);
  }

  return segments;
}

function getThreePointCircleLinearTangentPoints(first, second, segment) {
  if (!segment || !segment.start || !segment.end) {
    return [];
  }

  const dx = segment.end.x - segment.start.x;
  const dy = segment.end.y - segment.start.y;
  const length = Math.hypot(dx, dy);
  if (length <= WORLD_GEOMETRY_TOLERANCE) {
    return [];
  }

  const tangent = { x: dx / length, y: dy / length };
  const normal = { x: -tangent.y, y: tangent.x };
  const firstOffset = subtractPoints(first, segment.start);
  const secondOffset = subtractPoints(second, segment.start);
  const firstAlong = dotPoints(firstOffset, tangent);
  const secondAlong = dotPoints(secondOffset, tangent);
  const firstHeight = dotPoints(firstOffset, normal);
  const secondHeight = dotPoints(secondOffset, normal);
  const roots = solveQuadratic(
    secondHeight - firstHeight,
    2 * ((secondAlong * firstHeight) - (firstAlong * secondHeight)),
    (secondHeight * ((firstAlong * firstAlong) + (firstHeight * firstHeight)))
      - (firstHeight * ((secondAlong * secondAlong) + (secondHeight * secondHeight))));
  const points = [];

  for (const along of roots) {
    const parameter = along / length;
    if (!isUnitParameter(parameter)) {
      continue;
    }

    const point = {
      x: segment.start.x + tangent.x * along,
      y: segment.start.y + tangent.y * along
    };
    const circle = getThreePointCircle(first, second, point);
    if (!circle || !isCircleTangentToLinearSegmentAtPoint(circle, segment, point)) {
      continue;
    }

    addUniquePoint(points, point);
  }

  return points;
}

function getThreePointCircleCurveTangentPoints(first, second, curveEntity) {
  const center = getEntityCenter(curveEntity);
  const radius = getEntityRadius(curveEntity);
  if (!center || !isFinitePositive(radius)) {
    return [];
  }

  const kind = getEntityKind(curveEntity);
  const startAngle = kind === "arc" ? getEntityStartAngle(curveEntity) : 0;
  const sweep = kind === "arc"
    ? getPositiveSweepDegrees(startAngle, getEntityEndAngle(curveEntity))
    : FULL_CIRCLE_DEGREES;
  const sampleCount = Math.max(32, Math.ceil(sweep / 2.5));
  const roots = [];
  let previous = null;

  for (let index = 0; index <= sampleCount; index += 1) {
    const angle = startAngle + (sweep * index / sampleCount);
    const value = getThreePointCircleCurveTangentResidual(first, second, center, radius, angle);
    if (value === null) {
      previous = null;
      continue;
    }

    if (Math.abs(value) <= 0.0001) {
      addUniqueNumber(roots, angle);
    }

    if (previous && previous.value * value < 0) {
      addUniqueNumber(roots, refineThreePointCircleCurveTangentAngle(
        first,
        second,
        center,
        radius,
        previous.angle,
        angle));
    }

    previous = { angle, value };
  }

  const points = [];
  for (const angle of roots) {
    const point = pointOnCircle(center, radius, angle);
    if (kind === "arc" && !isAngleOnArc(angle, startAngle, getEntityEndAngle(curveEntity))) {
      continue;
    }

    const circle = getThreePointCircle(first, second, point);
    if (!circle || !isCircleTangentToCurveAtPoint(circle, center, point)) {
      continue;
    }

    addUniquePoint(points, point);
  }

  return points;
}

function getThreePointCircleCurveTangentResidual(first, second, center, radius, angleDegrees) {
  const point = pointOnCircle(center, radius, angleDegrees);
  const circle = getThreePointCircle(first, second, point);
  if (!circle || !isFinitePositive(circle.radius)) {
    return null;
  }

  const candidateRadius = subtractPoints(point, circle.center);
  const targetRadius = subtractPoints(point, center);
  const candidateLength = Math.hypot(candidateRadius.x, candidateRadius.y);
  const targetLength = Math.hypot(targetRadius.x, targetRadius.y);
  if (candidateLength <= WORLD_GEOMETRY_TOLERANCE || targetLength <= WORLD_GEOMETRY_TOLERANCE) {
    return null;
  }

  return crossPoints(candidateRadius, targetRadius) / (candidateLength * targetLength);
}

function refineThreePointCircleCurveTangentAngle(first, second, center, radius, startAngle, endAngle) {
  let low = startAngle;
  let high = endAngle;
  let lowValue = getThreePointCircleCurveTangentResidual(first, second, center, radius, low);

  for (let index = 0; index < 32; index += 1) {
    const mid = (low + high) / 2;
    const midValue = getThreePointCircleCurveTangentResidual(first, second, center, radius, mid);
    if (lowValue === null || midValue === null) {
      return mid;
    }

    if (Math.abs(midValue) <= 0.0000001) {
      return mid;
    }

    if (lowValue * midValue <= 0) {
      high = mid;
    } else {
      low = mid;
      lowValue = midValue;
    }
  }

  return (low + high) / 2;
}

function getEntityScreenDistance(state, entity, screenPoint) {
  const hit = getEntityEdgeHit(state, entity, screenPoint);
  return hit ? hit.distance : Number.POSITIVE_INFINITY;
}

function getPointEntityHit(state, entity, screenPoint) {
  const point = getPointEntityLocation(entity);
  const target = createEntityTarget(entity);
  if (!point || !target) {
    return null;
  }

  return {
    target: withSnapPoint(target, point),
    distance: distanceBetweenScreenPoints(screenPoint, worldToScreen(state, point)),
    priority: 10
  };
}

function getLineEdgeHit(state, entity, screenPoint) {
  const target = createEntityTarget(entity);
  const points = getEntityPoints(entity);
  if (!target || points.length < 2) {
    return null;
  }

  const start = worldToScreen(state, points[0]);
  const end = worldToScreen(state, points[1]);
  const projection = closestPointOnScreenSegment(screenPoint, start, end);

  return {
    target: withSnapPoint(target, screenToWorld(state, projection.point)),
    distance: projection.distance
  };
}

function getPolylineSegmentScreenHit(state, entity, screenPoint) {
  const id = getEntityId(entity);
  const points = getEntityPoints(entity);
  if (!id || points.length < 2) {
    return null;
  }

  let closestDistance = Number.POSITIVE_INFINITY;
  let closestSegmentIndex = -1;
  let closestProjectionPoint = null;

  for (let index = 1; index < points.length; index += 1) {
    const projection = closestPointOnScreenSegment(
      screenPoint,
      worldToScreen(state, points[index - 1]),
      worldToScreen(state, points[index]));
    if (projection.distance < closestDistance) {
      closestDistance = projection.distance;
      closestSegmentIndex = index - 1;
      closestProjectionPoint = projection.point;
    }
  }

  return closestSegmentIndex < 0 || !closestProjectionPoint
    ? null
    : {
      target: withSnapPoint(
        createPolylineSegmentTarget(entity, closestSegmentIndex),
        screenToWorld(state, closestProjectionPoint)),
      distance: closestDistance
    };
}

function getSampledCurveEdgeHit(state, entity, screenPoint) {
  const target = createEntityTarget(entity);
  const points = getEntityPoints(entity);
  if (!target || points.length < 2) {
    return null;
  }

  return getSampledWorldPointsEdgeHit(state, target, points, screenPoint);
}

function getEllipseEdgeHit(state, entity, screenPoint) {
  const target = createEntityTarget(entity);
  const points = getEllipseWorldPointsFromEntity(entity);
  if (!target || points.length < 2) {
    return null;
  }

  return getSampledWorldPointsEdgeHit(state, target, points, screenPoint);
}

function getSampledWorldPointsEdgeHit(state, target, points, screenPoint) {
  let closestDistance = Number.POSITIVE_INFINITY;
  let closestProjectionPoint = null;

  for (let index = 1; index < points.length; index += 1) {
    const projection = closestPointOnScreenSegment(
      screenPoint,
      worldToScreen(state, points[index - 1]),
      worldToScreen(state, points[index]));
    if (projection.distance < closestDistance) {
      closestDistance = projection.distance;
      closestProjectionPoint = projection.point;
    }
  }

  return closestProjectionPoint
    ? {
      target: withSnapPoint(target, screenToWorld(state, closestProjectionPoint)),
      distance: closestDistance
    }
    : null;
}

function getPolygonEdgeHit(state, entity, screenPoint) {
  const target = createEntityTarget(entity);
  const points = getEntityPoints(entity);
  if (!target || points.length < 3) {
    return null;
  }

  let closestDistance = Number.POSITIVE_INFINITY;
  let closestProjectionPoint = null;

  for (let index = 0; index < points.length; index += 1) {
    const projection = closestPointOnScreenSegment(
      screenPoint,
      worldToScreen(state, points[index]),
      worldToScreen(state, points[(index + 1) % points.length]));
    if (projection.distance < closestDistance) {
      closestDistance = projection.distance;
      closestProjectionPoint = projection.point;
    }
  }

  return closestProjectionPoint
    ? {
      target: withSnapPoint(target, screenToWorld(state, closestProjectionPoint)),
      distance: closestDistance
    }
    : null;
}

function getCircleEdgeHit(state, entity, screenPoint) {
  const target = createEntityTarget(entity);
  const center = getEntityCenter(entity);
  const radius = getEntityRadius(entity);

  if (!target || !center || !isFinitePositive(radius)) {
    return null;
  }

  const screenCenter = worldToScreen(state, center);
  const screenRadius = radius * state.view.scale;
  const vectorX = screenPoint.x - screenCenter.x;
  const vectorY = screenPoint.y - screenCenter.y;
  const vectorLength = Math.hypot(vectorX, vectorY);
  const snapPoint = vectorLength > 0
    ? screenToWorld(state, {
      x: screenCenter.x + vectorX * screenRadius / vectorLength,
      y: screenCenter.y + vectorY * screenRadius / vectorLength
    })
    : null;

  return {
    target: snapPoint ? withSnapPoint(target, snapPoint) : target,
    distance: Math.abs(vectorLength - screenRadius)
  };
}

function getArcEdgeHit(state, entity, screenPoint) {
  const target = createEntityTarget(entity);
  const center = getEntityCenter(entity);
  const radius = getEntityRadius(entity);

  if (!target || !center || !isFinitePositive(radius)) {
    return null;
  }

  const worldPoint = screenToWorld(state, screenPoint);
  const angleDegrees = radiansToDegrees(Math.atan2(worldPoint.y - center.y, worldPoint.x - center.x));
  const screenCenter = worldToScreen(state, center);
  const screenRadius = radius * state.view.scale;

  if (isAngleOnArc(angleDegrees, getEntityStartAngle(entity), getEntityEndAngle(entity))) {
    return {
      target: withSnapPoint(target, pointOnCircle(center, radius, angleDegrees)),
      distance: Math.abs(distanceBetweenScreenPoints(screenPoint, screenCenter) - screenRadius)
    };
  }

  const endpointHits = getArcEndpointWorldPoints(entity).map(point => {
    const screenEndpoint = worldToScreen(state, point);
    return {
      point,
      distance: distanceBetweenScreenPoints(screenPoint, screenEndpoint)
    };
  });

  const nearestEndpoint = endpointHits.reduce((nearest, candidate) =>
    !nearest || candidate.distance < nearest.distance ? candidate : nearest, null);
  if (!nearestEndpoint) {
    return null;
  }

  return {
    target: withSnapPoint(target, nearestEndpoint.point),
    distance: nearestEndpoint.distance
  };
}

function applyBoxSelection(state, selectionBox) {
  const rect = normalizeScreenRect(selectionBox.start, selectionBox.end);
  const crossing = isCrossingSelection(selectionBox);
  const operation = selectionBox.operation;
  const targets = getBoxSelectionTargets(state, rect, crossing);
  let changed = false;

  for (const target of targets) {
    if (operation === "deselect") {
      if (state.selectedKeys.delete(target.key)) {
        changed = true;
      }
    } else if (!state.selectedKeys.has(target.key)) {
      state.selectedKeys.add(target.key);
      changed = true;
    }
  }

  if (syncActiveSelectionWithSelectedKeys(state)) {
    changed = true;
  }

  return changed;
}

function getBoxSelectionTargets(state, rect, crossing) {
  const targets = [];

  for (const entity of getDocumentEntities(state.document)) {
    if (entity.isLocked) continue;
    const target = createEntityTarget(entity);
    if (!target) {
      continue;
    }

    const hit = crossing
      ? entityIntersectsScreenRect(state, entity, rect)
      : entityInsideScreenRect(state, entity, rect);
    if (hit) {
      targets.push(target);
    }
  }

  return targets;
}

function entityInsideScreenRect(state, entity, rect) {
  const bounds = getEntityScreenBounds(state, entity);
  return bounds
    && bounds.minX >= rect.minX
    && bounds.maxX <= rect.maxX
    && bounds.minY >= rect.minY
    && bounds.maxY <= rect.maxY;
}

function entityIntersectsScreenRect(state, entity, rect) {
  const bounds = getEntityScreenBounds(state, entity);
  if (!bounds || !screenRectsOverlap(bounds, rect)) {
    return false;
  }

  const segments = getEntityScreenSegments(state, entity);
  if (segments.length === 0) {
    const point = getEntityKind(entity) === "point" ? getPointEntityLocation(entity) : getEntityCenter(entity);
    return point ? pointInScreenRect(worldToScreen(state, point), rect) : false;
  }

  return segments.some(segment =>
    pointInScreenRect(segment.start, rect)
    || pointInScreenRect(segment.end, rect)
    || screenSegmentIntersectsRect(segment.start, segment.end, rect));
}

function getEntityScreenBounds(state, entity) {
  const points = getEntityScreenSamplePoints(state, entity);
  if (points.length === 0) {
    return null;
  }

  let bounds = null;
  for (const point of points) {
    bounds = includeScreenBoundsPoint(bounds, point);
  }

  return bounds;
}

function getEntityScreenSegments(state, entity) {
  const points = getEntityScreenSamplePoints(state, entity);
  const segments = [];

  for (let index = 1; index < points.length; index += 1) {
    segments.push({
      start: points[index - 1],
      end: points[index]
    });
  }

  if ((getEntityKind(entity) === "circle" || getEntityKind(entity) === "polygon") && points.length > 2) {
    segments.push({
      start: points[points.length - 1],
      end: points[0]
    });
  }

  return segments;
}

function getEntityScreenSamplePoints(state, entity) {
  const kind = getEntityKind(entity);

  if (kind === "point") {
    const point = getPointEntityLocation(entity);
    return point ? [worldToScreen(state, point)] : [];
  }

  if (kind === "line" || kind === "polyline" || kind === "spline" || kind === "polygon") {
    return getEntityPoints(entity).map(point => worldToScreen(state, point));
  }

  if (kind === "circle") {
    const center = getEntityCenter(entity);
    const radius = getEntityRadius(entity);
    if (!center || !isFinitePositive(radius)) {
      return [];
    }

    const points = [];
    for (let index = 0; index < 32; index += 1) {
      points.push(worldToScreen(state, pointOnCircle(center, radius, index * FULL_CIRCLE_DEGREES / 32)));
    }

    return points;
  }

  if (kind === "arc") {
    return getArcWorldPoints(entity).map(point => worldToScreen(state, point));
  }

  if (kind === "ellipse") {
    return getEllipseWorldPointsFromEntity(entity).map(point => worldToScreen(state, point));
  }

  return [];
}

function getSnapPoints(state, entity, entities) {
  const kind = getEntityKind(entity);

  switch (kind) {
    case "point":
      return getPointSnapPoints(entity);
    case "line":
      return getLineSnapPoints(entity, entities);
    case "polyline":
      return getPolylineSnapPoints(entity, entities);
    case "polygon":
      return getPolygonSnapPoints(entity, entities);
    case "spline":
      return getSplineSnapPoints(state, entity, entities);
    case "circle":
      return getCircleSnapPoints(entity, entities);
    case "arc":
      return getArcSnapPoints(entity, entities);
    case "ellipse":
      return getEllipseSnapPoints(entity, entities);
    default:
      return [];
  }
}

function getPointSnapPoints(entity) {
  const point = getPointEntityLocation(entity);
  return point ? [{ label: "point", point, priority: 10 }] : [];
}

function getLineSnapPoints(entity, entities) {
  const points = getEntityPoints(entity);
  if (points.length < 2) {
    return [];
  }

  const snapPoints = [
    { label: "start", point: points[0] },
    { label: "end", point: points[1] },
    { label: "mid", point: midpoint(points[0], points[1]) }
  ];

  addIntersectionSnapPoints(snapPoints, entity, entities);
  addTangentSnapPointsForLinearEntity(snapPoints, entity, getLinearSegments(entity), entities);
  return snapPoints;
}

function getPolylineSnapPoints(entity, entities) {
  const points = getEntityPoints(entity);
  const snapPoints = [];

  for (let index = 0; index < points.length; index += 1) {
    snapPoints.push({ label: `vertex-${index}`, point: points[index] });
  }

  for (let index = 1; index < points.length; index += 1) {
    snapPoints.push({ label: `mid-${index - 1}`, point: midpoint(points[index - 1], points[index]) });
  }

  addIntersectionSnapPoints(snapPoints, entity, entities);
  addTangentSnapPointsForLinearEntity(snapPoints, entity, getLinearSegments(entity), entities);
  return snapPoints;
}

function getPolygonSnapPoints(entity, entities) {
  const points = getEntityPoints(entity);
  if (points.length < 3) {
    return [];
  }

  const snapPoints = [];
  const center = getEntityCenter(entity);
  if (center) {
    snapPoints.push({ label: "center", point: center, priority: 8 });
  }

  for (let index = 0; index < points.length; index += 1) {
    snapPoints.push({ label: `vertex-${index}`, point: points[index] });
  }

  for (let index = 0; index < points.length; index += 1) {
    snapPoints.push({ label: `mid-${index}`, point: midpoint(points[index], points[(index + 1) % points.length]) });
  }

  addIntersectionSnapPoints(snapPoints, entity, entities);
  addTangentSnapPointsForLinearEntity(snapPoints, entity, getLinearSegments(entity), entities);
  return snapPoints;
}

function getSplineSnapPoints(state, entity, entities) {
  const points = getEntityPoints(entity);
  const snapPoints = shouldShowPersistentSplineHandles(state, entity)
    ? [
      ...getSplineEditableSnapPoints(entity),
      ...getSplineTangentHandleSnapPoints(entity)
    ]
    : [];

  if (points.length < 2) {
    addIntersectionSnapPoints(snapPoints, entity, entities);
    return snapPoints;
  }

  const defaultSnapPoints = [
    { label: "start", point: points[0] },
    { label: "end", point: points[points.length - 1] },
    { label: "mid", point: points[Math.floor(points.length / 2)] }
  ];

  for (const point of defaultSnapPoints) {
    addUniqueSnapPoint(snapPoints, point.label, point.point, 0);
  }

  addIntersectionSnapPoints(snapPoints, entity, entities);
  return snapPoints;
}

function getSplineEditableSnapPoints(entity) {
  const fitPoints = getEntityFitPoints(entity);
  if (fitPoints.length >= 2) {
    return fitPoints.map((point, index) => ({
      label: `fit-${index}`,
      point,
      priority: 30
    }));
  }

  const controlPoints = getEntityControlPoints(entity);
  if (controlPoints.length >= 2) {
    return controlPoints.map((point, index) => ({
      label: `control-${index}`,
      point,
      priority: 30
    }));
  }

  return [];
}

function getSplineTangentHandleSnapPoints(entity) {
  const handles = getPersistentSplineTangentHandlesForEntity(entity);
  const snapPoints = [];
  if (handles[0]?.forward) {
    snapPoints.push({
      label: "tangent-start",
      point: handles[0].forward,
      priority: 40
    });
  }

  if (handles[1]?.backward) {
    snapPoints.push({
      label: "tangent-end",
      point: handles[1].backward,
      priority: 40
    });
  }

  return snapPoints;
}

function getEditableSplineHandleSourcePoints(entity) {
  const fitPoints = getEntityFitPoints(entity);
  if (fitPoints.length >= 2) {
    return fitPoints;
  }

  return getEntityControlPoints(entity);
}

function getCircleSnapPoints(entity, entities) {
  const center = getEntityCenter(entity);
  const radius = getEntityRadius(entity);
  if (!center || !isFinitePositive(radius)) {
    return [];
  }

  const snapPoints = [
    { label: "center", point: center },
    { label: "quadrant-0", point: pointOnCircle(center, radius, 0) },
    { label: "quadrant-90", point: pointOnCircle(center, radius, 90) },
    { label: "quadrant-180", point: pointOnCircle(center, radius, 180) },
    { label: "quadrant-270", point: pointOnCircle(center, radius, 270) }
  ];

  addIntersectionSnapPoints(snapPoints, entity, entities);
  addTangentSnapPointsForCurveEntity(snapPoints, entity, entities);
  return snapPoints;
}

function getArcSnapPoints(entity, entities) {
  const center = getEntityCenter(entity);
  const radius = getEntityRadius(entity);
  if (!center || !isFinitePositive(radius)) {
    return [];
  }

  const startAngle = getEntityStartAngle(entity);
  const endAngle = getEntityEndAngle(entity);
  const sweep = getPositiveSweepDegrees(startAngle, endAngle);
  const snapPoints = [
    { label: "center", point: center },
    { label: "start", point: pointOnCircle(center, radius, startAngle) },
    { label: "end", point: pointOnCircle(center, radius, endAngle) },
    { label: "mid", point: pointOnCircle(center, radius, startAngle + sweep / 2) }
  ];

  for (const quadrantAngle of [0, 90, 180, 270]) {
    if (isAngleOnArc(quadrantAngle, startAngle, endAngle)) {
      snapPoints.push({
        label: `quadrant-${quadrantAngle}`,
        point: pointOnCircle(center, radius, quadrantAngle)
      });
    }
  }

  addIntersectionSnapPoints(snapPoints, entity, entities);
  addTangentSnapPointsForCurveEntity(snapPoints, entity, entities);
  return snapPoints;
}

function getEllipseSnapPoints(entity, entities) {
  const ellipse = getEllipseFromEntity(entity);
  if (!ellipse) {
    return [];
  }

  const startParameter = getEntityStartAngle(entity);
  const endParameter = getEntityEndAngle(entity);
  const sweep = getPositiveSweepDegrees(startParameter, endParameter);
  const snapPoints = [
    { label: "center", point: ellipse.center },
    { label: "start", point: getEllipsePointAtParameter(ellipse, startParameter) },
    { label: "end", point: getEllipsePointAtParameter(ellipse, endParameter) },
    { label: "mid", point: getEllipsePointAtParameter(ellipse, startParameter + sweep / 2) }
  ];

  for (const parameter of [0, 90, 180, 270]) {
    if (isAngleOnArc(parameter, startParameter, endParameter)) {
      snapPoints.push({
        label: `quadrant-${parameter}`,
        point: getEllipsePointAtParameter(ellipse, parameter)
      });
    }
  }

  addIntersectionSnapPoints(snapPoints, entity, entities);
  return snapPoints;
}

function addIntersectionSnapPoints(snapPoints, entity, entities) {
  const entityId = getEntityId(entity);
  if (!entityId || !Array.isArray(entities)) {
    return;
  }

  for (const otherEntity of entities) {
    const otherId = getEntityId(otherEntity);
    if (!otherId || otherId === entityId) {
      continue;
    }

    const intersections = getEntityIntersections(entity, otherEntity);
    for (let index = 0; index < intersections.length; index += 1) {
      addUniqueSnapPoint(snapPoints, `intersection-${otherId}-${index}`, intersections[index], 9);
    }
  }
}

function addTangentSnapPointsForLinearEntity(snapPoints, entity, segments, entities) {
  const entityId = getEntityId(entity);
  if (!entityId || !Array.isArray(entities)) {
    return;
  }

  for (const curveEntity of entities) {
    const curveId = getEntityId(curveEntity);
    if (!curveId || curveId === entityId || !isCurveEntity(curveEntity)) {
      continue;
    }

    for (const segment of segments) {
      const tangentPoint = getSegmentCurveTangentPoint(segment.start, segment.end, curveEntity);
      if (tangentPoint) {
        addUniqueSnapPoint(snapPoints, `tangent-${curveId}`, tangentPoint);
      }
    }
  }
}

function addTangentSnapPointsForCurveEntity(snapPoints, entity, entities) {
  const entityId = getEntityId(entity);
  if (!entityId || !Array.isArray(entities)) {
    return;
  }

  for (const linearEntity of entities) {
    const linearId = getEntityId(linearEntity);
    if (!linearId || linearId === entityId || !isLinearEntity(linearEntity)) {
      continue;
    }

    for (const segment of getLinearSegments(linearEntity)) {
      const tangentPoint = getSegmentCurveTangentPoint(segment.start, segment.end, entity);
      if (tangentPoint) {
        const segmentLabel = segment.segmentIndex === null ? "" : `-${segment.segmentIndex}`;
        addUniqueSnapPoint(snapPoints, `tangent-${linearId}${segmentLabel}`, tangentPoint);
      }
    }
  }
}

function getSegmentCurveTangentPoint(segmentStart, segmentEnd, curveEntity) {
  const center = getEntityCenter(curveEntity);
  const radius = getEntityRadius(curveEntity);
  if (!center || !isFinitePositive(radius)) {
    return null;
  }

  const projection = closestPointOnWorldSegment(center, segmentStart, segmentEnd);
  if (!projection || projection.parameter < -WORLD_GEOMETRY_TOLERANCE || projection.parameter > 1 + WORLD_GEOMETRY_TOLERANCE) {
    return null;
  }

  const tolerance = Math.max(WORLD_GEOMETRY_TOLERANCE, radius * RELATIVE_TANGENT_TOLERANCE);
  if (Math.abs(projection.distance - radius) > tolerance) {
    return null;
  }

  if (getEntityKind(curveEntity) === "arc") {
    const angleDegrees = radiansToDegrees(Math.atan2(projection.point.y - center.y, projection.point.x - center.x));
    if (!isAngleOnArc(angleDegrees, getEntityStartAngle(curveEntity), getEntityEndAngle(curveEntity))) {
      return null;
    }
  }

  return projection.point;
}

function getPointCurveTangentPoints(point, curveEntity) {
  const center = getEntityCenter(curveEntity);
  const radius = getEntityRadius(curveEntity);
  if (!center || !isFinitePositive(radius)) {
    return [];
  }

  const deltaX = point.x - center.x;
  const deltaY = point.y - center.y;
  const distance = Math.hypot(deltaX, deltaY);
  if (distance <= radius + WORLD_GEOMETRY_TOLERANCE) {
    return [];
  }

  const baseAngle = Math.atan2(deltaY, deltaX);
  const offsetAngle = Math.acos(clamp(radius / distance, -1, 1));
  const tangentAngles = [baseAngle + offsetAngle, baseAngle - offsetAngle];
  const points = [];

  for (const tangentAngle of tangentAngles) {
    const tangentPoint = {
      x: center.x + radius * Math.cos(tangentAngle),
      y: center.y + radius * Math.sin(tangentAngle)
    };

    if (getEntityKind(curveEntity) === "arc") {
      const tangentDegrees = radiansToDegrees(tangentAngle);
      if (!isAngleOnArc(tangentDegrees, getEntityStartAngle(curveEntity), getEntityEndAngle(curveEntity))) {
        continue;
      }
    }

    points.push(tangentPoint);
  }

  return points;
}

function getEntityOrthographicSnapPoints(entity, sourcePoint, highlightedPoint) {
  const kind = getEntityKind(entity);
  const points = [];

  if (kind === "line" || kind === "polyline" || kind === "spline") {
    for (const segment of getLinearSegments(entity)) {
      addSegmentOrthographicSnapPoints(points, segment, sourcePoint, highlightedPoint);
    }
  } else if (kind === "circle" || kind === "arc") {
    const center = getEntityCenter(entity);
    const radius = getEntityRadius(entity);
    if (center && isFinitePositive(radius)) {
      const curve = {
        kind: "curve",
        center,
        radius,
        startAngle: kind === "arc" ? getEntityStartAngle(entity) : null,
        endAngle: kind === "arc" ? getEntityEndAngle(entity) : null
      };
      addCurveOrthographicSnapPoints(points, curve, sourcePoint, highlightedPoint);
    }
  }

  return points.map((snap, index) => ({ ...snap, index }));
}

function addSegmentOrthographicSnapPoints(points, segment, sourcePoint, highlightedPoint) {
  const dx = segment.end.x - segment.start.x;
  const dy = segment.end.y - segment.start.y;

  if (Math.abs(dx) <= WORLD_GEOMETRY_TOLERANCE) {
    if (Math.abs(sourcePoint.x - segment.start.x) <= WORLD_GEOMETRY_TOLERANCE
      && isPointOnSegmentPrimitive(highlightedPoint, segment)) {
      addUniqueOrthoSnapPoint(points, "vertical", highlightedPoint);
    }
  } else {
    const parameter = (sourcePoint.x - segment.start.x) / dx;
    if (isUnitParameter(parameter)) {
      addUniqueOrthoSnapPoint(points, "vertical", {
        x: sourcePoint.x,
        y: segment.start.y + dy * parameter
      });
    }
  }

  if (Math.abs(dy) <= WORLD_GEOMETRY_TOLERANCE) {
    if (Math.abs(sourcePoint.y - segment.start.y) <= WORLD_GEOMETRY_TOLERANCE
      && isPointOnSegmentPrimitive(highlightedPoint, segment)) {
      addUniqueOrthoSnapPoint(points, "horizontal", highlightedPoint);
    }
  } else {
    const parameter = (sourcePoint.y - segment.start.y) / dy;
    if (isUnitParameter(parameter)) {
      addUniqueOrthoSnapPoint(points, "horizontal", {
        x: segment.start.x + dx * parameter,
        y: sourcePoint.y
      });
    }
  }
}

function addCurveOrthographicSnapPoints(points, curve, sourcePoint, highlightedPoint) {
  const dx = sourcePoint.x - curve.center.x;
  const verticalRemainder = curve.radius * curve.radius - dx * dx;
  if (verticalRemainder >= -WORLD_GEOMETRY_TOLERANCE) {
    const offset = Math.sqrt(Math.max(0, verticalRemainder));
    for (const y of [curve.center.y + offset, curve.center.y - offset]) {
      const point = { x: sourcePoint.x, y };
      if (isPointOnCurvePrimitive(point, curve)) {
        addUniqueOrthoSnapPoint(points, "vertical", point);
      }
    }
  } else if (Math.abs(highlightedPoint.x - sourcePoint.x) <= WORLD_GEOMETRY_TOLERANCE
    && isPointOnCurvePrimitive(highlightedPoint, curve)) {
    addUniqueOrthoSnapPoint(points, "vertical", highlightedPoint);
  }

  const dy = sourcePoint.y - curve.center.y;
  const horizontalRemainder = curve.radius * curve.radius - dy * dy;
  if (horizontalRemainder >= -WORLD_GEOMETRY_TOLERANCE) {
    const offset = Math.sqrt(Math.max(0, horizontalRemainder));
    for (const x of [curve.center.x + offset, curve.center.x - offset]) {
      const point = { x, y: sourcePoint.y };
      if (isPointOnCurvePrimitive(point, curve)) {
        addUniqueOrthoSnapPoint(points, "horizontal", point);
      }
    }
  } else if (Math.abs(highlightedPoint.y - sourcePoint.y) <= WORLD_GEOMETRY_TOLERANCE
    && isPointOnCurvePrimitive(highlightedPoint, curve)) {
    addUniqueOrthoSnapPoint(points, "horizontal", highlightedPoint);
  }
}

function addUniqueOrthoSnapPoint(points, orientation, point) {
  const duplicate = points.some(existing =>
    existing.orientation === orientation
    && distanceBetweenWorldPoints(existing.point, point) <= WORLD_GEOMETRY_TOLERANCE);

  if (!duplicate) {
    points.push({ orientation, point });
  }
}

function getLinearSegments(entity) {
  const kind = getEntityKind(entity);
  const points = getEntityPoints(entity);

  if (kind === "line" && points.length >= 2) {
    return [{
      start: points[0],
      end: points[1],
      segmentIndex: null
    }];
  }

  if (kind === "polygon" && points.length >= 3) {
    const segments = [];
    for (let index = 0; index < points.length; index += 1) {
      segments.push({
        start: points[index],
        end: points[(index + 1) % points.length],
        segmentIndex: index
      });
    }

    return segments;
  }

  if ((kind !== "polyline" && kind !== "spline") || points.length < 2) {
    return [];
  }

  const segments = [];
  for (let index = 1; index < points.length; index += 1) {
    segments.push({
      start: points[index - 1],
      end: points[index],
      segmentIndex: index - 1
    });
  }

  return segments;
}

function getEntityIntersections(firstEntity, secondEntity) {
  const intersections = [];
  const firstPrimitives = getIntersectionPrimitives(firstEntity);
  const secondPrimitives = getIntersectionPrimitives(secondEntity);

  for (const first of firstPrimitives) {
    for (const second of secondPrimitives) {
      for (const point of getPrimitiveIntersections(first, second)) {
        addUniquePoint(intersections, point);
      }
    }
  }

  return intersections;
}

function getIntersectionPrimitives(entity) {
  const kind = getEntityKind(entity);

  if (kind === "line" || kind === "polyline" || kind === "spline" || kind === "polygon") {
    return getLinearSegments(entity).map(segment => ({
      kind: "segment",
      start: segment.start,
      end: segment.end
    }));
  }

  const center = getEntityCenter(entity);
  const radius = getEntityRadius(entity);
  if (!center || !isFinitePositive(radius)) {
    return [];
  }

  if (kind === "circle") {
    return [{
      kind: "curve",
      center,
      radius,
      startAngle: null,
      endAngle: null
    }];
  }

  if (kind === "arc") {
    return [{
      kind: "curve",
      center,
      radius,
      startAngle: getEntityStartAngle(entity),
      endAngle: getEntityEndAngle(entity)
    }];
  }

  return [];
}

function getPrimitiveIntersections(first, second) {
  if (first.kind === "segment" && second.kind === "segment") {
    return getSegmentSegmentIntersections(first, second);
  }

  if (first.kind === "segment" && second.kind === "curve") {
    return getSegmentCurveIntersections(first, second);
  }

  if (first.kind === "curve" && second.kind === "segment") {
    return getSegmentCurveIntersections(second, first);
  }

  if (first.kind === "curve" && second.kind === "curve") {
    return getCurveCurveIntersections(first, second);
  }

  return [];
}

function getSegmentSegmentIntersections(first, second) {
  const r = subtractPoints(first.end, first.start);
  const s = subtractPoints(second.end, second.start);
  const denominator = crossPoints(r, s);
  const delta = subtractPoints(second.start, first.start);

  if (Math.abs(denominator) <= WORLD_GEOMETRY_TOLERANCE) {
    if (Math.abs(crossPoints(delta, r)) > WORLD_GEOMETRY_TOLERANCE) {
      return [];
    }

    const points = [];
    for (const point of [first.start, first.end]) {
      if (isPointOnSegmentPrimitive(point, second)) {
        addUniquePoint(points, point);
      }
    }

    for (const point of [second.start, second.end]) {
      if (isPointOnSegmentPrimitive(point, first)) {
        addUniquePoint(points, point);
      }
    }

    return points;
  }

  const t = crossPoints(delta, s) / denominator;
  const u = crossPoints(delta, r) / denominator;
  if (!isUnitParameter(t) || !isUnitParameter(u)) {
    return [];
  }

  return [{
    x: first.start.x + r.x * t,
    y: first.start.y + r.y * t
  }];
}

function getSegmentCurveIntersections(segment, curve) {
  const direction = subtractPoints(segment.end, segment.start);
  const offset = subtractPoints(segment.start, curve.center);
  const a = dotPoints(direction, direction);
  if (a <= WORLD_GEOMETRY_TOLERANCE * WORLD_GEOMETRY_TOLERANCE) {
    return [];
  }

  const b = 2 * dotPoints(offset, direction);
  const c = dotPoints(offset, offset) - curve.radius * curve.radius;
  const discriminant = b * b - 4 * a * c;
  if (discriminant < -WORLD_GEOMETRY_TOLERANCE) {
    return [];
  }

  const parameters = [];
  if (Math.abs(discriminant) <= WORLD_GEOMETRY_TOLERANCE) {
    parameters.push(-b / (2 * a));
  } else {
    const root = Math.sqrt(Math.max(0, discriminant));
    parameters.push((-b - root) / (2 * a));
    parameters.push((-b + root) / (2 * a));
  }

  const points = [];
  for (const parameter of parameters) {
    if (!isUnitParameter(parameter)) {
      continue;
    }

    const point = {
      x: segment.start.x + direction.x * parameter,
      y: segment.start.y + direction.y * parameter
    };
    if (isPointOnCurvePrimitive(point, curve)) {
      addUniquePoint(points, point);
    }
  }

  return points;
}

function getCurveCurveIntersections(first, second) {
  const distance = distanceBetweenWorldPoints(first.center, second.center);
  if (distance <= WORLD_GEOMETRY_TOLERANCE) {
    return [];
  }

  if (distance > first.radius + second.radius + WORLD_GEOMETRY_TOLERANCE
    || distance < Math.abs(first.radius - second.radius) - WORLD_GEOMETRY_TOLERANCE) {
    return [];
  }

  const a = (first.radius * first.radius - second.radius * second.radius + distance * distance) / (2 * distance);
  const hSquared = first.radius * first.radius - a * a;
  if (hSquared < -WORLD_GEOMETRY_TOLERANCE) {
    return [];
  }

  const direction = {
    x: (second.center.x - first.center.x) / distance,
    y: (second.center.y - first.center.y) / distance
  };
  const base = {
    x: first.center.x + direction.x * a,
    y: first.center.y + direction.y * a
  };
  const h = Math.sqrt(Math.max(0, hSquared));
  const candidates = Math.abs(h) <= WORLD_GEOMETRY_TOLERANCE
    ? [base]
    : [
      { x: base.x - direction.y * h, y: base.y + direction.x * h },
      { x: base.x + direction.y * h, y: base.y - direction.x * h }
    ];

  const points = [];
  for (const point of candidates) {
    if (isPointOnCurvePrimitive(point, first) && isPointOnCurvePrimitive(point, second)) {
      addUniquePoint(points, point);
    }
  }

  return points;
}

function addUniqueSnapPoint(snapPoints, label, point, priority = null) {
  const isTangent = String(label).startsWith("tangent-");
  const duplicate = snapPoints.some(existing =>
    Math.abs(existing.point.x - point.x) <= WORLD_GEOMETRY_TOLERANCE
    && Math.abs(existing.point.y - point.y) <= WORLD_GEOMETRY_TOLERANCE);

  if (!duplicate || isTangent) {
    snapPoints.push({ label, point, priority: priority === null ? (isTangent ? 10 : 0) : priority });
  }
}

function isLinearEntity(entity) {
  const kind = getEntityKind(entity);
  return kind === "line" || kind === "polyline";
}

function isCurveEntity(entity) {
  const kind = getEntityKind(entity);
  return kind === "circle" || kind === "arc";
}

function createEntityTarget(entity) {
  const id = getEntityId(entity);
  if (!id) {
    return null;
  }

  return {
    kind: "entity",
    key: id,
    entityId: id,
    entity
  };
}

function createPolylineSegmentTarget(entity, segmentIndex) {
  const id = getEntityId(entity);
  if (!id) {
    return null;
  }

  return {
    kind: "segment",
    key: `${id}${SEGMENT_KEY_SEPARATOR}${segmentIndex}`,
    entityId: id,
    entity,
    segmentIndex
  };
}

function createPointTarget(entity, label, point) {
  const id = getEntityId(entity);
  if (!id) {
    return null;
  }

  return {
    kind: "point",
    key: `${id}${POINT_KEY_SEPARATOR}${sanitizeKeyPart(label)}|${formatKeyNumber(point.x)}|${formatKeyNumber(point.y)}`,
    entityId: id,
    entity,
    label,
    point
  };
}

function createOriginTarget() {
  return { kind: "point", key: "$origin:center", entityId: "$origin", entity: null,
    label: "Origin", point: { x: 0, y: 0 } };
}

function canPickOrigin(state) {
  const tool = normalizeToolName(state.activeTool);
  return tool === "select" || tool === "paste" || Boolean(getSketchCreationTool(state)) || isDimensionTool(state)
    || ["coincident", "horizontal", "vertical", "midpoint", "concentric", "symmetric"].includes(tool);
}

function createDimensionTarget(dimension) {
  if (!dimension || !dimension.id) {
    return null;
  }

  return {
    kind: "dimension",
    key: dimension.key,
    dimensionId: dimension.id,
    dimension
  };
}

function createConstraintTarget(constraint) {
  const id = getSketchItemId(constraint);
  if (!id) {
    return null;
  }

  return {
    kind: "constraint",
    key: `${CONSTRAINT_KEY_PREFIX}${id}`,
    constraintId: id,
    constraint
  };
}

function createDynamicPointTarget(label, point, guides = []) {
  return {
    kind: "point",
    key: `${DYNAMIC_POINT_KEY_PREFIX}${POINT_KEY_SEPARATOR}${sanitizeKeyPart(label)}|${formatKeyNumber(point.x)}|${formatKeyNumber(point.y)}`,
    entityId: null,
    entity: null,
    label,
    point,
    dynamic: true,
    guides
  };
}

function withSnapPoint(target, snapPoint) {
  return target
    ? { ...target, snapPoint }
    : null;
}

function resolveSelectionTarget(state, key) {
  if (key === "$origin:center") return createOriginTarget();
  const pointTarget = parsePointTargetKey(state, key);
  if (pointTarget) {
    return pointTarget;
  }

  const segmentTarget = parseSegmentTargetKey(state, key);
  if (segmentTarget) {
    return segmentTarget;
  }

  const dimensionTarget = parseDimensionTargetKey(state, key);
  if (dimensionTarget) {
    return dimensionTarget;
  }

  const constraintTarget = parseConstraintTargetKey(state, key);
  if (constraintTarget) {
    return constraintTarget;
  }

  const entity = getDocumentEntities(state.document)
    .find(candidate => StringComparer(getEntityId(candidate), key));
  return entity ? createEntityTarget(entity) : null;
}

function parseConstraintTargetKey(state, key) {
  if (!String(key || "").startsWith(CONSTRAINT_KEY_PREFIX)) {
    return null;
  }

  const constraintId = key.slice(CONSTRAINT_KEY_PREFIX.length);
  const constraint = getDocumentConstraints(state.document)
    .find(candidate => StringComparer(getSketchItemId(candidate), constraintId));
  return constraint ? createConstraintTarget(constraint) : null;
}

function parsePointTargetKey(state, key) {
  const parts = parsePointTargetKeyParts(key);
  if (!parts) {
    return null;
  }

  const entity = getDocumentEntities(state.document)
    .find(candidate => StringComparer(getEntityId(candidate), parts.entityId));
  if (!entity) {
    return null;
  }

  return {
    kind: "point",
    key,
    entityId: parts.entityId,
    entity,
    label: parts.label,
    point: resolveCurrentPointTargetPoint(entity, parts.label, parts.point)
  };
}

function resolveCurrentPointTargetPoint(entity, label, fallbackPoint) {
  if (!entity) {
    return fallbackPoint;
  }

  const normalizedLabel = String(label || "").split("|")[0].toLowerCase();
  const kind = getEntityKind(entity);
  const points = getEntityPoints(entity);
  if (kind === "line" && points.length >= 2) {
    if (normalizedLabel === "start") {
      return points[0];
    }

    if (normalizedLabel === "end") {
      return points[1];
    }

    if (normalizedLabel === "mid") {
      return midpoint(points[0], points[1]);
    }
  }

  if (kind === "polyline" && points.length >= 2) {
    const vertexIndex = parseIndexedPointLabel(normalizedLabel, "vertex-");
    if (vertexIndex !== null && vertexIndex >= 0 && vertexIndex < points.length) {
      return points[vertexIndex];
    }

    const segmentIndex = parseIndexedPointLabel(normalizedLabel, "mid-");
    if (segmentIndex !== null && segmentIndex >= 0 && segmentIndex < points.length - 1) {
      return midpoint(points[segmentIndex], points[segmentIndex + 1]);
    }
  }

  if (kind === "polygon" && points.length >= 3) {
    const center = getEntityCenter(entity);
    if (normalizedLabel === "center" && center) {
      return center;
    }

    const vertexIndex = parseIndexedPointLabel(normalizedLabel, "vertex-");
    if (vertexIndex !== null && vertexIndex >= 0 && vertexIndex < points.length) {
      return points[vertexIndex];
    }

    const segmentIndex = parseIndexedPointLabel(normalizedLabel, "mid-");
    if (segmentIndex !== null && segmentIndex >= 0 && segmentIndex < points.length) {
      return midpoint(points[segmentIndex], points[(segmentIndex + 1) % points.length]);
    }
  }

  if (kind === "spline") {
    const fitPoints = getEntityFitPoints(entity);
    if (fitPoints.length >= 2) {
      const fitIndex = parseIndexedPointLabel(normalizedLabel, "fit-");
      if (fitIndex !== null && fitIndex >= 0 && fitIndex < fitPoints.length) {
        return fitPoints[fitIndex];
      }

      if (normalizedLabel === "start") {
        return fitPoints[0];
      }

      if (normalizedLabel === "end") {
        return fitPoints[fitPoints.length - 1];
      }

      if (normalizedLabel === "tangent-start") {
        return getEntityStartTangentHandle(entity)
          || getPersistentSplineTangentHandlesForEntity(entity)[0]?.forward
          || fallbackPoint;
      }

      if (normalizedLabel === "tangent-end") {
        return getEntityEndTangentHandle(entity)
          || getPersistentSplineTangentHandlesForEntity(entity)[1]?.backward
          || fallbackPoint;
      }
      return fallbackPoint;
    }

    const controlPoints = getEntityControlPoints(entity);
    if (normalizedLabel === "start") return points[0] || fallbackPoint;
    if (normalizedLabel === "end") return points[points.length - 1] || fallbackPoint;
    if (normalizedLabel === "tangent-start" || normalizedLabel === "tangent-end") {
      const handles = getPersistentSplineTangentHandlesForEntity(entity);
      return normalizedLabel === "tangent-start" ? handles[0]?.forward || fallbackPoint : handles[1]?.backward || fallbackPoint;
    }
    const controlIndex = parseIndexedPointLabel(normalizedLabel, "control-");
    if (controlIndex !== null && controlIndex >= 0 && controlIndex < controlPoints.length) {
      return controlPoints[controlIndex];
    }
  }

  if (kind === "point" && normalizedLabel === "point") {
    return getPointEntityLocation(entity) || fallbackPoint;
  }

  if (kind === "circle" || kind === "arc") {
    const center = getEntityCenter(entity);
    const radius = getEntityRadius(entity);
    if (!center || !isFinitePositive(radius)) {
      return fallbackPoint;
    }

    if (normalizedLabel === "center") {
      return center;
    }

    if (kind === "arc" && normalizedLabel === "start") {
      return pointOnCircle(center, radius, getEntityStartAngle(entity));
    }

    if (kind === "arc" && normalizedLabel === "end") {
      return pointOnCircle(center, radius, getEntityEndAngle(entity));
    }

    if (kind === "arc" && normalizedLabel === "mid") {
      const startAngle = getEntityStartAngle(entity);
      const sweep = getPositiveSweepDegrees(startAngle, getEntityEndAngle(entity));
      return pointOnCircle(center, radius, startAngle + sweep / 2);
    }

    const quadrantAngle = parseIndexedPointLabel(normalizedLabel, "quadrant-");
    if (quadrantAngle !== null) {
      return pointOnCircle(center, radius, quadrantAngle);
    }
  }

  if (kind === "ellipse") {
    const ellipse = getEllipseFromEntity(entity);
    if (!ellipse) {
      return fallbackPoint;
    }

    if (normalizedLabel === "center") {
      return ellipse.center;
    }

    const majorAxis = getEllipseAxisDiameterPoints(ellipse, "major");
    if (majorAxis
      && (normalizedLabel === "start"
        || normalizedLabel === "end"
        || normalizedLabel === "major-end"
        || normalizedLabel === "quadrant-0")) {
      return majorAxis.end;
    }

    if (majorAxis
      && (normalizedLabel === "major-start" || normalizedLabel === "quadrant-180")) {
      return majorAxis.start;
    }

    const minorAxis = getEllipseAxisDiameterPoints(ellipse, "minor");
    if (minorAxis
      && (normalizedLabel === "minor-end" || normalizedLabel === "quadrant-90")) {
      return minorAxis.end;
    }

    if (minorAxis
      && (normalizedLabel === "minor-start" || normalizedLabel === "quadrant-270")) {
      return minorAxis.start;
    }
  }

  return fallbackPoint;
}

function parseIndexedPointLabel(label, prefix) {
  if (!label.startsWith(prefix)) {
    return null;
  }

  const value = Number(label.slice(prefix.length));
  return Number.isFinite(value) ? value : null;
}

export function applyGeometryDragPreview(document, selectionKey, dragStart, dragEnd, constrainToCurrentVector = false) {
  if (!document || !selectionKey || !dragStart || !dragEnd) {
    return null;
  }

  const delta = {
    x: Number(dragEnd.x) - Number(dragStart.x),
    y: Number(dragEnd.y) - Number(dragStart.y)
  };
  if (!Number.isFinite(delta.x) || !Number.isFinite(delta.y)) {
    return null;
  }

  const previewDocument = cloneCanvasDocument(document);
  const translatedRectangleEntityIds = applyDimensionedRectanglePreviewTranslation(previewDocument, selectionKey, delta);
  const partiallyDimensionedRectangleHandled = !translatedRectangleEntityIds
    ? applyPartiallyDimensionedRectanglePreviewDrag(previewDocument, selectionKey, delta)
    : false;
  const resizedRectangleCorner = !translatedRectangleEntityIds
    && !partiallyDimensionedRectangleHandled
    ? applyUndimensionedRectanglePreviewCornerResize(previewDocument, selectionKey, delta)
    : false;
  const resizedRectangleEdge = !translatedRectangleEntityIds
    && !partiallyDimensionedRectangleHandled
    && !resizedRectangleCorner
    ? applyUndimensionedRectanglePreviewEdgeResize(previewDocument, selectionKey, delta)
    : false;
  const genericDragHandled = !translatedRectangleEntityIds
    && !partiallyDimensionedRectangleHandled
    && !resizedRectangleCorner
    && !resizedRectangleEdge
    ? applyDimensionAwareGeometryDragPreviewMutation(
      previewDocument,
      document,
      selectionKey,
      delta,
      dragEnd,
      constrainToCurrentVector)
    : false;
  if (!translatedRectangleEntityIds
    && !partiallyDimensionedRectangleHandled
    && !resizedRectangleCorner
    && !resizedRectangleEdge
    && !genericDragHandled) {
    return null;
  }

  if (translatedRectangleEntityIds) {
    translatePreviewDimensionAnchorsForEntityIds(previewDocument, translatedRectangleEntityIds, delta);
  } else if (!partiallyDimensionedRectangleHandled && !resizedRectangleCorner && !resizedRectangleEdge) {
    translatePreviewDimensionAnchorsForDrag(previewDocument, selectionKey, delta);
  }

  propagatePreviewConstraints(document, previewDocument);
  if (!previewConstraintsRemainSatisfied(document, previewDocument)
    || !previewDrivingDimensionsRemainSatisfied(previewDocument, true)) {
    if (!isCirclePreviewTranslationDrag(document, selectionKey)) {
      return null;
    }

    const projectedCandidate = getDimensionPreservingPreviewTranslationCandidate(
      document, getSelectedPreviewEntityId(document, selectionKey), delta);
    if (!projectedCandidate) {
      return null;
    }

    copyPreviewDocumentGeometry(previewDocument, projectedCandidate);
  }

  refreshPreviewReferenceDimensions(previewDocument);
  followPreviewDimensionAnchors(document, previewDocument);
  if (!layerProtectedGeometryUnchanged(document, previewDocument)) return null;
  previewDocument.bounds = computeEntityBounds(getDocumentEntities(previewDocument));
  return previewDocument;
}

export function layerProtectedGeometryUnchanged(before, after) {
  const geometry = e => e ? JSON.stringify({kind: getEntityKind(e), points: getEntityPoints(e), center: getEntityCenter(e),
    radius: getEntityRadius(e), start: getEntityStartAngle(e), end: getEntityEndAngle(e),
    major: getEntityMajorAxisEndPoint(e), ratio: getEntityMinorRadiusRatio(e),
    controls: getEntityControlPoints(e), fits: getEntityFitPoints(e), knots: e.splineKnots, weights: e.splineWeights}) : null;
  return getDocumentEntities(before).filter(e => e.isLocked).every(e => geometry(e) === geometry(getDocumentEntities(after).find(n => getEntityId(n) === getEntityId(e))));
}

function applyDimensionAwareGeometryDragPreviewMutation(
  previewDocument,
  originalDocument,
  selectionKey,
  delta,
  dragEnd,
  constrainToCurrentVector = false) {
  const editCandidate = cloneCanvasDocument(originalDocument);
  if (!applyGeometryDragPreviewMutation(editCandidate, selectionKey, delta, dragEnd, constrainToCurrentVector)) {
    return false;
  }

  if (previewDrivingDimensionsRemainSatisfied(editCandidate)) {
    copyPreviewDocumentGeometry(previewDocument, editCandidate);
    return true;
  }

  const translatedEntityId = getSelectedPreviewEntityId(originalDocument, selectionKey);
  if (!translatedEntityId) {
    return false;
  }

  const translationCandidate = cloneCanvasDocument(originalDocument);
  if (!translatePreviewEntityById(translationCandidate, translatedEntityId, delta)
    || !getDocumentConstraints(originalDocument).every(constraint => getSketchConstraintKind(constraint) !== "fix"
      || getSketchItemState(constraint) === "suppressed"
      || isPreviewConstraintSatisfied(originalDocument, translationCandidate, constraint))) {
    const anchored = getAnchoredDimensionPreview(originalDocument, editCandidate, selectionKey);
    if (!anchored) return false;
    copyPreviewDocumentGeometry(previewDocument, anchored);
    return true;
  }

  translatePreviewDimensionAnchorsForEntityIds(
    translationCandidate,
    new Set([translatedEntityId]),
    delta);
  if (!previewDrivingDimensionsRemainSatisfied(translationCandidate)) {
    const projectedCandidate = getDimensionPreservingPreviewTranslationCandidate(
      originalDocument,
      translatedEntityId,
      delta);
    if (!projectedCandidate) {
      return false;
    }

    copyPreviewDocumentGeometry(previewDocument, projectedCandidate);
    return true;
  }

  copyPreviewDocumentGeometry(previewDocument, translationCandidate);
  return true;
}

function getAnchoredDimensionPreview(originalDocument, editCandidate, selectionKey) {
  const grip = parsePointSelectionKey(selectionKey);
  if (!grip) return null;
  const entity = findCanvasDocumentEntity(originalDocument, grip.entityId);
  const kind = getEntityKind(entity);
  if (kind !== "line" && kind !== "polyline") return null;
  const matches = reference => {
    if (!reference || reference.entityId !== grip.entityId) return false;
    if (kind === "line") return !Number.isInteger(reference.segmentIndex)
      && ["start", "end"].includes(grip.label) && reference.target === grip.label;
    const vertex = /^vertex-(\d+)$/.exec(grip.label);
    if (!vertex || !Number.isInteger(reference.segmentIndex) || !["start", "end"].includes(reference.target)) return false;
    let selected = Number(vertex[1]), referenced = reference.segmentIndex + (reference.target === "end" ? 1 : 0);
    const points = getEntityPoints(entity);
    if (points.length > 2 && points[0].x === points.at(-1).x && points[0].y === points.at(-1).y) {
      if (selected === points.length - 1) selected = 0;
      if (referenced === points.length - 1) referenced = 0;
    }
    return referenced === selected;
  };
  const relevant = getDocumentDimensions(originalDocument).filter(dimension => isDrivingPreviewDimension(dimension)
    && getSketchReferenceKeys(dimension).some(key => matches(parseSketchReference(key))));
  if (relevant.length !== 1) return null;
  const dimension = relevant[0];
  const dimensionKind = String(readProperty(dimension, "kind", "Kind") || "").toLowerCase();
  const refs = getSketchReferenceKeys(dimension).map(parseSketchReference);
  if (!["lineardistance", "horizontaldistance", "verticaldistance"].includes(dimensionKind)
    || refs.length !== 2 || refs.some(r => !r)) return null;
  const moving = matches(refs[0]) ? refs[0] : refs[1];
  const anchor = matches(refs[0]) ? refs[1] : refs[0];
  const fixed = getPreviewFixedReferenceKeys(originalDocument);
  if (!isPreviewReferenceFixed(fixed, anchor) || !canMovePreviewPoint(fixed, moving)) return null;
  const point = getPreviewReferencePoint(editCandidate, moving);
  const origin = getPreviewReferencePoint(editCandidate, anchor);
  const value = Math.abs(Number(readProperty(dimension, "value", "Value")));
  if (!point || !origin || !Number.isFinite(value)) return null;
  const dx = point.x - origin.x, dy = point.y - origin.y, length = Math.hypot(dx, dy);
  if (length <= WORLD_GEOMETRY_TOLERANCE) return null;
  const projected = dimensionKind === "lineardistance"
    ? { x: origin.x + dx / length * value, y: origin.y + dy / length * value }
    : dimensionKind === "horizontaldistance"
      ? { x: origin.x + (dx < 0 ? -value : value), y: point.y }
      : { x: point.x, y: origin.y + (dy < 0 ? -value : value) };
  const candidate = cloneCanvasDocument(editCandidate);
  if (!setPreviewReferencePoint(candidate, moving, projected)) return null;
  propagatePreviewConstraints(originalDocument, candidate);
  return previewConstraintsRemainSatisfied(originalDocument, candidate)
    && previewDrivingDimensionsRemainSatisfied(candidate) ? candidate : null;
}

function isCirclePreviewTranslationDrag(document, selectionKey) {
  const entityId = getSelectedPreviewEntityId(document, selectionKey);
  if (getEntityKind(findCanvasDocumentEntity(document, entityId)) !== "circle") {
    return false;
  }

  const grip = parsePointSelectionKey(selectionKey);
  return grip?.label === "center" || getDocumentDimensions(document).some(dimension =>
    isDrivingPreviewDimension(dimension) && getSketchItemState(dimension) !== "suppressed"
    && ["radius", "diameter"].includes(String(readProperty(dimension, "kind", "Kind") || "").toLowerCase())
    && dimensionReferencesPreviewEntity(dimension, entityId));
}

function getDimensionPreservingPreviewTranslationCandidate(originalDocument, entityId, delta) {
  const entity = findCanvasDocumentEntity(originalDocument, entityId);
  const isCircle = getEntityKind(entity) === "circle";
  const projectedDeltas = [];
  if (isCircle) {
    const center = getEntityCenter(entity);
    for (const constraint of getDocumentConstraints(originalDocument)) {
      const kind = getSketchConstraintKind(constraint);
      const refs = getSketchReferenceKeys(constraint).map(parseSketchReference);
      if (!["horizontal", "vertical"].includes(kind)
        || getSketchItemState(constraint) !== "satisfied" || refs.length !== 2) continue;
      for (let index = 0; index < 2; index++) {
        const ref = refs[index];
        if (ref?.entityId !== entityId || ref.target !== "center" || Number.isInteger(ref.segmentIndex)) continue;
        const peer = refs[1 - index] && getPreviewReferencePoint(originalDocument, refs[1 - index]);
        if (!peer) continue;
        projectedDeltas.push(kind === "horizontal"
          ? {x: delta.x, y: peer.y - center.y}
          : {x: peer.x - center.x, y: delta.y});
      }
    }
    for (const constraint of getDocumentConstraints(originalDocument)) {
      if (getSketchConstraintKind(constraint) !== "tangent" || getSketchItemState(constraint) === "suppressed") {
        continue;
      }

      const pair = getPreviewLineAndCircleLikeReferences(originalDocument, constraint);
      if (pair && StringComparer(pair.circleReference.entityId, entityId)) {
        projectedDeltas.push(projectWorldDeltaOntoLine(delta, pair.line.start, pair.line.end));
      }
      const refs = getSketchReferenceKeys(constraint).map(parseSketchReference);
      if (refs.length !== 2 || !refs.some(ref => ref?.entityId === entityId && ref.target === "entity")) continue;
      const peerRef = refs.find(ref => ref && ref.entityId !== entityId && ref.target === "entity");
      const peer = peerRef && findCanvasDocumentEntity(originalDocument, peerRef.entityId);
      if (getEntityKind(peer) !== "circle") continue;
      const center = getEntityCenter(entity), anchor = getEntityCenter(peer);
      const distance = distanceBetweenWorldPoints(center, anchor);
      const internal = Math.abs(getEntityRadius(peer) - getEntityRadius(entity));
      const external = getEntityRadius(peer) + getEntityRadius(entity);
      const orbit = Math.abs(distance - internal) < Math.abs(distance - external) ? internal : external;
      const dx = center.x + delta.x - anchor.x, dy = center.y + delta.y - anchor.y;
      const length = Math.hypot(dx, dy);
      if (length > WORLD_GEOMETRY_TOLERANCE && orbit > WORLD_GEOMETRY_TOLERANCE) {
        projectedDeltas.push({x: anchor.x + dx / length * orbit - center.x,
          y: anchor.y + dy / length * orbit - center.y});
      }
    }
  }

  for (const dimension of getDocumentDimensions(originalDocument)) {
    if (!isDrivingPreviewDimension(dimension)
      || String(readProperty(dimension, "kind", "Kind") || "").toLowerCase() !== "pointtolinedistance"
      || !dimensionReferencesPreviewEntity(dimension, entityId)) {
      continue;
    }

    projectedDeltas.push(getPointToLineFreePreviewTranslationDelta(originalDocument, dimension, entityId, delta));
  }

  for (const projectedDelta of projectedDeltas) {
    if (!projectedDelta || Math.hypot(projectedDelta.x, projectedDelta.y) <= WORLD_GEOMETRY_TOLERANCE) {
      continue;
    }

    const candidate = cloneCanvasDocument(originalDocument);
    if (!translatePreviewEntityById(candidate, entityId, projectedDelta)) {
      continue;
    }

    translatePreviewDimensionAnchorsForReferencedEntity(candidate, entityId, projectedDelta);
    propagatePreviewConstraints(originalDocument, candidate);
    if (!previewConstraintsRemainSatisfied(originalDocument, candidate)
      || !previewDrivingDimensionsRemainSatisfied(candidate, true)) {
      continue;
    }

    const movedEntity = findCanvasDocumentEntity(candidate, entityId);
    if (isCircle && (getEntityRadius(movedEntity) !== getEntityRadius(entity)
      || distanceBetweenWorldPoints(getEntityCenter(entity), getEntityCenter(movedEntity)) <= WORLD_GEOMETRY_TOLERANCE)) {
      continue;
    }

    return candidate;
  }

  return null;
}

function getPointToLineFreePreviewTranslationDelta(document, dimension, entityId, delta) {
  const referenceKeys = getSketchReferenceKeys(dimension);
  if (referenceKeys.length < 2
    || !referenceKeys.some(key => StringComparer(getReferenceEntityId(key), entityId))) {
    return null;
  }

  const state = { document };
  const firstLine = resolveSketchLineReference(state, referenceKeys[0]);
  const secondLine = resolveSketchLineReference(state, referenceKeys[1]);
  if (!firstLine || !secondLine || !areWorldLinesParallel(firstLine, secondLine)) {
    return null;
  }

  const selectedLine = StringComparer(getReferenceEntityId(referenceKeys[0]), entityId)
    ? firstLine
    : secondLine;
  return projectWorldDeltaOntoLine(delta, selectedLine.start, selectedLine.end);
}

function isDrivingPreviewDimension(dimension) {
  const isDriving = readProperty(dimension, "isDriving", "IsDriving");
  return !(isDriving === false || String(isDriving).toLowerCase() === "false");
}

function dimensionReferencesPreviewEntity(dimension, entityId) {
  return getSketchReferenceKeys(dimension)
    .some(key => StringComparer(getReferenceEntityId(key), entityId));
}

function translatePreviewDimensionAnchorsForReferencedEntity(document, entityId, delta) {
  let changed = false;
  document.dimensions = getDocumentDimensions(document).map(dimension => {
    const anchor = readPoint(readProperty(dimension, "anchor", "Anchor"));
    if (!anchor || !dimensionReferencesPreviewEntity(dimension, entityId)) {
      return dimension;
    }

    changed = true;
    const nextAnchor = addWorldPoints(anchor, delta);
    return {
      ...dimension,
      anchor: nextAnchor,
      Anchor: nextAnchor
    };
  });

  document.Dimensions = document.dimensions;
  return changed;
}

function previewDrivingDimensionsRemainSatisfied(document, requireMeasurable = false) {
  const state = { document };
  return getDocumentDimensions(document).every(dimension => {
    if (!isDrivingPreviewDimension(dimension) || getSketchItemState(dimension) === "suppressed") {
      return true;
    }

    const referenceKeys = getSketchReferenceKeys(dimension);
    const expected = Number(readProperty(dimension, "value", "Value"));
    if (!Number.isFinite(expected)) {
      return !requireMeasurable;
    }

    const measured = getPreviewDimensionMeasuredValue(state, dimension, referenceKeys);
    return measured === null
      ? !requireMeasurable
      : Math.abs(Math.abs(measured) - Math.abs(expected)) <= WORLD_GEOMETRY_TOLERANCE;
  });
}

function refreshPreviewReferenceDimensions(document) {
  const state = { document };
  document.dimensions = getDocumentDimensions(document).map(dimension => {
    if (isDrivingPreviewDimension(dimension) || getSketchItemState(dimension) === "suppressed") {
      return dimension;
    }

    const measured = getPreviewDimensionMeasuredValue(state, dimension);
    const previous = Number(readProperty(dimension, "value", "Value"));
    if (!Number.isFinite(measured) || Math.abs(measured - previous) <= WORLD_GEOMETRY_TOLERANCE) {
      return dimension;
    }

    return { ...dimension, value: measured, Value: measured };
  });
  document.Dimensions = document.dimensions;
}

/*
 * Keep this legacy helper for callers that intentionally scope checks to one
 * entity group, such as rectangle decomposition. Generic drag uses the full
 * dimension set above so mixed-entity dimensions can block partial movement.
 */
function previewDrivingDimensionsRemainSatisfiedForEntity(document, entityIds) {
  const state = { document };
  return getDocumentDimensions(document).every(dimension => {
    if (!isDrivingPreviewDimension(dimension)) {
      return true;
    }

    const referenceKeys = getSketchReferenceKeys(dimension);
    if (referenceKeys.length === 0
      || !referenceKeys.every(key => entityIds.has(getReferenceEntityId(key)))) {
      return true;
    }

    const expected = Number(readProperty(dimension, "value", "Value"));
    if (!Number.isFinite(expected)) {
      return true;
    }

    const measured = getPreviewDimensionMeasuredValue(state, dimension, referenceKeys);
    return measured === null
      ? true
      : Math.abs(Math.abs(measured) - Math.abs(expected)) <= WORLD_GEOMETRY_TOLERANCE;
  });
}

function getPreviewDimensionMeasuredValue(state, dimension, referenceKeys = getSketchReferenceKeys(dimension)) {
  const dimensionKind = String(readProperty(dimension, "kind", "Kind") || "").toLowerCase();
  if (dimensionKind === "perimeterdistance") return getPerimeterDimensionModel(state, referenceKeys)?.value ?? null;
  if (!["lineardistance", "horizontaldistance", "verticaldistance", "pointtolinedistance", "radius", "diameter", "angle", "count"].includes(dimensionKind)) {
    return null;
  }

  if (dimensionKind === "horizontaldistance" || dimensionKind === "verticaldistance") {
    const first = resolveSketchReferencePoint(state, referenceKeys[0]);
    const second = resolveSketchReferencePoint(state, referenceKeys[1]);
    const axis = dimensionKind === "horizontaldistance" ? "x" : "y";
    return first && second ? Math.abs(second[axis] - first[axis]) : null;
  }

  if (dimensionKind === "count") {
    const entity = findDocumentEntity(state, getReferenceEntityId(referenceKeys[0]));
    const sideCount = Number(readProperty(entity, "sideCount", "SideCount"));
    return Number.isFinite(sideCount) ? Math.round(sideCount) : null;
  }

  if (dimensionKind === "angle" && referenceKeys.length === 1) {
    const arcAngle = resolveSketchArcAngleReference(state, referenceKeys[0]);
    return arcAngle
      ? getPositiveSweepDegrees(arcAngle.startAngleDegrees, arcAngle.endAngleDegrees)
      : null;
  }

  if (dimensionKind === "radius" || dimensionKind === "diameter") {
    const circleLike = resolveSketchCircleLikeReference(state, referenceKeys[0]);
    if (!circleLike) {
      return null;
    }

    return dimensionKind === "diameter"
      ? circleLike.radius * 2
      : circleLike.radius;
  }

  const model = getDimensionModelFromReferences(
    state,
    referenceKeys,
    Boolean(readProperty(dimension, "radialDiameter", "RadialDiameter")));
  return model ? model.value : null;
}

function copyPreviewDocumentGeometry(target, source) {
  target.entities = source.entities;
  target.Entities = source.entities;
  target.dimensions = source.dimensions;
  target.Dimensions = source.dimensions;
}

function applyDimensionedRectanglePreviewTranslation(document, selectionKey, delta) {
  const selectedEntityId = getSelectedPreviewLineEntityId(document, selectionKey);
  if (!selectedEntityId) {
    return null;
  }

  const translationEntityIds = getDimensionedRectanglePreviewEntityIds(document, selectedEntityId);
  if (!translationEntityIds) {
    return null;
  }

  for (const entityId of translationEntityIds) {
    translatePreviewEntityById(document, entityId, delta);
  }

  return translationEntityIds;
}

function applyPartiallyDimensionedRectanglePreviewDrag(document, selectionKey, delta) {
  const selectedEntityId = getSelectedPreviewLineEntityId(document, selectionKey);
  if (!selectedEntityId) {
    return false;
  }

  const rectangleEntityIds = getRectanglePreviewEntityIds(document, selectedEntityId);
  if (!rectangleEntityIds) {
    return false;
  }

  const drivingDimensionCount = countDrivingPreviewDimensionsForEntityGroup(
    getDocumentDimensions(document),
    rectangleEntityIds);
  if (drivingDimensionCount <= 0 || drivingDimensionCount >= 2) {
    return false;
  }

  const selectedEntity = findCanvasDocumentEntity(document, selectedEntityId);
  const selectedPoints = getEntityPoints(selectedEntity);
  if (selectedPoints.length < 2) {
    return false;
  }

  if (!getSelectedPreviewRectangleEdgeEntityId(document, selectionKey)) {
    const corner = getSelectedPreviewRectangleCorner(document, selectionKey);
    if (corner) {
      return applyPartiallyDimensionedRectanglePreviewCornerDrag(
        document,
        rectangleEntityIds,
        corner.point,
        delta);
    }

    translatePreviewRectangleEntities(document, rectangleEntityIds, delta);
    translatePreviewDimensionAnchorsForEntityIds(document, rectangleEntityIds, delta);
    return true;
  }

  const parallelDelta = projectWorldDeltaOntoLine(delta, selectedPoints[0], selectedPoints[1]);
  const perpendicularDelta = subtractPoints(delta, parallelDelta);
  const parallelCandidate = cloneCanvasDocument(document);
  translatePreviewRectangleEntities(parallelCandidate, rectangleEntityIds, parallelDelta);
  translatePreviewDimensionAnchorsForEntityIds(parallelCandidate, rectangleEntityIds, parallelDelta);

  if (Math.hypot(perpendicularDelta.x, perpendicularDelta.y) > WORLD_GEOMETRY_TOLERANCE) {
    const resizeCandidate = cloneCanvasDocument(parallelCandidate);
    const translatedSelectedPoints = selectedPoints.map(point => addWorldPoints(point, parallelDelta));
    resizePreviewRectangleEdgeEntities(
      resizeCandidate,
      rectangleEntityIds,
      translatedSelectedPoints,
      perpendicularDelta);
    translatePreviewDimensionAnchorsForEntityIds(
      resizeCandidate,
      new Set([selectedEntityId]),
      perpendicularDelta);
    if (previewDrivingDimensionsRemainSatisfied(resizeCandidate)) {
      copyPreviewDocumentGeometry(document, resizeCandidate);
      return true;
    }

    translatePreviewRectangleEntities(parallelCandidate, rectangleEntityIds, perpendicularDelta);
    translatePreviewDimensionAnchorsForEntityIds(parallelCandidate, rectangleEntityIds, perpendicularDelta);
  }

  copyPreviewDocumentGeometry(document, parallelCandidate);
  return true;
}

function applyPartiallyDimensionedRectanglePreviewCornerDrag(document, rectangleEntityIds, cornerPoint, delta) {
  const axes = getPreviewRectangleCornerAxes(document, rectangleEntityIds, cornerPoint);
  if (!axes) {
    return false;
  }

  const components = [
    projectWorldDeltaOntoAxis(delta, axes.firstAxis),
    projectWorldDeltaOntoAxis(delta, axes.secondAxis)
  ];
  let workingDocument = cloneCanvasDocument(document);
  let currentCorner = { ...cornerPoint };
  for (const component of components) {
    if (Math.hypot(component.x, component.y) <= WORLD_GEOMETRY_TOLERANCE) {
      continue;
    }

    const resizeCandidate = cloneCanvasDocument(workingDocument);
    const resizedWholeEntityIds = resizePreviewRectangleCornerEntities(
      resizeCandidate,
      rectangleEntityIds,
      currentCorner,
      component);
    if (resizedWholeEntityIds) {
      translatePreviewDimensionAnchorsForEntityIds(resizeCandidate, resizedWholeEntityIds, component);
      if (previewDrivingDimensionsRemainSatisfied(resizeCandidate)) {
        workingDocument = resizeCandidate;
        currentCorner = addWorldPoints(currentCorner, component);
        continue;
      }
    }

    translatePreviewRectangleEntities(workingDocument, rectangleEntityIds, component);
    translatePreviewDimensionAnchorsForEntityIds(workingDocument, rectangleEntityIds, component);
    currentCorner = addWorldPoints(currentCorner, component);
  }

  copyPreviewDocumentGeometry(document, workingDocument);
  return true;
}

function applyUndimensionedRectanglePreviewCornerResize(document, selectionKey, delta) {
  const corner = getSelectedPreviewRectangleCorner(document, selectionKey);
  if (!corner) {
    return false;
  }

  const rectangleEntityIds = getRectanglePreviewEntityIds(document, corner.entityId);
  if (!rectangleEntityIds
    || countDrivingPreviewDimensionsForEntityGroup(getDocumentDimensions(document), rectangleEntityIds) > 0) {
    return false;
  }

  const adjacentPoints = getPreviewRectangleAdjacentCornerPoints(document, rectangleEntityIds, corner.point);
  if (adjacentPoints.length !== 2) {
    return false;
  }

  const opposite = {
    x: adjacentPoints[0].x + adjacentPoints[1].x - corner.point.x,
    y: adjacentPoints[0].y + adjacentPoints[1].y - corner.point.y
  };
  const firstAxis = normalizeWorldVector(subtractPoints(adjacentPoints[0], opposite));
  const secondAxis = normalizeWorldVector(subtractPoints(adjacentPoints[1], opposite));
  if (!firstAxis || !secondAxis) {
    return false;
  }

  const movedCorner = addWorldPoints(corner.point, delta);
  const movedOffset = subtractPoints(movedCorner, opposite);
  const firstLength = dotPoints(movedOffset, firstAxis);
  const secondLength = dotPoints(movedOffset, secondAxis);
  const nextFirstAdjacent = {
    x: opposite.x + firstAxis.x * firstLength,
    y: opposite.y + firstAxis.y * firstLength
  };
  const nextSecondAdjacent = {
    x: opposite.x + secondAxis.x * secondLength,
    y: opposite.y + secondAxis.y * secondLength
  };
  const nextCorner = {
    x: nextFirstAdjacent.x + nextSecondAdjacent.x - opposite.x,
    y: nextFirstAdjacent.y + nextSecondAdjacent.y - opposite.y
  };

  for (const entity of getDocumentEntities(document)) {
    if (getEntityKind(entity) !== "line" || !rectangleEntityIds.has(getEntityId(entity))) {
      continue;
    }

    entity.points = getEntityPoints(entity).map(point => {
      if (distanceBetweenWorldPoints(point, corner.point) <= WORLD_GEOMETRY_TOLERANCE) {
        return { ...nextCorner };
      }

      if (distanceBetweenWorldPoints(point, adjacentPoints[0]) <= WORLD_GEOMETRY_TOLERANCE) {
        return { ...nextFirstAdjacent };
      }

      if (distanceBetweenWorldPoints(point, adjacentPoints[1]) <= WORLD_GEOMETRY_TOLERANCE) {
        return { ...nextSecondAdjacent };
      }

      return point;
    });
  }

  return true;
}

function getSelectedPreviewRectangleCorner(document, selectionKey) {
  const pointReference = parsePointSelectionKey(selectionKey);
  if (!pointReference) {
    return null;
  }

  const label = String(pointReference.label || "").split("|")[0].toLowerCase();
  if (label !== "start" && label !== "end") {
    return null;
  }

  const entity = findCanvasDocumentEntity(document, pointReference.entityId);
  if (getEntityKind(entity) !== "line") {
    return null;
  }

  const points = getEntityPoints(entity);
  if (points.length < 2) {
    return null;
  }

  return {
    entityId: pointReference.entityId,
    point: label === "start" ? points[0] : points[1]
  };
}

function getPreviewRectangleAdjacentCornerPoints(document, rectangleEntityIds, cornerPoint) {
  const adjacent = [];
  for (const entity of getDocumentEntities(document)) {
    if (getEntityKind(entity) !== "line" || !rectangleEntityIds.has(getEntityId(entity))) {
      continue;
    }

    const points = getEntityPoints(entity);
    if (points.length < 2) {
      continue;
    }

    if (distanceBetweenWorldPoints(points[0], cornerPoint) <= WORLD_GEOMETRY_TOLERANCE) {
      addUniquePreviewPoint(adjacent, points[1]);
    } else if (distanceBetweenWorldPoints(points[1], cornerPoint) <= WORLD_GEOMETRY_TOLERANCE) {
      addUniquePreviewPoint(adjacent, points[0]);
    }
  }

  return adjacent;
}

function addUniquePreviewPoint(points, point) {
  if (!points.some(existing => distanceBetweenWorldPoints(existing, point) <= WORLD_GEOMETRY_TOLERANCE)) {
    points.push(point);
  }
}

function applyUndimensionedRectanglePreviewEdgeResize(document, selectionKey, delta) {
  const selectedEntityId = getSelectedPreviewRectangleEdgeEntityId(document, selectionKey);
  if (!selectedEntityId) {
    return false;
  }

  const rectangleEntityIds = getRectanglePreviewEntityIds(document, selectedEntityId);
  if (!rectangleEntityIds
    || countDrivingPreviewDimensionsForEntityGroup(getDocumentDimensions(document), rectangleEntityIds) > 0) {
    return false;
  }

  const selectedEntity = findCanvasDocumentEntity(document, selectedEntityId);
  const selectedPoints = getEntityPoints(selectedEntity);
  if (selectedPoints.length < 2) {
    return false;
  }

  const resizeDelta = projectWorldDeltaPerpendicularToLine(delta, selectedPoints[0], selectedPoints[1]);
  if (Math.hypot(resizeDelta.x, resizeDelta.y) <= WORLD_GEOMETRY_TOLERANCE) {
    return true;
  }

  for (const entity of getDocumentEntities(document)) {
    if (getEntityKind(entity) !== "line" || !rectangleEntityIds.has(getEntityId(entity))) {
      continue;
    }

    entity.points = getEntityPoints(entity).map(point =>
      shouldMovePreviewRectangleEndpoint(point, selectedPoints)
        ? addWorldPoints(point, resizeDelta)
        : point);
  }

  return true;
}

function getPreviewRectangleCornerAxes(document, rectangleEntityIds, cornerPoint) {
  const geometry = getPreviewRectangleCornerGeometry(document, rectangleEntityIds, cornerPoint);
  return geometry
    ? {
      firstAxis: geometry.firstAxis,
      secondAxis: geometry.secondAxis
    }
    : null;
}

function getPreviewRectangleCornerGeometry(document, rectangleEntityIds, cornerPoint) {
  const adjacentPoints = getPreviewRectangleAdjacentCornerPoints(document, rectangleEntityIds, cornerPoint);
  if (adjacentPoints.length !== 2) {
    return null;
  }

  const opposite = {
    x: adjacentPoints[0].x + adjacentPoints[1].x - cornerPoint.x,
    y: adjacentPoints[0].y + adjacentPoints[1].y - cornerPoint.y
  };
  const firstAxis = normalizeWorldVector(subtractPoints(adjacentPoints[0], opposite));
  const secondAxis = normalizeWorldVector(subtractPoints(adjacentPoints[1], opposite));
  if (!firstAxis || !secondAxis) {
    return null;
  }

  return {
    firstAdjacent: adjacentPoints[0],
    secondAdjacent: adjacentPoints[1],
    opposite,
    firstAxis,
    secondAxis
  };
}

function resizePreviewRectangleCornerEntities(document, rectangleEntityIds, cornerPoint, delta) {
  const geometry = getPreviewRectangleCornerGeometry(document, rectangleEntityIds, cornerPoint);
  if (!geometry) {
    return null;
  }

  const movedCorner = addWorldPoints(cornerPoint, delta);
  const movedOffset = subtractPoints(movedCorner, geometry.opposite);
  const firstLength = dotPoints(movedOffset, geometry.firstAxis);
  const secondLength = dotPoints(movedOffset, geometry.secondAxis);
  const nextFirstAdjacent = {
    x: geometry.opposite.x + geometry.firstAxis.x * firstLength,
    y: geometry.opposite.y + geometry.firstAxis.y * firstLength
  };
  const nextSecondAdjacent = {
    x: geometry.opposite.x + geometry.secondAxis.x * secondLength,
    y: geometry.opposite.y + geometry.secondAxis.y * secondLength
  };
  const nextCorner = {
    x: nextFirstAdjacent.x + nextSecondAdjacent.x - geometry.opposite.x,
    y: nextFirstAdjacent.y + nextSecondAdjacent.y - geometry.opposite.y
  };
  const resizedWholeEntityIds = new Set();

  for (const entity of getDocumentEntities(document)) {
    if (getEntityKind(entity) !== "line" || !rectangleEntityIds.has(getEntityId(entity))) {
      continue;
    }

    const points = getEntityPoints(entity);
    if (points.length < 2) {
      continue;
    }

    const nextPoints = points.map(point => getNextPreviewRectangleCornerPoint(
      point,
      cornerPoint,
      geometry.firstAdjacent,
      geometry.secondAdjacent,
      nextCorner,
      nextFirstAdjacent,
      nextSecondAdjacent));
    const startDelta = subtractPoints(nextPoints[0], points[0]);
    const endDelta = subtractPoints(nextPoints[1], points[1]);
    if (distanceBetweenWorldPoints(startDelta, delta) <= WORLD_GEOMETRY_TOLERANCE
      && distanceBetweenWorldPoints(endDelta, delta) <= WORLD_GEOMETRY_TOLERANCE) {
      resizedWholeEntityIds.add(getEntityId(entity));
    }

    entity.points = nextPoints;
  }

  return resizedWholeEntityIds;
}

function getNextPreviewRectangleCornerPoint(
  point,
  cornerPoint,
  firstAdjacent,
  secondAdjacent,
  nextCorner,
  nextFirstAdjacent,
  nextSecondAdjacent) {
  if (distanceBetweenWorldPoints(point, cornerPoint) <= WORLD_GEOMETRY_TOLERANCE) {
    return { ...nextCorner };
  }

  if (distanceBetweenWorldPoints(point, firstAdjacent) <= WORLD_GEOMETRY_TOLERANCE) {
    return { ...nextFirstAdjacent };
  }

  return distanceBetweenWorldPoints(point, secondAdjacent) <= WORLD_GEOMETRY_TOLERANCE
    ? { ...nextSecondAdjacent }
    : point;
}

function translatePreviewRectangleEntities(document, rectangleEntityIds, delta) {
  if (Math.hypot(delta.x, delta.y) <= WORLD_GEOMETRY_TOLERANCE) {
    return;
  }

  for (const entity of getDocumentEntities(document)) {
    if (getEntityKind(entity) === "line" && rectangleEntityIds.has(getEntityId(entity))) {
      entity.points = getEntityPoints(entity).map(point => addWorldPoints(point, delta));
    }
  }
}

function resizePreviewRectangleEdgeEntities(document, rectangleEntityIds, selectedPoints, delta) {
  for (const entity of getDocumentEntities(document)) {
    if (getEntityKind(entity) !== "line" || !rectangleEntityIds.has(getEntityId(entity))) {
      continue;
    }

    entity.points = getEntityPoints(entity).map(point =>
      shouldMovePreviewRectangleEndpoint(point, selectedPoints)
        ? addWorldPoints(point, delta)
        : point);
  }
}

function getSelectedPreviewRectangleEdgeEntityId(document, selectionKey) {
  const key = String(selectionKey || "");
  if (parseSegmentSelectionKey(key)) {
    return null;
  }

  const pointReference = parsePointSelectionKey(key);
  if (pointReference) {
    const label = String(pointReference.label || "").split("|")[0].toLowerCase();
    if (label !== "mid") {
      return null;
    }
  }

  const entityId = pointReference ? pointReference.entityId : key;
  const entity = findCanvasDocumentEntity(document, entityId);
  return getEntityKind(entity) === "line" ? entityId : null;
}

function getSelectedPreviewLineEntityId(document, selectionKey) {
  const key = String(selectionKey || "");
  if (parseSegmentSelectionKey(key)) {
    return null;
  }

  const pointReference = parsePointSelectionKey(key);
  const entityId = pointReference ? pointReference.entityId : key;
  const entity = findCanvasDocumentEntity(document, entityId);
  return getEntityKind(entity) === "line" ? entityId : null;
}

function getDimensionedRectanglePreviewEntityIds(document, selectedEntityId) {
  const rectangleEntityIds = getRectanglePreviewEntityIds(document, selectedEntityId);
  if (rectangleEntityIds) {
    return countDrivingPreviewDimensionsForEntityGroup(getDocumentDimensions(document), rectangleEntityIds) >= 2
      ? getCornerModifiedRectanglePreviewTranslationEntityIds(document, rectangleEntityIds) : null;
  }

  const modifiedRectangleEntityIds = getCornerModifiedRectanglePreviewEntityIds(document, selectedEntityId);
  return modifiedRectangleEntityIds
    && countDrivingPreviewDimensionsForEntityGroup(getDocumentDimensions(document), modifiedRectangleEntityIds) >= 2
    ? getCornerModifiedRectanglePreviewTranslationEntityIds(document, modifiedRectangleEntityIds)
    : null;
}

function getRectanglePreviewEntityIds(document, selectedEntityId) {
  const lineIds = new Set(getDocumentEntities(document)
    .filter(entity => getEntityKind(entity) === "line")
    .map(getEntityId)
    .filter(id => id));
  if (!lineIds.has(selectedEntityId)) {
    return null;
  }

  const adjacency = new Map(Array.from(lineIds, entityId => [entityId, new Set()]));
  for (const constraint of getDocumentConstraints(document)) {
    if (getSketchConstraintKind(constraint) !== "coincident" || getSketchItemState(constraint) === "suppressed") {
      continue;
    }

    const pair = getTwoSketchReferenceEntityIds(constraint);
    if (!pair || !lineIds.has(pair[0]) || !lineIds.has(pair[1]) || StringComparer(pair[0], pair[1])) {
      continue;
    }

    adjacency.get(pair[0]).add(pair[1]);
    adjacency.get(pair[1]).add(pair[0]);
  }

  const rectangleEntityIds = new Set([selectedEntityId]);
  const queue = [selectedEntityId];
  while (queue.length > 0) {
    const current = queue.shift();
    for (const next of adjacency.get(current) || []) {
      if (!rectangleEntityIds.has(next)) {
        rectangleEntityIds.add(next);
        queue.push(next);
      }
    }
  }

  if (rectangleEntityIds.size === 4) {
    return hasRectanglePreviewLineRelations(getDocumentConstraints(document), rectangleEntityIds)
      ? rectangleEntityIds : null;
  }

  // A corner weld may connect independent rectangles. Find the selected four-edge cycle,
  // not the entire connected component; ambiguous or excessively dense graphs decline.
  let result = null;
  let remaining = 4096;
  for (const second of adjacency.get(selectedEntityId)) {
    for (const third of adjacency.get(second)) {
      if (--remaining < 0) return null;
      if (third === selectedEntityId) continue;
      for (const fourth of adjacency.get(third)) {
        if (--remaining < 0) return null;
        if (fourth === selectedEntityId || fourth === second || !adjacency.get(fourth).has(selectedEntityId)) continue;
        const candidate = new Set([selectedEntityId, second, third, fourth]);
        if (!hasRectanglePreviewLineRelations(getDocumentConstraints(document), candidate)) continue;
        if (result && [...candidate].some(id => !result.has(id))) return null;
        result = candidate;
      }
    }
  }
  return result;
}

function getCornerModifiedRectanglePreviewEntityIds(document, selectedEntityId) {
  const lineIds = getDocumentEntities(document)
    .filter(entity => getEntityKind(entity) === "line")
    .map(getEntityId)
    .filter(id => id);
  if (!lineIds.some(id => StringComparer(id, selectedEntityId)) || lineIds.length < 4) {
    return null;
  }

  for (let first = 0; first < lineIds.length - 3; first += 1) {
    for (let second = first + 1; second < lineIds.length - 2; second += 1) {
      for (let third = second + 1; third < lineIds.length - 1; third += 1) {
        for (let fourth = third + 1; fourth < lineIds.length; fourth += 1) {
          const candidate = new Set([lineIds[first], lineIds[second], lineIds[third], lineIds[fourth]]);
          if (!candidate.has(selectedEntityId)
            || !hasRectanglePreviewLineOrientationRelations(getDocumentConstraints(document), candidate)
            || !hasConnectedPreviewRectangleCorners(document, candidate)) {
            continue;
          }

          return candidate;
        }
      }
    }
  }

  return null;
}

function hasRectanglePreviewLineRelations(constraints, entityIds) {
  let coincidentCount = 0;
  const parallelPairs = new Set();
  let perpendicularCount = 0;
  for (const constraint of constraints) {
    if (getSketchItemState(constraint) === "suppressed") {
      continue;
    }

    const kind = getSketchConstraintKind(constraint);
    const pair = getTwoSketchReferenceEntityIds(constraint);
    if (!pair || !entityIds.has(pair[0]) || !entityIds.has(pair[1]) || StringComparer(pair[0], pair[1])) {
      continue;
    }

    if (kind === "coincident") {
      coincidentCount += 1;
    } else if (kind === "parallel") {
      parallelPairs.add(pair[0] <= pair[1] ? `${pair[0]}|${pair[1]}` : `${pair[1]}|${pair[0]}`);
    } else if (kind === "perpendicular") {
      perpendicularCount += 1;
    }
  }

  return coincidentCount >= 4
    && parallelPairs.size >= 2
    && perpendicularCount >= 1;
}

function hasRectanglePreviewLineOrientationRelations(constraints, entityIds) {
  const parallelPairs = new Set();
  let perpendicularCount = 0;
  for (const constraint of constraints) {
    if (getSketchItemState(constraint) === "suppressed") {
      continue;
    }

    const kind = getSketchConstraintKind(constraint);
    if (kind !== "parallel" && kind !== "perpendicular") {
      continue;
    }

    const pair = getTwoSketchReferenceEntityIds(constraint);
    if (!pair || !entityIds.has(pair[0]) || !entityIds.has(pair[1]) || StringComparer(pair[0], pair[1])) {
      continue;
    }

    if (kind === "parallel") {
      parallelPairs.add(pair[0] <= pair[1] ? `${pair[0]}|${pair[1]}` : `${pair[1]}|${pair[0]}`);
    } else {
      perpendicularCount += 1;
    }
  }

  return parallelPairs.size >= 2
    && perpendicularCount >= 1;
}

function hasConnectedPreviewRectangleCorners(document, entityIds) {
  const connections = getPreviewRectangleCornerConnections(document, entityIds);
  if (connections.size < 4) {
    return false;
  }

  const adjacency = new Map(Array.from(entityIds, entityId => [entityId, new Set()]));
  for (const pair of connections) {
    const [first, second] = pair.split("|");
    if (!adjacency.has(first) || !adjacency.has(second)) {
      continue;
    }

    adjacency.get(first).add(second);
    adjacency.get(second).add(first);
  }

  const firstEntityId = Array.from(entityIds)[0];
  const visited = new Set([firstEntityId]);
  const queue = [firstEntityId];
  while (queue.length > 0) {
    const current = queue.shift();
    for (const next of adjacency.get(current) || []) {
      if (!visited.has(next)) {
        visited.add(next);
        queue.push(next);
      }
    }
  }

  return visited.size === entityIds.size;
}

function getPreviewRectangleCornerConnections(document, entityIds) {
  const connections = new Set();
  const modifierLinks = getPreviewCornerModifierLinks(document, entityIds);
  for (const constraint of getDocumentConstraints(document)) {
    if (getSketchConstraintKind(constraint) !== "coincident"
      || getSketchItemState(constraint) === "suppressed") {
      continue;
    }

    const references = getSketchReferenceKeys(constraint).map(parseSketchReference);
    if (references.length < 2
      || !isPreviewEndpointReference(references[0])
      || !isPreviewEndpointReference(references[1])
      || !entityIds.has(references[0].entityId)
      || !entityIds.has(references[1].entityId)
      || StringComparer(references[0].entityId, references[1].entityId)) {
      continue;
    }

    connections.add(getOrderedPreviewPairKey(references[0].entityId, references[1].entityId));
  }

  for (const linkedEntityIds of modifierLinks.values()) {
    const linked = Array.from(linkedEntityIds);
    for (let first = 0; first < linked.length - 1; first += 1) {
      for (let second = first + 1; second < linked.length; second += 1) {
        connections.add(getOrderedPreviewPairKey(linked[first], linked[second]));
      }
    }
  }

  return connections;
}

function getPreviewCornerModifierLinks(document, rectangleEntityIds) {
  const links = new Map();
  for (const constraint of getDocumentConstraints(document)) {
    if (getSketchConstraintKind(constraint) !== "coincident"
      || getSketchItemState(constraint) === "suppressed") {
      continue;
    }

    const references = getSketchReferenceKeys(constraint).map(parseSketchReference);
    if (references.length < 2
      || !isPreviewEndpointReference(references[0])
      || !isPreviewEndpointReference(references[1])) {
      continue;
    }

    addPreviewCornerModifierLink(links, rectangleEntityIds, references[0], references[1]);
    addPreviewCornerModifierLink(links, rectangleEntityIds, references[1], references[0]);
  }

  return links;
}

function addPreviewCornerModifierLink(links, rectangleEntityIds, rectangleReference, modifierReference) {
  if (!rectangleEntityIds.has(rectangleReference.entityId)
    || rectangleEntityIds.has(modifierReference.entityId)
    || StringComparer(rectangleReference.entityId, modifierReference.entityId)) {
    return;
  }

  if (!links.has(modifierReference.entityId)) {
    links.set(modifierReference.entityId, new Set());
  }

  links.get(modifierReference.entityId).add(rectangleReference.entityId);
}

function getCornerModifiedRectanglePreviewTranslationEntityIds(document, rectangleEntityIds) {
  const translationEntityIds = new Set(rectangleEntityIds);
  const modifierLinks = getPreviewCornerModifierLinks(document, rectangleEntityIds);
  for (const [modifierEntityId, linkedRectangleEntityIds] of modifierLinks.entries()) {
    if (linkedRectangleEntityIds.size < 2) {
      continue;
    }

    const modifier = findCanvasDocumentEntity(document, modifierEntityId);
    const kind = getEntityKind(modifier);
    if (kind === "line" || kind === "arc") {
      translationEntityIds.add(modifierEntityId);
    }
  }

  return translationEntityIds;
}

function isPreviewEndpointReference(reference) {
  return reference && (reference.target === "start" || reference.target === "end");
}

function getOrderedPreviewPairKey(first, second) {
  return first <= second ? `${first}|${second}` : `${second}|${first}`;
}

function countDrivingPreviewDimensionsForEntityGroup(dimensions, entityIds) {
  return dimensions.filter(dimension => {
    const isDriving = readProperty(dimension, "isDriving", "IsDriving");
    const referenceKeys = getSketchReferenceKeys(dimension);
    return isDriving !== false
      && String(isDriving).toLowerCase() !== "false"
      && referenceKeys.length > 0
      && referenceKeys.every(key => entityIds.has(getReferenceEntityId(key)));
  }).length;
}

function getSketchConstraintKind(constraint) {
  const kind = readProperty(constraint, "kind", "Kind");
  return kind === null || kind === undefined ? "" : String(kind).toLowerCase();
}

function getTwoSketchReferenceEntityIds(item) {
  const referenceKeys = getSketchReferenceKeys(item);
  if (referenceKeys.length < 2) {
    return null;
  }

  const firstEntityId = getReferenceEntityId(referenceKeys[0]);
  const secondEntityId = getReferenceEntityId(referenceKeys[1]);
  return firstEntityId && secondEntityId ? [firstEntityId, secondEntityId] : null;
}

function previewConstraintsRemainSatisfied(originalDocument, previewDocument) {
  return getDocumentConstraints(previewDocument).every(constraint =>
    getSketchItemState(constraint) === "suppressed"
    || isPreviewConstraintSatisfied(originalDocument, previewDocument, constraint));
}

function isPreviewConstraintSatisfied(originalDocument, document, constraint) {
  // Validation only: propagation remains the existing sequential preview implementation.
  // Unsupported kinds/references must not become optimistic geometry while core solves.
  const close = (first, second) => Number.isFinite(first) && Number.isFinite(second)
    && Math.abs(first - second) <= WORLD_GEOMETRY_TOLERANCE;
  const samePoint = (first, second) => Boolean(first && second
    && distanceBetweenWorldPoints(first, second) <= WORLD_GEOMETRY_TOLERANCE);
  const kind = getSketchConstraintKind(constraint);
  switch (kind) {
    case "pointoncircle":
      return isPreviewCircleIncidenceSatisfied(document, constraint);
    case "pointonline":
    case "collinear":
      return isPreviewLineIncidenceSatisfied(document, constraint);
    case "fix": {
      const keys = getSketchReferenceKeys(constraint);
      return keys.length > 0 && keys.every(key => {
        const reference = parseSketchReference(key);
        if (!reference) return false;
        if (reference.target === "entity" && !Number.isInteger(reference.segmentIndex)) {
          const before = findCanvasDocumentEntity(originalDocument, reference.entityId);
          const after = findCanvasDocumentEntity(document, reference.entityId);
          return Boolean(before && after
            && JSON.stringify(cloneCanvasEntity(before)) === JSON.stringify(cloneCanvasEntity(after)));
        }

        if (reference.target === "entity") {
          const beforeLine = resolveSketchLineReference({ document: originalDocument }, key);
          const afterLine = resolveSketchLineReference({ document }, key);
          return Boolean(beforeLine && afterLine
            && samePoint(beforeLine.start, afterLine.start) && samePoint(beforeLine.end, afterLine.end));
        }

        return samePoint(getPreviewReferencePoint(originalDocument, reference), getPreviewReferencePoint(document, reference));
      });
    }
    case "coincident": {
      const pair = getTwoPreviewPointReferences(constraint);
      return Boolean(pair && samePoint(getPreviewReferencePoint(document, pair.first), getPreviewReferencePoint(document, pair.second)));
    }
    case "horizontal":
    case "vertical": {
      const keys = getSketchReferenceKeys(constraint);
      let first;
      let second;
      if (keys.length === 1) {
        const line = resolveSketchLineReference({ document }, keys[0]);
        const direction = getPreviewLineDirection(line);
        return Boolean(direction && close(kind === "horizontal" ? direction.y : direction.x, 0));
      } else {
        const pair = getTwoPreviewPointReferences(constraint);
        first = pair && getPreviewReferencePoint(document, pair.first);
        second = pair && getPreviewReferencePoint(document, pair.second);
      }

      const axis = kind === "horizontal" ? "y" : "x";
      return Boolean(first && second && close(first[axis], second[axis]));
    }
    case "parallel":
    case "perpendicular": {
      const pair = getTwoPreviewLineReferences(document, constraint);
      const first = pair && getPreviewLineDirection(pair.firstLine);
      const second = pair && getPreviewLineDirection(pair.secondLine);
      return Boolean(first && second && close(kind === "parallel"
        ? first.x * second.y - first.y * second.x
        : first.x * second.x + first.y * second.y, 0));
    }
    case "equal": {
      const lines = getTwoPreviewLineReferences(document, constraint);
      if (lines) {
        const first = getPreviewLineDirection(lines.firstLine);
        const second = getPreviewLineDirection(lines.secondLine);
        return Boolean(first && second && close(first.length, second.length));
      }

      const circles = getTwoPreviewCircleLikeReferences(document, constraint);
      return Boolean(circles && close(circles.first.radius, circles.second.radius));
    }
    case "concentric": {
      const originCurve = getPreviewOriginConcentricCircle(document, constraint);
      if (originCurve) return samePoint(originCurve.circle.center, { x: 0, y: 0 });
      const pair = getTwoPreviewCircleLikeReferences(document, constraint);
      return Boolean(pair && samePoint(pair.first.center, pair.second.center));
    }
    case "midpoint": {
      if (getSketchReferenceKeys(constraint).length === 3) {
        const triple = getPreviewThreePointMidpoint(document, constraint);
        return Boolean(triple && samePoint(triple.points[0], midpoint(triple.points[1], triple.points[2])));
      }
      const pair = getPreviewPointAndLineReferences(document, constraint);
      return Boolean(pair && samePoint(pair.point, midpoint(pair.line.start, pair.line.end)));
    }
    case "tangent": {
      const lineCircle = getPreviewLineAndCircleLikeReferences(document, constraint);
      if (lineCircle) {
        return Boolean(getPreviewLineDirection(lineCircle.line)
          && close(distancePointToPreviewLine(lineCircle.circle.center, lineCircle.line), lineCircle.circle.radius));
      }

      const pair = getTwoPreviewCircleLikeReferences(document, constraint);
      if (!pair) return false;
      const distance = distanceBetweenWorldPoints(pair.first.center, pair.second.center);
      return close(distance, pair.first.radius + pair.second.radius)
        || close(distance, Math.abs(pair.first.radius - pair.second.radius));
    }
    default:
      return false;
  }
}

function propagatePreviewConstraints(originalDocument, previewDocument) {
  const constraints = getDocumentConstraints(previewDocument)
    .filter(constraint => getSketchItemState(constraint) !== "suppressed");
  if (constraints.length === 0) {
    return;
  }

  const fixedReferences = getPreviewFixedReferenceKeys(previewDocument);
  let previousDocument = originalDocument;
  const guardLimit = Math.max(128, constraints.length * 32);
  for (let guard = 0; guard < guardLimit; guard += 1) {
    const beforeIteration = cloneCanvasDocument(previewDocument);
    let changed = propagatePreviewPointConstraints(previousDocument, previewDocument, constraints, fixedReferences);
    changed = propagatePreviewDrivenConstraints(originalDocument, previewDocument, constraints, fixedReferences) || changed;
    if (!changed) {
      return;
    }

    previousDocument = beforeIteration;
  }
}

function propagatePreviewPointConstraints(previousDocument, previewDocument, constraints, fixedReferences) {
  let changed = false;
  const queue = getChangedPreviewPointReferences(previousDocument, previewDocument);
  const queued = new Set(queue.map(sketchReferenceToKey));
  const guardLimit = Math.max(128, constraints.length * 32);
  let guard = 0;
  while (queue.length > 0 && guard++ < guardLimit) {
    const changedReference = queue.shift();
    queued.delete(sketchReferenceToKey(changedReference));
    const changedPoint = getPreviewReferencePoint(previewDocument, changedReference);
    if (!changedPoint) {
      continue;
    }

    for (const constraint of constraints) {
      switch (getSketchConstraintKind(constraint)) {
        case "coincident":
          changed = propagatePreviewCoincidentConstraint(
            previewDocument,
            fixedReferences,
            constraint,
            changedReference,
            changedPoint,
            queue,
            queued) || changed;
          break;
        case "horizontal":
          changed = propagatePreviewAxisConstraint(
            previewDocument,
            fixedReferences,
            constraint,
            changedReference,
            changedPoint,
            true,
            queue,
            queued) || changed;
          break;
        case "vertical":
          changed = propagatePreviewAxisConstraint(
            previewDocument,
            fixedReferences,
            constraint,
            changedReference,
            changedPoint,
            false,
            queue,
            queued) || changed;
          break;
        case "parallel":
          changed = propagatePreviewLineRelationConstraint(
            previewDocument,
            fixedReferences,
            constraints,
            constraint,
            changedReference,
            false,
            queue,
            queued) || changed;
          break;
        case "perpendicular":
          changed = propagatePreviewLineRelationConstraint(
            previewDocument,
            fixedReferences,
            constraints,
            constraint,
            changedReference,
            true,
            queue,
            queued) || changed;
          break;
      }
    }
  }

  return changed;
}

function propagatePreviewCoincidentConstraint(
  document,
  fixedReferences,
  constraint,
  changedReference,
  changedPoint,
  queue,
  queued) {
  const pair = getTwoPreviewPointReferences(constraint);
  if (!pair) {
    return false;
  }

  const changedKey = sketchReferenceToKey(changedReference);
  const firstKey = sketchReferenceToKey(pair.first);
  const secondKey = sketchReferenceToKey(pair.second);
  const otherReference = StringComparer(firstKey, changedKey)
    ? pair.second
    : StringComparer(secondKey, changedKey)
      ? pair.first
      : null;
  if (!otherReference || !canMovePreviewPoint(fixedReferences, otherReference)) {
    return false;
  }

  return trySetAndQueuePreviewPoint(document, otherReference, changedPoint, queue, queued);
}

function propagatePreviewAxisConstraint(
  document,
  fixedReferences,
  constraint,
  changedReference,
  changedPoint,
  isHorizontal,
  queue,
  queued) {
  const referenceKeys = getSketchReferenceKeys(constraint);
  if (referenceKeys.length === 1) {
    const lineReference = parseSketchReference(referenceKeys[0]);
    const changedLineReference = getPreviewLineReferenceForPoint(changedReference);
    if (!lineReference
      || !changedLineReference
      || !previewReferencesEqual(lineReference, changedLineReference)
      || !getPreviewOppositeEndpointReference(lineReference, changedReference, outPreviewReference)) {
      return false;
    }

    const otherReference = outPreviewReference.value;
    const otherPoint = getPreviewReferencePoint(document, otherReference);
    if (!otherPoint || !canMovePreviewPoint(fixedReferences, otherReference)) {
      return false;
    }

    const aligned = isHorizontal
      ? { x: otherPoint.x, y: changedPoint.y }
      : { x: changedPoint.x, y: otherPoint.y };
    return trySetAndQueuePreviewPoint(document, otherReference, aligned, queue, queued);
  }

  const pair = getTwoPreviewPointReferences(constraint);
  if (!pair) {
    return false;
  }

  const changedKey = sketchReferenceToKey(changedReference);
  const otherReference = StringComparer(sketchReferenceToKey(pair.first), changedKey)
    ? pair.second
    : StringComparer(sketchReferenceToKey(pair.second), changedKey)
      ? pair.first
      : null;
  const otherPoint = otherReference ? getPreviewReferencePoint(document, otherReference) : null;
  if (!otherReference || !otherPoint || !canMovePreviewPoint(fixedReferences, otherReference)) {
    return false;
  }

  const aligned = isHorizontal
    ? { x: otherPoint.x, y: changedPoint.y }
    : { x: changedPoint.x, y: otherPoint.y };
  return trySetAndQueuePreviewPoint(document, otherReference, aligned, queue, queued);
}

const outPreviewReference = { value: null };

function propagatePreviewLineRelationConstraint(
  document,
  fixedReferences,
  constraints,
  constraint,
  changedReference,
  perpendicular,
  queue,
  queued) {
  const pair = getTwoPreviewLineReferences(document, constraint);
  const changedLineReference = getPreviewLineReferenceForPoint(changedReference);
  if (!pair || !changedLineReference) {
    return false;
  }

  if (arePreviewLineAxesAlreadyConstrained(constraints, pair.firstReference, pair.secondReference, perpendicular)) {
    return false;
  }

  if (previewReferencesEqual(changedLineReference, pair.firstReference)) {
    return tryApplyPreviewLineRelationPreservingPoint(
      document,
      fixedReferences,
      pair.firstReference,
      pair.secondReference,
      pair.secondLine,
      changedReference,
      perpendicular,
      queue,
      queued);
  }

  if (previewReferencesEqual(changedLineReference, pair.secondReference)) {
    return tryApplyPreviewLineRelationPreservingPoint(
      document,
      fixedReferences,
      pair.secondReference,
      pair.firstReference,
      pair.firstLine,
      changedReference,
      perpendicular,
      queue,
      queued);
  }

  return false;
}

function tryApplyPreviewLineRelationPreservingPoint(
  document,
  fixedReferences,
  lineReference,
  peerReference,
  referenceLine,
  changedReference,
  perpendicular,
  queue,
  queued) {
  if (!getPreviewOppositeEndpointReference(lineReference, changedReference, outPreviewReference)) {
    return false;
  }

  const otherReference = outPreviewReference.value;
  const changedPoint = getPreviewReferencePoint(document, changedReference);
  const otherPoint = getPreviewReferencePoint(document, otherReference);
  if (!changedPoint || !otherPoint) {
    return false;
  }

  if (!canMovePreviewPoint(fixedReferences, otherReference)) {
    const changedLine = resolveSketchLineReference({document}, sketchReferenceToKey(lineReference));
    if (!changedLine || distanceBetweenWorldPoints(changedLine.start, changedLine.end) <= WORLD_GEOMETRY_TOLERANCE) return false;
    const start = {...peerReference, target: "start"}, end = {...peerReference, target: "end"};
    const movingEnd = canMovePreviewPoint(fixedReferences, end);
    if (!movingEnd && !canMovePreviewPoint(fixedReferences, start)) return false;
    const anchor = movingEnd ? referenceLine.start : referenceLine.end;
    const current = movingEnd ? referenceLine.end : referenceLine.start;
    const length = distanceBetweenWorldPoints(anchor, current);
    if (length <= WORLD_GEOMETRY_TOLERANCE) return false;
    const angle = degreesToRadians(getClosestPreviewLineRelationAngle(getPreviewLineAngleDegrees(changedLine),
      radiansToDegrees(Math.atan2(current.y - anchor.y, current.x - anchor.x)), perpendicular));
    return trySetAndQueuePreviewPoint(document, movingEnd ? end : start,
      {x: anchor.x + Math.cos(angle) * length, y: anchor.y + Math.sin(angle) * length}, queue, queued);
  }

  const referenceAngle = getPreviewLineAngleDegrees(referenceLine);
  const currentAngle = radiansToDegrees(Math.atan2(otherPoint.y - changedPoint.y, otherPoint.x - changedPoint.x));
  const targetAngle = getClosestPreviewLineRelationAngle(referenceAngle, currentAngle, perpendicular);
  const radians = degreesToRadians(targetAngle);
  const unit = { x: Math.cos(radians), y: Math.sin(radians) };
  const scalar = ((otherPoint.x - changedPoint.x) * unit.x) + ((otherPoint.y - changedPoint.y) * unit.y);
  return trySetAndQueuePreviewPoint(
    document,
    otherReference,
    {
      x: changedPoint.x + unit.x * scalar,
      y: changedPoint.y + unit.y * scalar
    },
    queue,
    queued);
}

function trySetAndQueuePreviewPoint(document, reference, point, queue, queued) {
  const before = getPreviewReferencePoint(document, reference);
  if (!before
    || distanceBetweenWorldPoints(before, point) <= WORLD_GEOMETRY_TOLERANCE
    || !setPreviewReferencePoint(document, reference, point)) {
    return false;
  }

  const key = sketchReferenceToKey(reference);
  if (!queued.has(key)) {
    queued.add(key);
    queue.push(reference);
  }

  return true;
}

function propagatePreviewDrivenConstraints(originalDocument, previewDocument, constraints, fixedReferences) {
  let changed = false;
  for (const constraint of constraints) {
    switch (getSketchConstraintKind(constraint)) {
      case "pointoncircle":
        changed = propagatePreviewCircleIncidence(originalDocument, previewDocument, fixedReferences, constraint) || changed;
        break;
      case "pointonline":
      case "collinear":
        changed = propagatePreviewLineIncidence(originalDocument, previewDocument, fixedReferences, constraint) || changed;
        break;
      case "equal":
        changed = propagatePreviewEqualConstraint(originalDocument, previewDocument, fixedReferences, constraint) || changed;
        break;
      case "concentric":
        changed = propagatePreviewConcentricConstraint(originalDocument, previewDocument, fixedReferences, constraint) || changed;
        break;
      case "midpoint":
        changed = propagatePreviewMidpointConstraint(originalDocument, previewDocument, fixedReferences, constraint) || changed;
        break;
      case "tangent":
        changed = propagatePreviewTangentConstraint(originalDocument, previewDocument, fixedReferences, constraint) || changed;
        break;
    }
  }

  return changed;
}

function getPreviewCircleIncidencePair(document, constraint) {
  const keys = getSketchReferenceKeys(constraint);
  if (keys.length !== 2) return null;
  const refs = keys.map(key => {
    const text = String(key || "").trim();
    const pointIndex = text.indexOf(POINT_KEY_SEPARATOR);
    if (pointIndex >= 0) {
      const label = text.slice(pointIndex + POINT_KEY_SEPARATOR.length).split("|")[0];
      if (!/^(start|end|center|vertex-\d+)$/i.test(label)) return null;
    } else {
      const colon = text.lastIndexOf(":");
      if (colon > 0 && colon < text.length - 1 && !/^(start|end|center|mid)$/i.test(text.slice(colon + 1))) return null;
    }
    return parseSketchReference(text);
  });
  if (refs.some(reference => !reference) || StringComparer(refs[0].entityId, refs[1].entityId)) return null;
  for (const index of [0, 1]) {
    const pointRef = refs[index], circleRef = refs[1 - index];
    if (circleRef.target !== "entity" || Number.isInteger(circleRef.segmentIndex)) continue;
    const circle = getPreviewCircleLike(document, circleRef);
    const point = getPreviewReferencePoint(document, pointRef);
    if (circle?.kind === "circle" && point
      && [point.x, point.y, circle.center.x, circle.center.y, circle.radius].every(Number.isFinite)
      && circle.radius > WORLD_GEOMETRY_TOLERANCE) {
      return {point, pointRef, circle, circleRef};
    }
  }
  return null;
}

function isPreviewCircleIncidenceSatisfied(document, constraint) {
  const pair = getPreviewCircleIncidencePair(document, constraint);
  return Boolean(pair && Math.abs(distanceBetweenWorldPoints(pair.point, pair.circle.center)
    - pair.circle.radius) <= WORLD_GEOMETRY_TOLERANCE);
}

function propagatePreviewCircleIncidence(original, document, fixedReferences, constraint) {
  if (isPreviewCircleIncidenceSatisfied(document, constraint)) return false;
  const pair = getPreviewCircleIncidencePair(document, constraint);
  if (!pair) return false;
  const {point, pointRef, circle, circleRef} = pair;
  const beforePoint = getPreviewReferencePoint(original, pointRef);
  const beforeCircle = getPreviewCircleLike(original, circleRef);
  let dx = point.x - circle.center.x, dy = point.y - circle.center.y;
  let length = Math.hypot(dx, dy);
  // A center hit has no radial direction; retain the original contact direction when available.
  if (length <= WORLD_GEOMETRY_TOLERANCE) {
    dx = beforePoint && beforeCircle ? beforePoint.x - beforeCircle.center.x : 0;
    dy = beforePoint && beforeCircle ? beforePoint.y - beforeCircle.center.y : 0;
    length = Math.hypot(dx, dy);
    if (!Number.isFinite(length) || length <= WORLD_GEOMETRY_TOLERANCE) {
      dx = 1; dy = 0; length = 1;
    }
  }
  const projection = {x: circle.center.x + dx / length * circle.radius,
    y: circle.center.y + dy / length * circle.radius};
  if (![projection.x, projection.y].every(Number.isFinite)) return false;
  const pointMoved = beforePoint && distanceBetweenWorldPoints(beforePoint, point) > WORLD_GEOMETRY_TOLERANCE;
  const circleMoved = beforeCircle && (beforeCircle.center.x !== circle.center.x
    || beforeCircle.center.y !== circle.center.y || beforeCircle.radius !== circle.radius);
  if ((pointMoved && !circleMoved || !canMovePreviewPoint(fixedReferences, pointRef))
    && canMovePreviewCircleLikeCenter(fixedReferences, circleRef)) {
    const center = {x: point.x - dx / length * circle.radius, y: point.y - dy / length * circle.radius};
    return [center.x, center.y].every(Number.isFinite)
      && trySetPreviewCircleLikeCenter(document, circleRef, center);
  }
  return canMovePreviewPoint(fixedReferences, pointRef) && trySetPreviewPoint(document, pointRef, projection);
}

function getPreviewLineIncidencePair(document, constraint) {
  const keys = getSketchReferenceKeys(constraint);
  if (keys.length !== 2) return null;
  const refs = keys.map(parseSketchReference);
  if (refs.some(r => !r)) return null;
  const lines = refs.map(r => r.target === "entity" ? resolveSketchLineReference({document}, sketchReferenceToKey(r)) : null);
  if (getSketchConstraintKind(constraint) === "collinear") {
    return lines.every(line => getPreviewLineDirection(line)) ? {refs, lines} : null;
  }
  if (refs[0].entityId === refs[1].entityId) return null;
  for (const index of [0, 1]) {
    const point = getPreviewReferencePoint(document, refs[index]);
    if (point && getPreviewLineDirection(lines[1 - index])) {
      return {point, pointRef: refs[index], line: lines[1 - index], lineRef: refs[1 - index]};
    }
  }
  return null;
}

function projectPreviewIncidencePoint(point, line) {
  const direction = getPreviewLineDirection(line);
  if (!direction) return null;
  const along = (point.x - line.start.x) * direction.x + (point.y - line.start.y) * direction.y;
  return {x: line.start.x + direction.x * along, y: line.start.y + direction.y * along};
}

function isPreviewPointOnLine(point, line) {
  const projection = projectPreviewIncidencePoint(point, line);
  return Boolean(projection && distanceBetweenWorldPoints(point, projection) <= WORLD_GEOMETRY_TOLERANCE);
}

function isPreviewLineIncidenceSatisfied(document, constraint) {
  const pair = getPreviewLineIncidencePair(document, constraint);
  if (!pair) return false;
  if (pair.point) return isPreviewPointOnLine(pair.point, pair.line);
  const [a, b] = pair.lines, da = getPreviewLineDirection(a), db = getPreviewLineDirection(b);
  return Math.abs(da.x * db.y - da.y * db.x) <= WORLD_GEOMETRY_TOLERANCE
    && isPreviewPointOnLine(b.start, a) && isPreviewPointOnLine(b.end, a);
}

function propagatePreviewLineIncidence(original, document, fixedReferences, constraint) {
  if (isPreviewLineIncidenceSatisfied(document, constraint)) return false;
  const pair = getPreviewLineIncidencePair(document, constraint);
  if (!pair) return false;
  const lineChanged = (reference, line) => {
    const before = resolveSketchLineReference({document: original}, sketchReferenceToKey(reference));
    return Boolean(before && (distanceBetweenWorldPoints(before.start, line.start) > WORLD_GEOMETRY_TOLERANCE
      || distanceBetweenWorldPoints(before.end, line.end) > WORLD_GEOMETRY_TOLERANCE));
  };
  if (pair.point) {
    const {point, pointRef, line, lineRef} = pair;
    const projection = projectPreviewIncidencePoint(point, line);
    const before = getPreviewReferencePoint(original, pointRef);
    const pointMoved = before && distanceBetweenWorldPoints(before, point) > WORLD_GEOMETRY_TOLERANCE;
    if ((pointMoved && !lineChanged(lineRef, line) || !canMovePreviewPoint(fixedReferences, pointRef))
      && canMovePreviewWholeLine(fixedReferences, lineRef)) {
      const delta = {x: point.x - projection.x, y: point.y - projection.y};
      return setPreviewLineReference(document, lineRef, {start: addWorldPoints(line.start, delta), end: addWorldPoints(line.end, delta)});
    }
    return canMovePreviewPoint(fixedReferences, pointRef) && trySetPreviewPoint(document, pointRef, projection);
  }
  const [a, b] = pair.lines, [first, second] = pair.refs;
  return lineChanged(second, b) && !lineChanged(first, a)
    ? alignPreviewIncidenceLine(document, fixedReferences, first, a, b) || alignPreviewIncidenceLine(document, fixedReferences, second, b, a)
    : alignPreviewIncidenceLine(document, fixedReferences, second, b, a) || alignPreviewIncidenceLine(document, fixedReferences, first, a, b);
}

function alignPreviewIncidenceLine(document, fixedReferences, moving, line, anchor) {
  if (isPreviewWholeEntityFixed(fixedReferences, moving)) return false;
  const own = getPreviewLineDirection(line), axis = getPreviewLineDirection(anchor);
  if (!own || !axis) return false;
  const sign = own.x * axis.x + own.y * axis.y < 0 ? -1 : 1;
  const dx = axis.x * own.length * sign, dy = axis.y * own.length * sign;
  const fixedStart = !canChangePreviewLineEndpoint(fixedReferences, moving, "start");
  const fixedEnd = !canChangePreviewLineEndpoint(fixedReferences, moving, "end");
  if (fixedStart && fixedEnd) return false;
  let start, end;
  if (fixedStart) {
    if (!isPreviewPointOnLine(line.start, anchor)) return false;
    start = line.start; end = {x: start.x + dx, y: start.y + dy};
  } else if (fixedEnd) {
    if (!isPreviewPointOnLine(line.end, anchor)) return false;
    end = line.end; start = {x: end.x - dx, y: end.y - dy};
  } else {
    const center = projectPreviewIncidencePoint(midpoint(line.start, line.end), anchor);
    start = {x: center.x - dx / 2, y: center.y - dy / 2};
    end = {x: center.x + dx / 2, y: center.y + dy / 2};
  }
  if (distanceBetweenWorldPoints(start, line.start) <= WORLD_GEOMETRY_TOLERANCE
    && distanceBetweenWorldPoints(end, line.end) <= WORLD_GEOMETRY_TOLERANCE) return false;
  return setPreviewLineReference(document, moving, {start, end});
}

function propagatePreviewEqualConstraint(originalDocument, previewDocument, fixedReferences, constraint) {
  const linePair = getTwoPreviewLineReferences(previewDocument, constraint);
  if (linePair) {
    const firstLength = getPreviewLineLength(linePair.firstLine);
    const secondLength = getPreviewLineLength(linePair.secondLine);
    const firstChanged = hasPreviewLineLengthChanged(originalDocument, previewDocument, linePair.firstReference);
    const secondChanged = hasPreviewLineLengthChanged(originalDocument, previewDocument, linePair.secondReference);
    if (firstChanged && !secondChanged) {
      return tryApplyPreviewLineLength(previewDocument, fixedReferences, linePair.secondReference, firstLength);
    }

    if (secondChanged && !firstChanged) {
      return tryApplyPreviewLineLength(previewDocument, fixedReferences, linePair.firstReference, secondLength);
    }

    return false;
  }

  const circlePair = getTwoPreviewCircleLikeReferences(previewDocument, constraint);
  if (!circlePair) {
    return false;
  }

  const firstChanged = hasPreviewCircleLikeRadiusChanged(originalDocument, previewDocument, circlePair.firstReference);
  const secondChanged = hasPreviewCircleLikeRadiusChanged(originalDocument, previewDocument, circlePair.secondReference);
  if (firstChanged && !secondChanged && canChangePreviewCircleLikeRadius(fixedReferences, circlePair.secondReference)) {
    return trySetPreviewCircleLikeRadius(previewDocument, circlePair.secondReference, circlePair.first.radius);
  }

  if (secondChanged && !firstChanged && canChangePreviewCircleLikeRadius(fixedReferences, circlePair.firstReference)) {
    return trySetPreviewCircleLikeRadius(previewDocument, circlePair.firstReference, circlePair.second.radius);
  }

  return false;
}

function propagatePreviewConcentricConstraint(originalDocument, previewDocument, fixedReferences, constraint) {
  const originCurve = getPreviewOriginConcentricCircle(previewDocument, constraint);
  if (originCurve) return canMovePreviewCircleLikeCenter(fixedReferences, originCurve.reference)
    && trySetPreviewCircleLikeCenter(previewDocument, originCurve.reference, { x: 0, y: 0 });
  const pair = getTwoPreviewCircleLikeReferences(previewDocument, constraint);
  if (!pair) {
    return false;
  }

  const firstChanged = hasPreviewCircleLikeCenterChanged(originalDocument, previewDocument, pair.firstReference);
  const secondChanged = hasPreviewCircleLikeCenterChanged(originalDocument, previewDocument, pair.secondReference);
  if (firstChanged && !secondChanged && canMovePreviewCircleLikeCenter(fixedReferences, pair.secondReference)) {
    return trySetPreviewCircleLikeCenter(previewDocument, pair.secondReference, pair.first.center);
  }

  if (secondChanged && !firstChanged && canMovePreviewCircleLikeCenter(fixedReferences, pair.firstReference)) {
    return trySetPreviewCircleLikeCenter(previewDocument, pair.firstReference, pair.second.center);
  }

  return false;
}

function propagatePreviewMidpointConstraint(originalDocument, previewDocument, fixedReferences, constraint) {
  if (getSketchReferenceKeys(constraint).length === 3)
    return propagatePreviewThreePointMidpoint(originalDocument, previewDocument, fixedReferences, constraint);
  const references = getPreviewPointAndLineReferences(previewDocument, constraint);
  if (!references) {
    return false;
  }

  const pointChanged = hasPreviewPointChanged(originalDocument, previewDocument, references.pointReference);
  const lineChanged = hasPreviewLineGeometryChanged(originalDocument, previewDocument, references.lineReference);
  if (lineChanged && !pointChanged && canMovePreviewPoint(fixedReferences, references.pointReference)) {
    return trySetPreviewPoint(previewDocument, references.pointReference, midpoint(references.line.start, references.line.end));
  }

  if (lineChanged && !pointChanged && isPreviewReferenceFixed(fixedReferences, references.pointReference)) {
    const before = resolveSketchLineReference({ document: originalDocument }, sketchReferenceToKey(references.lineReference));
    if (before) {
      const startChanged = distanceBetweenWorldPoints(before.start, references.line.start) > WORLD_GEOMETRY_TOLERANCE;
      const endChanged = distanceBetweenWorldPoints(before.end, references.line.end) > WORLD_GEOMETRY_TOLERANCE;
      if (startChanged !== endChanged) {
        const peer = { ...references.lineReference, target: startChanged ? "end" : "start" };
        const driver = startChanged ? references.line.start : references.line.end;
        if (canMovePreviewPoint(fixedReferences, peer) && distanceBetweenWorldPoints(driver, references.point) > WORLD_GEOMETRY_TOLERANCE) {
          return trySetPreviewPoint(previewDocument, peer, { x: 2 * references.point.x - driver.x, y: 2 * references.point.y - driver.y });
        }
      }
    }
  }

  if (pointChanged && !lineChanged && canMovePreviewWholeLine(fixedReferences, references.lineReference)) {
    const currentMidpoint = midpoint(references.line.start, references.line.end);
    return tryTranslatePreviewLineToMidpoint(previewDocument, references.lineReference, references.line, {
      x: references.point.x - currentMidpoint.x,
      y: references.point.y - currentMidpoint.y
    });
  }

  return false;
}

function getPreviewThreePointMidpoint(document, constraint) {
  const keys = getSketchReferenceKeys(constraint);
  if (keys.length !== 3) return null;
  const references = keys.map(parseSketchReference);
  if (references.some(reference => !reference)) return null;
  if (references.some(reference => {
    if (reference.entityId === "$origin")
      return reference.target !== "center" || Number.isInteger(reference.segmentIndex);
    const entity = findCanvasDocumentEntity(document, reference.entityId);
    const kind = getEntityKind(entity);
    if (Number.isInteger(reference.segmentIndex))
      return kind !== "polyline" || reference.segmentIndex < 0
        || reference.segmentIndex >= getEntityPoints(entity).length - 1
        || !["start", "end", "mid"].includes(reference.target);
    const targets = {
      line: ["start", "end", "mid"], arc: ["start", "end", "center"],
      circle: ["center"], ellipse: ["center"], polygon: ["center"],
      spline: ["start", "end"], point: ["entity", "center"]
    };
    return !targets[kind]?.includes(reference.target);
  })) return null;
  const points = references.map(reference => getPreviewReferencePoint(document, reference));
  if (points.some(point => !point || !Number.isFinite(point.x) || !Number.isFinite(point.y))) return null;
  const identities = references.map(reference => {
    const entity = findCanvasDocumentEntity(document, reference.entityId);
    if (getEntityKind(entity) === "point") return `${reference.entityId}:center`;
    const vertices = getEntityPoints(entity);
    if (getEntityKind(entity) === "polyline" && Number.isInteger(reference.segmentIndex)
      && ["start", "end"].includes(reference.target)) {
      let vertex = reference.segmentIndex + (reference.target === "end" ? 1 : 0);
      if (vertex === vertices.length - 1 && vertices[0]?.x === vertices.at(-1)?.x
        && vertices[0]?.y === vertices.at(-1)?.y) vertex = 0;
      return `${reference.entityId}:vertex:${vertex}`;
    }
    return sketchReferenceToKey(reference);
  });
  return new Set(identities).size === 3 ? { references, points } : null;
}

function propagatePreviewThreePointMidpoint(originalDocument, document, fixedReferences, constraint) {
  const triple = getPreviewThreePointMidpoint(document, constraint);
  if (!triple) return false;
  const { references, points } = triple;
  const average = midpoint(points[1], points[2]);
  if (distanceBetweenWorldPoints(points[0], average) <= WORLD_GEOMETRY_TOLERANCE) return false;
  const changed = references.map(reference => hasPreviewPointChanged(originalDocument, document, reference));
  if (changed[0] && (changed[1] || changed[2]) || !changed.some(Boolean)) return false;
  const targets = points.map(point => ({ ...point }));
  const fixed = reference => isPreviewMidpointPointFixed(document, fixedReferences, reference);
  const movable = reference => canMovePreviewPoint(fixedReferences, reference) && !fixed(reference);
  const reflect = point => ({ x: points[0].x + (points[0].x - point.x), y: points[0].y + (points[0].y - point.y) });
  if (!changed[0]) {
    if (movable(references[0])) targets[0] = average;
    else {
      if (!fixed(references[0]) || changed[1] === changed[2]) return false;
      const peer = changed[1] ? 2 : 1;
      if (!movable(references[peer])) return false;
      targets[peer] = reflect(points[changed[1] ? 1 : 2]);
    }
  } else {
    const firstFree = movable(references[1]);
    const secondFree = movable(references[2]);
    if (firstFree && secondFree) {
      const delta = subtractPoints(points[0], average);
      targets[1] = { x: points[1].x + delta.x, y: points[1].y + delta.y };
      targets[2] = { x: points[2].x + delta.x, y: points[2].y + delta.y };
    } else if (firstFree) targets[1] = reflect(points[2]);
    else if (secondFree) targets[2] = reflect(points[1]);
    else return false;
  }
  if (targets.some(point => !Number.isFinite(point.x) || !Number.isFinite(point.y))) return false;
  const candidate = cloneCanvasDocument(document);
  for (let index = 0; index < 3; index++) {
    if (distanceBetweenWorldPoints(points[index], targets[index]) <= WORLD_GEOMETRY_TOLERANCE) continue;
    if (!movable(references[index])
      || !trySetPreviewPoint(candidate, references[index], targets[index])) return false;
  }
  const resolved = getPreviewThreePointMidpoint(candidate, constraint);
  if (!resolved || resolved.points.some((point, index) =>
    distanceBetweenWorldPoints(point, targets[index]) > WORLD_GEOMETRY_TOLERANCE)) return false;
  if (getDocumentConstraints(candidate).some(item => getSketchConstraintKind(item) === "fix"
    && getSketchItemState(item) !== "suppressed"
    && !isPreviewConstraintSatisfied(originalDocument, candidate, item))) return false;
  document.entities = candidate.entities;
  return true;
}

function isPreviewMidpointPointFixed(document, fixedReferences, reference) {
  if (isPreviewReferenceFixed(fixedReferences, reference)) return true;
  const entity = findCanvasDocumentEntity(document, reference.entityId);
  if (getEntityKind(entity) === "point")
    return isPreviewReferenceFixed(fixedReferences, { ...reference, target: "center" });
  if (getEntityKind(entity) !== "polyline" || !Number.isInteger(reference.segmentIndex)
    || !["start", "end"].includes(reference.target)) return false;
  const vertices = getEntityPoints(entity);
  const vertex = reference.segmentIndex + (reference.target === "end" ? 1 : 0);
  const indices = new Set([vertex]);
  if (vertices[0]?.x === vertices.at(-1)?.x && vertices[0]?.y === vertices.at(-1)?.y
    && (vertex === 0 || vertex === vertices.length - 1)) {
    indices.add(0);
    indices.add(vertices.length - 1);
  }
  for (const index of indices) {
    if (index > 0 && isPreviewReferenceFixed(fixedReferences,
      { ...reference, segmentIndex: index - 1, target: "end" })) return true;
    if (index < vertices.length - 1 && isPreviewReferenceFixed(fixedReferences,
      { ...reference, segmentIndex: index, target: "start" })) return true;
  }
  return false;
}

function propagatePreviewTangentConstraint(originalDocument, previewDocument, fixedReferences, constraint) {
  const lineCircle = getPreviewLineAndCircleLikeReferences(previewDocument, constraint);
  if (lineCircle) {
    const lineChanged = hasPreviewLineGeometryChanged(originalDocument, previewDocument, lineCircle.lineReference);
    const circleChanged = hasPreviewCircleLikeGeometryChanged(originalDocument, previewDocument, lineCircle.circleReference);
    if (circleChanged && !lineChanged) {
      if (canMovePreviewWholeLine(fixedReferences, lineCircle.lineReference)
        && tryMovePreviewLineTangentToCircle(
          previewDocument,
          lineCircle.lineReference,
          lineCircle.line,
          lineCircle.circle.center,
          lineCircle.circle.radius)) {
        return true;
      }

      if (canChangePreviewCircleLikeRadius(fixedReferences, lineCircle.circleReference)) {
        return trySetPreviewCircleLikeRadius(
          previewDocument,
          lineCircle.circleReference,
          distancePointToPreviewLine(lineCircle.circle.center, lineCircle.line));
      }
    }

    if (lineChanged && !circleChanged) {
      if (canMovePreviewCircleLikeCenter(fixedReferences, lineCircle.circleReference)
        && tryMovePreviewCircleLikeCenterTangentToLine(
          previewDocument,
          lineCircle.circleReference,
          lineCircle.circle.center,
          lineCircle.circle.radius,
          lineCircle.line)) {
        return true;
      }

      if (canChangePreviewCircleLikeRadius(fixedReferences, lineCircle.circleReference)) {
        return trySetPreviewCircleLikeRadius(
          previewDocument,
          lineCircle.circleReference,
          distancePointToPreviewLine(lineCircle.circle.center, lineCircle.line));
      }
    }

    return false;
  }

  const pair = getTwoPreviewCircleLikeReferences(previewDocument, constraint);
  if (!pair) {
    return false;
  }

  const firstChanged = hasPreviewCircleLikeGeometryChanged(originalDocument, previewDocument, pair.firstReference);
  const secondChanged = hasPreviewCircleLikeGeometryChanged(originalDocument, previewDocument, pair.secondReference);
  if (firstChanged && !secondChanged) {
    return tryMoveOrResizePreviewCircleLikeForTangency(
      originalDocument,
      previewDocument,
      fixedReferences,
      pair.secondReference,
      pair.second.center,
      pair.second.radius,
      pair.first.center,
      pair.first.radius,
      pair.firstReference);
  }

  if (secondChanged && !firstChanged) {
    return tryMoveOrResizePreviewCircleLikeForTangency(
      originalDocument,
      previewDocument,
      fixedReferences,
      pair.firstReference,
      pair.first.center,
      pair.first.radius,
      pair.second.center,
      pair.second.radius,
      pair.secondReference);
  }

  return false;
}

function getPreviewFixedReferenceKeys(document) {
  const fixedReferences = new Set(["$origin", "$origin:center"]);
  for (const constraint of getDocumentConstraints(document)) {
    if (getSketchConstraintKind(constraint) !== "fix" || getSketchItemState(constraint) === "suppressed") {
      continue;
    }

    for (const referenceKey of getSketchReferenceKeys(constraint)) {
      const reference = parseSketchReference(referenceKey);
      if (reference) {
        fixedReferences.add(sketchReferenceToKey(reference));
      }
    }
  }

  for (const entity of getDocumentEntities(document)) {
    if (getEntityKind(entity) !== "polyline") continue;
    const points = getEntityPoints(entity);
    if (points.length < 3 || points[0].x !== points.at(-1).x || points[0].y !== points.at(-1).y) continue;
    const id = getEntityId(entity), lastIndex = points.length - 2;
    const first = `${id}|segment|0:start`, last = `${id}|segment|${lastIndex}:end`;
    if ([first, last, `${id}|segment|0`, `${id}|segment|${lastIndex}`].some(key => fixedReferences.has(key))) {
      fixedReferences.add(first); fixedReferences.add(last);
    }
  }
  const constraints = getDocumentConstraints(document);
  for (let pass = 0; pass < constraints.length; pass++) {
    const before = fixedReferences.size;
    for (const constraint of constraints) {
      const kind = getSketchConstraintKind(constraint), keys = getSketchReferenceKeys(constraint);
      if (getSketchItemState(constraint) !== "satisfied" || keys.length !== 2
        || !["coincident", "concentric"].includes(kind)) continue;
      let [first, second] = keys.map(parseSketchReference);
      if (!first || !second) continue;
      if (kind === "concentric") {
        if (![first, second].every(ref => ref.entityId === "$origin" || getPreviewCircleLike(document, ref))) continue;
        first = { ...first, target: "center" }; second = { ...second, target: "center" };
      }
      const isPoint = ref => ref.entityId !== "$origin"
        && (ref.target !== "entity" || getEntityKind(findCanvasDocumentEntity(document, ref.entityId)) === "point")
        && getPreviewReferencePoint(document, ref);
      if (isPreviewReferenceFixed(fixedReferences, first) && isPoint(second)) fixedReferences.add(sketchReferenceToKey(second));
      if (isPreviewReferenceFixed(fixedReferences, second) && isPoint(first)) fixedReferences.add(sketchReferenceToKey(first));
    }
    if (before === fixedReferences.size) break;
  }
  return fixedReferences;
}

function isPreviewReferenceFixed(fixedReferences, reference) {
  if (fixedReferences.has(sketchReferenceToKey(reference))) {
    return true;
  }

  if (reference.target !== "entity"
    && Number.isInteger(reference.segmentIndex)
    && fixedReferences.has(sketchReferenceToKey({ ...reference, target: "entity" }))) {
    return true;
  }

  return reference.target !== "entity" && fixedReferences.has(reference.entityId);
}

function isPreviewWholeEntityFixed(fixedReferences, reference) {
  return fixedReferences.has(reference.entityId)
    || (Number.isInteger(reference.segmentIndex) && fixedReferences.has(sketchReferenceToKey(reference)));
}

function canMovePreviewPoint(fixedReferences, reference) {
  return reference.target !== "mid" && !isPreviewReferenceFixed(fixedReferences, reference);
}

function canMovePreviewWholeLine(fixedReferences, reference) {
  return !isPreviewWholeEntityFixed(fixedReferences, reference)
    && !isPreviewReferenceFixed(fixedReferences, { ...reference, target: "start" })
    && !isPreviewReferenceFixed(fixedReferences, { ...reference, target: "end" });
}

function canChangePreviewLineEndpoint(fixedReferences, reference, endpoint) {
  return !isPreviewWholeEntityFixed(fixedReferences, reference)
    && !isPreviewReferenceFixed(fixedReferences, { ...reference, target: endpoint });
}

function canMovePreviewCircleLikeCenter(fixedReferences, reference) {
  return !isPreviewWholeEntityFixed(fixedReferences, reference)
    && !isPreviewReferenceFixed(fixedReferences, { ...reference, target: "center" });
}

function canChangePreviewCircleLikeRadius(fixedReferences, reference) {
  return !isPreviewWholeEntityFixed(fixedReferences, reference);
}

function canMovePreviewPolylineVertex(fixedReferences, entityId, vertexIndex, vertexCount) {
  const entityReference = { entityId, target: "entity" };
  if (isPreviewWholeEntityFixed(fixedReferences, entityReference)) {
    return false;
  }

  if (vertexIndex > 0
    && !canChangePreviewLineEndpoint(
      fixedReferences,
      { entityId, segmentIndex: vertexIndex - 1, target: "entity" },
      "end")) {
    return false;
  }

  return vertexIndex >= vertexCount - 1
    || canChangePreviewLineEndpoint(
      fixedReferences,
      { entityId, segmentIndex: vertexIndex, target: "entity" },
      "start");
}

function getPreviewLineReferenceForPoint(reference) {
  return reference && (reference.target === "start" || reference.target === "end")
    ? { entityId: reference.entityId, segmentIndex: reference.segmentIndex, target: "entity" }
    : null;
}

function getPreviewOppositeEndpointReference(lineReference, changedReference, outReference) {
  if (!changedReference
    || !previewReferencesEqual(getPreviewLineReferenceForPoint(changedReference), lineReference)
    || (changedReference.target !== "start" && changedReference.target !== "end")) {
    outReference.value = null;
    return false;
  }

  outReference.value = {
    entityId: lineReference.entityId,
    segmentIndex: lineReference.segmentIndex,
    target: changedReference.target === "start" ? "end" : "start"
  };
  return true;
}

function previewReferencesEqual(first, second) {
  return Boolean(first && second && StringComparer(sketchReferenceToKey(first), sketchReferenceToKey(second)));
}

function arePreviewLineAxesAlreadyConstrained(constraints, firstReference, secondReference, perpendicular) {
  const firstAxis = getPreviewAxisConstraintKind(constraints, firstReference);
  const secondAxis = getPreviewAxisConstraintKind(constraints, secondReference);
  if (!firstAxis || !secondAxis) {
    return false;
  }

  return perpendicular
    ? firstAxis !== secondAxis
    : firstAxis === secondAxis;
}

function getPreviewAxisConstraintKind(constraints, lineReference) {
  for (const constraint of constraints) {
    const kind = getSketchConstraintKind(constraint);
    const referenceKeys = getSketchReferenceKeys(constraint);
    if ((kind !== "horizontal" && kind !== "vertical") || referenceKeys.length !== 1) {
      continue;
    }

    const reference = parseSketchReference(referenceKeys[0]);
    if (previewReferencesEqual(reference, lineReference)) {
      return kind;
    }
  }

  return null;
}

function getPreviewLineLength(line) {
  return line ? distanceBetweenWorldPoints(line.start, line.end) : Number.NaN;
}

function getPreviewLineDirection(line) {
  const length = getPreviewLineLength(line);
  return Number.isFinite(length) && length > WORLD_GEOMETRY_TOLERANCE
    ? {
      x: (line.end.x - line.start.x) / length,
      y: (line.end.y - line.start.y) / length,
      length
    }
    : null;
}

function getPreviewLineAngleDegrees(line) {
  return radiansToDegrees(Math.atan2(line.end.y - line.start.y, line.end.x - line.start.x));
}

function getClosestPreviewLineRelationAngle(referenceAngleDegrees, currentDrivenAngleDegrees, perpendicular) {
  const firstCandidate = perpendicular ? referenceAngleDegrees + 90 : referenceAngleDegrees;
  const secondCandidate = perpendicular ? referenceAngleDegrees - 90 : referenceAngleDegrees + 180;
  const firstDelta = Math.abs(normalizeSignedDegrees(firstCandidate - currentDrivenAngleDegrees));
  const secondDelta = Math.abs(normalizeSignedDegrees(secondCandidate - currentDrivenAngleDegrees));
  return secondDelta < firstDelta ? secondCandidate : firstCandidate;
}

function normalizeSignedDegrees(value) {
  let normalized = ((value % 360) + 360) % 360;
  if (normalized > 180) {
    normalized -= 360;
  }

  return normalized;
}

function hasPreviewPointChanged(originalDocument, previewDocument, reference) {
  const before = getPreviewReferencePoint(originalDocument, reference);
  const after = getPreviewReferencePoint(previewDocument, reference);
  return Boolean(before && after && distanceBetweenWorldPoints(before, after) > WORLD_GEOMETRY_TOLERANCE);
}

function hasPreviewLineGeometryChanged(originalDocument, previewDocument, reference) {
  const before = resolveSketchLineReference({ document: originalDocument }, sketchReferenceToKey(reference));
  const after = resolveSketchLineReference({ document: previewDocument }, sketchReferenceToKey(reference));
  return Boolean(before && after
    && (distanceBetweenWorldPoints(before.start, after.start) > WORLD_GEOMETRY_TOLERANCE
      || distanceBetweenWorldPoints(before.end, after.end) > WORLD_GEOMETRY_TOLERANCE));
}

function hasPreviewLineLengthChanged(originalDocument, previewDocument, reference) {
  const before = resolveSketchLineReference({ document: originalDocument }, sketchReferenceToKey(reference));
  const after = resolveSketchLineReference({ document: previewDocument }, sketchReferenceToKey(reference));
  return Boolean(before && after && Math.abs(getPreviewLineLength(before) - getPreviewLineLength(after)) > WORLD_GEOMETRY_TOLERANCE);
}

function hasPreviewCircleLikeGeometryChanged(originalDocument, previewDocument, reference) {
  return hasPreviewCircleLikeCenterChanged(originalDocument, previewDocument, reference)
    || hasPreviewCircleLikeRadiusChanged(originalDocument, previewDocument, reference);
}

function hasPreviewCircleLikeCenterChanged(originalDocument, previewDocument, reference) {
  const before = getPreviewCircleLike(originalDocument, reference);
  const after = getPreviewCircleLike(previewDocument, reference);
  return Boolean(before && after && distanceBetweenWorldPoints(before.center, after.center) > WORLD_GEOMETRY_TOLERANCE);
}

function hasPreviewCircleLikeRadiusChanged(originalDocument, previewDocument, reference) {
  const before = getPreviewCircleLike(originalDocument, reference);
  const after = getPreviewCircleLike(previewDocument, reference);
  return Boolean(before && after && Math.abs(before.radius - after.radius) > WORLD_GEOMETRY_TOLERANCE);
}

function getPreviewLineNormal(line) {
  const direction = getPreviewLineDirection(line);
  return direction ? { x: -direction.y, y: direction.x } : null;
}

function signedPointLineDistance(point, line, normal) {
  return ((point.x - line.start.x) * normal.x) + ((point.y - line.start.y) * normal.y);
}

function distancePointToPreviewLine(point, line) {
  const deltaX = line.end.x - line.start.x;
  const deltaY = line.end.y - line.start.y;
  const denominator = Math.hypot(deltaX, deltaY);
  if (denominator <= WORLD_GEOMETRY_TOLERANCE) {
    return distanceBetweenWorldPoints(point, line.start);
  }

  return Math.abs(
    (deltaY * point.x)
    - (deltaX * point.y)
    + (line.end.x * line.start.y)
    - (line.end.y * line.start.x)) / denominator;
}

function unitVector(start, end) {
  const length = distanceBetweenWorldPoints(start, end);
  return length <= WORLD_GEOMETRY_TOLERANCE
    ? { x: 1, y: 0 }
    : {
      x: (end.x - start.x) / length,
      y: (end.y - start.y) / length
    };
}

function tryMovePreviewLineTangentToCircle(document, lineReference, line, center, radius) {
  const normal = getPreviewLineNormal(line);
  if (!normal) {
    return false;
  }

  const signedDistance = signedPointLineDistance(center, line, normal);
  const sign = signedDistance < 0 ? -1 : 1;
  const targetSignedDistance = sign * Math.abs(radius);
  const offset = signedDistance - targetSignedDistance;
  if (Math.abs(offset) <= WORLD_GEOMETRY_TOLERANCE) {
    return false;
  }

  return setPreviewLineReference(document, lineReference, {
    start: {
      x: line.start.x + normal.x * offset,
      y: line.start.y + normal.y * offset
    },
    end: {
      x: line.end.x + normal.x * offset,
      y: line.end.y + normal.y * offset
    }
  });
}

function tryMovePreviewCircleLikeCenterTangentToLine(document, circleReference, center, radius, line) {
  const normal = getPreviewLineNormal(line);
  if (!normal) {
    return false;
  }

  const signedDistance = signedPointLineDistance(center, line, normal);
  const sign = signedDistance < 0 ? -1 : 1;
  const targetSignedDistance = sign * Math.abs(radius);
  const offset = targetSignedDistance - signedDistance;
  if (Math.abs(offset) <= WORLD_GEOMETRY_TOLERANCE) {
    return false;
  }

  return trySetPreviewCircleLikeCenter(document, circleReference, {
    x: center.x + normal.x * offset,
    y: center.y + normal.y * offset
  });
}

function tryMoveOrResizePreviewCircleLikeForTangency(
  originalDocument,
  document,
  fixedReferences,
  movingReference,
  movingCenter,
  movingRadius,
  anchorCenter,
  anchorRadius,
  anchorReference) {
  const original = getPreviewCircleLike(originalDocument, movingReference);
  const originalAnchor = getPreviewCircleLike(originalDocument, anchorReference);
  if (!original || !originalAnchor) return false;
  const centerDistance = distanceBetweenWorldPoints(anchorCenter, movingCenter);
  const externalDistance = Math.abs(anchorRadius) + Math.abs(movingRadius);
  const internalDistance = Math.abs(Math.abs(anchorRadius) - Math.abs(movingRadius));
  const oldDistance = distanceBetweenWorldPoints(original.center, originalAnchor.center);
  const useInternal = Math.abs(oldDistance - Math.abs(original.radius - originalAnchor.radius))
    < Math.abs(oldDistance - (original.radius + originalAnchor.radius));
  const targetDistance = useInternal ? internalDistance : externalDistance;
  if (canMovePreviewCircleLikeCenter(fixedReferences, movingReference) && targetDistance > WORLD_GEOMETRY_TOLERANCE) {
    const unit = unitVector(anchorCenter, movingCenter);
    return trySetPreviewCircleLikeCenter(document, movingReference, {
      x: anchorCenter.x + unit.x * targetDistance,
      y: anchorCenter.y + unit.y * targetDistance
    });
  }

  if (!canChangePreviewCircleLikeRadius(fixedReferences, movingReference)) {
    return false;
  }

  const nextRadius = useInternal
    ? (original.radius > originalAnchor.radius ? centerDistance + Math.abs(anchorRadius) : Math.abs(anchorRadius) - centerDistance)
    : centerDistance - Math.abs(anchorRadius);
  return nextRadius > WORLD_GEOMETRY_TOLERANCE
    && trySetPreviewCircleLikeRadius(document, movingReference, nextRadius);
}

function getChangedPreviewPointReferences(originalDocument, previewDocument) {
  const changed = [];
  const midpointReferences = getDocumentConstraints(previewDocument)
    .flatMap(getSketchReferenceKeys).map(parseSketchReference).filter(reference => reference?.target === "mid");
  const references = new Map([...enumeratePreviewPointReferences(originalDocument), ...midpointReferences]
    .map(reference => [sketchReferenceToKey(reference), reference]));
  for (const reference of references.values()) {
    const before = getPreviewReferencePoint(originalDocument, reference);
    const after = getPreviewReferencePoint(previewDocument, reference);
    if (before && after && distanceBetweenWorldPoints(before, after) > WORLD_GEOMETRY_TOLERANCE) {
      changed.push(reference);
    }
  }

  return changed;
}

function enumeratePreviewPointReferences(document) {
  const references = [];
  for (const entity of getDocumentEntities(document)) {
    const entityId = getEntityId(entity);
    if (!entityId) {
      continue;
    }

    switch (getEntityKind(entity)) {
      case "spline":
      case "line":
        references.push({ entityId, target: "start" }, { entityId, target: "end" });
        break;
      case "polyline": {
        const points = getEntityPoints(entity);
        for (let index = 0; index < points.length - 1; index += 1) {
          references.push(
            { entityId, segmentIndex: index, target: "start" },
            { entityId, segmentIndex: index, target: "end" });
        }

        break;
      }
      case "circle":
      case "polygon":
      case "ellipse":
        references.push({ entityId, target: "center" });
        break;
      case "arc":
        references.push(
          { entityId, target: "start" },
          { entityId, target: "end" },
          { entityId, target: "center" });
        break;
      case "point":
        references.push({ entityId, target: "entity" });
        break;
    }
  }

  return references;
}

function getTwoPreviewPointReferences(constraint) {
  const referenceKeys = getSketchReferenceKeys(constraint);
  if (referenceKeys.length < 2) {
    return null;
  }

  const first = parseSketchReference(referenceKeys[0]);
  const second = parseSketchReference(referenceKeys[1]);
  return first && second ? { first, second } : null;
}

function getTwoPreviewLineReferences(document, constraint) {
  const referenceKeys = getSketchReferenceKeys(constraint);
  if (referenceKeys.length < 2) {
    return null;
  }

  const firstReference = parseSketchReference(referenceKeys[0]);
  const secondReference = parseSketchReference(referenceKeys[1]);
  const state = { document };
  const firstLine = firstReference ? resolveSketchLineReference(state, sketchReferenceToKey(firstReference)) : null;
  const secondLine = secondReference ? resolveSketchLineReference(state, sketchReferenceToKey(secondReference)) : null;
  return firstReference && secondReference && firstLine && secondLine
    ? { firstReference, firstLine, secondReference, secondLine }
    : null;
}

function getPreviewPointAndLineReferences(document, constraint) {
  const pair = getTwoPreviewPointReferences(constraint);
  if (!pair) {
    return null;
  }

  const firstPoint = getPreviewReferencePoint(document, pair.first);
  const secondPoint = getPreviewReferencePoint(document, pair.second);
  const firstLine = resolveSketchLineReference({ document }, sketchReferenceToKey(pair.first));
  const secondLine = resolveSketchLineReference({ document }, sketchReferenceToKey(pair.second));
  if (firstLine && secondPoint) {
    return {
      pointReference: pair.second,
      point: secondPoint,
      lineReference: pair.first,
      line: firstLine
    };
  }

  if (firstPoint && secondLine) {
    return {
      pointReference: pair.first,
      point: firstPoint,
      lineReference: pair.second,
      line: secondLine
    };
  }

  return null;
}

function getTwoPreviewCircleLikeReferences(document, constraint) {
  const referenceKeys = getSketchReferenceKeys(constraint);
  if (referenceKeys.length < 2) {
    return null;
  }

  const firstReference = parseSketchReference(referenceKeys[0]);
  const secondReference = parseSketchReference(referenceKeys[1]);
  const first = firstReference ? getPreviewCircleLike(document, firstReference) : null;
  const second = secondReference ? getPreviewCircleLike(document, secondReference) : null;
  return firstReference && secondReference && first && second
    ? { firstReference, first, secondReference, second }
    : null;
}

function getPreviewOriginConcentricCircle(document, constraint) {
  const keys = getSketchReferenceKeys(constraint);
  if (keys.length !== 2 || !keys.includes("$origin:center")) return null;
  const reference = parseSketchReference(keys.find(key => key !== "$origin:center"));
  const circle = reference && getPreviewCircleLike(document, reference);
  return circle ? { reference, circle } : null;
}

function getPreviewLineAndCircleLikeReferences(document, constraint) {
  const referenceKeys = getSketchReferenceKeys(constraint);
  if (referenceKeys.length < 2) {
    return null;
  }

  const firstReference = parseSketchReference(referenceKeys[0]);
  const secondReference = parseSketchReference(referenceKeys[1]);
  if (!firstReference || !secondReference) {
    return null;
  }

  const state = { document };
  const firstLine = resolveSketchLineReference(state, sketchReferenceToKey(firstReference));
  const secondLine = resolveSketchLineReference(state, sketchReferenceToKey(secondReference));
  const firstCircle = getPreviewCircleLike(document, firstReference);
  const secondCircle = getPreviewCircleLike(document, secondReference);
  if (firstLine && secondCircle) {
    return {
      lineReference: firstReference,
      line: firstLine,
      circleReference: secondReference,
      circle: secondCircle
    };
  }

  if (firstCircle && secondLine) {
    return {
      lineReference: secondReference,
      line: secondLine,
      circleReference: firstReference,
      circle: firstCircle
    };
  }

  return null;
}

function getPreviewCircleLike(document, reference) {
  if (reference.target !== "entity" && reference.target !== "center") {
    return null;
  }

  const entity = findCanvasDocumentEntity(document, reference.entityId);
  const kind = getEntityKind(entity);
  if (kind !== "circle" && kind !== "arc" && kind !== "polygon") {
    return null;
  }

  const center = getEntityCenter(entity);
  const radius = getEntityRadius(entity);
  return center && isFinitePositive(radius)
    ? { entity, kind, center, radius }
    : null;
}

function getPreviewReferencePoint(document, reference) {
  if (reference.entityId === "$origin" && reference.target === "center" && !Number.isInteger(reference.segmentIndex)) return { x: 0, y: 0 };
  const entity = findCanvasDocumentEntity(document, reference.entityId);
  if (!entity) {
    return null;
  }

  const kind = getEntityKind(entity);
  if (reference.target === "mid") {
    const points = getEntityPoints(entity);
    const index = kind === "line" && !Number.isInteger(reference.segmentIndex) ? 0
      : kind === "polyline" ? reference.segmentIndex : null;
    return Number.isInteger(index) && index >= 0 && index < points.length - 1
      ? midpoint(points[index], points[index + 1]) : null;
  }
  if (kind === "spline" && Number.isInteger(reference.segmentIndex)) return null;
  if (kind === "spline" && !Number.isInteger(reference.segmentIndex)
    && (reference.target === "start" || reference.target === "end")) {
    const fit = getEntityFitPoints(entity);
    const points = fit.length >= 2 ? fit : sampleControlSpline(getEntityControlPoints(entity),
      readProperty(entity, "splineDegree", "SplineDegree"),
      readProperty(entity, "splineKnots", "SplineKnots"),
      readProperty(entity, "splineWeights", "SplineWeights"));
    return points?.[reference.target === "start" ? 0 : points.length - 1] || null;
  }
  if (Number.isInteger(reference.segmentIndex)) {
    const points = getEntityPoints(entity);
    if (reference.segmentIndex < 0 || reference.segmentIndex >= points.length - 1) {
      return null;
    }

    if (reference.target === "start") {
      return points[reference.segmentIndex] || null;
    }

    if (reference.target === "end") {
      return points[reference.segmentIndex + 1] || null;
    }

    return null;
  }

  if (kind === "line") {
    const points = getEntityPoints(entity);
    if (reference.target === "start") {
      return points[0] || null;
    }

    if (reference.target === "end") {
      return points[1] || null;
    }

    return null;
  }

  if (kind === "arc") {
    const center = getEntityCenter(entity);
    const radius = getEntityRadius(entity);
    if (reference.target === "center") {
      return center;
    }

    if (!center || !isFinitePositive(radius)) {
      return null;
    }

    if (reference.target === "start") {
      return pointOnCircle(center, radius, getEntityStartAngle(entity));
    }

    if (reference.target === "end") {
      return pointOnCircle(center, radius, getEntityEndAngle(entity));
    }
  }

  if ((kind === "circle" || kind === "polygon" || kind === "ellipse") && reference.target === "center") {
    return getEntityCenter(entity);
  }

  return kind === "point" && (reference.target === "entity" || reference.target === "center")
    ? getPointEntityLocation(entity)
    : null;
}

function setPreviewPolylineVertex(entity, index, point) {
  const points = getEntityPoints(entity);
  if (!Number.isInteger(index) || index < 0 || index >= points.length) return false;
  const closed = points.length > 2 && points[0].x === points.at(-1).x && points[0].y === points.at(-1).y;
  points[index] = copyPoint(point);
  if (closed && index === 0) points[points.length - 1] = copyPoint(point);
  else if (closed && index === points.length - 1) points[0] = copyPoint(point);
  entity.points = points;
  return true;
}

function setPreviewReferencePoint(document, reference, point) {
  if (reference.entityId === "$origin") return false;
  const entity = findCanvasDocumentEntity(document, reference.entityId);
  if (!entity || !point) {
    return false;
  }
  if (getEntityKind(entity) === "spline" && Number.isInteger(reference.segmentIndex)) return false;

  if (Number.isInteger(reference.segmentIndex)) {
    const points = getEntityPoints(entity);
    if (reference.segmentIndex < 0 || reference.segmentIndex >= points.length - 1) {
      return false;
    }

    if (reference.target === "start") {
      return setPreviewPolylineVertex(entity, reference.segmentIndex, point);
    } else if (reference.target === "end") {
      return setPreviewPolylineVertex(entity, reference.segmentIndex + 1, point);
    } else {
      return false;
    }
  }

  const kind = getEntityKind(entity);
  if (kind === "spline" && (reference.target === "start" || reference.target === "end")) {
    return setPreviewSplineEndpoint(entity, reference.target === "start", point);
  }
  if (kind === "line") {
    const points = getEntityPoints(entity);
    if (points.length < 2) {
      return false;
    }

    if (reference.target === "start") {
      entity.points = [copyPoint(point), points[1]];
      return true;
    }

    if (reference.target === "end") {
      entity.points = [points[0], copyPoint(point)];
      return true;
    }
  }

  if (kind === "arc") {
    if (reference.target === "center") {
      entity.center = copyPoint(point);
      return true;
    }

    if (reference.target === "start" || reference.target === "end") {
      const center = getEntityCenter(entity);
      if (!center) {
        return false;
      }

      const radius = distanceBetweenWorldPoints(center, point);
      if (radius <= WORLD_GEOMETRY_TOLERANCE) {
        return false;
      }

      entity.radius = radius;
      const angle = radiansToDegrees(Math.atan2(point.y - center.y, point.x - center.x));
      if (reference.target === "start") {
        entity.startAngleDegrees = angle;
      } else {
        entity.endAngleDegrees = angle;
      }

      return true;
    }
  }

  if ((kind === "circle" || kind === "polygon" || kind === "ellipse") && reference.target === "center") {
    entity.center = copyPoint(point);
    return true;
  }

  if (kind === "point" && (reference.target === "entity" || reference.target === "center")) {
    entity.points = [copyPoint(point)];
    return true;
  }

  return false;
}

function trySetPreviewPoint(document, reference, point) {
  const before = getPreviewReferencePoint(document, reference);
  return Boolean(before)
    && distanceBetweenWorldPoints(before, point) > WORLD_GEOMETRY_TOLERANCE
    && setPreviewReferencePoint(document, reference, point);
}

function setPreviewLineReference(document, reference, line) {
  const entity = findCanvasDocumentEntity(document, reference.entityId);
  if (!entity || !line) {
    return false;
  }

  if (Number.isInteger(reference.segmentIndex)) {
    const points = getEntityPoints(entity);
    if (reference.segmentIndex < 0 || reference.segmentIndex >= points.length - 1) {
      return false;
    }

    return setPreviewPolylineVertex(entity, reference.segmentIndex, line.start)
      && setPreviewPolylineVertex(entity, reference.segmentIndex + 1, line.end);
  }

  if (getEntityKind(entity) !== "line") {
    return false;
  }

  entity.points = [copyPoint(line.start), copyPoint(line.end)];
  return true;
}

function tryApplyPreviewLineLength(document, fixedReferences, reference, length) {
  const line = resolveSketchLineReference({ document }, sketchReferenceToKey(reference));
  const direction = getPreviewLineDirection(line);
  if (!line || !direction || !Number.isFinite(length) || length <= WORLD_GEOMETRY_TOLERANCE) {
    return false;
  }

  if (canChangePreviewLineEndpoint(fixedReferences, reference, "end")) {
    return setPreviewLineReference(document, reference, {
      start: line.start,
      end: {
        x: line.start.x + direction.x * length,
        y: line.start.y + direction.y * length
      }
    });
  }

  if (canChangePreviewLineEndpoint(fixedReferences, reference, "start")) {
    return setPreviewLineReference(document, reference, {
      start: {
        x: line.end.x - direction.x * length,
        y: line.end.y - direction.y * length
      },
      end: line.end
    });
  }

  return false;
}

function tryTranslatePreviewLineToMidpoint(document, reference, line, delta) {
  if (!delta || Math.hypot(delta.x, delta.y) <= WORLD_GEOMETRY_TOLERANCE) {
    return false;
  }

  return setPreviewLineReference(document, reference, {
    start: addWorldPoints(line.start, delta),
    end: addWorldPoints(line.end, delta)
  });
}

function trySetPreviewCircleLikeCenter(document, reference, center) {
  const entity = findCanvasDocumentEntity(document, reference.entityId);
  const circleLike = getPreviewCircleLike(document, reference);
  if (!entity || !circleLike || distanceBetweenWorldPoints(circleLike.center, center) <= WORLD_GEOMETRY_TOLERANCE) {
    return false;
  }

  entity.center = copyPoint(center);
  return true;
}

function trySetPreviewCircleLikeRadius(document, reference, radius) {
  if (reference.target !== "entity" || !Number.isFinite(radius) || Math.abs(radius) <= WORLD_GEOMETRY_TOLERANCE) {
    return false;
  }

  const entity = findCanvasDocumentEntity(document, reference.entityId);
  const circleLike = getPreviewCircleLike(document, reference);
  if (!entity || !circleLike || Math.abs(circleLike.radius - Math.abs(radius)) <= WORLD_GEOMETRY_TOLERANCE) {
    return false;
  }

  entity.radius = Math.abs(radius);
  if (circleLike.kind === "polygon") {
    const sideCount = Number(readProperty(entity, "sideCount", "SideCount"));
    const rotationAngle = Number(readProperty(entity, "rotationAngleDegrees", "RotationAngleDegrees")) || 0;
    if (Number.isInteger(sideCount) && sideCount >= 3) {
      entity.points = getPolygonWorldPoints(
        circleLike.center,
        pointOnCircle(circleLike.center, Math.abs(radius), rotationAngle),
        false,
        sideCount);
    }
  }

  return true;
}

function sketchReferenceToKey(reference) {
  const baseKey = Number.isInteger(reference.segmentIndex)
    ? `${reference.entityId}${SEGMENT_KEY_SEPARATOR}${reference.segmentIndex}`
    : reference.entityId;
  return reference.target === "entity"
    ? baseKey
    : `${baseKey}:${reference.target}`;
}

function canApplyPreviewDrag(document, selectionKey) {
  const fixedReferences = getPreviewFixedReferenceKeys(document);
  const segmentReference = parseSegmentSelectionKey(selectionKey);
  if (segmentReference) {
    return canMovePreviewWholeLine(
      fixedReferences,
      { entityId: segmentReference.entityId, segmentIndex: segmentReference.segmentIndex, target: "entity" });
  }

  const pointReference = parsePointSelectionKey(selectionKey);
  if (pointReference) {
    const entity = findCanvasDocumentEntity(document, pointReference.entityId);
    const kind = getEntityKind(entity);
    const label = String(pointReference.label || "").split("|")[0].toLowerCase();
    const entityReference = { entityId: pointReference.entityId, target: "entity" };
    if (kind === "line") {
      if (label === "start" || label === "end") {
        return canChangePreviewLineEndpoint(fixedReferences, entityReference, label);
      }

      return label === "mid" && canMovePreviewWholeLine(fixedReferences, entityReference);
    }

    if (kind === "polyline") {
      const segmentIndex = parseIndexedPointLabel(label, "mid-");
      if (segmentIndex !== null) {
        return canMovePreviewWholeLine(
          fixedReferences,
          { entityId: pointReference.entityId, segmentIndex, target: "entity" });
      }

      const vertexIndex = parseIndexedPointLabel(label, "vertex-");
      const points = getEntityPoints(entity);
      return vertexIndex !== null
        && canMovePreviewPolylineVertex(fixedReferences, pointReference.entityId, vertexIndex, points.length);
    }

    if (kind === "circle" || kind === "arc") {
      return label === "center"
        ? canMovePreviewCircleLikeCenter(fixedReferences, entityReference)
        : canChangePreviewCircleLikeRadius(fixedReferences, entityReference);
    }

    if (kind === "ellipse") {
      return label === "center"
        ? canMovePreviewCircleLikeCenter(fixedReferences, entityReference)
        : canChangePreviewCircleLikeRadius(fixedReferences, entityReference);
    }

    if (kind === "polygon") {
      return (label === "center" || label.startsWith("mid-"))
        && canMovePreviewCircleLikeCenter(fixedReferences, entityReference);
    }

    if (kind === "spline") {
      return !isPreviewWholeEntityFixed(fixedReferences, entityReference);
    }

    if (kind === "point") {
      return canMovePreviewPoint(fixedReferences, entityReference);
    }
  }

  const entity = findCanvasDocumentEntity(document, selectionKey);
  const kind = getEntityKind(entity);
  const entityReference = { entityId: selectionKey, target: "entity" };
  switch (kind) {
    case "line":
      return canMovePreviewWholeLine(fixedReferences, entityReference);
    case "polyline":
    case "spline":
      return !isPreviewWholeEntityFixed(fixedReferences, entityReference);
    case "circle":
    case "arc":
      return canChangePreviewCircleLikeRadius(fixedReferences, entityReference);
    case "ellipse":
    case "polygon":
      return canMovePreviewCircleLikeCenter(fixedReferences, entityReference);
    case "point":
      return canMovePreviewPoint(fixedReferences, entityReference);
    default:
      return true;
  }
}

function applyGeometryDragPreviewMutation(document, selectionKey, delta, dragEnd, constrainToCurrentVector = false) {
  if (!canApplyPreviewDrag(document, selectionKey)) {
    return false;
  }

  const segmentReference = parseSegmentSelectionKey(selectionKey);
  if (segmentReference) {
    return translatePreviewPolylineSegment(document, segmentReference.entityId, segmentReference.segmentIndex, delta);
  }

  const pointReference = parsePointSelectionKey(selectionKey);
  if (pointReference) {
    const entity = findCanvasDocumentEntity(document, pointReference.entityId);
    return entity
      ? applyPreviewPointDrag(document, entity, pointReference.label, delta, dragEnd, constrainToCurrentVector)
      : false;
  }

  const entity = findCanvasDocumentEntity(document, selectionKey);
  return entity ? applyPreviewEntityDrag(document, entity, delta, dragEnd) : false;
}

function applyPreviewPointDrag(document, entity, label, delta, dragEnd, constrainToCurrentVector = false) {
  const normalizedLabel = String(label || "").split("|")[0].toLowerCase();
  const kind = getEntityKind(entity);
  if (kind === "line") {
    const points = getEntityPoints(entity);
    if (points.length < 2) {
      return false;
    }

    if (normalizedLabel === "start") {
      entity.points = [
        constrainToCurrentVector ? projectWorldPointToLine(dragEnd, points[0], points[1]) : addWorldPoints(points[0], delta),
        points[1]
      ];
      return true;
    }

    if (normalizedLabel === "end") {
      entity.points = [
        points[0],
        constrainToCurrentVector ? projectWorldPointToLine(dragEnd, points[0], points[1]) : addWorldPoints(points[1], delta)
      ];
      return true;
    }

    if (normalizedLabel === "mid") {
      entity.points = points.map(point => addWorldPoints(point, delta));
      return true;
    }

    return false;
  }

  if (kind === "polyline") {
    const vertexIndex = parseIndexedPointLabel(normalizedLabel, "vertex-");
    if (vertexIndex !== null) {
      const points = getEntityPoints(entity);
      if (vertexIndex < 0 || vertexIndex >= points.length) {
        return false;
      }

      return setPreviewPolylineVertex(entity, vertexIndex, addWorldPoints(points[vertexIndex], delta));
    }

    const segmentIndex = parseIndexedPointLabel(normalizedLabel, "mid-");
    return segmentIndex !== null
      ? translatePreviewPolylineSegment(document, getEntityId(entity), segmentIndex, delta)
      : false;
  }

  if (kind === "point") {
    const point = getPointEntityLocation(entity);
    if (!point) {
      return false;
    }

    entity.points = [addWorldPoints(point, delta)];
    return true;
  }

  if (kind === "circle" || kind === "arc") {
    const center = getEntityCenter(entity);
    if (!center) {
      return false;
    }

    if (normalizedLabel === "center") {
      entity.center = addWorldPoints(center, delta);
      return true;
    }

    if (kind === "arc" && (normalizedLabel === "start" || normalizedLabel === "end")) {
      const directionLength = distanceBetweenWorldPoints(center, dragEnd);
      if (!Number.isFinite(directionLength) || directionLength <= WORLD_GEOMETRY_TOLERANCE) {
        return false;
      }

      const radius = constrainToCurrentVector
        ? getEntityRadius(entity)
        : directionLength;
      if (radius <= WORLD_GEOMETRY_TOLERANCE) {
        return false;
      }

      const angle = radiansToDegrees(Math.atan2(dragEnd.y - center.y, dragEnd.x - center.x));
      entity.radius = radius;
      if (normalizedLabel === "start") {
        entity.startAngleDegrees = angle;
      } else {
        entity.endAngleDegrees = angle;
      }

      return true;
    }

    const radius = distanceBetweenWorldPoints(center, dragEnd);
    if (radius <= WORLD_GEOMETRY_TOLERANCE) {
      return false;
    }

    entity.radius = radius;
    return true;
  }

  if (kind === "ellipse") {
    return applyPreviewEllipsePointDrag(entity, normalizedLabel, delta, dragEnd);
  }

  if (kind === "spline") {
    return applyPreviewSplinePointDrag(entity, normalizedLabel, delta, dragEnd);
  }

  if (kind === "polygon" && (normalizedLabel === "center" || normalizedLabel.startsWith("mid-"))) {
    return translatePreviewPolygon(entity, delta);
  }

  return false;
}

function applyPreviewEllipsePointDrag(entity, normalizedLabel, delta, dragEnd) {
  const center = getEntityCenter(entity);
  const ellipse = getEllipseFromEntity(entity);
  if (!center || !ellipse) {
    return false;
  }

  if (normalizedLabel === "center") {
    entity.center = addWorldPoints(center, delta);
    return true;
  }

  if (normalizedLabel === "start"
    || normalizedLabel === "end"
    || normalizedLabel === "quadrant-0") {
    return setPreviewEllipseMajorAxis(entity, subtractPoints(dragEnd, center), ellipse.majorLength * ellipse.minorRadiusRatio);
  }

  if (normalizedLabel === "quadrant-180") {
    return setPreviewEllipseMajorAxis(entity, subtractPoints(center, dragEnd), ellipse.majorLength * ellipse.minorRadiusRatio);
  }

  if (normalizedLabel === "quadrant-90" || normalizedLabel === "quadrant-270") {
    const minorLength = Math.abs(dotPoints(subtractPoints(dragEnd, center), ellipse.minorUnit));
    if (minorLength <= WORLD_GEOMETRY_TOLERANCE || ellipse.majorLength <= WORLD_GEOMETRY_TOLERANCE) {
      return false;
    }

    entity.minorRadiusRatio = minorLength / ellipse.majorLength;
    return true;
  }

  return false;
}

function setPreviewEllipseMajorAxis(entity, majorAxisEndPoint, minorLength) {
  const majorLength = Math.hypot(majorAxisEndPoint.x, majorAxisEndPoint.y);
  const minorRadiusRatio = minorLength / majorLength;
  if (!Number.isFinite(majorLength) || majorLength <= WORLD_GEOMETRY_TOLERANCE
    || !Number.isFinite(minorRadiusRatio) || minorRadiusRatio <= WORLD_GEOMETRY_TOLERANCE) {
    return false;
  }

  entity.majorAxisEndPoint = {
    x: majorAxisEndPoint.x,
    y: majorAxisEndPoint.y
  };
  entity.minorRadiusRatio = minorRadiusRatio;
  return true;
}

function applyPreviewSplinePointDrag(entity, normalizedLabel, delta, dragEnd) {
  if (normalizedLabel === "start" || normalizedLabel === "end") {
    const endpoint = getPreviewReferencePoint({ entities: [entity] }, { entityId: getEntityId(entity), target: normalizedLabel });
    return endpoint && setPreviewSplineEndpoint(entity, normalizedLabel === "start", addWorldPoints(endpoint, delta));
  }
  const fitPoints = getEntityFitPoints(entity);
  if (fitPoints.length >= 2) {
    if (normalizedLabel === "tangent-start" || normalizedLabel === "tangent-end") {
      return setPreviewSplineTangentHandle(entity, normalizedLabel, dragEnd, fitPoints);
    }

    return applyPreviewSplineEditablePointDrag(entity, fitPoints, "fit", normalizedLabel, delta, dragEnd);
  }

  const controlPoints = getEntityControlPoints(entity);
  return controlPoints.length >= 2
    ? applyPreviewSplineEditablePointDrag(entity, controlPoints, "control", normalizedLabel, delta, dragEnd)
    : false;
}

function setPreviewSplineEndpoint(entity, atStart, point) {
  if (!Number.isFinite(point?.x) || !Number.isFinite(point?.y)) return false;
  const fitPoints = getEntityFitPoints(entity);
  const fit = fitPoints.length >= 2;
  const points = (fit ? fitPoints : getEntityControlPoints(entity)).map(copyPoint);
  if (!fit) {
    const degree = readProperty(entity, "splineDegree", "SplineDegree");
    const knots = readProperty(entity, "splineKnots", "SplineKnots");
    const weights = readProperty(entity, "splineWeights", "SplineWeights") || [];
    if (!Number.isInteger(degree) || degree < 1 || points.length <= degree
      || !Array.isArray(knots) || knots.length !== points.length + degree + 1
      || !knots.every(Number.isFinite) || knots.some((k, i) => i > 0 && k < knots[i - 1])
      || weights.some(w => !Number.isFinite(w) || w <= 0)
      || !(knots[points.length] > knots[degree])
      || !(atStart ? knots.slice(0, degree + 1).every(k => k === knots[degree])
        : knots.slice(points.length).every(k => k === knots[points.length]))) return false;
  }
  const index = atStart ? 0 : points.length - 1;
  const delta = subtractPoints(point, points[index]);
  points[index] = copyPoint(point);
  return setPreviewSplineEditablePoints(entity, fit ? "fit" : "control", points, index, delta);
}

function applyPreviewSplineEditablePointDrag(entity, sourcePoints, sourceKind, normalizedLabel, delta, dragEnd) {
  const points = sourcePoints.map(point => ({ ...point }));
  if (sourceKind === "control" && (normalizedLabel === "tangent-start" || normalizedLabel === "tangent-end")) {
    const atStart = normalizedLabel === "tangent-start";
    const index = getSplineTangentControlPointIndex(entity, atStart);
    if (index === null) return false;
    const endpoint = points[atStart ? 0 : points.length - 1];
    const control = { x: endpoint.x + (dragEnd.x - endpoint.x) / SPLINE_TANGENT_HANDLE_SCALE,
      y: endpoint.y + (dragEnd.y - endpoint.y) / SPLINE_TANGENT_HANDLE_SCALE };
    if (distanceBetweenWorldPoints(endpoint, control) <= WORLD_GEOMETRY_TOLERANCE) return false;
    points[index] = control;
    return setPreviewSplineEditablePoints(entity, sourceKind, points, index, delta);
  }
  const pointPrefix = `${sourceKind}-`;
  let pointIndex = parseIndexedPointLabel(normalizedLabel, pointPrefix);
  if (pointIndex === null && normalizedLabel === "start") {
    pointIndex = 0;
  } else if (pointIndex === null && normalizedLabel === "end") {
    pointIndex = points.length - 1;
  }

  if (pointIndex !== null) {
    if (pointIndex < 0 || pointIndex >= points.length) {
      return false;
    }

    points[pointIndex] = addWorldPoints(points[pointIndex], delta);
    return setPreviewSplineEditablePoints(entity, sourceKind, points, pointIndex, delta);
  }

  return false;
}

function setPreviewSplineTangentHandle(entity, normalizedLabel, dragEnd, fitPoints) {
  if (!dragEnd || !Number.isFinite(Number(dragEnd.x)) || !Number.isFinite(Number(dragEnd.y))) {
    return false;
  }

  if (normalizedLabel === "tangent-start") {
    entity.startTangentHandle = copyPoint(dragEnd);
  } else {
    entity.endTangentHandle = copyPoint(dragEnd);
  }

  entity.points = getSplineFitWorldPoints(
    fitPoints,
    SPLINE_FIT_SEGMENTS_PER_SPAN,
    getEntityStartTangentHandle(entity),
    getEntityEndTangentHandle(entity));
  return true;
}

function setPreviewSplineEditablePoints(entity, sourceKind, points, movedPointIndex = null, delta = null) {
  const copiedPoints = points.map(point => ({ ...point }));
  if (sourceKind === "fit") {
    if (movedPointIndex === 0 && getEntityStartTangentHandle(entity) && delta) {
      entity.startTangentHandle = addWorldPoints(getEntityStartTangentHandle(entity), delta);
    }

    if (movedPointIndex === copiedPoints.length - 1 && getEntityEndTangentHandle(entity) && delta) {
      entity.endTangentHandle = addWorldPoints(getEntityEndTangentHandle(entity), delta);
    }

    entity.fitPoints = copiedPoints.map(point => ({ ...point }));
    entity.controlPoints = copiedPoints.map(point => ({ ...point }));
    entity.points = getSplineFitWorldPoints(
      copiedPoints,
      SPLINE_FIT_SEGMENTS_PER_SPAN,
      getEntityStartTangentHandle(entity),
      getEntityEndTangentHandle(entity));
    return true;
  }

  const samples = sampleControlSpline(copiedPoints,
    readProperty(entity, "splineDegree", "SplineDegree"),
    readProperty(entity, "splineKnots", "SplineKnots"),
    readProperty(entity, "splineWeights", "SplineWeights"));
  if (!samples) return false;
  entity.controlPoints = copiedPoints.map(point => ({ ...point }));
  entity.points = samples;
  return true;
}

function applyPreviewEntityDrag(document, entity, delta, dragEnd) {
  const kind = getEntityKind(entity);
  if (kind === "line" || kind === "polyline") {
    entity.points = getEntityPoints(entity).map(point => addWorldPoints(point, delta));
    return true;
  }

  if (kind === "polygon") {
    return translatePreviewPolygon(entity, delta);
  }

  if (kind === "point") {
    const point = getPointEntityLocation(entity);
    if (!point) {
      return false;
    }

    entity.points = [addWorldPoints(point, delta)];
    return true;
  }

  if (kind === "circle" || kind === "arc") {
    const center = getEntityCenter(entity);
    if (!center) {
      return false;
    }

    const radius = distanceBetweenWorldPoints(center, dragEnd);
    if (radius <= WORLD_GEOMETRY_TOLERANCE) {
      return false;
    }

    entity.radius = radius;
    return true;
  }

  if (kind === "ellipse") {
    const center = getEntityCenter(entity);
    if (!center) {
      return false;
    }

    entity.center = addWorldPoints(center, delta);
    return true;
  }

  if (kind === "spline") {
    entity.points = getEntityPoints(entity).map(point => addWorldPoints(point, delta));
    const fitPoints = getEntityFitPoints(entity);
    if (fitPoints.length > 0) {
      entity.fitPoints = fitPoints.map(point => addWorldPoints(point, delta));
    }

    const controlPoints = getEntityControlPoints(entity);
    if (controlPoints.length > 0) {
      entity.controlPoints = controlPoints.map(point => addWorldPoints(point, delta));
    }

    const startTangentHandle = getEntityStartTangentHandle(entity);
    if (startTangentHandle) {
      entity.startTangentHandle = addWorldPoints(startTangentHandle, delta);
    }

    const endTangentHandle = getEntityEndTangentHandle(entity);
    if (endTangentHandle) {
      entity.endTangentHandle = addWorldPoints(endTangentHandle, delta);
    }

    return true;
  }

  return false;
}

function getSelectedPreviewEntityId(document, selectionKey) {
  const key = String(selectionKey || "");
  const segmentReference = parseSegmentSelectionKey(key);
  if (segmentReference) {
    return findCanvasDocumentEntity(document, segmentReference.entityId)
      ? segmentReference.entityId
      : null;
  }

  const pointReference = parsePointSelectionKey(key);
  if (pointReference) {
    return findCanvasDocumentEntity(document, pointReference.entityId)
      ? pointReference.entityId
      : null;
  }

  return findCanvasDocumentEntity(document, key) ? key : null;
}

function translatePreviewEntityById(document, entityId, delta) {
  const entity = findCanvasDocumentEntity(document, entityId);
  if (!entity || !delta || !Number.isFinite(delta.x) || !Number.isFinite(delta.y)) {
    return false;
  }

  const kind = getEntityKind(entity);
  if (kind === "line" || kind === "polyline") {
    entity.points = getEntityPoints(entity).map(point => addWorldPoints(point, delta));
    return true;
  }

  if (kind === "polygon") {
    return translatePreviewPolygon(entity, delta);
  }

  if (kind === "point") {
    const point = getPointEntityLocation(entity);
    if (!point) {
      return false;
    }

    entity.points = [addWorldPoints(point, delta)];
    return true;
  }

  if (kind === "circle" || kind === "arc") {
    const center = getEntityCenter(entity);
    if (!center) {
      return false;
    }

    entity.center = addWorldPoints(center, delta);
    entity.points = getEntityPoints(entity).map(point => addWorldPoints(point, delta));
    return true;
  }

  if (kind === "ellipse") {
    const center = getEntityCenter(entity);
    if (!center) {
      return false;
    }

    entity.center = addWorldPoints(center, delta);
    entity.points = getEntityPoints(entity).map(point => addWorldPoints(point, delta));
    return true;
  }

  if (kind === "spline") {
    entity.points = getEntityPoints(entity).map(point => addWorldPoints(point, delta));
    const fitPoints = getEntityFitPoints(entity);
    if (fitPoints.length > 0) {
      entity.fitPoints = fitPoints.map(point => addWorldPoints(point, delta));
    }

    const controlPoints = getEntityControlPoints(entity);
    if (controlPoints.length > 0) {
      entity.controlPoints = controlPoints.map(point => addWorldPoints(point, delta));
    }

    const startTangentHandle = getEntityStartTangentHandle(entity);
    if (startTangentHandle) {
      entity.startTangentHandle = addWorldPoints(startTangentHandle, delta);
    }

    const endTangentHandle = getEntityEndTangentHandle(entity);
    if (endTangentHandle) {
      entity.endTangentHandle = addWorldPoints(endTangentHandle, delta);
    }

    return true;
  }

  return false;
}

function translatePreviewPolygon(entity, delta) {
  const center = getEntityCenter(entity);
  if (!center) {
    return false;
  }

  entity.center = addWorldPoints(center, delta);
  entity.points = getEntityPoints(entity).map(point => addWorldPoints(point, delta));
  return true;
}

function translatePreviewPolylineSegment(document, entityId, segmentIndex, delta) {
  const entity = findCanvasDocumentEntity(document, entityId);
  const points = entity ? getEntityPoints(entity) : [];
  if (!entity || getEntityKind(entity) !== "polyline" || segmentIndex < 0 || segmentIndex >= points.length - 1) {
    return false;
  }

  return setPreviewPolylineVertex(entity, segmentIndex, addWorldPoints(points[segmentIndex], delta))
    && setPreviewPolylineVertex(entity, segmentIndex + 1, addWorldPoints(points[segmentIndex + 1], delta));
}

function translatePreviewDimensionAnchorsForDrag(document, selectionKey, delta) {
  if (!document || !delta || !Number.isFinite(delta.x) || !Number.isFinite(delta.y)) {
    return false;
  }

  const translatedEntityId = getTranslatedDimensionEntityId(document, selectionKey);
  if (!translatedEntityId) {
    return false;
  }

  return translatePreviewDimensionAnchorsForEntityIds(
    document,
    new Set([translatedEntityId]),
    delta);
}

function followPreviewDimensionAnchors(original, candidate) {
  const originals = new Map(getDocumentDimensions(original).map(d => [getSketchItemId(d), d]));
  candidate.dimensions = getDocumentDimensions(candidate).map(dimension => {
    const before = originals.get(getSketchItemId(dimension));
    const anchor = before && readPoint(readProperty(before, "anchor", "Anchor"));
    const keys = before && getSketchReferenceKeys(before);
    if (!anchor || !keys?.length) return dimension;
    const shifts = keys.map(key => {
      const from = getDimensionReferenceLocation(original, key);
      const to = getDimensionReferenceLocation(candidate, key);
      return from && to ? subtractPoints(to, from) : null;
    });
    if (shifts.some(shift => !shift)) return dimension;
    let next = { x: anchor.x + shifts.reduce((sum, p) => sum + p.x, 0) / shifts.length,
      y: anchor.y + shifts.reduce((sum, p) => sum + p.y, 0) / shifts.length };
    if (getSketchItemKind(before) === "lineardistance" && keys.length === 2) {
      const [a, b] = keys.map(key => resolveSketchReferencePoint({ document: original }, key));
      const [c, d] = keys.map(key => resolveSketchReferencePoint({ document: candidate }, key));
      const u = a && b && normalizeWorldVector(subtractPoints(b, a));
      const v = c && d && normalizeWorldVector(subtractPoints(d, c));
      if (u && v) {
        const offset = subtractPoints(anchor, midpoint(a, b)), center = midpoint(c, d);
        const cosine = dotPoints(u, v), sine = crossPoints(u, v);
        next = { x: center.x + offset.x * cosine - offset.y * sine,
          y: center.y + offset.x * sine + offset.y * cosine };
      }
    }
    return { ...dimension, anchor: next, Anchor: next };
  });
}

function getDimensionReferenceLocation(document, key) {
  const state = { document };
  const point = resolveSketchReferencePoint(state, key);
  if (point) return point;
  const line = resolveSketchLineReference(state, key);
  if (line) return midpoint(line.start, line.end);
  const reference = parseSketchReference(key);
  const entity = reference?.target === "entity" && findCanvasDocumentEntity(document, reference.entityId);
  if (!entity) return null;
  const center = getEntityCenter(entity);
  if (center) return center;
  const bounds = computeEntityBounds([entity]);
  return bounds ? { x: (bounds.minX + bounds.maxX) / 2, y: (bounds.minY + bounds.maxY) / 2 } : null;
}

function translatePreviewDimensionAnchorsForEntityIds(document, entityIds, delta) {
  let changed = false;
  document.dimensions = getDocumentDimensions(document).map(dimension => {
    const referenceKeys = getSketchReferenceKeys(dimension);
    const anchor = readPoint(readProperty(dimension, "anchor", "Anchor"));
    if (!anchor
      || referenceKeys.length === 0
      || !referenceKeys.every(key => entityIds.has(getReferenceEntityId(key)))) {
      return dimension;
    }

    changed = true;
    return {
      ...dimension,
      anchor: addWorldPoints(anchor, delta),
      Anchor: addWorldPoints(anchor, delta)
    };
  });

  return changed;
}

function getTranslatedDimensionEntityId(document, selectionKey) {
  const key = String(selectionKey || "");
  const segmentReference = parseSegmentSelectionKey(key);
  if (segmentReference) {
    return segmentReference.entityId;
  }

  const pointReference = parsePointSelectionKey(key);
  if (pointReference) {
    const entity = findCanvasDocumentEntity(document, pointReference.entityId);
    const kind = getEntityKind(entity);
    const label = String(pointReference.label || "").split("|")[0].toLowerCase();
    if ((kind === "line" && label === "mid")
      || (kind === "polyline" && label.startsWith("mid-"))
      || ((kind === "circle" || kind === "arc" || kind === "ellipse") && label === "center")
      || (kind === "polygon" && (label === "center" || label.startsWith("mid-")))
      || (kind === "point" && label === "point")) {
      return pointReference.entityId;
    }

    return null;
  }

  const entity = findCanvasDocumentEntity(document, key);
  const kind = getEntityKind(entity);
  return kind === "line" || kind === "polyline" || kind === "ellipse" || kind === "polygon" || kind === "point"
    ? key
    : null;
}

function getReferenceEntityId(referenceKey) {
  const key = String(referenceKey || "");
  const pointIndex = key.indexOf(POINT_KEY_SEPARATOR);
  if (pointIndex > 0) {
    return key.slice(0, pointIndex);
  }

  const segmentIndex = key.indexOf(SEGMENT_KEY_SEPARATOR);
  if (segmentIndex > 0) {
    return key.slice(0, segmentIndex);
  }

  const targetIndex = key.lastIndexOf(":");
  return targetIndex > 0 ? key.slice(0, targetIndex) : key;
}

function findCanvasDocumentEntity(document, entityId) {
  return getDocumentEntities(document)
    .find(entity => StringComparer(getEntityId(entity), entityId)) || null;
}

function cloneCanvasDocument(document) {
  const entities = getDocumentEntities(document).map(cloneCanvasEntity);
  return {
    ...document,
    entities,
    bounds: readBounds(readProperty(document, "bounds", "Bounds")) || computeEntityBounds(entities),
    dimensions: getDocumentDimensions(document).map(cloneCanvasDimension),
    constraints: getDocumentConstraints(document).slice()
  };
}

function cloneCanvasDimension(dimension) {
  const anchor = readPoint(readProperty(dimension, "anchor", "Anchor"));
  return {
    ...dimension,
    referenceKeys: getSketchReferenceKeys(dimension).slice(),
    ReferenceKeys: getSketchReferenceKeys(dimension).slice(),
    anchor: anchor ? { ...anchor } : null,
    Anchor: anchor ? { ...anchor } : null
  };
}

function cloneCanvasEntity(entity) {
  const center = getEntityCenter(entity);
  const radius = getEntityRadius(entity);
  const startAngle = getEntityStartAngle(entity);
  const endAngle = getEntityEndAngle(entity);
  const majorAxisEndPoint = getEntityMajorAxisEndPoint(entity);
  const minorRadiusRatio = getEntityMinorRadiusRatio(entity);
  return {
    ...entity,
    id: getEntityId(entity),
    kind: getEntityKind(entity),
    points: getEntityPoints(entity).map(point => ({ ...point })),
    fitPoints: getEntityFitPoints(entity).map(point => ({ ...point })),
    controlPoints: getEntityControlPoints(entity).map(point => ({ ...point })),
    center: center ? { ...center } : null,
    radius: Number.isFinite(radius) ? radius : null,
    startAngleDegrees: Number.isFinite(startAngle) ? startAngle : null,
    endAngleDegrees: Number.isFinite(endAngle) ? endAngle : null,
    majorAxisEndPoint: majorAxisEndPoint ? { ...majorAxisEndPoint } : null,
    minorRadiusRatio: Number.isFinite(minorRadiusRatio) ? minorRadiusRatio : null,
    isConstruction: Boolean(readProperty(entity, "isConstruction", "IsConstruction"))
  };
}

function parsePointSelectionKey(selectionKey) {
  const key = String(selectionKey || "");
  const separatorIndex = key.indexOf(POINT_KEY_SEPARATOR);
  if (separatorIndex < 0) {
    return null;
  }

  const entityId = key.slice(0, separatorIndex);
  const parts = key.slice(separatorIndex + POINT_KEY_SEPARATOR.length).split("|");
  if (!entityId || parts.length < 3) {
    return null;
  }

  return {
    entityId,
    label: parts.slice(0, parts.length - 2).join("|")
  };
}

function parseSegmentSelectionKey(selectionKey) {
  const key = String(selectionKey || "");
  const separatorIndex = key.indexOf(SEGMENT_KEY_SEPARATOR);
  if (separatorIndex < 0) {
    return null;
  }

  const entityId = key.slice(0, separatorIndex);
  const segmentIndex = Number(key.slice(separatorIndex + SEGMENT_KEY_SEPARATOR.length));
  return entityId && Number.isInteger(segmentIndex)
    ? { entityId, segmentIndex }
    : null;
}

function addWorldPoints(point, delta) {
  return {
    x: point.x + delta.x,
    y: point.y + delta.y
  };
}

function shouldMovePreviewRectangleEndpoint(point, selectedPoints) {
  return selectedPoints.some(selectedPoint =>
    distanceBetweenWorldPoints(point, selectedPoint) <= WORLD_GEOMETRY_TOLERANCE);
}

function projectWorldDeltaPerpendicularToLine(delta, start, end) {
  const axisX = end.x - start.x;
  const axisY = end.y - start.y;
  const lengthSquared = axisX * axisX + axisY * axisY;
  if (lengthSquared <= WORLD_GEOMETRY_TOLERANCE * WORLD_GEOMETRY_TOLERANCE) {
    return delta;
  }

  const alongScale = ((delta.x * axisX) + (delta.y * axisY)) / lengthSquared;
  return {
    x: delta.x - axisX * alongScale,
    y: delta.y - axisY * alongScale
  };
}

function projectWorldDeltaOntoLine(delta, start, end) {
  const axisX = end.x - start.x;
  const axisY = end.y - start.y;
  const lengthSquared = axisX * axisX + axisY * axisY;
  if (lengthSquared <= WORLD_GEOMETRY_TOLERANCE * WORLD_GEOMETRY_TOLERANCE) {
    return { x: 0, y: 0 };
  }

  const alongScale = ((delta.x * axisX) + (delta.y * axisY)) / lengthSquared;
  return {
    x: axisX * alongScale,
    y: axisY * alongScale
  };
}

function projectWorldDeltaOntoAxis(delta, axis) {
  const scalar = dotPoints(delta, axis);
  return {
    x: axis.x * scalar,
    y: axis.y * scalar
  };
}

function projectWorldPointToLine(point, start, end) {
  const deltaX = end.x - start.x;
  const deltaY = end.y - start.y;
  const lengthSquared = deltaX * deltaX + deltaY * deltaY;
  if (lengthSquared <= WORLD_GEOMETRY_TOLERANCE * WORLD_GEOMETRY_TOLERANCE) {
    return start;
  }

  const scalar = (((point.x - start.x) * deltaX) + ((point.y - start.y) * deltaY)) / lengthSquared;
  return {
    x: start.x + deltaX * scalar,
    y: start.y + deltaY * scalar
  };
}

function parseSegmentTargetKey(state, key) {
  const parts = parseSegmentTargetKeyParts(key);
  if (!parts) {
    return null;
  }

  const entity = getDocumentEntities(state.document)
    .find(candidate => StringComparer(getEntityId(candidate), parts.entityId));
  return entity ? createPolylineSegmentTarget(entity, parts.segmentIndex, null) : null;
}

function parseDimensionTargetKey(state, key) {
  if (!String(key || "").startsWith("persistent-")) {
    return null;
  }

  const dimension = getPersistentDimensionDescriptors(state)
    .find(candidate => StringComparer(candidate.key, key));
  return dimension ? createDimensionTarget(dimension) : null;
}

export function applyDirectSelectionClick(state, selectionKey) {
  if (!selectionKey) {
    return false;
  }

  if (state.activeSelectionKey === selectionKey) {
    const removed = state.selectedKeys.delete(selectionKey);
    state.activeSelectionKey = null;
    return removed;
  }

  if (!state.selectedKeys.has(selectionKey)) {
    state.selectedKeys.add(selectionKey);
  }

  state.activeSelectionKey = selectionKey;
  return true;
}

export function syncActiveSelectionWithSelectedKeys(state) {
  if (state.activeSelectionKey && !state.selectedKeys.has(state.activeSelectionKey)) {
    state.activeSelectionKey = null;
    return true;
  }

  return false;
}

export function applyDraftDimensionValue(state, dimensionKey, value) {
  const dimension = String(dimensionKey || "").toLowerCase();
  const numericValue = Number(value);
  if (!Number.isFinite(numericValue)) {
    return false;
  }

  const tool = getSketchCreationTool(state);
  const modifyTool = getModifyTool(state);
  if (modifyTool === "rotate" && dimension === "angle") {
    return applyRotateDraftDimensionValue(state, numericValue);
  }

  if (numericValue <= WORLD_GEOMETRY_TOLERANCE) {
    return false;
  }

  if (modifyTool === "offset" && dimension === "offset") {
    return applyOffsetDraftDimensionValue(state, numericValue);
  }

  if (!tool || !state.toolDraft || state.toolDraft.points.length === 0) {
    return false;
  }

  if ((tool === "inscribedpolygon" || tool === "circumscribedpolygon") && dimension === "sides") {
    const sideCount = clamp(Math.round(numericValue), 3, 64);
    state.toolDraft.polygonSideCount = sideCount;
    state.toolDraft.dimensionValues = {
      ...(state.toolDraft.dimensionValues || {}),
      sides: sideCount
    };
    return true;
  }

  const points = state.toolDraft.points;
  const anchor = points[0];
  const previewPoint = state.toolDraft.previewPoint || { x: anchor.x + 1, y: anchor.y };
  let nextPreviewPoint = null;

  if (tool === "line" && dimension === "length") {
    nextPreviewPoint = pointFromAnchorWithLength(anchor, previewPoint, numericValue);
  } else if (tool === "midpointline" && dimension === "length") {
    nextPreviewPoint = pointFromAnchorWithLength(anchor, previewPoint, numericValue / 2);
  } else if (tool === "centercircle" && (dimension === "diameter" || dimension === "radius")) {
    nextPreviewPoint = pointFromAnchorWithLength(anchor, previewPoint, dimension === "diameter" ? numericValue / 2 : numericValue);
  } else if ((tool === "ellipse" || tool === "ellipticalarc") && dimension === "major") {
    const majorRadius = numericValue / 2;
    if (points.length === 1) {
      nextPreviewPoint = pointFromAnchorWithLength(anchor, previewPoint, majorRadius);
    } else {
      const nextMajorPoint = pointFromAnchorWithLength(anchor, points[1], majorRadius);
      const minorPoint = points.length >= 3 ? points[2] : previewPoint;
      const nextMinorPoint = getEllipseMinorPointWithLength(anchor, nextMajorPoint, minorPoint, getEllipseMinorLength(anchor, points[1], minorPoint));
      state.toolDraft.points = points.length >= 3
        ? [anchor, nextMajorPoint, nextMinorPoint]
        : [anchor, nextMajorPoint];
      nextPreviewPoint = points.length >= 3 ? previewPoint : nextMinorPoint;
    }
  } else if ((tool === "ellipse" || tool === "ellipticalarc") && dimension === "minor" && points.length >= 2) {
    nextPreviewPoint = getEllipseMinorPointWithLength(anchor, points[1], previewPoint, numericValue / 2);
  } else if (tool === "inscribedpolygon" && dimension === "radius") {
    nextPreviewPoint = pointFromAnchorWithLength(anchor, previewPoint, numericValue);
  } else if (tool === "circumscribedpolygon" && dimension === "apothem") {
    nextPreviewPoint = pointFromAnchorWithLength(anchor, previewPoint, numericValue);
  } else if (tool === 'slot' && state.toolDraft.centerlineReferenceKey) {
    if (dimension !== 'width' || points.length !== 2) return false;
    nextPreviewPoint = getSlotRadiusPointWithLength(anchor, points[1], previewPoint, numericValue / 2);
  } else if (tool === "slot" && dimension === "length") {
    if (points.length === 1) {
      nextPreviewPoint = pointFromAnchorWithLength(anchor, previewPoint, numericValue);
    } else {
      const nextEnd = pointFromAnchorWithLength(anchor, points[1], numericValue);
      const radius = getSlotRadius(anchor, points[1], previewPoint);
      state.toolDraft.points = [anchor, nextEnd];
      nextPreviewPoint = getSlotRadiusPointWithLength(anchor, nextEnd, previewPoint, radius);
    }
  } else if (tool === "slot" && dimension === "radius" && points.length >= 2) {
    nextPreviewPoint = getSlotRadiusPointWithLength(anchor, points[1], previewPoint, numericValue);
  } else if (tool === "centerpointarc" && dimension === "radius") {
    if (points.length === 1) {
      nextPreviewPoint = pointFromAnchorWithLength(anchor, previewPoint, numericValue);
    } else {
      const radiusPoint = points[1];
      const nextRadiusPoint = pointFromAnchorWithLength(anchor, radiusPoint, numericValue);
      state.toolDraft.points = [anchor, nextRadiusPoint];
      nextPreviewPoint = previewPoint;
    }
  } else if (tool === "centerpointarc" && dimension === "sweep" && points.length >= 2) {
    nextPreviewPoint = getCenterPointArcEndPointWithSweep(points[0], points[1], previewPoint, numericValue);
  } else if (tool === "tangentarc" && dimension === "radius" && points.length >= 2) {
    nextPreviewPoint = getTangentArcEndPointWithRadius(points[0], points[1], previewPoint, numericValue);
  } else if (tool === "threepointarc" && dimension === "radius" && points.length >= 2) {
    nextPreviewPoint = getThreePointArcEndPointWithRadius(points[0], points[1], previewPoint, numericValue);
  } else if (tool === "threepointarc" && dimension === "sweep" && points.length >= 2) {
    nextPreviewPoint = getThreePointArcEndPointWithSweep(points[0], points[1], previewPoint, numericValue);
  } else if ((tool === "twopointrectangle" || tool === "centerrectangle") && (dimension === "width" || dimension === "height")) {
    const extent = tool === "centerrectangle" ? numericValue / 2 : numericValue;
    const width = dimension === "width" ? extent : Math.abs(previewPoint.x - anchor.x);
    const height = dimension === "height" ? extent : Math.abs(previewPoint.y - anchor.y);
    const signX = previewPoint.x < anchor.x ? -1 : 1;
    const signY = previewPoint.y < anchor.y ? -1 : 1;
    nextPreviewPoint = {
      x: anchor.x + width * signX,
      y: anchor.y + height * signY
    };
  } else if (tool === "alignedrectangle" && dimension === "length") {
    if (points.length === 1) {
      nextPreviewPoint = pointFromAnchorWithLength(anchor, previewPoint, numericValue);
    } else {
      const baselineEnd = points[1];
      const nextBaselineEnd = pointFromAnchorWithLength(anchor, baselineEnd, numericValue);
      const depthVector = getAlignedRectangleDepthVector(anchor, baselineEnd, previewPoint);
      state.toolDraft.points = [anchor, nextBaselineEnd];
      nextPreviewPoint = {
        x: nextBaselineEnd.x + depthVector.x,
        y: nextBaselineEnd.y + depthVector.y
      };
    }
  } else if (tool === "alignedrectangle" && dimension === "depth" && points.length >= 2) {
    const baselineEnd = points[1];
    const normal = getLeftNormal(anchor, baselineEnd);
    if (normal) {
      const currentDepth = dotPoints(subtractPoints(previewPoint, baselineEnd), normal);
      const sign = currentDepth < 0 ? -1 : 1;
      nextPreviewPoint = {
        x: baselineEnd.x + normal.x * numericValue * sign,
        y: baselineEnd.y + normal.y * numericValue * sign
      };
    }
  }

  if (!nextPreviewPoint) {
    return false;
  }

  if (tool === "tangentarc" && dimension === "radius") {
    state.toolDraft.keyedQuadrantTarget = remapKeyedArcQuadrant(
      state.toolDraft.keyedQuadrantTarget || state.hoveredTarget, points, previewPoint, nextPreviewPoint);
  }
  state.toolDraft.previewPoint = nextPreviewPoint;
  state.toolDraft.dimensionValues = {
    ...(state.toolDraft.dimensionValues || {}),
    [dimension]: numericValue
  };
  return true;
}

function remapKeyedArcQuadrant(target, points, previousPoint, nextPoint) {
  if (points.length !== 2 || !sameOptionalWorldPoint(target?.point, previousPoint)) return null;
  const relation = target?.creationRelations?.find(r =>
    r.kind === "ArcQuadrantHorizontal" || r.kind === "ArcQuadrantVertical");
  if (!relation) return null;
  const arc = getTangentArc(points[0], points[1], nextPoint);
  if (!arc) return null;
  const delta = relation.kind === "ArcQuadrantHorizontal"
    ? nextPoint.y - arc.center.y : nextPoint.x - arc.center.x;
  if (Math.abs(delta) > WORLD_GEOMETRY_TOLERANCE) return null;
  // This relation belongs to the draft arc itself, not an external snap source.
  return { ...createDynamicPointTarget(target.label, copyPoint(nextPoint),
    [{ orientation: "segment", start: arc.center, point: copyPoint(nextPoint) }]),
    creationRelations: [{kind: relation.kind, referenceKeys: []}] };
}

function applyRotateDraftDimensionValue(state, angleDegrees) {
  if (!state || !state.toolDraft || !Array.isArray(state.toolDraft.points) || state.toolDraft.points.length < 2) {
    return false;
  }

  const nextPreviewPoint = pointFromAngleDelta(state.toolDraft.points[0], state.toolDraft.points[1], angleDegrees);
  if (!nextPreviewPoint) {
    return false;
  }

  state.toolDraft.previewPoint = nextPreviewPoint;
  state.toolDraft.dimensionValues = {
    ...(state.toolDraft.dimensionValues || {}),
    angle: angleDegrees
  };
  return true;
}

function applyOffsetDraftDimensionValue(state, numericValue) {
  if (!state?.toolDraft?.previewPoint || !Number.isFinite(numericValue) || numericValue <= 0) {
    return false;
  }
  // Keep the side pick independent of the numeric distance, including collapsed insets.
  state.toolDraft.dimensionValues = {
    ...(state.toolDraft.dimensionValues || {}),
    offset: numericValue
  };
  return true;
}


function getLockedDraftDimensionValue(state, dimensionKey) {
  const dimension = String(dimensionKey || "").toLowerCase();
  const value = state && state.toolDraft && state.toolDraft.dimensionValues
    ? state.toolDraft.dimensionValues[dimension]
    : null;
  const numericValue = Number(value);
  return Number.isFinite(numericValue) ? numericValue : null;
}

function clearDraftDimensionValue(state, dimensionKey) {
  const dimension = String(dimensionKey || "").toLowerCase();
  if (!dimension || !state || !state.toolDraft || !state.toolDraft.dimensionValues || !(dimension in state.toolDraft.dimensionValues)) {
    return false;
  }

  const nextDimensionValues = { ...state.toolDraft.dimensionValues };
  delete nextDimensionValues[dimension];
  state.toolDraft.dimensionValues = nextDimensionValues;
  return true;
}

export function applyLockedDraftDimensions(state) {
  if (!state || !state.toolDraft || !state.toolDraft.dimensionValues) {
    return false;
  }

  let changed = false;
  for (const [dimension, value] of Object.entries(state.toolDraft.dimensionValues)) {
    if (applyDraftDimensionValue(state, dimension, value)) {
      changed = true;
    }
  }

  return changed;
}

export function getSketchToolDimensionLocks(toolDraft) {
  const keys = [];
  const values = [];
  const dimensionValues = toolDraft && toolDraft.dimensionValues
    ? toolDraft.dimensionValues
    : {};
  const polygonSideCount = toolDraft
    ? Number(toolDraft.polygonSideCount)
    : Number.NaN;
  const exportValues = { ...dimensionValues };
  if (!("sides" in exportValues) && Number.isInteger(polygonSideCount) && polygonSideCount >= 3) {
    exportValues.sides = polygonSideCount;
  }

  for (const [key, value] of Object.entries(exportValues)) {
    const normalizedKey = String(key || "").trim().toLowerCase();
    const numericValue = Number(value);
    if (!normalizedKey
      || !Number.isFinite(numericValue)
      || (normalizedKey === "sides" ? numericValue < 3 : numericValue <= WORLD_GEOMETRY_TOLERANCE)) {
      continue;
    }

    keys.push(normalizedKey);
    values.push(normalizedKey === "sides" ? clamp(Math.round(numericValue), 3, 64) : numericValue);
  }

  return { keys, values };
}

export function getModifyToolDimensionLocks(toolDraft) {
  const keys = [];
  const values = [];
  const dimensionValues = toolDraft && toolDraft.dimensionValues
    ? toolDraft.dimensionValues
    : {};

  for (const [key, value] of Object.entries(dimensionValues)) {
    const normalizedKey = String(key || "").trim().toLowerCase();
    const numericValue = Number(value);
    if (!normalizedKey || !Number.isFinite(numericValue)) {
      continue;
    }

    if (normalizedKey === "angle") {
      if (Math.abs(numericValue) <= WORLD_GEOMETRY_TOLERANCE) {
        continue;
      }

      keys.push(normalizedKey);
      values.push(numericValue);
    } else if (numericValue > WORLD_GEOMETRY_TOLERANCE) {
      keys.push(normalizedKey);
      values.push(numericValue);
    }
  }

  return { keys, values };
}

function isVariablePointSketchTool(tool) {
  return tool === "spline" || tool === "splinecontrolpoint";
}

function isAddSplinePointSketchTool(tool) {
  return tool === "splinecontrolpoint";
}

function getPolygonSideCount(state) {
  const sideCount = state && state.toolDraft
    ? Number(state.toolDraft.polygonSideCount)
    : Number.NaN;
  return Number.isInteger(sideCount) && sideCount >= 3
    ? clamp(sideCount, 3, 64)
    : 6;
}

export function adjustPolygonSideCount(state, wheelDelta) {
  const tool = getSketchCreationTool(state);
  if ((tool !== "inscribedpolygon" && tool !== "circumscribedpolygon")
    || !state.toolDraft
    || !Array.isArray(state.toolDraft.points)
    || state.toolDraft.points.length === 0) {
    return false;
  }

  const direction = wheelDelta < 0 ? 1 : -1;
  state.toolDraft.polygonSideCount = clamp(getPolygonSideCount(state) + direction, 3, 64);
  return true;
}

function pointFromAnchorWithLength(anchor, referencePoint, length) {
  const dx = referencePoint.x - anchor.x;
  const dy = referencePoint.y - anchor.y;
  const currentLength = Math.hypot(dx, dy);
  if (currentLength <= WORLD_GEOMETRY_TOLERANCE) {
    return {
      x: anchor.x + length,
      y: anchor.y
    };
  }

  return {
    x: anchor.x + dx / currentLength * length,
    y: anchor.y + dy / currentLength * length
  };
}

function getThreePointArcEndPointWithSweep(first, through, currentEnd, sweepDegrees) {
  const arcState = getThreePointArcConstructionState(first, through, currentEnd);
  if (!arcState || !Number.isFinite(sweepDegrees) || sweepDegrees <= WORLD_GEOMETRY_TOLERANCE) {
    return null;
  }

  const throughSweep = arcState.direction > 0
    ? getCounterClockwiseDeltaDegrees(arcState.firstAngleDegrees, arcState.throughAngleDegrees)
    : FULL_CIRCLE_DEGREES - getCounterClockwiseDeltaDegrees(arcState.firstAngleDegrees, arcState.throughAngleDegrees);
  if (sweepDegrees <= throughSweep + WORLD_GEOMETRY_TOLERANCE || sweepDegrees >= FULL_CIRCLE_DEGREES) {
    return null;
  }

  return pointOnCircle(
    arcState.center,
    arcState.radius,
    arcState.firstAngleDegrees + arcState.direction * sweepDegrees);
}

function getCenterPointArcEndPointWithSweep(center, startRadiusPoint, currentEnd, sweepDegrees) {
  const radius = distanceBetweenWorldPoints(center, startRadiusPoint);
  if (!Number.isFinite(sweepDegrees)
    || sweepDegrees <= WORLD_GEOMETRY_TOLERANCE
    || sweepDegrees >= FULL_CIRCLE_DEGREES
    || radius <= WORLD_GEOMETRY_TOLERANCE
    || distanceBetweenWorldPoints(center, currentEnd) <= WORLD_GEOMETRY_TOLERANCE) {
    return currentEnd;
  }

  const startAngle = getPointAngleDegrees(center, startRadiusPoint);
  const currentEndAngle = getPointAngleDegrees(center, currentEnd);
  const counterClockwiseDelta = getCounterClockwiseDeltaDegrees(startAngle, currentEndAngle);
  const direction = counterClockwiseDelta <= FULL_CIRCLE_DEGREES / 2 ? 1 : -1;
  return pointOnCircle(center, radius, startAngle + direction * sweepDegrees);
}

function getTangentArcEndPointWithRadius(start, tangentPoint, currentEnd, radius) {
  const tangentLength = distanceBetweenWorldPoints(start, tangentPoint);
  if (!Number.isFinite(radius)
    || radius <= WORLD_GEOMETRY_TOLERANCE
    || tangentLength <= WORLD_GEOMETRY_TOLERANCE) {
    return null;
  }

  const tangent = {
    x: (tangentPoint.x - start.x) / tangentLength,
    y: (tangentPoint.y - start.y) / tangentLength
  };
  const normal = { x: -tangent.y, y: tangent.x };
  const currentArc = getTangentArc(start, tangentPoint, currentEnd);
  const sideValue = currentArc
    ? dotPoints(subtractPoints(currentArc.center, start), normal)
    : dotPoints(subtractPoints(currentEnd, start), normal);
  const side = Math.abs(sideValue) > WORLD_GEOMETRY_TOLERANCE
    ? Math.sign(sideValue)
    : 1;
  const center = {
    x: start.x + normal.x * radius * side,
    y: start.y + normal.y * radius * side
  };

  if (currentArc) {
    return pointOnCircle(
      center,
      radius,
      getPointAngleDegrees(currentArc.center, currentEnd));
  }

  const startAngle = getPointAngleDegrees(center, start);
  return pointOnCircle(center, radius, startAngle + side * 90);
}

function getThreePointArcEndPointWithRadius(first, through, currentEnd, radius) {
  if (!Number.isFinite(radius) || radius <= WORLD_GEOMETRY_TOLERANCE) {
    return null;
  }

  const currentState = getThreePointArcConstructionState(first, through, currentEnd);
  const centers = getCircleCentersFromChordAndRadius(first, through, radius);
  if (!currentState || centers.length === 0) {
    return null;
  }

  const center = centers
    .sort((left, right) =>
      distanceBetweenWorldPoints(left, currentState.center) - distanceBetweenWorldPoints(right, currentState.center))[0];
  const firstAngle = getPointAngleDegrees(center, first);
  return pointOnCircle(center, radius, firstAngle + currentState.direction * currentState.sweepDegrees);
}

function getCircleCentersFromChordAndRadius(first, second, radius) {
  const chordLength = distanceBetweenWorldPoints(first, second);
  if (chordLength <= WORLD_GEOMETRY_TOLERANCE || radius < chordLength / 2) {
    return [];
  }

  const middle = midpoint(first, second);
  const halfChord = chordLength / 2;
  const centerDistance = Math.sqrt(Math.max(0, radius * radius - halfChord * halfChord));
  const chordDirection = {
    x: (second.x - first.x) / chordLength,
    y: (second.y - first.y) / chordLength
  };
  const normal = { x: -chordDirection.y, y: chordDirection.x };

  return [
    {
      x: middle.x + normal.x * centerDistance,
      y: middle.y + normal.y * centerDistance
    },
    {
      x: middle.x - normal.x * centerDistance,
      y: middle.y - normal.y * centerDistance
    }
  ];
}

export function getAlignedRectangleCorners(first, second, depthPoint) {
  const depthVector = getAlignedRectangleDepthVector(first, second, depthPoint);
  return [
    { x: first.x, y: first.y },
    { x: second.x, y: second.y },
    { x: second.x + depthVector.x, y: second.y + depthVector.y },
    { x: first.x + depthVector.x, y: first.y + depthVector.y }
  ];
}

export function getCenterRectangleCorners(center, corner) {
  const opposite = mirrorPoint(center, corner);
  const minX = Math.min(opposite.x, corner.x);
  const maxX = Math.max(opposite.x, corner.x);
  const minY = Math.min(opposite.y, corner.y);
  const maxY = Math.max(opposite.y, corner.y);

  return [
    { x: minX, y: minY },
    { x: maxX, y: minY },
    { x: maxX, y: maxY },
    { x: minX, y: maxY }
  ];
}

function getAlignedRectangleDepthVector(first, second, depthPoint) {
  const normal = getLeftNormal(first, second);
  if (!normal) {
    return { x: 0, y: 0 };
  }

  const depth = dotPoints(subtractPoints(depthPoint, second), normal);
  return {
    x: normal.x * depth,
    y: normal.y * depth
  };
}

function getLeftNormal(first, second) {
  const dx = second.x - first.x;
  const dy = second.y - first.y;
  const length = Math.hypot(dx, dy);
  if (length <= WORLD_GEOMETRY_TOLERANCE) {
    return null;
  }

  return {
    x: -dy / length,
    y: dx / length
  };
}

export function getThreePointCircle(first, second, third) {
  const ax = first.x;
  const ay = first.y;
  const bx = second.x;
  const by = second.y;
  const cx = third.x;
  const cy = third.y;
  const determinant = 2 * (ax * (by - cy) + bx * (cy - ay) + cx * (ay - by));
  if (Math.abs(determinant) <= WORLD_GEOMETRY_TOLERANCE) {
    return null;
  }

  const aSquared = ax * ax + ay * ay;
  const bSquared = bx * bx + by * by;
  const cSquared = cx * cx + cy * cy;
  const center = {
    x: (aSquared * (by - cy) + bSquared * (cy - ay) + cSquared * (ay - by)) / determinant,
    y: (aSquared * (cx - bx) + bSquared * (ax - cx) + cSquared * (bx - ax)) / determinant
  };

  return {
    center,
    radius: distanceBetweenWorldPoints(center, first)
  };
}

export function getThreePointArc(first, through, end) {
  const arcState = getThreePointArcConstructionState(first, through, end);
  if (!arcState) {
    return null;
  }

  if (arcState.direction > 0) {
    return {
      center: arcState.center,
      radius: arcState.radius,
      startAngleDegrees: arcState.firstAngleDegrees,
      endAngleDegrees: arcState.firstAngleDegrees + arcState.sweepDegrees
    };
  }

  return {
    center: arcState.center,
    radius: arcState.radius,
    startAngleDegrees: arcState.endAngleDegrees,
    endAngleDegrees: arcState.endAngleDegrees + arcState.sweepDegrees
  };
}

export function getThreePointArcConstructionState(first, through, end) {
  const circle = getThreePointCircle(first, through, end);
  if (!circle || circle.radius <= WORLD_GEOMETRY_TOLERANCE) {
    return null;
  }

  const firstAngle = getPointAngleDegrees(circle.center, first);
  const throughAngle = getPointAngleDegrees(circle.center, through);
  const endAngle = getPointAngleDegrees(circle.center, end);
  const throughDelta = getCounterClockwiseDeltaDegrees(firstAngle, throughAngle);
  const endDelta = getCounterClockwiseDeltaDegrees(firstAngle, endAngle);
  const direction = throughDelta <= endDelta + WORLD_GEOMETRY_TOLERANCE ? 1 : -1;
  const sweepDegrees = direction > 0
    ? endDelta
    : FULL_CIRCLE_DEGREES - endDelta;

  return {
    center: circle.center,
    radius: circle.radius,
    firstAngleDegrees: firstAngle,
    throughAngleDegrees: throughAngle,
    endAngleDegrees: endAngle,
    direction,
    sweepDegrees
  };
}

export function getCenterPointArc(center, startRadiusPoint, endAnglePoint) {
  const radius = distanceBetweenWorldPoints(center, startRadiusPoint);
  if (radius <= WORLD_GEOMETRY_TOLERANCE
    || distanceBetweenWorldPoints(center, endAnglePoint) <= WORLD_GEOMETRY_TOLERANCE) {
    return null;
  }

  const startAngle = getPointAngleDegrees(center, startRadiusPoint);
  const endAngle = getPointAngleDegrees(center, endAnglePoint);
  const sweep = getShortestVisualArcSweep(startAngle, endAngle);
  return {
    center,
    radius,
    startAngleDegrees: sweep.startAngleDegrees,
    endAngleDegrees: sweep.endAngleDegrees
  };
}

export function getTangentArc(start, tangentPoint, end) {
  const tangentLength = distanceBetweenWorldPoints(start, tangentPoint);
  const chordLength = distanceBetweenWorldPoints(start, end);
  if (tangentLength <= WORLD_GEOMETRY_TOLERANCE || chordLength <= WORLD_GEOMETRY_TOLERANCE) {
    return null;
  }

  const tangent = {
    x: (tangentPoint.x - start.x) / tangentLength,
    y: (tangentPoint.y - start.y) / tangentLength
  };
  const normal = { x: -tangent.y, y: tangent.x };
  const chord = { x: start.x - end.x, y: start.y - end.y };
  const denominator = 2 * dotPoints(normal, chord);
  if (Math.abs(denominator) <= WORLD_GEOMETRY_TOLERANCE) {
    return null;
  }

  const offset = -dotPoints(chord, chord) / denominator;
  const center = {
    x: start.x + normal.x * offset,
    y: start.y + normal.y * offset
  };
  const radius = distanceBetweenWorldPoints(center, start);
  if (radius <= WORLD_GEOMETRY_TOLERANCE) {
    return null;
  }

  const startAngle = getPointAngleDegrees(center, start);
  const endAngle = getPointAngleDegrees(center, end);
  const radiusVector = { x: start.x - center.x, y: start.y - center.y };
  const counterClockwiseTangent = {
    x: -radiusVector.y / radius,
    y: radiusVector.x / radius
  };
  if (dotPoints(counterClockwiseTangent, tangent) >= 0) {
    return {
      center,
      radius,
      startAngleDegrees: startAngle,
      endAngleDegrees: startAngle + getCounterClockwiseDeltaDegrees(startAngle, endAngle)
    };
  }

  return {
    center,
    radius,
    startAngleDegrees: endAngle,
    endAngleDegrees: endAngle + getCounterClockwiseDeltaDegrees(endAngle, startAngle)
  };
}

function getPointAngleDegrees(center, point) {
  const angle = radiansToDegrees(Math.atan2(point.y - center.y, point.x - center.x));
  return angle < 0 ? angle + FULL_CIRCLE_DEGREES : angle;
}

function getShortestVisualArcSweep(startAngleDegrees, endAngleDegrees) {
  const counterClockwiseDelta = getCounterClockwiseDeltaDegrees(startAngleDegrees, endAngleDegrees);
  if (counterClockwiseDelta <= FULL_CIRCLE_DEGREES / 2) {
    return {
      startAngleDegrees,
      endAngleDegrees: startAngleDegrees + counterClockwiseDelta
    };
  }

  return {
    startAngleDegrees: endAngleDegrees,
    endAngleDegrees: endAngleDegrees + (FULL_CIRCLE_DEGREES - counterClockwiseDelta)
  };
}

function isSketchToolPointSetValid(tool, points) {
  if (!points || (!isVariablePointSketchTool(tool) && points.length < getSketchToolPointCount(tool))) {
    return false;
  }

  if (tool === "threepointarc") {
    return getThreePointArc(points[0], points[1], points[2]) !== null;
  }

  if (tool === "tangentarc") {
    return getTangentArc(points[0], points[1], points[2]) !== null;
  }

  if (tool === "centerpointarc") {
    return getCenterPointArc(points[0], points[1], points[2]) !== null;
  }

  if (tool === "ellipse") {
    return getEllipseFromPoints(points[0], points[1], points[2]) !== null;
  }

  if (tool === "ellipticalarc") {
    return getEllipseFromPoints(points[0], points[1], points[2], points[3]) !== null;
  }

  if (tool === "inscribedpolygon" || tool === "circumscribedpolygon") {
    return distanceBetweenWorldPoints(points[0], points[1]) > WORLD_GEOMETRY_TOLERANCE;
  }

  if (tool === "conic") {
    return distanceBetweenWorldPoints(points[0], points[2]) > WORLD_GEOMETRY_TOLERANCE;
  }

  if (isVariablePointSketchTool(tool)) {
    return points.length >= 2
      && points.slice(1).some(point => distanceBetweenWorldPoints(points[0], point) > WORLD_GEOMETRY_TOLERANCE);
  }

  if (tool === "bezier") {
    return points.slice(1).some(point => distanceBetweenWorldPoints(points[0], point) > WORLD_GEOMETRY_TOLERANCE);
  }

  if (tool === "slot") {
    return getSlotPreviewGeometry(points[0], points[1], points[2]) !== null;
  }

  return true;
}

function clearSelectedTargets(state) {
  if (state.selectedKeys.size === 0 && !state.activeSelectionKey) {
    return false;
  }

  state.selectedKeys.clear();
  state.activeSelectionKey = null;
  return true;
}

export function prepareSelectionForToolEntry(state, nextTool, previousTool = null) {
  const normalizedNextTool = normalizeToolName(nextTool);
  const normalizedPreviousTool = normalizeToolName(previousTool);
  if (normalizedNextTool !== "dimension" || normalizedPreviousTool === "dimension") {
    return false;
  }

  return clearSelectedTargets(state);
}

function notifySelectionChanged(state) {
  invokeDotNet(state, "OnSelectionChangedFromCanvas", Array.from(state.selectedKeys), state.activeSelectionKey || null);
}

export function setHoveredTarget(state, target) {
  const previousTarget = state.hoveredTarget;
  const previousKey = state.hoveredTarget ? state.hoveredTarget.key : null;
  const previousNotifyKey = state.hoveredTarget && !state.hoveredTarget.dynamic
    ? previousKey
    : null;
  const nextKey = target ? target.key : null;
  const nextNotifyKey = target && !target.dynamic
    ? nextKey
    : null;

  if (areEquivalentHoveredTargets(previousTarget, target)) {
    return false;
  }

  retainDepartedConstraintGroups(state, previousTarget, target);
  state.hoveredTarget = target;
  scheduleConstraintHoverFade(state);
  rememberAcquiredSnapPoint(state, target);
  if (previousNotifyKey !== nextNotifyKey) {
    invokeDotNet(state, "OnEntityHovered", nextNotifyKey);
  }

  updateDebugAttributes(state);
  return true;
}

function areEquivalentHoveredTargets(previousTarget, target) {
  if (previousTarget === target) {
    return true;
  }

  if (!previousTarget || !target) {
    return false;
  }

  return previousTarget.kind === target.kind
    && previousTarget.key === target.key
    && previousTarget.label === target.label
    && previousTarget.segmentIndex === target.segmentIndex
    && sameOptionalWorldPoint(previousTarget.point, target.point)
    && sameOptionalWorldPoint(previousTarget.snapPoint, target.snapPoint)
    && sameOptionalReference(previousTarget.entity, target.entity)
    && sameOptionalReference(previousTarget.dimension, target.dimension)
    && sameOptionalReference(previousTarget.constraint, target.constraint);
}

function sameOptionalReference(first, second) {
  return first === second || (!first && !second);
}

function sameOptionalWorldPoint(first, second) {
  if (!first && !second) {
    return true;
  }

  if (!first || !second) {
    return false;
  }

  return distanceBetweenWorldPoints(first, second) <= WORLD_GEOMETRY_TOLERANCE;
}

export function rememberAcquiredSnapPoint(state, target) {
  pruneExpiredAcquiredSnapPoints(state);
  const isPersistentPointTarget = target
    && target.kind === "entity"
    && getEntityKind(target.entity) === "point"
    && target.snapPoint;
  const acquiredPoint = isPersistentPointTarget
    ? target.snapPoint
    : target && target.kind === "point" ? target.point : null;

  if (!getSketchCreationTool(state)
    || !target
    || target.dynamic
    || !acquiredPoint) {
    return;
  }

  const duplicateIndex = state.acquiredSnapPoints.findIndex(acquired =>
    acquired.key === target.key
    || distanceBetweenWorldPoints(acquired.point, acquiredPoint) <= WORLD_GEOMETRY_TOLERANCE);
  if (duplicateIndex >= 0) {
    state.acquiredSnapPoints.splice(duplicateIndex, 1);
  }

  state.acquiredSnapPoints.push({
    key: target.key,
    referenceKey: isPersistentPointTarget ? target.entityId : acquiredMidpointReference(target),
    label: sanitizeKeyPart(target.label || target.entityId || "point"),
    point: acquiredPoint,
    acquiredAt: getInteractionTimestamp()
  });

  while (state.acquiredSnapPoints.length > MAX_ACQUIRED_SNAP_POINTS) {
    state.acquiredSnapPoints.shift();
  }
}

function acquiredMidpointReference(target) {
  if (target.kind !== "point") return null;
  const kind = getEntityKind(target.entity);
  if (kind === "line" && target.label === "mid") return `${target.entityId}:mid`;
  const segment = kind === "polyline" && /^mid-(\d+)$/.exec(target.label || "");
  return segment ? `${target.entityId}|segment|${segment[1]}:mid` : null;
}

function pruneInteractionState(state, removePointTargets = false) {
  for (const selectedKey of Array.from(state.selectedKeys)) {
    if ((removePointTargets && isPointSelectionKey(selectedKey)) || !resolveSelectionTarget(state, selectedKey)) {
      state.selectedKeys.delete(selectedKey);
    }
  }

  syncActiveSelectionWithSelectedKeys(state);

  if (state.hoveredTarget
    && ((removePointTargets && isPointSelectionKey(state.hoveredTarget.key))
      || !resolveSelectionTarget(state, state.hoveredTarget.key))) {
    setHoveredTarget(state, null);
  }

  updateDebugAttributes(state);
}

function clearInteractionState(state) {
  clearConstraintHoverRetention(state);
  cancelGeometryDrag(state);
  state.powerTrimDrag = null;
  state.constraintGroupDrag = null;
  state.hoveredTarget = null;
  state.selectedKeys.clear();
  state.activeSelectionKey = null;
  state.clickCandidate = null;
  state.selectionBox = null;
  updateDebugAttributes(state);
}

function updateDebugAttributes(state) {
  const entities = getDocumentEntities(state.document);
  state.canvas.dataset.solverEngine = state.solverEngine || "Legacy";
  state.canvas.dataset.entityCount = String(entities.length);
  state.canvas.dataset.selectedCount = String(state.selectedKeys.size);
  state.canvas.dataset.selectedKeys = Array.from(state.selectedKeys).join(",");
  state.canvas.dataset.activeSelectionKey = state.activeSelectionKey || "";
  state.canvas.dataset.hoveredId = state.hoveredTarget ? state.hoveredTarget.key : "";
  state.canvas.dataset.hoveredKind = state.hoveredTarget ? state.hoveredTarget.kind : "";
  state.canvas.dataset.hoveredSnapPoint = state.hoveredTarget && state.hoveredTarget.snapPoint
    ? `${formatKeyNumber(state.hoveredTarget.snapPoint.x)},${formatKeyNumber(state.hoveredTarget.snapPoint.y)}`
    : "";
  state.canvas.dataset.powerTrimMode = getPowerTrimHoverModeForState(state) || "";
  state.canvas.dataset.acquiredSnapCount = String(state.acquiredSnapPoints.length);
  state.canvas.dataset.selectionBoxMode = state.selectionBox
    ? `${state.selectionBox.operation}:${isCrossingSelection(state.selectionBox) ? "crossing" : "window"}`
    : "";
  state.canvas.dataset.originAxes = state.showOriginAxes ? "true" : "false";
  state.canvas.dataset.showAllConstraints = state.showAllConstraints ? "true" : "false";
  state.canvas.dataset.visibleConstraintGroupCount = String(getVisibleConstraintGlyphGroups(state).length);
  state.canvas.dataset.constraintGroupDragging = state.constraintGroupDrag ? state.constraintGroupDrag.groupKey : "";
  state.canvas.dataset.grainDirection = normalizeGrainDirection(state.grainDirection);
  state.canvas.dataset.grainAngleDegrees = normalizeOptionalDegrees(state.grainAngleDegrees) === null
    ? ""
    : String(normalizeOptionalDegrees(state.grainAngleDegrees));
  state.canvas.dataset.constructionMode = state.constructionMode ? "true" : "false";
  state.canvas.dataset.activeTool = normalizeToolName(state.activeTool);
  state.canvas.dataset.polarSnapIncrement = String(normalizePolarSnapIncrement(state.polarSnapIncrementDegrees));
  state.canvas.dataset.toolDraftPointCount = state.toolDraft ? String(state.toolDraft.points.length) : "0";
  state.canvas.dataset.dimensionDraftKeys = state.dimensionDraft && Array.isArray(state.dimensionDraft.selectionKeys)
    ? state.dimensionDraft.selectionKeys.join(",")
    : "";
  state.canvas.dataset.dimensionDraftComplete = state.dimensionDraft && state.dimensionDraft.complete ? "true" : "false";
  state.canvas.dataset.scale = String(state.view.scale);
  state.canvas.dataset.offsetX = String(state.view.offsetX);
  state.canvas.dataset.offsetY = String(state.view.offsetY);

  const rect = state.canvas.getBoundingClientRect();
  state.canvas.dataset.canvasLeft = String(rect.left);
  state.canvas.dataset.canvasTop = String(rect.top);
  state.canvas.dataset.canvasWidth = String(rect.width);
  state.canvas.dataset.canvasHeight = String(rect.height);

  const firstEntity = entities[0];
  const firstCenter = firstEntity ? getEntityCenter(firstEntity) : null;
  state.canvas.dataset.firstCenter = firstCenter ? `${firstCenter.x},${firstCenter.y}` : "";
  state.canvas.dataset.firstRadius = firstEntity ? String(getEntityRadius(firstEntity) ?? "") : "";
  if (!firstEntity) {
    state.canvas.dataset.firstEntity = "";
    state.canvas.dataset.firstPointCount = "0";
    state.canvas.dataset.firstScreenStart = "";
    state.canvas.dataset.firstScreenEnd = "";
    return;
  }

  const firstPoints = getEntityPoints(firstEntity);
  state.canvas.dataset.firstEntity = `${getEntityKind(firstEntity)}:${getEntityId(firstEntity) || ""}`;
  state.canvas.dataset.firstPointCount = String(firstPoints.length);

  if (firstPoints.length >= 2) {
    const firstScreenStart = worldToScreen(state, firstPoints[0]);
    const firstScreenEnd = worldToScreen(state, firstPoints[1]);
    state.canvas.dataset.firstScreenStart = `${firstScreenStart.x},${firstScreenStart.y}`;
    state.canvas.dataset.firstScreenEnd = `${firstScreenEnd.x},${firstScreenEnd.y}`;
  } else {
    state.canvas.dataset.firstScreenStart = "";
    state.canvas.dataset.firstScreenEnd = "";
  }
}

function getCanvasCssSize(state) {
  const rect = state.canvas.getBoundingClientRect();
  const width = rect.width || state.canvas.clientWidth || state.canvas.width / state.pixelRatio || 1;
  const height = rect.height || state.canvas.clientHeight || state.canvas.height / state.pixelRatio || 1;

  return {
    width: Math.max(1, width),
    height: Math.max(1, height)
  };
}

function getPointerScreenPoint(state, event) {
  const rect = state.canvas.getBoundingClientRect();

  return {
    x: event.clientX - rect.left,
    y: event.clientY - rect.top
  };
}

function isPanPointerDown(event) {
  return isPanPointerDownForTool(event, null);
}

function isPrimaryPointerButton(event) {
  return event.button === 0 || event.buttons === 1;
}

function isSecondaryPointerButton(event) {
  return event.button === 2 || event.buttons === 2;
}

function isEditableKeyTarget(target) {
  if (!target || typeof target.closest !== "function") {
    return false;
  }

  return Boolean(target.closest("input, textarea, select, [contenteditable='true']"));
}

function getSelectionBoxOperation(event) {
  return event.ctrlKey || event.metaKey ? "deselect" : "add";
}

function isCrossingSelection(selectionBox) {
  return selectionBox.end.x < selectionBox.start.x;
}

function normalizeScreenRect(first, second) {
  return {
    minX: Math.min(first.x, second.x),
    minY: Math.min(first.y, second.y),
    maxX: Math.max(first.x, second.x),
    maxY: Math.max(first.y, second.y)
  };
}

function pointInScreenRect(point, rect) {
  return point.x >= rect.minX && point.x <= rect.maxX && point.y >= rect.minY && point.y <= rect.maxY;
}

function screenRectsOverlap(first, second) {
  return first.minX <= second.maxX
    && first.maxX >= second.minX
    && first.minY <= second.maxY
    && first.maxY >= second.minY;
}

function screenSegmentIntersectsRect(start, end, rect) {
  const corners = [
    { x: rect.minX, y: rect.minY },
    { x: rect.maxX, y: rect.minY },
    { x: rect.maxX, y: rect.maxY },
    { x: rect.minX, y: rect.maxY }
  ];

  return segmentsIntersect(start, end, corners[0], corners[1])
    || segmentsIntersect(start, end, corners[1], corners[2])
    || segmentsIntersect(start, end, corners[2], corners[3])
    || segmentsIntersect(start, end, corners[3], corners[0]);
}

function segmentsIntersect(firstStart, firstEnd, secondStart, secondEnd) {
  const d1 = orientation(firstStart, firstEnd, secondStart);
  const d2 = orientation(firstStart, firstEnd, secondEnd);
  const d3 = orientation(secondStart, secondEnd, firstStart);
  const d4 = orientation(secondStart, secondEnd, firstEnd);

  return d1 * d2 <= 0 && d3 * d4 <= 0;
}

function orientation(a, b, c) {
  return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
}

function includeScreenBoundsPoint(bounds, point) {
  if (!bounds) {
    return {
      minX: point.x,
      minY: point.y,
      maxX: point.x,
      maxY: point.y
    };
  }

  return {
    minX: Math.min(bounds.minX, point.x),
    minY: Math.min(bounds.minY, point.y),
    maxX: Math.max(bounds.maxX, point.x),
    maxY: Math.max(bounds.maxY, point.y)
  };
}

function normalizeWheelDelta(event) {
  if (event.deltaMode === 1) {
    return event.deltaY * 16;
  }

  if (event.deltaMode === 2) {
    return event.deltaY * 100;
  }

  return event.deltaY;
}

function normalizeGrainDirection(direction) {
  const normalized = String(direction || "none").toLowerCase();
  return normalized === "globalx" || normalized === "globaly" ? normalized : "none";
}

function normalizeOptionalDegrees(degrees) {
  if (degrees === null || degrees === undefined || (typeof degrees === "string" && degrees.trim() === "")) {
    return null;
  }

  const value = Number(degrees);
  return Number.isFinite(value) ? value : null;
}

function normalizePolarSnapIncrement(incrementDegrees) {
  const parsed = Number(incrementDegrees);
  if (!Number.isFinite(parsed) || parsed <= 0 || parsed > 180) {
    return 15;
  }

  return parsed;
}

function normalizeToolName(toolName) {
  return String(toolName || "select").replace(/[-_\s]/g, "").toLowerCase();
}

function getSketchCreationTool(state) {
  switch (normalizeToolName(state.activeTool)) {
    case "point":
      return "point";
    case "line":
      return "line";
    case "midpointline":
      return "midpointline";
    case "twopointrectangle":
      return "twopointrectangle";
    case "centerrectangle":
      return "centerrectangle";
    case "alignedrectangle":
      return "alignedrectangle";
    case "centercircle":
      return "centercircle";
    case "threepointcircle":
      return "threepointcircle";
    case "ellipse":
      return "ellipse";
    case "threepointarc":
      return "threepointarc";
    case "tangentarc":
      return "tangentarc";
    case "centerpointarc":
      return "centerpointarc";
    case "ellipticalarc":
      return "ellipticalarc";
    case "conic":
      return "conic";
    case "inscribedpolygon":
      return "inscribedpolygon";
    case "circumscribedpolygon":
      return "circumscribedpolygon";
    case "spline":
      return "spline";
    case "bezier":
      return "bezier";
    case "splinecontrolpoint":
      return "splinecontrolpoint";
    case "slot":
      return "slot";
    default:
      return null;
  }
}

function getModifyTool(state) {
  switch (normalizeToolName(state && state.activeTool)) {
    case "addsplinepoint":
      return "addsplinepoint";
    case "offset":
      return "offset";
    case "translate":
      return "translate";
    case "rotate":
      return "rotate";
    case "scale":
      return "scale";
    case "mirror":
      return "mirror";
    case "linearpattern":
      return "linearpattern";
    case "circularpattern":
      return "circularpattern";
    default:
      return null;
  }
}

function getConstraintTool(state) {
  const tool = normalizeToolName(state && state.activeTool);
  switch (tool) {
    case "coincident":
    case "concentric":
    case "parallel":
    case "tangent":
    case "normal":
    case "symmetric":
    case "horizontal":
    case "vertical":
    case "perpendicular":
    case "equal":
    case "midpoint":
    case "fix":
      return tool;
    default:
      return null;
  }
}

export function getSketchToolPointCount(tool) {
  switch (tool) {
    case "point":
      return 1;
    case "ellipticalarc":
      return 4;
    case "spline":
    case "splinecontrolpoint":
      return Number.MAX_SAFE_INTEGER;
    case "alignedrectangle":
    case "threepointcircle":
    case "ellipse":
    case "threepointarc":
    case "tangentarc":
    case "centerpointarc":
    case "conic":
    case "slot":
      return 3;
    default:
      return 2;
  }
}

export function getModifyToolPointCount(tool) {
  switch (tool) {
    case "addsplinepoint":
    case "offset":
      return 1;
    case "rotate":
    case "scale":
    case "circularpattern":
      return 3;
    default:
      return 2;
  }
}

function isPowerTrimTool(state) {
  return normalizeToolName(state && state.activeTool) === "powertrim";
}

function isSplitAtPointTool(state) {
  return normalizeToolName(state && state.activeTool) === "splitatpoint";
}

function isConstructionTool(state) {
  return normalizeToolName(state && state.activeTool) === "construction";
}

function isDimensionTool(state) {
  return normalizeToolName(state && state.activeTool) === "dimension";
}

export function getSplitAtPointRequest(state, screenPoint) {
  if (!isSplitAtPointTool(state)) {
    return null;
  }

  const target = findNearestTarget(state, screenPoint);
  const point = getTargetSplitPoint(target);
  if (!target || !point) {
    return null;
  }

  return {
    targetKey: target.key,
    point
  };
}

export function getPowerTrimRequest(state, screenPoint) {
  if (!isPowerTrimTool(state)) {
    return null;
  }

  const target = findNearestPowerTrimTarget(state, screenPoint);
  const rawPoint = screenToWorld(state, screenPoint);
  const point = getPowerTrimPickPoint(target, rawPoint);
  const targetKey = target && target.kind === "entity"
    ? target.key
    : target && (target.kind === "point" || target.kind === "segment")
      ? target.entityId
      : null;
  if (!target || target.dynamic || !targetKey || !point) {
    return null;
  }

  return {
    targetKey,
    point
  };
}

export function getPowerTrimRequestMode(state, screenPoint) {
  if (!isPowerTrimTool(state)) {
    return null;
  }

  const target = findNearestPowerTrimTarget(state, screenPoint);
  const rawPoint = screenToWorld(state, screenPoint);
  const point = getPowerTrimPickPoint(target, rawPoint);
  const targetKey = target && target.kind === "entity"
    ? target.key
    : target && (target.kind === "point" || target.kind === "segment")
      ? target.entityId
      : null;
  if (!target || target.dynamic || !targetKey || !point) {
    return null;
  }

  return isPowerTrimExtendPick(target, rawPoint) ? "extend" : "trim";
}

function getPowerTrimHoverModeForState(state) {
  return isPowerTrimTool(state) && state.pointerScreenPoint
    ? getPowerTrimRequestMode(state, state.pointerScreenPoint)
    : null;
}

function getPowerTrimPickPoint(target, rawPoint) {
  if (!target) {
    return rawPoint;
  }

  if (isPowerTrimExtendPick(target, rawPoint)) {
    return rawPoint;
  }

  return target.snapPoint || rawPoint;
}

function isPowerTrimExtendPick(target, rawPoint) {
  return Boolean(target && target.snapPoint && isOffEndOpenPathPowerTrimPick(target, rawPoint));
}

function isOffEndOpenPathPowerTrimPick(target, rawPoint) {
  if (!rawPoint || !target || !target.entity) {
    return false;
  }

  const kind = getEntityKind(target.entity);
  if (kind === "arc" && target.kind === "entity") {
    return isOffEndArcPowerTrimPick(target.entity, rawPoint);
  }

  if (kind === "ellipse" && target.kind === "entity") {
    return isOffEndEllipsePowerTrimPick(target.entity, rawPoint);
  }

  const points = getEntityPoints(target.entity);
  if (points.length < 2) {
    return false;
  }

  if (kind === "line" && target.kind === "entity") {
    const projection = closestPointOnWorldSegment(rawPoint, points[0], points[1]);
    return projection
      && (projection.parameter < -WORLD_GEOMETRY_TOLERANCE
        || projection.parameter > 1 + WORLD_GEOMETRY_TOLERANCE);
  }

  if (kind === "spline" && target.kind === "entity") {
    return isOffEndPointSequencePowerTrimPick(points, rawPoint);
  }

  if (kind !== "polyline" || target.kind !== "segment") {
    return false;
  }

  const segmentIndex = Number(target.segmentIndex);
  if (!Number.isInteger(segmentIndex) || segmentIndex < 0 || segmentIndex >= points.length - 1) {
    return false;
  }

  const projection = closestPointOnWorldSegment(rawPoint, points[segmentIndex], points[segmentIndex + 1]);
  if (!projection) {
    return false;
  }

  if (segmentIndex === 0 && projection.parameter < -WORLD_GEOMETRY_TOLERANCE) {
    return true;
  }

  return projection
    && segmentIndex === points.length - 2
    && projection.parameter > 1 + WORLD_GEOMETRY_TOLERANCE;
}

function isOffEndArcPowerTrimPick(entity, rawPoint) {
  const center = getEntityCenter(entity);
  const radius = getEntityRadius(entity);
  if (!center || !isFinitePositive(radius)) {
    return false;
  }

  const startAngle = getEntityStartAngle(entity);
  const sweep = getPositiveSweepDegrees(startAngle, getEntityEndAngle(entity));
  if (sweep >= FULL_CIRCLE_DEGREES) {
    return false;
  }

  const distance = distanceBetweenWorldPoints(center, rawPoint);
  if (distance <= WORLD_GEOMETRY_TOLERANCE) {
    return false;
  }

  const rawAngle = radiansToDegrees(Math.atan2(rawPoint.y - center.y, rawPoint.x - center.x));
  return isParameterOutsideOpenSweep(startAngle, rawAngle, sweep);
}

function isOffEndEllipsePowerTrimPick(entity, rawPoint) {
  const ellipse = getEllipseFromEntity(entity);
  if (!ellipse) {
    return false;
  }

  const sweep = getPositiveSweepDegrees(ellipse.startParameterDegrees, ellipse.endParameterDegrees);
  if (sweep >= FULL_CIRCLE_DEGREES) {
    return false;
  }

  const offset = subtractPoints(rawPoint, ellipse.center);
  const localX = dotPoints(offset, ellipse.majorUnit) / ellipse.majorLength;
  const localY = dotPoints(offset, ellipse.minorUnit) / ellipse.minorLength;
  if (Math.hypot(localX, localY) <= WORLD_GEOMETRY_TOLERANCE) {
    return false;
  }

  const rawParameter = radiansToDegrees(Math.atan2(localY, localX));
  return isParameterOutsideOpenSweep(ellipse.startParameterDegrees, rawParameter, sweep);
}

function isParameterOutsideOpenSweep(startParameterDegrees, rawParameterDegrees, sweepDegrees) {
  const delta = getCounterClockwiseDeltaDegrees(startParameterDegrees, rawParameterDegrees);
  return delta > sweepDegrees + WORLD_GEOMETRY_TOLERANCE;
}

function isOffEndPointSequencePowerTrimPick(points, rawPoint) {
  if (!Array.isArray(points) || points.length < 2 || !rawPoint) {
    return false;
  }

  const firstProjection = closestPointOnWorldSegment(rawPoint, points[0], points[1]);
  if (firstProjection && firstProjection.parameter < -WORLD_GEOMETRY_TOLERANCE) {
    return true;
  }

  const lastProjection = closestPointOnWorldSegment(rawPoint, points[points.length - 2], points[points.length - 1]);
  return lastProjection && lastProjection.parameter > 1 + WORLD_GEOMETRY_TOLERANCE;
}

function startPowerTrimDrag(state, candidate, screenPoint) {
  state.powerTrimDrag = {
    pointerId: candidate.pointerId,
    points: [candidate.screenPoint]
  };
  updatePowerTrimDrag(state, screenPoint);
  setHoveredTarget(state, null);
}

function updatePowerTrimDrag(state, screenPoint) {
  if (!state.powerTrimDrag) {
    return;
  }

  const points = state.powerTrimDrag.points;
  const lastPoint = points[points.length - 1];
  if (!lastPoint || distanceBetweenScreenPoints(lastPoint, screenPoint) >= POWER_TRIM_PATH_MIN_SCREEN_DISTANCE) {
    points.push(screenPoint);
  }
}

export function getPowerTrimCrossingRequests(state, screenPoints) {
  if (!isPowerTrimTool(state) || !Array.isArray(screenPoints) || screenPoints.length < 2) {
    return [];
  }

  const requestsByTarget = new Map();
  for (let index = 1; index < screenPoints.length; index += 1) {
    addPowerTrimCrossingRequestsForScreenSegment(
      state,
      screenPoints[index - 1],
      screenPoints[index],
      requestsByTarget);
  }

  return Array.from(requestsByTarget.values());
}

function addPowerTrimCrossingRequestsForScreenSegment(state, pathStart, pathEnd, requestsByTarget) {
  if (distanceBetweenScreenPoints(pathStart, pathEnd) <= WORLD_GEOMETRY_TOLERANCE) {
    return;
  }

  for (const entity of getDocumentEntities(state.document)) {
    if (!isPowerTrimCrossingEntity(entity)) {
      continue;
    }

    const target = createEntityTarget(entity);
    if (!target || requestsByTarget.has(target.key)) {
      continue;
    }

    const segments = getEntityScreenSegments(state, entity);
    for (const segment of segments) {
      const intersection = getScreenSegmentIntersectionPoint(pathStart, pathEnd, segment.start, segment.end);
      if (!intersection) {
        continue;
      }

      requestsByTarget.set(target.key, {
        targetKey: target.key,
        point: screenToWorld(state, intersection)
      });
      break;
    }
  }
}

function isPowerTrimCrossingEntity(entity) {
  const kind = getEntityKind(entity);
  return kind === "line"
    || kind === "polyline"
    || kind === "circle"
    || kind === "arc"
    || kind === "ellipse"
    || kind === "spline"
    || kind === "polygon";
}

function getScreenSegmentIntersectionPoint(firstStart, firstEnd, secondStart, secondEnd) {
  const firstDelta = {
    x: firstEnd.x - firstStart.x,
    y: firstEnd.y - firstStart.y
  };
  const secondDelta = {
    x: secondEnd.x - secondStart.x,
    y: secondEnd.y - secondStart.y
  };
  const denominator = crossScreen(firstDelta, secondDelta);
  if (Math.abs(denominator) <= 0.000001) {
    return null;
  }

  const offset = {
    x: secondStart.x - firstStart.x,
    y: secondStart.y - firstStart.y
  };
  const firstParameter = crossScreen(offset, secondDelta) / denominator;
  const secondParameter = crossScreen(offset, firstDelta) / denominator;
  if (firstParameter < -0.000001
    || firstParameter > 1.000001
    || secondParameter < -0.000001
    || secondParameter > 1.000001) {
    return null;
  }

  return {
    x: firstStart.x + firstDelta.x * firstParameter,
    y: firstStart.y + firstDelta.y * firstParameter
  };
}

function crossScreen(first, second) {
  return first.x * second.y - first.y * second.x;
}

export function getConstructionToggleRequest(state, screenPoint) {
  if (!isConstructionTool(state)) {
    return null;
  }

  const target = findNearestTarget(state, screenPoint);
  if (!target || target.dynamic || !target.key) {
    return null;
  }

  return {
    targetKey: target.key
  };
}

function getTargetSplitPoint(target) {
  if (!target) {
    return null;
  }

  if (target.kind === "point" && target.point) {
    return target.point;
  }

  return target.snapPoint || null;
}

function flattenPointCoordinates(points) {
  return points.flatMap(point => [point.x, point.y]);
}

function isPointSelectionKey(selectionKey) {
  return String(selectionKey || "").includes(POINT_KEY_SEPARATOR);
}

function capturePointer(canvas, pointerId) {
  if (typeof canvas.setPointerCapture !== "function") {
    return;
  }

  try {
    canvas.setPointerCapture(pointerId);
  } catch {
    // Pointer capture can fail if the browser has already cancelled the pointer.
  }
}

function releasePointer(canvas, pointerId) {
  if (typeof canvas.releasePointerCapture !== "function") {
    return;
  }

  try {
    canvas.releasePointerCapture(pointerId);
  } catch {
    // Pointer capture can fail if the browser has already released the pointer.
  }
}

function focusCanvas(canvas) {
  canvas.dataset.programmaticFocus = "true";
  focusElement(canvas);
}

function focusElement(element) {
  if (!element || typeof element.focus !== "function") {
    return;
  }

  try {
    element.focus({ preventScroll: true });
  } catch {
    element.focus();
  }
}

function invokeDotNet(state, methodName, ...args) {
  if (!state.dotnetRef || typeof state.dotnetRef.invokeMethodAsync !== "function") {
    state.canvas.dataset.lastDotnetCallback = `${methodName}:missing`;
    return null;
  }

  state.canvas.dataset.lastDotnetCallback = `${methodName}:pending`;
  const invocation = state.dotnetRef.invokeMethodAsync(methodName, ...args);
  if (invocation && typeof invocation.catch === "function") {
    invocation.then(() => {
      state.canvas.dataset.lastDotnetCallback = `${methodName}:ok`;
    }).catch(error => {
      state.canvas.dataset.lastDotnetCallback = `${methodName}:error`;
      console.error(`DXFER canvas callback ${methodName} failed.`, error);
    });
  }

  return invocation;
}

function getDocumentEntities(document) {
  const entities = readProperty(document, "entities", "Entities");
  return Array.isArray(entities) ? entities : [];
}

function getDocumentDimensions(document) {
  const dimensions = readProperty(document, "dimensions", "Dimensions");
  return Array.isArray(dimensions) ? dimensions : [];
}

function getDocumentConstraints(document) {
  const constraints = readProperty(document, "constraints", "Constraints");
  return Array.isArray(constraints) ? constraints : [];
}

function getDocumentBounds(document) {
  const entities = getDocumentEntities(document);
  if (entities.length === 0) {
    return null;
  }

  const dtoBounds = readBounds(readProperty(document, "bounds", "Bounds"));
  if (dtoBounds) {
    return dtoBounds;
  }

  return computeEntityBounds(entities);
}

function computeEntityBounds(entities) {
  let bounds = null;

  for (const entity of entities) {
    for (const point of getEntityBoundsPoints(entity)) {
      bounds = includeBoundsPoint(bounds, point);
    }
  }

  return bounds;
}

function getEntityBoundsPoints(entity) {
  const kind = getEntityKind(entity);

  if (kind === "point") {
    const point = getPointEntityLocation(entity);
    return point ? [point] : [];
  }

  if (kind === "line" || kind === "polyline" || kind === "spline") {
    return getEntityPoints(entity);
  }

  if (kind === "circle") {
    const center = getEntityCenter(entity);
    const radius = getEntityRadius(entity);

    if (!center || !isFinitePositive(radius)) {
      return [];
    }

    return [
      { x: center.x - radius, y: center.y - radius },
      { x: center.x + radius, y: center.y + radius }
    ];
  }

  if (kind === "arc") {
    return getArcWorldPoints(entity);
  }

  if (kind === "ellipse") {
    return getEllipseWorldPointsFromEntity(entity);
  }

  return [];
}

function includeBoundsPoint(bounds, point) {
  if (!point) {
    return bounds;
  }

  if (!bounds) {
    return {
      minX: point.x,
      minY: point.y,
      maxX: point.x,
      maxY: point.y
    };
  }

  return {
    minX: Math.min(bounds.minX, point.x),
    minY: Math.min(bounds.minY, point.y),
    maxX: Math.max(bounds.maxX, point.x),
    maxY: Math.max(bounds.maxY, point.y)
  };
}

function readBounds(value) {
  if (!value) {
    return null;
  }

  const minX = Number(readProperty(value, "minX", "MinX"));
  const minY = Number(readProperty(value, "minY", "MinY"));
  const maxX = Number(readProperty(value, "maxX", "MaxX"));
  const maxY = Number(readProperty(value, "maxY", "MaxY"));

  if (![minX, minY, maxX, maxY].every(Number.isFinite)) {
    return null;
  }

  return {
    minX: Math.min(minX, maxX),
    minY: Math.min(minY, maxY),
    maxX: Math.max(minX, maxX),
    maxY: Math.max(minY, maxY)
  };
}

function getEntityId(entity) {
  const id = readProperty(entity, "id", "Id");
  return id === null || id === undefined ? null : String(id);
}

function getEntityKind(entity) {
  const kind = readProperty(entity, "kind", "Kind");
  return kind === null || kind === undefined ? "" : String(kind).toLowerCase();
}

function getEntityLineTypeName(entity) {
  const lineTypeName = readProperty(entity, "lineTypeName", "LineTypeName");
  return lineTypeName === null || lineTypeName === undefined ? "" : String(lineTypeName);
}

function getEntityPoints(entity) {
  const rawPoints = readProperty(entity, "points", "Points");

  if (!Array.isArray(rawPoints)) {
    return [];
  }

  return rawPoints
    .map(readPoint)
    .filter(point => point !== null);
}

function getPointEntityLocation(entity) {
  const points = getEntityPoints(entity);
  return points.length > 0
    ? points[0]
    : getEntityCenter(entity);
}

function getEntityCenter(entity) {
  return readPoint(readProperty(entity, "center", "Center"));
}

function getEntityRadius(entity) {
  return Number(readProperty(entity, "radius", "Radius"));
}

function getEntityMajorAxisEndPoint(entity) {
  return readPoint(readProperty(entity, "majorAxisEndPoint", "MajorAxisEndPoint"));
}

function getEntityMinorRadiusRatio(entity) {
  return Number(readProperty(entity, "minorRadiusRatio", "MinorRadiusRatio"));
}

function getSketchItemId(item) {
  const id = readProperty(item, "id", "Id");
  return id === null || id === undefined ? "" : String(id);
}

function getSketchItemKind(item) {
  const kind = readProperty(item, "kind", "Kind");
  return kind === null || kind === undefined ? "" : String(kind).replace(/[\s_-]/g, "").toLowerCase();
}

function getSketchReferenceKeys(item) {
  const referenceKeys = readProperty(item, "referenceKeys", "ReferenceKeys");
  return Array.isArray(referenceKeys)
    ? referenceKeys.map(key => String(key))
    : [];
}

function getSketchAffectedReferenceKeys(item) {
  const affectedReferenceKeys = readProperty(item, "affectedReferenceKeys", "AffectedReferenceKeys");
  if (Array.isArray(affectedReferenceKeys) && affectedReferenceKeys.length > 0) {
    return affectedReferenceKeys.map(key => String(key));
  }

  return getSketchReferenceKeys(item);
}

function getSketchItemState(item) {
  const state = readProperty(item, "state", "State");
  return state === null || state === undefined ? "" : String(state).toLowerCase();
}

function getSketchConstraintState(item) {
  return getSketchItemState(item);
}

export function getSketchDimensionState(item) {
  return getSketchItemState(item);
}

export function getSketchDiagnosticEntityIds(document) {
  const entityIds = new Set();
  const diagnosticItems = [
    ...getDocumentConstraints(document),
    ...getDocumentDimensions(document)
  ];

  for (const item of diagnosticItems) {
    if (getSketchItemState(item) !== "unsatisfied") {
      continue;
    }

    for (const referenceKey of getSketchAffectedReferenceKeys(item)) {
      const reference = parseSketchReference(referenceKey);
      if (reference && reference.entityId) {
        entityIds.add(reference.entityId);
      }
    }
  }

  return entityIds;
}

function resolveSketchReferencePoint(state, referenceKey) {
  if (referenceKey === "$origin:center") return { x: 0, y: 0 };
  const pointTarget = parsePointTargetKey(state, String(referenceKey || ""));
  if (pointTarget) {
    if (getEntityKind(pointTarget.entity) === "spline") {
      return resolveCurrentPointTargetPoint(pointTarget.entity, pointTarget.label, null);
    }
    if (getEntityKind(pointTarget.entity) === "polyline") {
      const label = /^(vertex|mid)-(\d+)$/i.exec(pointTarget.label);
      const points = getEntityPoints(pointTarget.entity);
      if (!label) return null;
      const index = Number(label[2]), isMidpoint = label[1].toLowerCase() === "mid";
      if (!Number.isSafeInteger(index) || index < 0 || index >= points.length - (isMidpoint ? 1 : 0)) return null;
      return isMidpoint ? midpoint(points[index], points[index + 1]) : points[index];
    }
    return pointTarget.point;
  }

  const reference = parseSketchReference(referenceKey);
  if (!reference) {
    return null;
  }
  if (reference.target === "mid") return getPreviewReferencePoint(state.document, reference);

  const entity = findDocumentEntity(state, reference.entityId);
  if (!entity) {
    return null;
  }

  if (Number.isInteger(reference.segmentIndex)) {
    const points = getEntityPoints(entity);
    if (reference.segmentIndex < 0 || reference.segmentIndex >= points.length - 1) {
      return null;
    }

    if (reference.target === "start") {
      return points[reference.segmentIndex] || null;
    }

    if (reference.target === "end") {
      return points[reference.segmentIndex + 1] || null;
    }

    return null;
  }

  switch (getEntityKind(entity)) {
    case "point":
      return getPointEntityLocation(entity);
    case "spline":
      return getPreviewReferencePoint(state.document, reference);
    case "line": {
      const points = getEntityPoints(entity);
      if (reference.target === "start") {
        return points[0] || null;
      }

      if (reference.target === "end") {
        return points[1] || null;
      }

      return null;
    }
    case "circle":
    case "arc":
    case "polygon":
    case "ellipse":
      return reference.target === "center" ? getEntityCenter(entity) : null;
    default:
      return null;
  }
}

function resolveSketchLineReference(state, referenceKey) {
  const reference = parseSketchReference(referenceKey);
  if (!reference) {
    return null;
  }

  const entity = findDocumentEntity(state, reference.entityId);
  if (!entity) {
    return null;
  }

  if (Number.isInteger(reference.segmentIndex)) {
    if (reference.target !== "entity") {
      return null;
    }

    const points = getEntityPoints(entity);
    const segmentIndex = reference.segmentIndex;
    return segmentIndex >= 0 && segmentIndex < points.length - 1
      ? { start: points[segmentIndex], end: points[segmentIndex + 1] }
      : null;
  }

  if (getEntityKind(entity) !== "line") {
    return null;
  }

  const points = getEntityPoints(entity);
  return points.length >= 2
    ? { start: points[0], end: points[1] }
    : null;
}

function resolveSketchEntityAnchorPoint(state, referenceKey) {
  const reference = parseSketchReference(referenceKey);
  if (!reference) {
    return null;
  }

  const entity = findDocumentEntity(state, reference.entityId);
  if (!entity) {
    return null;
  }

  if (Number.isInteger(reference.segmentIndex)) {
    const line = resolveSketchLineReference(state, referenceKey);
    return line ? midpoint(line.start, line.end) : null;
  }

  switch (getEntityKind(entity)) {
    case "point":
      return getPointEntityLocation(entity);
    case "line": {
      const points = getEntityPoints(entity);
      return points.length >= 2 ? midpoint(points[0], points[1]) : null;
    }
    case "polyline":
    case "polygon":
    case "spline": {
      const points = getEntityPoints(entity);
      if (points.length === 0) {
        return null;
      }

      const sum = points.reduce((total, point) => ({
        x: total.x + point.x,
        y: total.y + point.y
      }), { x: 0, y: 0 });
      return {
        x: sum.x / points.length,
        y: sum.y / points.length
      };
    }
    case "circle":
    case "arc":
    case "ellipse":
      return getEntityCenter(entity);
    default:
      return null;
  }
}

function resolveSketchCircleLikeReference(state, referenceKey) {
  const reference = parseSketchReference(referenceKey);
  if (!reference || reference.target === "center" || Number.isInteger(reference.segmentIndex)) {
    return null;
  }

  const entity = findDocumentEntity(state, reference.entityId);
  if (!entity
    || (getEntityKind(entity) !== "circle"
      && getEntityKind(entity) !== "arc"
      && getEntityKind(entity) !== "polygon")) {
    return null;
  }

  const center = getEntityCenter(entity);
  const radius = getEntityRadius(entity);
  if (!center || !isFinitePositive(radius)) {
    return null;
  }

  return getEntityKind(entity) === "arc"
    ? {
      center,
      radius,
      startAngleDegrees: getEntityStartAngle(entity),
      endAngleDegrees: getEntityEndAngle(entity)
    }
    : { center, radius };
}

function resolveSketchArcAngleReference(state, referenceKey) {
  const reference = parseSketchReference(referenceKey);
  if (!reference || reference.target === "center" || Number.isInteger(reference.segmentIndex)) {
    return null;
  }

  const entity = findDocumentEntity(state, reference.entityId);
  if (!entity || getEntityKind(entity) !== "arc") {
    return null;
  }

  const center = getEntityCenter(entity);
  const radius = getEntityRadius(entity);
  if (!center || !isFinitePositive(radius)) {
    return null;
  }

  const startAngleDegrees = getEntityStartAngle(entity);
  const endAngleDegrees = getEntityEndAngle(entity);
  return {
    center,
    radius,
    startAngleDegrees,
    endAngleDegrees,
    firstLine: {
      start: center,
      end: pointOnCircle(center, radius, startAngleDegrees)
    },
    secondLine: {
      start: center,
      end: pointOnCircle(center, radius, endAngleDegrees)
    }
  };
}

function parseSketchReference(referenceKey) {
  const key = String(referenceKey || "").trim();
  if (!key) {
    return null;
  }

  const pointSeparatorIndex = key.indexOf(POINT_KEY_SEPARATOR);
  if (pointSeparatorIndex >= 0) {
    const entityId = key.slice(0, pointSeparatorIndex);
    const tail = key.slice(pointSeparatorIndex + POINT_KEY_SEPARATOR.length);
    const label = tail.split("|")[0] || "";
    const vertex = /^vertex-(\d+)$/i.exec(label);
    if (vertex && Number.isSafeInteger(Number(vertex[1]))) {
      const index = Number(vertex[1]);
      return { entityId, segmentIndex: Math.max(0, index - 1), target: index === 0 ? "start" : "end" };
    }
    return {
      entityId,
      target: label === "mid" ? "entity" : normalizeSketchReferenceTarget(label)
    };
  }

  const targetSeparatorIndex = key.lastIndexOf(":");
  const baseKey = targetSeparatorIndex > 0 && targetSeparatorIndex < key.length - 1
    ? key.slice(0, targetSeparatorIndex)
    : key;
  const segmentReference = parseSegmentReferenceKey(baseKey);
  const target = targetSeparatorIndex > 0 && targetSeparatorIndex < key.length - 1
    ? normalizeSketchReferenceTarget(key.slice(targetSeparatorIndex + 1))
    : "entity";
  if (segmentReference) {
    return {
      entityId: segmentReference.entityId,
      segmentIndex: segmentReference.segmentIndex,
      target
    };
  }

  if (targetSeparatorIndex > 0 && targetSeparatorIndex < key.length - 1) {
    return {
      entityId: key.slice(0, targetSeparatorIndex),
      target
    };
  }

  return {
    entityId: key,
    target: "entity"
  };
}

function parseSegmentReferenceKey(key) {
  const separatorIndex = String(key || "").indexOf(SEGMENT_KEY_SEPARATOR);
  if (separatorIndex < 0) {
    return null;
  }

  const entityId = key.slice(0, separatorIndex);
  const segmentIndex = Number(key.slice(separatorIndex + SEGMENT_KEY_SEPARATOR.length));
  if (!entityId || !Number.isInteger(segmentIndex)) {
    return null;
  }

  return { entityId, segmentIndex };
}

function getSketchReferenceBaseKey(reference) {
  if (!reference) {
    return "";
  }

  return Number.isInteger(reference.segmentIndex)
    ? `${reference.entityId}${SEGMENT_KEY_SEPARATOR}${reference.segmentIndex}`
    : reference.entityId;
}

function normalizeSketchReferenceTarget(target) {
  const normalized = String(target || "").toLowerCase();
  if (normalized === "start" || normalized === "end" || normalized === "center" || normalized === "mid") {
    return normalized;
  }

  return "entity";
}

function findDocumentEntity(state, entityId) {
  return getDocumentEntities(state.document)
    .find(entity => StringComparer(getEntityId(entity), entityId)) || null;
}

function getEntityStartAngle(entity) {
  const value = Number(readProperty(entity, "startAngleDegrees", "StartAngleDegrees"));
  if (Number.isFinite(value)) {
    return value;
  }

  const parameterValue = Number(readProperty(entity, "startParameterDegrees", "StartParameterDegrees"));
  return Number.isFinite(parameterValue) ? parameterValue : 0;
}

function getEntityEndAngle(entity) {
  const value = Number(readProperty(entity, "endAngleDegrees", "EndAngleDegrees"));
  if (Number.isFinite(value)) {
    return value;
  }

  const parameterValue = Number(readProperty(entity, "endParameterDegrees", "EndParameterDegrees"));
  return Number.isFinite(parameterValue) ? parameterValue : FULL_CIRCLE_DEGREES;
}

function readPoint(value) {
  if (!value) {
    return null;
  }

  const x = Number(readProperty(value, "x", "X"));
  const y = Number(readProperty(value, "y", "Y"));

  if (!Number.isFinite(x) || !Number.isFinite(y)) {
    return null;
  }

  return { x, y };
}

function readProperty(value, camelName, pascalName) {
  if (!value) {
    return undefined;
  }

  return value[camelName] ?? value[pascalName];
}

function getArcWorldPoints(entity) {
  const center = getEntityCenter(entity);
  const radius = getEntityRadius(entity);

  if (!center || !isFinitePositive(radius)) {
    return [];
  }

  const startAngle = getEntityStartAngle(entity);
  const sweep = getPositiveSweepDegrees(startAngle, getEntityEndAngle(entity));
  const segmentCount = Math.max(8, Math.ceil(sweep / 8));
  const points = [];

  for (let index = 0; index <= segmentCount; index += 1) {
    const angle = startAngle + sweep * (index / segmentCount);
    points.push(pointOnCircle(center, radius, angle));
  }

  return points;
}

function getArcEndpointWorldPoints(entity) {
  const center = getEntityCenter(entity);
  const radius = getEntityRadius(entity);

  if (!center || !isFinitePositive(radius)) {
    return [];
  }

  return [
    pointOnCircle(center, radius, getEntityStartAngle(entity)),
    pointOnCircle(center, radius, getEntityEndAngle(entity))
  ];
}

export function applyPolarSnapIfRequested(state, point, tool, event) {
  if (!supportsPolarSnap(tool)
    || !state.toolDraft
    || state.toolDraft.points.length === 0) {
    return point;
  }

  const anchor = getPolarSnapAnchor(state, tool);
  const distance = distanceBetweenWorldPoints(anchor, point);
  if (distance <= WORLD_GEOMETRY_TOLERANCE) {
    return point;
  }

  const rawAngle = radiansToDegrees(Math.atan2(point.y - anchor.y, point.x - anchor.x));
  if (!event || !event.shiftKey) {
    const scale = Math.max(MIN_VIEW_SCALE, Number(state.view && state.view.scale) || 1);
    const horizontalDistance = Math.abs(point.y - anchor.y) * scale;
    const verticalDistance = Math.abs(point.x - anchor.x) * scale;
    if (Math.min(horizontalDistance, verticalDistance) > ORTHO_POLAR_SNAP_TOLERANCE) {
      return point;
    }

    const snappedAngle = horizontalDistance <= verticalDistance
      ? (point.x >= anchor.x ? 0 : 180)
      : (point.y >= anchor.y ? 90 : -90);
    return pointOnCircle(anchor, distance, snappedAngle);
  }

  const increment = normalizePolarSnapIncrement(state.polarSnapIncrementDegrees);
  const snappedAngle = Math.round(rawAngle / increment) * increment;
  return pointOnCircle(anchor, distance, snappedAngle);
}

function supportsPolarSnap(tool) {
  return tool === "line"
    || tool === "alignedrectangle"
    || tool === "ellipse"
    || tool === "ellipticalarc"
    || tool === "midpointline"
    || tool === "inscribedpolygon"
    || tool === "circumscribedpolygon"
    || tool === "rotate";
}

function getPolarSnapAnchor(state, tool) {
  const points = state && state.toolDraft && Array.isArray(state.toolDraft.points)
    ? state.toolDraft.points
    : [];
  if (tool === "alignedrectangle" && points.length >= 2) {
    return points[points.length - 1];
  }

  return points[0];
}

function pointOnCircle(center, radius, angleDegrees) {
  const radians = degreesToRadians(angleDegrees);
  return {
    x: center.x + Math.cos(radians) * radius,
    y: center.y + Math.sin(radians) * radius
  };
}

function pointFromAngleDelta(center, reference, angleDegrees) {
  const radius = distanceBetweenWorldPoints(center, reference);
  if (radius <= WORLD_GEOMETRY_TOLERANCE) {
    return null;
  }

  const referenceAngle = radiansToDegrees(Math.atan2(reference.y - center.y, reference.x - center.x));
  return pointOnCircle(center, radius, referenceAngle + angleDegrees);
}

function getSignedAngleDeltaDegrees(center, reference, target) {
  if (!center || !reference || !target) {
    return 0;
  }

  const first = subtractPoints(reference, center);
  const second = subtractPoints(target, center);
  const firstLength = Math.hypot(first.x, first.y);
  const secondLength = Math.hypot(second.x, second.y);
  if (firstLength <= WORLD_GEOMETRY_TOLERANCE || secondLength <= WORLD_GEOMETRY_TOLERANCE) {
    return 0;
  }

  return radiansToDegrees(Math.atan2(
    crossPoints(first, second),
    dotPoints(first, second)));
}

export function getEllipseFromPoints(center, majorPoint, minorPoint, endParameterPoint = null) {
  if (!center || !majorPoint || !minorPoint) {
    return null;
  }

  const majorVector = subtractPoints(majorPoint, center);
  const majorLength = Math.hypot(majorVector.x, majorVector.y);
  if (majorLength <= WORLD_GEOMETRY_TOLERANCE) {
    return null;
  }

  const majorUnit = {
    x: majorVector.x / majorLength,
    y: majorVector.y / majorLength
  };
  const minorUnit = {
    x: -majorUnit.y,
    y: majorUnit.x
  };
  const minorOffset = subtractPoints(minorPoint, center);
  const minorLength = Math.abs(dotPoints(minorOffset, minorUnit));
  if (minorLength <= WORLD_GEOMETRY_TOLERANCE) {
    return null;
  }

  const ellipse = {
    center,
    majorPoint,
    majorVector,
    majorUnit,
    majorLength,
    minorUnit,
    minorLength,
    minorRadiusRatio: minorLength / majorLength,
    startParameterDegrees: 0,
    endParameterDegrees: 360
  };

  if (endParameterPoint) {
    ellipse.endParameterDegrees = getEllipseParameterDegrees(ellipse, endParameterPoint);
  }

  return ellipse;
}

export function getEllipseAxisDiameterPoints(ellipse, axis) {
  if (!ellipse || !ellipse.center) {
    return null;
  }

  const normalizedAxis = String(axis || "").toLowerCase();
  const unit = normalizedAxis === "minor" ? ellipse.minorUnit : ellipse.majorUnit;
  const length = normalizedAxis === "minor" ? ellipse.minorLength : ellipse.majorLength;
  if (!unit || !isFinitePositive(length)) {
    return null;
  }

  return {
    start: {
      x: ellipse.center.x - unit.x * length,
      y: ellipse.center.y - unit.y * length
    },
    end: {
      x: ellipse.center.x + unit.x * length,
      y: ellipse.center.y + unit.y * length
    }
  };
}

export function getCenteredAxisDiameterPoints(center, axisPoint) {
  if (!center || !axisPoint) {
    return null;
  }

  const vector = subtractPoints(axisPoint, center);
  if (Math.hypot(vector.x, vector.y) <= WORLD_GEOMETRY_TOLERANCE) {
    return null;
  }

  return {
    start: {
      x: center.x - vector.x,
      y: center.y - vector.y
    },
    end: {
      x: center.x + vector.x,
      y: center.y + vector.y
    }
  };
}

function getEllipseFromEntity(entity) {
  const center = getEntityCenter(entity);
  const majorAxisEndPoint = getEntityMajorAxisEndPoint(entity);
  const minorRatio = getEntityMinorRadiusRatio(entity);
  if (!center || !majorAxisEndPoint || !Number.isFinite(minorRatio) || minorRatio <= WORLD_GEOMETRY_TOLERANCE) {
    return null;
  }

  const majorPoint = {
    x: center.x + majorAxisEndPoint.x,
    y: center.y + majorAxisEndPoint.y
  };
  const majorLength = Math.hypot(majorAxisEndPoint.x, majorAxisEndPoint.y);
  if (majorLength <= WORLD_GEOMETRY_TOLERANCE) {
    return null;
  }

  const majorUnit = {
    x: majorAxisEndPoint.x / majorLength,
    y: majorAxisEndPoint.y / majorLength
  };
  return {
    center,
    majorPoint,
    majorVector: majorAxisEndPoint,
    majorUnit,
    majorLength,
    minorUnit: {
      x: -majorUnit.y,
      y: majorUnit.x
    },
    minorLength: majorLength * minorRatio,
    minorRadiusRatio: minorRatio,
    startParameterDegrees: getEntityStartAngle(entity),
    endParameterDegrees: getEntityEndAngle(entity)
  };
}

function getEllipsePointAtParameter(ellipse, parameterDegrees) {
  const radians = degreesToRadians(parameterDegrees);
  return {
    x: ellipse.center.x
      + ellipse.majorUnit.x * ellipse.majorLength * Math.cos(radians)
      + ellipse.minorUnit.x * ellipse.minorLength * Math.sin(radians),
    y: ellipse.center.y
      + ellipse.majorUnit.y * ellipse.majorLength * Math.cos(radians)
      + ellipse.minorUnit.y * ellipse.minorLength * Math.sin(radians)
  };
}

function getEllipseWorldPoints(ellipse) {
  const sweep = getPositiveSweepDegrees(ellipse.startParameterDegrees, ellipse.endParameterDegrees);
  const segmentCount = Math.max(12, Math.ceil(sweep / 8));
  const points = [];
  for (let index = 0; index <= segmentCount; index += 1) {
    const parameter = ellipse.startParameterDegrees + sweep * index / segmentCount;
    points.push(getEllipsePointAtParameter(ellipse, parameter));
  }

  return points;
}

function getEllipseWorldPointsFromEntity(entity) {
  const ellipse = getEllipseFromEntity(entity);
  return ellipse ? getEllipseWorldPoints(ellipse) : [];
}

function getEllipseParameterDegrees(ellipse, point) {
  const offset = subtractPoints(point, ellipse.center);
  const x = dotPoints(offset, ellipse.majorUnit) / ellipse.majorLength;
  const y = dotPoints(offset, ellipse.minorUnit) / ellipse.minorLength;
  let degrees = radiansToDegrees(Math.atan2(y, x));
  if (degrees <= WORLD_GEOMETRY_TOLERANCE) {
    degrees += FULL_CIRCLE_DEGREES;
  }

  return degrees;
}

function getEllipseMinorLength(center, majorPoint, minorPoint) {
  const ellipse = getEllipseFromPoints(center, majorPoint, minorPoint);
  return ellipse ? ellipse.minorLength : distanceBetweenWorldPoints(center, minorPoint);
}

function getEllipseMinorPointWithLength(center, majorPoint, referencePoint, length) {
  const majorVector = subtractPoints(majorPoint, center);
  const majorLength = Math.hypot(majorVector.x, majorVector.y);
  if (majorLength <= WORLD_GEOMETRY_TOLERANCE) {
    return referencePoint;
  }

  const minorUnit = {
    x: -majorVector.y / majorLength,
    y: majorVector.x / majorLength
  };
  const sign = dotPoints(subtractPoints(referencePoint, center), minorUnit) < 0 ? -1 : 1;
  return {
    x: center.x + minorUnit.x * length * sign,
    y: center.y + minorUnit.y * length * sign
  };
}

export function getPolygonWorldPoints(center, radiusPoint, circumscribed = false, sideCount = 6) {
  const radius = distanceBetweenWorldPoints(center, radiusPoint);
  if (!Number.isFinite(radius) || radius <= WORLD_GEOMETRY_TOLERANCE || sideCount < 3) {
    return [];
  }

  let vertexRadius = radius;
  let angle = Math.atan2(radiusPoint.y - center.y, radiusPoint.x - center.x);
  if (circumscribed) {
    vertexRadius = radius / Math.cos(Math.PI / sideCount);
    angle += Math.PI / sideCount;
  }

  return Array.from({ length: sideCount }, (_, index) => ({
    x: center.x + Math.cos(angle + index * Math.PI * 2 / sideCount) * vertexRadius,
    y: center.y + Math.sin(angle + index * Math.PI * 2 / sideCount) * vertexRadius
  }));
}

export function getPolygonGuideCircleWorldPoints(center, radiusPoint) {
  const radius = distanceBetweenWorldPoints(center, radiusPoint);
  return Number.isFinite(radius) && radius > WORLD_GEOMETRY_TOLERANCE
    ? getCircleWorldPoints(center, radius)
    : [];
}

export function getPolygonControlCircleWorldPoints(entity) {
  const center = getEntityCenter(entity);
  const radius = getEntityRadius(entity);
  return center && isFinitePositive(radius)
    ? getCircleWorldPoints(center, radius)
    : [];
}

function getQuadraticBezierWorldPoints(start, control, end, segmentCount = 32) {
  return Array.from({ length: segmentCount + 1 }, (_, index) => {
    const t = index / segmentCount;
    const inverse = 1 - t;
    return {
      x: inverse * inverse * start.x + 2 * inverse * t * control.x + t * t * end.x,
      y: inverse * inverse * start.y + 2 * inverse * t * control.y + t * t * end.y
    };
  });
}

function getCubicBezierWorldPoints(points, segmentCount = 40) {
  if (!Array.isArray(points) || points.length < 2) {
    return [];
  }

  if (points.length < 4) {
    return getQuadraticBezierWorldPoints(points[0], points[1], points[2] || points[1], segmentCount);
  }

  return Array.from({ length: segmentCount + 1 }, (_, index) => {
    const t = index / segmentCount;
    const inverse = 1 - t;
    return {
      x: inverse * inverse * inverse * points[0].x
        + 3 * inverse * inverse * t * points[1].x
        + 3 * inverse * t * t * points[2].x
        + t * t * t * points[3].x,
      y: inverse * inverse * inverse * points[0].y
        + 3 * inverse * inverse * t * points[1].y
        + 3 * inverse * t * t * points[2].y
        + t * t * t * points[3].y
    };
  });
}

export function getSplineFitWorldPoints(
  points,
  segmentCountPerSpan = SPLINE_FIT_SEGMENTS_PER_SPAN,
  startTangentHandle = null,
  endTangentHandle = null) {
  if (!Array.isArray(points) || points.length < 2) {
    return [];
  }

  if (points.length === 2) {
    const startTangent = getSplineStartTangent(points, startTangentHandle);
    const endTangent = getSplineEndTangent(points, endTangentHandle);
    if (isTangentCollinearWithChord(points[0], points[1], startTangent)
      && isTangentCollinearWithChord(points[0], points[1], endTangent)) {
      return points.slice();
    }
  }

  const segmentCount = Math.max(2, Math.floor(segmentCountPerSpan));
  const tangents = getSplineFitTangents(points, startTangentHandle, endTangentHandle);
  const samples = [];
  for (let index = 0; index < points.length - 1; index += 1) {
    const start = points[index];
    const end = points[index + 1];
    const startTangent = tangents[index];
    const endTangent = tangents[index + 1];

    for (let step = 0; step <= segmentCount; step += 1) {
      if (index > 0 && step === 0) {
        continue;
      }

      if (step === 0) {
        samples.push(copyPoint(start));
      } else if (step === segmentCount) {
        samples.push(copyPoint(end));
      } else {
        samples.push(getCubicHermiteWorldPoint(start, end, startTangent, endTangent, step / segmentCount));
      }
    }
  }

  return samples;
}

function getSplineFitTangents(points, startTangentHandle, endTangentHandle) {
  return points.map((point, index) => {
    if (index === 0) {
      return getSplineStartTangent(points, startTangentHandle);
    }

    if (index === points.length - 1) {
      return getSplineEndTangent(points, endTangentHandle);
    }

    return {
      x: (points[index + 1].x - points[index - 1].x) / 2,
      y: (points[index + 1].y - points[index - 1].y) / 2
    };
  });
}

function getSplineStartTangent(points, startTangentHandle) {
  const handle = readPoint(startTangentHandle);
  if (handle && distanceBetweenWorldPoints(points[0], handle) > WORLD_GEOMETRY_TOLERANCE) {
    return {
      x: (handle.x - points[0].x) / SPLINE_TANGENT_HANDLE_SCALE,
      y: (handle.y - points[0].y) / SPLINE_TANGENT_HANDLE_SCALE
    };
  }

  return {
    x: points[1].x - points[0].x,
    y: points[1].y - points[0].y
  };
}

function getSplineEndTangent(points, endTangentHandle) {
  const lastIndex = points.length - 1;
  const handle = readPoint(endTangentHandle);
  if (handle && distanceBetweenWorldPoints(points[lastIndex], handle) > WORLD_GEOMETRY_TOLERANCE) {
    return {
      x: (points[lastIndex].x - handle.x) / SPLINE_TANGENT_HANDLE_SCALE,
      y: (points[lastIndex].y - handle.y) / SPLINE_TANGENT_HANDLE_SCALE
    };
  }

  return {
    x: points[lastIndex].x - points[lastIndex - 1].x,
    y: points[lastIndex].y - points[lastIndex - 1].y
  };
}

function getCubicHermiteWorldPoint(start, end, startTangent, endTangent, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  const h00 = (2 * t3) - (3 * t2) + 1;
  const h10 = t3 - (2 * t2) + t;
  const h01 = (-2 * t3) + (3 * t2);
  const h11 = t3 - t2;
  return {
    x: h00 * start.x + h10 * startTangent.x + h01 * end.x + h11 * endTangent.x,
    y: h00 * start.y + h10 * startTangent.y + h01 * end.y + h11 * endTangent.y
  };
}

function isTangentCollinearWithChord(start, end, tangent) {
  const chord = subtractPoints(end, start);
  return Math.abs((chord.x * tangent.y) - (chord.y * tangent.x)) <= WORLD_GEOMETRY_TOLERANCE;
}

export function getSplineTangentHandles(points, handleScale = 0.25) {
  if (!Array.isArray(points) || points.length < 2) {
    return [];
  }

  const first = points[0];
  const last = points[points.length - 1];
  const firstNeighbor = getNearestDistinctSplinePoint(points, 1, 1);
  const lastNeighbor = getNearestDistinctSplinePoint(points, points.length - 2, -1);

  return [
    getSplineEndpointTangentHandle(first, firstNeighbor, handleScale, true),
    getSplineEndpointTangentHandle(last, lastNeighbor, handleScale, false)
  ];
}

export function getPersistentSplineTangentHandlesForEntity(entity) {
  if (getEntityKind(entity) !== "spline") {
    return [];
  }

  const fitPoints = getEntityFitPoints(entity);
  const controlPoints = getEntityControlPoints(entity);
  if (fitPoints.length < 2) {
    if (controlPoints.length < 2) return [];
    return [true, false].map(atStart => {
      const index = getSplineTangentControlPointIndex(entity, atStart);
      const point = controlPoints[atStart ? 0 : controlPoints.length - 1];
      const neighbor = index === null ? null : controlPoints[index];
      const handle = neighbor && distanceBetweenWorldPoints(point, neighbor) > WORLD_GEOMETRY_TOLERANCE
        ? { x: point.x + (neighbor.x - point.x) * SPLINE_TANGENT_HANDLE_SCALE,
          y: point.y + (neighbor.y - point.y) * SPLINE_TANGENT_HANDLE_SCALE }
        : null;
      return { point: copyPoint(point), forward: atStart ? handle : null, backward: atStart ? null : handle };
    });
  }
  const handles = getSplineTangentHandles(fitPoints, SPLINE_TANGENT_HANDLE_SCALE);
  const startTangentHandle = getEntityStartTangentHandle(entity);
  if (handles[0] && startTangentHandle) {
    handles[0] = {
      ...handles[0],
      forward: startTangentHandle
    };
  }

  const endTangentHandle = getEntityEndTangentHandle(entity);
  if (handles[1] && endTangentHandle) {
    handles[1] = {
      ...handles[1],
      backward: endTangentHandle
    };
  }

  return handles;
}

function getSplineTangentControlPointIndex(entity, atStart) {
  const index = atStart
    ? readProperty(entity, "startTangentControlPointIndex", "StartTangentControlPointIndex")
    : readProperty(entity, "endTangentControlPointIndex", "EndTangentControlPointIndex");
  const points = getEntityControlPoints(entity);
  return Number.isInteger(index) && index === (atStart ? 1 : points.length - 2) ? index : null;
}

function getEntityFitPoints(entity) {
  const rawPoints = readProperty(entity, "fitPoints", "FitPoints");

  if (!Array.isArray(rawPoints)) {
    return [];
  }

  return rawPoints
    .map(readPoint)
    .filter(point => point !== null);
}

function getEntityControlPoints(entity) {
  const rawPoints = readProperty(entity, "controlPoints", "ControlPoints");

  if (!Array.isArray(rawPoints)) {
    return [];
  }

  return rawPoints
    .map(readPoint)
    .filter(point => point !== null);
}

function getEntityStartTangentHandle(entity) {
  return readPoint(readProperty(entity, "startTangentHandle", "StartTangentHandle"));
}

function getEntityEndTangentHandle(entity) {
  return readPoint(readProperty(entity, "endTangentHandle", "EndTangentHandle"));
}

function getNearestDistinctSplinePoint(points, startIndex, step) {
  for (let index = startIndex; index >= 0 && index < points.length; index += step) {
    if (distanceBetweenWorldPoints(points[index], points[startIndex - step]) > WORLD_GEOMETRY_TOLERANCE) {
      return points[index];
    }
  }

  return null;
}

function getSplineEndpointTangentHandle(point, neighbor, handleScale, isStart) {
  const direction = neighbor
    ? normalizeWorldVector(subtractPoints(neighbor, point))
    : null;
  if (!direction) {
    return {
      point: copyPoint(point),
      backward: null,
      forward: null
    };
  }

  const handleLength = Math.max(
    WORLD_GEOMETRY_TOLERANCE,
    distanceBetweenWorldPoints(point, neighbor) * handleScale);
  const endpoint = {
    x: point.x + direction.x * handleLength,
    y: point.y + direction.y * handleLength
  };

  return {
    point: copyPoint(point),
    backward: isStart ? null : endpoint,
    forward: isStart ? endpoint : null
  };
}

function getSlotPreviewGeometry(startCenter, endCenter, radiusPoint) {
  const axis = subtractPoints(endCenter, startCenter);
  const axisLength = Math.hypot(axis.x, axis.y);
  if (axisLength <= WORLD_GEOMETRY_TOLERANCE) {
    return null;
  }

  const normal = {
    x: -axis.y / axisLength,
    y: axis.x / axisLength
  };
  const radius = Math.abs(dotPoints(subtractPoints(radiusPoint, startCenter), normal));
  if (radius <= WORLD_GEOMETRY_TOLERANCE) {
    return null;
  }

  const radiusPointOnNormal = {
    x: startCenter.x + normal.x * radius,
    y: startCenter.y + normal.y * radius
  };
  return {
    radius,
    radiusPoint: radiusPointOnNormal,
    points: [
      { x: startCenter.x + normal.x * radius, y: startCenter.y + normal.y * radius },
      { x: endCenter.x + normal.x * radius, y: endCenter.y + normal.y * radius },
      { x: endCenter.x - normal.x * radius, y: endCenter.y - normal.y * radius },
      { x: startCenter.x - normal.x * radius, y: startCenter.y - normal.y * radius }
    ]
  };
}

function getSlotRadius(startCenter, endCenter, radiusPoint) {
  const slot = getSlotPreviewGeometry(startCenter, endCenter, radiusPoint);
  return slot ? slot.radius : distanceBetweenWorldPoints(startCenter, radiusPoint);
}

function getSlotRadiusPointWithLength(startCenter, endCenter, referencePoint, radius) {
  const axis = subtractPoints(endCenter, startCenter);
  const axisLength = Math.hypot(axis.x, axis.y);
  if (axisLength <= WORLD_GEOMETRY_TOLERANCE) {
    return referencePoint;
  }

  const normal = {
    x: -axis.y / axisLength,
    y: axis.x / axisLength
  };
  const sign = dotPoints(subtractPoints(referencePoint, startCenter), normal) < 0 ? -1 : 1;
  return {
    x: startCenter.x + normal.x * radius * sign,
    y: startCenter.y + normal.y * radius * sign
  };
}

function formatKeyNumber(value) {
  return String(Math.round(value * 1000000) / 1000000);
}

function sanitizeKeyPart(value) {
  return String(value).replaceAll("|", "-");
}

function StringComparer(first, second) {
  return first === second;
}
