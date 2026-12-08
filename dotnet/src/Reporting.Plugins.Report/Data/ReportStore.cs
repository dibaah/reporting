using System.Globalization;
using System.Text;
using Npgsql;
using NpgsqlTypes;

namespace Reporting.Plugins.Report.Data;

/// <summary>Filters accepted by the search endpoint; same names as the Python API.</summary>
public sealed record SearchFilters(
    string? Query,
    string Mode,
    string? ReportType,
    DateOnly? DateFrom,
    DateOnly? DateTo,
    string? Equipment);

public sealed record SearchHit(
    long LineId,
    int ReportId,
    DateOnly ReportDate,
    string? ReportType,
    string? Shift,
    int LineNo,
    string? Section,
    string? Label,
    string? Text,
    decimal? NumericValue,
    string? Unit,
    float Rank)
{
    public string SectionHtml { get; init; } = "";
    public string LabelHtml { get; init; } = "";
    public string TextHtml { get; init; } = "";
}

public sealed record SearchPage(int Limit, int Offset, bool HasMore, IReadOnlyList<SearchHit> Hits);

public sealed record ReportTypeRow(int Id, string Name, string Frequency, bool IsActive);

public sealed record ReportStats(
    long Reports,
    long Lines,
    DateOnly? FirstReportDate,
    DateOnly? LastReportDate,
    long FailedFiles,
    long OpenAlerts,
    DateTimeOffset? LastImportAt,
    IReadOnlyList<ReportTypeRow> ByType);

public sealed record ReportHeader(
    int Id,
    string? ReportType,
    DateOnly ReportDate,
    string? Shift,
    string? SourceFile,
    DateTimeOffset CreatedAt,
    IReadOnlyDictionary<string, object?> Header,
    IReadOnlyList<ReportLineRow> Lines);

public sealed record ReportLineRow(
    long Id,
    int LineNo,
    string? Section,
    string? Label,
    string? Text,
    decimal? NumericValue,
    string? Unit);

/// <summary>
/// Read-only access to the <c>report</c> schema. The Python workers stay the only writers;
/// this class calls the same SQL function the preview UI calls, so both agree by construction.
/// </summary>
public sealed class ReportStore(NpgsqlDataSource dataSource)
{
    private const int MaxLimit = 500;

    public async Task<SearchPage> SearchAsync(SearchFilters filters, int limit, int offset, CancellationToken ct)
    {
        var mode = filters.Mode is "partial" ? "partial" : "fulltext";
        limit = Math.Clamp(limit <= 0 ? 50 : limit, 1, MaxLimit);
        offset = Math.Max(0, offset);

        const string sql = """
            SELECT line_id, report_id, report_date, report_type, shift, line_no,
                   section, label, text, numeric_value, unit, rank
            FROM report.search_report_lines(
                CAST(@q AS text), CAST(@mode AS text), CAST(@rt AS text),
                CAST(@df AS date), CAST(@dt AS date), CAST(@eq AS text),
                @lim, @off)
            """;

        await using var command = dataSource.CreateCommand(sql);
        command.Parameters.Add(Text("@q", Clean(filters.Query)));
        command.Parameters.Add(Text("@mode", mode));
        command.Parameters.Add(Text("@rt", Clean(filters.ReportType)));
        command.Parameters.Add(Date("@df", filters.DateFrom));
        command.Parameters.Add(Date("@dt", filters.DateTo));
        command.Parameters.Add(Text("@eq", Clean(filters.Equipment)));
        command.Parameters.Add(new NpgsqlParameter("lim", NpgsqlDbType.Integer) { Value = limit + 1 });
        command.Parameters.Add(new NpgsqlParameter("off", NpgsqlDbType.Integer) { Value = offset });

        var terms = QueryTerms(filters.Query);
        var hits = new List<SearchHit>(capacity: Math.Min(limit, 64));

        await using var reader = await command.ExecuteReaderAsync(ct);
        while (await reader.ReadAsync(ct))
        {
            var hit = new SearchHit(
                reader.GetInt64(0),
                reader.GetInt32(1),
                DateOnly.FromDateTime(reader.GetDateTime(2)),
                reader.IsDBNull(3) ? null : reader.GetString(3),
                reader.IsDBNull(4) ? null : reader.GetString(4),
                reader.GetInt32(5),
                reader.IsDBNull(6) ? null : reader.GetString(6),
                reader.IsDBNull(7) ? null : reader.GetString(7),
                reader.IsDBNull(8) ? null : reader.GetString(8),
                reader.IsDBNull(9) ? null : reader.GetDecimal(9),
                reader.IsDBNull(10) ? null : reader.GetString(10),
                reader.IsDBNull(11) ? 0f : reader.GetFloat(11))
            {
                SectionHtml = Highlight(reader.IsDBNull(6) ? null : reader.GetString(6), terms),
                LabelHtml = Highlight(reader.IsDBNull(7) ? null : reader.GetString(7), terms),
                TextHtml = Highlight(reader.IsDBNull(8) ? null : reader.GetString(8), terms),
            };
            hits.Add(hit);
        }

        var hasMore = hits.Count > limit;
        if (hasMore)
        {
            hits.RemoveAt(hits.Count - 1);
        }

        return new SearchPage(limit, offset, hasMore, hits);
    }

