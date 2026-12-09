using Npgsql;
using NpgsqlTypes;

namespace Reporting.Plugins.Report.Data;

public sealed record ReportRow(
    int Id,
    DateOnly ReportDate,
    string ReportType,
    string? Shift,
    string? DocNo,
    string? SourceFile,
    int LineCount);

public sealed record ReportPage(int Limit, int Offset, bool HasMore, IReadOnlyList<ReportRow> Items);

public sealed record AlertRow(
    long Id,
    string Keyword,
    string Severity,
    string MatchedText,
    string? Context,
    string Status,
    DateTimeOffset CreatedAt,
    int? ReportId,
    long? ReportLineId,
    DateTimeOffset? AcknowledgedAt,
    string? ActionNote);

public sealed record AlertPage(int Limit, int Offset, long Total, IReadOnlyList<AlertRow> Items);

public sealed record KeywordRow(
    int Id,
    string Keyword,
    string MatchType,
    string Severity,
    string Channel,
    bool IsActive,
    DateTimeOffset CreatedAt);

public sealed record FailedFileRow(
    int Id,
    int SourceFileId,
    string FileName,
    string Reason,
    string? ErrorDetail,
    int RetryCount,
    bool Resolved,
    DateTimeOffset CreatedAt);

public sealed record SettingRow(string Key, string Value, string? Description, DateTimeOffset UpdatedAt);

public sealed record JobRunRow(
    long Id,
    string JobType,
    string Status,
    DateTimeOffset StartedAt,
    DateTimeOffset? FinishedAt,
    string? Error);

/// <summary>
/// Writes that belong to the report plugin: acknowledging an alert, curating keyword
/// rules, closing a failed file and editing settings. The Python workers keep owning
/// ingestion; nothing here touches reports or lines.
/// </summary>
public sealed class ReportAdminStore(NpgsqlDataSource dataSource)
{
    public const int MaxLimit = 500;

    // ------------------------------------------------------------- reports list

    public async Task<ReportPage> ListReportsAsync(
        string? reportType, DateOnly? dateFrom, DateOnly? dateTo, int limit, int offset, CancellationToken ct)
    {
        limit = Math.Clamp(limit <= 0 ? 50 : limit, 1, MaxLimit);
        offset = Math.Max(0, offset);

        const string sql = """
            SELECT r.id, r.report_date, rt.name, r.shift,
                   r.header ->> 'doc_no' AS doc_no,
                   sf.file_name,
                   (SELECT count(*) FROM report.report_lines l WHERE l.report_id = r.id) AS line_count
            FROM report.reports r
            JOIN report.report_types rt ON rt.id = r.report_type_id
            JOIN report.source_files sf ON sf.id = r.source_file_id
            WHERE (CAST(@rt AS text) IS NULL OR rt.name = CAST(@rt AS text))
              AND (CAST(@df AS date) IS NULL OR r.report_date >= CAST(@df AS date))
              AND (CAST(@dt AS date) IS NULL OR r.report_date <= CAST(@dt AS date))
            ORDER BY r.report_date DESC, r.shift DESC NULLS LAST, r.id DESC
            LIMIT @lim OFFSET @off
            """;

        await using var command = dataSource.CreateCommand(sql);
        command.Parameters.Add(TextParam("@rt", reportType));
        command.Parameters.Add(DateParam("@df", dateFrom));
        command.Parameters.Add(DateParam("@dt", dateTo));
        command.Parameters.Add(IntParam("lim", limit + 1));
        command.Parameters.Add(IntParam("off", offset));

        var items = new List<ReportRow>();
        await using var reader = await command.ExecuteReaderAsync(ct);
        while (await reader.ReadAsync(ct))
        {
            items.Add(new ReportRow(
                reader.GetInt32(0),
                DateOnly.FromDateTime(reader.GetDateTime(1)),
                reader.GetString(2),
                reader.IsDBNull(3) ? null : reader.GetString(3),
                reader.IsDBNull(4) ? null : reader.GetString(4),
                reader.IsDBNull(5) ? null : reader.GetString(5),
                (int)reader.GetInt64(6)));
        }

        var hasMore = items.Count > limit;
        if (hasMore)
        {
            items.RemoveAt(items.Count - 1);
        }

        return new ReportPage(limit, offset, hasMore, items);
    }

    // ------------------------------------------------------------------ alerts

