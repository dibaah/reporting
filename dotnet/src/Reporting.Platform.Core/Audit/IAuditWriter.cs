namespace Reporting.Platform.Core.Audit;

/// <summary>
/// Append-only record of who changed what. The platform core owns this; plugins only
/// call it. Kept as an interface so Phase 11 can move the storage from a JSONL file to
/// a <c>platform.audit_log</c> table without touching a single plugin.
/// </summary>
public interface IAuditWriter
{
    Task WriteAsync(AuditEntry entry, CancellationToken cancellationToken = default);
}

/// <param name="Actor">Windows/AD account name from the cookie, never a free-text name.</param>
/// <param name="Action">Verb in dot form, e.g. "report.alert.acknowledge".</param>
/// <param name="Target">What it acted on, e.g. "alert:42".</param>
/// <param name="Details">Small, non-secret extras.</param>
public sealed record AuditEntry(
    DateTimeOffset At,
    string Actor,
    string Plugin,
    string Action,
    string Target,
    IReadOnlyDictionary<string, string?>? Details = null);
