using System.Globalization;
using System.Net.Http;
using System.Security.Cryptography;
using System.Text;
using DXFER.CadIO;
using DXFER.Blazor.IO;
using DXFER.Blazor.Interop;
using DXFER.Blazor.Selection;
using DXFER.Blazor.Sketching;
using DXFER.Core.Documents;
using DXFER.Core.Geometry;
using DXFER.Core.IO;
using DXFER.Core.Operations;
using DXFER.Core.Sketching;
using DXFER.Core.Sync;
using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Forms;
using Microsoft.AspNetCore.Components.Routing;
using Microsoft.AspNetCore.Components.Web;
using Microsoft.JSInterop;

namespace DXFER.Blazor.Components;

public partial class DrawingWorkbench : IDisposable, IAsyncDisposable
{
    [Parameter]
    public bool EnableFullEditing { get; set; }

    [Parameter]
    public bool EnableSyncIntegration { get; set; } = true;

    private const string HotkeyModulePath = "./_content/DXFER.Blazor/workbenchHotkeys.js?v=20261224-clipboard";
    private const string DownloadModulePath = "./_content/DXFER.Blazor/downloadFile.js?v=20260504-save";
    private const string SyncWindowModulePath = "./_content/DXFER.Blazor/syncWindow.js?v=20261013-document-lifecycle";
    private const long MaxDxfFileSize = 25 * 1024 * 1024;
    private const string SegmentKeySeparator = "|segment|";
    private const string PointKeySeparator = "|point|";
    private const int SyncCloseDelayMilliseconds = 250;

    private DrawingCanvas? _canvas;
    private DrawingDocument _document = CreateBlankDocument();
    private DrawingDocument _savedDocument;
    private GrainDirection _savedGrainDirection;
    private double? _savedGrainAngleDegrees;
    private bool _clearSyncLaunchUrl;
    private bool _isReplacingDocument;
    private bool _isConfirmingReplacement;

    public DrawingWorkbench() => _savedDocument = _document;

    private bool HasUnsavedChanges => !ReferenceEquals(_document, _savedDocument)
        || _grainDirection != _savedGrainDirection || _grainAngleDegrees != _savedGrainAngleDegrees;
    private string _fileName = "Untitled.dxf";
    private string _status = "Blank drawing ready. Sketch geometry or open a DXF.";
    private string? _solveFailureStatus;
    private string? _duplicateCleanupStatus;
    private string? _hoveredEntityId;
    private string? _activeSelectionKey;
    private GrainDirection _grainDirection = GrainDirection.None;
    private double? _grainAngleDegrees;
    private SyncEditLaunchOptions _syncLaunchOptions = SyncEditLaunchOptions.Empty;
    private DrawingNormalizationResult? _lastAutoNormalization;
    private WorkbenchTool? _activeTool;
    private bool _showOriginAxes = true;
    private bool _showAllConstraints;
    private bool _constructionMode;
    private bool _manualOverride;
    private bool _syncLaunchLoadAttempted;
    private bool _isSyncSaveInFlight;
    private int _selectionResetToken;
    private int _documentFitToken = 1;
    private int _createdEntitySequence;
    private int _createdDimensionSequence;
    private int _createdConstraintSequence;
    private double? _cornerModifyDistance;
    private string? _cornerModifyDistanceText;
    private bool _cornerModifyDistanceInvalid;
    private bool _focusCanvasAfterRender;
    private CornerModifyEqualChain? _cornerModifyEqualChain;
    private DrawingDocument? _cornerPreview;
    private DrawingDocument? _cornerPreviewSource;
    private Point2? _cornerPreviewHandle;
    private DrawingDocument? CornerPreview => IsCornerModifyToolActive && ReferenceEquals(_cornerPreviewSource, _document) ? _cornerPreview : null;
    private PendingCircleSplit? _pendingCircleSplit;
    private readonly HashSet<string> _selectedEntityIds = new(StringComparer.Ordinal);
    private readonly Stack<DrawingDocument> _undoStack = new();
    private readonly Stack<DrawingDocument> _redoStack = new();
    private bool IsPlaneGcsEnabled => SketchSolver is PlaneGcsSketchSolverAdapter;
    private IJSObjectReference? _hotkeyModule;
    private IJSObjectReference? _hotkeyListener;
    private IJSObjectReference? _downloadModule;
    private IJSObjectReference? _syncWindowModule;
    private DotNetObjectReference<DrawingWorkbench>? _hotkeyDotNetReference;

    [Inject]
    private WorkbenchMenuCommandService MenuCommandService { get; set; } = default!;

    [Inject]
    private ToolHotkeyService ToolHotkeys { get; set; } = default!;

    [Inject]
    private IJSRuntime JsRuntime { get; set; } = default!;

    [Inject]
    private ISketchSolver SketchSolver { get; set; } = default!;

    [Inject]
    private NavigationManager Navigation { get; set; } = default!;

    [Inject]
    private HttpClient SyncDownloadClient { get; set; } = default!;

    [Inject]
    private SyncCallbackClient SyncCallbackClient { get; set; } = default!;

    protected override void OnInitialized()
    {
        _syncLaunchOptions = EnableSyncIntegration
            ? SyncLaunchOptionsParser.ParseQueryString(Navigation.ToAbsoluteUri(Navigation.Uri).Query)
            : SyncEditLaunchOptions.Empty;
        MenuCommandService.SetSyncDocument(IsSyncLaunch);
        PublishDocumentState();
        MenuCommandService.CommandRequested += InvokeWorkbenchCommand;
        MenuCommandService.FileOpenRequested += OpenFileAsync;
        MenuCommandService.SnapSettingsChanged += OnSettingsChanged;
        MenuCommandService.ViewSettingsChanged += OnSettingsChanged;
        ToolHotkeys.BindingsChanged += OnToolHotkeysChanged;
    }

    protected override async Task OnAfterRenderAsync(bool firstRender)
    {
        PublishDocumentState();
        if (_activeTool != WorkbenchTool.Paste) _pasteTarget = null;
        if (_pendingPastedIds is { } pasted && _canvas is not null)
        {
            _pendingPastedIds = null;
            await _canvas.SelectEntitiesAsync(pasted);
        }
        if (_pendingPatternCenterPick is { } pick && _canvas is not null)
        {
            _pendingPatternCenterPick = null;
            await _canvas.PickPatternCenterAsync(_document, pick.Key, pick.Additive, pick.EndPatternEditing);
        }
        if (_contextOpen && _contextFocus)
        {
            _contextFocus = false;
            await _contextMenu.FocusAsync(preventScroll: true);
        }
        if (_focusCanvasAfterRender && _canvas is not null)
        {
            _focusCanvasAfterRender = false;
            await _canvas.FocusAsync();
        }
        if (_clearSyncLaunchUrl)
        {
            _clearSyncLaunchUrl = false;
            _syncWindowModule ??= await JsRuntime.InvokeAsync<IJSObjectReference>("import", SyncWindowModulePath);
            await _syncWindowModule.InvokeVoidAsync("clearSyncLaunchQuery");
        }

        if (!firstRender)
        {
            return;
        }

        _hotkeyDotNetReference = DotNetObjectReference.Create(this);
        _hotkeyModule = await JsRuntime.InvokeAsync<IJSObjectReference>("import", HotkeyModulePath);
        _hotkeyListener = await _hotkeyModule.InvokeAsync<IJSObjectReference>(
            "createToolHotkeyListener",
            _hotkeyDotNetReference);
        await TryLoadSyncLaunchDocumentAsync();
    }

    public void Dispose()
    {
        MenuCommandService.CommandRequested -= InvokeWorkbenchCommand;
        MenuCommandService.FileOpenRequested -= OpenFileAsync;
        MenuCommandService.SnapSettingsChanged -= OnSettingsChanged;
        MenuCommandService.ViewSettingsChanged -= OnSettingsChanged;
        ToolHotkeys.BindingsChanged -= OnToolHotkeysChanged;
        _hotkeyDotNetReference?.Dispose();
    }

    private void OnSettingsChanged() => _ = InvokeAsync(StateHasChanged);

    private void PublishDocumentState() => MenuCommandService.SetDocumentState(
        _fileName, DocumentUnitsText, HasUnsavedChanges,
        hasDocument: true, // An empty working drawing is still an open document.
        isReferenceOnly: _document.Metadata.Mode == DrawingDocumentMode.ReferenceOnly);

    public async ValueTask DisposeAsync()
    {
        if (_hotkeyListener is not null)
        {
            try
            {
                await _hotkeyListener.InvokeVoidAsync("dispose");
                await _hotkeyListener.DisposeAsync();
            }
            catch (JSDisconnectedException)
            {
            }
        }

        if (_hotkeyModule is not null)
        {
            try
            {
                await _hotkeyModule.DisposeAsync();
            }
            catch (JSDisconnectedException)
            {
            }
        }

        if (_downloadModule is not null)
        {
            try
            {
                await _downloadModule.DisposeAsync();
            }
            catch (JSDisconnectedException)
            {
            }
        }

        if (_syncWindowModule is not null)
        {
            try
            {
                await _syncWindowModule.DisposeAsync();
            }
            catch (JSDisconnectedException)
            {
            }
        }

        Dispose();
    }

    private bool HasDocument => _document.Entities.Count > 0;

    private bool IsSyncLaunch => _syncLaunchOptions.IsCallbackConfigured || _syncLaunchOptions.HasInput;

    private bool HasSelection => _selectedEntityIds.Count > 0;

    private bool CanDeleteSelection =>
        SelectionDeleteResolver.CanDeleteSelection(_document, _selectedEntityIds);

    private bool CanUndo => _undoStack.Count > 0;

    private bool CanRedo => _redoStack.Count > 0;

    private bool CanAlignSelectedVector =>
        SelectionVectorResolver.TryGetAlignmentVector(_document, _selectedEntityIds, _activeSelectionKey, out _, out _);

    private bool CanMoveSelectedPointToOrigin =>
        SelectionPointResolver.TryGetPointToOriginReference(_document, _selectedEntityIds, out _);

    private bool CanModifySelectedGeometry =>
        GetWholeEntityIdsForOperations().Any();

    private bool CanSaveBackToSync =>
        _syncLaunchOptions.IsCallbackConfigured
        && !_isSyncSaveInFlight;

    private string SyncCallbackStateText =>
        _syncLaunchOptions.IsCallbackConfigured ? "Sync connection ready" : "Sync connection missing";

    private string SyncCallbackStateClass =>
        _syncLaunchOptions.IsCallbackConfigured
            ? "dxfer-sync-state dxfer-sync-state-ready"
            : "dxfer-sync-state dxfer-sync-state-missing";

    private string SyncArtifactText =>
        string.IsNullOrWhiteSpace(_syncLaunchOptions.ArtifactId)
            ? "Sync artifact unavailable"
            : $"Sync artifact {_syncLaunchOptions.ArtifactId}";

    private string SyncJobText =>
        string.IsNullOrWhiteSpace(_syncLaunchOptions.JobId)
            ? "Sync job unavailable"
            : $"Sync job {_syncLaunchOptions.JobId}";

    private string SyncNormalizationStateText =>
        _manualOverride
            ? "Manual override"
            : _lastAutoNormalization is null ? "Manual edit" : "Auto-normalized";

    private string SyncSaveButtonText =>
        _isSyncSaveInFlight ? "Saving..." : "Save to Sync";

    private string SyncSaveButtonTitle =>
        CanSaveBackToSync
            ? HasDocument
                ? "Save the normalized DXF and geometry metadata back to Sync."
                : "Sync connection is ready, but no DXF is loaded. Click to show the current load status."
            : "Sync launch fields are missing.";

    private bool CanAddSplinePoint =>
        GetSelectedWholeEntities()
            .OfType<SplineEntity>()
            .Where(spline => spline.FitPoints.Count >= 2)
            .Take(2)
            .Count() == 1;

    private bool CanCreateSketchDimension =>
        SketchCommandFactory.TryBuildDimension(
            _document,
            _selectedEntityIds,
            "preview",
            out _,
            out _,
            _activeSelectionKey);

    private bool CanCreateConstraint(SketchConstraintKind kind) =>
        SketchCommandFactory.TryBuildConstraint(
            _document,
            _selectedEntityIds,
            kind,
            "preview",
            out _,
            out _,
            _activeSelectionKey);

    private Bounds2 Bounds => _document.GetBounds();

    private IReadOnlyList<WorkbenchToolGroup> ToolGroups => EnableFullEditing ? AllToolGroups : ProductionToolGroups;

    private IReadOnlyList<WorkbenchToolGroup> ProductionToolGroups => new[]
    {
        new WorkbenchToolGroup("Edit", EditCommands, "History"),
        new WorkbenchToolGroup("Cleanup", SyncCleanupCommands, "Prep"),
        new WorkbenchToolGroup("Grain", GrainCommands, "Mark")
    };

    private IReadOnlyList<WorkbenchToolCommand> EditCommands => new[]
    {
        Command(WorkbenchCommandId.Undo, null, CadIconName.Undo, "Undo", !CanUndo),
        Command(WorkbenchCommandId.Redo, null, CadIconName.Redo, "Redo", !CanRedo)
    };

    private IReadOnlyList<WorkbenchToolCommand> SyncCleanupCommands => new[]
    {
        Command(WorkbenchCommandId.RemoveDuplicates, null, CadIconName.RemoveDuplicates, "Remove duplicates", disabled: !HasDocument || _document.Metadata.Mode == DrawingDocumentMode.ReferenceOnly, tooltip: "Remove exact duplicate cut entities. Different layers and referenced sketch geometry are preserved."),
        Command(WorkbenchCommandId.FitExtents, null, CadIconName.Fit, "Fit", !HasDocument, tooltip: "Fit all loaded geometry in the viewport."),
        Command(WorkbenchCommandId.AutoCleanup, null, CadIconName.AutoCleanup, "Auto", !HasDocument, tooltip: "Find the minimum-area rotation with the long side on X, then move bounds minimum to origin."),
        Command(WorkbenchCommandId.Rotate, WorkbenchTool.Rotate, CadIconName.Rotate, "Free rotate", !CanModifySelectedGeometry, tooltip: "Free-rotate selected geometry around a picked center."),
        Command(WorkbenchCommandId.Rotate90Clockwise, null, CadIconName.Rotate90Clockwise, "Rotate 90 CW", !HasDocument),
        Command(WorkbenchCommandId.Rotate90CounterClockwise, null, CadIconName.Rotate90CounterClockwise, "Rotate 90 CCW", !HasDocument),
        Command(WorkbenchCommandId.BoundsToOrigin, null, CadIconName.BoundsToOrigin, "Bounds to origin", !HasDocument, tooltip: "Move drawing bounds minimum to global origin."),
        Command(WorkbenchCommandId.PointToOrigin, null, CadIconName.PointToOrigin, "Point to origin", !CanMoveSelectedPointToOrigin, tooltip: "Move the selected point to global origin."),
        Command(WorkbenchCommandId.VectorToX, null, CadIconName.VectorToX, "Vector to X", !CanAlignSelectedVector, tooltip: "Align the selected line, segment, or two selected points to global X."),
        Command(WorkbenchCommandId.VectorToY, null, CadIconName.VectorToY, "Vector to Y", !CanAlignSelectedVector, tooltip: "Align the selected line, segment, or two selected points to global Y.")
    };

    private IReadOnlyList<WorkbenchToolCommand> GrainCommands => new[]
    {
        Command(WorkbenchCommandId.GrainNone, null, CadIconName.GrainNone, "Grain none", !HasDocument, tooltip: "Clear the grain annotation."),
        Command(WorkbenchCommandId.GrainX, null, CadIconName.GrainX, "Grain X", !HasDocument, tooltip: "Mark grain along global X on the GRAIN layer."),
        Command(WorkbenchCommandId.GrainY, null, CadIconName.GrainY, "Grain Y", !HasDocument, tooltip: "Mark grain along global Y on the GRAIN layer."),
        Command(WorkbenchCommandId.GrainFromVector, null, CadIconName.GrainVector, "Grain vector", !CanAlignSelectedVector, tooltip: "Mark grain along the selected line, segment, or two selected points on the GRAIN layer.")
    };

