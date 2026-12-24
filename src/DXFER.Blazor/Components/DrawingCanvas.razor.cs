using DXFER.Blazor.Interop;
using DXFER.Core.Documents;
using DXFER.Core.Operations;
using DXFER.Core.Sketching;
using Microsoft.AspNetCore.Components;
using Microsoft.JSInterop;

namespace DXFER.Blazor.Components;

public partial class DrawingCanvas : IAsyncDisposable
{
    internal const string CanvasModulePath = "./_content/DXFER.Blazor/drawingCanvas.js?v=20261224-clipboard";

    private ElementReference _canvas;
    private ElementReference _dimensionOverlay;
    private IJSObjectReference? _module;
    private IJSObjectReference? _canvasInstance;
    private DotNetObjectReference<DrawingCanvas>? _dotNetReference;
    private DrawingDocument? _renderedDocument;
    private WorkbenchTool? _renderedActiveTool;
    private bool? _renderedOriginAxes;
    private bool? _renderedAllConstraints;
    private (GrainDirection Direction, double? Angle)? _renderedGrain;
    private bool? _renderedConstructionMode;
    private bool? _renderedAutomaticSnap;
    private bool? _renderedInvertZoom;
    private int _renderedSelectionResetToken;
    private int _renderedDocumentFitToken = -1;
    private MeasurementSpan? _renderedMeasurement;
    private string? _renderedMeasurementUnits;
    private DrawingDocument? _renderedCornerPreview;
    private double _renderedCornerSize = double.NaN;
    private bool _renderedPatternEditing;

    [Parameter]
    public MeasurementSpan? Measurement { get; set; }

    [Parameter]
    public string MeasurementUnits { get; set; } = "Unspecified";

    [Inject]
    private IJSRuntime JsRuntime { get; set; } = default!;

    [Inject]
    private ISketchSolver SketchSolver { get; set; } = default!;

    private bool IsPlaneGcsEnabled => SketchSolver is PlaneGcsSketchSolverAdapter;

    [Parameter]
    public DrawingDocument? Document { get; set; }

    [Parameter]
    public DrawingDocument? FullDocument { get; set; }

    [JSInvokable]
    public object GetPlaneGcsDragPreview(string key, CanvasPointDto start, CanvasPointDto end, bool constrain,
        PlaneGcsConstraint? temporarySnapIntent = null)
    {
        var fullDocument = FullDocument ?? Document;
        CanvasDocumentDto? preview = null;
        string reason;
        if (SketchSolver is not PlaneGcsSketchSolverAdapter adapter)
            reason = "PlaneGCS is not enabled for this canvas.";
        else if (fullDocument is null)
            reason = "No document is available for the PlaneGCS drag preview.";
        else if (fullDocument.Metadata.Mode == DrawingDocumentMode.ReferenceOnly)
            reason = "Reference-only document cannot be edited.";
        else if (adapter.TryApplyDrag(fullDocument, key, new(start.X, start.Y), new(end.X, end.Y),
                     constrain, out var next, out reason, automaticSnapConstraints: false,
                     temporarySnapIntent: temporarySnapIntent))
        {
            if (DrawingLayerService.PreservesProtectedGeometry(fullDocument, next))
                preview = CanvasDocumentDto.FromDocument(next);
            else
                reason = "A hidden or locked layer would change. Geometry unchanged.";
        }
        return new { document = preview, reason, engine = "PlaneGCS" };
    }

