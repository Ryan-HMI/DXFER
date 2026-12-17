using DXFER.CadIO;
using DXFER.Core.Documents;
using FluentAssertions;

namespace DXFER.Core.Tests.CadIO;

public sealed class ProductionDxfMetadataTests
{
    private const string Extension = "102\n{ACAD_XDICTIONARY\n360\nB\n102\n}\n";
    private const string Line = "0\nLINE\n5\nA\n" + Extension + "8\nCUT\n10\n0\n20\n0\n11\n6\n21\n6\n";
    private const string Dictionary = "0\nDICTIONARY\n5\nB\n330\nA\n100\nAcDbDictionary\n280\n1\n281\n1\n3\nbtDetId\n360\nC\n";
    private const string Leaf = "0\nXRECORD\n5\nC\n102\n{ACAD_REACTORS\n330\nB\n102\n}\n330\nB\n100\nAcDbXrecord\n280\n1\n1000\npart-detail\n";
    private const string Font = "0\nTABLE\n2\nSTYLE\n5\n10\n70\n1\n0\nSTYLE\n5\n11\n330\n10\n100\nAcDbSymbolTableRecord\n100\nAcDbTextStyleTableRecord\n2\nStandard\n1001\nACAD\n1000\nVerdana\n1071\n34\n0\nENDTAB\n";
    private static string Dxf(string entities = Line, string objects = Dictionary + Leaf, string tables = "") =>
        "0\nSECTION\n2\nHEADER\n9\n$INSUNITS\n70\n1\n0\nENDSEC\n"
        + (tables.Length == 0 ? "" : "0\nSECTION\n2\nTABLES\n" + tables + "0\nENDSEC\n")
        + "0\nSECTION\n2\nENTITIES\n" + entities + "0\nENDSEC\n"
        + "0\nSECTION\n2\nOBJECTS\n" + objects + "0\nENDSEC\n0\nEOF\n";

    [Theory]
    [InlineData("")]
    [InlineData("CLOSED_FILLED")]
    [InlineData("A")]
    public void DimensionStyleLegacyArrowNameIsNotAnObjectHandle(string arrowName)
    {
        var table = "0\nTABLE\n2\nDIMSTYLE\n5\n20\n70\n1\n0\nDIMSTYLE\n105\n21\n330\n20\n"
            + "100\nAcDbSymbolTableRecord\n100\nAcDbDimStyleTableRecord\n2\nSTANDARD\n70\n0\n5\n"
            + arrowName + "\n0\nENDTAB\n";
        var source = Dxf(tables: table);
        var prepared = ProductionDxfPreparation.Prepare(source);
        prepared.Document.Entities.Should().ContainSingle();
        prepared.PreparedText.Should().Contain(table);
        source.Should().Be(Dxf(tables: table));
        Refused(Dxf(tables: table.Replace("105\n21", "105\nA")));
        Refused(Dxf(tables: table.Replace("105\n21", "105\n21\n105\n22")));
        Refused(Dxf(tables: table.Replace("70\n0\n5\n", "70\n0\n340\nA\n5\n")));
    }

    [Theory]
    [InlineData("AC1012")]
    [InlineData("AC1014")]
    public void LegacyXrecordsWithoutCloningFlagStillValidateTheirPayload(string version)
    {
        var leaf = Leaf.Replace("AcDbXrecord\n280\n1\n", "AcDbXrecord\n");
        var source = Dxf(objects: Dictionary + leaf).Replace("2\nHEADER\n", $"2\nHEADER\n9\n$ACADVER\n1\n{version}\n");
        var prepared = ProductionDxfPreparation.Prepare(source);
        prepared.Document.Entities.Should().ContainSingle();
        prepared.PreparedText.Should().NotContain("btDetId");
        Refused(source.Replace("1000\npart-detail", "340\nA"));
        Refused(source.Replace("btDetId", "UnknownConstraint"));
        Refused(source.Replace("AcDbXrecord\n", "AcDbXrecord\n280\n9\n"));
        Refused(source.Replace("AcDbXrecord\n", "AcDbXrecord\n280\ninvalid\n"));
        Refused(source.Replace("AcDbXrecord\n", "AcDbXrecord\n280\n1\n280\n1\n"));
        Refused(source.Replace($"9\n$ACADVER\n1\n{version}\n", ""));
        Refused(source.Replace(version, "AC1015"));
        Refused(source.Replace(version, version + "\n9\n$ACADVER\n1\nAC1014"));
        Refused(source.Replace(version, version + "\n9\n$ACADVER\n1\nAC1015"));
    }

