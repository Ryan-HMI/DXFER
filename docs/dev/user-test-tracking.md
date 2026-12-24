# User Test Tracking

## Sketch and file replay, 2026-12-24 UTC

- COPY-PASTE-20261224 and CANVAS-FOCUS-20261224: private browser APP-VERIFIED, not independent shared acceptance. 3,879 .NET and 2,146 JS tests. Real keyboard, context and ribbon focus, forward Tab and reverse Tab; no viewport frame, camera change or leaked focus marker. Ctrl+C/V and toolbar actions on an imported edge and native line; custom endpoint, top-left and center placement, snap, cancel, one Undo/Redo and native reload; 1430 and 910 px wide. Layer text editing did not activate drawing clipboard. Full enclosure of the original stencil showed Selected 365, paste produced 730 entities with just the new 365 selected, then Undo/Redo returned to 365/730. No source, Sync, or machine write.
- Dev replay: use an unsaved blank drawing. Click the canvas then Tab and Shift+Tab. Expect keyboard focus, no outer ring. Copy a line by its body, paste, choose an anchor or pick on the preview, snap it to a center. Esc or Cancel leaves the document alone. Place and Undo/Redo, then download and reopen a disposable local copy. A snap is positional, not a new constraint. Broken links to entities outside a selection are excluded from the copy. Use the entire pattern including any pivot and guide entities, or just the seed. Clipboard is local to this workbench session.

- Ryan follow-up on 44fcdf3 (02adb666c78691d5afea33af), STENCIL-SELECTION-20261222 USER-PASSED for pointer tracking both directions, pan/zoom, enclosure and repair. 365 supported on Visible, not a verified selection count. One spline and three joins applied at 0.0001 in; clean rescan. Ryan reported clean Onshape reimport. No Sync or equipment action.
- COPY-PASTE-20261224 (02adb666c78691d5afea33af) USER-REPORTED missing for imported edge and native line. CANVAS-FOCUS-20261224 (cbadeca21567cdec05b36500) USER-REPORTED full viewport border on Shift+Tab.
- SKETCH-REFUSAL, INSTANCE-ATTACH, ANCHORED-LINE, CURVE-ATTACH and CORNER-INTENT: AUTOMATED-PASSED on private local PlaneGCS candidate based on 44fcdf3; shared retest separate. 3,871 .NET, 2,143 JS tests. Browser checks: 4 Vertical, 12 PointOnCircle and center controls, 13 generated peer/drag controls, 5 linked Tangents, duplicate driving and mode transitions, 10 axis recovery, 6 parallel/perpendicular, 8 collinearity/incidence, large-step, context and corner commands. No new history/failed relation on refusal. Native legacy red intent remains removable; no file migration.
- Fillet/Chamfer: fresh defaults produce Driven measurements; keyed distances persist as Driving, including a remembered input after Cancel. Reopened 14 x 8 rectangles, dragged the opposite edge up 1 in, checked real geometry: keyed R1 and chamfer diagonal sqrt(2) held. Untouched Driven sizes also held in this particular drag; not a reproduction of the reported drift. Changes to corner topology on linked Offset source and output were both refused, unchanged. Message identifies Offset.

- Ryan on DXFer Dev 44fcdf3, Slack delivery 49c3873af9af6ce12911f1dc. Disposable local files only. No Sync save-back or machine output.
- SKETCH-REFUSAL-20261224: USER-FAILED. Fixed Vertical, PointOnCircle and offset Tangent left red state with Undo/Redo. Duplicate Driving length also left red intent. Driven-to-Driving refusal itself passed (no new Undo observed before reopen).
- INSTANCE-ATTACH-20261224: USER-FAILED. Radial family shifted for free Point and expanded/rotated for Fixed Point. No reopen claim. Rectangular 3x2 seed midpoint drag, protected member, Undo/Redo, reopen passed independently.
- CORNER-INTENT-20261224: USER-PARTIAL. Offset, construction and layer menu persisted. Fresh Fillet and Chamfer worked but Driven sizes varied after moving the opposite edge. Offset contour corner refusal needs diagnosis.
- Vertical success in both workflows and linked follow, history and DXF reopen passed. Guide start Auto on for Line and Midpoint Line passed; Auto off for Midpoint Line passed. Exact straight-polyline source not verified.
- DROP-OPEN-20261223 and UNUSED-LAYERS-20261222: USER-PASSED. Dirty Cancel/Confirm, unsupported and multiple drops, repair-modal guard; selective removal, Cancel, protections and Undo/Redo. STENCIL-SELECTION-20261222 still pending (365-entity stencil not located in that browser).

