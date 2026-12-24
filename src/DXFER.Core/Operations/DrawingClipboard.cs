using DXFER.Core.Documents;
using DXFER.Core.Geometry;
using DXFER.Core.Sketching;

namespace DXFER.Core.Operations;

/// <summary>An independent selection snapshot. No document provenance, file handle or external links.</summary>
public sealed class DrawingClipboard
{
    private DrawingClipboard(DrawingDocument geometry, bool detached)
    {
        Geometry = geometry;
        HasExternalLinks = detached;
    }

    public DrawingDocument Geometry { get; }
    public bool HasExternalLinks { get; }

    public static bool TryCopy(DrawingDocument source, IEnumerable<string> keys,
        out DrawingClipboard? clipboard, out string reason)
    {
        clipboard = null;
        if (source.Metadata.Mode == DrawingDocumentMode.ReferenceOnly)
            return Refuse("Reference-only drawings cannot be copied.", out reason);

        var selection = keys.ToHashSet(StringComparer.Ordinal);
        // Clicking a standalone point yields a snap key, unlike a marquee.
        // A grip on a line or curve is not an independent point entity.
        foreach (var key in selection.ToArray())
            if (SketchReference.TryParseCanvasPointCoordinates(key, out var owner, out var label, out _)
                && label == "point" && source.Entities.Any(e => e is PointEntity && e.Id.Value == owner))
                selection.Add(owner);
        var whole = source.Entities.Where(e => selection.Contains(e.Id.Value)).ToList();
        var ids = whole.Select(e => e.Id.Value).ToHashSet(StringComparer.Ordinal);
        var styles = new Dictionary<string, DxfEntityStyle>(StringComparer.Ordinal);
        var layers = DrawingLayerService.GetLayers(source);
        var used = new Dictionary<string, DxfEntityStyle>(StringComparer.OrdinalIgnoreCase);
        foreach (var entity in whole)
            if (!CaptureStyle(entity.Id.Value, entity.Id.Value))
                return Refuse("Show and unlock the selected layers before copying.", out reason);

        // An individually picked edge is copied as a line, not the entire closed path.
        foreach (var key in selection)
        {
            if (!SketchReference.TryParse(key, out var edge) || !edge.IsEntity
                || !edge.SegmentIndex.HasValue || ids.Contains(edge.EntityId)) continue;
            if (DrawingPatternService.IsGeneratedMember(source, edge.EntityId))
                return Refuse("Select the complete pattern or copy an edge of its seed.", out reason);
            if (!SketchGeometryEditor.TryGetEntity(source.Entities, edge, out _, out var owner)
                || owner is not (PolylineEntity or PolygonEntity)
                || !SketchGeometryEditor.TryGetPoint(source.Entities,
                    new(edge.EntityId, SketchReferenceTarget.Start, edge.SegmentIndex), out var start)
                || !SketchGeometryEditor.TryGetPoint(source.Entities,
                    new(edge.EntityId, SketchReferenceTarget.End, edge.SegmentIndex), out var end))
                return Refuse("This edge is not a straight segment.", out reason);
            var id = EntityId.Create($"segment-{Guid.NewGuid():N}");
            if (!CaptureStyle(edge.EntityId, id.Value))
                return Refuse("Show and unlock the selected layers before copying.", out reason);
            whole.Add(new LineEntity(id, start, end, owner.IsConstruction));
        }
        if (whole.Count == 0)
            return Refuse("Select geometry to copy, not just a grip, dimension or constraint.", out reason);

        var patterns = new List<PatternDefinition>();
        foreach (var pattern in source.Metadata.Patterns)
        {
            if (!pattern.Members.Any(m => ids.Contains(m.EntityId))) continue;
            if (pattern.Members.Any(m => !ids.Contains(m.EntityId)) || !pattern.SourceEntityIds.All(ids.Contains)
                || pattern.CenterPointId is { } center && !ids.Contains(center)
                || pattern.UDirectionReference is { } u && !Includes(u)
                || pattern.VDirectionReference is { } v && !Includes(v))
                return Refuse("Select the entire pattern, including its sources and linked guides, or just the seed.", out reason);
            patterns.Add(pattern);
        }

        bool Includes(string key) => ids.Contains(DrawingPrepService.GetReferenceEntityId(key));
        var detached = source.Metadata.Patterns.Any(p => !patterns.Contains(p) && p.SourceEntityIds.Any(ids.Contains));
        bool Internal(IReadOnlyList<string> references)
        {
            if (references.Count != 0 && references.All(Includes)) return true;
            detached |= references.Any(Includes);
            return false;
        }

        var constraints = source.Constraints.Where(c => Internal(c.ReferenceKeys)).ToArray();
        var dimensions = source.Dimensions.Where(d => Internal(d.ReferenceKeys)).ToArray();
        if (constraints.Any(c => c.State == SketchConstraintState.Unsatisfied)
            || dimensions.Any(d => d.IsDriving && !SketchDimensionSolverService.IsDimensionSatisfied(source, d)))
            return Refuse("Resolve the selected geometry's failed constraints or dimensions before copying.", out reason);

        clipboard = new(new DrawingDocument(whole, dimensions, constraints, new DrawingDocumentMetadata
        {
            Units = source.Metadata.Units, Layers = used, EntityStyles = styles, Patterns = patterns
        }), detached);
        reason = string.Empty;
        return true;

        bool CaptureStyle(string owner, string copy)
        {
            var name = DrawingLayerService.LayerName(source, owner);
            var layer = layers[name];
            if (layer.IsHidden || layer.IsLocked) return false;
            used[name] = layer;
            styles[copy] = source.Metadata.EntityStyles.GetValueOrDefault(owner) ?? new(name, ColorNumber: 256);
            return true;
        }
    }