    [Fact]
    public void LegacyRoundtripXrecordRetainsPayloadWithoutCloningFlag()
    {
        var tables = "0\nTABLE\n2\nVPORT\n5\n20\n102\n{ACAD_XDICTIONARY\n360\n21\n102\n}\n330\n0\n100\nAcDbSymbolTable\n70\n0\n0\nENDTAB\n";
        var objects = "0\nDICTIONARY\n5\n21\n330\n20\n100\nAcDbDictionary\n3\nacad_xrec_roundtrip\n360\n22\n"
            + "0\nXRECORD\n5\n22\n330\n21\n100\nAcDbXrecord\n102\nVTR_DEFAULTLIGHTING\n70\n1\n340\n0\n";
        var source = Dxf(objects: Dictionary + Leaf + objects, tables: tables)
            .Replace("2\nHEADER\n", "2\nHEADER\n9\n$ACADVER\n1\nAC1014\n");
        ProductionDxfPreparation.Prepare(source).PreparedText.Should().Contain(objects);
        Refused(source.Replace("340\n0", "340\nA"));
        Refused(source.Replace("acad_xrec_roundtrip", "unknown_constraint"));
        Refused(source.Replace("70\n1\n340\n0", "310\nABCD\n340\n0"));
    }

    [Fact]
    public void ScalarExtensionOwnershipAndFontMetadataDoNotBlockGeometry()
    {
        var source = Dxf(tables: Font);
        var prepared = ProductionDxfPreparation.Prepare(source);
        prepared.Document.Entities.Should().ContainSingle().Which.Should().BeOfType<LineEntity>();
        prepared.Document.GetBounds().Width.Should().Be(6);
        prepared.Document.GetBounds().Height.Should().Be(6);
        prepared.PreparedText.Should().Contain(Font).And.NotContain("ACAD_XDICTIONARY").And.NotContain("btDetId");
        prepared.Document.Metadata.Warnings.Should().Contain(w => w.Code == "production-metadata-removed");
        source.Should().Be(Dxf(tables: Font));
        ProductionDxfPreparation.Prepare(prepared.PreparedText).PreparedText.Should().Be(prepared.PreparedText);
    }

    [Fact]
    public void OnshapeEntityColorAcceptsOnlyAnOwnedRgbScalar()
    {
        var source = Dxf(objects: Dictionary.Replace("btDetId", "btColor") + Leaf.Replace("1000\npart-detail", "1071\n5064771"));
        ProductionDxfPreparation.Prepare(source).Document.Entities.Should().ContainSingle();
        Refused(source.Replace("5064771", "16777216"));
        Refused(source.Replace("1071\n5064771", "340\nA"));
    }

    [Theory]
    [InlineData("btDetId")]
    [InlineData("btPartId")]
    [InlineData("btUnflattenedPartId")]
    [InlineData("btOwnerFaceId_")]
    public void ScalarIdsAreNotInterpretedAsDxfHandles(string key)
    {
        var source = Dxf(objects: Dictionary.Replace("btDetId", key) + Leaf.Replace("part-detail", "A"));
        ProductionDxfPreparation.Prepare(source).Document.Entities.Should().ContainSingle();
    }

