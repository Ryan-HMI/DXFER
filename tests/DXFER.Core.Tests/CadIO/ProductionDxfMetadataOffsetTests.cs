using System.Text;
using DXFER.CadIO;
using FluentAssertions;
using HMISync.Web.Infrastructure;
using Xunit.Abstractions;

namespace DXFER.Core.Tests.CadIO;

public sealed class ProductionDxfMetadataOffsetTests(ITestOutputHelper output)
{
    private const string PlotStyle = "390\nF\n";
    private const string OtherReference = "340\nBAD\n";

    private static string Dxf(string otherReference = "") =>
        "0\nSECTION\n2\nHEADER\n9\n$ACADVER\n1\nAC1021\n9\n$INSUNITS\n70\n1\n0\nENDSEC\n"
        + "0\nSECTION\n2\nTABLES\n0\nTABLE\n2\nLAYER\n5\n2\n330\n0\n100\nAcDbSymbolTable\n70\n1\n"
        + "0\nLAYER\n5\n10\n330\n2\n100\nAcDbSymbolTableRecord\n100\nAcDbLayerTableRecord\n"
        + "2\nCUT\n70\n0\n62\n7\n6\nCONTINUOUS\n290\n1\n" + PlotStyle + otherReference
        + "0\nENDTAB\n0\nENDSEC\n0\nSECTION\n2\nENTITIES\n"
        + "0\nLINE\n5\n20\n100\nAcDbEntity\n8\nCUT\n100\nAcDbLine\n10\n0\n20\n0\n30\n0\n11\n4\n21\n0\n31\n0\n"
        + "0\nENDSEC\n0\nEOF\n";

    private static string MixedEndings() => "0\r\n" + Dxf(OtherReference)[2..].Replace("\n", "\r");

    [Fact]
    public void MetadataBoundaryRefusesMixedEndingsBeforeUsingAliasedOffsets()
    {
        var source = Encoding.UTF8.GetBytes(MixedEndings());
        var original = source.ToArray();
        var pairs = DxfCompatibility.ReadPairs(source, default);
        var plotStyle = pairs.Single(pair => pair.Code == 390);
        var otherReference = pairs.Single(pair => pair.Code == 340);
        output.WriteLine($"Parser evidence: bytes={source.Length}, plot-style offset={plotStyle.Start}, unrelated-reference offset={otherReference.Start}.");

        Action prepare = () =>
        {
            var prepared = ProductionDxfMetadata.PrepareWorkingCopy(source, pairs);
            output.WriteLine($"Unexpected acceptance: output unchanged={prepared.SequenceEqual(original)}, dangling plot style retained={Encoding.UTF8.GetString(prepared).Contains("390\rF\r")}, unrelated reference retained={Encoding.UTF8.GetString(prepared).Contains("340\rBAD\r")}.");
        };
        try
        {
            prepare.Should().Throw<ProductionDxfPreparationException>().WithMessage("*Original file unchanged*");
        }
        finally
        {
            source.Should().Equal(original);
        }
    }

    [Fact]
    public void FullPreparationRefusesMixedEndingsWithUnrelatedDanglingReference()
    {
        Action prepare = () =>
        {
            var prepared = ProductionDxfPreparation.Prepare(MixedEndings());
            output.WriteLine($"Unexpected acceptance: entities={prepared.Document.Entities.Count}, dangling plot style retained={prepared.PreparedText.Contains("390\rF\r")}, unrelated reference retained={prepared.PreparedText.Contains("340\rBAD\r")}.");
        };
        prepare.Should().Throw<ProductionDxfPreparationException>().WithMessage("*Original file unchanged*");
    }

    [Theory]
    [InlineData("\n")]
    [InlineData("\r\n")]
    public void ConsistentEndingsStillRefuseUnrelatedDanglingReference(string newline)
    {
        Action prepare = () => ProductionDxfPreparation.Prepare(Dxf(OtherReference).Replace("\n", newline));
        prepare.Should().Throw<ProductionDxfPreparationException>().WithMessage("*Original file unchanged*");
    }

    [Theory]
    [InlineData("\n")]
    [InlineData("\r\n")]
    public void ConsistentEndingsRemoveOnlyApprovedFieldAndPreserveInputBytes(string newline)
    {
        var text = Dxf().Replace("\n", newline);
        var source = Encoding.UTF8.GetBytes(text);
        var original = source.ToArray();
        var pairs = DxfCompatibility.ReadPairs(source, default);

        var prepared = ProductionDxfMetadata.PrepareWorkingCopy(source, pairs);

        source.Should().Equal(original);
        prepared.Should().Equal(Encoding.UTF8.GetBytes(text.Replace(PlotStyle.Replace("\n", newline), "")));
        ProductionDxfPreparation.Prepare(text).Document.Entities.Should().ContainSingle();
    }

    [Fact]
    public void MixedLfAndCrlfWithoutBareCrKeepExactOffsets()
    {
        var text = Dxf().Replace("0\nSECTION\n", "0\r\nSECTION\r\n");
        var source = Encoding.UTF8.GetBytes(text);
        var pairs = DxfCompatibility.ReadPairs(source, default);
        var prepared = ProductionDxfMetadata.PrepareWorkingCopy(source, pairs);
        prepared.Should().Equal(Encoding.UTF8.GetBytes(text.Replace(PlotStyle, "")));
        ProductionDxfPreparation.Prepare(text).Document.Entities.Should().ContainSingle();
    }
}