    [JSInvokable]
    public object GetOffsetPreview(string[] ids, CanvasPointDto through, double? requestedDistance)
    {
        var document = IsPlaneGcsEnabled ? FullDocument ?? Document : Document;
        var index = 0;
        if (document is null) return new { document = (CanvasDocumentDto?)null };
        var accepted = SelectionOffsetService.TryOffset(document, ids, new(through.X, through.Y),
            kind => EntityId.Create($"offset-preview-{++index}"),
            out var next, out var count, out var reason, out var anchor, out var distance, requestedDistance,
            retainIntent: IsPlaneGcsEnabled);
        if (accepted && IsPlaneGcsEnabled)
        {
            var solved = SketchSolver.Solve(new SketchSolveRequest(next, [], []));
            accepted = solved.Status == SketchSolveStatus.Solved
                && DrawingLayerService.PreservesProtectedGeometry(document, solved.Document);
            if (accepted) next = solved.Document;
            else reason = solved.Diagnostics.Count > 0 ? string.Join(" ", solved.Diagnostics)
                : "PlaneGCS offset preview could not preserve protected geometry. Geometry unchanged.";
        }
        var preview = accepted ? new DrawingDocument(next.Entities.TakeLast(count), [], [], next.Metadata) : null;
        return new { document = preview is null ? null : CanvasDocumentDto.FromDocument(preview),
            anchor = new CanvasPointDto(anchor.X, anchor.Y), distance, reason };
    }

    [Parameter] public DrawingDocument? CornerPreview { get; set; }
    [Parameter] public DrawingDocument? PatternPreview { get; set; }
    [Parameter] public bool PatternEditing { get; set; }
    [Parameter] public RenderFragment? PatternControls { get; set; }
    [Parameter] public Action<string, double, double, string, CanvasCreationSnapDto[]?>? PatternCenterChanged { get; set; }
    [Parameter] public Action<string, bool>? PatternCenterPicked { get; set; }
    [Parameter] public Action<string, string, string>? PatternDirectionPicked { get; set; }

    [JSInvokable]
    public async Task OnPatternCenterPicked(string patternId, bool additive)
    {
        PatternCenterPicked?.Invoke(patternId, additive);
        await InvokeAsync(StateHasChanged);
    }

    public async Task PickPatternCenterAsync(DrawingDocument document, string key, bool additive, bool endPatternEditing = false)
    {
        if (_canvasInstance is null) return;
        await _canvasInstance.InvokeVoidAsync("setDocument", CanvasDocumentDto.FromDocument(document), false);
        if (endPatternEditing)
        {
            // Finish the unchanged draft before the canvas's edit-mode guard.
            // Ordinary constraint/dimension picks must retain their active draft.
            await _canvasInstance.InvokeVoidAsync("setCornerPreview", null, null, CornerSize, false);
            await _canvasInstance.InvokeVoidAsync("setActiveTool", "select");
        }
        await _canvasInstance.InvokeVoidAsync("pickPatternCenter", key, additive);
    }

    [JSInvokable]
    public async Task OnPatternDirectionPicked(string patternId, string axis, string reference)
    {
        PatternDirectionPicked?.Invoke(patternId, axis, reference);
        await InvokeAsync(StateHasChanged);
    }

    [JSInvokable]
    public async Task OnPatternCenterChanged(string patternId, double x, double y, string phase,
        CanvasCreationSnapDto[]? creationSnaps = null)
    {
        PatternCenterChanged?.Invoke(patternId, x, y, phase, creationSnaps);
        await InvokeAsync(StateHasChanged);
    }

    [JSInvokable]
    public CanvasDocumentDto? GetOffsetDragPreview(string key, CanvasPointDto start, CanvasPointDto end, bool constrain)
    {
        if (IsPlaneGcsEnabled || Document is null || (!Document.Constraints.Any(c => c.Kind == SketchConstraintKind.Offset) && Document.Metadata.Patterns.Count == 0)) return null;
        return SketchGeometryDragService.TryApplyDrag(Document, key, new(start.X,start.Y), new(end.X,end.Y),
            constrain, out var next, out _, automaticSnapConstraints: false)
            && DrawingLayerService.PreservesProtectedGeometry(Document, next) ? CanvasDocumentDto.FromDocument(next) : null;
    }
    [Parameter] public CanvasPointDto? CornerHandle { get; set; }
    [Parameter] public double CornerSize { get; set; }
    [Parameter] public Action<double>? CornerSizeChanged { get; set; }
    [Parameter] public Action? CornerApplyRequested { get; set; }