    public async Task<AlertPage> ListAlertsAsync(
        string? status, string? severity, int limit, int offset, CancellationToken ct)
    {
        limit = Math.Clamp(limit <= 0 ? 50 : limit, 1, MaxLimit);
        offset = Math.Max(0, offset);

        const string where = """
            WHERE (CAST(@status AS text) IS NULL OR a.status = CAST(@status AS text))
              AND (CAST(@severity AS text) IS NULL OR k.severity = CAST(@severity AS text))
            """;

        await using var countCommand = dataSource.CreateCommand(
            $"""
             SELECT count(*)
             FROM report.alert_events a
             JOIN report.keyword_rules k ON k.id = a.rule_id
             {where}
             """);
        countCommand.Parameters.Add(TextParam("@status", status));
        countCommand.Parameters.Add(TextParam("@severity", severity));
        var total = (long)(await countCommand.ExecuteScalarAsync(ct) ?? 0L);

        await using var command = dataSource.CreateCommand(
            $"""
             SELECT a.id, k.keyword, k.severity, a.matched_text, a.context, a.status,
                    a.created_at, a.report_id, a.report_line_id, a.acknowledged_at, a.action_note
             FROM report.alert_events a
             JOIN report.keyword_rules k ON k.id = a.rule_id
             {where}
             ORDER BY a.created_at DESC, a.id DESC
             LIMIT @lim OFFSET @off
             """);
        command.Parameters.Add(TextParam("@status", status));
        command.Parameters.Add(TextParam("@severity", severity));
        command.Parameters.Add(IntParam("lim", limit));
        command.Parameters.Add(IntParam("off", offset));

        var items = new List<AlertRow>();
        await using var reader = await command.ExecuteReaderAsync(ct);
        while (await reader.ReadAsync(ct))
        {
            items.Add(new AlertRow(
                reader.GetInt64(0),
                reader.GetString(1),
                reader.GetString(2),
                reader.GetString(3),
                reader.IsDBNull(4) ? null : reader.GetString(4),
                reader.GetString(5),
                reader.GetFieldValue<DateTimeOffset>(6),
                reader.IsDBNull(7) ? null : reader.GetInt32(7),
                reader.IsDBNull(8) ? null : reader.GetInt64(8),
                reader.IsDBNull(9) ? null : reader.GetFieldValue<DateTimeOffset>(9),
                reader.IsDBNull(10) ? null : reader.GetString(10)));
        }

        return new AlertPage(limit, offset, total, items);
    }

    /// <summary>
    /// Acknowledges an alert once. A second call keeps the first note and timestamp,
    /// because an acknowledgement is a record of who saw it first, not a mutable field.
    /// </summary>
    public async Task<(bool Found, bool AlreadyAcknowledged)> AcknowledgeAsync(
        long alertId, string? note, CancellationToken ct)
    {
        const string sql = """
            UPDATE report.alert_events
            SET status = 'acknowledged',
                acknowledged_at = now(),
                action_note = @note
            WHERE id = @id AND status <> 'acknowledged'
            RETURNING id
            """;

        await using var command = dataSource.CreateCommand(sql);
        command.Parameters.Add(new NpgsqlParameter("id", NpgsqlDbType.Bigint) { Value = alertId });
        command.Parameters.Add(TextParam("@note", note));
        var updated = await command.ExecuteScalarAsync(ct);

        if (updated is not null)
        {
            return (true, false);
        }

        await using var exists = dataSource.CreateCommand("SELECT 1 FROM report.alert_events WHERE id = @id");
        exists.Parameters.Add(new NpgsqlParameter("id", NpgsqlDbType.Bigint) { Value = alertId });
        var found = await exists.ExecuteScalarAsync(ct) is not null;
        return (found, found);
    }

    // ---------------------------------------------------------------- keywords

    public async Task<IReadOnlyList<KeywordRow>> ListKeywordsAsync(CancellationToken ct)
    {
        const string sql = """
            SELECT id, keyword, match_type, severity, channel, is_active, created_at
            FROM report.keyword_rules
            ORDER BY is_active DESC, keyword
            """;

        await using var command = dataSource.CreateCommand(sql);
        await using var reader = await command.ExecuteReaderAsync(ct);
        var rows = new List<KeywordRow>();
        while (await reader.ReadAsync(ct))
        {
            rows.Add(new KeywordRow(
                reader.GetInt32(0),
                reader.GetString(1),
                reader.GetString(2),
                reader.GetString(3),
                reader.GetString(4),
                reader.GetBoolean(5),
                reader.GetFieldValue<DateTimeOffset>(6)));
        }

        return rows;
    }