    private IReadOnlyList<WorkbenchToolGroup> AllToolGroups => new[]
    {
        new WorkbenchToolGroup("View", new[]
        {
            Command(WorkbenchCommandId.Measure, WorkbenchTool.Measure, CadIconName.Measure, "Measure"),
            Command(WorkbenchCommandId.FitExtents, null, CadIconName.Fit, "Fit extents", !HasDocument),
            Command(WorkbenchCommandId.OriginAxes, null, CadIconName.OriginAxes, "Origin axes", pressed: _showOriginAxes),
            Command(
                WorkbenchCommandId.ShowConstraints,
                null,
                CadIconName.ShowConstraints,
                "Show constraints",
                pressed: _showAllConstraints,
                tooltip: "Show constraints. When off, constraints appear only while hovering referenced geometry."),
            Command(WorkbenchCommandId.ToolHotkeys, null, CadIconName.Hotkeys, "Tool hotkeys")
        }, "Display"),
        new WorkbenchToolGroup("Sketch", new[]
        {
            Command(WorkbenchCommandId.Line, WorkbenchTool.Line, CadIconName.TangentArc, "Line",
                pressed: _activeTool is WorkbenchTool.Line or WorkbenchTool.TangentArc),
            Command(WorkbenchCommandId.MidpointLine, WorkbenchTool.MidpointLine, CadIconName.MidpointLine, "Midpoint line"),
            Command(WorkbenchCommandId.TwoPointRectangle, WorkbenchTool.TwoPointRectangle, CadIconName.Rectangle, "Two-point rectangle"),
            Command(WorkbenchCommandId.CenterRectangle, WorkbenchTool.CenterRectangle, CadIconName.CenterRectangle, "Center rectangle"),
            Command(WorkbenchCommandId.AlignedRectangle, WorkbenchTool.AlignedRectangle, CadIconName.AlignedRectangle, "Aligned rectangle"),
            Command(WorkbenchCommandId.CenterCircle, WorkbenchTool.CenterCircle, CadIconName.Circle, "Center circle"),
            Command(WorkbenchCommandId.ThreePointCircle, WorkbenchTool.ThreePointCircle, CadIconName.ThreePointCircle, "Three-point circle"),
            Command(WorkbenchCommandId.Ellipse, WorkbenchTool.Ellipse, CadIconName.Ellipse, "Ellipse"),
            Command(WorkbenchCommandId.ThreePointArc, WorkbenchTool.ThreePointArc, CadIconName.Arc, "Three-point arc"),
            Command(WorkbenchCommandId.CenterPointArc, WorkbenchTool.CenterPointArc, CadIconName.CenterPointArc, "Center point arc"),
            Command(WorkbenchCommandId.EllipticalArc, WorkbenchTool.EllipticalArc, CadIconName.EllipticalArc, "Elliptical arc"),
            Command(WorkbenchCommandId.Conic, WorkbenchTool.Conic, CadIconName.Conic, "Conic"),
            Command(WorkbenchCommandId.InscribedPolygon, WorkbenchTool.InscribedPolygon, CadIconName.InscribedPolygon, "Inscribed polygon"),
            Command(WorkbenchCommandId.CircumscribedPolygon, WorkbenchTool.CircumscribedPolygon, CadIconName.CircumscribedPolygon, "Circumscribed polygon"),
            Command(WorkbenchCommandId.Spline, WorkbenchTool.Spline, CadIconName.Spline, "Spline"),
            Command(WorkbenchCommandId.SplineControlPoint, WorkbenchTool.SplineControlPoint, CadIconName.SplineControlPoint, "Add spline point"),
            Command(WorkbenchCommandId.Point, WorkbenchTool.Point, CadIconName.Point, "Point"),
            Command(WorkbenchCommandId.Text, WorkbenchTool.Text, CadIconName.Text, "Text", disabled: true, isFuture: true),
            Command(WorkbenchCommandId.Slot, WorkbenchTool.Slot, CadIconName.Slot, "Slot")
        }, "Create"),
        new WorkbenchToolGroup("Modify", new[]
        {
            Command(WorkbenchCommandId.Undo, null, CadIconName.Undo, "Undo", !CanUndo),
            Command(WorkbenchCommandId.Redo, null, CadIconName.Redo, "Redo", !CanRedo),
            Command(
                WorkbenchCommandId.Construction,
                WorkbenchTool.Construction,
                CadIconName.Construction,
                "Construction",
                tooltip: "Construction. Converts preselected geometry once; with no selection, enters a modal convert tool until Esc."),
            Command(WorkbenchCommandId.DeleteSelection, null, CadIconName.Delete, "Delete selected geometry", !CanDeleteSelection),
            Command(WorkbenchCommandId.PowerTrim, WorkbenchTool.PowerTrim, CadIconName.PowerTrim, "Power trim/extend"),
            Command(WorkbenchCommandId.SplitAtPoint, WorkbenchTool.SplitAtPoint, CadIconName.Split, "Split at point"),
            Command(WorkbenchCommandId.AddSplinePoint, WorkbenchTool.AddSplinePoint, CadIconName.SplineControlPoint, "Add spline point", !CanAddSplinePoint),
            Command(WorkbenchCommandId.Offset, WorkbenchTool.Offset, CadIconName.Offset, "Offset", !CanModifySelectedGeometry),
            Command(WorkbenchCommandId.Fillet, WorkbenchTool.Fillet, CadIconName.Fillet, "Fillet"),
            Command(WorkbenchCommandId.Chamfer, WorkbenchTool.Chamfer, CadIconName.Chamfer, "Chamfer"),
            Command(WorkbenchCommandId.Dimension, WorkbenchTool.Dimension, CadIconName.Dimension, "Dimension")
        }, "Edit"),
        new WorkbenchToolGroup("Transform", new[]
        {
            Command(WorkbenchCommandId.Copy, null, CadIconName.Copy, "Copy", !CanUseClipboard || !HasSelection || _activeTool == WorkbenchTool.Paste),
            Command(WorkbenchCommandId.Paste, WorkbenchTool.Paste, CadIconName.Paste, "Paste", !CanUseClipboard || _clipboard is null),
            Command(WorkbenchCommandId.Translate, WorkbenchTool.Translate, CadIconName.Move, "Translate", !CanModifySelectedGeometry),
            Command(WorkbenchCommandId.Rotate, WorkbenchTool.Rotate, CadIconName.Rotate, "Rotate", !CanModifySelectedGeometry),
            Command(WorkbenchCommandId.Scale, WorkbenchTool.Scale, CadIconName.Scale, "Scale", !CanModifySelectedGeometry),
            Command(WorkbenchCommandId.Mirror, WorkbenchTool.Mirror, CadIconName.Mirror, "Mirror", !CanModifySelectedGeometry)
        }, "Move"),
        new WorkbenchToolGroup("Pattern", new[]
        {
            Command(WorkbenchCommandId.LinearPattern, WorkbenchTool.LinearPattern, CadIconName.LinearPattern, "Rectangular / staggered pattern", !CanModifySelectedGeometry),
            Command(WorkbenchCommandId.CircularPattern, WorkbenchTool.CircularPattern, CadIconName.CircularPattern, "Radial pattern", !CanModifySelectedGeometry)
        }, "Repeat", InitiallyOpen: false),
        new WorkbenchToolGroup("Constraints", new[]
        {
            Command(WorkbenchCommandId.Coincident, WorkbenchTool.Coincident, CadIconName.Coincident, "Coincident", tooltip: ConstraintTooltip(SketchConstraintKind.Coincident)),
            Command(WorkbenchCommandId.Concentric, WorkbenchTool.Concentric, CadIconName.Concentric, "Concentric", tooltip: ConstraintTooltip(SketchConstraintKind.Concentric)),
            Command(WorkbenchCommandId.Parallel, WorkbenchTool.Parallel, CadIconName.Parallel, "Parallel", tooltip: ConstraintTooltip(SketchConstraintKind.Parallel)),
            Command(WorkbenchCommandId.Tangent, WorkbenchTool.Tangent, CadIconName.Tangent, "Tangent", tooltip: ConstraintTooltip(SketchConstraintKind.Tangent)),
            Command(WorkbenchCommandId.Horizontal, WorkbenchTool.Horizontal, CadIconName.Horizontal, "Horizontal", tooltip: ConstraintTooltip(SketchConstraintKind.Horizontal)),
            Command(WorkbenchCommandId.Vertical, WorkbenchTool.Vertical, CadIconName.Vertical, "Vertical", tooltip: ConstraintTooltip(SketchConstraintKind.Vertical)),
            Command(WorkbenchCommandId.Perpendicular, WorkbenchTool.Perpendicular, CadIconName.Perpendicular, "Perpendicular", tooltip: ConstraintTooltip(SketchConstraintKind.Perpendicular)),
            Command(WorkbenchCommandId.Equal, WorkbenchTool.Equal, CadIconName.Equal, "Equal", tooltip: ConstraintTooltip(SketchConstraintKind.Equal)),
            Command(WorkbenchCommandId.Midpoint, WorkbenchTool.Midpoint, CadIconName.Midpoint, "Midpoint", tooltip: ConstraintTooltip(SketchConstraintKind.Midpoint)),
            Command(WorkbenchCommandId.Normal, WorkbenchTool.Normal, CadIconName.Normal, "Normal", tooltip: ConstraintTooltip(SketchConstraintKind.Normal)),
            Command(WorkbenchCommandId.Symmetric, WorkbenchTool.Symmetric, CadIconName.Symmetric, "Symmetric", tooltip: ConstraintTooltip(SketchConstraintKind.Symmetric)),
            Command(WorkbenchCommandId.Fix, WorkbenchTool.Fix, CadIconName.Fix, "Fix", tooltip: ConstraintTooltip(SketchConstraintKind.Fix))
        }, "Solve", InitiallyOpen: false),
        new WorkbenchToolGroup("Cleanup", CleanupCommands, "Prep", InitiallyOpen: false),
        new WorkbenchToolGroup("Grain", GrainCommands, "Mark", InitiallyOpen: false)
    };

    private IReadOnlyList<WorkbenchToolCommand> CleanupCommands => new[]
    {
        Command(WorkbenchCommandId.AutoCleanup, null, CadIconName.AutoCleanup, "Auto", !HasDocument, tooltip: "Find the minimum-area rotation with the long side on X, then move bounds minimum to origin."),
        Command(WorkbenchCommandId.Rotate, WorkbenchTool.Rotate, CadIconName.Rotate, "Free rotate", !CanModifySelectedGeometry, tooltip: "Free-rotate selected geometry around a picked center."),
        Command(WorkbenchCommandId.Rotate90Clockwise, null, CadIconName.Rotate90Clockwise, "Rotate 90 CW", !HasDocument),
        Command(WorkbenchCommandId.Rotate90CounterClockwise, null, CadIconName.Rotate90CounterClockwise, "Rotate 90 CCW", !HasDocument),
        Command(WorkbenchCommandId.BoundsToOrigin, null, CadIconName.BoundsToOrigin, "Bounds to origin", !HasDocument, tooltip: "Move drawing bounds minimum to global origin."),
        Command(WorkbenchCommandId.PointToOrigin, null, CadIconName.PointToOrigin, "Point to origin", !CanMoveSelectedPointToOrigin, tooltip: "Move the selected point to global origin."),
        Command(WorkbenchCommandId.VectorToX, null, CadIconName.VectorToX, "Vector to X", !CanAlignSelectedVector, tooltip: "Align the selected line, segment, or two selected points to global X."),
        Command(WorkbenchCommandId.VectorToY, null, CadIconName.VectorToY, "Vector to Y", !CanAlignSelectedVector, tooltip: "Align the selected line, segment, or two selected points to global Y."),
        Command(WorkbenchCommandId.RemoveDuplicates, null, CadIconName.RemoveDuplicates, "Remove duplicates", disabled: !HasDocument || _document.Metadata.Mode == DrawingDocumentMode.ReferenceOnly, tooltip: "Remove exact duplicate cut entities. Different layers and referenced sketch geometry are preserved."),
        Command(WorkbenchCommandId.RepairGeometry, null, CadIconName.Wrench, "Repair geometry",
            disabled: !HasDocument || LayersReadOnly || PatternEditing,
            tooltip: "Repair geometry: review small endpoint gaps and collapsed spline controls.")
    };

    private string WorkbenchCssClass
    {
        get
        {
            var classes = new List<string> { "dxfer-workbench" };
            return string.Join(" ", classes);
        }
    }

    private string WorkbenchGridStyle => EnableFullEditing || IsOperationInspectorVisible
        ? "--dxfer-inspector-width:18.5rem;"
        : "--dxfer-inspector-width:0px;";

    private bool IsOperationInspectorVisible => EnableFullEditing && (IsCornerModifyToolActive || PatternEditing);
    private string DocumentUnitsText => _document.Metadata.Units switch
    {
        DrawingUnits.Inches => "in",
        DrawingUnits.Millimeters => "mm",
        _ => "Unspecified"
    };

    private void ExitInspectorTool()
    {
        if (PatternEditing) _patternDirectionPicking = null;
        OnToolCanceled();
        _focusCanvasAfterRender = true;
    }

    private void HandleInspectorKeyDown(KeyboardEventArgs args)
    {
        if (args.Key == "Escape") ExitInspectorTool();
        else if (args.Key == "Enter" && IsCornerModifyToolActive) CommitCornerPreview();
    }

    private void HandleInspectorEscape(KeyboardEventArgs args)
    {
        if (args.Key == "Escape") ExitInspectorTool();
    }

    private bool IsParametricCommandActive =>
        _activeTool.HasValue;

    private string ActiveToolLabel => _activeTool switch
    {
        WorkbenchTool.MidpointLine => "Midpoint line",
        WorkbenchTool.TwoPointRectangle => "Two-point rectangle",
        WorkbenchTool.CenterRectangle => "Center rectangle",
        WorkbenchTool.AlignedRectangle => "Aligned rectangle",
        WorkbenchTool.CenterCircle => "Center circle",
        WorkbenchTool.ThreePointCircle => "Three-point circle",
        WorkbenchTool.Ellipse => "Ellipse",
        WorkbenchTool.CenterPointArc => "Center point arc",
        WorkbenchTool.EllipticalArc => "Elliptical arc",
        WorkbenchTool.Conic => "Conic",
        WorkbenchTool.TangentArc => "Tangent arc",
        WorkbenchTool.InscribedPolygon => "Inscribed polygon",
        WorkbenchTool.CircumscribedPolygon => "Circumscribed polygon",
        WorkbenchTool.Spline => "Spline",
        WorkbenchTool.Bezier => "Bezier",
        WorkbenchTool.SplineControlPoint => "Add spline point",
        WorkbenchTool.Point => "Point",
        WorkbenchTool.Construction => "Construction",
        WorkbenchTool.PowerTrim => "Power trim/extend",
        WorkbenchTool.ThreePointArc => "Three-point arc",
        WorkbenchTool.SplitAtPoint => "Split at point",
        WorkbenchTool.AddSplinePoint => "Add spline point",
        WorkbenchTool.Offset => "Offset",
        WorkbenchTool.Fillet => "Fillet",
        WorkbenchTool.Chamfer => "Chamfer",
        WorkbenchTool.Paste => "Paste",
        WorkbenchTool.Translate => "Translate",
        WorkbenchTool.Rotate => "Rotate",
        WorkbenchTool.Scale => "Scale",
        WorkbenchTool.Mirror => "Mirror",
        WorkbenchTool.Dimension => "Dimension",
        WorkbenchTool.LinearPattern or WorkbenchTool.CircularPattern => "Pattern",
        _ => _activeTool?.ToString() ?? "Selection"
    };

    private string HoverText => FormatSelectionKey(_hoveredEntityId);

    private string ActiveSelectionText => FormatSelectionKey(_activeSelectionKey);

    private bool IsCornerModifyToolActive =>
        TryGetCornerModifyCommand(_activeTool, out _);

    private string CornerModifyDistanceLabel =>
        _activeTool == WorkbenchTool.Fillet ? "R" : "D";

    private string CornerModifyDistanceValue =>
        _cornerModifyDistanceText ?? FormatNumber(GetCornerModifyDistance());

    private string CornerSizeDraft
    {
        get => CornerModifyDistanceValue;
        set => OnCornerModifyDistanceChanged(new ChangeEventArgs { Value = value });
    }

    private string CornerPreviewState => CornerPreview is not null ? "Preview"
        : _cornerModifyDistanceInvalid ? "Invalid size"
        : _selectedEntityIds.Count == 0 ? "Select corner" : "Not applicable";

    private string CommandPromptText => _solveFailureStatus ?? _duplicateCleanupStatus ?? (_activeTool switch
    {
        WorkbenchTool.Measure => "Measure: select points or geometry for live deltas. Esc: exit measure.",
        WorkbenchTool.Line => "Line: click start point, then end point. Shift: polar snap. Double-click: start a fresh line. Esc: cancel.",
        WorkbenchTool.MidpointLine => "Midpoint line: click midpoint, then endpoint. Shift: polar snap. Esc: cancel.",
        WorkbenchTool.TwoPointRectangle => "Corner rectangle: click first corner, then opposite corner. Shift: polar snap. Esc: cancel.",
        WorkbenchTool.CenterRectangle => "Center rectangle: click center, then corner. Shift: polar snap. Esc: cancel.",
        WorkbenchTool.AlignedRectangle => "Aligned rectangle: click baseline start, baseline end, then depth. Esc: cancel.",
        WorkbenchTool.CenterCircle => "Center circle: click center, then edge point or enter diameter. Shift: polar snap. Esc: cancel.",
        WorkbenchTool.ThreePointCircle => "Three-point circle: click three points on the circumference. Esc: cancel.",
        WorkbenchTool.Ellipse => "Ellipse: click center, major radius point, then minor radius point. Esc: cancel.",
        WorkbenchTool.ThreePointArc => "Three-point arc: click start point, through point, then end point. Esc: cancel.",
        WorkbenchTool.TangentArc => "Tangent arc: click start point, tangent direction point, then end point. Returns to Line after one arc. Esc: cancel.",
        WorkbenchTool.CenterPointArc => "Center point arc: click center, start radius point, then end angle point. Esc: cancel.",
        WorkbenchTool.EllipticalArc => "Elliptical arc: click center, major radius point, minor radius point, then end parameter point. Esc: cancel.",
        WorkbenchTool.Conic => "Conic: click start, control point, then end point. Esc: cancel.",
        WorkbenchTool.InscribedPolygon => "Inscribed polygon: click center, scroll for sides, then vertex radius. Esc: cancel.",
        WorkbenchTool.CircumscribedPolygon => "Circumscribed polygon: click center, scroll for sides, then side apothem. Esc: cancel.",
        WorkbenchTool.Spline => "Spline: click fit points, double-click to finish. Esc: cancel.",
        WorkbenchTool.Bezier => "Bezier: click four control points. Esc: cancel.",
        WorkbenchTool.SplineControlPoint => "Add spline point: click a fit-point spline where the new fit point belongs. Esc: cancel.",
        WorkbenchTool.Point => "Point: click to place a persistent sketch point. Esc: cancel.",
        WorkbenchTool.Slot => "Slot: select a centerline, then set width. Esc: cancel.",
        WorkbenchTool.Construction => "Construction: click geometry to toggle construction state. Esc: cancel.",
        WorkbenchTool.PowerTrim => _status,
        WorkbenchTool.SplitAtPoint => _status,
        WorkbenchTool.AddSplinePoint => "Add spline point: select one fit-point spline, then click the spline where the new fit point belongs. Esc: cancel.",
        WorkbenchTool.Offset or WorkbenchTool.Paste => _status,
        WorkbenchTool.Fillet or WorkbenchTool.Chamfer => _status,
        WorkbenchTool.Translate => "Translate: select whole geometry, click from point, then to point. Esc: cancel.",
        WorkbenchTool.Rotate => "Rotate: select whole geometry, click center, reference point, then target point. Esc: cancel.",
        WorkbenchTool.Scale => "Scale: select whole geometry, click center, reference radius, then target radius. Esc: cancel.",
        WorkbenchTool.Mirror => "Mirror: select whole geometry, click two points for the mirror axis. Esc: cancel.",
        WorkbenchTool.LinearPattern or WorkbenchTool.CircularPattern => _status,
        WorkbenchTool.Dimension => _status,
        WorkbenchTool.Midpoint => _status,
        not null => $"{ActiveToolLabel}: follow canvas prompts. Esc: cancel.",
        null => _status
    });

    private string MeasurementText
    {
        get
        {
            if (!TryGetSelectionMeasurement(out var measurement))
            {
                return "none";
            }

            return $"X {FormatNumber(measurement.DeltaX)}, Y {FormatNumber(measurement.DeltaY)}, D {FormatNumber(measurement.Distance)}";
        }
    }

    private IReadOnlyList<LiveReadoutItem> LiveMeasurementReadouts => BuildLiveMeasurementReadouts();
    private IReadOnlyList<LiveReadoutItem> FooterMeasurementReadouts => _activeTool == WorkbenchTool.Measure
        ? LiveMeasurementReadouts.Where(item => item.Label is not ("Sel" or "Active" or "Affects" or "Construction" or "Tool")).ToArray()
        : Array.Empty<LiveReadoutItem>();

    private async Task OpenFileAsync(IBrowserFile file)
    {
        if (_isReplacingDocument || _isSyncSaveInFlight) return;
        _isReplacingDocument = true;
        _duplicateCleanupStatus = null;
        try
        {
            if (file.Name.EndsWith(".dwg", StringComparison.OrdinalIgnoreCase))
            {
                _status = "DWG selected. V1 keeps DWG as an external viewer handoff; DXFER editing stays DXF-only.";
                return;
            }

            await using var stream = file.OpenReadStream(MaxDxfFileSize);
            using var reader = new StreamReader(stream);
            var text = await reader.ReadToEndAsync();
            if (!await ConfirmDocumentReplacementAsync()) return;
            LoadDxfText(file.Name, text, trustedSource: false, autoNormalize: false);
        }
        catch (Exception ex) when (ex is IOException or InvalidOperationException or FormatException or ArgumentException)
        {
            _status = $"Could not open DXF: {ex.Message}";
        }
        finally
        {
            _isReplacingDocument = false;
            await InvokeAsync(StateHasChanged);
        }
    }

    private async Task TryLoadSyncLaunchDocumentAsync()
    {
        if (_syncLaunchLoadAttempted || !_syncLaunchOptions.HasInput)
        {
            return;
        }

        _syncLaunchLoadAttempted = true;
        _isReplacingDocument = true;
        try
        {
            var (fileName, text) = await ReadSyncLaunchDxfAsync();
            LoadDxfText(fileName, text, trustedSource: true, autoNormalize: _syncLaunchOptions.AutoNormalize);
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException or HttpRequestException or InvalidOperationException)
        {
            _status = $"Sync launch load failed: {ex.Message}";
        }
        finally
        {
            _isReplacingDocument = false;
            await InvokeAsync(StateHasChanged);
        }
    }

    private async Task<(string FileName, string Text)> ReadSyncLaunchDxfAsync()
    {
        if (!string.IsNullOrWhiteSpace(_syncLaunchOptions.InputPath))
        {
            var fileName = Path.GetFileName(_syncLaunchOptions.InputPath);
            var text = await File.ReadAllTextAsync(_syncLaunchOptions.InputPath);
            return (string.IsNullOrWhiteSpace(fileName) ? "sync-artifact.dxf" : fileName, text);
        }

        if (!string.IsNullOrWhiteSpace(_syncLaunchOptions.DownloadUrl))
        {
            using var response = await SyncDownloadClient.GetAsync(_syncLaunchOptions.DownloadUrl);
            response.EnsureSuccessStatusCode();
            var text = await response.Content.ReadAsStringAsync();
            var fileName = GetFileNameFromContentDisposition(response.Content.Headers.ContentDisposition)
                ?? GetFileNameFromUrl(_syncLaunchOptions.DownloadUrl);
            return (fileName, text);
        }

        throw new InvalidOperationException("Sync launch did not include inputPath or downloadUrl.");
    }

    private void LoadDxfText(
        string fileName,
        string text,
        bool trustedSource,
        bool autoNormalize)
    {
        var imported = DxfDocumentReader.Read(text, out var nativeRestored);
        var document = WithOpenFileMetadata(imported, fileName, text, trustedSource);
        var sourceDocument = document;

        if (document.Entities.Count == 0 && !nativeRestored)
        {
            _status = "No supported DXF entities were found. V1 reads LINE, CIRCLE, ARC, POINT, LWPOLYLINE, POLYLINE, and SPLINE."
                + FormatWarningSummary(document.Metadata.Warnings);
            return;
        }

        var normalization = autoNormalize && !nativeRestored ? DrawingNormalizationService.AutoNormalize(document) : null;
        if (!trustedSource) DetachSyncDocument();
        _fileName = fileName;
        _grainDirection = GrainDirection.None;
        _grainAngleDegrees = null;
        _duplicateCleanupStatus = null;

        if (normalization is not null)
        {
            _lastAutoNormalization = normalization;
            _manualOverride = false;
            document = normalization.NormalizedDocument;
            _status = $"Loaded and auto-normalized {document.Entities.Count} supported entities from Sync. "
                + $"Rotation {FormatNumber(normalization.RotationDegrees)} deg, "
                + $"bounds {FormatSize(normalization.NormalizedBounds.Width, normalization.NormalizedBounds.Height)}."
                + FormatWarningSummary(document.Metadata.Warnings);
        }
        else
        {
            _lastAutoNormalization = null;
            _manualOverride = false;
            _status = $"Loaded {document.Entities.Count} supported entities from DXF."
                + FormatWarningSummary(document.Metadata.Warnings);
        }

        _document = document;
        MarkDocumentSaved(sourceDocument, GrainDirection.None, null);
        _activeTool = null;
        _pendingCircleSplit = null;
        ResetCornerModifyEqualChain();
        _documentFitToken++;
        ClearHistory();
        ResetSelection();
        RestoreHistoryFeedback(_status);
    }

