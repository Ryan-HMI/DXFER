using DXFER.Core.Documents;
using DXFER.Core.Geometry;
using DXFER.Core.Sketching;

namespace DXFER.Core.Operations;

public enum RepairKind { JoinEndpoints, MatchCurve, RebuildSpline }

public sealed record GeometryRepairFinding(RepairKind Kind, Point2 Location, string Layer, double Amount,
    string EntityId, string? OtherId, string? ReviewReason)
{
    public bool CanApply => Change is not null;
    public (Point2 First, Point2 Second)? Endpoints { get; init; }
    public (int Original, int Rebuilt)? ControlCounts { get; init; }
    internal Action<DrawingEntity[]>? Change { get; init; }
}

public sealed class GeometryRepairPlan
{
    private readonly DrawingDocument _source;
    public IReadOnlyList<GeometryRepairFinding> Findings { get; }

    internal GeometryRepairPlan(DrawingDocument source, List<GeometryRepairFinding> findings)
    {
        _source = source;
        Findings = findings.AsReadOnly();
    }

    public DrawingDocument Apply(DrawingDocument current, IEnumerable<int> selection)
    {
        if (!ReferenceEquals(current, _source))
            throw new ArgumentException("Drawing changed. Reopen Repair geometry.");
        var picks = selection.Distinct().ToArray();
        if (picks.Length == 0) return current;
        if (current.Metadata.Mode == DrawingDocumentMode.ReferenceOnly ||
            picks.Any(i => i < 0 || i >= Findings.Count || !Findings[i].CanApply))
            throw new ArgumentException("Selection contains a repair that cannot be applied.");

        // Compose both ends of an entity in a private copy. Each endpoint can
        // belong to only one join, and a spline rebuild owns the entire curve.
        var entities = current.Entities.ToArray();
        foreach (var i in picks) Findings[i].Change!(entities);
        return new DrawingDocument(entities, current.Dimensions, current.Constraints, current.Metadata);
    }
}

public static class GeometryRepairService
{
    private static double UnitScale(DrawingUnits units) => units == DrawingUnits.Millimeters ? 25.4 : 1;
    public static double DefaultTolerance(DrawingUnits units) => .0001 * UnitScale(units);
    public static double MaximumTolerance(DrawingUnits units) => .01 * UnitScale(units);
    public static double MinimumTolerance(DrawingUnits units) => .00000001 * UnitScale(units);

    private sealed record End(int Index, bool Start, Point2 Point, bool Anchor, string Layer, string? Blocked);

    public static GeometryRepairPlan Scan(DrawingDocument document, double tolerance)
    {
        var units = document.Metadata.Units;
        if (!double.IsFinite(tolerance) || tolerance < MinimumTolerance(units) || tolerance > MaximumTolerance(units))
            throw new ArgumentOutOfRangeException(nameof(tolerance));
        var findings = new List<GeometryRepairFinding>();
        if (document.Metadata.Mode == DrawingDocumentMode.ReferenceOnly) return new(document, findings);

        var ends = new List<End>();
        var layers = DrawingLayerService.GetLayers(document);
        var protectedIds = ProtectedIds(document);
        var epsilon = UnitScale(units) * 1e-9;
        for (var i = 0; i < document.Entities.Count; i++)
        {
            var entity = document.Entities[i];
            var id = entity.Id.Value;
            var name = DrawingLayerService.LayerName(document, id);
            var layer = layers[name];
            string? blocked = layer.IsHidden || layer.IsLocked ? "Hidden or locked layer"
                : protectedIds is null || protectedIds.Contains(id) ? "Sketch or pattern reference"
                : CutPathLengthService.IsExcluded(document, entity)
                    || name.Contains("BEND", StringComparison.OrdinalIgnoreCase)
                    || name.Contains("ETCH", StringComparison.OrdinalIgnoreCase) ? "Not cut geometry" : null;

            void Add(Point2 start, Point2 end, bool anchor = false)
            {
                if (!Finite(start) || !Finite(end) || (anchor && Distance(start, end) <= epsilon)) return;
                ends.Add(new(i, true, start, anchor, name, blocked));
                ends.Add(new(i, false, end, anchor, name, blocked));
            }

            switch (entity)
            {
                case LineEntity line:
                    Add(line.Start, line.End);
                    break;
                case PolylineEntity path:
                    Add(path.Vertices[0], path.Vertices[^1]);
                    break;
                case ArcEntity arc when arc.Radius > 0:
                    var arcEnds = arc.GetSamplePoints(1);
                    Add(arcEnds[0], arcEnds[^1], true);
                    break;
                case EllipseEntity ellipse:
                    var ellipseEnds = ellipse.GetSamplePoints(1);
                    if (ellipseEnds.Count == 2) Add(ellipseEnds[0], ellipseEnds[^1], true);
                    break;
                case SplineEntity spline:
                    var points = spline.ControlPoints;
                    var suspect = SplineRepair.ShortControlPair(spline, tolerance);
                    if (suspect >= 0)
                    {
                        var index = i;
                        var reason = blocked;
                        var bound = 0d;
                        SplineEntity? replacement = null;
                        if (reason is null)
                            replacement = SplineRepair.TryRebuild(spline, tolerance, out bound, out reason);
                        findings.Add(new(RepairKind.RebuildSpline, points[suspect], name, bound, id, null, reason)
                        {
                            ControlCounts = (points.Count, replacement?.ControlPoints.Count ?? points.Count),
                            Change = replacement is null ? null : entities => entities[index] = replacement
                        });
                        blocked ??= "Review spline first";
                    }
                    if (SplineRepair.CanMoveEnds(spline)) Add(points[0], points[^1]);
                    else
                    {
                        blocked ??= "Unsupported spline ends";
                        var samples = spline.GetSamplePoints();
                        if (samples.Count >= 2) Add(samples[0], samples[^1]);
                    }
                    break;
            }
        }
        FindJoins(document, ends, tolerance, epsilon, findings);
        return new(document, findings);
    }

