using System.Globalization;
using System.Text;
using FluentAssertions;
using HMISync.Web.Infrastructure;

namespace HMISync.Tests.Engineering;

public sealed class DxfCompatibilityOffsetTests
{
    public static IEnumerable<object[]> SupportedFormats()
    {
        foreach (var endings in new[] { "LF", "CRLF", "mixed" })
            foreach (var bom in new[] { false, true })
                foreach (var finalNewline in new[] { false, true })
                    yield return new object[] { endings, bom, finalNewline };
    }

    [Theory]
    [MemberData(nameof(SupportedFormats))]
    public void SupportedEndingsPreserveExactByteOffsetsAndSource(string endings, bool bom, bool finalNewline)
    {
        var fields = new (int Code, string Value)[]
        {
            (0, "SECTION"), (2, "TABLES"), (0, "TABLE"), (2, "LAYER"),
            (0, "LAYER"), (2, " caf\u00e9 "), (390, "F"), (340, "BAD"),
            (0, "ENDTAB"), (0, "ENDSEC"), (0, "EOF")
        };
        var bytes = new List<byte>();
        if (bom) bytes.AddRange(new byte[] { 0xEF, 0xBB, 0xBF });
        var expected = new List<DxfCompatibility.Pair>();
        var lineIndex = 0;
        for (var index = 0; index < fields.Length; index++)
        {
            var (code, value) = fields[index];
            expected.Add(new(code, Encoding.Latin1.GetString(Encoding.UTF8.GetBytes(value)).Trim(), bytes.Count));
            foreach (var line in new[] { code.ToString(CultureInfo.InvariantCulture).PadLeft(3), value })
            {
                bytes.AddRange(Encoding.UTF8.GetBytes(line));
                var newline = endings == "CRLF" || endings == "mixed" && lineIndex % 2 == 1 ? "\r\n" : "\n";
                if (finalNewline || lineIndex < fields.Length * 2 - 1)
                    bytes.AddRange(Encoding.ASCII.GetBytes(newline));
                lineIndex++;
            }
        }
        var source = bytes.ToArray();
        var original = source.ToArray();

        var pairs = DxfCompatibility.ReadPairs(source, default);

        pairs.Should().Equal(expected);
        pairs.Select(pair => pair.Start).Should().OnlyHaveUniqueItems().And.BeInAscendingOrder();
        pairs.Should().OnlyContain(pair => pair.Start >= (bom ? 3 : 0) && pair.Start < source.Length);
        DxfCompatibility.PrepareDownload(source).Should().BeSameAs(source);
        source.Should().Equal(original);
    }

    [Theory]
    [InlineData("0\rEOF\r")]
    [InlineData("0\r\nLAYER\r390\rF\r340\rBAD\r0\rEOF\r")]
    [InlineData("0\nLAYER\r390\nF\n340\nBAD\n0\nEOF\n")]
    [InlineData("0\rLAYER\r390\rF\r340\rBAD\r0\r\nEOF\r\n")]
    [InlineData("0\r\nEOF\r")]
    [InlineData("999\r\nname\rbroken\r\n0\r\nEOF\r\n")]
    [InlineData("0\r\r\nEOF\r\n")]
    [InlineData("0\r\nLAYER\r390\rF\r340\rBAD\r0\rEOF")]
    [InlineData("invalid\nx\r\n0\rEOF")]
    public void AnyBareCrIsRefusedBeforeGroupParsingWithoutChangingSource(string text)
    {
        foreach (var bom in new[] { false, true })
        {
            var source = Encoding.UTF8.GetBytes((bom ? "\uFEFF" : "") + text);
            var original = source.ToArray();
            Action read = () => DxfCompatibility.ReadPairs(source, default);
            Action download = () => DxfCompatibility.PrepareDownload(source);

            read.Should().Throw<InvalidDataException>()
                .WithMessage("Unsupported DXF line endings require manual preparation.");
            download.Should().Throw<InvalidDataException>()
                .WithMessage("Unsupported DXF line endings require manual preparation.");
            source.Should().Equal(original);
        }
    }
}