    [JSInvokable]
    public Task OnCornerSizeChanged(double value)
    {
        CornerSizeChanged?.Invoke(value);
        return Task.CompletedTask;
    }

    [JSInvokable]
    public Task OnCornerApplyRequested()
    {
        CornerApplyRequested?.Invoke();
        return Task.CompletedTask;
    }

    private async Task SetCornerPreviewAsync()
    {
        var preview = PatternEditing ? PatternPreview : CornerPreview;
        if (_canvasInstance is null || (ReferenceEquals(_renderedCornerPreview, preview) && _renderedCornerSize == CornerSize && _renderedPatternEditing == PatternEditing)) return;
        _renderedCornerPreview = preview;
        _renderedCornerSize = CornerSize;
        _renderedPatternEditing = PatternEditing;
        await _canvasInstance.InvokeVoidAsync("setCornerPreview", preview is null ? null : CanvasDocumentDto.FromDocument(preview), PatternEditing ? null : CornerHandle, CornerSize, PatternEditing);
    }

    [Parameter]
    public bool ShowToolbar { get; set; } = true;

    [Parameter]
    public int DocumentFitToken { get; set; }

    [Parameter]
    public bool ShowOriginAxes { get; set; }

    [Parameter]
    public bool ShowAllConstraints { get; set; }

    [Parameter]
    public WorkbenchTool? ActiveTool { get; set; }

    [Parameter] public DrawingDocument? PasteGeometry { get; set; }
    [Parameter] public int PasteTicket { get; set; }
    [Parameter] public Func<int, double, double, Task<bool>>? PasteRequested { get; set; }

    [JSInvokable]
    public Task<bool> OnPasteRequested(int ticket, double dx, double dy) =>
        PasteRequested?.Invoke(ticket, dx, dy) ?? Task.FromResult(false);

    public ValueTask SetPasteAnchorAsync(int index) =>
        _canvasInstance?.InvokeVoidAsync("setPasteAnchor", index) ?? ValueTask.CompletedTask;

    [Parameter]
    public GrainDirection GrainDirection { get; set; } = GrainDirection.None;

    [Parameter]
    public double? GrainAngleDegrees { get; set; }

    [Parameter]
    public bool ConstructionMode { get; set; }

    [Parameter]
    public bool AutomaticSnapConstraints { get; set; } = true;

    [Parameter]
    public bool InvertWheelZoom { get; set; }

    [Parameter]
    public int SelectionResetToken { get; set; }

    [Parameter]
    public Action<string?>? HoveredEntityChanged { get; set; }

    [Parameter]
    public Action<IReadOnlySet<string>>? SelectionChanged { get; set; }

    [Parameter]
    public Action<string?>? ActiveSelectionChanged { get; set; }

    [Parameter] public Func<string?, string[], double, double, Task>? ContextMenuRequested { get; set; }

    [JSInvokable]
    public Task OnContextMenuRequested(string? key, string[] selection, double x, double y) =>
        ContextMenuRequested?.Invoke(key, selection, x, y) ?? Task.CompletedTask;

    [Parameter]
    public Action<string, IReadOnlyList<CanvasPointDto>, IReadOnlyDictionary<string, double>, string?, bool, IReadOnlyList<CanvasCreationSnapDto>?>? ToolCommitRequested { get; set; }

    [Parameter]
    public Action<string, double, bool>? SlotCommitRequested { get; set; }

    [Parameter]
    public Action<string>? ToolFeedbackRequested { get; set; }

    [Parameter]
    public Action<string>? ToolModeChanged { get; set; }

    [Parameter]
    public Action<string, CanvasPointDto>? SplitAtPointRequested { get; set; }

    [Parameter]
    public Action<string>? ConstructionToggleRequested { get; set; }

    [Parameter]
    public Action<string, IReadOnlyList<CanvasPointDto>, IReadOnlyDictionary<string, double>>? ModifyToolCommitRequested { get; set; }

