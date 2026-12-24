// The widget is ordered like the screen, while drawing Y increases upwards.
export function pasteAnchor(bounds, index) {
  const col = index % 3, row = Math.floor(index / 3);
  return {
    x: [bounds.minX, (bounds.minX + bounds.maxX) / 2, bounds.maxX][col],
    y: [bounds.maxY, (bounds.minY + bounds.maxY) / 2, bounds.minY][row]
  };
}

export function createPastePlacement(document, bounds, ticket) {
  if (!bounds) return null;
  return {
    document, bounds, ticket, anchor: pasteAnchor(bounds, 4),
    delta: {x: 0, y: 0}, picking: false, snapped: false, pending: false
  };
}

// During a custom pick, measure in the ghost's local space. No placement
// occurs until the operator clicks again to give the new anchor a destination.
export function aimPaste(paste, point, snapped) {
  if (paste.pending) return;
  paste.snapped = snapped;
  if (paste.picking) {
    paste.anchor = point;
  } else {
    paste.delta = {x: point.x - paste.anchor.x, y: point.y - paste.anchor.y};
  }
}

export function pasteView(view, delta) {
  return {
    ...view,
    offsetX: view.offsetX + delta.x * view.scale,
    offsetY: view.offsetY - delta.y * view.scale
  };
}
