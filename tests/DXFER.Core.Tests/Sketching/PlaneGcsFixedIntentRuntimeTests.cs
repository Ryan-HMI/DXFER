using DXFER.CadIO;
using DXFER.Core.Documents;
using DXFER.Core.Geometry;
using DXFER.Core.Operations;
using DXFER.Core.Sketching;
using FluentAssertions;

namespace DXFER.Core.Tests.Sketching;

[Collection("PlaneGCS resource budget")]
public sealed class PlaneGcsFixedIntentRuntimeTests
{
    [Theory]
    [InlineData(SketchConstraintKind.Horizontal, false)]
    [InlineData(SketchConstraintKind.Horizontal, true)]
    [InlineData(SketchConstraintKind.Vertical, false)]
    [InlineData(SketchConstraintKind.Vertical, true)]
    public void AxisToMidpointMovesOnlyFreeCircleCenter(SketchConstraintKind kind, bool reverse)
    {
        using var runtime = CreateRuntime();
        var horizontal = kind == SketchConstraintKind.Horizontal;
        var line = new LineEntity(EntityId.Create("line-100"), new(0, 0), horizontal ? new(0, 10) : new(10, 0));
        var circle = new CircleEntity(EntityId.Create("circle-200"), horizontal ? new(5, 4) : new(4, 5), 1);
        var doc = new DrawingDocument([line, circle], [], [new("source-origin", SketchConstraintKind.Coincident,
            ["line-100:start", "$origin:center"], SketchConstraintState.Satisfied)]);
        string[] refs = reverse ? ["circle-200:center", "line-100:mid"] : ["line-100:mid", "circle-200:center"];
        var result = new PlaneGcsSketchSolverAdapter(runtime).Solve(new(doc, [new("axis", kind, refs)], []));
        result.Status.Should().Be(SketchSolveStatus.Solved, string.Join(" ", result.Diagnostics));
        result.Document.Entities[0].Should().Be(line);
        var moved = (CircleEntity)result.Document.Entities[1];
        moved.Center.Should().Be(new Point2(5, 5));
        moved.Radius.Should().Be(circle.Radius);
        result.Document.Constraints.Should().HaveCount(2).And.OnlyContain(c => c.State == SketchConstraintState.Satisfied);
    }

    [Theory]
    [InlineData(SketchConstraintKind.Collinear, false)]
    [InlineData(SketchConstraintKind.Parallel, true)]
    [InlineData(SketchConstraintKind.Perpendicular, false)]
    public void AnchoredEdgeNeverConsumesTheFreePeersLength(SketchConstraintKind kind, bool reverse)
    {
        using var runtime = CreateRuntime();
        var anchor = kind == SketchConstraintKind.Collinear ? SketchConstraintKind.Fix : SketchConstraintKind.Vertical;
        var document = new DrawingDocument([
            new LineEntity(EntityId.Create("a"), new(0, 0), new(0, 5)),
            new LineEntity(EntityId.Create("b"), new(4, 5), new(7, 1))],
            [], [new("anchor", anchor, ["a"], SketchConstraintState.Satisfied)]);
        string[] keys = reverse ? ["b", "a"] : ["a", "b"];
        var result = new PlaneGcsSketchSolverAdapter(runtime).Solve(new(document, [new("relation", kind, keys)], []));

        result.Status.Should().Be(SketchSolveStatus.Solved, string.Join(" ", result.Diagnostics));
        result.Document.Entities[0].Should().Be(document.Entities[0]);
        var line = (LineEntity)result.Document.Entities[1];
        Math.Sqrt(Math.Pow(line.End.X - line.Start.X, 2) + Math.Pow(line.End.Y - line.Start.Y, 2)).Should().BeApproximately(5, 1e-9);
        result.Document.Constraints.Should().OnlyContain(c => c.State == SketchConstraintState.Satisfied);
    }