    [Parameter]
    public Action<string, CanvasPointDto>? AddSplinePointRequested { get; set; }

    [Parameter]
    public Action<string, CanvasPointDto>? PowerTrimRequested { get; set; }

    [Parameter]
    public Action<IReadOnlyList<CanvasPowerTrimPickDto>>? PowerTrimCrossingRequested { get; set; }

    [Parameter]
    public Action? ToolCancelRequested { get; set; }

    [Parameter]
    public Action<IReadOnlySet<string>>? DeleteSelectionRequested { get; set; }

    [Parameter]
    public Func<string, CanvasPointDto, CanvasPointDto, bool, PlaneGcsConstraint?, bool>? GeometryDragRequested { get; set; }

    [Parameter]
    public Action<string, double>? SketchDimensionValueChanged { get; set; }

    [Parameter]
    public Action<string, CanvasPointDto>? SketchDimensionAnchorChanged { get; set; }

    [Parameter]
    public Action<IReadOnlyList<string>, CanvasPointDto, bool>? SketchDimensionPlacementRequested { get; set; }

    protected string? HoveredEntityId { get; private set; }

    protected HashSet<string> SelectedEntityIds { get; } = new(StringComparer.Ordinal);

    protected string? ActiveSelectionKey { get; private set; }

    public async Task SelectEntitiesAsync(string[] ids)
    {
        SelectedEntityIds.Clear();
        foreach (var id in ids) SelectedEntityIds.Add(id);
        ActiveSelectionKey = ids.FirstOrDefault();
        if (_canvasInstance is not null) await _canvasInstance.InvokeVoidAsync("selectEntities", (object)ids);
        SelectionChanged?.Invoke(SelectedEntityIds);
        ActiveSelectionChanged?.Invoke(ActiveSelectionKey);
    }

    protected override async Task OnParametersSetAsync()
    {
        if (_canvasInstance is not null && _renderedSelectionResetToken != SelectionResetToken)
        {
            _renderedSelectionResetToken = SelectionResetToken;
            await ClearSelectionStateAsync();
        }

        if (_canvasInstance is not null && !ReferenceEquals(_renderedDocument, Document))
        {
            await SetCanvasDocumentAsync();
        }

        if (_canvasInstance is not null)
        {
            if (_renderedActiveTool != ActiveTool)
            {
                await SetActiveToolAsync();
            }

            await SetDisplayOptionsAsync();
            await SetMeasurementAsync();
            await SetCornerPreviewAsync();
        }
    }

    protected override async Task OnAfterRenderAsync(bool firstRender)
    {
        if (!firstRender)
        {
            if (_canvasInstance is not null) await _canvasInstance.InvokeVoidAsync("refreshPatternControls");
            return;
        }

        _dotNetReference = DotNetObjectReference.Create(this);
        _module = await JsRuntime.InvokeAsync<IJSObjectReference>("import", CanvasModulePath);
        _canvasInstance = await _module.InvokeAsync<IJSObjectReference>("createDrawingCanvas", _canvas, _dotNetReference,
            _dimensionOverlay, ConstraintIconGeometry.All, new { solverEngine = IsPlaneGcsEnabled ? "PlaneGCS" : "Legacy" });

        _renderedSelectionResetToken = SelectionResetToken;
        await SetCanvasDocumentAsync();
        await SetActiveToolAsync();
        await SetDisplayOptionsAsync();
        await SetMeasurementAsync();
        await SetCornerPreviewAsync();
    }

    private async Task SetMeasurementAsync()
    {
        if (_canvasInstance is null || (_renderedMeasurement == Measurement && _renderedMeasurementUnits == MeasurementUnits)) return;
        _renderedMeasurement = Measurement;
        _renderedMeasurementUnits = MeasurementUnits;
        await _canvasInstance.InvokeVoidAsync("setMeasurement", Measurement, MeasurementUnits);
    }