    private static DrawingDocument WithOpenFileMetadata(
        DrawingDocument document,
        string fileName,
        string sourceText,
        bool trustedSource = false)
    {
        var metadata = document.Metadata with
        {
            SourceFileName = fileName,
            SourceSha256 = ComputeSha256(sourceText),
            TrustedSource = trustedSource
        };

        return new DrawingDocument(
            document.Entities,
            document.Dimensions,
            document.Constraints,
            metadata,
            document.SolveEvidence);
    }

    private static string GetFileNameFromUrl(string url)
    {
        if (Uri.TryCreate(url, UriKind.Absolute, out var uri))
        {
            var fileName = Path.GetFileName(uri.LocalPath);
            if (!string.IsNullOrWhiteSpace(fileName))
            {
                return fileName;
            }
        }

        return "sync-artifact.dxf";
    }

    private static string? GetFileNameFromContentDisposition(System.Net.Http.Headers.ContentDispositionHeaderValue? contentDisposition)
    {
        var raw = contentDisposition?.FileNameStar;
        if (string.IsNullOrWhiteSpace(raw))
        {
            raw = contentDisposition?.FileName;
        }

        if (string.IsNullOrWhiteSpace(raw))
        {
            return null;
        }

        var fileName = Path.GetFileName(raw.Trim().Trim('"'));
        return string.IsNullOrWhiteSpace(fileName) ? null : fileName;
    }

    private void LoadSample()
    {
        DetachSyncDocument();
        _document = SampleDrawingFactory.CreateCanvasPrototype();
        _documentFitToken++;
        _fileName = "Sample flat pattern";
        _status = "Sample drawing loaded.";
        _grainDirection = GrainDirection.None;
        _grainAngleDegrees = null;
        _lastAutoNormalization = null;
        _manualOverride = false;
        _activeTool = null;
        _pendingCircleSplit = null;
        ResetCornerModifyEqualChain();
        ClearHistory();
        ResetSelection();
    }

    private void NewBlankDocument()
    {
        DetachSyncDocument();
        _document = CreateBlankDocument();
        _documentFitToken++;
        _fileName = "Untitled.dxf";
        _status = "Blank drawing ready.";
        _grainDirection = GrainDirection.None;
        _grainAngleDegrees = null;
        _lastAutoNormalization = null;
        _manualOverride = false;
        _activeTool = null;
        _constructionMode = false;
        _pendingCircleSplit = null;
        ResetCornerModifyEqualChain();
        MarkDocumentSaved(_document, _grainDirection, _grainAngleDegrees);
        ClearHistory();
        ResetSelection();
    }

    private async Task InvokeWorkbenchCommand(WorkbenchCommandId commandId)
    {
        if (_isReplacingDocument)
        {
            return;
        }

        _duplicateCleanupStatus = null;
        switch (commandId)
        {
            case WorkbenchCommandId.Copy:
                if (_copyInProgress is not null) break;
                try { await (_copyInProgress = CopySelectionAsync()); }
                finally { _copyInProgress = null; }
                break;
            case WorkbenchCommandId.Paste:
                await BeginPasteAsync();
                break;
            case WorkbenchCommandId.NewBlankDocument:
                if (await ConfirmDocumentReplacementAsync()) NewBlankDocument();
                break;
            case WorkbenchCommandId.LoadSample:
                if (await ConfirmDocumentReplacementAsync()) LoadSample();
                break;
            case WorkbenchCommandId.ExportDxfText:
                GenerateDxfExport();
                break;
            case WorkbenchCommandId.SaveDxf:
                await DownloadDxfAsync();
                break;
            case WorkbenchCommandId.SendToSync:
                await SaveBackToSyncAsync();
                break;
            case WorkbenchCommandId.Measure:
                ActivateTool(WorkbenchTool.Measure, "Measure command active. Press Esc to return to selection.");
                break;
            case WorkbenchCommandId.Undo:
                UndoLastDocumentChange();
                break;
            case WorkbenchCommandId.Redo:
                RedoLastDocumentChange();
                break;
            case WorkbenchCommandId.FitExtents:
                await FitAsync();
                break;
            case WorkbenchCommandId.OriginAxes:
                ToggleOriginAxes();
                break;
            case WorkbenchCommandId.ShowConstraints:
                ToggleShowAllConstraints();
                break;
            case WorkbenchCommandId.DeleteSelection:
                await SyncSelectionFromCanvasAsync();
                DeleteSelectedGeometry();
                break;
            case WorkbenchCommandId.Construction:
                await SyncSelectionFromCanvasAsync();
                ToggleConstructionModeOrSelection();
                break;
            case WorkbenchCommandId.SplitAtPoint:
                await SyncSelectionFromCanvasAsync();
                if (!TryHandleSelectedLineSplit())
                {
                    ActivateTool(
                        WorkbenchTool.SplitAtPoint,
                        "Split at point active. Click a line or arc, or pick two points on a circle.");
                }

                break;
            case WorkbenchCommandId.PowerTrim:
                ActivateTool(
                    WorkbenchTool.PowerTrim,
                    "Power trim/extend active. Click a line, polyline, polygon, circle, arc, ellipse, spline, or point section to trim, or click past a line endpoint to extend.");
                break;
            case WorkbenchCommandId.AddSplinePoint:
            case WorkbenchCommandId.Offset:
            case WorkbenchCommandId.Translate:
            case WorkbenchCommandId.Rotate:
            case WorkbenchCommandId.Scale:
            case WorkbenchCommandId.Mirror:
                await SyncSelectionFromCanvasAsync();
                if (commandId == WorkbenchCommandId.AddSplinePoint && !CanAddSplinePoint)
                {
                    _status = "Add spline point needs exactly one selected fit-point spline.";
                    break;
                }

                if (commandId != WorkbenchCommandId.AddSplinePoint && !CanModifySelectedGeometry)
                {
                    _status = $"{FormatCommandName(commandId)} needs one or more whole selected entities.";
                    break;
                }

                if (TryGetImplementedModifyTool(commandId, out var modifyTool))
                {
                    ActivateTool(
                        modifyTool,
                        $"{FormatCommandName(commandId)} active. {GetToolPrompt(modifyTool)} Press Esc to cancel.");
                }

                break;
            case WorkbenchCommandId.LinearPattern:
            case WorkbenchCommandId.CircularPattern:
                await SyncSelectionFromCanvasAsync();
                BeginPattern(commandId == WorkbenchCommandId.CircularPattern);
                break;
            case WorkbenchCommandId.Fillet:
            case WorkbenchCommandId.Chamfer:
                await SyncSelectionFromCanvasAsync();
                if (TryGetCornerModifyTool(commandId, out var cornerTool))
                {
                    ActivateTool(
                        cornerTool,
                        $"{FormatCommandName(commandId)} active. Select two converging edges, or one vertex with exactly two adjacent edges. Esc to cancel.");
                    RefreshCornerPreview();
                }

                break;
            case WorkbenchCommandId.Dimension:
                ActivateTool(
                    WorkbenchTool.Dimension,
                    "Dimension active. Click geometry or points, move to place, then click to set. Shift: diameter for arcs. Esc to cancel.");
                break;
            case WorkbenchCommandId.Coincident:
            case WorkbenchCommandId.Concentric:
            case WorkbenchCommandId.Parallel:
            case WorkbenchCommandId.Tangent:
            case WorkbenchCommandId.Normal:
            case WorkbenchCommandId.Symmetric:
            case WorkbenchCommandId.Horizontal:
            case WorkbenchCommandId.Vertical:
            case WorkbenchCommandId.Perpendicular:
            case WorkbenchCommandId.Equal:
            case WorkbenchCommandId.Midpoint:
            case WorkbenchCommandId.Fix:
                await SyncSelectionFromCanvasAsync();
                StartConstraintTool(commandId);
                break;
            case WorkbenchCommandId.AutoCleanup:
                ApplyAutoCleanup();
                break;
            case WorkbenchCommandId.BoundsToOrigin:
                MoveBoundsToOrigin();
                break;
            case WorkbenchCommandId.PointToOrigin:
                await SyncSelectionFromCanvasAsync();
                MoveSelectedPointToOrigin();
                break;
            case WorkbenchCommandId.VectorToX:
                await SyncSelectionFromCanvasAsync();
                AlignSelectedVectorToX();
                break;
            case WorkbenchCommandId.VectorToY:
                await SyncSelectionFromCanvasAsync();
                AlignSelectedVectorToY();
                break;
            case WorkbenchCommandId.GrainNone:
                SetGrainDirection(GrainDirection.None);
                break;
            case WorkbenchCommandId.GrainX:
                SetGrainDirection(GrainDirection.GlobalX);
                break;
            case WorkbenchCommandId.GrainY:
                SetGrainDirection(GrainDirection.GlobalY);
                break;
            case WorkbenchCommandId.GrainFromVector:
                await SyncSelectionFromCanvasAsync();
                SetGrainFromSelectedVector();
                break;
            case WorkbenchCommandId.Rotate90Clockwise:
                RotateDocumentAboutBoundsCenter(-90, "Rotated drawing 90 degrees clockwise.");
                break;
            case WorkbenchCommandId.Rotate90CounterClockwise:
                RotateDocumentAboutBoundsCenter(90, "Rotated drawing 90 degrees counterclockwise.");
                break;
            case WorkbenchCommandId.ToolHotkeys:
                MenuCommandService.OpenHotkeyOptions();
                break;
            case WorkbenchCommandId.RepairGeometry:
                OpenCleanup(false);
                break;
            case WorkbenchCommandId.RemoveDuplicates:
                RemoveExactDuplicates();
                break;
            default:
                if (TryGetImplementedSketchTool(commandId, out var tool))
                {
                    if (tool == WorkbenchTool.Slot) await SyncSelectionFromCanvasAsync();
                    ActivateTool(tool, $"{FormatCommandName(commandId)} active. {GetToolPrompt(tool)} Press Esc to cancel.");
                    if (tool != WorkbenchTool.Slot) ResetSelection();
                    break;
                }

                _status = $"{FormatCommandName(commandId)} is not implemented yet.";
                break;
        }

        await InvokeAsync(StateHasChanged);
    }

    private void OnToolCommitRequested(
        string toolName,
        IReadOnlyList<CanvasPointDto> points,
        IReadOnlyDictionary<string, double> dimensionValues,
        string? tangentReferenceKey,
        bool originSnapUsed,
        IReadOnlyList<CanvasCreationSnapDto>? creationSnaps)
    {
        if (!CanEditPlaneGcsDependencies(_document)) return;
        if (NormalizeToolName(toolName) == "slot")
        {
            ReportSolveFailure("Select an existing line as the slot centerline. Geometry unchanged.");
            return;
        }
        var toolPoints = points.Select(ToPoint).ToArray();
        var newEntities = CreateEntitiesForTool(toolName, toolPoints, dimensionValues).ToArray();
        if (newEntities.Length == 0)
        {
            return;
        }

        var newDimensions = SketchCreationDimensionFactory.CreateDimensionsForTool(
            toolName,
            newEntities,
            dimensionValues,
            CreateDimensionId);
        IReadOnlyList<SketchConstraint> newConstraints;
        try
        {
            newConstraints = SketchCreationConstraintFactory.CreateConstraintsForInsertion(
                toolName,
                _document.Entities,
                newEntities,
                CreateConstraintId,
                tangentReferenceKey,
                originSnapUsed,
                creationSnaps,
                MenuCommandService?.AutomaticSnapConstraints ?? true);
        }
        catch (InvalidOperationException exception)
        {
            _status = exception.Message;
            _solveFailureStatus = _status;
            _ = InvokeAsync(StateHasChanged);
            return;
        }

        if ((MenuCommandService?.AutomaticSnapConstraints ?? true) && tangentReferenceKey is not null
            && (NormalizeToolName(toolName) != "centercircle"
                || !newConstraints.Any(constraint => constraint.Kind == SketchConstraintKind.Tangent)))
        {
            _status = "Circle tangent snap no longer matches valid geometry. Geometry unchanged.";
            _solveFailureStatus = _status;
            _ = InvokeAsync(StateHasChanged);
            return;
        }

        var nextDocument = new DrawingDocument(
            _document.Entities.Concat(newEntities),
            _document.Dimensions.Concat(newDimensions),
            _document.Constraints,
            _document.Metadata);
        if (IsPlaneGcsEnabled)
        {
            // Snaps may place new geometry, but must not use the solver to move existing peers.
            var fixedReferences = _document.Constraints.Concat(newConstraints)
                .Where(constraint => constraint.Kind == SketchConstraintKind.Fix && constraint.State != SketchConstraintState.Suppressed)
                .SelectMany(constraint => constraint.ReferenceKeys);
            var request = new SketchSolveRequest(nextDocument, newConstraints, Array.Empty<SketchDimension>(),
                fixedReferenceKeys: tangentReferenceKey is not null || creationSnaps is { Count: > 0 }
                    ? _document.Entities.Select(entity => entity.Id.Value).Concat(fixedReferences)
                    : fixedReferences);
            var result = SketchSolver.Solve(request);
            if (!SolveSucceeded(result))
            {
                ReportSolveFailure(result);
                return;
            }
            nextDocument = result.Document;
        }
        else if (tangentReferenceKey is not null || creationSnaps is { Count: > 0 })
        {
            // Explicit creation snaps describe geometry already constructed, not permission
            // to reposition an existing peer or revise its driving dimensions while solving.
            var constraints = newConstraints
                .Select(constraint => SketchConstraintService.ValidateConstraint(nextDocument, constraint)).ToArray();
            nextDocument = new DrawingDocument(nextDocument.Entities, nextDocument.Dimensions,
                _document.Constraints.Concat(constraints), nextDocument.Metadata);
            var protectedDimensions = newDimensions.Concat(_document.Dimensions.Where(dimension => dimension.IsDriving
                && SketchDimensionSolverService.IsDimensionSatisfied(_document, dimension)));
            if (constraints.Any(constraint => constraint.State == SketchConstraintState.Unsatisfied)
                || protectedDimensions.Any(dimension => dimension.IsDriving
                    && !SketchDimensionSolverService.IsDimensionSatisfied(nextDocument, dimension)))
            {
                _status = "Creation snap could not preserve existing constraints and driving dimensions. Geometry unchanged.";
                _solveFailureStatus = _status;
                _ = InvokeAsync(StateHasChanged);
                return;
            }
        }
        else if (newConstraints.Count > 0)
        {
            var result = SolveSketchChange(
                nextDocument,
                newConstraints,
                Array.Empty<SketchDimension>());
            if (!SolveSucceeded(result))
            {
                ReportSolveFailure(result);
                return;
            }
            nextDocument = result.Document;
        }

        ApplyDocumentChange(nextDocument, $"{FormatCreatedToolName(toolName)} added.");
        ResetSelection();
        _ = InvokeAsync(StateHasChanged);
    }

    private void OnCanvasToolModeChanged(string toolName)
    {
        var tool = NormalizeToolName(toolName) switch
        {
            "line" => WorkbenchTool.Line,
            "tangentarc" => WorkbenchTool.TangentArc,
            _ => (WorkbenchTool?)null
        };

        if (tool is null || _activeTool == tool)
        {
            return;
        }

        _activeTool = tool.Value;
        _status = $"{ActiveToolLabel} active. {GetToolPrompt(tool.Value)} Press Esc to cancel.";
        _ = InvokeAsync(StateHasChanged);
    }

    private void OnSplitAtPointRequested(string targetKey, CanvasPointDto point)
    {
        var splitPoint = ToPoint(point);
        if (TryGetEntityIdForOperationTarget(targetKey, out var entityId)
            && FindEntity(entityId) is CircleEntity)
        {
            SplitCircleAtPoint(entityId, splitPoint);
            return;
        }

        _pendingCircleSplit = null;
        if (TryGetEntityIdForOperationTarget(targetKey, out var arcEntityId)
            && FindEntity(arcEntityId) is ArcEntity)
        {
            SplitArcAtPoint(arcEntityId, splitPoint);
            return;
        }

        if (!TryGetLineIdForSplitTarget(targetKey, out var lineEntityId))
        {
            _status = "Click a line, an arc, or two points on a circle before splitting.";
            _ = InvokeAsync(StateHasChanged);
            return;
        }

        SplitLineAtPoint(lineEntityId, splitPoint);
    }

    private void OnConstructionToggleRequested(string targetKey)
    {
        if (!TryGetEntityIdForOperationTarget(targetKey, out var entityId))
        {
            _status = "Construction conversion needs whole geometry.";
            _ = InvokeAsync(StateHasChanged);
            return;
        }

        ToggleConstructionForEntityIds(
            new[] { entityId },
            "Construction convert active. Click geometry to toggle construction state. Esc to cancel.",
            clearTool: false);
    }

    private void OnModifyToolCommitRequested(
        string toolName,
        IReadOnlyList<CanvasPointDto> points,
        IReadOnlyDictionary<string, double> dimensionValues)
    {
        if (toolName.Equals("linearpattern", StringComparison.OrdinalIgnoreCase) || toolName.Equals("circularpattern", StringComparison.OrdinalIgnoreCase))
        {
            _status = "Confirm the pattern in its settings.";
            return;
        }
        var wholeEntityIds = GetWholeEntityIdsForOperations().ToArray();
        if (wholeEntityIds.Length == 0)
        {
            _status = $"{FormatCreatedToolName(toolName)} needs one or more whole selected entities.";
            _ = InvokeAsync(StateHasChanged);
            return;
        }

        var toolPoints = points.Select(ToPoint).ToArray();
        if (!TryApplyModifyTool(toolName, wholeEntityIds, toolPoints, dimensionValues))
        {
            _ = InvokeAsync(StateHasChanged);
            return;
        }

        if (StringComparer.Ordinal.Equals(NormalizeToolName(toolName), "addsplinepoint"))
        {
            _activeTool = WorkbenchTool.AddSplinePoint;
            _status = "Added spline fit point. Click another location on the selected spline, or Esc to cancel.";
        }
        else
        {
            _activeTool = null;
            ResetSelection();
        }

        _ = InvokeAsync(StateHasChanged);
    }

    private void OnAddSplinePointRequested(string targetKey, CanvasPointDto point)
    {
        if (!TryGetEntityIdForOperationTarget(targetKey, out var entityId)
            || FindEntity(entityId) is not SplineEntity spline
            || spline.FitPoints.Count < 2)
        {
            _status = "Add spline point needs a fit-point spline target.";
            _ = InvokeAsync(StateHasChanged);
            return;
        }

        if (!DrawingModifyService.TryAddSplinePoint(
                _document,
                new[] { entityId },
                ToPoint(point),
                out var nextDocument))
        {
            _status = "Pick point must be on the clicked spline.";
            if (IsPlaneGcsEnabled) _solveFailureStatus = _status;
            _ = InvokeAsync(StateHasChanged);
            return;
        }

        if (!ApplyDirectGeometryChange(nextDocument, "Added spline fit point. Click another location on a spline, or Esc to cancel.", topologyChange: true)) return;
        _activeTool = WorkbenchTool.SplineControlPoint;
        _selectedEntityIds.Clear();
        _selectedEntityIds.Add(entityId);
        _activeSelectionKey = entityId;
        _ = InvokeAsync(StateHasChanged);
    }

    private void OnPowerTrimRequested(string targetKey, CanvasPointDto point)
    {
        if (!TryGetEntityIdForOperationTarget(targetKey, out var entityId)
            || FindEntity(entityId) is not { } targetEntity)
        {
            _status = "Power trim/extend needs a geometry target.";
            _ = InvokeAsync(StateHasChanged);
            return;
        }

        if (targetEntity is not LineEntity and not PolylineEntity and not PolygonEntity and not CircleEntity and not ArcEntity and not EllipseEntity and not SplineEntity and not PointEntity)
        {
            _status = "Power trim/extend currently supports line, polyline, polygon, circle, arc, ellipse, spline, and point targets only.";
            _ = InvokeAsync(StateHasChanged);
            return;
        }

        if (!DrawingModifyService.TryPowerTrimOrExtendLine(
                _document,
                entityId,
                ToPoint(point),
                CreateEntityId,
                out var nextDocument,
                out var status))
        {
            _status = status;
            if (IsPlaneGcsEnabled) _solveFailureStatus = _status;
            _ = InvokeAsync(StateHasChanged);
            return;
        }

        if (!ApplyDirectGeometryChange(nextDocument, "Power trim/extend applied. Click another section, or Esc to cancel.", topologyChange: true)) return;
        _activeTool = WorkbenchTool.PowerTrim;
        ResetSelection();
        _ = InvokeAsync(StateHasChanged);
    }

