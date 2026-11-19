using DXFER.CadIO;
using DXFER.Core.Documents;
using DXFER.Core.Operations;
using FluentAssertions;

namespace DXFER.Core.Tests.CadIO;

public sealed class ProductionDxfDisplayMetadataTests
{
    private const string Geometry = "0\nLINE\n5\nA\n8\nCUT\n10\n0\n20\n0\n11\n6\n21\n6\n"
        + "0\nCIRCLE\n5\nD\n8\nCUT\n10\n3\n20\n3\n40\n1\n";
    private const string SymbolTables = "0\nTABLE\n2\nSTYLE\n5\n80\n330\n0\n100\nAcDbSymbolTable\n70\n1\n"
        + "0\nSTYLE\n5\n81\n330\n80\n100\nAcDbSymbolTableRecord\n100\nAcDbTextStyleTableRecord\n2\nStandard\n70\n0\n0\nENDTAB\n"
        + "0\nTABLE\n2\nLTYPE\n5\n90\n330\n0\n100\nAcDbSymbolTable\n70\n1\n"
        + "0\nLTYPE\n5\n91\n330\n90\n100\nAcDbSymbolTableRecord\n100\nAcDbLinetypeTableRecord\n2\nCONTINUOUS\n70\n0\n0\nENDTAB\n";
    private const string Viewport = "0\nTABLE\n2\nVPORT\n5\n60\n330\n0\n100\nAcDbSymbolTable\n70\n1\n"
        + "0\nVPORT\n5\n61\n330\n60\n100\nAcDbSymbolTableRecord\n100\nAcDbViewportTableRecord\n2\n*Active\n70\n0\n361\n62\n0\nENDTAB\n";
    private const string Sun = "0\nSUN\n5\n62\n330\n61\n100\nAcDbSun\n90\n1\n290\n1\n63\n7\n421\n16777215\n40\n1.0\n291\n1\n91\n2451545\n92\n43200\n292\n0\n70\n0\n71\n0\n280\n0\n";
    private const string CellPayload = "90\n2\n300\nDefault\n140\n0.125\n340\n81\n300\nHeader\n340\n91\n";
    private const string CellMapKey = "ACAD_ROUNDTRIP_2008_TABLESTYLE_CELLSTYLEMAP";
    private const string TableStyle = "0\nTABLESTYLE\n5\n3\n102\n{ACAD_XDICTIONARY\n360\n4\n102\n}\n330\n2\n100\nAcDbTableStyle\n3\nStandard\n90\n0\n";

    private static string Dictionary(string handle, string owner, string entries = "") =>
        $"0\nDICTIONARY\n5\n{handle}\n330\n{owner}\n100\nAcDbDictionary\n280\n1\n281\n1\n" + entries;

    private static string Entry(string name, string handle) => $"3\n{name}\n350\n{handle}\n";

    private static string TableStyles(string payload = CellPayload) =>
        Dictionary("2", "1", Entry("Standard", "3")) + TableStyle
        + Dictionary("4", "3", Entry(CellMapKey, "5"))
        + "0\nCELLSTYLEMAP\n5\n5\n330\n4\n100\nAcDbCellStyleMap\n" + payload;

    private static string Recompose(string payload) =>
        "0\nXRECORD\n5\n6\n330\n1\n100\nAcDbXrecord\n280\n1\n" + payload;

    private static string Variables(string value) => Dictionary("7", "1", Entry("XCLIPFRAME", "8"))
        + "0\nDICTIONARYVAR\n5\n8\n330\n7\n100\nDictionaryVariables\n280\n0\n1\n" + value + "\n";

    private static string Dxf(string objects, string tables = "", string entities = Geometry) =>
        "0\nSECTION\n2\nHEADER\n9\n$ACADVER\n1\nAC1021\n9\n$INSUNITS\n70\n1\n0\nENDSEC\n"
        + (tables.Length == 0 ? "" : "0\nSECTION\n2\nTABLES\n" + tables + "0\nENDSEC\n")
        + "0\nSECTION\n2\nENTITIES\n" + entities + "0\nENDSEC\n"
        + "0\nSECTION\n2\nOBJECTS\n" + objects + "0\nENDSEC\n0\nEOF\n";