    public ValueTask FocusAsync() => _canvasInstance is null
        ? _canvas.FocusAsync(preventScroll: true)
        : _canvasInstance.InvokeVoidAsync("focus");

    public async Task FitToExtentsAsync()
    {
        if (_canvasInstance is null)
        {
            return;
        }

        await _canvasInstance.InvokeVoidAsync("fitToExtents");
    }

    public async Task SyncSelectionFromCanvasAsync()
    {
        if (_canvasInstance is null)
        {
            return;
        }

        var selectedKeys = await _canvasInstance.InvokeAsync<string[]>("getSelectedKeys");
        var activeSelectionKey = await _canvasInstance.InvokeAsync<string?>("getActiveSelectionKey");
        ApplySelectionState(selectedKeys, activeSelectionKey);
    }

    [JSInvokable]
    public Task OnEntityHovered(string? selectionKey)
    {
        if (StringComparer.Ordinal.Equals(HoveredEntityId, selectionKey))
        {
            return Task.CompletedTask;
        }

        HoveredEntityId = selectionKey;
        HoveredEntityChanged?.Invoke(HoveredEntityId);
        if (ShowToolbar) _ = InvokeAsync(StateHasChanged);
        return Task.CompletedTask;
    }

    [JSInvokable]
    public Task OnEntityClicked(string selectionKey)
    {
        if (StringComparer.Ordinal.Equals(ActiveSelectionKey, selectionKey))
        {
            SelectedEntityIds.Remove(selectionKey);
            ActiveSelectionKey = null;
        }
        else
        {
            SelectedEntityIds.Add(selectionKey);
            ActiveSelectionKey = selectionKey;
        }

        SelectionChanged?.Invoke(SelectedEntityIds);
        ActiveSelectionChanged?.Invoke(ActiveSelectionKey);
        _ = InvokeAsync(StateHasChanged);
        return Task.CompletedTask;
    }

    [JSInvokable]
    public Task OnSelectionChangedFromCanvas(string[] selectionKeys, string? activeSelectionKey)
    {
        ApplySelectionState(selectionKeys, activeSelectionKey);
        _ = InvokeAsync(StateHasChanged);
        return Task.CompletedTask;
    }

    private void ApplySelectionState(IEnumerable<string> selectionKeys, string? activeSelectionKey)
    {
        SelectedEntityIds.Clear();
        foreach (var selectionKey in selectionKeys)
        {
            SelectedEntityIds.Add(selectionKey);
        }

        ActiveSelectionKey = activeSelectionKey is not null && SelectedEntityIds.Contains(activeSelectionKey)
            ? activeSelectionKey
            : null;
        SelectionChanged?.Invoke(SelectedEntityIds);
        ActiveSelectionChanged?.Invoke(ActiveSelectionKey);
    }

    [JSInvokable]
    public Task OnSelectionCleared()
    {
        if (SelectedEntityIds.Count == 0)
        {
            return Task.CompletedTask;
        }

        SelectedEntityIds.Clear();
        ActiveSelectionKey = null;
        SelectionChanged?.Invoke(SelectedEntityIds);
        ActiveSelectionChanged?.Invoke(ActiveSelectionKey);
        _ = InvokeAsync(StateHasChanged);
        return Task.CompletedTask;
    }

    [JSInvokable]
    public Task CommitLineSlot(string centerlineReferenceKey, double width, bool keyedWidth)
    {
        SlotCommitRequested?.Invoke(centerlineReferenceKey, width, keyedWidth);
        return Task.CompletedTask;
    }

    [JSInvokable]
    public Task OnSketchToolFeedback(string message)
    {
        ToolFeedbackRequested?.Invoke(message);
        return Task.CompletedTask;
    }