## Midpoint constraint, 2026-12-23

- THREE-POINT-MIDPOINT-20261019: USER-PASSED. Ryan reported that the DXFER Midpoint constraint looks like it works OK. This is a scoped user check, not a claim that every pick order, dimensioned sketch, snap or alignment case was replayed. No drawing changes or data repair required.

## Drop to open, 2026-12-23

- DROP-OPEN-20261223: APP-VERIFIED locally with Chromium / PlaneGCS. A disk drop opened the 365-entity stencil. Drop, picker, invalid files, duplicate drop, dirty replacement, modal guard and narrow layout passed. User test pending.
- AUTOMATED: dropOpen.browser.mjs, cleanupReview.browser.mjs, 2,143 JS/package checks and 85 focused .NET checks passed. Full .NET 3,853 passed; the same pre-existing SketchOrthogonalDistanceTests snapshot ellipse case failed.

## Cleanup review, 2026-12-23

- REPAIR-GEOMETRY-20261222: USER-PASSED on Dev. Ryan cleaned the reported DXF in DXFER and reimported it into Onshape without errors. This confirms the repair/export round trip for that drawing, not every shape, performance, batch layer removal or machine output. No other drawings were changed.

## Cleanup review, 2026-12-22

- REPAIR-GEOMETRY-20261222: APP-VERIFIED locally in Chromium / PlaneGCS. Default 0.0001 in found three gaps and one tiny-span cubic on a 365-entity stencil. Switched Original/Preview, tested invalid and changed tolerances, a single repair, Undo/Redo and Apply 4. Download and reopen retained all entities including 147 splines. Independent DXF audit clean; 25 closed contours. No Onshape or machine acceptance claimed.
- UNUSED-LAYERS-20261222: APP-VERIFIED locally. Select all / deselect one / Delete 46, Undo, Redo, Delete 1 left layer 0 and Visible. Cancel/Escape, keyboard focus return, desktop and 390px review layout checked. Synthetic browser replay covers used, locked and hidden layers.
- AUTOMATED: 32 focused .NET tests, 2,139 JS tests and cleanupReview.browser.mjs passed. Full .NET 3,853 passed, one pre-existing SketchOrthogonalDistanceTests ellipse snapshot failure also on 3158acd. Geometry retest recorded above; user retest pending for unused-layer removal. No automatic changes to existing files.

## Selection performance, 2026-12-22

- STENCIL-SELECTION-20261222: USER-FAILED on Dev 7085a5f, awaiting user retest. AUTOMATED-PASSED for selection (2,139 JS tests, new display-settings test and 3,520 comparative picks). APP-VERIFIED in local Chrome on a 365-entity / 147-spline file: median pointer handling ~386 ms to ~2.3 ms; all 365 selected, measurement retained. Full .NET suite: 3,829 passed; the ellipse snapshot assertion in SketchOrthogonalDistanceTests also fails on unmodified 7085a5f. Selection changes do not repair or rewrite drawings.

## Current polyline axis investigation, 2026-10-19

- POLYLINE-AXIS-20261019: USER-FAILED awaiting retest; AUTOMATED-PASSED and APP-VERIFIED on Dev9692551. Shared H/V writeback preserves whole contour.1890 core/942 JS/build pass;7 public browser scenarios and41 clean export audits cover open/closed edges, Fixed/driving conflicts, linked Offset refusal, actual unlink then alignment, history/native reopen/edit again. No automatic saved-data repair; Flux/Ryan acceptance not claimed.
- AXIS-RECOVERY-20261019: USER-FAILED awaiting retest; AUTOMATED-PASSED and APP-VERIFIED on Dev4551c41.1932 core/942 JS/build,10 public axis/recovery cases and3 polyline/Offset regressions pass;79 exports audit clean. Removing the opposite axis on the same line retries failed H/V in one history transaction; other failures/protected geometry remain unchanged. No record repair or blanket solver acceptance.
- CIRCLE-DIAMETER-20261019 and SNAP-CUE-INFO-20261019: recovered user reports recorded in bug-feature-log; queued, not implemented or ready for acceptance.