    /// <summary>
    /// Inserts a rule, or updates the existing one with the same keyword (case-insensitive).
    /// A duplicate would scan every new report twice and double the alerts, so the
    /// lookup happens explicitly: the table has no unique constraint to lean on.
    /// </summary>
    public async Task<(int Id, bool Created)> UpsertKeywordAsync(
        string keyword, string matchType, string severity, string channel, bool isActive, CancellationToken ct)
    {
        await using var connection = await dataSource.OpenConnectionAsync(ct);
        await using var transaction = await connection.BeginTransactionAsync(ct);

        await using var lookup = new NpgsqlCommand(
            "SELECT id FROM report.keyword_rules WHERE lower(keyword) = lower(@keyword) ORDER BY id LIMIT 1",
            connection,
            transaction);
        lookup.Parameters.Add(TextParam("@keyword", keyword));
        var existing = await lookup.ExecuteScalarAsync(ct);

        if (existing is not null)
        {
            await using var update = new NpgsqlCommand(
                """
                UPDATE report.keyword_rules
                SET match_type = @match_type, severity = @severity, channel = @channel, is_active = @is_active
                WHERE id = @id
                """,
                connection,
                transaction);
            update.Parameters.Add(IntParam("id", (int)existing));
            update.Parameters.Add(TextParam("@match_type", matchType));
            update.Parameters.Add(TextParam("@severity", severity));
            update.Parameters.Add(TextParam("@channel", channel));
            update.Parameters.Add(new NpgsqlParameter("is_active", NpgsqlDbType.Boolean) { Value = isActive });
            await update.ExecuteNonQueryAsync(ct);
            await transaction.CommitAsync(ct);
            return ((int)existing, false);
        }

        await using var insert = new NpgsqlCommand(
            """
            INSERT INTO report.keyword_rules (keyword, match_type, severity, channel, is_active)
            VALUES (@keyword, @match_type, @severity, @channel, @is_active)
            RETURNING id
            """,
            connection,
            transaction);
        insert.Parameters.Add(TextParam("@keyword", keyword));
        insert.Parameters.Add(TextParam("@match_type", matchType));
        insert.Parameters.Add(TextParam("@severity", severity));
        insert.Parameters.Add(TextParam("@channel", channel));
        insert.Parameters.Add(new NpgsqlParameter("is_active", NpgsqlDbType.Boolean) { Value = isActive });

        var created = (int)(await insert.ExecuteScalarAsync(ct))!;
        await transaction.CommitAsync(ct);
        return (created, true);
    }

    public async Task<bool> SetKeywordActiveAsync(int id, bool isActive, CancellationToken ct)
    {
        await using var command = dataSource.CreateCommand(
            "UPDATE report.keyword_rules SET is_active = @active WHERE id = @id RETURNING id");
        command.Parameters.Add(new NpgsqlParameter("id", NpgsqlDbType.Integer) { Value = id });
        command.Parameters.Add(new NpgsqlParameter("active", NpgsqlDbType.Boolean) { Value = isActive });
        return await command.ExecuteScalarAsync(ct) is not null;
    }

    // ------------------------------------------------------------ failed files

    public async Task<IReadOnlyList<FailedFileRow>> ListFailedAsync(bool? resolved, CancellationToken ct)
    {
        const string sql = """
            SELECT f.id, f.source_file_id, sf.file_name, f.reason, f.error_detail,
                   f.retry_count, f.resolved, f.created_at
            FROM report.failed_parse_queue f
            JOIN report.source_files sf ON sf.id = f.source_file_id
            WHERE (CAST(@resolved AS boolean) IS NULL OR f.resolved = CAST(@resolved AS boolean))
            ORDER BY f.resolved, f.created_at DESC
            LIMIT 200
            """;

        await using var command = dataSource.CreateCommand(sql);
        command.Parameters.Add(new NpgsqlParameter("resolved", NpgsqlDbType.Boolean)
        {
            Value = resolved is null ? DBNull.Value : resolved.Value,
        });

        var rows = new List<FailedFileRow>();
        await using var reader = await command.ExecuteReaderAsync(ct);
        while (await reader.ReadAsync(ct))
        {
            rows.Add(new FailedFileRow(
                reader.GetInt32(0),
                reader.GetInt32(1),
                reader.GetString(2),
                reader.GetString(3),
                reader.IsDBNull(4) ? null : reader.GetString(4),
                reader.GetInt32(5),
                reader.GetBoolean(6),
                reader.GetFieldValue<DateTimeOffset>(7)));
        }

        return rows;
    }

