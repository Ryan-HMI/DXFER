using DXFER.CadIO;
using DXFER.Core.Documents;
using DXFER.Core.Geometry;
using DXFER.Core.Operations;
using DXFER.Core.Sketching;

namespace DXFER.Core.Tests.Operations;

public class GeometryRepairTests
{
    private const double Tol = .0001;
    private const double Gap = .00004;
    private static readonly double[] Cubic = [0, 0, 0, 0, 1, 1, 1, 1];
    private static LineEntity Line(string id, double x, double y) => new(new(id), new(x, 0), new(y, 0));
    private static DrawingDocument Example() => new([Line("a", -1, -Gap / 2), Line("b", Gap / 2, 2), Line("c", 2 + Gap, 4)]);

    [Fact]
    public void ScanIsReadOnlyAndSelectionsAreAtomicAndComposable()
    {
        var doc = Example();
        var plan = GeometryRepairService.Scan(doc, Tol);
        Assert.Equal(2, plan.Findings.Count);
        Assert.All(plan.Findings, hit => Assert.True(hit.CanApply));
        var ends = plan.Findings[0].Endpoints!.Value;
        Assert.Equal(-Gap / 2, ends.First.X);
        Assert.Equal(Gap / 2, ends.Second.X);
        Assert.Equal(-Gap / 2, ((LineEntity)doc.Entities[0]).End.X);
        Assert.Same(doc, plan.Apply(doc, []));
        Assert.Throws<ArgumentException>(() => plan.Apply(doc, [0, 2]));
        Assert.Throws<ArgumentException>(() => plan.Apply(Example(), [0]));
        var one = plan.Apply(doc, [0]);
        Assert.Same(doc.Entities[2], one.Entities[2]);
        Assert.Equal(new Point2(0, 0), ((LineEntity)one.Entities[0]).End);
        Assert.Equal(new Point2(0, 0), ((LineEntity)one.Entities[1]).Start);
        Assert.Single(GeometryRepairService.Scan(one, Tol).Findings);
        var both = plan.Apply(doc, [1, 0]);
        Assert.Equal(2 + Gap / 2, ((LineEntity)both.Entities[1]).End.X, 12);
        Assert.Equal(((LineEntity)both.Entities[1]).End, ((LineEntity)both.Entities[2]).Start);
        Assert.Empty(GeometryRepairService.Scan(both, Tol).Findings);
        Assert.Same(doc.Metadata, both.Metadata);
        Assert.Equal(-Gap / 2, ((LineEntity)doc.Entities[0]).End.X);
    }

    [Fact]
    public void ClosesOpenPolylineAndMovesSplineEndWithoutChangingItsTangent()
    {
        var curve = new SplineEntity(new("s"), 3, [new(1 + Gap, 0), new(2, 1), new(3, 1), new(4, 1)], Cubic);
        var doc = new DrawingDocument([
            new PolylineEntity(new("path"), [new(-1, 0), new(-2, 1), new(-4, 1), new(-1 + Gap, 0)]),
            Line("l", 0, 1), curve]);
        var plan = GeometryRepairService.Scan(doc, Tol);
        Assert.Equal(2, plan.Findings.Count);
        var result = plan.Apply(doc, [0, 1]);
        var poly = (PolylineEntity)result.Entities[0];
        Assert.Equal(poly.Vertices[0], poly.Vertices[^1]);
        var next = (SplineEntity)result.Entities[2];
        Assert.Equal(((LineEntity)result.Entities[1]).End, next.ControlPoints[0]);
        Assert.Equal(curve.ControlPoints[1].X - curve.ControlPoints[0].X,
            next.ControlPoints[1].X - next.ControlPoints[0].X, 12);
        Assert.Empty(GeometryRepairService.Scan(result, Tol).Findings);
    }

    [Fact]
    public void CurveAnchorsDoNotChangeRadiusOrAnglesAndRoundShapesHaveNoLooseEnds()
    {
        var doc = new DrawingDocument([
            new ArcEntity(new("a"), new(0, 0), 1, 0, 90),
            Line("l", 1 + Gap, 4 - Gap),
            new EllipseEntity(new("e"), new(6, 0), new(2, 0), .5, 180, 270),
            new CircleEntity(new("c"), new(3, 0), 1),
            new EllipseEntity(new("full"), new(2, 0), new(2, 0), .5, 0, 360),
            new PointEntity(new("p"), new(1, 0))]);
        var plan = GeometryRepairService.Scan(doc, Tol);
        Assert.Equal(2, plan.Findings.Count);
        var result = plan.Apply(doc, [0, 1]);
        var line = (LineEntity)result.Entities[1];
        Assert.Equal(new Point2(1, 0), line.Start);
        Assert.Equal(4, line.End.X, 12);
        foreach (var i in new[] { 0, 2, 3, 4, 5 }) Assert.Same(doc.Entities[i], result.Entities[i]);
    }