    public async Task<ReportStats> StatsAsync(CancellationToken ct)
    {
        const string sql = """
            SELECT (SELECT count(*) FROM report.reports),
                   (SELECT count(*) FROM report.report_lines),
                   (SELECT min(report_date) FROM report.reports),
                   (SELECT max(report_date) FROM report.reports),
                   (SELECT count(*) FROM report.failed_parse_queue WHERE resolved IS FALSE),
                   (SELECT count(*) FROM report.alert_events WHERE status <> 'acknowledged'),
                   (SELECT max(ingested_at) FROM report.source_files)
            """;

        await using var command = dataSource.CreateCommand(sql);
        await using var reader = await command.ExecuteReaderAsync(ct);
        if (!await reader.ReadAsync(ct))
        {
            return new ReportStats(0, 0, null, null, 0, 0, null, await TypesAsync(ct));
        }

        return new ReportStats(
            reader.GetInt64(0),
            reader.GetInt64(1),
            reader.IsDBNull(2) ? null : DateOnly.FromDateTime(reader.GetDateTime(2)),
            reader.IsDBNull(3) ? null : DateOnly.FromDateTime(reader.GetDateTime(3)),
            reader.GetInt64(4),
            reader.GetInt64(5),
            reader.IsDBNull(6) ? null : reader.GetFieldValue<DateTimeOffset>(6),
            await TypesAsync(ct));
    }

    public async Task<IReadOnlyList<ReportTypeRow>> TypesAsync(CancellationToken ct)
    {
        const string sql = """
            SELECT rt.id, rt.name, rt.frequency, rt.is_active
            FROM report.report_types rt
            WHERE rt.is_active IS TRUE
            ORDER BY rt.name
            """;

        await using var command = dataSource.CreateCommand(sql);
        await using var reader = await command.ExecuteReaderAsync(ct);
        var rows = new List<ReportTypeRow>();
        while (await reader.ReadAsync(ct))
        {
            rows.Add(new ReportTypeRow(
                reader.GetInt32(0),
                reader.GetString(1),
                reader.GetString(2),
                reader.GetBoolean(3)));
        }

        return rows;
    }