## Current preview/input repair, 2026-10-19

- CONTINUOUS-PREVIEW-INPUT-20261019: USER-FAILED awaiting retest; AUTOMATED-PASSED and APP-VERIFIED on Dev5a21cd4. Old browser code reproduces starvation/dropped digits/clear overwrite. Public normal and180ms-delayed replays pass continuous previews, raw decimal input/focus/node identity, exact commits, invalid-inset recovery, history/native reopen.20 exports audit clean.1852 core/942 JS/build pass; late context/released-drag guards covered. No Ryan acceptance claimed and no saved drawings rewritten.

## Resumed implementation, 2026-10-15

- SPLINE-EXTEND-FEEDBACK-20261015: AUTOMATED-TESTED, not yet APP-VERIFIED.
  1,051 .NET/360 JS pass, including real canvas event dispatch at both spline
  endpoints and workbench visible refusal/noUndo/native preservation. Flux's
  prior installed-browser report is the before-fix evidence, not acceptance of
  this patch. Parent owns installed-browser retest and deployment.

- On Dev20b645c, Flux independently passed bounded cubic-trim fidelity,
  Undo/Redo, download/reopen, and docked/collapsed palette reload/500px resize.
  He also passed the earlier corner topology, invalid input and feedback fixes.
  These are not blanket UI or Ryan acceptance. Smaller phone/floating palette
  and unsupported spline cases remain separate independent checks.
- DRAG-TRANSACTION-20261015: parent reproduced Equal/Fix circle drag corruption
  in the installed browser. Core correction passes51 drag/811 full tests;
  integrated814 .NET/304 JS tests pass. Local real browser confirms stable
  rejected preview/release/export/history, plus successful free-peer propagation
  and Undo/Redo. Deployed Dev e94f6ee and repeated successfully against the
  installed URL; no user-acceptance claim. Production/Test unchanged.
- Flux independently accepted the bounded drag case on fresh Dev e94f6ee at
  2026-10-15 00:12:50 Eastern: fixed-peer rejection, visible rollback, no Undo
  entry; removing Fix permits both radii to update, with stable centers and
  working Undo/Redo. This is independent QA, not Ryan acceptance.
- UT-SOLVER-006: current Dev183c2c1 includes the shared orthogonal dependency
  proof.845 .NET/304 JS tests pass. Installed browser rejects a redundant
  diagonal over driving3/4 projections, preserves geometry and existing
  dimensions, and retains failed intent through Undo/Redo/native reopen.
  APP-VERIFIED; general rotated/nonlinear dependency analysis remains open.
- UT-SOLVER-003 exact deleted-Vertical case is now APP-VERIFIED on Dev20b645c:
  actual glyph deletion, endpoint drag, dimension-label drag and Undo/Redo.
  Label movement preserves geometry, length10 and the removed constraint.
  Existing fix is sufficient for this case; no new Ryan acceptance claimed.

## Continued implementation, 2026-10-14

- Flux independently passed the focused442c395 solver checks; this is not Ryan
  acceptance. His remaining Redo explanation defect is fixed by4e85712.
- Dev885aca7 includes first visual integration7005ac1 (45 matching icons,
  requested larger glyphs and explicit motifs retained) and native document
  save/reopen.704 .NET/265 JS tests and installed browser roundtrips pass.
- Native download/reopen preserves IDs, constraints, dimensions and failed
  intent. External edits invalidate stale snapshots and retain current geometry.
  No grain UI state, viewport or undo-history persistence is claimed. Previously
  lost intent cannot be reconstructed; no existing records repaired.
- Flux owns independent QA of these slices. Polyline fillet/chamfer work is
  active; full workspace composition, other tool defects and general convergence
  remain open. Minor icon styling is internally verified, not a recurring Ryan
  testing reminder.

## Constraint transaction pass, 2026-10-13

- Automated: 601 .NET and 265 JS tests; actual canvas conflict/undo/redo checked.
- User/Flux retest pending: Horizontal must retain a driving length; Midpoint
  must keep joined rectangle corners closed; contradictory H/V or dimensions
  must keep the previous geometry and display failed intent. Remove the
  conflict or Undo to continue, with Redo retaining its failed state.
