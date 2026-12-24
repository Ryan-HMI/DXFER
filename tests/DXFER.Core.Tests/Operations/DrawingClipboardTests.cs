using DXFER.CadIO;
using DXFER.Core.Documents;
using DXFER.Core.Geometry;
using DXFER.Core.Operations;
using DXFER.Core.Sketching;
using FluentAssertions;

namespace DXFER.Core.Tests.Operations;

public sealed class DrawingClipboardTests
{
    private static DrawingClipboard Copy(DrawingDocument document, params string[] keys)
    {
        DrawingClipboard.TryCopy(document, keys.Length > 0 ? keys : document.Entities.Select(e => e.Id.Value),
            out var copy, out var reason).Should().BeTrue(reason);
        return copy!;
    }

    private static DrawingDocument Paste(DrawingClipboard copy, DrawingDocument document)
    {
        copy.TryPaste(document, new(10, -2), out var pasted, out var reason).Should().BeTrue(reason);
        return pasted;
    }

    private static readonly LineEntity Edge = new(EntityId.Create("edge"), new(0, 0), new(5, 0));
    private static readonly PolylineEntity Path = new(EntityId.Create("path"), [new(1, 1), new(2, 1), new(2, 3)], true);

    [Fact]
    public void AllEntityKindsGetIndependentIdsAndTranslatedGeometry()
    {
        var document = new DrawingDocument([
            Edge, Path, new PolygonEntity(EntityId.Create("poly"), new(6, 1), 4, 45, 6),
            new PointEntity(EntityId.Create("point"), new(3, 4)),
            new CircleEntity(EntityId.Create("circle"), new(7, 8), 3, true),
            new ArcEntity(EntityId.Create("arc"), new(8, 5), 2, 10, 120),
            new EllipseEntity(EntityId.Create("ellipse"), new(7, 2), new(4, 1), 0.6),
            SplineEntity.FromFitPoints(EntityId.Create("curve"), [new(5, 2), new(7, 7), new(9, 6)])]);
        var copy = Copy(document);
        var after = Paste(copy, document);
        after.Entities.Take(8).Should().Equal(document.Entities);
        var fresh = after.Entities.Skip(8).ToArray();
        fresh.Should().HaveCount(8);
        for (var i = 0; i < fresh.Length; i++)
        {
            var transformed = document.Entities[i].Transform(Transform2.Translation(10, -2));
            fresh[i].Should().BeEquivalentTo(transformed with { Id = fresh[i].Id }, options => options.RespectingRuntimeTypes());
        }
        Paste(copy, after).Entities.Select(e => e.Id.Value).Should().HaveCount(24).And.OnlyHaveUniqueItems();
    }

    [Fact]
    public void SegmentDoesNotDuplicateTheEntirePathOrASecondEdgeWhenOwnerIncluded()
    {
        var source = new DrawingDocument([Path]);
        var single = Paste(Copy(source, "path|segment|1"), new([]));
        var line = single.Entities.Single().Should().BeOfType<LineEntity>().Which;
        line.Start.Should().Be(new Point2(12, -1));
        line.End.Should().Be(new Point2(12, 1));
        line.IsConstruction.Should().BeTrue();
        Copy(source, "path", "path|segment|1").Geometry.Entities.Should().ContainSingle().Which.Should().Be(Path);
        var polygon = new PolygonEntity(EntityId.Create("hex"), new(3, 1), 4, 0, 6);
        var last = (LineEntity)Copy(new([polygon]), "hex|segment|5").Geometry.Entities.Single();
        last.Start.Should().Be(polygon.GetVertices()[5]);
        last.End.Should().Be(polygon.GetVertices()[0]);
    }

    [Fact]
    public void StandalonePointCanBePickedDirectlyWithoutTreatingLineGripsAsEntities()
    {
        var point = new PointEntity(EntityId.Create("dot"), new(3, 6));
        var doc = new DrawingDocument([point, Edge]);
        Copy(doc, "dot|point|point|3|6").Geometry.Entities.Should().Equal(point);
        DrawingClipboard.TryCopy(doc, ["edge|point|start|0|0"], out _, out _).Should().BeFalse();
    }

    [Fact]
    public void AGeneratedEdgeCannotBypassThePatternSelectionGuard()
    {
        DrawingPatternService.TryCreate(new DrawingDocument([Path]), new PatternDefinition
        {
            Id = "array", Kind = PatternKind.Rectangular, SourceEntityIds = ["path"],
            Rows = 2, Columns = 3, XPitch = 10, YPitch = 20
        }, out var source, out var reason).Should().BeTrue(reason);
        var key = source.Metadata.Patterns.Single().Members[0].EntityId + "|segment|0";
        DrawingClipboard.TryCopy(source, [key], out _, out reason).Should().BeFalse();
        reason.Should().Contain("complete pattern");
        Copy(source, "path").HasExternalLinks.Should().BeTrue();
        Copy(source, "path|segment|0").Geometry.Entities.Should().ContainSingle();
    }

