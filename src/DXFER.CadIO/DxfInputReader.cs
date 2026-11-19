using System.Buffers;

namespace DXFER.CadIO;

public sealed class DxfInputTooLargeException() : IOException(DxfInputReader.TooLargeMessage);

public static class DxfInputReader
{
    public const long MaxFileBytes = 64 * 1024 * 1024;
    public const long MaxRequestBytes = MaxFileBytes + 1024 * 1024;
    public const string TooLargeMessage = "DXF file exceeds the 64 MB limit. Current drawing unchanged.";

    public static void ValidateLength(long length)
    {
        if (length > MaxFileBytes) throw new DxfInputTooLargeException();
    }

    public static async Task<string> ReadAsync(Stream source, CancellationToken cancellationToken = default)
    {
        if (source.CanSeek) ValidateLength(source.Length - source.Position);
        using var bytes = new MemoryStream();
        var buffer = ArrayPool<byte>.Shared.Rent(64 * 1024);
        try
        {
            int count;
            while ((count = await source.ReadAsync(buffer.AsMemory(), cancellationToken)) != 0)
            {
                ValidateLength(bytes.Length + count);
                bytes.Write(buffer, 0, count);
            }
            bytes.Position = 0;
            using var reader = new StreamReader(bytes);
            return await reader.ReadToEndAsync(cancellationToken);
        }
        finally { ArrayPool<byte>.Shared.Return(buffer); }
    }
}
