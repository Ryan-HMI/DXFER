using System.Globalization;
using DXFER.Blazor.Interop;
using DXFER.Core.Documents;
using DXFER.Core.Operations;
using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Web;
using Microsoft.JSInterop;

namespace DXFER.Blazor.Components;

public partial class CleanupReview : IAsyncDisposable
{
    [Inject] private IJSRuntime Js { get; set; } = default!;
    [Parameter, EditorRequired] public DrawingDocument Document { get; set; } = default!;
    [Parameter] public bool DeleteLayers { get; set; }
    [Parameter, EditorRequired] public Func<DrawingDocument, DrawingDocument, int, string?> Commit { get; set; } = default!;
    [Parameter] public EventCallback OnClose { get; set; }

    private ElementReference _dialog;
    private IJSObjectReference? _view;
    private GeometryRepairPlan? _plan;
    private IReadOnlyList<string> _layers = [];
    private readonly HashSet<int> _selected = [];
    private string _input = "", _scanned = "";
    private string? _error;
    private const int PageSize = 100;
    private int _pageStart;
    private int PageEnd => Math.Min(EntryCount, _pageStart + PageSize);
    private int _eligible;
    private int _focus = -1;
    private bool _original, _busy, _disposed;
    private int EntryCount => DeleteLayers ? _layers.Count : _plan!.Findings.Count;
    private string Units => Document.Metadata.Units switch
    {
        DrawingUnits.Millimeters => "mm",
        DrawingUnits.Inches => "in",
        _ => "drawing units"
    };
    private double Min => GeometryRepairService.MinimumTolerance(Document.Metadata.Units);
    private double Max => GeometryRepairService.MaximumTolerance(Document.Metadata.Units);
    private bool NeedsScan => !DeleteLayers && _input != _scanned;
    private bool ValidTolerance => double.TryParse(_input, NumberStyles.Float, CultureInfo.InvariantCulture, out var n)
        && n >= Min && n <= Max;

    protected override void OnInitialized()
    {
        if (DeleteLayers)
        {
            _layers = DrawingLayerService.UnusedLayerNames(Document).Order(StringComparer.OrdinalIgnoreCase).ToArray();
            _eligible = _layers.Count;
        }
        else
        {
            _input = Number(GeometryRepairService.DefaultTolerance(Document.Metadata.Units));
            Scan();
        }
    }

    private static string Number(double n) => n.ToString("0.###########", CultureInfo.InvariantCulture);
    private static string Label(GeometryRepairFinding hit) => hit.Kind switch
    {
        RepairKind.MatchCurve => "Join to curve",
        RepairKind.RebuildSpline => "Rebuild spline",
        _ => "Merge endpoints"
    };

    private string Amount(GeometryRepairFinding hit) =>
        $"{(hit.Kind == RepairKind.RebuildSpline ? "Max shift" : "Gap")} {Number(hit.Amount)} {Units}";

    private static string LocationTitle(GeometryRepairFinding hit) => hit.OtherId is null
        ? $"Locate {hit.EntityId}" : $"Locate {hit.EntityId} and {hit.OtherId}";

    private void Scan()
    {
        if (!ValidTolerance) return;
        _error = null;
        _scanned = _input;
        _plan = GeometryRepairService.Scan(Document, double.Parse(_input, CultureInfo.InvariantCulture));
        _eligible = _plan.Findings.Count(h => h.CanApply);
        ShowPage(0);
        SelectAll(true);
    }

    private void ShowPage(int start)
    {
        _pageStart = Math.Clamp(start, 0, Math.Max(0, (EntryCount - 1) / PageSize * PageSize));
        _focus = -1;
    }

    private void ToleranceKeyDown(KeyboardEventArgs e)
    {
        if (e.Key == "Enter") Scan();
    }

    private void SelectAll(bool value)
    {
        _selected.Clear();
        if (value)
            for (var i = 0; i < EntryCount; i++)
                if (DeleteLayers || _plan!.Findings[i].CanApply) _selected.Add(i);
    }

    private void ToggleAll(ChangeEventArgs e) => SelectAll(e.Value is true);
    private void Toggle(int i, ChangeEventArgs e)
    {
        if (e.Value is true) _selected.Add(i);
        else _selected.Remove(i);
    }

    private async Task ApplyAsync()
    {
        if (_busy || NeedsScan || _selected.Count == 0) return;
        _busy = true;
        try
        {
            var candidate = DeleteLayers
                ? DrawingLayerService.DeleteEmpty(Document, _selected.Select(i => _layers[i]))
                : _plan!.Apply(Document, _selected);
            _error = Commit(Document, candidate, _selected.Count);
            if (_error is null) await CloseAsync();
        }
        catch (ArgumentException ex) { _error = ex.Message; }
        finally { _busy = false; }
    }

    private async Task CloseAsync()
    {
        if (_view is not null) await _view.InvokeVoidAsync("close");
        await OnClose.InvokeAsync();
    }

    protected override async Task OnAfterRenderAsync(bool firstRender)
    {
        if (firstRender)
        {
            await using var module = await Js.InvokeAsync<IJSObjectReference>("import", DrawingCanvas.CanvasModulePath);
            if (_disposed) return;
            var view = await module.InvokeAsync<IJSObjectReference>("openCleanupReview", _dialog,
                DeleteLayers ? null : CanvasDocumentDto.FromDocument(Document));
            if (_disposed) { await ReleaseAsync(view); return; }
            _view = view;
        }
        if (_view is null || _disposed) return;
        var partial = _selected.Count > 0 && _selected.Count < _eligible;
        if (DeleteLayers || NeedsScan)
        {
            await _view.InvokeVoidAsync("update", partial, Array.Empty<CanvasEntityDto>(), Array.Empty<object>(), -1);
            return;
        }

        var candidate = _original ? Document : _plan!.Apply(Document, _selected);
        // The background drawing stays in the browser. Send only changed curves
        // and small location records when a checkbox or focus changes.
        var changes = candidate.Entities.Where((e, i) => !ReferenceEquals(e, Document.Entities[i]))
            .Select(e => CanvasDocumentDto.FromEntity(e, Document.Metadata)).ToArray();
        var markers = _plan!.Findings.Select((hit, i) => new
        {
            hit.Location.X, hit.Location.Y, hit.EntityId, hit.OtherId, selected = _selected.Contains(i), hit.CanApply
        }).ToArray();
        await _view.InvokeVoidAsync("update", partial, changes, markers, _focus);
    }

    private static async ValueTask ReleaseAsync(IJSObjectReference view)
    {
        try { await view.InvokeVoidAsync("dispose"); }
        catch (JSDisconnectedException) { }
        finally { await view.DisposeAsync(); }
    }

    public async ValueTask DisposeAsync()
    {
        if (_disposed) return;
        _disposed = true;
        if (_view is not null) await ReleaseAsync(_view);
    }
}