    [Theory]
    [InlineData("BTDETID", "1000\npart-detail\n")]
    [InlineData("BTPARTID", "1000\npart-detail\n")]
    [InlineData("BTUNFLATTENEDPARTID", "1000\npart-detail\n")]
    [InlineData("BTOWNERFACEID_", "1000\npart-detail\n")]
    [InlineData("BTBENDANGLE", "40\n1.570796326794897\n")]
    [InlineData("BTBENDOBJECTID", "1000\nfeature.derive.merge.bend_2.4\n")]
    [InlineData("BTBENDRADIUS", "40\n0.075\n")]
    [InlineData("BTBENDISUP", "290\n1\n")]
    [InlineData("BTISBEND", "290\n1\n")]
    public void OnshapeDictionaryKeysAcceptExporterCaseVariants(string key, string payload)
    {
        foreach (var variant in new[] { key, key.ToLowerInvariant() })
        {
            var bend = Line.Replace("8\nCUT", "8\nSHEETMETAL_BEND_LINES_UP");
            var cut = "0\nLINE\n5\nD\n8\nCUT\n10\n0\n20\n0\n11\n8\n21\n4\n";
            var objects = Dictionary.Replace("btDetId", variant) + Leaf.Replace("1000\npart-detail\n", payload);
            var source = Dxf(bend + cut, objects);
            var prepared = ProductionDxfPreparation.Prepare(source);

            prepared.Document.Entities.Should().ContainSingle().Which.Should().BeOfType<LineEntity>();
            prepared.Document.GetBounds().Width.Should().Be(8);
            prepared.Document.GetBounds().Height.Should().Be(4);
            prepared.Cleanup.CleanupLayersRemoved.Should().Be(1);
            prepared.PreparedText.Should().NotContain(variant).And.NotContain("ACAD_XDICTIONARY");
            ProductionDxfPreparation.Prepare(prepared.PreparedText).PreparedText.Should().Be(prepared.PreparedText);
            source.Should().Be(Dxf(bend + cut, objects));

            Refused(Dxf(bend + cut, Dictionary.Replace("btDetId", variant) + Leaf.Replace("1000\npart-detail\n", "340\nD\n")));
            if (key.StartsWith("BTBEND", StringComparison.Ordinal) || key == "BTISBEND")
                Refused(Dxf(Line + cut, objects));
        }
    }

    [Theory]
    [InlineData("BTARCONSURFACERADIUS")]
    [InlineData("btarconsurfaceradius")]
    public void CircularRadiusCaseVariantsStillRequireMatchingGeometry(string key)
    {
        var circle = "0\nCIRCLE\n5\nA\n" + Extension + "8\nCUT\n10\n2\n20\n3\n40\n0.3125\n";
        var objects = Dictionary.Replace("btDetId", key) + Leaf.Replace("1000\npart-detail", "40\n0.3125");
        var prepared = ProductionDxfPreparation.Prepare(Dxf(circle, objects));
        prepared.Document.Entities.OfType<CircleEntity>().Single().Radius.Should().Be(0.3125);
        Refused(Dxf(circle, objects.Replace("40\n0.3125", "40\n0.5")));
    }

    [Theory]
    [InlineData("btBendAngle", "40\n1.570796326794897\n")]
    [InlineData("btBendObjectId", "1000\nfeature.derive.merge.bend_2.4\n")]
    [InlineData("btBendRadius", "40\n0.075\n")]
    [InlineData("btBendRadius", "40\n0\n")]
    [InlineData("btBendIsUp", "290\n0\n")]
    [InlineData("btBendIsUp", "290\n1\n")]
    [InlineData("btIsBend", "290\n1\n")]
    public void KnownBendAnnotationsAllowExistingBendLayerCleanup(string key, string payload)
    {
        var bend = Line.Replace("8\nCUT", "8\nSHEETMETAL_BEND_LINES_DOWN");
        var cut = "0\nLINE\n5\nD\n8\nCUT\n10\n0\n20\n0\n11\n8\n21\n4\n";
        var objects = Dictionary.Replace("btDetId", key) + Leaf.Replace("1000\npart-detail\n", payload);
        var source = Dxf(bend + cut, objects);
        var original = source;

        var result = ProductionDxfPreparation.Prepare(source);

        source.Should().Be(original);
        result.Document.Entities.Should().ContainSingle().Which.Should().BeOfType<LineEntity>();
        result.Document.GetBounds().Width.Should().Be(8);
        result.Document.GetBounds().Height.Should().Be(4);
        result.Cleanup.CleanupLayersRemoved.Should().Be(1);
        result.PreparedText.Should().NotContain(key).And.NotContain("ACAD_XDICTIONARY");
        ProductionDxfPreparation.Prepare(result.PreparedText).PreparedText.Should().Be(result.PreparedText);
        Refused(Dxf(Line + cut, objects));
    }