    [JSInvokable]
    public Task OnSketchToolCommitted(
        string toolName,
        double[] coordinates,
        string[]? dimensionKeys = null,
        double[]? dimensionValues = null,
        string? tangentReferenceKey = null,
        bool originSnapUsed = false,
        CanvasCreationSnapDto[]? creationSnaps = null)
    {
        var points = new List<CanvasPointDto>();
        for (var index = 0; index + 1 < coordinates.Length; index += 2)
        {
            points.Add(new CanvasPointDto(coordinates[index], coordinates[index + 1]));
        }

        ToolCommitRequested?.Invoke(toolName, points, BuildDimensionLocks(dimensionKeys, dimensionValues), tangentReferenceKey, originSnapUsed, creationSnaps);
        return Task.CompletedTask;
    }

    private static IReadOnlyDictionary<string, double> BuildDimensionLocks(
        IReadOnlyList<string>? dimensionKeys,
        IReadOnlyList<double>? dimensionValues)
    {
        if (dimensionKeys is null || dimensionValues is null)
        {
            return new Dictionary<string, double>(StringComparer.OrdinalIgnoreCase);
        }

        var locks = new Dictionary<string, double>(StringComparer.OrdinalIgnoreCase);
        var count = Math.Min(dimensionKeys.Count, dimensionValues.Count);
        for (var index = 0; index < count; index++)
        {
            var key = dimensionKeys[index];
            var value = dimensionValues[index];
            if (!IsValidDimensionLock(key, value, allowSignedAngle: false))
            {
                continue;
            }

            locks[key.Trim()] = value;
        }

        return locks;
    }

    private static IReadOnlyDictionary<string, double> BuildModifyDimensionLocks(
        IReadOnlyList<string>? dimensionKeys,
        IReadOnlyList<double>? dimensionValues)
    {
        if (dimensionKeys is null || dimensionValues is null)
        {
            return new Dictionary<string, double>(StringComparer.OrdinalIgnoreCase);
        }

        var locks = new Dictionary<string, double>(StringComparer.OrdinalIgnoreCase);
        var count = Math.Min(dimensionKeys.Count, dimensionValues.Count);
        for (var index = 0; index < count; index++)
        {
            var key = dimensionKeys[index];
            var value = dimensionValues[index];
            if (!IsValidDimensionLock(key, value, allowSignedAngle: true))
            {
                continue;
            }

            locks[key.Trim()] = value;
        }

        return locks;
    }

    private static bool IsValidDimensionLock(string? key, double value, bool allowSignedAngle)
    {
        if (string.IsNullOrWhiteSpace(key) || !double.IsFinite(value))
        {
            return false;
        }

        return allowSignedAngle && string.Equals(key.Trim(), "angle", StringComparison.OrdinalIgnoreCase)
            ? Math.Abs(value) > 0.000001
            : value > 0;
    }

    [JSInvokable]
    public Task OnSketchToolModeChanged(string toolName)
    {
        ToolModeChanged?.Invoke(toolName);
        _ = InvokeAsync(StateHasChanged);
        return Task.CompletedTask;
    }

    [JSInvokable]
    public Task OnSplitAtPointRequested(string targetKey, double x, double y)
    {
        SplitAtPointRequested?.Invoke(targetKey, new CanvasPointDto(x, y));
        return Task.CompletedTask;
    }

    [JSInvokable]
    public Task OnConstructionToggleRequested(string targetKey)
    {
        ConstructionToggleRequested?.Invoke(targetKey);
        return Task.CompletedTask;
    }

    [JSInvokable]
    public Task OnModifyToolCommitted(
        string toolName,
        double[] coordinates,
        string[]? dimensionKeys = null,
        double[]? dimensionValues = null)
    {
        var points = new List<CanvasPointDto>();
        for (var index = 0; index + 1 < coordinates.Length; index += 2)
        {
            points.Add(new CanvasPointDto(coordinates[index], coordinates[index + 1]));
        }

        ModifyToolCommitRequested?.Invoke(toolName, points, BuildModifyDimensionLocks(dimensionKeys, dimensionValues));
        return Task.CompletedTask;
    }

    [JSInvokable]
    public Task OnAddSplinePointRequested(string targetKey, double x, double y)
    {
        AddSplinePointRequested?.Invoke(targetKey, new CanvasPointDto(x, y));
        return Task.CompletedTask;
    }

