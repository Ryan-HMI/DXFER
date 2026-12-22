using System.Reflection;
using DXFER.Blazor.Components;
using DXFER.Core.Documents;
using DXFER.Core.Operations;

namespace DXFER.Core.Tests.Components;

public class GeometryRepairWorkbenchTests
{
    private const BindingFlags Private = BindingFlags.Instance | BindingFlags.NonPublic;
    private readonly DrawingWorkbench _workbench = new();
    private readonly FieldInfo _document = typeof(DrawingWorkbench).GetField("_document", Private)!;

    public GeometryRepairWorkbenchTests()
    {
        typeof(DrawingWorkbench).GetProperty("EnableFullEditing")!.SetValue(_workbench, true);
        typeof(DrawingWorkbench).GetProperty("ToolHotkeys", Private)!.SetValue(_workbench, new ToolHotkeyService());
        var doc = new DrawingDocument([new LineEntity(new("a"), new(0, 0), new(1, 0)),
            new LineEntity(new("b"), new(1.00001, 0), new(5, 0))]);
        _document.SetValue(_workbench, DrawingLayerService.SetLayer(DrawingLayerService.SetLayer(doc, new("One")), new("Two")));
    }

    private DrawingDocument Current => (DrawingDocument)_document.GetValue(_workbench)!;
    private object? Call(string name, params object[] args) =>
        typeof(DrawingWorkbench).GetMethod(name, Private)!.Invoke(_workbench, args);

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public void ReviewAndCancelDoNotEditAndConfirmedBatchHasOneHistoryStep(bool layers)
    {
        var before = Current;
        var candidate = layers
            ? DrawingLayerService.DeleteEmpty(before, new[] { "One", "Two" })
            : GeometryRepairService.Scan(before, .0001).Apply(before, [0]);
        Call("OpenCleanup", layers);
        Call("CloseCleanup");
        Assert.Same(before, Current);
        Assert.NotNull(Call("CommitCleanup", before, candidate, layers ? 2 : 1));
        Call("OpenCleanup", layers);
        Assert.NotNull(Call("CommitCleanup", new DrawingDocument([]), candidate, layers ? 2 : 1));
        Assert.Same(before, Current);
        Assert.Null(Call("CommitCleanup", before, candidate, layers ? 2 : 1));
        Call("CloseCleanup");
        var after = Current;
        Assert.NotSame(before, after);
        Call("UndoLastDocumentChange");
        Assert.Same(before, Current);
        Call("RedoLastDocumentChange");
        Assert.Same(after, Current);
    }

    [Fact]
    public void LayerListAndCountsRefreshOnChangeUndoAndRedo()
    {
        var property = typeof(DrawingWorkbench).GetProperty("Layers", Private)!;
        IReadOnlyDictionary<string, DxfEntityStyle> Layers() =>
            (IReadOnlyDictionary<string, DxfEntityStyle>)property.GetValue(_workbench)!;
        var first = Layers();
        Assert.Same(first, Layers());
        Assert.Equal(2, Call("LayerCount", "0"));
        Call("OpenCleanup", true);
        Assert.Null(Call("CommitCleanup", Current, DrawingLayerService.DeleteEmpty(Current, "Two"), 1));
        Call("CloseCleanup");
        Assert.DoesNotContain("Two", Layers().Keys);
        Call("UndoLastDocumentChange");
        Assert.Contains("Two", Layers().Keys);
        Call("RedoLastDocumentChange");
        Assert.DoesNotContain("Two", Layers().Keys);
        _document.SetValue(_workbench, DrawingLayerService.Move(Current, ["a"], "One"));
        Assert.Equal(1, Call("LayerCount", "0"));
        Assert.Equal(1, Call("LayerCount", "ONE"));
    }

    [Fact]
    public void OnlyFullEditingExposesRepairGeometry()
    {
        IReadOnlyList<WorkbenchToolCommand> Commands(string name) =>
            (IReadOnlyList<WorkbenchToolCommand>)typeof(DrawingWorkbench).GetProperty(name, Private)!.GetValue(_workbench)!;
        Assert.Contains(Commands("CleanupCommands"), c => c.Label == "Repair geometry" && !c.Disabled);
        Assert.DoesNotContain(Commands("SyncCleanupCommands"), c => c.Label == "Repair geometry");
        _document.SetValue(_workbench, DrawingLayerService.WithMetadata(Current,
            Current.Metadata with { Mode = DrawingDocumentMode.ReferenceOnly }));
        Assert.Contains(Commands("CleanupCommands"), c => c.Label == "Repair geometry" && c.Disabled);
    }
}