    [Theory]
    [InlineData("btBendAngle", "40\nNaN\n")]
    [InlineData("btBendObjectId", "1005\nD\n")]
    [InlineData("btBendObjectId", "1000\n\n")]
    [InlineData("btBendObjectId", "1000\nfeature\n340\nD\n")]
    [InlineData("btBendAngle", "40\nInfinity\n")]
    [InlineData("btBendAngle", "1000\n1.57\n")]
    [InlineData("btBendRadius", "40\n-0.1\n")]
    [InlineData("btBendIsUp", "290\n2\n")]
    [InlineData("btIsBend", "290\n0\n")]
    [InlineData("btBendRadius", "1005\nD\n")]
    [InlineData("btBendRadius", "340\nD\n")]
    [InlineData("btBendRadius", "40\n0.075\n40\n0.1\n")]
    [InlineData("btUnknownBendConstraint", "40\n1\n")]
    public void UnsafeOrUnknownBendAnnotationsStillRefuse(string key, string payload)
    {
        var bend = Line.Replace("8\nCUT", "8\nSHEETMETAL_BEND_LINES_UP");
        var cut = "0\nLINE\n5\nD\n8\nCUT\n10\n0\n20\n0\n11\n8\n21\n4\n";
        var objects = Dictionary.Replace("btDetId", key) + Leaf.Replace("1000\npart-detail\n", payload);
        Refused(Dxf(bend + cut, objects));
    }

    [Fact]
    public void BendAnnotationsDoNotAllowReferencedBendDeletion()
    {
        var bend = Line.Replace("8\nCUT", "8\nSHEETMETAL_BEND_LINES_UP");
        var cut = "0\nLINE\n5\nD\n8\nCUT\n10\n0\n20\n0\n11\n8\n21\n4\n";
        var objects = Dictionary.Replace("btDetId", "btIsBend") + Leaf.Replace("1000\npart-detail\n", "290\n1\n");
        Refused(Dxf(bend + cut + "340\nA\n", objects));
        Refused(Dxf(bend + cut, objects.Replace("330\nA", "330\nD")));
        Refused(Dxf(bend.Replace("8\nSHEETMETAL_BEND_LINES_UP", "8\nSHEETMETAL_BEND_LINES_UP\n8\nCUT") + cut, objects));
    }

    [Theory]
    [InlineData("ARC")]
    [InlineData("CIRCLE")]
    public void CircularRadiusMetadataMustAgreeWithGeometry(string entityType)
    {
        var entity = $"0\n{entityType}\n5\nA\n" + Extension + "8\nCUT\n10\n0\n20\n0\n40\n1\n"
            + (entityType == "ARC" ? "50\n0\n51\n90\n" : "");
        var objects = Dictionary.Replace("btDetId", "btArcOnSurfaceRadius") + Leaf.Replace("1000\npart-detail", "40\n1.0");
        var prepared = ProductionDxfPreparation.Prepare(Dxf(entity, objects));
        prepared.Document.Entities.Should().ContainSingle().Which.GetType().Should()
            .Be(entityType == "ARC" ? typeof(ArcEntity) : typeof(CircleEntity));
        Refused(Dxf(entity, objects.Replace("40\n1.0", "40\n2.0")));
        Refused(Dxf(Line, objects));
    }