    private static string CellMapDxf(string payload = CellPayload) =>
        Dxf(Dictionary("1", "0", Entry("ACAD_TABLESTYLE", "2")) + TableStyles(payload), SymbolTables);

    private static string RecomposeDxf(string payload) => Dxf(
        Dictionary("1", "0", Entry("ACAD_TABLESTYLE", "2") + Entry("ACDB_RECOMPOSE_DATA", "6"))
        + TableStyles() + Recompose(payload), SymbolTables);

    [Theory]
    [InlineData("ACAD_DETAILVIEWSTYLE")]
    [InlineData("ACAD_SECTIONVIEWSTYLE")]
    [InlineData("APPDATA")]
    public void RecognizedEmptyRootDictionariesArePreserved(string key)
    {
        var objects = Dictionary("1", "0", Entry(key, "2")) + Dictionary("2", "1");
        Preserved(Dxf(objects), objects);
    }

    [Theory]
    [InlineData("ACAD_DETAILVIEWSTYLE")]
    [InlineData("ACAD_SECTIONVIEWSTYLE")]
    [InlineData("APPDATA")]
    public void RecognizedRootNamesDoNotAuthorizePopulatedDictionaries(string key)
    {
        var objects = Dictionary("1", "0", Entry(key, "2"))
            + Dictionary("2", "1", Entry("UnknownDisplayState", "3"))
            + "0\nXRECORD\n5\n3\n330\n2\n100\nAcDbXrecord\n280\n1\n1\nscalar-only\n";
        Refused(Dxf(objects));
    }

    [Theory]
    [InlineData("ACAD_DETAILVIEWSTYLE")]
    [InlineData("ACAD_SECTIONVIEWSTYLE")]
    [InlineData("APPDATA")]
    public void EmptyRootRolesCannotHideDefaultObjectReferences(string key)
    {
        var child = Dictionary("2", "1").Replace("0\nDICTIONARY\n", "0\nACDBDICTIONARYWDFLT\n")
            + "100\nAcDbDictionaryWithDefault\n340\n81\n";
        Refused(Dxf(Dictionary("1", "0", Entry(key, "2")) + child, SymbolTables));
    }

    [Fact]
    public void EmptyDictionarySupportDoesNotAllowUnknownNamesOrWrongOwnership()
    {
        var source = Dxf(Dictionary("1", "0", Entry("APPDATA", "2")) + Dictionary("2", "1"));
        RefusedReplacing(source, "3\nAPPDATA\n", "3\nUNKNOWN_APPDATA\n");
        RefusedReplacing(source, "5\n2\n330\n1\n", "5\n2\n330\nA\n");
        RefusedReplacing(source, "350\n2\n", "350\nBAD\n");
        RefusedReplacing(source, "3\nAPPDATA\n350\n2\n", "3\nAPPDATA\n350\n2\n3\nAPPDATA\n350\n2\n");
    }

    [Fact]
    public void ViewportOwnedScalarSunIsPreservedWithoutChangingGeometry() =>
        Preserved(Dxf(Sun, Viewport), Sun, Viewport);

    [Fact]
    public void NullViewportSunDoesNotRequireAnObject() =>
        Preserved(Dxf("", Viewport.Replace("361\n62\n", "361\n0\n")), "361\n0\n");

