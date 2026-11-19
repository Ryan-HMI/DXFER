# Display metadata import compatibility

## Reproduction

The current Sync download was not the earlier 20,727-byte export. Its SHA-256 is
`7a6d2a2fe36411f43919468a3d672f18bed49b0ef779d384a697766cfca2a143`,
with 30,488,187 source bytes. On baseline `275a23e`, the first refusal was the
root dictionary key `ACAD_DETAILVIEWSTYLE`. Later display records needed their
own recognition too. The source contains seven planar cubic splines; almost
all file size is an embedded thumbnail, not additional model geometry.

## Bounded change

- Accept only empty detail-view, section-view, and APPDATA root dictionaries.
- Traverse viewport-owned SUN lighting through the documented VPORT 361 link;
  validate ownership, known numeric fields, and absence of opaque payloads.
- Recognize the named TABLESTYLE extension and CELLSTYLEMAP scalar data, with
  object references limited to STYLE/LTYPE symbol-table records.
- Accept recomposition records only when the count matches TABLESTYLE links.
- Recognize XCLIPFRAME only as the standard 0/1/2 dictionary variable.
- Retain these records in the intermediate working copy. Geometry export still
  writes manufacturing geometry; original Sync evidence remains unchanged.
- Continue refusing unknown roles, nonempty application dictionaries, geometry
  references, broken ownership, malformed payloads, and unsupported geometry.

The public normalization API and local Open previously capped files at 25 MiB,
and Kestrel's default request cap rejected this file earlier still. All input
paths now use a bounded 64 MiB reader; the normalization endpoint alone allows
one additional MiB for multipart overhead. Sync downloads are counted while
streaming, including when Content-Length is missing or incorrect. Oversize
inputs are rejected without replacing the current document.

The viewport ownership rule is documented by Autodesk:
https://help.autodesk.com/cloudhelp/2019/ENU/OARX-RefGuide/files/OREF-AcDbSun.html

## Evidence boundaries

The owner reproduced the exact source hash before editing. The source is not
committed to the repository. Tests use synthetic metadata and optionally an
explicit local source path. Browser tests must exercise the Sync download path
as well as local Open and normalization. A loopback-only synthetic callback is
not evidence of a customer artifact being saved to Sync.

No existing artifact is rewritten by deployment. A fresh launch or explicit
normalization is still needed for existing failed imports. Spline cut length
and closed-contour certification remain review-required; this change does not
claim manufacturing tolerance or waive that review.