    [Theory]
    [InlineData("0.3125", false)]
    [InlineData("0.2500000000000001", false)]
    [InlineData("0.025", false)]
    [InlineData("0.01", true)]
    public void CircleRadiusMetadataPreservesGeometryAndSmallHolePolicy(string radius, bool removed)
    {
        var circle = "0\nCIRCLE\n5\nA\n" + Extension + $"8\nCUT\n10\n2\n20\n3\n40\n{radius}\n";
        var retained = "0\nLINE\n5\nD\n8\nCUT\n10\n0\n20\n0\n11\n6\n21\n6\n";
        var objects = Dictionary.Replace("btDetId", "btArcOnSurfaceRadius") + Leaf.Replace("1000\npart-detail", $"40\n{radius}");
        var source = Dxf(retained + circle, objects);
        var prepared = ProductionDxfPreparation.Prepare(source);
        prepared.Cleanup.SmallCirclesRemoved.Should().Be(removed ? 1 : 0);
        prepared.Document.Entities.OfType<CircleEntity>().Should().HaveCount(removed ? 0 : 1);
        if (!removed)
        {
            var expectedRadius = double.Parse(radius, System.Globalization.CultureInfo.InvariantCulture);
            prepared.Document.Entities.OfType<CircleEntity>().Single().Radius.Should().Be(expectedRadius);
            var reopened = ProductionDxfPreparation.Prepare(DxfDocumentWriter.Write(prepared.Document));
            var kept = reopened.Document.Entities.OfType<CircleEntity>().Single();
            kept.Radius.Should().BeApproximately(expectedRadius, 1e-12);
            kept.Center.X.Should().Be(2);
            kept.Center.Y.Should().Be(3);
        }
        prepared.PreparedText.Should().NotContain("btArcOnSurfaceRadius").And.NotContain("ACAD_XDICTIONARY");
        source.Should().Be(Dxf(retained + circle, objects));
    }

    [Theory]
    [InlineData("40\n0\n")]
    [InlineData("40\nNaN\n")]
    [InlineData("40\nInfinity\n")]
    [InlineData("40\n0.3125\n40\n0.3125\n")]
    [InlineData("1005\nA\n")]
    [InlineData("340\nA\n")]
    public void CircleRadiusMetadataStillRejectsInvalidOrReferencedPayloads(string payload)
    {
        var circle = "0\nCIRCLE\n5\nA\n" + Extension + "8\nCUT\n10\n2\n20\n3\n40\n0.3125\n";
        var objects = Dictionary.Replace("btDetId", "btArcOnSurfaceRadius") + Leaf.Replace("1000\npart-detail\n", payload);
        Refused(Dxf(circle, objects));
    }

    private const string RegionPayload = "4528000000000000000000280000000000000000001010";
    private const string R14RegionPayload = "45280000000000000000002800000000000000000000";

    private static string CenterMarkSource(string layer = "SHEETMETAL_FORM_CENTERMARKS", bool r14 = false)
    {
        const string classes = "0\nSECTION\n2\nCLASSES\n0\nCLASS\n1\nXRECORD\n2\nAcDbXrecord\n"
            + "3\nObjectDBX Classes\n90\n0\n280\n0\n281\n0\n0\nENDSEC\n";
        static string Proxy(string handle, string data) =>
            "0\nACAD_PROXY_OBJECT\n5\n" + handle + "\n102\n{ACAD_REACTORS\n330\nB\n102\n}\n330\nB\n"
            + "100\nAcDbProxyObject\n90\n499\n91\n500\n" + data + "\n";
        var proxy = Proxy("D", r14 ? "93\n170\n310\n" + R14RegionPayload : "95\n23\n70\n0\n93\n180\n310\n" + RegionPayload);
        var dictionary = Dictionary.Replace("btDetId", "btIsCenterline") + "3\nbtEndPointsRegionIndices\n360\nD\n";
        if (r14) dictionary = dictionary.Replace("281\n1\n", "").Replace("btIsCenterline", "BTISCENTERLINE")
            .Replace("btEndPointsRegionIndices", "BTENDPOINTSREGIONINDICES");
        var flag = r14 ? Proxy("C", "93\n34\n310\n40C8804040") : Leaf.Replace("1000\npart-detail", "290\n1");
        var mark = Line.Replace("8\nCUT", "100\nAcDbEntity\n8\n" + layer + "\n100\nAcDbLine");
        const string cut = "0\nCIRCLE\n5\nE\n8\nCUT\n10\n1\n20\n1\n40\n0.5\n";
        return Dxf(mark + cut, dictionary + flag + proxy)
            .Replace("2\nHEADER\n", "2\nHEADER\n9\n$ACADVER\n1\n" + (r14 ? "AC1014" : "AC1015") + "\n")
            .Replace("0\nSECTION\n2\nENTITIES", classes + "0\nSECTION\n2\nBLOCKS\n0\nENDSEC\n0\nSECTION\n2\nENTITIES");
    }

