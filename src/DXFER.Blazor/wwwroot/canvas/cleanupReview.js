// The review canvas shares path rendering with the editor, but has no
// pointer handlers, solver bridge or mutable selection of its own.
export function createCleanupReview(dialog, source, drawEntity, fitView) {
  const canvas = dialog.querySelector("canvas");
  const onCancel = event => {
    event.preventDefault();
    dialog.querySelector("[data-close]")?.click();
  };
  dialog.addEventListener("cancel", onCancel);
  dialog.showModal();

  let changes = new Map();
  let markers = [];
  let focus = -1;
  function paint() {
    if (!canvas || !dialog.open || !canvas.clientWidth || !canvas.clientHeight) return;
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    const context = canvas.getContext("2d");
    context.scale(dpr, dpr);
    const colors = getComputedStyle(canvas);
    const accent = colors.getPropertyValue("--review-accent").trim();
    const muted = colors.getPropertyValue("--review-muted").trim();
    const warning = colors.getPropertyValue("--review-warning").trim();
    const active = markers[focus];
    const view = fitView(source, { width, height });
    if (active) {
      view.scale *= 7;
      view.offsetX = width / 2 - active.x * view.scale;
      view.offsetY = height / 2 + active.y * view.scale;
    }
    const state = { canvas, context, view };
    const highlighted = new Set();
    for (const mark of active ? [active] : markers) {
      if (!active && !mark.selected) continue;
      highlighted.add(mark.entityId);
      if (mark.otherId) highlighted.add(mark.otherId);
    }
    for (const entity of source.entities) {
      const bright = highlighted.has(entity.id);
      drawEntity(state, changes.get(entity.id) ?? entity, {
        strokeStyle: bright ? accent : muted, lineWidth: bright ? 2 : 1.15
      });
    }

    for (const mark of active ? [active] : markers) {
      const x = mark.x * view.scale + view.offsetX;
      const y = view.offsetY - mark.y * view.scale;
      context.strokeStyle = mark.canApply ? mark.selected ? accent : muted : warning;
      context.lineWidth = 2;
      context.beginPath();
      context.arc(x, y, active ? 12 : 7, 0, Math.PI * 2);
      context.stroke();
    }
  }

  const observer = canvas ? new ResizeObserver(paint) : null;
  observer?.observe(canvas);
  return {
    update(partial, replacements, locations, index) {
      const all = dialog.querySelector("[data-all]");
      if (all) all.indeterminate = partial;
      if (!canvas) return;
      changes = new Map(replacements.map(e => [e.id, e]));
      markers = locations;
      focus = index;
      paint();
    },
    close() { dialog.close(); },
    dispose() {
      observer?.disconnect();
      dialog.removeEventListener("cancel", onCancel);
      if (dialog.open) dialog.close();
    }
  };
}