    [Theory]
    [InlineData("361\n62\n", "361\nA\n")]
    [InlineData("361\n62\n", "361\nBAD\n")]
    [InlineData("361\n62\n", "361\n62\n361\n62\n")]
    [InlineData("AcDbViewportTableRecord", "AcDbUnknownTableRecord")]
    [InlineData("SUN\n5\n62\n", "SUN\n5\n62\n5\n63\n")]
    [InlineData("SUN\n5\n62\n", "SUN\n5\nA\n")]
    [InlineData("SUN\n5\n62\n330\n61\n", "SUN\n5\n62\n330\n60\n")]
    [InlineData("SUN\n5\n62\n330\n61\n", "SUN\n5\n62\n330\nA\n")]
    [InlineData("SUN\n5\n62\n330\n61\n", "SUN\n5\n62\n")]
    [InlineData("100\nAcDbSun\n", "100\nAcDbUnknownSun\n")]
    [InlineData("100\nAcDbSun\n", "100\nAcDbSun\n100\nAcDbSun\n")]
    [InlineData("40\n1.0\n", "40\n1.0\n40\n1.0\n")]
    [InlineData("40\n1.0\n", "40\nNaN\n")]
    [InlineData("40\n1.0\n", "40\nInfinity\n")]
    [InlineData("40\n1.0\n", "40\n-1\n")]
    [InlineData("290\n1\n", "290\n2\n")]
    [InlineData("91\n2451545\n", "91\ninvalid\n")]
    [InlineData("100\nAcDbSun\n", "100\nAcDbSun\n340\nA\n")]
    [InlineData("100\nAcDbSun\n", "100\nAcDbSun\n340\n81\n")]
    [InlineData("100\nAcDbSun\n", "100\nAcDbSun\n330\n61\n")]
    [InlineData("100\nAcDbSun\n", "100\nAcDbSun\n310\nABCD\n")]
    [InlineData("100\nAcDbSun\n", "100\nAcDbSun\n1005\nA\n")]
    public void SunSupportRetainsReferenceIdentityAndScalarRefusals(string from, string to) =>
        RefusedReplacing(Dxf(Sun, Viewport + SymbolTables), from, to);

    [Fact]
    public void SunRequiresOneViewportOwnerAndNoExtensionDictionary()
    {
        Refused(Dxf(Sun));
        var second = "0\nVPORT\n5\n63\n330\n60\n100\nAcDbSymbolTableRecord\n100\nAcDbViewportTableRecord\n2\nSecond\n361\n62\n";
        Refused(Dxf(Sun, Viewport.Replace("0\nENDTAB\n", second + "0\nENDTAB\n")));
        var sun = Sun.Replace("330\n61\n", "102\n{ACAD_XDICTIONARY\n360\n64\n102\n}\n330\n61\n");
        Refused(Dxf(sun + Dictionary("64", "62"), Viewport));
    }

    [Theory]
    [InlineData("90\n0\n")]
    [InlineData("90\n1\n300\nDefault\n340\n81\n")]
    [InlineData("90\n1\n300\nDefault\n340\n91\n")]
    [InlineData(CellPayload)]
    public void OwnedCellStyleMapPreservesScalarsAndOnlyStyleOrLinetypeReferences(string payload) =>
        Preserved(CellMapDxf(payload), TableStyles(payload), SymbolTables);

    [Theory]
    [InlineData("340\nA\n")]
    [InlineData("340\nBAD\n")]
    [InlineData("340\n0\n")]
    [InlineData("340\n3\n")]
    [InlineData("340\n80\n")]
    [InlineData("330\n81\n")]
    [InlineData("350\n81\n")]
    [InlineData("360\n81\n")]
    [InlineData("1005\nA\n")]
    [InlineData("1000\nopaque-extension\n")]
    [InlineData("310\nABCD\n")]
    [InlineData("140\nNaN\n")]
    [InlineData("140\nInfinity\n")]
    [InlineData("90\ninvalid\n")]
    [InlineData("100\nAcDbUnknownExtension\n")]
    public void CellStyleMapRejectsNonScalarPayloadsAndOtherReferenceTargets(string payload) =>
        Refused(CellMapDxf("90\n1\n" + payload));

    [Theory]
    [InlineData(CellMapKey, "UNKNOWN_CELLSTYLEMAP")]
    [InlineData(CellMapKey, "ACAD_XREC_ROUNDTRIP")]
    [InlineData("CELLSTYLEMAP\n5\n5\n330\n4\n", "CELLSTYLEMAP\n5\n5\n330\n3\n")]
    [InlineData("CELLSTYLEMAP\n5\n5\n330\n4\n", "CELLSTYLEMAP\n5\n5\n330\nA\n")]
    [InlineData("CELLSTYLEMAP\n5\n5\n", "CELLSTYLEMAP\n5\n5\n5\n6\n")]
    [InlineData("CELLSTYLEMAP\n5\n5\n", "CELLSTYLEMAP\n5\nA\n")]
    [InlineData("100\nAcDbCellStyleMap\n", "100\nAcDbUnknownMap\n")]
    [InlineData("350\n5\n", "350\nBAD\n")]
    public void CellStyleMapRequiresExactExtensionRoleIdentityAndOwnership(string from, string to) =>
        RefusedReplacing(CellMapDxf(), from, to);