    [JSInvokable]
    public Task OnPowerTrimRequested(string targetKey, double x, double y)
    {
        PowerTrimRequested?.Invoke(targetKey, new CanvasPointDto(x, y));
        return Task.CompletedTask;
    }

    [JSInvokable]
    public Task OnPowerTrimCrossingRequested(string[] targetKeys, double[] coordinates)
    {
        var picks = new List<CanvasPowerTrimPickDto>();
        for (var index = 0; index < targetKeys.Length && index * 2 + 1 < coordinates.Length; index++)
        {
            picks.Add(new CanvasPowerTrimPickDto(
                targetKeys[index],
                new CanvasPointDto(coordinates[index * 2], coordinates[index * 2 + 1])));
        }

        PowerTrimCrossingRequested?.Invoke(picks);
        return Task.CompletedTask;
    }

    [JSInvokable]
    public Task OnSketchToolCanceled()
    {
        ToolCancelRequested?.Invoke();
        return Task.CompletedTask;
    }

    [JSInvokable]
    public Task OnDeleteSelectionRequested(string[] selectionKeys)
    {
        SelectedEntityIds.Clear();
        foreach (var selectionKey in selectionKeys)
        {
            SelectedEntityIds.Add(selectionKey);
        }

        ActiveSelectionKey = null;
        SelectionChanged?.Invoke(SelectedEntityIds);
        ActiveSelectionChanged?.Invoke(ActiveSelectionKey);
        DeleteSelectionRequested?.Invoke(SelectedEntityIds);
        _ = InvokeAsync(StateHasChanged);
        return Task.CompletedTask;
    }

    [JSInvokable]
    public Task<bool> OnGeometryDragRequested(
        string selectionKey,
        double startX,
        double startY,
        double endX,
        double endY,
        bool constrainToCurrentVector,
        PlaneGcsConstraint? temporarySnapIntent = null)
    {
        var accepted = GeometryDragRequested?.Invoke(
            selectionKey,
            new CanvasPointDto(startX, startY),
            new CanvasPointDto(endX, endY),
            constrainToCurrentVector,
            temporarySnapIntent) ?? false;
        return Task.FromResult(accepted);
    }

    [JSInvokable]
    public Task OnSketchDimensionValueChanged(string dimensionId, double value)
    {
        SketchDimensionValueChanged?.Invoke(dimensionId, value);
        return Task.CompletedTask;
    }

    [JSInvokable]
    public Task OnSketchDimensionAnchorChanged(string dimensionId, double x, double y)
    {
        SketchDimensionAnchorChanged?.Invoke(dimensionId, new CanvasPointDto(x, y));
        return Task.CompletedTask;
    }

    [JSInvokable]
    public Task OnSketchDimensionPlacementRequested(string[] selectionKeys, double x, double y, bool radialDiameter)
    {
        SketchDimensionPlacementRequested?.Invoke(selectionKeys, new CanvasPointDto(x, y), radialDiameter);
        return Task.CompletedTask;
    }

    public async ValueTask DisposeAsync()
    {
        if (_canvasInstance is not null)
        {
            try
            {
                await _canvasInstance.InvokeVoidAsync("dispose");
                await _canvasInstance.DisposeAsync();
            }
            catch (JSDisconnectedException)
            {
            }
        }

        if (_module is not null)
        {
            try
            {
                await _module.DisposeAsync();
            }
            catch (JSDisconnectedException)
            {
            }
        }

        _dotNetReference?.Dispose();
    }