    [Theory]
    [InlineData(false, false)]
    [InlineData(true, false)]
    [InlineData(false, true)]
    [InlineData(true, true)]
    public void CircleIncidenceAcquiresByTranslationNotResize(bool reverse, bool fixPoint)
    {
        using var runtime = CreateRuntime();
        var document = new DrawingDocument([
            new CircleEntity(EntityId.Create("moving"), new(8, 6), 1),
            new CircleEntity(EntityId.Create("target"), new(0, 0), 5)],
            [], fixPoint ? [new("fix", SketchConstraintKind.Fix, ["moving"], SketchConstraintState.Satisfied)] : []);
        var keys = new[] { "moving:center", "target" };
        if (reverse) Array.Reverse(keys);
        var result = new PlaneGcsSketchSolverAdapter(runtime).Solve(new(document,
            [new("touch", SketchConstraintKind.PointOnCircle, keys)], []));

        result.Status.Should().Be(SketchSolveStatus.Solved, string.Join(" ", result.Diagnostics));
        var circles = result.Document.Entities.Cast<CircleEntity>().ToArray();
        circles[0].Center.Should().Be(fixPoint ? new Point2(8, 6) : new Point2(4, 3));
        circles[1].Center.Should().Be(fixPoint ? new Point2(4, 3) : new Point2(0, 0));
        circles[0].Radius.Should().Be(1);
        circles[1].Radius.Should().Be(5);
        result.Document.Constraints.Last().State.Should().Be(SketchConstraintState.Satisfied);
    }

    [Theory]
    [InlineData("inner", false)]
    [InlineData("outer", true)]
    public void AcquiringTangentTranslatesTheOffsetFamilyWithoutResizing(string picked, bool reverse)
    {
        using var runtime = CreateRuntime();
        var document = new DrawingDocument([new LineEntity(EntityId.Create("edge"), new(0, 0), new(30, 0)),
            new CircleEntity(EntityId.Create("inner"), new(15, 10), 2)]);
        SelectionOffsetService.TryOffset(document, ["inner"], new(18, 10), _ => EntityId.Create("outer"),
            out var source, out _, out var reason, out _, out _, 1, retainIntent: true).Should().BeTrue(reason);
        var keys = new[] { picked, "edge" };
        if (reverse) Array.Reverse(keys);
        var result = new PlaneGcsSketchSolverAdapter(runtime).Solve(new(source,
            [new("tangent", SketchConstraintKind.Tangent, keys)], []));

        result.Status.Should().Be(SketchSolveStatus.Solved, string.Join(" ", result.Diagnostics));
        result.Document.Entities[0].Should().Be(source.Entities[0]);
        foreach (var circle in result.Document.Entities.OfType<CircleEntity>())
        {
            circle.Center.Should().Be(new Point2(15, picked == "inner" ? 2 : 3));
            circle.Radius.Should().Be(circle.Id.Value == "inner" ? 2 : 3);
        }
        result.Document.Constraints.Should().OnlyContain(c => c.State == SketchConstraintState.Satisfied);
    }

