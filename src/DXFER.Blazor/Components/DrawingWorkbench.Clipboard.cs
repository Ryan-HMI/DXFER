using DXFER.Core.Documents;
using DXFER.Core.Geometry;
using DXFER.Core.Operations;

namespace DXFER.Blazor.Components;

public partial class DrawingWorkbench
{
    // Keep this per circuit. Never put drawing data on the system clipboard.
    private DrawingClipboard? _clipboard;
    private Task? _copyInProgress;
    private DrawingDocument? _pasteTarget;
    private int _pasteTicket;
    private int _anchorIndex;
    private string[]? _pendingPastedIds;
    private static readonly string[] AnchorLabels =
        ["Top left", "Top center", "Top right", "Middle left", "Center", "Middle right", "Bottom left", "Bottom center", "Bottom right"];

    private bool CanUseClipboard => EnableFullEditing && !_isReplacingDocument && _cleanupSource is null
        && _document.Metadata.Mode == DrawingDocumentMode.Editable && !PatternEditing;

    private async Task CopySelectionAsync()
    {
        if (!CanUseClipboard || _activeTool == WorkbenchTool.Paste) return;
        var source = _document;
        await SyncSelectionFromCanvasAsync();
        if (!CanUseClipboard || !ReferenceEquals(source, _document)) return;
        _solveFailureStatus = null;
        if (!DrawingClipboard.TryCopy(source, _selectedEntityIds, out var copy, out var reason))
        {
            _clipboard = null;
            _status = reason;
            return;
        }
        _clipboard = copy!;
        _status = $"Copied {ClipboardCount}." + (copy!.HasExternalLinks ? " Links to unselected geometry excluded." : "");
        _focusCanvasAfterRender = true;
    }

    private string ClipboardCount => _clipboard!.Geometry.Entities.Count == 1 ? "1 entity" : $"{_clipboard.Geometry.Entities.Count} entities";

    private async Task BeginPasteAsync()
    {
        // Ctrl+V can arrive before a fast Ctrl+C has read the canvas selection.
        if (_copyInProgress is { } copying) await copying;
        if (!CanUseClipboard || _activeTool == WorkbenchTool.Paste) return;
        _solveFailureStatus = null;
        if (_clipboard is null)
        {
            _status = "Nothing copied in this session.";
            return;
        }
        if (!_clipboard.CanPaste(_document, out var reason))
        {
            _status = reason;
            return;
        }
        _pasteTarget = _document;
        _pasteTicket++;
        _anchorIndex = 4;
        ResetSelection();
        ActivateTool(WorkbenchTool.Paste, $"Paste {ClipboardCount}. Place the anchor.");
        _focusCanvasAfterRender = true;
    }

    private async Task ChoosePasteAnchor(int index)
    {
        if (_canvas is null || _activeTool != WorkbenchTool.Paste) return;
        _anchorIndex = index;
        _status = index == 9 ? "Pick an anchor on the preview." : $"Paste {ClipboardCount}. Place the anchor.";
        await _canvas.SetPasteAnchorAsync(index);
        _focusCanvasAfterRender = true;
    }

    private async Task<bool> PasteAtAsync(int ticket, double dx, double dy)
    {
        if (_activeTool != WorkbenchTool.Paste || ticket != _pasteTicket || _clipboard is null || !CanUseClipboard)
            return false;
        if (!ReferenceEquals(_pasteTarget, _document))
        {
            OnToolCanceled();
            _status = "Drawing changed. Paste canceled.";
            return false;
        }
        var start = _document.Entities.Count;
        if (!_clipboard.TryPaste(_document, new Point2(dx, dy), out var next, out var reason))
        {
            _status = reason;
            await InvokeAsync(StateHasChanged);
            return false;
        }
        if (!ApplyDocumentChange(next, $"Pasted {ClipboardCount}."))
        {
            await InvokeAsync(StateHasChanged);
            return false;
        }
        _pendingPastedIds = next.Entities.Skip(start).Select(e => e.Id.Value).ToArray();
        _activeTool = null;
        _pasteTarget = null;
        _focusCanvasAfterRender = true;
        await InvokeAsync(StateHasChanged);
        return true;
    }
}