    private static HashSet<string>? ProtectedIds(DrawingDocument document)
    {
        var ids = new HashSet<string>(StringComparer.Ordinal);
        var refs = document.Constraints.SelectMany(c => c.ReferenceKeys)
            .Concat(document.Dimensions.SelectMany(d => d.ReferenceKeys))
            .Concat(document.Metadata.Patterns.SelectMany(p => new[] { p.UDirectionReference, p.VDirectionReference, p.CenterPointId }).OfType<string>());
        foreach (var key in refs)
        {
            if (!SketchReference.TryParse(key, out var reference)) return null;
            ids.Add(reference.EntityId);
            ids.Add(key.Split('|', 2)[0]);
        }
        foreach (var pattern in document.Metadata.Patterns)
        {
            ids.UnionWith(pattern.SourceEntityIds);
            ids.UnionWith(pattern.Members.Select(m => m.EntityId));
        }
        return ids;
    }

    private static void FindJoins(DrawingDocument document, List<End> ends, double tolerance, double epsilon,
        List<GeometryRepairFinding> findings)
    {
        // Spatial buckets are only a broad phase. A proposal requires exactly
        // one neighbor in both directions, never a transitive proximity cluster.
        var grid = new Dictionary<(long X, long Y), List<int>>();
        (long X, long Y) Cell(Point2 p) => ((long)Math.Floor(p.X / tolerance), (long)Math.Floor(p.Y / tolerance));
        for (var i = 0; i < ends.Count; i++)
        {
            var key = Cell(ends[i].Point);
            if (!grid.TryGetValue(key, out var bucket)) grid[key] = bucket = [];
            bucket.Add(i);
        }

        (int Index, bool Ambiguous) Neighbor(int i)
        {
            var p = ends[i].Point;
            var (x, y) = Cell(p);
            var match = -1;
            for (var dx = -1; dx <= 1; dx++)
            for (var dy = -1; dy <= 1; dy++)
            {
                if (!grid.TryGetValue((x + dx, y + dy), out var candidates)) continue;
                foreach (var j in candidates)
                {
                    if (j == i || Distance(p, ends[j].Point) > tolerance) continue;
                    if (match >= 0) return (match, true);
                    match = j;
                }
            }
            return (match, false);
        }

        for (var i = 0; i < ends.Count; i++)
        {
            var (j, ambiguous) = Neighbor(i);
            if (j <= i) continue;
            var a = ends[i];
            var b = ends[j];
            var gap = Distance(a.Point, b.Point);
            if (gap <= epsilon || !a.Layer.Equals(b.Layer, StringComparison.OrdinalIgnoreCase)) continue;
            var first = document.Entities[a.Index];
            var second = document.Entities[b.Index];
            var reason = ambiguous || Neighbor(j) != (i, false) ? "Multiple nearby endpoints"
                : a.Blocked ?? b.Blocked;
            if (a.Anchor && b.Anchor) reason ??= "Two fixed curves";
            if (a.Index == b.Index && first is not PolylineEntity { Vertices.Count: >= 4 })
                reason ??= "Ends of one entity";
            var target = a.Anchor ? a.Point : b.Anchor ? b.Point
                : new Point2(a.Point.X + (b.Point.X - a.Point.X) / 2, a.Point.Y + (b.Point.Y - a.Point.Y) / 2);
            if (!HasRoom(first, a, gap) || !HasRoom(second, b, gap)) reason ??= "Short adjacent segment";

            findings.Add(new(a.Anchor || b.Anchor ? RepairKind.MatchCurve : RepairKind.JoinEndpoints,
                target, a.Layer, gap, first.Id.Value, second.Id.Value, reason)
            {
                Endpoints = (a.Point, b.Point),
                Change = reason is not null ? null : entities =>
                {
                    if (!a.Anchor) entities[a.Index] = WithEnd(entities[a.Index], a.Start, target);
                    if (!b.Anchor) entities[b.Index] = WithEnd(entities[b.Index], b.Start, target);
                }
            });
        }
    }

    private static bool HasRoom(DrawingEntity entity, End end, double gap) => entity switch
    {
        LineEntity line => Distance(line.Start, line.End) > gap * 4,
        PolylineEntity path => Distance(end.Point, path.Vertices[end.Start ? 1 : ^2]) > gap * 4,
        SplineEntity curve => Distance(curve.ControlPoints[end.Start ? 1 : ^2],
            curve.ControlPoints[end.Start ? 2 : ^3]) > gap * 4,
        _ => end.Anchor
    };

    private static DrawingEntity WithEnd(DrawingEntity entity, bool start, Point2 point) => entity switch
    {
        LineEntity line => start ? line with { Start = point } : line with { End = point },
        PolylineEntity path => path.WithVertex(start ? 0 : path.Vertices.Count - 1, point),
        SplineEntity spline => SplineRepair.WithEnd(spline, start, point),
        _ => throw new InvalidOperationException("Endpoint cannot move.")
    };

    private static bool Finite(Point2 p) => double.IsFinite(p.X) && double.IsFinite(p.Y);

    internal static double Distance(Point2 a, Point2 b) => double.Hypot(a.X - b.X, a.Y - b.Y);
}
