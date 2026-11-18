using DXFER.CadIO;
using DXFER.Core.Documents;
using DXFER.Core.Operations;
using FluentAssertions;

namespace DXFER.Core.Tests.CadIO;

public sealed class ProductionDxfLayerPlotStyleTests
{
    private const string PlotStyle = "390\nF\n";
    private const string Layer = "0\nLAYER\n5\n10\n330\n2\n100\nAcDbSymbolTableRecord\n100\nAcDbLayerTableRecord\n2\n0\n70\n0\n62\n7\n6\nCONTINUOUS\n370\n0\n";
    private const string Curve = "0\nSPLINE\n100\nAcDbSpline\n8\n1\n70\n8\n71\n3\n72\n8\n73\n4\n40\n0\n40\n0\n40\n0\n40\n0\n40\n1\n40\n1\n40\n1\n40\n1\n10\n0\n20\n0\n30\n0\n10\n1\n20\n2\n30\n0\n10\n3\n20\n2\n30\n0\n10\n4\n20\n0\n30\n0\n";
    private static string Dxf(string layer = Layer + PlotStyle, string entities = Curve, string objects = "") =>
        "0\nSECTION\n2\nHEADER\n9\n$ACADVER\n1\nAC1021\n9\n$INSUNITS\n70\n1\n0\nENDSEC\n"
        + "0\nSECTION\n2\nTABLES\n0\nTABLE\n2\nLAYER\n5\n2\n330\n0\n100\nAcDbSymbolTable\n70\n1\n"
        + layer + "0\nENDTAB\n0\nENDSEC\n0\nSECTION\n2\nENTITIES\n" + entities + "0\nENDSEC\n"
        + (objects.Length == 0 ? "" : "0\nSECTION\n2\nOBJECTS\n" + objects + "0\nENDSEC\n") + "0\nEOF\n";

    [Fact]
    public void MissingLayerPlotStyleDoesNotBlockUnchangedSplineGeometry()
    {
        var source = Dxf();
        var before = DxfDocumentReader.Read(source).Entities.OfType<SplineEntity>().Single();
        var prepared = ProductionDxfPreparation.Prepare(source);
        var after = prepared.Document.Entities.OfType<SplineEntity>().Single();
        after.ControlPoints.Should().Equal(before.ControlPoints);
        after.Knots.Should().Equal(before.Knots);
        after.Degree.Should().Be(before.Degree);
        after.Weights.Should().Equal(before.Weights);
        after.GetBounds().Should().Be(before.GetBounds());
        prepared.PreparedText.Should().NotContain(PlotStyle);
        prepared.Document.Metadata.Warnings.Should().Contain(w => w.Code == "production-metadata-removed");
        CutPathLengthService.Calculate(prepared.Document).CutLengthInches.Should().BeNull();
        CutPathLengthService.Calculate(prepared.Document).CutLengthReviewReason.Should().Contain("Spline");
        source.Should().Be(Dxf());
        ProductionDxfPreparation.Prepare(prepared.PreparedText).PreparedText.Should().Be(prepared.PreparedText);
        var reopened = ProductionDxfPreparation.Prepare(DxfDocumentWriter.Write(prepared.Document));
        var roundtrip = reopened.Document.Entities.OfType<SplineEntity>().Single();
        roundtrip.ControlPoints.Should().Equal(before.ControlPoints);
        roundtrip.Knots.Should().Equal(before.Knots);
        roundtrip.Weights.Should().Equal(before.Weights);
    }

    [Theory]
    [InlineData("F")]
    [InlineData("f")]
    [InlineData("ABC123")]
    public void MissingPlotStyleFieldCanPrecedeOtherLayerFields(string handle)
    {
        var layer = Layer.Replace("370\n0\n", $"390\n{handle}\n370\n0\n");
        var prepared = ProductionDxfPreparation.Prepare(Dxf(layer));
        prepared.PreparedText.Should().Contain("370\n0\n").And.NotContain($"390\n{handle}\n");
        prepared.Document.Entities.Should().ContainSingle();
    }

    [Theory]
    [InlineData(330)]
    [InlineData(340)]
    [InlineData(347)]
    [InlineData(350)]
    [InlineData(360)]
    [InlineData(391)]
    [InlineData(1005)]
    public void OtherDanglingLayerReferencesStillRefuse(int code) =>
        Refused(Dxf(Layer + PlotStyle + $"{code}\nBAD\n"));

    [Theory]
    [InlineData("")]
    [InlineData("not-a-handle")]
    [InlineData("-1")]
    [InlineData("12345678901234567")]
    [InlineData("F\n390\nE")]
    public void MalformedOrDuplicatePlotStyleStillRefuses(string value) =>
        Refused(Dxf(Layer + $"390\n{value}\n"));

    [Theory]
    [InlineData("AcDbLayerTableRecord", "AcDbUnknownRecord")]
    [InlineData("330\n2", "330\n0")]
    [InlineData("2\n0", "2\n")]
    [InlineData("2\n0", "2\n0\n2\nOTHER")]
    public void MissingPlotStyleRequiresRecognizedLayerContext(string from, string to) =>
        Refused(Dxf(Layer.Replace(from, to) + PlotStyle));

    [Fact]
    public void GeometryAndUnrecognizedObjectTargetsStillRefuse()
    {
        Refused(Dxf(entities: Curve.Replace("0\nSPLINE\n", "0\nSPLINE\n5\nF\n")));
        Refused(Dxf(objects: "0\nXRECORD\n5\nF\n330\n0\n100\nAcDbXrecord\n280\n1\n1\nunknown\n"));
        Refused(Dxf(Layer + "390\n2\n"));
        Refused(Dxf(Layer, Curve + PlotStyle));
    }

    [Fact]
    public void ValidPlotStyleObjectAndNullPointerStayIntact()
    {
        const string objects = "0\nDICTIONARY\n5\n20\n330\n0\n100\nAcDbDictionary\n3\nACAD_PLOTSTYLENAME\n350\n21\n"
            + "0\nDICTIONARY\n5\n21\n330\n20\n100\nAcDbDictionary\n3\nNormal\n350\nF\n"
            + "0\nACDBPLACEHOLDER\n5\nF\n330\n21\n100\nAcDbPlaceHolder\n";
        var prepared = ProductionDxfPreparation.Prepare(Dxf(objects: objects));
        prepared.PreparedText.Should().Contain(PlotStyle).And.Contain(objects);
        prepared.Document.Metadata.Warnings.Should().NotContain(w => w.Code == "production-metadata-removed");
        ProductionDxfPreparation.Prepare(Dxf(Layer + "390\n0\n")).PreparedText.Should().Contain("390\n0\n");
    }

    private static void Refused(string source)
    {
        Action prepare = () => ProductionDxfPreparation.Prepare(source);
        prepare.Should().Throw<ProductionDxfPreparationException>().WithMessage("*Original file unchanged*");
    }
}