    private void OnPowerTrimCrossingRequested(IReadOnlyList<CanvasPowerTrimPickDto> picks)
    {
        var trimPicks = new List<PowerTrimLinePick>();
        var unsupportedTargets = 0;
        foreach (var pick in picks)
        {
            if (TryGetEntityIdForOperationTarget(pick.TargetKey, out var entityId)
                && FindEntity(entityId) is { } targetEntity)
            {
                if (targetEntity is LineEntity or PolylineEntity or PolygonEntity or CircleEntity or ArcEntity or EllipseEntity or SplineEntity or PointEntity)
                {
                    trimPicks.Add(new PowerTrimLinePick(entityId, ToPoint(pick.Point)));
                }
                else
                {
                    unsupportedTargets++;
                }
            }
        }

        var nextDocument = _document;
        var appliedCount = trimPicks.Count == 0
            ? 0
            : DrawingModifyService.PowerTrimOrExtendLines(_document, trimPicks, CreateEntityId, out nextDocument);
        if (appliedCount == 0)
        {
            _status = unsupportedTargets > 0
                ? "Power trim drag currently supports crossed line, polyline, polygon, circle, arc, ellipse, spline, and point sections only."
                : "Power trim drag could not apply these edits. Geometry unchanged. Cross a supported geometry section.";
            if (IsPlaneGcsEnabled) _solveFailureStatus = _status;
            _ = InvokeAsync(StateHasChanged);
            return;
        }

        if (!ApplyDirectGeometryChange(nextDocument, $"Power trim drag applied to {appliedCount} geometry picks. Drag another path, or Esc to cancel.", topologyChange: true)) return;
        _activeTool = WorkbenchTool.PowerTrim;
        ResetSelection();
        _ = InvokeAsync(StateHasChanged);
    }

    private void OnToolCanceled()
    {
        if (CancelPatternDirectionPick())
        {
            _ = InvokeAsync(StateHasChanged);
            return;
        }
        HideEditedPatternControls();
        ClearPatternEditor();
        ClearCornerPreview();
        _solveFailureStatus = null;
        _pendingCircleSplit = null;
        _activeTool = null;
        ResetSelection();
        _status = "Selection active.";
        _ = InvokeAsync(StateHasChanged);
    }

    private void ActivateTool(WorkbenchTool tool, string status)
    {
        ClearPatternEditor();
        ClearCornerPreview();
        _solveFailureStatus = null;
        if (tool != WorkbenchTool.SplitAtPoint)
        {
            _pendingCircleSplit = null;
        }

        _activeTool = tool;
        _status = status;
    }

    private void UndoLastDocumentChange()
    {
        if (PatternEditing || _activeTool == WorkbenchTool.Paste) { OnToolCanceled(); return; }
        if (!_undoStack.TryPop(out var previousDocument))
        {
            return;
        }

        _redoStack.Push(_document);
        _document = previousDocument;
        MarkManualOverride();
        ResetSelection();
        RestoreHistoryFeedback("Undo applied.");
    }

    private void RedoLastDocumentChange()
    {
        if (PatternEditing || _activeTool == WorkbenchTool.Paste) { OnToolCanceled(); return; }
        if (!_redoStack.TryPop(out var nextDocument))
        {
            return;
        }

        _undoStack.Push(_document);
        _document = nextDocument;
        MarkManualOverride();
        ResetSelection();
        RestoreHistoryFeedback("Redo applied.");
    }

    private void RestoreHistoryFeedback(string status)
    {
        _duplicateCleanupStatus = null;
        var diagnostics = SketchSolveDiagnostics.FromDocument(_document);
        _solveFailureStatus = diagnostics.Count > 0
            ? $"{status} {SketchSolveDiagnostics.DescribeFailure(diagnostics)}"
            : null;
        _status = _solveFailureStatus ?? status;
    }

    private async Task FitAsync()
    {
        if (_canvas is not null)
        {
            await _canvas.FitToExtentsAsync();
            _status = "Fit extents applied.";
        }
    }

    private void MoveBoundsToOrigin()
    {
        ApplyDirectGeometryChange(
            DrawingPrepService.MoveBoundsMinimumToOrigin(_document),
            "Moved drawing bounds minimum to global origin.");
    }

    private void ApplyAutoCleanup()
    {
        if (_document.Metadata.Mode == DrawingDocumentMode.ReferenceOnly)
        {
            _status = "Reference-only document cannot be edited.";
            _ = InvokeAsync(StateHasChanged);
            return;
        }

        var normalization = DrawingNormalizationService.AutoNormalize(_document);
        var normalized = normalization.NormalizedDocument;
        if (!IsPlaneGcsEnabled && !DrawingPatternService.TryReconcile(_document, normalized, out normalized, out var patternReason))
        {
            _status = patternReason;
            return;
        }
        if (IsPlaneGcsEnabled)
        {
            if (!ApplyDirectGeometryChange(normalized, "Auto cleanup applied.")) return;
        }
        else if (!DrawingLayerService.PreservesProtectedGeometry(_document, normalized))
        {
            _status = "Show and unlock affected layers before normalizing. Geometry unchanged.";
            return;
        }
        else
        {
            _undoStack.Push(_document);
            _redoStack.Clear();
            _document = normalized;
        }
        _documentFitToken++;
        _lastAutoNormalization = normalization;
        _manualOverride = false;
        ResetSelection();
        _status = $"Auto cleanup applied: minimum-area rotation, long side on X, bounds min to origin. "
            + $"Rotation {FormatNumber(normalization.RotationDegrees)} deg, "
            + $"bounds {FormatSize(normalization.NormalizedBounds.Width, normalization.NormalizedBounds.Height)}."
            + FormatWarningSummary(_document.Metadata.Warnings);
    }

    private void RemoveExactDuplicates()
    {
        if (_document.Metadata.Mode == DrawingDocumentMode.ReferenceOnly) return;
        var result = ExactDuplicateGeometryService.Remove(_document);
        var status = DuplicateCleanupStatus(result);
        _duplicateCleanupStatus = status;
        if (result.RemovedCount > 0)
        {
            ApplyDocumentChange(result.Document, status);
            ResetSelection();
        }
        else _status = status;
    }

    private static string DuplicateCleanupStatus(DuplicateGeometryResult result) =>
        $"Removed {result.RemovedCount} exact duplicate cut entities."
        + (result.ProtectedCount > 0 ? $" {result.ProtectedCount} referenced duplicates retained for review." : "");

    private void DeleteSelectedGeometry()
    {
        if (!CanEditPlaneGcsDependencies(_document)) return;
        var result = SelectionDeleteResolver.DeleteSelection(_document, _selectedEntityIds);
        if (result.DeletedCount == 0)
        {
            _status = "Select whole geometry, polyline segments, dimensions, or constraints before deleting.";
            return;
        }

        if (IsPlaneGcsEnabled)
        {
            var solved = SketchSolver.Solve(SketchSolveRequest.FromDocument(result.Document));
            if (!SolveSucceeded(solved))
            {
                ReportSolveFailure(solved);
                return;
            }
            if (ApplyDocumentChange(solved.Document, FormatDeleteStatus(result))) ResetSelection();
            _ = InvokeAsync(StateHasChanged);
            return;
        }
        var recovered = SelectionDeleteResolver.RecoverAxisConstraints(_document, result);
        ApplyDocumentChange(
            recovered.Document,
            FormatDeleteStatus(result) + (!ReferenceEquals(result.Document, recovered.Document)
                ? " Remaining axis constraint applied." : ""));
        ResetSelection();
        _ = InvokeAsync(StateHasChanged);
    }

    private void DeleteSelectedGeometry(IReadOnlySet<string> selectedEntityIds)
    {
        OnSelectionChanged(selectedEntityIds);
        DeleteSelectedGeometry();
    }

    private void ToggleConstructionModeOrSelection()
    {
        var selectedWholeEntityIds = GetWholeEntityIdsForOperations().ToArray();
        if (selectedWholeEntityIds.Length == 0)
        {
            if (_selectedEntityIds.Count > 0)
            {
                _status = "Construction conversion needs whole selected geometry. Clear selection to enter construction convert.";
                return;
            }

            _constructionMode = false;
            ActivateTool(
                WorkbenchTool.Construction,
                "Construction convert active. Click geometry to toggle construction state. Esc to cancel.");
            return;
        }

        ToggleConstructionForEntityIds(
            selectedWholeEntityIds,
            clearTool: true);
    }

    private void ToggleConstructionForEntityIds(
        IReadOnlyCollection<string> entityIds,
        string? modalStatus = null,
        bool clearTool = true)
    {
        var result = DrawingConstructionService.ToggleSelected(_document, entityIds);
        if (result.ChangedCount == 0)
        {
            _status = "Select whole geometry before converting construction state.";
            return;
        }

        ApplyDocumentChange(
            result.Document,
            modalStatus ?? (result.IsConstruction
                ? $"Converted {result.ChangedCount} selected entities to construction geometry."
                : $"Converted {result.ChangedCount} selected entities to normal geometry."));
        _constructionMode = false;
        if (clearTool)
        {
            _activeTool = null;
        }
    }

    private bool TryApplyModifyTool(
        string toolName,
        IReadOnlyList<string> selectedEntityIds,
        IReadOnlyList<Point2> points,
        IReadOnlyDictionary<string, double> dimensionValues)
    {
        var normalizedTool = NormalizeToolName(toolName);
        var before = _document;
        DrawingDocument nextDocument;
        string status;

        switch (normalizedTool)
        {
            case "translate" when points.Count >= 2:
                nextDocument = DrawingModifyService.TranslateSelected(_document, selectedEntityIds, points[0], points[1]);
                status = $"Translated {selectedEntityIds.Count} selected entities.";
                break;
            case "rotate" when points.Count >= 2 && TryGetDimensionValue(dimensionValues, "angle", out var angleDegrees):
                nextDocument = DrawingModifyService.RotateSelectedByDegrees(_document, selectedEntityIds, points[0], angleDegrees);
                status = $"Rotated {selectedEntityIds.Count} selected entities {FormatNumber(angleDegrees)} degrees.";
                break;
            case "rotate" when points.Count >= 3:
                nextDocument = DrawingModifyService.RotateSelected(_document, selectedEntityIds, points[0], points[1], points[2]);
                status = $"Rotated {selectedEntityIds.Count} selected entities.";
                break;
            case "scale" when points.Count >= 3:
                nextDocument = DrawingModifyService.ScaleSelected(_document, selectedEntityIds, points[0], points[1], points[2]);
                status = $"Scaled {selectedEntityIds.Count} selected entities.";
                break;
            case "mirror" when points.Count >= 2:
                nextDocument = DrawingModifyService.MirrorSelected(_document, selectedEntityIds, points[0], points[1]);
                status = $"Mirrored {selectedEntityIds.Count} selected entities.";
                break;
            case "addsplinepoint" when points.Count >= 1:
                if (!DrawingModifyService.TryAddSplinePoint(
                        _document,
                        selectedEntityIds,
                        points[0],
                        out nextDocument))
                {
                    _status = "Add spline point needs exactly one selected fit-point spline and a pick on that spline.";
                    if (IsPlaneGcsEnabled) _solveFailureStatus = _status;
                    return false;
                }

                status = "Added spline fit point.";
                break;
            case "offset" when points.Count >= 1:
                if (!SelectionOffsetService.TryOffset(
                        _document,
                        selectedEntityIds,
                        points[0],
                        CreateEntityId,
                        out nextDocument,
                        out var offsetCount, out var offsetReason, out _, out _,
                        dimensionValues.TryGetValue("offset", out var requestedOffset) ? requestedOffset : null, retainIntent: true))
                {
                    _status = offsetReason;
                    return false;
                }

                if (!TrySolvePlaneGcsGeneratedGeometry(nextDocument, out nextDocument)) return false;
                status = $"Created {offsetCount} offset contours.";
                break;
            default:
                _status = $"{FormatCreatedToolName(toolName)} needs more points.";
                return false;
        }

        if (ReferenceEquals(before, nextDocument))
        {
            _status = $"{FormatCreatedToolName(toolName)} did not change the drawing.";
            return false;
        }

        return normalizedTool == "offset"
            ? ApplyDocumentChange(nextDocument, status)
            : ApplyDirectGeometryChange(nextDocument, status, topologyChange: normalizedTool == "addsplinepoint");
    }

    private bool TryApplyCornerModifyTool(WorkbenchCommandId commandId, bool keepModal) =>
        BuildCornerEdit(commandId, keepModal, previewOnly: false);

    private bool BuildCornerEdit(WorkbenchCommandId commandId, bool keepModal, bool previewOnly)
    {
        if (!CanEditPlaneGcsDependencies(_document)) return false;
        if (!TryGetCornerModifyTool(commandId, out var tool))
        {
            return false;
        }

        if (_cornerModifyDistanceInvalid)
        {
            _status = $"{FormatCommandName(commandId)} size must be a positive number. Geometry unchanged.";
            return false;
        }

        var selectedKeys = _selectedEntityIds.ToArray();
        if (selectedKeys.Length == 0)
        {
            _status = $"{FormatCommandName(commandId)} active. Select two converging edges, or one vertex with exactly two adjacent edges.";
            return false;
        }

        var distance = GetCornerModifyDistance();
        DrawingDocument nextDocument;
        bool applied;
        switch (commandId)
        {
            case WorkbenchCommandId.Fillet:
                applied = DrawingModifyService.TryFilletSelectedCorner(
                    _document,
                    selectedKeys,
                    distance,
                    CreateEntityId,
                    out nextDocument);
                break;
            case WorkbenchCommandId.Chamfer:
                applied = DrawingModifyService.TryChamferSelectedCorner(
                    _document,
                    selectedKeys,
                    distance,
                    CreateEntityId,
                    out nextDocument);
                break;
            default:
                nextDocument = _document;
                applied = false;
                break;
        }

        if (!applied)
        {
            _status = DrawingModifyService.SelectedCornerHasLinkedOffset(_document, selectedKeys)
                ? $"{FormatCommandName(commandId)} not applied. This corner belongs to a linked Offset contour. Geometry unchanged."
                : $"{FormatCommandName(commandId)} not applied. Check straight-edge selection, size, and existing constraints. Geometry unchanged.";
            _ = InvokeAsync(StateHasChanged);
            return false;
        }

        var previousChain = _cornerModifyEqualChain;
        var cornerSolve = AddGeneratedCornerModifyDimension(commandId, _document, nextDocument, distance);
        if (!SolveSucceeded(cornerSolve))
        {
            _cornerModifyEqualChain = previousChain;
            ClearCornerPreview();
            ReportSolveFailure(cornerSolve);
            return false;
        }
        nextDocument = cornerSolve.Document;
        if (!DrawingLayerService.PreservesProtectedGeometry(_document, nextDocument)
            || nextDocument.Constraints.Any(c => c.State == SketchConstraintState.Unsatisfied && !_document.Constraints.Any(old => old.Id == c.Id && old.State == c.State))
            || nextDocument.Dimensions.Any(d => d.IsDriving && SketchDimensionSolverService.GetDimensionState(nextDocument, d) == SketchConstraintState.Unsatisfied))
        {
            _cornerModifyEqualChain = previousChain;
            _status = $"{FormatCommandName(commandId)} conflicts with driving intent. Geometry unchanged.";
            return false;
        }

        if (previewOnly)
        {
            _cornerModifyEqualChain = previousChain;
            _cornerPreview = nextDocument;
            _cornerPreviewSource = _document;
            var ids = _document.Entities.Select(entity => entity.Id.Value).ToHashSet(StringComparer.Ordinal);
            var added = nextDocument.Entities.FirstOrDefault(entity => !ids.Contains(entity.Id.Value) && entity is ArcEntity)
                ?? nextDocument.Entities.LastOrDefault(entity => !ids.Contains(entity.Id.Value) && entity is LineEntity);
            _cornerPreviewHandle = added switch
            {
                ArcEntity arc => PointOnCircle(arc.Center, arc.Radius, arc.StartAngleDegrees + GetPositiveSweepDegrees(arc.StartAngleDegrees, arc.EndAngleDegrees) / 2),
                LineEntity line => new Point2((line.Start.X + line.End.X) / 2, (line.Start.Y + line.End.Y) / 2),
                _ => null
            };
            _status = $"{FormatCommandName(commandId)} preview at {FormatNumber(distance)}.";
            return true;
        }

        ClearCornerPreview();
        var appliedStatus = $"{FormatCommandName(commandId)} applied at {FormatNumber(distance)}.";
        if (!ApplyDocumentChange(nextDocument, appliedStatus))
        {
            _cornerModifyEqualChain = previousChain;
            return false;
        }
        if (keepModal)
        {
            _activeTool = tool;
            _status = $"{appliedStatus} {FormatCommandName(commandId)} stays active; select the next corner or Esc to cancel.";
        }
        else
        {
            _activeTool = null;
        }

        ResetSelection();
        _ = InvokeAsync(StateHasChanged);
        return true;
    }

    private SketchSolveResult AddGeneratedCornerModifyDimension(
        WorkbenchCommandId commandId,
        DrawingDocument previous,
        DrawingDocument next,
        double distance)
    {
        var previousEntityIds = previous.Entities
            .Select(entity => entity.Id.Value)
            .ToHashSet(StringComparer.Ordinal);

        var shouldDriveDimension = _cornerModifyDistance.HasValue;
        GeneratedCornerModifyDimension? generated = commandId switch
        {
            WorkbenchCommandId.Fillet => CreateGeneratedFilletRadiusDimension(next, previousEntityIds, shouldDriveDimension),
            WorkbenchCommandId.Chamfer => CreateGeneratedChamferBridgeDimension(next, previousEntityIds, shouldDriveDimension),
            _ => null
        };
        if (generated is null)
        {
            ResetCornerModifyEqualChain();
            return IsPlaneGcsEnabled ? SolveSketchChange(next, [], []) : new SketchSolveResult(SketchSolveStatus.Solved, next);
        }

        if (!shouldDriveDimension)
        {
            ResetCornerModifyEqualChain();
            var candidate = new DrawingDocument(
                next.Entities,
                next.Dimensions.Concat(new[] { generated.Dimension }),
                next.Constraints,
                next.Metadata);
            return IsPlaneGcsEnabled ? SolveSketchChange(candidate, [], []) : new SketchSolveResult(SketchSolveStatus.Solved, candidate);
        }

        var constraints = Array.Empty<SketchConstraint>();
        if (_cornerModifyEqualChain is null
            || _cornerModifyEqualChain.CommandId != commandId
            || Math.Abs(_cornerModifyEqualChain.Value - distance) > 0.000001
            || !DocumentContainsReferenceEntity(next, _cornerModifyEqualChain.ReferenceKey))
        {
            _cornerModifyEqualChain = new CornerModifyEqualChain(commandId, distance, generated.EqualReferenceKey);
        }
        else if (!StringComparer.Ordinal.Equals(_cornerModifyEqualChain.ReferenceKey, generated.EqualReferenceKey))
        {
            constraints = new[]
            {
                new SketchConstraint(
                    CreateConstraintId(SketchConstraintKind.Equal),
                    SketchConstraintKind.Equal,
                    new[] { _cornerModifyEqualChain.ReferenceKey, generated.EqualReferenceKey },
                    SketchConstraintState.Satisfied)
            };
        }

        return SolveSketchChange(
            next,
            constraints,
            new[] { generated.Dimension });
    }

    private GeneratedCornerModifyDimension? CreateGeneratedFilletRadiusDimension(
        DrawingDocument next,
        IReadOnlySet<string> previousEntityIds,
        bool shouldDriveDimension)
    {
        var fillet = next.Entities
            .OfType<ArcEntity>()
            .FirstOrDefault(arc => !previousEntityIds.Contains(arc.Id.Value));
        if (fillet is null)
        {
            return null;
        }

        return new GeneratedCornerModifyDimension(
            new SketchDimension(
                CreateDimensionId(),
                SketchDimensionKind.Radius,
                new[] { fillet.Id.Value },
                fillet.Radius,
                GetFilletDimensionAnchor(fillet),
                isDriving: shouldDriveDimension),
            fillet.Id.Value);
    }

    private GeneratedCornerModifyDimension? CreateGeneratedChamferBridgeDimension(
        DrawingDocument next,
        IReadOnlySet<string> previousEntityIds,
        bool shouldDriveDimension)
    {
        var chamfer = next.Entities
            .OfType<LineEntity>()
            .FirstOrDefault(line => !previousEntityIds.Contains(line.Id.Value));
        if (chamfer is null)
        {
            return null;
        }

        return new GeneratedCornerModifyDimension(
            new SketchDimension(
                CreateDimensionId(),
                SketchDimensionKind.LinearDistance,
                new[] { $"{chamfer.Id.Value}:start", $"{chamfer.Id.Value}:end" },
                Distance(chamfer.Start, chamfer.End),
                GetChamferDimensionAnchor(chamfer),
                isDriving: shouldDriveDimension),
            chamfer.Id.Value);
    }

