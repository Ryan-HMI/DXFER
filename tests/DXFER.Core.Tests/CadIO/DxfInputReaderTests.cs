using System.Text;
using DXFER.CadIO;
using FluentAssertions;

namespace DXFER.Core.Tests.CadIO;

public sealed class DxfInputReaderTests
{
    [Fact]
    public async Task ReadsBomAndLeavesTheCallerStreamOpen()
    {
        using var source = new MemoryStream(Encoding.UTF8.GetPreamble().Concat(Encoding.UTF8.GetBytes("0\nEOF\n")).ToArray());
        (await DxfInputReader.ReadAsync(source)).Should().Be("0\nEOF\n");
        source.CanRead.Should().BeTrue();
    }

    [Fact]
    public async Task AcceptsExactLimitAndRejectsExtraBytesWithoutTrustingStreamLength()
    {
        using var exact = new GeneratedStream(DxfInputReader.MaxFileBytes);
        (await DxfInputReader.ReadAsync(exact)).Length.Should().Be((int)DxfInputReader.MaxFileBytes);
        using var extra = new GeneratedStream(DxfInputReader.MaxFileBytes + 1);
        Func<Task> read = async () => await DxfInputReader.ReadAsync(extra);
        await read.Should().ThrowAsync<DxfInputTooLargeException>().WithMessage(DxfInputReader.TooLargeMessage);
        extra.BytesRead.Should().Be(DxfInputReader.MaxFileBytes + 1);
    }

    [Fact]
    public async Task ChecksSeekableLengthBeforeAnyRead()
    {
        using var source = new GeneratedStream(DxfInputReader.MaxFileBytes + 1, seekable: true);
        Func<Task> read = async () => await DxfInputReader.ReadAsync(source);
        await read.Should().ThrowAsync<DxfInputTooLargeException>();
        source.BytesRead.Should().Be(0);
    }

    [Fact]
    public async Task CancellationStopsTheRead()
    {
        using var source = new GeneratedStream(100);
        using var cancel = new CancellationTokenSource();
        cancel.Cancel();
        Func<Task> read = async () => await DxfInputReader.ReadAsync(source, cancel.Token);
        await read.Should().ThrowAsync<OperationCanceledException>();
        source.BytesRead.Should().Be(0);
    }

    [Fact]
    public void DeclaredSizeUsesTheSameBoundary()
    {
        DxfInputReader.ValidateLength(DxfInputReader.MaxFileBytes);
        Action oversized = () => DxfInputReader.ValidateLength(DxfInputReader.MaxFileBytes + 1);
        oversized.Should().Throw<DxfInputTooLargeException>();
        DxfInputReader.MaxRequestBytes.Should().BeGreaterThan(DxfInputReader.MaxFileBytes);
    }

    private sealed class GeneratedStream(long length, bool seekable = false) : Stream
    {
        public long BytesRead { get; private set; }
        public override bool CanRead => true;
        public override bool CanSeek => seekable;
        public override bool CanWrite => false;
        public override long Length => seekable ? length : throw new NotSupportedException();
        public override long Position { get => BytesRead; set => throw new NotSupportedException(); }
        public override ValueTask<int> ReadAsync(Memory<byte> buffer, CancellationToken token = default)
        {
            token.ThrowIfCancellationRequested();
            var count = (int)Math.Min(buffer.Length, length - BytesRead);
            buffer.Span[..count].Fill((byte)'x');
            BytesRead += count;
            return ValueTask.FromResult(count);
        }
        public override int Read(byte[] buffer, int offset, int count) => throw new NotSupportedException();
        public override void Flush() => throw new NotSupportedException();
        public override long Seek(long offset, SeekOrigin origin) => throw new NotSupportedException();
        public override void SetLength(long value) => throw new NotSupportedException();
        public override void Write(byte[] buffer, int offset, int count) => throw new NotSupportedException();
    }
}