    public bool CanPaste(DrawingDocument target, out string reason)
    {
        if (target.Metadata.Mode == DrawingDocumentMode.ReferenceOnly)
            return Refuse("Reference-only drawing. Nothing pasted.", out reason);
        if (Geometry.Entities.Count > DrawingPatternService.MaxDocumentEntities - target.Entities.Count)
            return Refuse("This paste exceeds the drawing entity limit.", out reason);
        if ((target.Metadata.Units == DrawingUnits.Millimeters) != (Geometry.Metadata.Units == DrawingUnits.Millimeters))
            return Refuse("The drawings use different units. Nothing pasted.", out reason);
        var layers = DrawingLayerService.GetLayers(target);
        foreach (var name in Geometry.Metadata.Layers.Keys)
            if (layers.TryGetValue(name, out var layer) && (layer.IsLocked || layer.IsHidden))
                return Refuse($"Show and unlock layer {name} before pasting.", out reason);
        reason = string.Empty;
        return true;
    }

    public bool TryPaste(DrawingDocument target, Point2 delta, out DrawingDocument result, out string reason)
    {
        result = target;
        if (!CanPaste(target, out reason)) return false;
        var bounds = Geometry.GetBounds();
        if (!double.IsFinite(bounds.MinX + delta.X) || !double.IsFinite(bounds.MaxX + delta.X)
            || !double.IsFinite(bounds.MinY + delta.Y) || !double.IsFinite(bounds.MaxY + delta.Y))
            return Refuse("Invalid paste location.", out reason);

        var transform = Transform2.Translation(delta.X, delta.Y);
        var batch = Guid.NewGuid().ToString("N");
        var ids = Geometry.Entities.Select((e, i) => (e.Id.Value, Id: $"{e.Kind}-{batch}-{i}"))
            .ToDictionary(p => p.Value, p => p.Id, StringComparer.Ordinal);
        var patternIds = Geometry.Metadata.Patterns.Select((p, i) => (p.Id, New: $"pattern-{batch}-{i}"))
            .ToDictionary(p => p.Id, p => p.New, StringComparer.Ordinal);
        foreach (var pattern in Geometry.Metadata.Patterns)
            foreach (var member in pattern.Members)
                ids[member.EntityId] = DrawingPatternService.MemberId(patternIds[pattern.Id],
                    ids[member.SourceEntityId], member.Row, member.Column);
        var layers = new Dictionary<string, DxfEntityStyle>(target.Metadata.Layers, StringComparer.OrdinalIgnoreCase);
        var styles = new Dictionary<string, DxfEntityStyle>(target.Metadata.EntityStyles, StringComparer.Ordinal);
        var existing = DrawingLayerService.GetLayers(target);
        foreach (var (name, layer) in Geometry.Metadata.Layers)
            if (!existing.ContainsKey(name)) layers.Add(name, layer);
        foreach (var (id, style) in Geometry.Metadata.EntityStyles)
            styles.Add(ids[id], style);

        // Rewrite identities, canvas acquisition coordinates and label anchors together.
        string Map(string key)
        {
            if (SketchReference.TryParseCanvasPointCoordinates(key, out var owner, out var label, out var point))
            {
                var moved = point.Transform(transform);
                return FormattableString.Invariant($"{ids[owner]}|point|{label}|{moved.X:R}|{moved.Y:R}");
            }
            var id = DrawingPrepService.GetReferenceEntityId(key);
            return ids[id] + key[id.Length..];
        }

        var entities = Geometry.Entities.Select(e => e.Transform(transform) with { Id = EntityId.Create(ids[e.Id.Value]) });
        var constraints = Geometry.Constraints.Select((c, i) => new SketchConstraint($"constraint-{batch}-{i}",
            c.Kind, c.ReferenceKeys.Select(Map), c.State));
        var dimensions = Geometry.Dimensions.Select((d, i) => new SketchDimension($"dim-{batch}-{i}",
            d.Kind, d.ReferenceKeys.Select(Map), d.Value, d.Anchor?.Transform(transform), d.IsDriving));
        var patterns = Geometry.Metadata.Patterns.Select(p => p with
        {
            Id = patternIds[p.Id], SourceEntityIds = p.SourceEntityIds.Select(Map).ToArray(),
            Center = p.Center.Transform(transform), CenterPointId = p.CenterPointId is { } pivot ? ids[pivot] : null,
            UDirectionReference = p.UDirectionReference is { } u ? Map(u) : null,
            VDirectionReference = p.VDirectionReference is { } v ? Map(v) : null,
            Members = p.Members.Select(m => m with
                { SourceEntityId = ids[m.SourceEntityId], EntityId = ids[m.EntityId] }).ToArray()
        });
        var candidate = new DrawingDocument(target.Entities.Concat(entities), target.Dimensions.Concat(dimensions),
            target.Constraints.Concat(constraints), target.Metadata with
            {
                Layers = layers, EntityStyles = styles, Patterns = target.Metadata.Patterns.Concat(patterns).ToArray()
            });
        if (!DrawingPatternService.TryValidate(candidate, out reason)) return false;
        result = candidate;
        return true;
    }

    private static bool Refuse(string message, out string reason)
    {
        reason = message;
        return false;
    }
}