    private static bool DocumentContainsReferenceEntity(DrawingDocument document, string referenceKey)
    {
        var entityId = SketchReference.TryParse(referenceKey, out var reference)
            ? reference.EntityId
            : referenceKey;
        return document.Entities.Any(entity => StringComparer.Ordinal.Equals(entity.Id.Value, entityId));
    }

    private void ResetCornerModifyEqualChain()
    {
        _cornerModifyEqualChain = null;
    }

    private static Point2 GetFilletDimensionAnchor(ArcEntity fillet)
    {
        var sweep = GetPositiveSweepDegrees(fillet.StartAngleDegrees, fillet.EndAngleDegrees);
        var midAngle = fillet.StartAngleDegrees + sweep / 2.0;
        return PointOnCircle(
            fillet.Center,
            fillet.Radius + Math.Max(0.5, fillet.Radius * 0.45),
            midAngle);
    }

    private static Point2 GetChamferDimensionAnchor(LineEntity chamfer)
    {
        var length = Distance(chamfer.Start, chamfer.End);
        if (length <= 0.000001)
        {
            return new Point2(chamfer.Start.X, chamfer.Start.Y);
        }

        var midpoint = new Point2(
            (chamfer.Start.X + chamfer.End.X) / 2.0,
            (chamfer.Start.Y + chamfer.End.Y) / 2.0);
        var normalX = -(chamfer.End.Y - chamfer.Start.Y) / length;
        var normalY = (chamfer.End.X - chamfer.Start.X) / length;
        var offset = Math.Max(1.25, length * 0.6);
        return new Point2(midpoint.X + normalX * offset, midpoint.Y + normalY * offset);
    }

    private double GetDefaultCornerDistance()
    {
        var bounds = Bounds;
        var size = Math.Max(bounds.Width, bounds.Height);
        return Math.Max(0.1, size * 0.05);
    }

    private double GetCornerModifyDistance() =>
        _cornerModifyDistance ?? GetDefaultCornerDistance();

    private void ClearCornerPreview()
    {
        _cornerPreview = null;
        _cornerPreviewSource = null;
        _cornerPreviewHandle = null;
    }

    private void RefreshCornerPreview()
    {
        ClearCornerPreview();
        if (TryGetCornerModifyCommand(_activeTool, out var command))
            BuildCornerEdit(command, keepModal: true, previewOnly: true);
    }

    private void CommitCornerPreview()
    {
        if (CornerPreview is not null && TryGetCornerModifyCommand(_activeTool, out var command))
        {
            if (TryApplyCornerModifyTool(command, keepModal: false)) _focusCanvasAfterRender = true;
        }
    }

    private void OnCornerSizeDragged(double value)
    {
        if (!IsCornerModifyToolActive) return;
        OnCornerModifyDistanceChanged(new ChangeEventArgs { Value = value.ToString("G12", CultureInfo.InvariantCulture) });
        _ = InvokeAsync(StateHasChanged);
    }

    private void OnCornerModifyDistanceChanged(ChangeEventArgs args)
    {
        var valueText = Convert.ToString(args.Value, CultureInfo.InvariantCulture) ?? string.Empty;
        _cornerModifyDistanceText = valueText;
        if ((!double.TryParse(valueText, NumberStyles.Float, CultureInfo.InvariantCulture, out var value)
                && !double.TryParse(valueText, NumberStyles.Float, CultureInfo.CurrentCulture, out value))
            || !double.IsFinite(value)
            || value <= 0)
        {
            _cornerModifyDistanceInvalid = true;
            ClearCornerPreview();
            _status = $"{ActiveToolLabel} size must be a positive number.";
            return;
        }

        _cornerModifyDistanceInvalid = false;
        _cornerModifyDistance = value;
        ResetCornerModifyEqualChain();
        _status = $"{ActiveToolLabel} size set to {FormatNumber(value)}.";
        RefreshCornerPreview();
    }

    private static double GetPositiveSweepDegrees(double startAngleDegrees, double endAngleDegrees)
    {
        var sweep = (endAngleDegrees - startAngleDegrees) % 360.0;
        if (sweep < 0)
        {
            sweep += 360.0;
        }

        return sweep <= 0.000001 ? 360.0 : sweep;
    }

    private static Point2 PointOnCircle(Point2 center, double radius, double angleDegrees)
    {
        var radians = angleDegrees * Math.PI / 180.0;
        return new Point2(
            center.X + radius * Math.Cos(radians),
            center.Y + radius * Math.Sin(radians));
    }

    private static double Distance(Point2 first, Point2 second) =>
        Math.Sqrt(Math.Pow(second.X - first.X, 2) + Math.Pow(second.Y - first.Y, 2));

    private async Task SyncSelectionFromCanvasAsync()
    {
        if (_canvas is not null)
        {
            await _canvas.SyncSelectionFromCanvasAsync();
        }
    }

    private bool TryHandleSelectedLineSplit()
    {
        if (!LineSplitSelectionResolver.TryResolveLineAndPoint(
                _document,
                _selectedEntityIds,
                out var lineEntityId,
                out var point))
        {
            return false;
        }

        SplitLineAtPoint(lineEntityId, point);
        return true;
    }

    private bool SplitLineAtPoint(string lineEntityId, Point2 point)
    {
        _pendingCircleSplit = null;
        var newLineId = CreateEntityId("line");
        if (!LineSplitService.TrySplitLineAtPoint(_document, lineEntityId, point, newLineId, out var nextDocument))
        {
            _status = "Split could not preserve valid geometry and existing intent at this point. Geometry unchanged. Check the split location, dimensions and constraints.";
            if (IsPlaneGcsEnabled) _solveFailureStatus = _status;
            _ = InvokeAsync(StateHasChanged);
            return false;
        }

        var stayModal = _activeTool == WorkbenchTool.SplitAtPoint;
        if (!ApplyDirectGeometryChange(
            nextDocument,
            stayModal
                ? "Split line at point. Click another line to split, or Esc to cancel."
                : "Split line at point.", topologyChange: true)) return false;
        _activeTool = stayModal ? WorkbenchTool.SplitAtPoint : null;
        ResetSelection();
        _ = InvokeAsync(StateHasChanged);
        return true;
    }

    private bool SplitCircleAtPoint(string circleEntityId, Point2 point)
    {
        if (_pendingCircleSplit is not { } pending
            || !StringComparer.Ordinal.Equals(pending.CircleEntityId, circleEntityId))
        {
            _pendingCircleSplit = new PendingCircleSplit(circleEntityId, point);
            _activeTool = WorkbenchTool.SplitAtPoint;
            _status = "First circle split point set. Pick the second point on the same circle, or Esc to cancel.";
            _ = InvokeAsync(StateHasChanged);
            return true;
        }

        var newArcId = CreateEntityId("arc");
        if (!CurveSplitService.TrySplitCircleAtPoints(
                _document,
                circleEntityId,
                pending.FirstPoint,
                point,
                newArcId,
                out var nextDocument))
        {
            _status = "Split could not preserve valid geometry and existing intent. Geometry unchanged. Check that the points differ on the same circle and review attached dimensions and constraints.";
            if (IsPlaneGcsEnabled) _solveFailureStatus = _status;
            _ = InvokeAsync(StateHasChanged);
            return false;
        }

        _pendingCircleSplit = null;
        if (!ApplyDirectGeometryChange(nextDocument, "Split circle into arcs. Click another curve to split, or Esc to cancel.", topologyChange: true)) return false;
        _activeTool = WorkbenchTool.SplitAtPoint;
        ResetSelection();
        _ = InvokeAsync(StateHasChanged);
        return true;
    }

    private bool SplitArcAtPoint(string arcEntityId, Point2 point)
    {
        var newArcId = CreateEntityId("arc");
        if (!CurveSplitService.TrySplitArcAtPoint(_document, arcEntityId, point, newArcId, out var nextDocument))
        {
            _status = "Split could not preserve valid geometry and existing intent at this point. Geometry unchanged. Check the split location, dimensions and constraints.";
            if (IsPlaneGcsEnabled) _solveFailureStatus = _status;
            _ = InvokeAsync(StateHasChanged);
            return false;
        }

        if (!ApplyDirectGeometryChange(nextDocument, "Split arc at point. Click another curve to split, or Esc to cancel.", topologyChange: true)) return false;
        _activeTool = WorkbenchTool.SplitAtPoint;
        ResetSelection();
        _ = InvokeAsync(StateHasChanged);
        return true;
    }

    private void AddSketchDimension()
    {
        if (!SketchCommandFactory.TryBuildDimension(
                _document,
                _selectedEntityIds,
                CreateDimensionId(),
                out var dimension,
                out var status,
                _activeSelectionKey))
        {
            _status = status;
            _ = InvokeAsync(StateHasChanged);
            return;
        }

        PlaceSketchDimension(dimension, status);
        _ = InvokeAsync(StateHasChanged);
    }

    private void PlaceSketchDimension(SketchDimension dimension, string status)
    {
        if (dimension.Kind == SketchDimensionKind.Offset && _document.Dimensions.Any(d => d.Id == dimension.Id))
        {
            // Reposition the existing parameter without retrying unrelated failed intent.
            ApplyDocumentChange(new DrawingDocument(_document.Entities,
                _document.Dimensions.Select(d => d.Id == dimension.Id ? dimension : d),
                _document.Constraints, _document.Metadata), status);
            return;
        }

        ApplySketchSolveResult(SolveSketchChange(_document, Array.Empty<SketchConstraint>(), new[] { dimension }), status);
    }

    private void OnSketchDimensionPlacementRequested(
        IReadOnlyList<string> selectionKeys,
        CanvasPointDto anchor,
        bool radialDiameter)
    {
        if (!SketchCommandFactory.TryBuildDimension(
                _document,
                selectionKeys,
                CreateDimensionId(),
                out var dimension,
                out var status,
                anchorOverride: ToPoint(anchor),
                radialDiameter: radialDiameter))
        {
            _status = status;
            _ = InvokeAsync(StateHasChanged);
            return;
        }

        PlaceSketchDimension(dimension, status);
        _activeTool = WorkbenchTool.Dimension;
        _status = $"{_status} Dimension tool stays active; pick another reference or Esc to cancel.";
        ResetSelection();
        _ = InvokeAsync(StateHasChanged);
    }

    private void StartConstraintTool(WorkbenchCommandId commandId)
    {
        if (!TryGetConstraintKind(commandId, out var kind)
            || !TryGetConstraintTool(kind, out var tool))
        {
            return;
        }

        if (TryApplySketchConstraint(kind, keepModal: true))
        {
            return;
        }

        if (kind == SketchConstraintKind.Midpoint && _selectedEntityIds.Count == 3
            || kind is SketchConstraintKind.Normal or SketchConstraintKind.Symmetric && _selectedEntityIds.Count > 0)
        {
            ActivateTool(tool, _status);
            return;
        }

        if (_selectedEntityIds.Count > 0)
        {
            ResetSelection();
        }

        ActivateTool(
            tool,
            $"{FormatCommandName(commandId)} active. {GetConstraintPrompt(kind)} Esc: cancel.");
    }

    private bool TryApplySketchConstraint(SketchConstraintKind kind, bool keepModal)
    {
        if (!SketchCommandFactory.TryBuildConstraint(
                _document,
                _selectedEntityIds,
                kind,
                CreateConstraintId(kind),
                out var constraint,
                out var status,
                _activeSelectionKey))
        {
            _status = status;
            _ = InvokeAsync(StateHasChanged);
            return false;
        }

        var result = SolveSketchChange(
            _document,
            new[] { constraint },
            Array.Empty<SketchDimension>());
        ApplySketchSolveResult(result, status);
        if (_solveFailureStatus is not null)
        {
            _ = InvokeAsync(StateHasChanged);
            return true;
        }
        if (keepModal && TryGetConstraintTool(kind, out var tool))
        {
            _activeTool = tool;
            _status = $"{_status} {FormatConstraintKind(kind)} stays active; select the next eligible references or Esc to cancel.";
            ResetSelection();
        }

        _ = InvokeAsync(StateHasChanged);
        return true;
    }

    private void OnSketchDimensionValueChanged(string dimensionId, double value)
    {
        if (!double.IsFinite(value) || value <= 0)
        {
            _status = "Dimension edit canceled.";
            _ = InvokeAsync(StateHasChanged);
            return;
        }

        var existing = _document.Dimensions.FirstOrDefault(
            dimension => StringComparer.Ordinal.Equals(dimension.Id, dimensionId));
        if (existing is null)
        {
            _status = "Dimension no longer exists.";
            _ = InvokeAsync(StateHasChanged);
            return;
        }

        var nextValue = existing.Kind == SketchDimensionKind.Count
            ? PolygonEntity.NormalizeSideCount(value)
            : value;
        if (!existing.IsDriving)
        {
            _status = "Driven dimensions are measurements. Use the context menu to switch to Driving.";
            _ = InvokeAsync(StateHasChanged);
            return;
        }
        var nextDimension = new SketchDimension(
            existing.Id,
            existing.Kind,
            existing.ReferenceKeys,
            nextValue,
            existing.Anchor,
            isDriving: true);
        var solveDocument = _document;
        if (IsPlaneGcsEnabled && existing.Kind == SketchDimensionKind.Count
            && !TryStagePlaneGcsPolygonCount(nextDimension, out solveDocument)) return;
        ApplySketchSolveResult(
            SolveSketchChange(
                solveDocument,
                Array.Empty<SketchConstraint>(),
                new[] { nextDimension }),
            $"Updated {FormatDimensionKind(existing.Kind)} dimension to {FormatNumber(nextValue)}.");
        _ = InvokeAsync(StateHasChanged);
    }

    private void OnSketchDimensionAnchorChanged(string dimensionId, CanvasPointDto anchor)
    {
        var existing = _document.Dimensions.FirstOrDefault(
            dimension => StringComparer.Ordinal.Equals(dimension.Id, dimensionId));
        if (existing is null)
        {
            _status = "Dimension no longer exists.";
            _ = InvokeAsync(StateHasChanged);
            return;
        }

        var nextAnchor = ToPoint(anchor);
        var nextDimension = new SketchDimension(
            existing.Id,
            existing.Kind,
            existing.ReferenceKeys,
            existing.Value,
            nextAnchor,
            existing.IsDriving);
        var nextDimensions = _document.Dimensions
            .Select(dimension => StringComparer.Ordinal.Equals(dimension.Id, dimensionId) ? nextDimension : dimension)
            .ToArray();
        ApplyDocumentChange(
            new DrawingDocument(_document.Entities, nextDimensions, _document.Constraints, _document.Metadata),
            "Moved dimension.");
        _ = InvokeAsync(StateHasChanged);
    }

    private bool OnGeometryDragRequested(
        string selectionKey,
        CanvasPointDto dragStart,
        CanvasPointDto dragEnd,
        bool constrainToCurrentVector,
        PlaneGcsConstraint? temporarySnapIntent = null)
    {
        if (!CanEditPlaneGcsDependencies(_document)) return false;
        DrawingDocument nextDocument;
        string status;
        var applied = SketchSolver is PlaneGcsSketchSolverAdapter adapter
            ? adapter.TryApplyDrag(_document, selectionKey, ToPoint(dragStart), ToPoint(dragEnd),
                constrainToCurrentVector, out nextDocument, out status,
                automaticSnapConstraints: MenuCommandService?.AutomaticSnapConstraints ?? true,
                temporarySnapIntent: temporarySnapIntent)
            : SketchGeometryDragService.TryApplyDrag(
                _document,
                selectionKey,
                ToPoint(dragStart),
                ToPoint(dragEnd),
                constrainToCurrentVector,
                out nextDocument,
                out status,
                MenuCommandService?.AutomaticSnapConstraints ?? true);
        if (!applied)
        {
            _status = status;
            if (IsPlaneGcsEnabled) _solveFailureStatus = status;
            _ = InvokeAsync(StateHasChanged);
            return false;
        }

        var accepted = ApplyDocumentChange(nextDocument, status);
        _ = InvokeAsync(StateHasChanged);
        return accepted;
    }

    private bool TryGetLineIdForSplitTarget(string targetKey, out string lineEntityId)
    {
        if (FindEntity(targetKey) is LineEntity)
        {
            lineEntityId = targetKey;
            return true;
        }

        if (TryParsePointSelectionEntityId(targetKey, out var pointEntityId)
            && FindEntity(pointEntityId) is LineEntity)
        {
            lineEntityId = pointEntityId;
            return true;
        }

        var selectedLineIds = _selectedEntityIds
            .Where(selectionKey => FindEntity(selectionKey) is LineEntity)
            .Distinct(StringComparer.Ordinal)
            .ToArray();
        if (selectedLineIds.Length == 1)
        {
            lineEntityId = selectedLineIds[0];
            return true;
        }

        lineEntityId = string.Empty;
        return false;
    }

    private bool TryGetEntityIdForOperationTarget(string targetKey, out string entityId)
    {
        if (FindEntity(targetKey) is not null)
        {
            entityId = targetKey;
            return true;
        }

        if (TryParsePointSelectionEntityId(targetKey, out var pointEntityId)
            && FindEntity(pointEntityId) is not null)
        {
            entityId = pointEntityId;
            return true;
        }

        if (TryParseSegmentSelectionKey(targetKey, out var segmentEntityId, out _)
            && FindEntity(segmentEntityId) is not null)
        {
            entityId = segmentEntityId;
            return true;
        }

        entityId = string.Empty;
        return false;
    }

    private void MoveSelectedPointToOrigin()
    {
        if (!SelectionPointResolver.TryGetPointToOriginReference(_document, _selectedEntityIds, out var point))
        {
            _status = "Select one point, circle, or arc before moving a point to origin.";
            return;
        }

        ApplyDirectGeometryChange(
            DrawingPrepService.MovePointToOrigin(_document, point),
            "Moved selected reference point to global origin.");
    }

    private void AlignSelectedVectorToX() => AlignSelectedVector(AxisDirection.X);

    private void AlignSelectedVectorToY() => AlignSelectedVector(AxisDirection.Y);

    private void ToggleOriginAxes()
    {
        _showOriginAxes = !_showOriginAxes;
        _status = _showOriginAxes
            ? "Origin axes enabled."
            : "Origin axes hidden.";
    }

    private void ToggleShowAllConstraints()
    {
        _showAllConstraints = !_showAllConstraints;
        _status = _showAllConstraints
            ? "Constraint glyphs shown. Drag glyph groups to reposition them."
            : "Constraint glyphs hidden until referenced geometry is hovered.";
    }

    private void AlignSelectedVector(AxisDirection axis)
    {
        if (!SelectionVectorResolver.TryGetAlignmentVector(_document, _selectedEntityIds, _activeSelectionKey, out var vectorStart, out var vectorEnd))
        {
            _status = "Select one line or segment, or exactly two points, before aligning a vector.";
            return;
        }

        var before = _document;
        var after = DrawingPrepService.AlignVectorToAxis(_document, vectorStart, vectorEnd, axis);
        if (ReferenceEquals(before, after))
        {
            _status = "Selected vector has no usable length.";
            return;
        }

        ApplyDirectGeometryChange(after, $"Aligned selected vector to global {axis}.");
    }

    private void RotateDocumentAboutBoundsCenter(double degrees, string status)
    {
        ApplyDirectGeometryChange(
            DrawingPrepService.RotateAboutBoundsCenter(_document, degrees),
            status);
    }

    private SketchSolveResult SolveSketchChange(
        DrawingDocument document,
        IEnumerable<SketchConstraint> constraints,
        IEnumerable<SketchDimension> dimensions) =>
        SketchSolver.Solve(new SketchSolveRequest(document, constraints, dimensions));

    private bool SolveSucceeded(SketchSolveResult result) => result.Status == SketchSolveStatus.Solved
        || IsPlaneGcsEnabled && result.Status == SketchSolveStatus.UnderConstrained;

    private void ReportSolveFailure(SketchSolveResult result) => ReportSolveFailure(
        $"{(result.Diagnostics.Count > 0 ? string.Join(" ", result.Diagnostics) : SketchSolveDiagnostics.DescribeFailure(result.AffectedDiagnostics))} Geometry unchanged.");

    private void ReportSolveFailure(string reason)
    {
        _status = reason;
        _solveFailureStatus = reason;
        _ = InvokeAsync(StateHasChanged);
    }

    private bool CanEditPlaneGcsDependencies(DrawingDocument document)
    {
        if (!IsPlaneGcsEnabled || DrawingPatternService.TryValidate(document, out _)) return true;
        ReportSolveFailure("Pattern geometry or ownership is invalid. Geometry unchanged.");
        return false;
    }