    [Theory]
    [InlineData("SHEETMETAL_FORM_CENTERMARKS", false)]
    [InlineData("sheetmetal_form_centermark", false)]
    [InlineData("SHEETMETAL_FORM_CENTERMARK", true)]
    public void OnshapeCenterMarkIsNeitherACutNorABoundsInput(string layer, bool r14)
    {
        var source = CenterMarkSource(layer, r14).Replace("\n", "\r\n");
        var prepared = ProductionDxfPreparation.Prepare(source);
        prepared.Document.Entities.Should().ContainSingle().Which.Should().BeOfType<CircleEntity>();
        prepared.Document.GetBounds().Width.Should().Be(1);
        prepared.Document.GetBounds().Height.Should().Be(1);
        prepared.Cleanup.CleanupLayersRemoved.Should().Be(1);
        prepared.PreparedText.ToUpperInvariant().Should().NotContain("BTISCENTERLINE").And.NotContain("BTENDPOINTSREGIONINDICES")
            .And.NotContain("ACAD_XDICTIONARY").And.NotContain("ACAD_PROXY_OBJECT");
        ProductionDxfPreparation.Prepare(prepared.PreparedText).PreparedText.Should().Be(prepared.PreparedText);
    }

    [Fact]
    public void R14CenterMarksRequireBothExactXrecordProxies()
    {
        var source = CenterMarkSource("SHEETMETAL_FORM_CENTERMARK", r14: true);
        Refused(CenterMarkSource("CUT", r14: true));
        Refused(source.Replace("AC1014", "AC1015"));
        Refused(source.Replace("AC1014", "AC1012"));
        Refused(source.Replace("34\n310", "33\n310"));
        Refused(source.Replace("40C8804040", "40C8804000"));
        Refused(source.Replace(R14RegionPayload, R14RegionPayload + "\n340\nE"));
        Refused(source.Replace("170\n310", "180\n310"));
        Refused(source.Replace("2\nAcDbXrecord", "2\nAcDbEntity"));
    }

    [Fact]
    public void CenterMarkMetadataMustDescribeOnlyTheOwnedNonCutLine()
    {
        var source = CenterMarkSource();
        foreach (var layer in new[] { "CUT", "SHEETMETAL_CUT_LINES", "SHEETMETAL_FORM_CENTERMARKS_2", "BEND", "SHEETMETAL_FORM_TEAR" })
            Refused(CenterMarkSource(layer));
        Refused(source.Replace("0\nLINE\n", "0\nCIRCLE\n"));
        Refused(source.Replace("AC1015", "AC1014"));
        Refused(source.Replace("AC1015", "AC1027"));
        Refused(source.Replace("AcDbDictionary\n280\n1", "AcDbDictionary\n280\n0"));
        Refused(source.Replace("AcDbXrecord\n280\n1", "AcDbXrecord\n280\n4"));
        Refused(source.Replace("btIsCenterline\n360\nC", "btIsCenterline\n350\nC"));
        Refused(source.Replace("btEndPointsRegionIndices\n360\nD", "btEndPointsRegionIndices\n360\nC"));
        Refused(source.Replace("330\nB\n100\nAcDbXrecord", "330\nE\n100\nAcDbXrecord"));
        Refused(source.Replace("290\n1", "290\n0"));
        Refused(source.Replace("3\nbtIsCenterline\n360\nC\n", "").Replace(
            Leaf.Replace("1000\npart-detail", "290\n1"), ""));
        Refused(source.Replace("btEndPointsRegionIndices", "UnknownConstraint"));
        Refused(source.Replace("330\nB\n100\nAcDbProxyObject", "330\nE\n100\nAcDbProxyObject"));
        Refused(source.Replace("1\nXRECORD", "1\nUNKNOWN"));
        Refused(source.Replace("2\nAcDbXrecord", "2\nAcDbEntity"));
        Refused(source.Replace("281\n0\n0\nENDSEC", "281\n1\n0\nENDSEC"));
        Refused(source.Replace("91\n500", "91\n501"));
        Refused(source.Replace("93\n180", "93\n179"));
        Refused(source.Replace(RegionPayload, RegionPayload[..^2] + "FF"));
        Refused(source.Replace(RegionPayload, RegionPayload + "\n340\nE"));
        Refused(source.Replace("40\n0.5", "40\n0.5\n340\nD"));
    }