- Not complete: native constraint save/reopen and general solver convergence.
- Follow-up tool defects reported by Flux: polyline fillet/chamfer silent no-op,
  line/arc fillet missing feedback, and spline trim silently approximating a
  cubic with degree-1 geometry. These are not covered by this solver patch.

Use this file to separate what the user has actually tested from what is only automated-tested or app-verified by Codex. Do not mark an item `USER-PASSED` unless the user reports it working. Do not mark an item `APP-VERIFIED` until it has been tested in the running app or canvas.

## Legend

- `USER-FAILED` - user reported the behavior still fails.
- `USER-REQUESTED` - user requested a behavior/UI change that still needs implementation.
- `USER-PASSED` - user reported the behavior works.
- `CODED` - implementation exists, but final verification is not complete.
- `AUTO-PASSED` - focused automated tests pass.
- `APP-VERIFIED` - Codex verified the behavior in the running app/canvas.
- `OPEN` - not fixed yet.

## Full Workspace Restart - 2026-10-12

Dev hosting follow-up: full editor hosted on port 5175 at
`https://dxferdev.sync.harrisonmetals.com`; public DNS/trusted HTTPS verified,
interactive Google login confirmed by Ryan (delivery `dfd418ab82ec7f9a005f19f0`).
579 .NET / 256 JS pass; deployed browser import/edit/undo/redo/
download/reopen verified. Sync integration disabled in this standalone instance.
Access is USER-PASSED; editor behavior acceptance remains pending.
See `dev-playground-deployment-2026-10-13.md`.

| ID | Behavior | User Status | Automated Status | App Status | Scope |
|---|---|---|---|---|---|
| UT-DXF-INTEROP-001 | Valid DXF framing/ownership/handles preserve native spline import | USER-FAILED QCAD3.33.1 retest of prior fix; corrected-build Windows/CypNest retest pending | 591 .NET PASS; all46 BRCAB writer/export outputs pass native QCAD3.33.1 import with exact per-type counts and64 splines per path; independent audit zero errors/repairs | APP-VERIFIED Dev858da3e: installed browser imports/downloads81 back entities, both splines; native QCAD import/counts and independent audit pass. Screenshot inspected; no browser errors | Dev only. No curve approximation or source-file rewrite; Production/Test unchanged. |
| UT-EDITOR-LIFECYCLE-001 | New/Open discard guard, failed import preservation, same-file reselection, Sync detachment and save-point tracking | USER-REQUESTED | 591 .NET / 265 JS PASS | APP-VERIFIED | Dev2571107 included in4d7e7c9. Isolated browser with mock callbacks verifies failure/concurrent edit safety; Dev remains standalone, no live Sync writes. Manual acceptance pending. |
| UT-EDITOR-FIT-001 | Import/Fit Extents uses clear canvas space around docked and floating tools | USER-REQUESTED | AUTO-PASSED | APP-VERIFIED | Dev4d7e7c9 at2026-10-13T11:40:29Z. Installed-service bounds/pixel/screenshot checks at1440/820/390/320, collapse/floating drag, unchanged36.283185in/two-contour download/reopen. Manual acceptance pending. |
| UT-EDITOR-RESTART-001 | Explicit full palette without replacing current cleanup/analysis | USER-REQUESTED | 578 .NET / 256 JS PASS | APP-VERIFIED | Local5036: inch fixture import, circle creation, undo/redo, DXF download/reopen and analysis verified. Public deployments unchanged. Dev callback/user sign-in acceptance not yet verified. |
| UT-EDITOR-DOCK-001 | Narrow side-dock groups and collapse controls fit actual panel | USER-REQUESTED | AUTO-PASSED | APP-VERIFIED | Shared minimum-width fix; desktop/tablet/390/320 screenshots and collapse/expand checks pass. No data repair needed. |

Full editor completion remains OPEN: retained trim/corner/solver failures,
Dev integration, selection/inspector/dimension ergonomics. Document replacement
and viewport-fit slices above are ready for testing. These are not
being marked user-passed merely because the palette is restored.

## TEST Cut Perimeter - 2026-09-26