    [Fact]
    public void RejectsClustersShortEdgesLayerBoundariesAndNonEditableReferences()
    {
        var doc = new DrawingDocument([Line("a", 0, 1), Line("b", 1 + Gap, 4)]);
        var terms = new[] { "a" };
        var cases = new DrawingDocument[]
        {
            new([..doc.Entities, Line("c", 1 - Gap, 2)]),
            new([..doc.Entities, Line("c", 1 + 3 * Gap, 2)]),
            new([Line("a", 1 - Gap, 1), doc.Entities[1]]),
            new([doc.Entities[0].WithConstruction(true), doc.Entities[1]]),
            new(doc.Entities, [new SketchDimension("d", SketchDimensionKind.LinearDistance, terms, 1, isDriving: true)], []),
            new(doc.Entities, [], [new SketchConstraint("f", SketchConstraintKind.Fix, terms)]),
            DrawingLayerService.SetLayer(doc, new("0", IsLocked: true), "0"),
            DrawingLayerService.SetLayer(doc, new("0", IsHidden: true), "0"),
            DrawingLayerService.Move(DrawingLayerService.SetLayer(doc, new("other")), ["a"], "other"),
            DrawingLayerService.WithMetadata(doc, doc.Metadata with { Mode = DrawingDocumentMode.ReferenceOnly }),
            DrawingLayerService.WithMetadata(doc, doc.Metadata with { Patterns = [new() { SourceEntityIds = terms }] })
        };
        foreach (var input in cases)
        {
            var plan = GeometryRepairService.Scan(input, Tol);
            Assert.DoesNotContain(plan.Findings, hit => hit.CanApply);
            Assert.Throws<ArgumentException>(() => plan.Apply(input, [0]));
        }
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public void TrimsTinyClampedCubicSpansWithAnErrorBoundAndKeepsANativeSpline(bool reverse)
    {
        Point2[] points = [new(0, 0), new(.0000005, 0), new(.0000005001, 0), new(.002, 0), new(2, 0), new(3, 3)];
        double[] knots = [0, 0, 0, 0, .0003, .0005, 1, 1, 1, 1];
        if (reverse) { Array.Reverse(points); knots = knots.Reverse().Select(k => 1 - k).ToArray(); }
        var source = new SplineEntity(new("s"), 3, points, knots);
        var doc = new DrawingDocument([source]);
        var plan = GeometryRepairService.Scan(doc, Tol);
        var hit = Assert.Single(plan.Findings);
        Assert.Equal(RepairKind.RebuildSpline, hit.Kind);
        Assert.Equal((6, 4), hit.ControlCounts!.Value);
        Assert.InRange(hit.Amount, double.Epsilon, Tol);
        var result = plan.Apply(doc, [0]);
        var curve = Assert.IsType<SplineEntity>(Assert.Single(result.Entities));
        Assert.Equal(source.Id, curve.Id);
        Assert.Equal(points[0], curve.ControlPoints[0]);
        Assert.Equal(points[^1], curve.ControlPoints[^1]);
        Assert.Equal(4, curve.ControlPoints.Count);
        Assert.Equal(3, curve.Degree);
        Assert.Equal(0, curve.ControlPoints[reverse ? ^2 : 1].Y, 12);
        Assert.True(SketchDirectEditValidationService.TryValidate(doc, result, out var reason, true), reason);
        var reread = DxfDocumentReader.Read(DxfDocumentWriter.Write(result));
        Assert.IsType<SplineEntity>(Assert.Single(reread.Entities));
        Assert.Empty(GeometryRepairService.Scan(reread, Tol).Findings);
    }

    [Theory]
    [InlineData(0, 0, 1, 1)]
    [InlineData(1, 1, 1, 1)]
    [InlineData(1, 1, 2, 0)]
    public void SingleCubicWithCoincidentControlsStaysWithinTolerance(double x1, double y1, double x2, double y2)
    {
        var source = new SplineEntity(new("s"), 3, [new(0, 0), new(x1, y1), new(x2, y2), new(2, 0)], Cubic);
        var doc = new DrawingDocument([source]);
        var plan = GeometryRepairService.Scan(doc, Tol);
        var result = plan.Apply(doc, [0]);
        var changed = (SplineEntity)result.Entities[0];
        Assert.Empty(GeometryRepairService.Scan(result, Tol).Findings);
        Assert.Equal(source.ControlPoints[0], changed.ControlPoints[0]);
        Assert.Equal(source.ControlPoints[3], changed.ControlPoints[3]);
        foreach (var (before, after) in source.ControlPoints.Zip(changed.ControlPoints))
            Assert.True(double.Hypot(before.X - after.X, before.Y - after.Y) <= Tol);
    }

    [Fact]
    public void NearCollapsedNonzeroHandleKeepsOriginalDirectionAndEndpoint()
    {
        var curve = new SplineEntity(new("s"), 3, [new(0, 0), new(.000001, .000002), new(1, 0), new(2, 0)], Cubic);
        var doc = new DrawingDocument([curve]);
        var plan = GeometryRepairService.Scan(doc, Tol);
        var result = (SplineEntity)plan.Apply(doc, [0]).Entities[0];
        var handle = result.ControlPoints[1];
        Assert.Equal(2 * handle.X, handle.Y, 12);
        Assert.Equal(curve.ControlPoints[0], result.ControlPoints[0]);
        Assert.InRange(plan.Findings[0].Amount, 1e-6, Tol);
    }

    [Fact]
    public void IsolatedRepeatedInteriorControlsAreBoundedButAReversalIsReviewOnly()
    {
        foreach (var turningBack in new[] { false, true })
        {
            var curve = new SplineEntity(new("s"), 3, [new(0, 0), new(1, 0), new(2, 0),
                new(2, 0), new(turningBack ? 1 : 3, 1), new(4, 1)], [0, 0, 0, 0, .3, .6, 1, 1, 1, 1]);
            var doc = new DrawingDocument([curve]);
            var plan = GeometryRepairService.Scan(doc, Tol);
            var hit = Assert.Single(plan.Findings);
            Assert.Equal(!turningBack, hit.CanApply);
            if (turningBack) continue;
            var repaired = (SplineEntity)plan.Apply(doc, [0]).Entities[0];
            Assert.Equal(curve.Knots, repaired.Knots);
            Assert.NotEqual(repaired.ControlPoints[2], repaired.ControlPoints[3]);
            Assert.InRange(hit.Amount, 1e-6, Tol);
            foreach (var (a, b) in curve.GetSamplePoints().Zip(repaired.GetSamplePoints()))
                Assert.InRange(double.Hypot(a.X - b.X, a.Y - b.Y), 0, hit.Amount + 1e-12);
        }
    }

    [Fact]
    public void UnsupportedOrUnboundedSplinesAreReviewOnly()
    {
        Point2[] points = [new(0, 0), new(.0000001, 0), new(.0000002, 0), new(2, 1), new(3, 1)];
        double[] knots = [0, 0, 0, 0, .9, 1, 1, 1, 1];
        foreach (var curve in new[]
        {
            new SplineEntity(new("s"), 3, points, knots),
            new SplineEntity(new("s"), 3, [new(0, 0), new(.0000005, 0), new(.0000005001, 0),
                new(.002, 0), new(2, 1), new(3, 3)], [0, 0, 0, 0, .0003, .0005, 1, 1, 1, 1]),
            new SplineEntity(new("s"), 3, points, knots, [1, 1, 2, 3, 1]),
            new SplineEntity(new("s"), 3, points, knots, fitPoints: [new(0, 0), new(3, 1)]),
            new SplineEntity(new("s"), 2, points, [])
        })
        {
            var doc = new DrawingDocument([curve]);
            var plan = GeometryRepairService.Scan(doc, Tol);
            Assert.False(Assert.Single(plan.Findings).CanApply);
            Assert.Throws<ArgumentException>(() => plan.Apply(doc, [0]));
        }
    }

    [Fact]
    public void TolerancesUseDrawingUnitsAndRejectDangerousRanges()
    {
        var doc = Example();
        Assert.Equal(.00254, GeometryRepairService.DefaultTolerance(DrawingUnits.Millimeters), 10);
        Assert.Equal(Tol, GeometryRepairService.DefaultTolerance(DrawingUnits.Inches));
        Assert.Empty(GeometryRepairService.Scan(doc, Gap / 2).Findings);
        foreach (var invalid in new[] { -1d, 0d, .1d, double.NaN, double.PositiveInfinity })
            Assert.Throws<ArgumentOutOfRangeException>(() => GeometryRepairService.Scan(doc, invalid));
    }
}