    [Fact]
    public void MetadataDoesNotProtectSmallHolesOrLouverTearsFromCleanup()
    {
        var retained = "0\nLINE\n5\nD\n8\nCUT\n10\n-5\n20\n-5\n11\n10\n21\n-5\n";
        var circle = "0\nCIRCLE\n5\nA\n" + Extension + "8\nCUT\n10\n8\n20\n8\n40\n0.01\n";
        var small = ProductionDxfPreparation.Prepare(Dxf(retained + circle));
        small.Cleanup.SmallCirclesRemoved.Should().Be(1);
        small.Document.Entities.Should().ContainSingle();
        small.PreparedText.Should().NotContain("btDetId");

        var tear = Line.Replace("8\nCUT", "8\nSHEETMETAL_FORM_TEAR").Replace("11\n6\n21\n6", "11\n3\n21\n0");
        var louver = ProductionDxfPreparation.Prepare(Dxf(retained + tear));
        louver.Cleanup.TearSlotsCreated.Should().Be(1);
        louver.Document.Entities.OfType<ArcEntity>().Should().HaveCount(2);
    }

    [Fact]
    public void SourceGeometryAndNativeIntentAreValidatedBeforeMetadataCanBeDiscarded()
    {
        Refused(Dxf(Line.Replace("20\n0", "20\nNaN")));
        foreach (var source in new[] { Dxf(objects: Dictionary + Leaf.Replace("part-detail", "DXFER_NATIVE_V1")),
            Dxf(tables: Font.Replace("Verdana", "DXFER_NATIVE_V1")) })
        {
            Action prepare = () => ProductionDxfPreparation.Prepare(source);
            prepare.Should().Throw<ProductionDxfPreparationException>().WithMessage("*native DXFER constraints*");
        }
    }

    [Theory]
    [InlineData("1005\nA\n")]
    [InlineData("340\nA\n")]
    [InlineData("330\nA\n")]
    [InlineData("10\n1\n20\n2\n")]
    [InlineData("310\nABCD\n")]
    public void TypedReferencesAndCoordinateOrOpaquePayloadsAreNotScalarMetadata(string payload) =>
        Refused(Dxf(objects: Dictionary + Leaf.Replace("1000\npart-detail\n", payload)));

    [Theory]
    [InlineData("missing")]
    [InlineData("owner")]
    [InlineData("reactor")]
    [InlineData("duplicate-handle")]
    [InlineData("duplicate-key")]
    [InlineData("cycle")]
    [InlineData("unknown-key")]
    [InlineData("extra-payload")]
    [InlineData("dangling-external")]
    [InlineData("external-leaf-reference")]
    [InlineData("hidden-header-reference")]
    [InlineData("shared-leaf")]
    [InlineData("missing-close")]
    public void AmbiguousOrUnknownExtensionGraphsFailClosed(string failure)
    {
        var source = failure switch
        {
            "missing" => Dxf(objects: Dictionary),
            "owner" => Dxf(objects: Dictionary.Replace("330\nA", "330\nD") + Leaf),
            "reactor" => Dxf(objects: Dictionary + Leaf.Replace("{ACAD_REACTORS\n330\nB", "{ACAD_REACTORS\n330\nA")),
            "duplicate-handle" => Dxf(objects: Dictionary + Leaf + Leaf),
            "duplicate-key" => Dxf(objects: Dictionary + "3\nbtDetId\n360\nC\n" + Leaf),
            "cycle" => Dxf(objects: Dictionary.Replace("360\nC", "360\nB") + Leaf),
            "unknown-key" => Dxf(objects: Dictionary.Replace("btDetId", "ConstraintExpression") + Leaf),
            "extra-payload" => Dxf(objects: Dictionary + Leaf + "1000\nanother\n"),
            "dangling-external" => Dxf(Line + "340\nDEAD\n"),
            "hidden-header-reference" => Dxf(objects: Dictionary + Leaf.Replace("100\nAcDbXrecord", "340\nA\n100\nAcDbXrecord")),
            "shared-leaf" => Dxf(objects: Dictionary + "3\nbtPartId\n360\nC\n" + Leaf),
            "missing-close" => Dxf(Line.Replace("360\nB\n102\n}\n", "360\nB\n")),
            _ => Dxf(Line + "340\nC\n")
        };
        Refused(source);
    }

