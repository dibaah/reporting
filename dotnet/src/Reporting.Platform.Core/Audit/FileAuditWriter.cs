using System.Text.Json;

namespace Reporting.Platform.Core.Audit;

/// <summary>One JSON object per line; append-only by construction.</summary>
public sealed class FileAuditWriter : IAuditWriter
{
    private static readonly JsonSerializerOptions JsonOptions = new()
    {
        WriteIndented = false,
        PropertyNamingPolicy = JsonNamingPolicy.SnakeCaseLower,
    };

    private readonly string _path;
    private readonly Lock _gate = new();

    public FileAuditWriter(string path) => _path = path;

    public Task WriteAsync(AuditEntry entry, CancellationToken cancellationToken = default)
    {
        var line = JsonSerializer.Serialize(entry, JsonOptions);

        lock (_gate)
        {
            var directory = Path.GetDirectoryName(_path);
            if (!string.IsNullOrEmpty(directory))
            {
                Directory.CreateDirectory(directory);
            }

            File.AppendAllText(_path, line + Environment.NewLine);
        }

        return Task.CompletedTask;
    }
}
