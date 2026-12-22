using DXFER.Core.Documents;
using DXFER.Core.Geometry;
using static DXFER.Core.Operations.GeometryRepairService;

namespace DXFER.Core.Operations;

internal static class SplineRepair
{
    internal static bool CanMoveEnds(SplineEntity curve)
    {
        var knots = curve.Knots;
        var n = curve.ControlPoints.Count;
        return n >= 4 && curve.Degree >= 2 && curve.FitPoints.Count == 0 &&
            curve.StartTangentHandle is null && curve.EndTangentHandle is null &&
            curve.Weights.All(w => double.IsFinite(w) && w > 0) &&
            curve.ControlPoints.All(p => double.IsFinite(p.X) && double.IsFinite(p.Y)) &&
            knots.All(double.IsFinite) && knots[0] == knots[curve.Degree] && knots[n] == knots[^1] &&
            knots[curve.Degree + 1] > knots[0] && knots[n - 1] < knots[n] &&
            knots.Zip(knots.Skip(1)).All(pair => pair.First <= pair.Second);
    }

    internal static SplineEntity WithEnd(SplineEntity curve, bool start, Point2 point)
    {
        var points = curve.ControlPoints.ToArray();
        var i = start ? 0 : points.Length - 1;
        var j = start ? 1 : points.Length - 2;
        // Translate the adjacent handle with the endpoint to keep the tangent.
        points[j] = new(points[j].X + (point.X - points[i].X), points[j].Y + (point.Y - points[i].Y));
        points[i] = point;
        return new(curve.Id, curve.Degree, points, curve.Knots, curve.Weights, curve.IsConstruction);
    }

    internal static int ShortControlPair(SplineEntity curve, double tolerance)
    {
        for (var i = 0; i + 1 < curve.ControlPoints.Count; i++)
            if (Distance(curve.ControlPoints[i], curve.ControlPoints[i + 1]) <= tolerance / 10)
                return i;
        return -1;
    }

    internal static SplineEntity? TryRebuild(SplineEntity curve, double tolerance, out double bound, out string? reason)
    {
        bound = 0;
        reason = "Requires a clamped, unweighted control spline";
        if (curve.Degree != 3 || !CanMoveEnds(curve) || curve.Weights.Any(w => w != 1)) return null;
        var points = curve.ControlPoints.ToList();
        var knots = curve.Knots.ToList();
        reason = "No bounded spline repair";
        if (Distance(points[0], points[^1]) <= tolerance) return null;
        for (var i = 4; i <= points.Count; i++)
            if (knots[i] <= knots[i - 1]) return null;

        for (var direction = 0; direction < 2; direction++)
        {
            if (Math.Min(Distance(points[0], points[1]), Distance(points[1], points[2])) <= tolerance / 10)
                TrimTinyStart(points, knots, tolerance, ref bound);
            points.Reverse();
            knots.Reverse();
            for (var j = 0; j < knots.Count; j++) knots[j] = -knots[j];
        }

        SeparateCollapsedHandles(points, tolerance, ref bound);
        if (!(bound > 0 && bound <= tolerance)) return null;
        var result = new SplineEntity(curve.Id, curve.Degree, points, knots, curve.Weights.Take(points.Count));
        if (!CanMoveEnds(result) || ShortControlPair(result, tolerance) >= 0) return null;
        reason = null;
        return result;
    }

    private static void TrimTinyStart(List<Point2> p, List<double> k, double tolerance, ref double bound)
    {
        var original = p[0];
        var tangent = p[1] == original ? p[2] : p[1];
        if (tangent == original) return;
        var removed = 0d;
        var start = 0;
        // Insert the first interior knot twice (cubic de Boor subdivision).
        // [P0, P1, left, split] is the entire first Bezier span. Its convex
        // hull must fit in the tolerance ball, even between sampled points.
        while (p.Count - start > 4)
        {
            var dt = k[start + 4] - k[start + 3];
            var a = dt / (k[start + 5] - k[start + 3]);
            var b = dt / (k[start + 6] - k[start + 3]);
            var left = Lerp(p[start + 1], p[start + 2], a);
            var right = Lerp(p[start + 2], p[start + 3], b);
            var split = Lerp(left, right, a);
            var radius = Math.Max(Distance(original, p[start + 1]),
                Math.Max(Distance(original, left), Distance(original, split)));
            if (radius + bound > tolerance) break;
            removed = Math.Max(removed, radius);
            start++;
            p[start] = split;
            p[start + 1] = right;
        }
        if (start == 0) return;
        p.RemoveRange(0, start);
        k.RemoveRange(0, start);
        k[0] = k[1] = k[2] = k[3];

        // Keep the endpoint and original tangent. For fixed knots, the largest
        // control displacement bounds the remaining curve's displacement.
        var handle = Lerp(original, tangent, Distance(original, p[1]) / Distance(original, tangent));
        bound += Math.Max(removed, Distance(p[1], handle));
        p[0] = original;
        p[1] = handle;
    }

    private static void SeparateCollapsedHandles(List<Point2> p, double tolerance, ref double bound)
    {
        // Do not perturb overlapping neighborhoods or invent a direction at
        // a reversal. The convex-hull bound also holds for interior controls.
        var original = p.ToArray();
        var step = tolerance / 3;
        var shift = 0d;
        for (var i = 0; i + 1 < original.Length; i++)
        {
            var a = original[i];
            var b = original[i + 1];
            if (Distance(a, b) > tolerance / 10) continue;
            if (i > 0 && Distance(original[i - 1], a) <= 4 * step ||
                i + 2 < original.Length && Distance(b, original[i + 2]) <= 4 * step) continue;

            if (i == 0 || i + 2 == original.Length)
            {
                // Preserve even a very short tangent. Only an exactly zero
                // handle needs the next distinct control for its direction.
                var end = i == 0 ? 0 : original.Length - 1;
                var sign = i == 0 ? 1 : -1;
                var origin = original[end];
                var handle = original[end + sign];
                var neighbor = original[end + 2 * sign];
                var direction = origin == handle ? neighbor : handle;
                if (!Forward(origin, direction, origin, neighbor)) continue;
                p[end + sign] = Lerp(origin, direction, step / Distance(origin, direction));
            }
            else
            {
                var left = original[i - 1];
                var right = original[i + 2];
                if (!Forward(left, a, b, right)) continue;
                p[i] = Lerp(a, left, step / Distance(a, left));
                p[i + 1] = Lerp(b, right, step / Distance(b, right));
            }
            shift = Math.Max(shift, Math.Max(Distance(p[i], a), Distance(p[i + 1], b)));
        }
        bound += shift;

        static bool Forward(Point2 a, Point2 b, Point2 c, Point2 d) =>
            (b.X - a.X) * (d.X - c.X) + (b.Y - a.Y) * (d.Y - c.Y) >= 0;
    }

    private static Point2 Lerp(Point2 a, Point2 b, double t) =>
        new(a.X + (b.X - a.X) * t, a.Y + (b.Y - a.Y) * t);
}