    private bool ApplyDirectGeometryChange(DrawingDocument candidate, string status, bool topologyChange = false)
    {
        if (!IsPlaneGcsEnabled) return ApplyDocumentChange(candidate, status);
        var accepted = CommitDocumentChange(candidate, status, patternCommand: false,
            validateDirectGeometry: true, topologyChange: topologyChange);
        if (accepted) RestoreHistoryFeedback(status);
        return accepted;
    }

    private bool TrySolvePlaneGcsGeneratedGeometry(DrawingDocument candidate, out DrawingDocument solved)
    {
        solved = candidate;
        if (!IsPlaneGcsEnabled) return true;
        // Generation provides an initial shape; only PlaneGCS may satisfy its dependencies.
        var result = SketchSolver.Solve(new SketchSolveRequest(candidate,
            Array.Empty<SketchConstraint>(), Array.Empty<SketchDimension>()));
        if (!SolveSucceeded(result))
        {
            ReportSolveFailure(result);
            return false;
        }
        solved = result.Document;
        return true;
    }

    private void ApplySketchSolveResult(SketchSolveResult result, string successStatus)
    {
        if (!SolveSucceeded(result))
        {
            // The solver can return a diagnostic proposal, not an edit to the user's document.
            var reason = IsPlaneGcsEnabled && result.Diagnostics.Count > 0
                ? string.Join(" ", result.Diagnostics)
                : SketchSolveDiagnostics.DescribeFailure(result.AffectedDiagnostics, retained: false);
            _status = _solveFailureStatus = $"Edit refused. Geometry unchanged. {reason}";
            return;
        }

        ApplyDocumentChange(result.Document, successStatus);
    }

    private bool ApplyDocumentChange(DrawingDocument nextDocument, string status) => ApplyDocumentChangeCore(nextDocument, status, false);

    private bool ApplyDocumentChangeCore(DrawingDocument nextDocument, string status, bool patternCommand)
    {
        if (!CanEditPlaneGcsDependencies(_document) || !CanEditPlaneGcsDependencies(nextDocument)) return false;
        if (patternCommand && !TrySolvePlaneGcsGeneratedGeometry(nextDocument, out nextDocument)) return false;
        return CommitDocumentChange(nextDocument, status, patternCommand);
    }

    private bool CommitDocumentChange(DrawingDocument nextDocument, string status, bool patternCommand,
        bool validateDirectGeometry = false, bool topologyChange = false)
    {
        // Presentation-only edits retain native evidence. Its semantic signature
        // prevents it from being treated as current after geometry/intent changes.
        if (IsPlaneGcsEnabled) nextDocument = PlaneGcsDiagnostics.CarryEvidence(_document, nextDocument);
        if (IsPlaneGcsEnabled && !DrawingPatternService.TryValidate(nextDocument, out var validationReason))
        {
            ReportSolveFailure($"PlaneGCS pattern validation failed: {validationReason} Geometry unchanged.");
            return false;
        }
        if (!IsPlaneGcsEnabled && !patternCommand && !DrawingPatternService.TryReconcile(_document, nextDocument, out nextDocument, out var patternReason))
        {
            _status = patternReason;
            return false;
        }
        nextDocument = SketchDimensionModeService.RefreshMeasurements(nextDocument);
        if (!DrawingLayerService.PreservesProtectedGeometry(_document, nextDocument))
        {
            _status = "A hidden or locked layer would change. Geometry unchanged; show and unlock it first.";
            if (IsPlaneGcsEnabled) _solveFailureStatus = _status;
            return false;
        }
        try { nextDocument = DrawingLayerService.AssignNewEntities(_document, nextDocument); }
        catch (ArgumentException ex)
        {
            _status = ex.Message;
            if (IsPlaneGcsEnabled) _solveFailureStatus = _status;
            return false;
        }
        if (validateDirectGeometry
            && !SketchDirectEditValidationService.TryValidate(_document, nextDocument, out var directReason, topologyChange))
        {
            ReportSolveFailure(directReason);
            return false;
        }
        if (ReferenceEquals(_document, nextDocument))
        {
            _solveFailureStatus = null;
            _status = status;
            return true;
        }

        if (_document.Metadata.Mode == DrawingDocumentMode.ReferenceOnly)
        {
            _status = "Reference-only document cannot be edited.";
            if (IsPlaneGcsEnabled) _solveFailureStatus = _status;
            _ = InvokeAsync(StateHasChanged);
            return false;
        }

        _undoStack.Push(_document);
        _redoStack.Clear();
        if (!patternCommand && PatternEditing)
        {
            ClearPatternEditor();
            _activeTool = null;
        }
        _document = nextDocument;
        MarkManualOverride();
        _solveFailureStatus = null;
        _status = status;
        return true;
    }

    private void MarkManualOverride()
    {
        if (IsSyncLaunch && _lastAutoNormalization is not null)
        {
            _manualOverride = true;
        }
    }

    private void ClearHistory()
    {
        _pendingPatternCenterPick = null;
        ClearPatternEditor();
        _hiddenPatternControls.Clear();
        _shownPatternControlsId = null;
        _solveFailureStatus = null;
        _undoStack.Clear();
        _redoStack.Clear();
    }

    private void MarkDocumentSaved(DrawingDocument document, GrainDirection grain, double? angle)
    {
        _savedDocument = document;
        _savedGrainDirection = grain;
        _savedGrainAngleDegrees = angle;
    }

    private void DetachSyncDocument()
    {
        _clearSyncLaunchUrl |= IsSyncLaunch;
        _syncLaunchOptions = SyncEditLaunchOptions.Empty;
        _syncLaunchLoadAttempted = true;
        MenuCommandService.SetSyncDocument(false);
    }

    private async Task<bool> ConfirmDocumentReplacementAsync()
    {
        if (_isSyncSaveInFlight || _isConfirmingReplacement)
        {
            _status = "Finish the current save or confirmation before replacing this drawing.";
            return false;
        }

        if (!HasUnsavedChanges && !IsSyncLaunch) return true;
        _isConfirmingReplacement = true;
        try
        {
            var message = HasUnsavedChanges
                ? "Discard unsaved changes and replace this drawing?"
                : "Replace this Sync drawing?";
            if (IsSyncLaunch) message += " The new drawing will not be linked to the current Sync artifact.";
            return await JsRuntime.InvokeAsync<bool>("confirm", message);
        }
        finally
        {
            _isConfirmingReplacement = false;
        }
    }

    private async Task ConfirmNavigationAsync(LocationChangingContext context)
    {
        if (_isSyncSaveInFlight || (HasUnsavedChanges
            && !await JsRuntime.InvokeAsync<bool>("confirm", "Leave without saving this drawing?")))
        {
            context.PreventNavigation();
        }
    }

    private void SetGrainDirection(GrainDirection grainDirection)
    {
        _grainDirection = grainDirection;
        _grainAngleDegrees = grainDirection switch
        {
            GrainDirection.GlobalX => 0,
            GrainDirection.GlobalY => 90,
            _ => null
        };
        _status = grainDirection switch
        {
            GrainDirection.GlobalX => "Grain annotation set to global X on the GRAIN layer.",
            GrainDirection.GlobalY => "Grain annotation set to global Y on the GRAIN layer.",
            _ => "Grain annotation cleared."
        };
    }

    private void SetGrainFromSelectedVector()
    {
        if (!SelectionVectorResolver.TryGetAlignmentVector(_document, _selectedEntityIds, _activeSelectionKey, out var vectorStart, out var vectorEnd))
        {
            _status = "Select one line or segment, or exactly two points, before marking grain along a vector.";
            return;
        }

        var dx = vectorEnd.X - vectorStart.X;
        var dy = vectorEnd.Y - vectorStart.Y;
        if (Math.Sqrt(dx * dx + dy * dy) <= 0.000001)
        {
            _status = "Selected vector has no usable length.";
            return;
        }

        var angleDegrees = NormalizeDxfAngleDegrees(Math.Atan2(dy, dx) * 180.0 / Math.PI);
        _grainAngleDegrees = angleDegrees;
        _grainDirection = ClassifyGrainDirection(angleDegrees);
        _status = $"Grain annotation set to selected vector ({FormatNumber(angleDegrees)} deg) on the GRAIN layer.";
    }

    private void GenerateDxfExport()
    {
        _status = "DXF preview export was removed. Use Download DXF to download the normalized DXF.";
    }

    private async Task DownloadDxfAsync()
    {
        await DownloadDxfFilesAsync();
    }

    private async Task SaveBackToSyncAsync()
    {
        if (!_syncLaunchOptions.IsCallbackConfigured)
        {
            _status = "Send to Sync is unavailable for this launch.";
            return;
        }

        await SaveToSyncCallbackAsync();
    }

    private async Task DownloadDxfFilesAsync()
    {
        var savedDocument = _document;
        var savedGrain = _grainDirection;
        var savedAngle = _grainAngleDegrees;
        string exportText;
        try
        {
            exportText = DxfDocumentWriter.Write(_document, CreateDownloadWriteOptions());
        }
        catch (Exception ex) when (ex is FormatException or ArgumentException)
        {
            _status = $"Could not download drawing: {ex.Message}";
            return;
        }
        if (Encoding.UTF8.GetByteCount(exportText) > MaxDxfFileSize)
        {
            _status = "Download exceeds the 25 MB reopen limit. No file was downloaded.";
            return;
        }
        var downloadName = DxfDownloadFileName.FromSourceName(_fileName);
        _downloadModule ??= await JsRuntime.InvokeAsync<IJSObjectReference>("import", DownloadModulePath);
        await _downloadModule.InvokeVoidAsync(
            "downloadTextFile",
            downloadName,
            exportText,
            "application/dxf;charset=utf-8");
        if (!IsSyncLaunch) MarkDocumentSaved(savedDocument, savedGrain, savedAngle);
        _status = IsSyncLaunch ? $"Downloaded {downloadName}; Sync has not been updated." : $"Downloaded {downloadName}.";
    }

    private async Task SaveToSyncCallbackAsync()
    {
        if (_isSyncSaveInFlight)
        {
            return;
        }

        if (!_syncLaunchOptions.IsCallbackConfigured)
        {
            _status = "Send to Sync requires syncBaseUrl, artifactId, jobId, and editToken.";
            return;
        }

        if (!HasDocument)
        {
            _status = "Open a DXF before sending to Sync.";
            return;
        }

        _isSyncSaveInFlight = true;
        _status = "Sending normalized DXF to Sync.";
        await InvokeAsync(StateHasChanged);

        var shouldCloseAfterSuccessfulSave = false;

        try
        {
            _duplicateCleanupStatus = null;
            var savedDocument = _document;
            var savedGrain = _grainDirection;
            var savedAngle = _grainAngleDegrees;
            var exportDocument = ManufacturingUnits.AssumeInches(_document);
            var exportText = DxfDocumentWriter.Write(exportDocument, CreateDxfWriteOptions());
            var normalizedName = DxfDownloadFileName.FromSourceName(_fileName);
            var bounds = _document.GetBounds();
            var normalization = _lastAutoNormalization;
            var manualOverride = _manualOverride;
            var cutLength = CutPathLengthService.Calculate(_document);
            var contours = ClosedContourService.Calculate(_document);
            var package = new SyncSavePackage(
                _syncLaunchOptions.ArtifactId!,
                _syncLaunchOptions.JobId!,
                _syncLaunchOptions.EditToken!,
                normalizedName,
                exportText,
                bounds.Width,
                bounds.Height,
                normalization?.RotationDegrees ?? 0,
                normalization?.OriginShiftX ?? CleanNearZero(-bounds.MinX),
                normalization?.OriginShiftY ?? CleanNearZero(-bounds.MinY),
                ToSyncGrainDirection(_grainDirection),
                manualOverride,
                cutLength.CutLengthInches,
                cutLength.CutLengthReviewReason,
                exportDocument.Metadata.Units,
                contours.ClosedContourCount,
                contours.ContourReviewReason);

            await SyncCallbackClient.PostSaveAsync(_syncLaunchOptions, package);
            MarkDocumentSaved(savedDocument, savedGrain, savedAngle);
            _status = HasUnsavedChanges
                ? $"Sent normalized DXF to Sync job {_syncLaunchOptions.JobId}; newer edits remain unsaved."
                : $"Sent normalized DXF to Sync job {_syncLaunchOptions.JobId}.";
            shouldCloseAfterSuccessfulSave = !HasUnsavedChanges;
        }
        catch (Exception ex) when (ex is HttpRequestException or InvalidOperationException)
        {
            var exportText = DxfDocumentWriter.Write(ManufacturingUnits.AssumeInches(_document), CreateDxfWriteOptions());
            var wroteFallback = await ExportJobFolderFallbackAsync(exportText);
            _status = wroteFallback
                ? $"Sync callback failed: {ex.Message} Wrote normalized.dxf fallback for explicit Sync import."
                : $"Sync callback failed: {ex.Message}";
        }
        finally
        {
            _isSyncSaveInFlight = false;
            await InvokeAsync(StateHasChanged);
        }

        if (shouldCloseAfterSuccessfulSave)
        {
            await TryCloseAfterSuccessfulSyncSaveAsync();
        }
    }

    private async Task TryCloseAfterSuccessfulSyncSaveAsync()
    {
        try
        {
            await Task.Delay(SyncCloseDelayMilliseconds);
            if (HasUnsavedChanges) return;
            _syncWindowModule ??= await JsRuntime.InvokeAsync<IJSObjectReference>("import", SyncWindowModulePath);
            var closed = await _syncWindowModule.InvokeAsync<bool>("closeLaunchedSyncTab");
            if (!closed)
            {
                _status = $"Sent normalized DXF to Sync job {_syncLaunchOptions.JobId}. Close this DXFER tab when done.";
                await InvokeAsync(StateHasChanged);
            }
        }
        catch (Exception ex) when (ex is JSException or JSDisconnectedException)
        {
            _status = $"Sent normalized DXF to Sync job {_syncLaunchOptions.JobId}. Close this DXFER tab when done.";
            await InvokeAsync(StateHasChanged);
        }
    }

    private async Task<bool> ExportJobFolderFallbackAsync(string normalizedDxf)
    {
        if (string.IsNullOrWhiteSpace(_syncLaunchOptions.JobFolder))
        {
            return false;
        }

        Directory.CreateDirectory(_syncLaunchOptions.JobFolder);
        await File.WriteAllTextAsync(Path.Combine(_syncLaunchOptions.JobFolder, "normalized.dxf"), normalizedDxf);
        return true;
    }

    private DxfWriteOptions CreateDxfWriteOptions() =>
        new(CreateGrainAnnotation());

    private DxfWriteOptions CreateDownloadWriteOptions() =>
        CreateDxfWriteOptions() with { IncludeNativeDocument = EnableFullEditing && !IsSyncLaunch };

    private GrainAnnotation? CreateGrainAnnotation()
    {
        if (_grainDirection == GrainDirection.None && _grainAngleDegrees is null)
        {
            return null;
        }

        var angleDegrees = _grainAngleDegrees
            ?? (_grainDirection == GrainDirection.GlobalY ? 90 : 0);
        return new GrainAnnotation(CreateGrainLabel(angleDegrees), angleDegrees);
    }

    private string CreateGrainLabel(double angleDegrees) =>
        _grainDirection switch
        {
            GrainDirection.GlobalX => "GRAIN X",
            GrainDirection.GlobalY => "GRAIN Y",
            _ => $"GRAIN V {FormatNumber(angleDegrees)} DEG"
        };

    private static GrainDirectionOption ToSyncGrainDirection(GrainDirection grainDirection) =>
        grainDirection switch
        {
            GrainDirection.GlobalX => GrainDirectionOption.X,
            GrainDirection.GlobalY => GrainDirectionOption.Y,
            _ => GrainDirectionOption.None
        };

    private static string FormatWarningSummary(IReadOnlyList<DrawingDocumentWarning> warnings)
    {
        if (warnings.Count == 0)
        {
            return string.Empty;
        }

        return $" Warnings: {string.Join("; ", warnings.Select(warning => warning.Message))}";
    }

    private static string ComputeSha256(string content)
    {
        using var sha256 = SHA256.Create();
        var hash = sha256.ComputeHash(Encoding.UTF8.GetBytes(content));
        return string.Concat(hash.Select(part => part.ToString("x2", CultureInfo.InvariantCulture)));
    }

    private void OnHoveredEntityChanged(string? entityId)
    {
        _hoveredEntityId = entityId;
        if (_activeTool == WorkbenchTool.Measure) _ = InvokeAsync(StateHasChanged);
    }

    private void OnSelectionChanged(IReadOnlySet<string> selectedEntityIds)
    {
        if (TryConsumePatternDirectionSelection(selectedEntityIds))
        {
            _ = InvokeAsync(StateHasChanged);
            return;
        }
        _patternDirectionSelectionConsumed = false;
        _selectedEntityIds.Clear();
        foreach (var selectedEntityId in selectedEntityIds)
        {
            _selectedEntityIds.Add(selectedEntityId);
        }
        RetainSelectedPatternControls();

        if (_activeSelectionKey is not null && !_selectedEntityIds.Contains(_activeSelectionKey))
        {
            _activeSelectionKey = null;
        }

        if (_selectedEntityIds.Count > 0
            && TryGetConstraintKind(_activeTool, out var constraintKind)
            && TryApplySketchConstraint(constraintKind, keepModal: true))
        {
            return;
        }

        if (IsCornerModifyToolActive) RefreshCornerPreview();

        _ = InvokeAsync(StateHasChanged);
    }

    private void OnActiveSelectionChanged(string? activeSelectionKey)
    {
        if (_patternDirectionSelectionConsumed)
        {
            _patternDirectionSelectionConsumed = false;
            return;
        }
        _activeSelectionKey = activeSelectionKey is not null && _selectedEntityIds.Contains(activeSelectionKey)
            ? activeSelectionKey
            : null;
        _ = InvokeAsync(StateHasChanged);
    }

    private void ResetSelection()
    {
        _selectedEntityIds.Clear();
        _hoveredEntityId = null;
        _activeSelectionKey = null;
        _selectionResetToken++;
    }

    private bool TryGetSelectionMeasurement(out MeasurementResult measurement)
    {
        if (TryGetTwoSelectedPoints(out var firstPoint, out var secondPoint))
        {
            measurement = MeasurementService.Measure(firstPoint, secondPoint);
            return true;
        }

        if (TryGetSelectedSegment(out var segmentStart, out var segmentEnd))
        {
            measurement = MeasurementService.Measure(segmentStart, segmentEnd);
            return true;
        }

        var wholeEntityIds = GetWholeEntityIdsForOperations().ToArray();
        if (wholeEntityIds.Length == 0)
        {
            measurement = default;
            return false;
        }

        return DrawingPrepService.TryGetMeasurement(_document, wholeEntityIds, out measurement);
    }

    private MeasurementSpan? ViewportMeasurement
    {
        get
        {
            if (_activeTool != WorkbenchTool.Measure) return null;
            var keys = _selectedEntityIds.ToList();
            if (keys.Count == 1 && _hoveredEntityId is { } hovered && !keys.Contains(hovered)) keys.Add(hovered);
            if (keys.Count == 2)
            {
                var first = ResolveMeasurementEntity(keys[0]);
                var second = ResolveMeasurementEntity(keys[1]);
                if (first is not null && second is not null
                    && MeasurementService.TryGetShortestSpan(first, second, out var span)) return span;
            }
            if (keys.Count == 1 && ResolveMeasurementEntity(keys[0]) is LineEntity line)
                return new MeasurementSpan(line.Start, line.End);
            return null;
        }
    }

    private DrawingEntity? ResolveMeasurementEntity(string key)
    {
        if (TryGetPointFromSelectionKey(key, out var point)) return new PointEntity(EntityId.Create("measurement-point"), point);
        if (TryParseSegmentSelectionKey(key, out var id, out var index))
        {
            IReadOnlyList<Point2>? points = FindEntity(id) switch
            {
                PolylineEntity polyline => polyline.Vertices,
                PolygonEntity polygon => EnsureClosedPath(polygon.GetVertices()),
                _ => null
            };
            if (points is not null && index >= 0 && index + 1 < points.Count)
                return new LineEntity(EntityId.Create("measurement-segment"), points[index], points[index + 1]);
        }
        return FindEntity(key);
    }