    [Theory]
    [InlineData("102\n{ACAD_REACTORS\n330\nA\n102\n}\n")]
    [InlineData("1001\nAPP\n1005\nA\n")]
    [InlineData("340\nA\n")]
    [InlineData("330\nA\n")]
    public void RetainedEntityAssociationsStillBlockImport(string association) =>
        Refused(Dxf(Line + "0\nLINE\n5\nD\n" + association + "10\n0\n20\n1\n11\n6\n21\n1\n"));

    [Fact]
    public void UnrecognizedObjectsAndFontApplicationDataRemainBlocked()
    {
        Refused(Dxf(objects: Dictionary + Leaf + "0\nACDBASSOCNETWORK\n5\nD\n330\n0\n"));
        Refused(Dxf(tables: Font.Replace("1001\nACAD", "1001\nUNKNOWN")));
        Refused(Dxf(tables: Font.Replace("1071\n34", "1005\nA")));
    }

    [Fact]
    public void PlainLayoutStyleAndOwnedRoundtripDataArePreservedInWorkingCopy()
    {
        var tables = "0\nTABLE\n2\nVPORT\n5\n20\n102\n{ACAD_XDICTIONARY\n360\n21\n102\n}\n330\n0\n100\nAcDbSymbolTable\n70\n0\n0\nENDTAB\n";
        var background = "0\nDICTIONARY\n5\n21\n330\n20\n100\nAcDbDictionary\n3\nACAD_XREC_ROUNDTRIP\n360\n22\n"
            + "0\nXRECORD\n5\n22\n102\n{ACAD_REACTORS\n330\n21\n102\n}\n330\n21\n100\nAcDbXrecord\n280\n1\n102\nVTR_DEFAULTLIGHTING\n70\n1\n340\n0\n"
            + "0\nDICTIONARY\n5\n30\n330\n0\n100\nAcDbDictionary\n3\nACAD_LAYOUT\n350\n31\n"
            + "0\nDICTIONARY\n5\n31\n102\n{ACAD_REACTORS\n330\n30\n102\n}\n330\n30\n100\nAcDbDictionary\n3\nModel\n350\n32\n"
            + "0\nLAYOUT\n5\n32\n330\n31\n100\nAcDbPlotSettings\n1\n\n100\nAcDbLayout\n1\nModel\n";
        var prepared = ProductionDxfPreparation.Prepare(Dxf(objects: Dictionary + Leaf + background, tables: Font + tables));
        prepared.Document.Entities.Should().ContainSingle();
        prepared.PreparedText.Should().Contain(background).And.Contain(Font);
        Refused(Dxf(objects: Dictionary + Leaf + background.Replace("340\n0", "340\nA"), tables: Font + tables));
        Refused(Dxf(objects: Dictionary + Leaf + background.Replace("ACAD_XREC_ROUNDTRIP", "UNKNOWN_CONSTRAINT"), tables: Font + tables));
        Refused(Dxf(objects: Dictionary + Leaf + background.Replace("ACAD_LAYOUT", "ACAD_ASSOCNETWORK"), tables: Font + tables));
    }

    [Fact]
    public void GraphRemovalPreservesUntouchedBytesAndInputBuffer()
    {
        var source = System.Text.Encoding.UTF8.GetBytes(Dxf(tables: Font).Replace("\n", "\r\n"));
        var original = source.ToArray();
        var pairs = HMISync.Web.Infrastructure.DxfCompatibility.ReadPairs(source, default);
        var result = ProductionDxfMetadata.PrepareWorkingCopy(source, pairs);
        source.Should().Equal(original);
        System.Text.Encoding.UTF8.GetString(result).Should().Contain(Font.Replace("\n", "\r\n"));
        System.Text.Encoding.UTF8.GetString(result).Should().Contain("10\r\n0\r\n20\r\n0\r\n11\r\n6\r\n21\r\n6\r\n");
    }

    private static void Refused(string source)
    {
        Action prepare = () => ProductionDxfPreparation.Prepare(source);
        prepare.Should().Throw<ProductionDxfPreparationException>().WithMessage("*Original file unchanged*");
    }
}
