using DXFER.CadIO;
using DXFER.Core.Documents;
using DXFER.Core.Operations;

namespace DXFER.Core.Tests.Operations;

public class UnusedLayerTests
{
    private static DrawingDocument Fixture()
    {
        var document = new DrawingDocument([new PointEntity(new("p"), new(3, 4), true)]);
        foreach (var name in new[] { "Empty", "Hidden", "Current", "Used", "Locked", "Other" })
            document = DrawingLayerService.SetLayer(document, new(name,
                IsHidden: name == "Hidden", IsLocked: name == "Locked"));
        document = DrawingLayerService.Move(document, ["p"], "Used");
        document = DrawingLayerService.SetLayer(document, new("Used", IsHidden: true), "Used");
        return DrawingLayerService.WithMetadata(document, document.Metadata with { ActiveLayerName = "Current" });
    }

    [Fact]
    public void SelectiveBatchDeletesOnlyUnusedLayersAndSurvivesDxfRoundTrip()
    {
        var doc = Fixture();
        Assert.Equal(["Empty", "Hidden", "Other"], DrawingLayerService.UnusedLayerNames(doc).Order());
        var cleaned = DrawingLayerService.DeleteEmpty(doc, ["empty", "HIDDEN", "Hidden"]);
        Assert.Equal(["Other"], DrawingLayerService.UnusedLayerNames(cleaned));
        Assert.Same(doc.Entities.Single(), cleaned.Entities.Single());
        Assert.Equal("Current", cleaned.Metadata.ActiveLayerName);
        Assert.Equal(7, DrawingLayerService.GetLayers(doc).Count);
        var exported = DxfDocumentReader.Read(DxfDocumentWriter.Write(cleaned));
        Assert.Equal(["0", "Current", "Locked", "Other", "Used"], DrawingLayerService.GetLayers(exported).Keys.Order());
        var reopened = DxfDocumentReader.Read(DxfDocumentWriter.Write(cleaned, new(IncludeNativeDocument: true)), out var restored);
        Assert.True(restored);
        Assert.Equal(["Other"], DrawingLayerService.UnusedLayerNames(reopened));
        Assert.Equal(5, DrawingLayerService.GetLayers(reopened).Count);
    }

    [Theory]
    [InlineData("0")]
    [InlineData("Current")]
    [InlineData("Used")]
    [InlineData("locked")]
    [InlineData("NotFound")]
    public void RevalidatesWholeSelectionBeforeAnyRemoval(string blocked)
    {
        var doc = Fixture();
        Assert.Throws<ArgumentException>(() => DrawingLayerService.DeleteEmpty(doc, ["Empty", blocked]));
        Assert.Contains("Empty", DrawingLayerService.GetLayers(doc).Keys);
        Assert.Throws<ArgumentException>(() => DrawingLayerService.DeleteEmpty(doc, blocked));
    }

    [Fact]
    public void CannotPurgeReferenceDocumentsOrLayersHoldingUnimportedContent()
    {
        var doc = Fixture();
        var readOnly = DrawingLayerService.WithMetadata(doc, doc.Metadata with { Mode = DrawingDocumentMode.ReferenceOnly });
        Assert.Empty(DrawingLayerService.UnusedLayerNames(readOnly));
        Assert.Throws<ArgumentException>(() => DrawingLayerService.DeleteEmpty(readOnly, ["Empty", "Other"]));
        var dxf = DxfDocumentWriter.Write(doc, new() { IncludeNativeDocument = false })
            .Replace("ENTITIES" + Environment.NewLine, "ENTITIES" + Environment.NewLine +
                "0\nTEXT\n8\nhidden\n1\nNote\n0\nINSERT\n8\nOther\n2\nDETAIL\n");
        var imported = DxfDocumentReader.Read(dxf);
        Assert.DoesNotContain("Hidden", DrawingLayerService.UnusedLayerNames(imported));
        Assert.DoesNotContain("Other", DrawingLayerService.UnusedLayerNames(imported));
        Assert.Contains("Empty", DrawingLayerService.UnusedLayerNames(imported));
        var renamed = DrawingLayerService.SetLayer(imported, new("Reference notes"), "Hidden");
        Assert.Throws<ArgumentException>(() => DrawingLayerService.DeleteEmpty(renamed, "Reference notes"));
    }
}