| ID | Behavior | User Status | Automated Status | App Status | Scope |
|---|---|---|---|---|---|
| UT-CUT-001 | Total cut inches, import safety guards, normalize/callback, compact readout | USER-REQUESTED | AUTO-PASSED | APP-VERIFIED | Isolated localhost 5206 only; `cut-perimeter-contract.md` records entity limits and evidence. HMI acceptance remains with main. |
| UT-CONTOUR-001 | Closed loops as conservative estimated pierce count; invalid topology keeps perimeter but requires review | USER-REQUESTED | AUTO-PASSED | APP-VERIFIED | Full suite 558 passed; real 5206 normalize/callback and desktop/mobile readout verified. HMI acceptance remains with main. No production/DEV changes. |
| UT-CUT-INCH-001 | Inch-only cut geometry and real access-plate save-back | RETEST-PENDING | 562 PASS | APP-VERIFIED | TEST only; real unitless access plate stores 24.347964 in and unchanged bounds. Duplicate holes remain topology review. |
| UT-DEDUP-001 | Exact coincident geometry cleanup | RETEST-PENDING | 570 PASS | APP-VERIFIED | TEST only; real access plate22.959380in/3contours and checksum-matched save-back. Undo/redo/idempotence pass. Original live artifacts need re-save. |

## Active Lane: Trim And Extend

| ID | Behavior | User Status | Automated Status | App Status | Current Stage |
|---|---|---|---|---|---|
| UT-TRIM-001 | Polygon/poly trim explodes trimmed polygon into line entities, removes only the picked exploded segment, and does not leave stale solver references. | USER-FAILED | AUTO-PASSED | CODED | Follow-up picked-side fix coded and auto-passed; cutter hits on non-picked polygon sides should no longer add extra splits |
| UT-TRIM-002 | Power Trim hover has enough off-end tolerance and shows when the click will extend instead of trim without drawing stale/off-tolerance preview lines. | USER-FAILED | CODED | CODED | Curve/conic extend indicator no longer draws the cursor connector; needs app/user hover retest |
| UT-TRIM-003 | Spline trim responsiveness is acceptable. | USER-FAILED | AUTO-PASSED | APP-VERIFIED | Coded and app-verified; awaiting user retest |
| UT-TRIM-004 | Arc extend reaches ellipse/elliptical-arc boundaries across larger angular spans. | USER-FAILED | AUTO-PASSED | APP-VERIFIED | Coded and app-verified; awaiting user retest |
| UT-TRIM-005 | Extending conics does not leave persistent sample/control points or stale conic trim vertices behind. | USER-FAILED | AUTO-PASSED | CODED | Generated sampled splines hide leaked control points; needs app/user retest |
| UT-TRIM-006 | Deleted conic targets/cutters are removed from trim hit-testing so later ellipse trims cannot snap to old conic vertices. | USER-FAILED | CODED | CODED | Likely stale generated-point source suppressed; needs focused app/user retest and deeper cache work if still reproducible |
| UT-TRIM-007 | Exploded polygon trim output preserves coincident constraints at shared exploded vertices. | USER-FAILED | AUTO-PASSED | CODED | Coded and auto-passed; local-boundary fix avoids extra constraints from unrelated overlaps |
| UT-SPLINE-002 | Moving spline tangent handles changes handle geometry only, not the adjacent fit point placement, and moving adjacent fit points does not rewrite endpoint handle vectors. | USER-FAILED | AUTO-PASSED | CODED | Independent endpoint tangent handles and smoother fit-spline sampling coded and auto-passed; needs app/user retest |

## Needs User Testing Handoff - 2026-05-07

These rows are coded, automated-tested, and verified in the running canvas by Codex, but still need user retest before they can be marked `USER-PASSED`.

