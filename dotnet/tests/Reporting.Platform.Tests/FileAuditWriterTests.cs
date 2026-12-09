using System.Text.Json;
using Reporting.Platform.Core.Audit;
using Xunit;

namespace Reporting.Platform.Tests;

/// <summary>
/// The audit file is the only record of who changed what, and Phase 11 will import it
/// into a table, so its one-object-per-line shape is a contract.
/// </summary>
public class FileAuditWriterTests : IDisposable
{
    private readonly string _directory = Path.Combine(Path.GetTempPath(), "reporting-audit-" + Guid.NewGuid().ToString("n"));

    private string Path_ => Path.Combine(_directory, "audit.jsonl");

    public void Dispose()
    {
        if (Directory.Exists(_directory))
        {
            Directory.Delete(_directory, recursive: true);
        }
    }

    [Fact]
    public async Task WriteAsync_CreatesMissingDirectory()
    {
        var writer = new FileAuditWriter(Path_);

        await writer.WriteAsync(new AuditEntry(DateTimeOffset.UtcNow, "dibaah", "report", "report.settings.update", "settings"));

        Assert.True(File.Exists(Path_));
    }

    [Fact]
    public async Task WriteAsync_AppendsOneLinePerEntry()
    {
        var writer = new FileAuditWriter(Path_);

        await writer.WriteAsync(new AuditEntry(DateTimeOffset.UtcNow, "dibaah", "report", "report.alert.acknowledge", "alert:1"));
        await writer.WriteAsync(new AuditEntry(DateTimeOffset.UtcNow, "dibaah", "report", "report.keyword.save", "keyword:7"));

        var lines = await File.ReadAllLinesAsync(Path_);
        Assert.Equal(2, lines.Length);
        Assert.All(lines, line => Assert.False(string.IsNullOrWhiteSpace(line)));
    }

    [Fact]
    public async Task WriteAsync_UsesSnakeCaseFields()
    {
        var at = new DateTimeOffset(2026, 12, 8, 10, 30, 0, TimeSpan.Zero);
        var writer = new FileAuditWriter(Path_);

        await writer.WriteAsync(new AuditEntry(
            at, "dibaah", "report", "report.settings.update", "settings",
            new Dictionary<string, string?> { ["daily_digest_time"] = "08:00", ["empty"] = null }));

        var line = (await File.ReadAllLinesAsync(Path_)).Single();
        using var document = JsonDocument.Parse(line);
        var root = document.RootElement;

        Assert.Equal("dibaah", root.GetProperty("actor").GetString());
        Assert.Equal("report.settings.update", root.GetProperty("action").GetString());
        Assert.Equal("report", root.GetProperty("plugin").GetString());
        Assert.Equal("settings", root.GetProperty("target").GetString());
        Assert.Equal("08:00", root.GetProperty("details").GetProperty("daily_digest_time").GetString());
        Assert.Equal(at, root.GetProperty("at").GetDateTimeOffset());
    }

    [Fact]
    public async Task WriteAsync_IsSafeUnderConcurrency()
    {
        var writer = new FileAuditWriter(Path_);

        await Task.WhenAll(Enumerable.Range(0, 50).Select(i =>
            Task.Run(() => writer.WriteAsync(new AuditEntry(DateTimeOffset.UtcNow, "dibaah", "report", "report.keyword.save", $"keyword:{i}")))));

        var lines = await File.ReadAllLinesAsync(Path_);
        Assert.Equal(50, lines.Length);
        Assert.All(lines, line => JsonDocument.Parse(line).Dispose());
    }
}