    private IReadOnlyList<LiveReadoutItem> BuildLiveMeasurementReadouts()
    {
        if (IsCornerModifyToolActive)
        {
            return new[]
            {
                new LiveReadoutItem("State", CornerPreviewState),
                new LiveReadoutItem("Selection", _selectedEntityIds.Count == 1 ? ActiveSelectionText
                    : _selectedEntityIds.Count == 0 ? "none" : $"{_selectedEntityIds.Count} elements")
            };
        }

        var items = new List<LiveReadoutItem>
        {
            new("Sel", _selectedEntityIds.Count == 0 ? "none" : _selectedEntityIds.Count.ToString(CultureInfo.InvariantCulture)),
            new("Active", ActiveSelectionText),
            new("Affects", "Drawing"),
            new("Construction", _constructionMode ? "on" : "off")
        };

        if (_activeTool is { } activeTool)
        {
            items.Add(new LiveReadoutItem("Tool", ActiveToolLabel));
        }

        if (ViewportMeasurement is { } span)
        {
            AddPointDeltaReadouts(items, span.Start, span.End);
            if (span.Approximate) items.Add(new LiveReadoutItem("Accuracy", "Approximate"));
            return items;
        }

        if (TryGetTwoSelectedPoints(out var firstPoint, out var secondPoint))
        {
            AddPointDeltaReadouts(items, firstPoint, secondPoint);
            return items;
        }

        var vectors = GetSelectedVectors().ToArray();
        if (vectors.Length == 2)
        {
            items.Add(new LiveReadoutItem("Angle", $"{FormatNumber(GetUnsignedAngleBetween(vectors[0], vectors[1]))} deg"));
            return items;
        }

        var entities = GetSelectedWholeEntities().ToArray();
        if (entities.Length == 1)
        {
            AddEntityReadouts(items, entities[0]);
            return items;
        }

        if (vectors.Length == 1)
        {
            AddVectorReadouts(items, vectors[0], "Length");
            return items;
        }

        if (entities.Length > 1)
        {
            var bounds = Bounds2.FromPoints(entities.SelectMany(GetEntityReadoutPoints));
            items.Add(new LiveReadoutItem("Bounds", FormatSize(bounds.Width, bounds.Height)));
            items.Add(new LiveReadoutItem("Entities", entities.Length.ToString(CultureInfo.InvariantCulture)));
            return items;
        }

        items.Add(new LiveReadoutItem("Bounds", FormatSize(Bounds.Width, Bounds.Height)));
        return items;
    }

    private void AddEntityReadouts(ICollection<LiveReadoutItem> items, DrawingEntity entity)
    {
        switch (entity)
        {
            case LineEntity line:
                AddVectorReadouts(items, new ReadoutVector(line.Start, line.End), "Length");
                break;
            case CircleEntity circle:
                items.Add(new LiveReadoutItem("Radius", FormatNumber(circle.Radius)));
                items.Add(new LiveReadoutItem("Diameter", FormatNumber(circle.Radius * 2)));
                items.Add(new LiveReadoutItem("Area", FormatNumber(Math.PI * circle.Radius * circle.Radius)));
                break;
            case ArcEntity arc:
                var sweep = GetArcSweepDegrees(arc);
                items.Add(new LiveReadoutItem("Radius", FormatNumber(arc.Radius)));
                items.Add(new LiveReadoutItem("Sweep", $"{FormatNumber(sweep)} deg"));
                items.Add(new LiveReadoutItem("Arc Len", FormatNumber(arc.Radius * sweep * Math.PI / 180.0)));
                break;
            case PointEntity point:
                items.Add(new LiveReadoutItem("X", FormatNumber(point.Location.X)));
                items.Add(new LiveReadoutItem("Y", FormatNumber(point.Location.Y)));
                break;
            case PolylineEntity polyline:
                AddPolylineReadouts(items, polyline.Vertices);
                break;
            case PolygonEntity polygon:
                items.Add(new LiveReadoutItem("Sides", polygon.NormalizedSideCount.ToString(CultureInfo.InvariantCulture)));
                items.Add(new LiveReadoutItem(polygon.Circumscribed ? "Apothem" : "Radius", FormatNumber(polygon.Radius)));
                AddClosedPathReadouts(items, polygon.GetVertices());
                break;
            case SplineEntity spline:
                var samples = spline.GetSamplePoints();
                items.Add(new LiveReadoutItem("Spline Len", FormatNumber(GetPathLength(samples))));
                items.Add(new LiveReadoutItem("Ctrl", spline.ControlPoints.Count.ToString(CultureInfo.InvariantCulture)));
                break;
        }
    }

    private void AddPolylineReadouts(ICollection<LiveReadoutItem> items, IReadOnlyList<Point2> vertices)
    {
        var pathLength = GetPathLength(vertices);
        if (IsClosedPath(vertices))
        {
            AddClosedPathReadouts(items, vertices);
            return;
        }

        items.Add(new LiveReadoutItem("Path Len", FormatNumber(pathLength)));
        items.Add(new LiveReadoutItem("Segments", Math.Max(0, vertices.Count - 1).ToString(CultureInfo.InvariantCulture)));
    }

    private static void AddClosedPathReadouts(ICollection<LiveReadoutItem> items, IReadOnlyList<Point2> vertices)
    {
        var closedVertices = EnsureClosedPath(vertices);
        items.Add(new LiveReadoutItem("Perimeter", FormatNumber(GetPathLength(closedVertices))));
        items.Add(new LiveReadoutItem("Area", FormatNumber(Math.Abs(GetSignedArea(closedVertices)))));
    }

    private static void AddPointDeltaReadouts(ICollection<LiveReadoutItem> items, Point2 first, Point2 second)
    {
        var measurement = MeasurementService.Measure(first, second);
        items.Add(new LiveReadoutItem("Delta X", FormatNumber(measurement.DeltaX)));
        items.Add(new LiveReadoutItem("Delta Y", FormatNumber(measurement.DeltaY)));
        items.Add(new LiveReadoutItem("Dist", FormatNumber(measurement.Distance)));
    }

    private static void AddVectorReadouts(ICollection<LiveReadoutItem> items, ReadoutVector vector, string lengthLabel)
    {
        var measurement = MeasurementService.Measure(vector.Start, vector.End);
        items.Add(new LiveReadoutItem(lengthLabel, FormatNumber(measurement.Distance)));
        items.Add(new LiveReadoutItem("Delta X", FormatNumber(measurement.DeltaX)));
        items.Add(new LiveReadoutItem("Delta Y", FormatNumber(measurement.DeltaY)));
        items.Add(new LiveReadoutItem("Angle", $"{FormatNumber(GetVectorAngleDegrees(vector))} deg"));
    }

    private IEnumerable<ReadoutVector> GetSelectedVectors()
    {
        foreach (var selectionKey in _selectedEntityIds)
        {
            if (TryParseSegmentSelectionKey(selectionKey, out var entityId, out var segmentIndex)
                && FindEntity(entityId) is PolylineEntity polyline
                && segmentIndex >= 0
                && segmentIndex < polyline.Vertices.Count - 1)
            {
                yield return new ReadoutVector(polyline.Vertices[segmentIndex], polyline.Vertices[segmentIndex + 1]);
                continue;
            }

            if (FindEntity(selectionKey) is LineEntity line)
            {
                yield return new ReadoutVector(line.Start, line.End);
            }
        }
    }

    private IEnumerable<DrawingEntity> GetSelectedWholeEntities() =>
        _selectedEntityIds
            .Where(selectionKey =>
                !selectionKey.Contains(PointKeySeparator, StringComparison.Ordinal)
                && !selectionKey.Contains(SegmentKeySeparator, StringComparison.Ordinal))
            .Select(FindEntity)
            .OfType<DrawingEntity>();

    private static IEnumerable<Point2> GetEntityReadoutPoints(DrawingEntity entity) =>
        entity switch
        {
            LineEntity line => new[] { line.Start, line.End },
            CircleEntity circle => new[]
            {
                new Point2(circle.Center.X - circle.Radius, circle.Center.Y - circle.Radius),
                new Point2(circle.Center.X + circle.Radius, circle.Center.Y + circle.Radius)
            },
            ArcEntity arc => arc.GetSamplePoints(32),
            PolygonEntity polygon => polygon.GetVertices(),
            PointEntity point => new[] { point.Location },
            PolylineEntity polyline => polyline.Vertices,
            SplineEntity spline => spline.GetSamplePoints(),
            _ => Array.Empty<Point2>()
        };

    private static double GetPathLength(IReadOnlyList<Point2> points)
    {
        var length = 0d;
        for (var index = 1; index < points.Count; index++)
        {
            length += MeasurementService.Measure(points[index - 1], points[index]).Distance;
        }

        return length;
    }

    private static bool IsClosedPath(IReadOnlyList<Point2> points) =>
        points.Count > 2
        && MeasurementService.Measure(points[0], points[^1]).Distance <= 0.000001;

    private static IReadOnlyList<Point2> EnsureClosedPath(IReadOnlyList<Point2> points)
    {
        if (points.Count == 0 || IsClosedPath(points))
        {
            return points;
        }

        return points.Concat(new[] { points[0] }).ToArray();
    }

    private static double GetSignedArea(IReadOnlyList<Point2> points)
    {
        var area = 0d;
        for (var index = 1; index < points.Count; index++)
        {
            area += points[index - 1].X * points[index].Y - points[index].X * points[index - 1].Y;
        }

        return area / 2.0;
    }

    private static double GetArcSweepDegrees(ArcEntity arc)
    {
        var sweep = arc.EndAngleDegrees - arc.StartAngleDegrees;
        while (sweep < 0)
        {
            sweep += 360.0;
        }

        return sweep;
    }

    private static double GetUnsignedAngleBetween(ReadoutVector first, ReadoutVector second)
    {
        var firstAngle = GetVectorAngleDegrees(first);
        var secondAngle = GetVectorAngleDegrees(second);
        var delta = Math.Abs(NormalizeSignedDegrees(secondAngle - firstAngle));
        return delta > 180 ? 360 - delta : delta;
    }

    private static double GetVectorAngleDegrees(ReadoutVector vector) =>
        Math.Atan2(vector.End.Y - vector.Start.Y, vector.End.X - vector.Start.X) * 180.0 / Math.PI;

    private static double NormalizeSignedDegrees(double angle)
    {
        var normalized = angle % 360.0;
        if (normalized > 180.0)
        {
            normalized -= 360.0;
        }
        else if (normalized <= -180.0)
        {
            normalized += 360.0;
        }

        return normalized;
    }

    private bool TryGetTwoSelectedPoints(out Point2 first, out Point2 second)
    {
        Point2? firstPoint = null;
        Point2? secondPoint = null;

        foreach (var selectionKey in _selectedEntityIds)
        {
            if (!TryGetPointFromSelectionKey(selectionKey, out var point))
            {
                continue;
            }

            if (firstPoint is null)
            {
                firstPoint = point;
                continue;
            }

            secondPoint = point;
            break;
        }

        if (firstPoint is { } firstValue && secondPoint is { } secondValue)
        {
            first = firstValue;
            second = secondValue;
            return true;
        }

        first = default;
        second = default;
        return false;
    }

    private bool TryGetSelectedSegment(out Point2 start, out Point2 end)
    {
        foreach (var selectionKey in _selectedEntityIds)
        {
            if (!TryParseSegmentSelectionKey(selectionKey, out var entityId, out var segmentIndex))
            {
                continue;
            }

            if (FindEntity(entityId) is PolylineEntity polyline
                && segmentIndex >= 0
                && segmentIndex < polyline.Vertices.Count - 1)
            {
                start = polyline.Vertices[segmentIndex];
                end = polyline.Vertices[segmentIndex + 1];
                return true;
            }
        }

        start = default;
        end = default;
        return false;
    }

    private bool TryGetPointFromSelectionKey(string selectionKey, out Point2 point)
    {
        var separatorIndex = selectionKey.IndexOf(PointKeySeparator, StringComparison.Ordinal);
        if (separatorIndex < 0)
        {
            point = default;
            return false;
        }

        var tail = selectionKey[(separatorIndex + PointKeySeparator.Length)..];
        var parts = tail.Split('|', StringSplitOptions.RemoveEmptyEntries);
        if (parts.Length < 3
            || !double.TryParse(parts[^2], NumberStyles.Float, CultureInfo.InvariantCulture, out var x)
            || !double.TryParse(parts[^1], NumberStyles.Float, CultureInfo.InvariantCulture, out var y))
        {
            point = default;
            return false;
        }

        point = new Point2(x, y);
        return true;
    }

    private bool TryParseSegmentSelectionKey(string selectionKey, out string entityId, out int segmentIndex)
    {
        var separatorIndex = selectionKey.IndexOf(SegmentKeySeparator, StringComparison.Ordinal);
        if (separatorIndex < 0)
        {
            entityId = string.Empty;
            segmentIndex = default;
            return false;
        }

        entityId = selectionKey[..separatorIndex];
        return int.TryParse(
            selectionKey[(separatorIndex + SegmentKeySeparator.Length)..],
            NumberStyles.Integer,
            CultureInfo.InvariantCulture,
            out segmentIndex);
    }

    private static bool TryParsePointSelectionEntityId(string selectionKey, out string entityId)
    {
        var separatorIndex = selectionKey.IndexOf(PointKeySeparator, StringComparison.Ordinal);
        if (separatorIndex < 0)
        {
            entityId = string.Empty;
            return false;
        }

        entityId = selectionKey[..separatorIndex];
        return !string.IsNullOrWhiteSpace(entityId);
    }

    private IEnumerable<string> GetWholeEntityIdsForOperations() =>
        _selectedEntityIds
            .Where(selectionKey =>
                !selectionKey.Contains(PointKeySeparator, StringComparison.Ordinal)
                && !selectionKey.Contains(SegmentKeySeparator, StringComparison.Ordinal))
            .Distinct(StringComparer.Ordinal);

    private DrawingEntity? FindEntity(string entityId) =>
        _document.Entities.FirstOrDefault(entity =>
            StringComparer.Ordinal.Equals(entity.Id.Value, entityId));

    private static string FormatSelectionKey(string? selectionKey)
    {
        if (string.IsNullOrWhiteSpace(selectionKey))
        {
            return "none";
        }

        var pointIndex = selectionKey.IndexOf(PointKeySeparator, StringComparison.Ordinal);
        if (pointIndex >= 0)
        {
            var entityId = selectionKey[..pointIndex];
            var tail = selectionKey[(pointIndex + PointKeySeparator.Length)..];
            var parts = tail.Split('|', StringSplitOptions.RemoveEmptyEntries);
            var label = parts.Length >= 3 ? string.Join(" ", parts[..^2]) : "point";
            return $"{entityId} {label}";
        }

        var segmentIndex = selectionKey.IndexOf(SegmentKeySeparator, StringComparison.Ordinal);
        if (segmentIndex >= 0)
        {
            return $"{selectionKey[..segmentIndex]} segment {selectionKey[(segmentIndex + SegmentKeySeparator.Length)..]}";
        }

        return selectionKey;
    }

    private static string FormatRange(double min, double max) => $"{FormatNumber(min)} to {FormatNumber(max)}";

    private static string FormatSize(double width, double height) => $"{FormatNumber(width)} x {FormatNumber(height)}";

    private static string FormatNumber(double value) => Round(value).ToString("0.###", CultureInfo.InvariantCulture);

    private static double Round(double value) => Math.Round(value, 4);

    private static double CleanNearZero(double value) => Math.Abs(value) <= 0.000000001 ? 0 : value;

    private static double NormalizeDxfAngleDegrees(double degrees)
    {
        var normalized = degrees % 360.0;
        if (normalized < 0)
        {
            normalized += 360.0;
        }

        return Math.Abs(normalized - 360.0) <= 0.000001
            ? 0
            : CleanNearZero(normalized);
    }

    private static GrainDirection ClassifyGrainDirection(double angleDegrees)
    {
        var halfTurnAngle = NormalizeDxfAngleDegrees(angleDegrees) % 180.0;
        if (Math.Abs(halfTurnAngle) <= 0.000001 || Math.Abs(halfTurnAngle - 180.0) <= 0.000001)
        {
            return GrainDirection.GlobalX;
        }

        return Math.Abs(halfTurnAngle - 90.0) <= 0.000001
            ? GrainDirection.GlobalY
            : GrainDirection.None;
    }

    private IReadOnlyList<DrawingEntity> CreateEntitiesForTool(
        string toolName,
        IReadOnlyList<Point2> points,
        IReadOnlyDictionary<string, double> dimensionValues) =>
        SketchCreationEntityFactory.CreateEntitiesForTool(toolName, points, CreateEntityId, _constructionMode, dimensionValues);

    private static bool TryGetDimensionValue(
        IReadOnlyDictionary<string, double> dimensionValues,
        string key,
        out double value)
    {
        if (dimensionValues.TryGetValue(key, out value) && double.IsFinite(value))
        {
            return true;
        }

        value = default;
        return false;
    }

    private WorkbenchToolCommand Command(
        WorkbenchCommandId id,
        WorkbenchTool? tool,
        CadIconName icon,
        string label,
        bool disabled = false,
        bool? pressed = null,
        bool isFuture = false,
        string? tooltip = null) =>
        new(
            id,
            tool,
            icon,
            label,
            disabled,
            ResolvePressedState(tool, disabled, pressed),
            isFuture,
            tooltip ?? BuildTooltip(id, label, tool, isFuture),
            ToolHotkeys.GetKey(id));

    private bool? ResolvePressedState(WorkbenchTool? tool, bool disabled, bool? pressed)
    {
        if (pressed.HasValue)
        {
            return pressed;
        }

        if (tool is null || disabled)
        {
            return null;
        }

        return _activeTool == tool;
    }

    private string BuildTooltip(WorkbenchCommandId id, string label, WorkbenchTool? tool, bool isFuture)
    {
        var hotkey = ToolHotkeys.GetKey(id);
        var hotkeyText = hotkey is null ? string.Empty : $" Hotkey: {hotkey}.";

        if (isFuture)
        {
            return $"{label}. Not implemented yet.";
        }

        return tool.HasValue
            ? $"{label}.{hotkeyText} Enters a modal tool; press Esc to return to selection."
            : $"{label}.{hotkeyText}".TrimEnd();
    }

    private static string? BuildCommandClass(WorkbenchToolCommand command)
    {
        var classes = new List<string>();
        if (command.IsFuture)
        {
            classes.Add("dxfer-icon-button-future");
        }

        return classes.Count == 0 ? null : string.Join(" ", classes);
    }

    private void OnToolHotkeysChanged() => _ = InvokeAsync(StateHasChanged);

    [JSInvokable]
    public async Task<bool> OnToolHotkeyPressed(
        string key,
        bool ctrlKey,
        bool altKey,
        bool shiftKey,
        bool metaKey,
        bool isEditableTarget)
    {
        if (_cleanupSource is not null) return false;
        var press = new ToolHotkeyPress(key, ctrlKey, altKey, shiftKey, metaKey, isEditableTarget);
        if (!ToolHotkeys.TryResolve(press, out var commandId))
        {
            return false;
        }

        await InvokeAsync(async () =>
        {
            await InvokeWorkbenchCommand(commandId);
            StateHasChanged();
        });
        return true;
    }

    private EntityId CreateEntityId(string prefix)
    {
        _createdEntitySequence++;
        var id = $"{prefix}-{DateTimeOffset.UtcNow.ToUnixTimeMilliseconds():x}-{_createdEntitySequence:x}";
        var existing = _document.Entities.Select(entity => entity.Id.Value).ToHashSet(StringComparer.Ordinal);
        var suffix = 0;
        var candidate = id;
        while (existing.Contains(candidate))
        {
            suffix++;
            candidate = $"{id}-{suffix}";
        }

        return EntityId.Create(candidate);
    }

    private string CreateDimensionId()
    {
        _createdDimensionSequence++;
        return CreateUniqueSketchId(
            "dim",
            _createdDimensionSequence,
            _document.Dimensions.Select(dimension => dimension.Id));
    }

    private string CreateConstraintId(SketchConstraintKind kind)
    {
        _createdConstraintSequence++;
        return CreateUniqueSketchId(
            kind.ToString().ToLowerInvariant(),
            _createdConstraintSequence,
            _document.Constraints.Select(constraint => constraint.Id));
    }

    private static string CreateUniqueSketchId(string prefix, int sequence, IEnumerable<string> existingIds)
    {
        var stem = $"{prefix}-{DateTimeOffset.UtcNow.ToUnixTimeMilliseconds():x}-{sequence:x}";
        var existing = existingIds.ToHashSet(StringComparer.Ordinal);
        var suffix = 0;
        var candidate = stem;
        while (existing.Contains(candidate))
        {
            suffix++;
            candidate = $"{stem}-{suffix}";
        }

        return candidate;
    }