    [Fact]
    public void MovesOwnedReferencesAndLabelsButNeverLinksBackToOriginals()
    {
        var source = new DrawingDocument([Edge, Path],
            [new("width", SketchDimensionKind.LinearDistance,
                ["edge|point|start|0|0", "edge|point|end|5|0"], 5, new(2, 3), true)],
            [new("flat", SketchConstraintKind.Horizontal, ["edge"], SketchConstraintState.Satisfied),
             new("related", SketchConstraintKind.Parallel, ["edge", "path|segment|0"], SketchConstraintState.Satisfied)]);
        var one = Copy(source, "edge");
        one.HasExternalLinks.Should().BeTrue();
        var single = Paste(one, source);
        var id = single.Entities.Last().Id.Value;
        single.Constraints.Should().HaveCount(3);
        single.Constraints.Last().ReferenceKeys.Should().Equal(id);
        single.Dimensions.Last().ReferenceKeys.Should().Equal($"{id}|point|start|10|-2", $"{id}|point|end|15|-2");
        single.Dimensions.Last().Anchor.Should().Be(new Point2(12, 1));
        single.Dimensions.Last().IsDriving.Should().BeTrue();
        var both = Paste(Copy(source), new([]));
        var reopened = DxfDocumentReader.Read(DxfDocumentWriter.Write(both, new(IncludeNativeDocument: true)));
        reopened.Constraints.Last().ReferenceKeys.Should().Equal(both.Entities[0].Id.Value, both.Entities[1].Id.Value + "|segment|0");
        SketchDimensionSolverService.IsDimensionSatisfied(reopened, reopened.Dimensions.Single()).Should().BeTrue();
        source.Constraints.Should().HaveCount(2);
    }

    [Fact]
    public void PatternRequiresWholeFamilyAndRemainsIndependent()
    {
        var seed = new DrawingDocument([new CircleEntity(EntityId.Create("seed"), new(10, 10), 1),
            new PointEntity(EntityId.Create("pivot"), new(5, 10), true)]);
        DrawingPatternService.TryCreate(seed, new PatternDefinition
        {
            Id = "pattern", Kind = PatternKind.Radial, SourceEntityIds = ["seed"],
            Count = 6, Center = new(5, 10), CenterPointId = "pivot"
        }, out var source, out var reason).Should().BeTrue(reason);
        var original = source.Metadata.Patterns.Single();
        DrawingClipboard.TryCopy(source, [original.Members[0].EntityId], out _, out _).Should().BeFalse();
        var pasted = Paste(Copy(source), source);
        var pattern = pasted.Metadata.Patterns.Last();
        pattern.Id.Should().NotBe(original.Id);
        pattern.Center.Should().Be(new Point2(15, 8));
        pattern.CenterPointId.Should().NotBe("pivot");
        pattern.SourceEntityIds.Should().NotContain("seed");
        pattern.Members.Select(m => m.EntityId).Should().NotIntersectWith(original.Members.Select(m => m.EntityId));
        DrawingPatternService.TryValidate(pasted, out reason).Should().BeTrue(reason);
        DrawingPatternService.TryEditParameters(pasted, pattern with { Count = 7 }, out var edited, out reason).Should().BeTrue(reason);
        edited.Metadata.Patterns.First().Should().BeEquivalentTo(original);
        edited.Metadata.Patterns.Last().Members.Should().HaveCount(6);
        edited.Entities.Take(source.Entities.Count).Should().Equal(source.Entities);
    }

    [Fact]
    public void LockedTargetsAndMismatchedUnitsRefuseWithoutSideEffects()
    {
        var style = new DxfEntityStyle("Edges", "CONTINUOUS", 4);
        var source = new DrawingDocument([Edge], [], [], new()
        {
            SourceFileName = "input.dxf", EntityStyles = new Dictionary<string, DxfEntityStyle> { ["edge"] = style }
        });
        var copy = Copy(source);
        var pasted = Paste(copy, new([]));
        pasted.Metadata.SourceFileName.Should().BeNull();
        foreach (var layer in new[] { style with { IsHidden = true }, style with { IsLocked = true } })
        {
            var guarded = new DrawingDocument([Edge], [], [], source.Metadata with
            {
                Layers = new Dictionary<string, DxfEntityStyle> { ["Edges"] = layer }
            });
            DrawingClipboard.TryCopy(guarded, ["edge"], out _, out _).Should().BeFalse();
        }
        pasted.Metadata.EntityStyles[pasted.Entities.Single().Id.Value].Should().Be(style);
        foreach (var metadata in new DrawingDocumentMetadata[]
        {
            new() { Mode = DrawingDocumentMode.ReferenceOnly }, new() { Units = DrawingUnits.Millimeters },
            new() { Layers = new Dictionary<string, DxfEntityStyle> { ["Edges"] = style with { IsLocked = true } } },
            new() { Layers = new Dictionary<string, DxfEntityStyle> { ["Edges"] = style with { IsHidden = true } } }
        })
        {
            var target = new DrawingDocument([], [], [], metadata);
            copy.TryPaste(target, new(2, 4), out var result, out _).Should().BeFalse();
            result.Should().BeSameAs(target);
        }
        copy.TryPaste(source, new(double.NaN, 0), out _, out _).Should().BeFalse();
        DrawingClipboard.TryCopy(source, ["constraint:horizontal"], out _, out _).Should().BeFalse();
        DrawingClipboard.TryCopy(source, ["dimension:width"], out _, out _).Should().BeFalse();
    }
}