| ID | User Retest Focus |
|---|---|
| UT-TRIM-001 | Trim polygons/polys against cutters and confirm only the clicked exploded segment disappears, with no extra splits from unrelated overlapping geometry. |
| UT-TRIM-002 | Hover just past open entity endpoints in Power Trim and confirm the cyan extend indicator appears before extending instead of trimming. |
| UT-TRIM-003 | Trim splines with common cutters and confirm interaction latency is acceptable and kept spans land on the cutter. |
| UT-TRIM-004 | Extend arcs to ellipse/elliptical-arc boundaries, especially larger angular spans. |
| UT-TRIM-005 | Extend conics/splines and confirm sampled/control-point dots do not remain stuck on the extended curve. |
| UT-TRIM-006 | Delete a conic after extension/trim, then trim an ellipse nearby and confirm no old conic vertex is targetable. |
| UT-TRIM-007 | Trim a polygon into exploded line segments and confirm shared vertices carry coincident constraints. |
| UT-SPLINE-002 | Drag spline endpoint tangent handles and confirm adjacent fit points do not move; drag adjacent fit points and confirm endpoint handle vector/magnitude stays put. |
| UT-SOLVER-004 | Retest polygon center/midpoint/whole free-drag, dimensioned rectangle edge/vertex rigid translation with dimensions staying satisfied, undimensioned rectangle edge/corner resize including the live drag preview, and circle center/circumference drag behavior. |
| UT-CORNER-001 | Retest keyed fillet/chamfer on dimensioned rectangles: radius/bridge and existing length dimensions should move during edge drag and keep their displayed values. Also retest the still-open pre-confirm size preview and dimensions attached directly to the edge being trimmed. |
| UT-SOLVER-005 | Retest drag behavior by constraint/dimension logic across all applicable entities, not just rectangles: point, edge, center, circumference/quadrant, fit/control/tangent handle, dimension-anchor, and coincident-weld drags. Include the new automated slice for Fix, Equal line/radius, Concentric, Midpoint, Tangent, point-to-line distance free-direction drag, driving radius-dimensioned circle edge drag, driving ellipse-axis drag, and arc sweep-dimension translation. |
| UT-CONSTRAINT-001 | Apply Fix to whole geometry and editable points, then drag them; preview and release should leave fixed references pinned. |
| UT-CONSTRAINT-002 | Apply Equal to line pairs and circle/radius pairs, then drag one side; the peer length/radius should update or fail safely if fixed. |
| UT-SOLVER-006 | Add a diagonal dimension across width/height constrained rectangle geometry and confirm it renders red/unsatisfied as an overconstrained derived dimension. |
| UT-SOLVER-008 | Add an angular dimension between two converging lines on the obtuse side; it should read the supplementary angle (for example `135`, not `45`) and dragging the dimension label across the acute side should not flip the stored/readout angle. |
| UT-SOLVER-001 | Resize/drag a rectangle, add/edit width and height dimensions, retroactively dimension a rectangle side from a midpoint/edge pick, and add an angle dimension between already-constrained rectangle sides; side dimensions should stay satisfied and the redundant angle should render red/unsatisfied. Broader dimensioned drag/deletion checks still remain open. |
| UT-ELLIPSE-001 | Create keyed ellipses and confirm persistent dimensions/geometry do not immediately draw red. |
| UT-SPLINE-001 | Select and drag spline fit points plus endpoint tangent handles after creation. |
| UT-LINEARC-001 | Continue a line into tangent-arc mode by hovering the last vertex, verify no mirrored preview line, and confirm tangent-arc key-in creates a radius dimension. |
| UT-UI-001 | Retest left/right side-docked toolbar groups: compact/expand buttons should collapse vertically to a header-only group with a single chevron, double-clicking the drag header should not trigger collapse or leave a drag state, and top/bottom/floating groups should not show dead collapse controls. |
| UT-ICON-001 | Confirm toolbar icon art size feels right and no visible hotkey labels obscure the icons. |
| UT-ICON-002 | Visually evaluate the reworked construction, split/scissors, scale, linear pattern, circular pattern, rotate, and text icon motifs. |

These rows are still open and should not be treated as fixed yet.