    public async Task<ReportHeader?> ReportAsync(int reportId, CancellationToken ct)
    {
        const string headerSql = """
            SELECT r.id, rt.name, r.report_date, r.shift, sf.file_name, r.created_at, r.header
            FROM report.reports r
            JOIN report.report_types rt ON rt.id = r.report_type_id
            JOIN report.source_files sf ON sf.id = r.source_file_id
            WHERE r.id = @id
            """;

        await using var headerCommand = dataSource.CreateCommand(headerSql);
        headerCommand.Parameters.Add(new NpgsqlParameter("id", NpgsqlDbType.Integer) { Value = reportId });

        int id;
        string? reportType;
        DateOnly reportDate;
        string? shift;
        string? sourceFile;
        DateTimeOffset createdAt;
        var header = new Dictionary<string, object?>(StringComparer.Ordinal);

        await using (var reader = await headerCommand.ExecuteReaderAsync(ct))
        {
            if (!await reader.ReadAsync(ct))
            {
                return null;
            }

            id = reader.GetInt32(0);
            reportType = reader.GetString(1);
            reportDate = DateOnly.FromDateTime(reader.GetDateTime(2));
            shift = reader.IsDBNull(3) ? null : reader.GetString(3);
            sourceFile = reader.GetString(4);
            createdAt = reader.GetFieldValue<DateTimeOffset>(5);

            if (!reader.IsDBNull(6))
            {
                using var document = System.Text.Json.JsonDocument.Parse(reader.GetString(6));
                foreach (var property in document.RootElement.EnumerateObject())
                {
                    if (property.Name.StartsWith('_'))
                    {
                        continue;
                    }

                    header[property.Name] = property.Value.ValueKind switch
                    {
                        System.Text.Json.JsonValueKind.String => property.Value.GetString(),
                        System.Text.Json.JsonValueKind.Number => property.Value.GetRawText(),
                        System.Text.Json.JsonValueKind.True => true,
                        System.Text.Json.JsonValueKind.False => false,
                        _ => null,
                    };
                }
            }
        }

        const string linesSql = """
            SELECT id, line_no, section, label, text, numeric_value, unit
            FROM report.report_lines
            WHERE report_id = @id
            ORDER BY line_no
            """;

        await using var linesCommand = dataSource.CreateCommand(linesSql);
        linesCommand.Parameters.Add(new NpgsqlParameter("id", NpgsqlDbType.Integer) { Value = reportId });
        await using var linesReader = await linesCommand.ExecuteReaderAsync(ct);

        var lines = new List<ReportLineRow>();
        while (await linesReader.ReadAsync(ct))
        {
            lines.Add(new ReportLineRow(
                linesReader.GetInt64(0),
                linesReader.GetInt32(1),
                linesReader.IsDBNull(2) ? null : linesReader.GetString(2),
                linesReader.IsDBNull(3) ? null : linesReader.GetString(3),
                linesReader.IsDBNull(4) ? null : linesReader.GetString(4),
                linesReader.IsDBNull(5) ? null : linesReader.GetDecimal(5),
                linesReader.IsDBNull(6) ? null : linesReader.GetString(6)));
        }

        return new ReportHeader(id, reportType, reportDate, shift, sourceFile, createdAt, header, lines);
    }

    private static NpgsqlParameter Text(string name, string? value) => new(name, NpgsqlDbType.Text)
    {
        Value = string.IsNullOrWhiteSpace(value) ? DBNull.Value : value.Trim(),
    };

    private static NpgsqlParameter Date(string name, DateOnly? value) => new(name, NpgsqlDbType.Date)
    {
        Value = value is null ? DBNull.Value : value.Value.ToDateTime(TimeOnly.MinValue),
    };

    private static string? Clean(string? value) =>
        string.IsNullOrWhiteSpace(value) ? null : value.Trim();

    /// <summary>Same term extraction as search_engine.highlight: whitespace split, quotes stripped.</summary>
    public static IReadOnlyList<string> QueryTerms(string? query)
    {
        if (string.IsNullOrWhiteSpace(query))
        {
            return [];
        }

        return query
            .Split([' ', '\t', '\n', '\r', '"', '\''], StringSplitOptions.RemoveEmptyEntries)
            .Select(t => t.Trim())
            .Where(t => t.Length > 1)
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .ToList();
    }

    /// <summary>
    /// HTML-encodes the value and wraps matches in &lt;mark&gt;. The client must never
    /// inject raw database text, which is why every *Html field is built here.
    /// </summary>
    public static string Highlight(string? value, IReadOnlyList<string> terms)
    {
        if (string.IsNullOrEmpty(value))
        {
            return "";
        }

        var builder = new StringBuilder(value.Length + 32);
        var index = 0;
        while (index < value.Length)
        {
            var match = terms
                .Select(term => (term, at: value.IndexOf(term, index, StringComparison.OrdinalIgnoreCase)))
                .Where(x => x.at >= 0)
                .OrderBy(x => x.at)
                .ThenByDescending(x => x.term.Length)
                .FirstOrDefault();

            if (match.term is null)
            {
                builder.Append(Escape(value[index..]));
                break;
            }

            builder.Append(Escape(value[index..match.at]));
            builder.Append("<mark>")
                   .Append(Escape(value.Substring(match.at, match.term.Length)))
                   .Append("</mark>");
            index = match.at + match.term.Length;
        }

        return builder.ToString();
    }

    public static string Escape(string value) =>
        value.Replace("&", "&amp;", StringComparison.Ordinal)
             .Replace("<", "&lt;", StringComparison.Ordinal)
             .Replace(">", "&gt;", StringComparison.Ordinal)
             .Replace("\"", "&quot;", StringComparison.Ordinal);
}
