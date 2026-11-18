# Missing Layer Plot Style

Ryan's flight flat `HMI-GALV-FNDANC72-14-026-FLT` Rev A reproduced the
Production cleanup refusal on the exact installed `ae6304e` source. The received
DXF's SHA-256 is
`b9b38525649126cc9b6449c0bfffc110e0715f1c6d8959ad6affc2cefb14d239`.
The customer file is retained outside the repository; tests use synthetic data.

## Cause and Scope

The seven planar cubic splines load in the geometry reader. The metadata
preparation step rejects layer `0`'s group `390` reference to absent handle `F`.
This is a plot-style pointer, not bend geometry or a design constraint. See the
[Autodesk LAYER reference](https://help.autodesk.com/cloudhelp/2020/ENU/AutoCAD-DXF/files/GUID-D94802B0-8BE8-4AC9-8054-17197688AFDB.htm).

Only a single syntactically valid, unresolved group 390 in a recognized layer
table record can be omitted from the working copy. It requires the expected
subclasses, a named layer, and a valid layer-table owner. Valid plot-style
objects stay intact; malformed/duplicate values, wrong record contexts, geometry
targets and unrelated missing references still refuse. The original is never
modified. The shared preparation path covers local Open, Sync launches and the
normalize API; no source filename-specific bypass is introduced.

Independent review identified an offset hazard in the pinned parser: it uses
StringReader (which accepts bare CR) but counts byte offsets at LF. The metadata
boundary now refuses every bare-CR separator before offset-based inspection or
removal, including mixtures with CRLF. Valid LF, CRLF and mixed LF/CRLF remain
supported. The canonical parser is also fixed in upstream Sync commit
`27a2939204c74fd62608328ff24341a40fe1ab73` and imported verbatim through the
refreshed vendor pin. Its standalone tests reproduce seven pre-fix failures and
pass all 21 cases after the correction. This does not deploy the separate Sync
application; DXFER includes the corrected shared algorithm directly.

## Verification

- Synthetic regression fails on the installed baseline and passes with the fix.
- Production DXF subset before offset controls: 281 tests passed; full C# suite
  before the vendor refresh: 1,127 passed. Final pinned-build results are recorded
  in the deployment evidence.
- JavaScript and publish-verifier tests: 260 passed.
- Exact received file: local Open, download/reopen and normalize API pass.
  All seven splines retain degree, control coordinates, knots and weights.
  Signed zero normalizes to zero and omitted unit weights become explicit,
  without a geometric change. No curves are removed by cleanup.
- Unsafe material-reference control refuses and preserves the prior drawing's
  export byte-for-byte. Source hash is unchanged. No Sync callback is used in
  this customer-file replay.
- Existing synthetic cleanup browser replay passes local Open, normalize API,
  fake-loopback Sync callbacks, refusal and rendering. Its old radius checks
  were updated from textual decimal spelling to exact numeric values to match
  the already-installed round-trip precision writer.
- Desktop screenshot shows the complete flight. A fresh 390px viewport renders
  the geometry, but the existing tool palette overlaps it; this is not mobile
  layout acceptance or a claim that the unrelated narrow-workspace issue is fixed.

Evidence: `/tmp/dxfer-flight-20261118-wfvLFb/browser-fresh-viewports/report.json`
and screenshots; earlier failed harness attempts remain preserved. The first
attempt had an unavailable local server, and the next exposed a signed-zero
comparison in the test, not changed curve geometry.
The final offset controls reproduce coincident byte offsets for unrelated
references in the pinned parser, and verify refusal at the metadata boundary.

## Limits and Existing Records

This fixes the metadata admission failure, not certified spline metrology.
The current spline sampler reports unrotated bounds approximately 16.2111 by
16.0651 inches; auto-normalization reports approximately 16.2112 by 15.1352.
Spline cut length and contour count intentionally remain null with review
reasons. No automatic polyline conversion or guessed cut length was added.
An independent cubic-spline audit found one closed boundary and approximately
65.6743 inches of perimeter, with unrotated extrema 16.211512823 by
16.065118477 inches. Those investigative results are not a production
tolerance-certified implementation and are not written into Sync. The sampler's
width is about 0.00037 inch lower than those extrema; this limitation is retained
explicitly rather than describing sampled bounds as exact.

No installed service, credential, Sync artifact, definition or database record
was changed by these checks. Existing missing bounds require reopening or
explicit reprocessing after deployment; no historical data repair is claimed.
This patch is based on Production, not the held Dev solver candidate. Test
must receive only this scoped patch on its own branch, preserving its auth and
environment differences.