    private static bool TryGetImplementedSketchTool(WorkbenchCommandId commandId, out WorkbenchTool tool)
    {
        switch (commandId)
        {
            case WorkbenchCommandId.Line:
                tool = WorkbenchTool.Line;
                return true;
            case WorkbenchCommandId.MidpointLine:
                tool = WorkbenchTool.MidpointLine;
                return true;
            case WorkbenchCommandId.TwoPointRectangle:
                tool = WorkbenchTool.TwoPointRectangle;
                return true;
            case WorkbenchCommandId.CenterRectangle:
                tool = WorkbenchTool.CenterRectangle;
                return true;
            case WorkbenchCommandId.AlignedRectangle:
                tool = WorkbenchTool.AlignedRectangle;
                return true;
            case WorkbenchCommandId.CenterCircle:
                tool = WorkbenchTool.CenterCircle;
                return true;
            case WorkbenchCommandId.ThreePointCircle:
                tool = WorkbenchTool.ThreePointCircle;
                return true;
            case WorkbenchCommandId.Ellipse:
                tool = WorkbenchTool.Ellipse;
                return true;
            case WorkbenchCommandId.ThreePointArc:
                tool = WorkbenchTool.ThreePointArc;
                return true;
            case WorkbenchCommandId.TangentArc:
                tool = WorkbenchTool.TangentArc;
                return true;
            case WorkbenchCommandId.CenterPointArc:
                tool = WorkbenchTool.CenterPointArc;
                return true;
            case WorkbenchCommandId.EllipticalArc:
                tool = WorkbenchTool.EllipticalArc;
                return true;
            case WorkbenchCommandId.Conic:
                tool = WorkbenchTool.Conic;
                return true;
            case WorkbenchCommandId.InscribedPolygon:
                tool = WorkbenchTool.InscribedPolygon;
                return true;
            case WorkbenchCommandId.CircumscribedPolygon:
                tool = WorkbenchTool.CircumscribedPolygon;
                return true;
            case WorkbenchCommandId.Spline:
                tool = WorkbenchTool.Spline;
                return true;
            case WorkbenchCommandId.SplineControlPoint:
                tool = WorkbenchTool.SplineControlPoint;
                return true;
            case WorkbenchCommandId.Point:
                tool = WorkbenchTool.Point;
                return true;
            case WorkbenchCommandId.Slot:
                tool = WorkbenchTool.Slot;
                return true;
            default:
                tool = default;
                return false;
        }
    }

    private static bool TryGetImplementedModifyTool(WorkbenchCommandId commandId, out WorkbenchTool tool)
    {
        switch (commandId)
        {
            case WorkbenchCommandId.AddSplinePoint:
                tool = WorkbenchTool.AddSplinePoint;
                return true;
            case WorkbenchCommandId.Offset:
                tool = WorkbenchTool.Offset;
                return true;
            case WorkbenchCommandId.Translate:
                tool = WorkbenchTool.Translate;
                return true;
            case WorkbenchCommandId.Rotate:
                tool = WorkbenchTool.Rotate;
                return true;
            case WorkbenchCommandId.Scale:
                tool = WorkbenchTool.Scale;
                return true;
            case WorkbenchCommandId.Mirror:
                tool = WorkbenchTool.Mirror;
                return true;
            case WorkbenchCommandId.LinearPattern:
                tool = WorkbenchTool.LinearPattern;
                return true;
            case WorkbenchCommandId.CircularPattern:
                tool = WorkbenchTool.CircularPattern;
                return true;
            default:
                tool = default;
                return false;
        }
    }

    private static bool TryGetCornerModifyTool(WorkbenchCommandId commandId, out WorkbenchTool tool)
    {
        switch (commandId)
        {
            case WorkbenchCommandId.Fillet:
                tool = WorkbenchTool.Fillet;
                return true;
            case WorkbenchCommandId.Chamfer:
                tool = WorkbenchTool.Chamfer;
                return true;
            default:
                tool = default;
                return false;
        }
    }

    private static bool TryGetCornerModifyCommand(WorkbenchTool? tool, out WorkbenchCommandId commandId)
    {
        switch (tool)
        {
            case WorkbenchTool.Fillet:
                commandId = WorkbenchCommandId.Fillet;
                return true;
            case WorkbenchTool.Chamfer:
                commandId = WorkbenchCommandId.Chamfer;
                return true;
            default:
                commandId = default;
                return false;
        }
    }

    private static bool TryGetConstraintKind(WorkbenchCommandId commandId, out SketchConstraintKind kind)
    {
        switch (commandId)
        {
            case WorkbenchCommandId.Coincident:
                kind = SketchConstraintKind.Coincident;
                return true;
            case WorkbenchCommandId.Concentric:
                kind = SketchConstraintKind.Concentric;
                return true;
            case WorkbenchCommandId.Parallel:
                kind = SketchConstraintKind.Parallel;
                return true;
            case WorkbenchCommandId.Tangent:
                kind = SketchConstraintKind.Tangent;
                return true;
            case WorkbenchCommandId.Normal:
                kind = SketchConstraintKind.Normal;
                return true;
            case WorkbenchCommandId.Symmetric:
                kind = SketchConstraintKind.Symmetric;
                return true;
            case WorkbenchCommandId.Horizontal:
                kind = SketchConstraintKind.Horizontal;
                return true;
            case WorkbenchCommandId.Vertical:
                kind = SketchConstraintKind.Vertical;
                return true;
            case WorkbenchCommandId.Perpendicular:
                kind = SketchConstraintKind.Perpendicular;
                return true;
            case WorkbenchCommandId.Equal:
                kind = SketchConstraintKind.Equal;
                return true;
            case WorkbenchCommandId.Midpoint:
                kind = SketchConstraintKind.Midpoint;
                return true;
            case WorkbenchCommandId.Fix:
                kind = SketchConstraintKind.Fix;
                return true;
            default:
                kind = default;
                return false;
        }
    }

    private static bool TryGetConstraintKind(WorkbenchTool? tool, out SketchConstraintKind kind)
    {
        if (tool is null)
        {
            kind = default;
            return false;
        }

        switch (tool.Value)
        {
            case WorkbenchTool.Coincident:
                kind = SketchConstraintKind.Coincident;
                return true;
            case WorkbenchTool.Concentric:
                kind = SketchConstraintKind.Concentric;
                return true;
            case WorkbenchTool.Parallel:
                kind = SketchConstraintKind.Parallel;
                return true;
            case WorkbenchTool.Tangent:
                kind = SketchConstraintKind.Tangent;
                return true;
            case WorkbenchTool.Normal:
                kind = SketchConstraintKind.Normal;
                return true;
            case WorkbenchTool.Symmetric:
                kind = SketchConstraintKind.Symmetric;
                return true;
            case WorkbenchTool.Horizontal:
                kind = SketchConstraintKind.Horizontal;
                return true;
            case WorkbenchTool.Vertical:
                kind = SketchConstraintKind.Vertical;
                return true;
            case WorkbenchTool.Perpendicular:
                kind = SketchConstraintKind.Perpendicular;
                return true;
            case WorkbenchTool.Equal:
                kind = SketchConstraintKind.Equal;
                return true;
            case WorkbenchTool.Midpoint:
                kind = SketchConstraintKind.Midpoint;
                return true;
            case WorkbenchTool.Fix:
                kind = SketchConstraintKind.Fix;
                return true;
            default:
                kind = default;
                return false;
        }
    }

    private static bool TryGetConstraintTool(SketchConstraintKind kind, out WorkbenchTool tool)
    {
        switch (kind)
        {
            case SketchConstraintKind.Coincident:
                tool = WorkbenchTool.Coincident;
                return true;
            case SketchConstraintKind.Concentric:
                tool = WorkbenchTool.Concentric;
                return true;
            case SketchConstraintKind.Parallel:
                tool = WorkbenchTool.Parallel;
                return true;
            case SketchConstraintKind.Tangent:
                tool = WorkbenchTool.Tangent;
                return true;
            case SketchConstraintKind.Normal:
                tool = WorkbenchTool.Normal;
                return true;
            case SketchConstraintKind.Symmetric:
                tool = WorkbenchTool.Symmetric;
                return true;
            case SketchConstraintKind.Horizontal:
                tool = WorkbenchTool.Horizontal;
                return true;
            case SketchConstraintKind.Vertical:
                tool = WorkbenchTool.Vertical;
                return true;
            case SketchConstraintKind.Perpendicular:
                tool = WorkbenchTool.Perpendicular;
                return true;
            case SketchConstraintKind.Equal:
                tool = WorkbenchTool.Equal;
                return true;
            case SketchConstraintKind.Midpoint:
                tool = WorkbenchTool.Midpoint;
                return true;
            case SketchConstraintKind.Fix:
                tool = WorkbenchTool.Fix;
                return true;
            default:
                tool = default;
                return false;
        }
    }

    private static string GetToolPrompt(WorkbenchTool tool) => tool switch
    {
        WorkbenchTool.Line => "Pick points. Hover the last vertex to switch to tangent arc.",
        WorkbenchTool.CenterRectangle => "Pick center, then corner.",
        WorkbenchTool.AlignedRectangle => "Pick baseline start, baseline end, then depth.",
        WorkbenchTool.ThreePointCircle => "Pick three points on the circle.",
        WorkbenchTool.Ellipse => "Pick center, major radius, then minor radius.",
        WorkbenchTool.ThreePointArc => "Pick start point, through point, then end point.",
        WorkbenchTool.TangentArc => "Pick start, tangent direction, then endpoint. Returns to Line after one arc.",
        WorkbenchTool.CenterPointArc => "Pick center, start radius point, then end angle point.",
        WorkbenchTool.EllipticalArc => "Pick center, major radius, minor radius, then arc endpoint.",
        WorkbenchTool.Conic => "Pick start, control point, then end point.",
        WorkbenchTool.InscribedPolygon => "Pick center, scroll for sides, then vertex radius.",
        WorkbenchTool.CircumscribedPolygon => "Pick center, scroll for sides, then side apothem.",
        WorkbenchTool.Spline => "Pick fit points; double-click to finish.",
        WorkbenchTool.Bezier => "Pick four Bezier control points.",
        WorkbenchTool.SplineControlPoint => "Click a fit-point spline where the new fit point belongs.",
        WorkbenchTool.Point => "Pick a point on the canvas.",
        WorkbenchTool.Construction => "Click geometry to toggle construction state.",
        WorkbenchTool.Slot => "Select an existing line as the centerline, then set the slot width.",
        WorkbenchTool.PowerTrim => "Click a line, polyline, polygon, circle, arc, ellipse, spline, or point section to trim, or click past a line endpoint to extend.",
        WorkbenchTool.AddSplinePoint => "Click the selected fit-point spline where the new fit point belongs.",
        WorkbenchTool.Offset => "Click the through side or radius point.",
        WorkbenchTool.Fillet => "Select two converging edges, or one vertex with exactly two adjacent edges.",
        WorkbenchTool.Chamfer => "Select two converging edges, or one vertex with exactly two adjacent edges.",
        WorkbenchTool.Translate => "Pick from point, then to point.",
        WorkbenchTool.Rotate => "Pick center, reference point, then target point.",
        WorkbenchTool.Scale => "Pick center, reference radius, then target radius.",
        WorkbenchTool.Mirror => "Pick two points for the mirror axis.",
        WorkbenchTool.LinearPattern or WorkbenchTool.CircularPattern => "Pattern preview.",
        _ => "Pick two points on the canvas."
    };

    private static string ConstraintTooltip(SketchConstraintKind kind) =>
        $"{FormatConstraintKind(kind)}. {GetConstraintPrompt(kind)} Works with preselection or post-selection; Esc cancels.";

    private static string GetConstraintPrompt(SketchConstraintKind kind) => kind switch
    {
        SketchConstraintKind.Coincident => "Select two points, a point and straight edge/circle, or two straight edges.",
        SketchConstraintKind.Concentric => "Select two circles or arcs, or a circle/arc and the origin.",
        SketchConstraintKind.Parallel => "Select two lines or polyline segments.",
        SketchConstraintKind.Tangent => "Select a line/circle/arc plus another circle/arc or line.",
        SketchConstraintKind.Normal => "Select a straight line endpoint and a circle or arc. A line body pick uses the nearest endpoint.",
        SketchConstraintKind.Symmetric => "Select two points or like entities, then a distinct straight axis as the third pick. Polylines require matching topology.",
        SketchConstraintKind.Horizontal => "Select one line or two editable points.",
        SketchConstraintKind.Vertical => "Select one line or two editable points.",
        SketchConstraintKind.Perpendicular => "Select two lines or polyline segments.",
        SketchConstraintKind.Equal => "Select two lines or two circle/arc radii.",
        SketchConstraintKind.Midpoint => "Select a line and a point, or three points with a clear middle point.",
        SketchConstraintKind.Fix => "Select geometry or editable points to fix.",
        _ => "Select eligible references."
    };

    private static string FormatConstraintKind(SketchConstraintKind kind) => kind switch
    {
        SketchConstraintKind.Coincident => "Coincident",
        SketchConstraintKind.PointOnCircle => "Point on circle",
        SketchConstraintKind.Concentric => "Concentric",
        SketchConstraintKind.Parallel => "Parallel",
        SketchConstraintKind.Tangent => "Tangent",
        SketchConstraintKind.Horizontal => "Horizontal",
        SketchConstraintKind.Vertical => "Vertical",
        SketchConstraintKind.Perpendicular => "Perpendicular",
        SketchConstraintKind.Equal => "Equal",
        SketchConstraintKind.Midpoint => "Midpoint",
        SketchConstraintKind.Fix => "Fix",
        _ => kind.ToString()
    };

    private static Point2 ToPoint(CanvasPointDto point) => new(point.X, point.Y);

    private static DrawingDocument CreateBlankDocument() => new(Array.Empty<DrawingEntity>());

    private static string NormalizeToolName(string toolName) =>
        toolName.Replace("-", string.Empty, StringComparison.Ordinal)
            .Replace("_", string.Empty, StringComparison.Ordinal)
            .ToLowerInvariant();

    private static string FormatCommandName(WorkbenchCommandId commandId) => commandId switch
    {
        WorkbenchCommandId.NewBlankDocument => "New File",
        WorkbenchCommandId.MidpointLine => "Midpoint line",
        WorkbenchCommandId.TwoPointRectangle => "Two-point rectangle",
        WorkbenchCommandId.CenterRectangle => "Center rectangle",
        WorkbenchCommandId.AlignedRectangle => "Aligned rectangle",
        WorkbenchCommandId.CenterCircle => "Center circle",
        WorkbenchCommandId.ThreePointCircle => "Three-point circle",
        WorkbenchCommandId.ThreePointArc => "Three-point arc",
        WorkbenchCommandId.TangentArc => "Tangent arc",
        WorkbenchCommandId.CenterPointArc => "Center point arc",
        WorkbenchCommandId.EllipticalArc => "Elliptical arc",
        WorkbenchCommandId.InscribedPolygon => "Inscribed polygon",
        WorkbenchCommandId.CircumscribedPolygon => "Circumscribed polygon",
        WorkbenchCommandId.SplineControlPoint => "Add spline point",
        WorkbenchCommandId.PowerTrim => "Power trim/extend",
        WorkbenchCommandId.DeleteSelection => "Delete selected geometry",
        WorkbenchCommandId.SplitAtPoint => "Split at point",
        WorkbenchCommandId.AddSplinePoint => "Add spline point",
        WorkbenchCommandId.SaveDxf => "Save DXF",
        WorkbenchCommandId.SendToSync => "Save to Sync",
        WorkbenchCommandId.ReturnToSync => "Return to Sync",
        WorkbenchCommandId.LinearPattern => "Rectangular / staggered pattern",
        WorkbenchCommandId.CircularPattern => "Radial pattern",
        WorkbenchCommandId.AutoCleanup => "Auto",
        WorkbenchCommandId.Rotate90Clockwise => "Rotate 90 CW",
        WorkbenchCommandId.Rotate90CounterClockwise => "Rotate 90 CCW",
        WorkbenchCommandId.GrainNone => "Grain none",
        WorkbenchCommandId.GrainX => "Grain X",
        WorkbenchCommandId.GrainY => "Grain Y",
        WorkbenchCommandId.GrainFromVector => "Grain vector",
        WorkbenchCommandId.RemoveDuplicates => "Remove duplicates",
        WorkbenchCommandId.RepairGeometry => "Repair geometry",
        WorkbenchCommandId.ToolHotkeys => "Tool hotkeys",
        _ => commandId.ToString()
    };

    private static string FormatCreatedToolName(string toolName) => NormalizeToolName(toolName) switch
    {
        "midpointline" => "Midpoint line",
        "twopointrectangle" => "Two-point rectangle",
        "centerrectangle" => "Center rectangle",
        "alignedrectangle" => "Aligned rectangle",
        "centercircle" => "Center circle",
        "threepointcircle" => "Three-point circle",
        "ellipse" => "Ellipse",
        "threepointarc" => "Three-point arc",
        "tangentarc" => "Tangent arc",
        "centerpointarc" => "Center point arc",
        "ellipticalarc" => "Elliptical arc",
        "conic" => "Conic",
        "inscribedpolygon" => "Inscribed polygon",
        "circumscribedpolygon" => "Circumscribed polygon",
        "spline" => "Spline",
        "bezier" => "Bezier",
        "splinecontrolpoint" => "Add spline point",
        "point" => "Point",
        "slot" => "Slot",
        "powertrim" => "Power trim/extend",
        "splitatpoint" => "Split at point",
        "addsplinepoint" => "Add spline point",
        "offset" => "Offset",
        "translate" => "Translate",
        "rotate" => "Rotate",
        "scale" => "Scale",
        "mirror" => "Mirror",
        "linearpattern" => "Linear pattern",
        "circularpattern" => "Circular pattern",
        _ => "Line"
    };

    private static string FormatDimensionKind(SketchDimensionKind kind) => kind switch
    {
        SketchDimensionKind.LinearDistance => "linear",
        SketchDimensionKind.HorizontalDistance => "horizontal",
        SketchDimensionKind.VerticalDistance => "vertical",
        SketchDimensionKind.PointToLineDistance => "point-to-line",
        SketchDimensionKind.Radius => "radius",
        SketchDimensionKind.Diameter => "diameter",
        SketchDimensionKind.Angle => "angle",
        SketchDimensionKind.Count => "count",
        _ => kind.ToString()
    };

    private static string FormatDeleteStatus(SelectionDeleteResult result)
    {
        if (result.DeletedGeometryCount == 0 && result.DeletedDimensions == 0 && result.DeletedConstraints > 0)
        {
            return result.DeletedConstraints == 1
                ? "Deleted 1 constraint."
                : $"Deleted {result.DeletedConstraints} constraints.";
        }

        if (result.DeletedGeometryCount == 0 && result.DeletedConstraints == 0 && result.DeletedDimensions > 0)
        {
            return result.DeletedDimensions == 1
                ? "Deleted 1 dimension."
                : $"Deleted {result.DeletedDimensions} dimensions.";
        }

        if (result.DeletedDimensions > 0 || result.DeletedConstraints > 0)
        {
            var sketchItems = new List<string>();
            if (result.DeletedDimensions > 0)
            {
                sketchItems.Add(result.DeletedDimensions == 1 ? "1 dimension" : $"{result.DeletedDimensions} dimensions");
            }

            if (result.DeletedConstraints > 0)
            {
                sketchItems.Add(result.DeletedConstraints == 1 ? "1 constraint" : $"{result.DeletedConstraints} constraints");
            }

            return result.DeletedGeometryCount == 0
                ? $"Deleted {string.Join(" and ", sketchItems)}."
                : $"Deleted {FormatGeometryDeleteSummary(result)} and {string.Join(" and ", sketchItems)}.";
        }

        return FormatGeometryDeleteStatus(result);
    }

    private static string FormatGeometryDeleteStatus(SelectionDeleteResult result)
    {
        if (result.DeletedEntities > 0 && result.DeletedSegments > 0)
        {
            return $"Deleted {result.DeletedEntities} entities and {result.DeletedSegments} polyline segments.";
        }

        if (result.DeletedEntities > 0)
        {
            return result.DeletedEntities == 1
                ? "Deleted 1 entity."
                : $"Deleted {result.DeletedEntities} entities.";
        }

        return result.DeletedSegments == 1
            ? "Deleted 1 polyline segment."
            : $"Deleted {result.DeletedSegments} polyline segments.";
    }

    private static string FormatGeometryDeleteSummary(SelectionDeleteResult result)
    {
        if (result.DeletedEntities > 0 && result.DeletedSegments > 0)
        {
            return $"{result.DeletedEntities} entities, {result.DeletedSegments} polyline segments";
        }

        if (result.DeletedEntities > 0)
        {
            return result.DeletedEntities == 1
                ? "1 entity"
                : $"{result.DeletedEntities} entities";
        }

        return result.DeletedSegments == 1
            ? "1 polyline segment"
            : $"{result.DeletedSegments} polyline segments";
    }

    private sealed record LiveReadoutItem(string Label, string Value);

    private sealed record GeneratedCornerModifyDimension(SketchDimension Dimension, string EqualReferenceKey);

    private sealed record CornerModifyEqualChain(WorkbenchCommandId CommandId, double Value, string ReferenceKey);

    private readonly record struct ReadoutVector(Point2 Start, Point2 End);

    private readonly record struct PendingCircleSplit(string CircleEntityId, Point2 FirstPoint);
}