| ID | Open Work |
|---|---|
| UT-SOLVER-001 | Dimensioned geometry drag/deletion robustness. Rectangle side dimension edits after resize/drag, retroactive rectangle side dimensioning, redundant rectangle-side angle failure painting, one-/two-dimension rectangle edge and vertex drag anchor travel, and filleted/chamfered dimensioned-rectangle drag with radius/bridge dimensions are app-verified. Broader dimension dragging and deletion cleanup still remain open. |
| UT-SOLVER-004 | Uniform entity drag behavior for all applicable entity geometry. Rectangle partial-dimension edge drag, partial-dimension vertex decomposition, and full-dimension drag coherence are app-verified, and polygon center/midpoint/whole drag plus circle center/circumference drag are app-verified. Remaining entity classes still need entity-by-entity passes. |
| UT-SOLVER-005 | Entity-agnostic constraint-driven drag planner. `DRAG-LINE-001` line endpoint dimension-preserving fallback is app-verified. Fix, Equal, Concentric, Midpoint, Tangent, point-to-line distance free-direction drag, driving radius-dimensioned circle edge drag, driving ellipse-axis drag, and arc sweep-dimension translation are coded and auto-passed; running-app/user retest and remaining entity/grip coverage still open. |
| UT-SOLVER-006 | Diagonal derived dimensions should be overconstrained when the referenced geometry is already fixed by width/height dimensions. |
| UT-SOLVER-007 | After editing a driving dimension value, dragging/rotating the associated geometry keeps dimension graphics/anchors traveling with that geometry. |
| UT-SOLVER-002 | Coincident constraint vertex welding. Line-chain endpoint welding is app-verified for preview and release; broader mixed-entity coincidence coverage remains open. |
| UT-SOLVER-003 | Deleted vertical constraint reasserting through dimension dragging. Persistent dimension anchor drag skip-commit is app-verified; exact deleted-vertical workflow still needs user retest. |
| UT-CONSTRAINT-001 | Fix constraints pin/fix referenced geometry during drag/solve. Coded and auto-passed for core drag plus canvas preview; running-app/user retest still open. |
| UT-CONSTRAINT-002 | Equal constraints enforce equal geometry during drag/solve. Coded and auto-passed for core equal line/radius propagation plus canvas preview; running-app/user retest still open. |

## Queued User-Tested Failures