    private async Task SetCanvasDocumentAsync()
    {
        if (_canvasInstance is null)
        {
            return;
        }

        var documentChanged = !ReferenceEquals(_renderedDocument, Document);
        if (documentChanged)
        {
            _renderedDocument = Document;
            HoveredEntityId = null;
            HoveredEntityChanged?.Invoke(HoveredEntityId);
            if (RemoveStoredPointSelections())
            {
                SelectionChanged?.Invoke(SelectedEntityIds);
                ActiveSelectionChanged?.Invoke(ActiveSelectionKey);
            }
        }

        var shouldFitDocument = _renderedDocumentFitToken != DocumentFitToken;
        if (shouldFitDocument)
        {
            _renderedDocumentFitToken = DocumentFitToken;
        }

        var dto = Document is null ? CanvasDocumentDto.Empty : CanvasDocumentDto.FromDocument(Document);
        await _canvasInstance.InvokeVoidAsync("setDocument", dto, shouldFitDocument);
    }

    private async Task SetDisplayOptionsAsync()
    {
        if (_canvasInstance is null) return;

        // Parent renders on selection and live measurements. Replaying these
        // setters on every render repaints the entire drawing several times.
        if (_renderedOriginAxes != ShowOriginAxes)
        {
            _renderedOriginAxes = ShowOriginAxes;
            await _canvasInstance.InvokeVoidAsync("setOriginAxesVisible", ShowOriginAxes);
        }
        if (_renderedAllConstraints != ShowAllConstraints)
        {
            _renderedAllConstraints = ShowAllConstraints;
            await _canvasInstance.InvokeVoidAsync("setShowAllConstraints", ShowAllConstraints);
        }
        if (_renderedGrain != (GrainDirection, GrainAngleDegrees))
        {
            _renderedGrain = (GrainDirection, GrainAngleDegrees);
            await _canvasInstance.InvokeVoidAsync("setGrainDirection", GrainDirection.ToString(), GrainAngleDegrees);
        }
        if (_renderedConstructionMode != ConstructionMode)
        {
            _renderedConstructionMode = ConstructionMode;
            await _canvasInstance.InvokeVoidAsync("setConstructionMode", ConstructionMode);
        }
        if (_renderedAutomaticSnap != AutomaticSnapConstraints)
        {
            _renderedAutomaticSnap = AutomaticSnapConstraints;
            await _canvasInstance.InvokeVoidAsync("setAutomaticSnapConstraints", AutomaticSnapConstraints);
        }
        if (_renderedInvertZoom != InvertWheelZoom)
        {
            _renderedInvertZoom = InvertWheelZoom;
            await _canvasInstance.InvokeVoidAsync("setInvertWheelZoom", InvertWheelZoom);
        }
    }

    private async Task SetActiveToolAsync()
    {
        if (_canvasInstance is null)
        {
            return;
        }

        if (ActiveTool == WorkbenchTool.Paste && PasteGeometry is not null)
            await _canvasInstance.InvokeVoidAsync("setActiveTool", "paste", CanvasDocumentDto.FromDocument(PasteGeometry), PasteTicket);
        else
            await _canvasInstance.InvokeVoidAsync("setActiveTool", ActiveTool?.ToString() ?? "select");
        _renderedActiveTool = ActiveTool;
    }

    private async Task ClearSelectionStateAsync()
    {
        HoveredEntityId = null;
        SelectedEntityIds.Clear();
        ActiveSelectionKey = null;
        HoveredEntityChanged?.Invoke(HoveredEntityId);
        SelectionChanged?.Invoke(SelectedEntityIds);
        ActiveSelectionChanged?.Invoke(ActiveSelectionKey);

        if (_canvasInstance is not null)
        {
            await _canvasInstance.InvokeVoidAsync("clearSelection");
        }
    }

    private bool RemoveStoredPointSelections()
    {
        var removed = false;
        foreach (var selectedEntityId in SelectedEntityIds.ToArray())
        {
            if (selectedEntityId.Contains("|point|", StringComparison.Ordinal))
            {
                SelectedEntityIds.Remove(selectedEntityId);
                removed = true;
            }
        }

        if (ActiveSelectionKey is not null && !SelectedEntityIds.Contains(ActiveSelectionKey))
        {
            ActiveSelectionKey = null;
            removed = true;
        }

        return removed;
    }
}
