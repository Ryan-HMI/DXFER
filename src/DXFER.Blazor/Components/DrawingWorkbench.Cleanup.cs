using DXFER.Core.Documents;

namespace DXFER.Blazor.Components;

public partial class DrawingWorkbench
{
    private DrawingDocument? _cleanupSource;
    private bool _deletingLayers;

    private void OpenCleanup(bool layers)
    {
        if (!EnableFullEditing || LayersReadOnly || PatternEditing || _isReplacingDocument ||
            _cleanupSource is not null || (!layers && !HasDocument)) return;
        _deletingLayers = layers;
        _cleanupSource = _document;
    }

    private void CloseCleanup() => _cleanupSource = null;

    private string? CommitCleanup(DrawingDocument source, DrawingDocument candidate, int count)
    {
        if (!EnableFullEditing || LayersReadOnly || _isReplacingDocument || PatternEditing ||
            !ReferenceEquals(source, _document) || !ReferenceEquals(source, _cleanupSource))
            return "Drawing changed. Close and reopen the review.";

        var status = _deletingLayers
            ? $"Deleted {count} unused layer{(count == 1 ? "" : "s")}."
            : $"Applied {count} geometry repair{(count == 1 ? "" : "s")}.";
        var accepted = _deletingLayers
            ? ApplyDocumentChange(candidate, status)
            : ApplyDirectGeometryChange(candidate, status, topologyChange: true);
        if (!accepted) return _solveFailureStatus ?? _status;

        ClearCornerPreview();
        ResetSelection();
        _pendingCircleSplit = null;
        _activeTool = null;
        _layerError = null;
        if (_deletingLayers && !Layers.ContainsKey(_selectedLayerName)) PickLayer(_document.Metadata.ActiveLayerName);
        _duplicateCleanupStatus = status;
        return null;
    }
}