    [Fact]
    public void CellStyleMapCannotCarryItsOwnExtensionOrMoveUnderAnotherOwnerType()
    {
        var source = CellMapDxf();
        RefusedReplacing(source, "CELLSTYLEMAP\n5\n5\n330\n4\n",
            "CELLSTYLEMAP\n5\n5\n102\n{ACAD_XDICTIONARY\n360\n4\n102\n}\n330\n4\n");
        Refused(source.Replace("ACAD_TABLESTYLE", "ACAD_MATERIAL").Replace("0\nTABLESTYLE\n", "0\nMATERIAL\n").Replace("AcDbTableStyle", "AcDbMaterial"));
    }

    [Theory]
    [InlineData("90\n0\n")]
    [InlineData("90\n1\n330\n3\n")]
    public void RecomposeCountAndTableStyleReferencesArePreservedAsMetadata(string payload) =>
        Preserved(RecomposeDxf(payload), Recompose(payload), TableStyles());

    [Fact]
    public void RecomposeAcceptsMultipleTableStylesWhenCountMatches()
    {
        const string payload = "90\n2\n330\n3\n330\n9\n";
        var objects = Dictionary("1", "0", Entry("ACAD_TABLESTYLE", "2") + Entry("ACDB_RECOMPOSE_DATA", "6"))
            + TableStyles().Replace(Entry("Standard", "3"), Entry("Standard", "3") + Entry("Second", "9"))
            + "0\nTABLESTYLE\n5\n9\n330\n2\n100\nAcDbTableStyle\n3\nSecond\n90\n0\n" + Recompose(payload);
        Preserved(Dxf(objects, SymbolTables), objects);
    }

    [Theory]
    [InlineData("")]
    [InlineData("330\n3\n")]
    [InlineData("90\n-1\n")]
    [InlineData("90\ninvalid\n")]
    [InlineData("90\n2147483648\n")]
    [InlineData("90\n1\n")]
    [InlineData("90\n0\n330\n3\n")]
    [InlineData("90\n2\n330\n3\n")]
    [InlineData("90\n1\n330\n3\n330\n3\n")]
    [InlineData("90\n1\n90\n0\n")]
    [InlineData("90\n1\n330\nA\n")]
    [InlineData("90\n1\n330\nBAD\n")]
    [InlineData("90\n1\n330\n0\n")]
    [InlineData("90\n1\n330\n81\n")]
    [InlineData("90\n1\n330\n5\n")]
    [InlineData("90\n1\n340\n3\n")]
    [InlineData("90\n1\n310\nABCD\n")]
    public void RecomposeCannotHideGeometryReferencesOrMalformedCounts(string payload) =>
        Refused(RecomposeDxf(payload));

    [Theory]
    [InlineData("ACDB_RECOMPOSE_DATA", "UNKNOWN_RECOMPOSE_DATA")]
    [InlineData("XRECORD\n5\n6\n330\n1\n", "XRECORD\n5\n6\n330\n3\n")]
    [InlineData("XRECORD\n5\n6\n", "XRECORD\n5\n6\n5\n7\n")]
    [InlineData("100\nAcDbXrecord\n", "100\nAcDbUnknownRecord\n")]
    public void RecomposeRequiresRecognizedRootRoleAndOwner(string from, string to) =>
        RefusedReplacing(RecomposeDxf("90\n1\n330\n3\n"), from, to);

    [Theory]
    [InlineData("0")]
    [InlineData("1")]
    [InlineData("2")]
    public void XclipframeAllowsOnlyItsExactDictionaryVariableShape(string value)
    {
        var objects = Dictionary("1", "0", Entry("ACDBVARIABLEDICTIONARY", "7")) + Variables(value);
        Preserved(Dxf(objects), objects);
    }

    [Theory]
    [InlineData("")]
    [InlineData("-1")]
    [InlineData("3")]
    [InlineData("true")]
    [InlineData("1.0")]
    [InlineData("01")]
    [InlineData("1\n1\n2")]
    [InlineData("1\n340\nA")]
    [InlineData("1\n310\nABCD")]
    public void XclipframeRejectsInvalidValuesOrTrailingPayload(string value) =>
        Refused(Dxf(Dictionary("1", "0", Entry("ACDBVARIABLEDICTIONARY", "7")) + Variables(value)));