    /// <summary>
    /// Marks a queue entry resolved. The file itself is never deleted, so a wrong click
    /// can be undone in the queue view (resolved entries stay listed).
    /// </summary>
    public async Task<bool> ResolveFailedAsync(int id, CancellationToken ct)
    {
        await using var command = dataSource.CreateCommand(
            "UPDATE report.failed_parse_queue SET resolved = TRUE WHERE id = @id RETURNING id");
        command.Parameters.Add(new NpgsqlParameter("id", NpgsqlDbType.Integer) { Value = id });
        return await command.ExecuteScalarAsync(ct) is not null;
    }

    // ---------------------------------------------------------------- settings

    public async Task<IReadOnlyList<SettingRow>> ListSettingsAsync(CancellationToken ct)
    {
        const string sql = "SELECT key, value, description, updated_at FROM report.app_settings ORDER BY key";

        await using var command = dataSource.CreateCommand(sql);
        await using var reader = await command.ExecuteReaderAsync(ct);
        var rows = new List<SettingRow>();
        while (await reader.ReadAsync(ct))
        {
            rows.Add(new SettingRow(
                reader.GetString(0),
                reader.GetString(1),
                reader.IsDBNull(2) ? null : reader.GetString(2),
                reader.GetFieldValue<DateTimeOffset>(3)));
        }

        return rows;
    }

    /// <summary>
    /// Updates only keys that already exist. A typo therefore cannot create a setting
    /// that no worker reads, which would look applied while doing nothing.
    /// </summary>
    public async Task<IReadOnlyList<string>> UpdateSettingsAsync(
        IReadOnlyDictionary<string, string> values, CancellationToken ct)
    {
        var unknown = new List<string>();
        await using var connection = await dataSource.OpenConnectionAsync(ct);
        await using var transaction = await connection.BeginTransactionAsync(ct);

        foreach (var (key, value) in values)
        {
            await using var command = new NpgsqlCommand(
                "UPDATE report.app_settings SET value = @value, updated_at = now() WHERE key = @key RETURNING key",
                connection,
                transaction);
            command.Parameters.Add(TextParam("@key", key));
            command.Parameters.Add(TextParam("@value", value ?? ""));
            var updated = await command.ExecuteScalarAsync(ct);
            if (updated is null)
            {
                unknown.Add(key);
            }
        }

        await transaction.CommitAsync(ct);
        return unknown;
    }

    // --------------------------------------------------------------- job runs

    public async Task<IReadOnlyList<JobRunRow>> ListJobsAsync(int limit, CancellationToken ct)
    {
        const string sql = """
            SELECT id, job_type, status, started_at, finished_at, error
            FROM report.job_runs
            ORDER BY started_at DESC
            LIMIT @lim
            """;

        await using var command = dataSource.CreateCommand(sql);
        command.Parameters.Add(IntParam("lim", Math.Clamp(limit, 1, 100)));

        var rows = new List<JobRunRow>();
        await using var reader = await command.ExecuteReaderAsync(ct);
        while (await reader.ReadAsync(ct))
        {
            rows.Add(new JobRunRow(
                reader.GetInt64(0),
                reader.GetString(1),
                reader.GetString(2),
                reader.GetFieldValue<DateTimeOffset>(3),
                reader.IsDBNull(4) ? null : reader.GetFieldValue<DateTimeOffset>(4),
                reader.IsDBNull(5) ? null : reader.GetString(5)));
        }

        return rows;
    }

    // ----------------------------------------------------------------- helpers

    internal static NpgsqlParameter TextParam(string name, string? value) => new(name, NpgsqlDbType.Text)
    {
        Value = string.IsNullOrWhiteSpace(value) ? DBNull.Value : value.Trim(),
    };

    internal static NpgsqlParameter DateParam(string name, DateOnly? value) => new(name, NpgsqlDbType.Date)
    {
        Value = value is null ? DBNull.Value : value.Value.ToDateTime(TimeOnly.MinValue),
    };

    internal static NpgsqlParameter IntParam(string name, int value) =>
        new(name, NpgsqlDbType.Integer) { Value = value };
}