    [Theory]
    [InlineData(PatternKind.Radial, SketchConstraintKind.Coincident, false)]
    [InlineData(PatternKind.Radial, SketchConstraintKind.Coincident, true)]
    [InlineData(PatternKind.Radial, SketchConstraintKind.Horizontal, false)]
    [InlineData(PatternKind.Radial, SketchConstraintKind.Vertical, true)]
    [InlineData(PatternKind.Rectangular, SketchConstraintKind.Coincident, true)]
    [InlineData(PatternKind.Staggered, SketchConstraintKind.Coincident, false)]
    public void NewMemberAttachmentMovesOnlyPeerAndStillFollowsSeed(PatternKind layout, SketchConstraintKind kind, bool reverse)
    {
        using var runtime = CreateRuntime();
        var solver = new PlaneGcsSketchSolverAdapter(runtime);
        var document = Pattern(layout);
        var memberId = document.Metadata.Patterns.Single().Members[0].EntityId;
        var center = document.Entities.OfType<CircleEntity>().Single(c => c.Id.Value == memberId).Center;
        var keys = new[] { "peer", memberId + "|point|center|999|999" };
        if (reverse) Array.Reverse(keys);
        var relation = new SketchConstraint("attach", kind, keys);
        var result = solver.Solve(new(document, [relation], []));

        result.Status.Should().Be(SketchSolveStatus.Solved, string.Join(" ", result.Diagnostics));
        result.Document.Entities.Where(e => e.Id.Value != "peer").Should().Equal(document.Entities.Where(e => e.Id.Value != "peer"));
        result.Document.Metadata.Patterns.Should().BeEquivalentTo(document.Metadata.Patterns);
        result.Document.Constraints.Should().ContainSingle(c => c.Id == "attach" && c.State == SketchConstraintState.Satisfied);
        result.Document.Constraints.Should().NotContain(c => c.Kind == SketchConstraintKind.Fix);
        var point = result.Document.Entities.OfType<PointEntity>().Single(p => p.Id.Value == "peer").Location;
        point.X.Should().BeApproximately(kind == SketchConstraintKind.Horizontal ? 8 : center.X, 1e-7);
        point.Y.Should().BeApproximately(kind == SketchConstraintKind.Vertical ? 15 : center.Y, 1e-7);

        var reopened = DxfDocumentReader.Read(DxfDocumentWriter.Write(result.Document, new(IncludeNativeDocument: true)));
        solver.TryApplyDrag(reopened, "seed|point|center|10|10", new(10, 10), new(11, 12), false,
            out var moved, out var status).Should().BeTrue(status);
        moved.Entities.OfType<CircleEntity>().Single(c => c.Id.Value == "seed").Center.Should().NotBe(new Point2(10, 10));
        moved.Entities.OfType<CircleEntity>().Should().OnlyContain(c => Math.Abs(c.Radius - 1) < 1e-7);
        SketchConstraintService.ValidateConstraint(moved, moved.Constraints.Single()).State.Should().Be(SketchConstraintState.Satisfied);
        DrawingPatternService.TryValidate(moved, out var reason).Should().BeTrue(reason);
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public void FixedPeerCannotPullAnInstanceOrItsMovableRadialCenter(bool reverse)
    {
        using var runtime = CreateRuntime();
        var before = Pattern(PatternKind.Radial);
        var document = new DrawingDocument(before.Entities, before.Dimensions,
            [new("fix", SketchConstraintKind.Fix, ["peer"], SketchConstraintState.Satisfied)], before.Metadata);
        var keys = new[] { "peer", document.Metadata.Patterns.Single().Members[0].EntityId + ":center" };
        if (reverse) Array.Reverse(keys);
        var result = new PlaneGcsSketchSolverAdapter(runtime).Solve(new(document,
            [new("attach", SketchConstraintKind.Coincident, keys)], []));

        result.Status.Should().Be(SketchSolveStatus.Failed);
        result.Document.Entities.Should().Equal(document.Entities);
        result.Document.Metadata.Patterns.Should().BeEquivalentTo(document.Metadata.Patterns);
        result.Diagnostics.Should().NotBeEmpty();
    }

    private static DrawingDocument Pattern(PatternKind kind)
    {
        var document = new DrawingDocument([new CircleEntity(EntityId.Create("seed"), new(10, 10), 1),
            new PointEntity(EntityId.Create("peer"), new(8, 15)),
            new PointEntity(EntityId.Create("pivot"), new(5, 10), IsConstruction: true)]);
        DrawingPatternService.TryCreate(document, new PatternDefinition
        {
            Id = "pattern", Kind = kind, SourceEntityIds = ["seed"], Count = 6, Center = new(5, 10),
            CenterPointId = kind == PatternKind.Radial ? "pivot" : null,
            Rows = 2, Columns = 3, XPitch = 4, YPitch = 5
        }, out var result, out var reason).Should().BeTrue(reason);
        return result;
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public void RealRuntimeSuppressedOrRemappedFixDoesNotRetainOldWholeEntityLock(bool remap)
    {
        using var runtime = CreateRuntime();
        var observed = new ObservedRuntime(runtime);
        var original = Document();
        var edits = FixEdits(remap);

        var result = new PlaneGcsSketchSolverAdapter(observed).Solve(new(original, edits, [Size(10)]));

        result.Status.Should().Be(SketchSolveStatus.Solved, string.Join(" ", result.Diagnostics));
        observed.Response!.Engine.Should().Be("PlaneGCS");
        observed.Response.Status.Should().Be("solved");
        observed.Request!.FixedReferenceKeys.Should().NotContain("edge");
        observed.Request.FixedReferenceKeys.Should().Contain(new SketchReference("edge", SketchReferenceTarget.Start).ToString());
        var line = result.Document.Entities.Single().Should().BeOfType<LineEntity>().Which;
        line.Start.Should().Be(new Point2(0, 0));
        line.End.Should().NotBe(new Point2(3, 4));
        SketchDimensionSolverService.TryGetDimensionMeasurement(result.Document,
            result.Document.Dimensions.Single(), out var length).Should().BeTrue();
        length.Should().BeApproximately(10, 1e-6);
        var changedFix = result.Document.Constraints.Single(c => c.Id == "fixed-edge");
        changedFix.State.Should().Be(remap ? SketchConstraintState.Satisfied : SketchConstraintState.Suppressed);
        changedFix.ReferenceKeys.Should().Equal(remap ? new[] { "edge:start" } : new[] { "edge" });
        result.Document.Metadata.Should().BeSameAs(original.Metadata);
        original.Constraints.Single().State.Should().Be(SketchConstraintState.Satisfied);
        original.Dimensions.Single().Value.Should().Be(5);
        ((LineEntity)original.Entities.Single()).End.Should().Be(new Point2(3, 4));
    }

    [Fact]
    public void ExplicitRequestFixedKeyStillProtectsEntityAfterFixSuppression()
    {
        using var runtime = CreateRuntime();
        var observed = new ObservedRuntime(runtime);
        var original = Document();
        var result = new PlaneGcsSketchSolverAdapter(observed).Solve(
            new(original, FixEdits(false), [Size(10)], fixedReferenceKeys: ["edge"]));

        result.Status.Should().Be(SketchSolveStatus.Failed);
        observed.Request!.FixedReferenceKeys.Should().Contain("edge");
        observed.Response!.Engine.Should().Be("PlaneGCS");
        observed.Response.Status.Should().Be("failed");
        result.Document.Entities.Single().Should().BeSameAs(original.Entities.Single());
        result.Document.Metadata.Should().BeSameAs(original.Metadata);
        result.Document.Dimensions.Single().Value.Should().Be(10);
        result.Document.Constraints.Single(c => c.Id == "fixed-edge").State.Should().Be(SketchConstraintState.Suppressed);
    }

    private static SketchConstraint[] FixEdits(bool remap) => remap
        ? [new("fixed-edge", SketchConstraintKind.Fix, ["edge:start"], SketchConstraintState.Satisfied)]
        : [
            new("fixed-edge", SketchConstraintKind.Fix, ["edge"], SketchConstraintState.Suppressed),
            new("anchor-start", SketchConstraintKind.Fix, ["edge:start"], SketchConstraintState.Satisfied)
        ];

    private static SketchDimension Size(double value) =>
        new("size", SketchDimensionKind.LinearDistance, ["edge:start", "edge:end"], value, isDriving: true);

    private static DrawingDocument Document() =>
        new([new LineEntity(EntityId.Create("edge"), new(0, 0), new(3, 4))], [Size(5)],
            [new("fixed-edge", SketchConstraintKind.Fix, ["edge"], SketchConstraintState.Satisfied)],
            new DrawingDocumentMetadata { SourceFileName = "fixed-intent-fixture.dxf" });

    private static PlaneGcsNodeRuntime CreateRuntime()
    {
        DirectoryInfo? root = new(AppContext.BaseDirectory);
        while (root is not null && !File.Exists(Path.Combine(root.FullName, "src/DXFER.Web/Solver/planeGcsHost.mjs")))
            root = root.Parent;
        if (root is null) throw new InvalidOperationException("The repository's real PlaneGCS assets are required.");
        var executable = OperatingSystem.IsWindows() ? "node.exe" : "node";
        var node = (Environment.GetEnvironmentVariable("PATH") ?? "").Split(Path.PathSeparator)
            .Where(directory => !string.IsNullOrWhiteSpace(directory))
            .Select(directory => Path.GetFullPath(Path.Combine(directory, executable))).FirstOrDefault(File.Exists);
        if (node is null) throw new InvalidOperationException("Node is required; no mock or legacy solver is permitted.");
        return new(node, Path.Combine(root.FullName, "src/DXFER.Web/Solver/planeGcsHost.mjs"),
            Path.Combine(root.FullName, "src/DXFER.Blazor/wwwroot/planeGcsSolver.js"));
    }

    private sealed class ObservedRuntime(IPlaneGcsRuntime inner) : IPlaneGcsRuntime
    {
        public PlaneGcsRequest? Request { get; private set; }
        public PlaneGcsResponse? Response { get; private set; }
        public PlaneGcsResponse Solve(PlaneGcsRequest request)
        {
            Request = request;
            return Response = inner.Solve(request);
        }
    }
}