    [Theory]
    [InlineData("3\nXCLIPFRAME\n", "3\nUNKNOWN_XCLIPFRAME\n")]
    [InlineData("DICTIONARYVAR\n5\n8\n330\n7\n", "DICTIONARYVAR\n5\n8\n330\n1\n")]
    [InlineData("DICTIONARYVAR\n5\n8\n", "DICTIONARYVAR\n5\n8\n5\n9\n")]
    [InlineData("100\nDictionaryVariables\n", "100\nAcDbUnknownVariables\n")]
    [InlineData("100\nDictionaryVariables\n280\n0\n", "100\nDictionaryVariables\n")]
    [InlineData("100\nDictionaryVariables\n280\n0\n", "100\nDictionaryVariables\n280\n1\n")]
    [InlineData("100\nDictionaryVariables\n280\n0\n", "100\nDictionaryVariables\n280\n0\n280\n0\n")]
    [InlineData("0\nDICTIONARYVAR\n", "0\nXRECORD\n")]
    public void XclipframeDoesNotRelaxVariableTypeHeaderOrOwnership(string from, string to) =>
        RefusedReplacing(Dxf(Dictionary("1", "0", Entry("ACDBVARIABLEDICTIONARY", "7")) + Variables("1")), from, to);

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public void CombinedDisplayMetadataSurvivesTheWorkingCopyWithoutGeometryChanges(bool crlf)
    {
        var entries = Entry("ACAD_TABLESTYLE", "2") + Entry("ACDB_RECOMPOSE_DATA", "6")
            + Entry("ACDBVARIABLEDICTIONARY", "7") + Entry("ACAD_DETAILVIEWSTYLE", "B0")
            + Entry("ACAD_SECTIONVIEWSTYLE", "B1") + Entry("APPDATA", "B2");
        var objects = Dictionary("1", "0", entries) + TableStyles() + Recompose("90\n1\n330\n3\n")
            + Variables("2") + Dictionary("B0", "1") + Dictionary("B1", "1") + Dictionary("B2", "1") + Sun;
        var tables = SymbolTables + Viewport;
        var source = Dxf(objects, tables);
        if (crlf)
        {
            source = source.Replace("\n", "\r\n");
            objects = objects.Replace("\n", "\r\n");
            tables = tables.Replace("\n", "\r\n");
        }
        Preserved(source, objects, tables);
        RefusedReplacing(source, crlf ? "340\r\n81\r\n" : "340\n81\n", crlf ? "340\r\nA\r\n" : "340\nA\n");
    }

    private static void Preserved(string source, params string[] metadata)
    {
        var original = source;
        var raw = DxfDocumentReader.Read(source);
        var prepared = ProductionDxfPreparation.Prepare(source);
        raw.Entities.Should().HaveCount(2);
        prepared.Document.Entities.Should().Equal(raw.Entities);
        prepared.Document.GetBounds().Should().Be(raw.GetBounds());
        CutPathLengthService.Calculate(prepared.Document).Should().Be(CutPathLengthService.Calculate(raw));
        ClosedContourService.Calculate(prepared.Document).Should().Be(ClosedContourService.Calculate(raw));
        prepared.Cleanup.Should().Be(new ProductionCleanupReport(0, 0, 0, 0, 0, 0));
        foreach (var fragment in metadata) prepared.PreparedText.Should().Contain(fragment);
        prepared.Document.Metadata.Warnings.Should().NotContain(w => w.Code == "production-metadata-removed");
        source.Should().Be(original);
        ProductionDxfPreparation.Prepare(prepared.PreparedText).PreparedText.Should().Be(prepared.PreparedText);
    }

    private static void RefusedReplacing(string source, string from, string to)
    {
        source.Should().Contain(from);
        Refused(source.Replace(from, to));
    }

    private static void Refused(string source)
    {
        var original = source;
        Action prepare = () => ProductionDxfPreparation.Prepare(source);
        prepare.Should().Throw<ProductionDxfPreparationException>().WithMessage("*Original file unchanged*");
        source.Should().Be(original);
    }
}