| ID | Behavior | User Status | Automated Status | App Status | Current Stage |
|---|---|---|---|---|---|
| UT-CORNER-001 | Fillet/Chamfer activate without valid preselection, accept exactly two converging edges or one two-edge vertex, preserve constraints, use shortest fillet sweep, and support keyed size plus drag/post-create dimension adjustment. | USER-FAILED | AUTO-PASSED | PARTIAL | Corner resolver, modal pre/post selection, keyed tool-size field, stale-corner constraint replacement, shortest fillet sweep, generated dimensions, keyed Equal chains, and dimensioned fillet/chamfer drag are coded. Running-app drag checks passed for radius/bridge and length dimensions moving with dragged geometry. Still open: interactive post-selection size preview before confirm and dimensions directly attached to the trimmed edge refreshing to shortened segment length |
| UT-SPLINE-001 | Spline tangent handles and fit points draw, select, and drag-edit correctly. | USER-FAILED | AUTO-PASSED | APP-VERIFIED | Coded and app-verified; awaiting user retest |
| UT-LINEARC-001 | Line/tangent-arc preview mode switching, vertex drawing, and keyed tangent-arc dimension creation are coherent. | USER-FAILED | AUTO-PASSED | APP-VERIFIED | Coded and app-verified; awaiting user retest |
| UT-SOLVER-001 | Dragging dimensioned geometry respects dimensions, retroactive side dimensions can be added, redundant constrained dimensions paint failed, and deleting dimensions clears stale broken solve state. | USER-FAILED | PARTIAL | PARTIAL | Rectangle partial-dimension edge drag, partial-dimension vertex decomposition, and two-dimension anchor travel are coded, auto-passed, and app-verified. Retroactive rectangle side dimensioning and redundant rectangle-side angle failure painting remain app-verified; broader non-rectangle dimension drag/deletion robustness remains queued |
| UT-SOLVER-004 | Entity-specific drag grips behave uniformly: centers/midpoints translate, circle circumference edits diameter/radius, polygons can be free-dragged, dimensioned rectangle vertex drags do not break the solve, and point/edge drags edit only the dragged geometry. | USER-FAILED | PARTIAL | PARTIAL | Rectangle partial-dimension edge drag, partial-dimension vertex decomposition, and full-dimension drag coherence are coded, auto-passed, and app-verified. Polygon center/midpoint/whole drag and circle center/circumference drag are coded, auto-passed, and app-verified; broader entity matrix still open |
| UT-SOLVER-005 | Drag behavior is determined by current solver constraints and grip degrees of freedom across every applicable entity type, not by rectangle-only special cases. | USER-REQUESTED | PARTIAL | PARTIAL | `DRAG-LINE-001` line endpoint dimension-preserving fallback coded, auto-passed, and app-verified; broader entity/grip matrix remains open |
| UT-SOLVER-006 | Diagonal point-to-point driving dimensions over already width/height constrained geometry are marked overconstrained/unsatisfied. | APP-VERIFIED | PASS | OPEN | Dev183c2c1: bounded orthogonal proof, installed rejection/Undo/Redo/native reopen verified; Ryan acceptance pending |
| UT-SOLVER-007 | Persistent dimension graphics/anchors travel with geometry after the driving dimension value has been edited. | USER-FAILED | AUTO-PASSED | APP-VERIFIED | Dimension anchors and canvas-point dimension references now transform with selected/document translate and rotate paths. Rebuilt-app browser verification confirmed a keyed 10-unit line dimension followed Translate by `+96,-48` screen px and Rotate to the expected `391.2,310` anchor while keeping value `10`; exact user rectangle workflow still worth retesting |
| UT-SOLVER-008 | Angular dimensions respect selected supplementary angles and do not flip the displayed/stored span when the label crosses the acute side. | USER-FAILED | AUTO-PASSED | APP-VERIFIED | Coded and app-verified: two converging lines produced a persistent Angle input of `135` from the obtuse-side placement, then dragging the dimension label into the acute-side area kept value/rendered span at `135`; awaiting user retest |
| UT-SOLVER-002 | Coincident constraints weld vertices for drag/solve behavior. | USER-FAILED | PARTIAL | PARTIAL | Line-chain coincident endpoint drag is coded, auto-passed, and app-verified for live preview plus server release; broader mixed-entity coincidence matrix remains queued |
| UT-ELLIPSE-001 | Keyed-in ellipse creation does not create broken solves or red failed-state geometry on creation. | USER-FAILED | AUTO-PASSED | CODED | Custom keyed ellipse axis dimensions resolve as satisfied; needs app/user retest |
| UT-SOLVER-003 | Deleted vertical constraints do not reassert through associated dimension dragging. | USER-FAILED | PARTIAL | PARTIAL | Persistent dimension anchor drag now skips synthetic blur/change value commits, is auto-passed, and is app-verified with no value-change callback; exact deleted-vertical workflow still queued for user retest |
| UT-CONSTRAINT-001 | Fix constraints pin/fix referenced geometry during drag/solve. | USER-FAILED | AUTO-PASSED | CODED | Core drag and canvas preview block fixed references; needs app/user retest |
| UT-CONSTRAINT-002 | Equal constraints enforce equal geometry during drag/solve. | USER-FAILED | AUTO-PASSED | CODED | Core drag and canvas preview propagate equal line length and circle-like radius; needs app/user retest |
| UT-UI-001 | Left/right docked toolbars have no stray horizontal scrollbar and can collapse. | USER-REQUESTED | AUTO-PASSED | APP-VERIFIED | Header-only vertical side collapse with single chevrons coded and app-verified; double-click header no longer triggers compaction or leaves drag state; awaiting user retest |
| UT-ICON-001 | Toolbar icons are larger and hotkey labels no longer block icon art. | USER-REQUESTED | AUTO-PASSED | APP-VERIFIED | Visible hotkey labels removed and icon art enlarged; awaiting user visual eval |
| UT-ICON-002 | Construction, cut-at-point, scale, pattern, circular pattern, rotate, and text icons match requested artwork. | USER-REQUESTED | AUTO-PASSED | APP-VERIFIED | Requested motifs coded and DOM-verified; awaiting user visual eval |

## Update Rules

- Keep user status separate from Codex verification. A Codex app check can move `App Status` to `APP-VERIFIED`, but only the user can move `User Status` to `USER-PASSED`.
- When a new user report arrives mid-task, add it here and to `docs/dev/bug-feature-log.md`, then continue the active task unless it directly applies to that task.
- When a patch is coded, update the row to `CODED`; after focused tests pass, update to `AUTO-PASSED`; after running-app/canvas verification, update to `APP-VERIFIED`.
- After finishing one active row, pick the next open row from this tracker before going idle.
