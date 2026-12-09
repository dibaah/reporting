using System.Security.Claims;
using System.Text.Json;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Routing;
using Npgsql;
using Reporting.Platform.Core.Audit;
using Reporting.Plugins.Report.Data;

namespace Reporting.Plugins.Report.Endpoints;

public static class AdminEndpoints
{
    public static void Map(RouteGroupBuilder group)
    {
        group.MapGet("/reports", ReportsAsync).RequireAuthorization("report.view");
        group.MapGet("/jobs", JobsAsync).RequireAuthorization("report.view");

        group.MapGet("/alerts", AlertsAsync).RequireAuthorization("report.alerts");
        group.MapPost("/alerts/{id:long}/acknowledge", AcknowledgeAsync).RequireAuthorization("report.alerts.ack");

        group.MapGet("/keywords", KeywordsAsync).RequireAuthorization("report.keywords");
        group.MapPost("/keywords", SaveKeywordAsync).RequireAuthorization("report.keywords");
        group.MapPost("/keywords/{id:int}/active", ToggleKeywordAsync).RequireAuthorization("report.keywords");

        group.MapGet("/failed", FailedAsync).RequireAuthorization("report.failed");
        group.MapPost("/failed/{id:int}/resolve", ResolveFailedAsync).RequireAuthorization("report.failed");

        group.MapGet("/settings", SettingsAsync).RequireAuthorization("report.settings");
        group.MapPost("/settings", SaveSettingsAsync).RequireAuthorization("report.settings");
    }

    // ---------------------------------------------------------------- reports

    private static Task<IResult> ReportsAsync(
        ReportAdminStore store, string? type, DateOnly? date_from, DateOnly? date_to,
        int? limit, int? offset, CancellationToken ct) =>
        Guarded(async () =>
        {
            if (date_from is not null && date_to is not null && date_from > date_to)
            {
                return Results.BadRequest(new
                {
                    error = "date_from بعد از date_to است.",
                    code = "date_range_invalid",
                });
            }

            return Results.Ok(await store.ListReportsAsync(type, date_from, date_to, limit ?? 50, offset ?? 0, ct));
        });

    private static Task<IResult> JobsAsync(ReportAdminStore store, int? limit, CancellationToken ct) =>
        Guarded(async () => Results.Ok(await store.ListJobsAsync(limit ?? 20, ct)));

    // ----------------------------------------------------------------- alerts

    private static Task<IResult> AlertsAsync(
        ReportAdminStore store, string? status, string? severity, int? limit, int? offset, CancellationToken ct) =>
        Guarded(async () =>
        {
            if (status is not null && status is not ("new" or "sent" or "acknowledged"))
            {
                return Results.BadRequest(new { error = "status نامعتبر است.", code = "invalid_status" });
            }

            return Results.Ok(await store.ListAlertsAsync(status, severity, limit ?? 50, offset ?? 0, ct));
        });

    private static Task<IResult> AcknowledgeAsync(
        ReportAdminStore store, IAuditWriter audit, HttpContext http, long id, JsonElement body, CancellationToken ct) =>
        Guarded(async () =>
        {
            var note = JsonBody.String(body, "note", "action_note", "actionNote");
            var (found, already) = await store.AcknowledgeAsync(id, note, ct);
            if (!found)
            {
                return Results.NotFound(new { error = "هشدار پیدا نشد.", code = "alert_not_found" });
            }

            if (!already)
            {
                await audit.WriteAsync(new AuditEntry(
                    DateTimeOffset.UtcNow,
                    Actor(http),
                    "report",
                    "report.alert.acknowledge",
                    $"alert:{id}",
                    new Dictionary<string, string?> { ["note"] = note }));
            }

            return Results.Ok(new { id, acknowledged = true, already_acknowledged = already });
        });

    // --------------------------------------------------------------- keywords

    private static Task<IResult> KeywordsAsync(ReportAdminStore store, CancellationToken ct) =>
        Guarded(async () => Results.Ok(await store.ListKeywordsAsync(ct)));

    private static Task<IResult> SaveKeywordAsync(
        ReportAdminStore store, IAuditWriter audit, HttpContext http, JsonElement body, CancellationToken ct) =>
        Guarded(async () =>
        {
            var keyword = (JsonBody.String(body, "keyword", "text") ?? "").Trim();
            var matchType = JsonBody.String(body, "match_type", "matchType") ?? "";
            var severity = JsonBody.String(body, "severity") ?? "";
            var channel = JsonBody.String(body, "channel") ?? "";
            var isActive = JsonBody.Bool(body, fallback: true, "is_active", "isActive", "active");
            var invalid = InputValidation.Keyword(keyword, matchType, severity, channel);
            if (invalid is not null)
            {
                return Results.BadRequest(new { error = invalid.Message, code = invalid.Code, field = invalid.Field });
            }

            var (id, created) = await store.UpsertKeywordAsync(keyword, matchType, severity, channel, isActive, ct);
            await audit.WriteAsync(new AuditEntry(
                DateTimeOffset.UtcNow,
                Actor(http),
                "report",
                "report.keyword.save",
                $"keyword:{id}",
                new Dictionary<string, string?>
                {
                    ["keyword"] = keyword,
                    ["match_type"] = matchType,
                    ["severity"] = severity,
                    ["is_active"] = isActive.ToString(),
                }), ct);

            return Results.Ok(new { id, created });
        });

    private static Task<IResult> ToggleKeywordAsync(
        ReportAdminStore store, IAuditWriter audit, HttpContext http, int id, JsonElement body, CancellationToken ct) =>
        Guarded(async () =>
        {
            var isActive = JsonBody.Bool(body, fallback: true, "is_active", "isActive", "active");
            if (!await store.SetKeywordActiveAsync(id, isActive, ct))
            {
                return Results.NotFound(new { error = "قاعده پیدا نشد.", code = "keyword_not_found" });
            }

            await audit.WriteAsync(new AuditEntry(
                DateTimeOffset.UtcNow,
                Actor(http),
                "report",
                "report.keyword.toggle",
                $"keyword:{id}",
                new Dictionary<string, string?> { ["is_active"] = isActive.ToString() }), ct);

            return Results.Ok(new { id, is_active = isActive });
        });

    // ----------------------------------------------------------- failed files

    private static Task<IResult> FailedAsync(ReportAdminStore store, bool? resolved, CancellationToken ct) =>
        Guarded(async () => Results.Ok(await store.ListFailedAsync(resolved, ct)));

    private static Task<IResult> ResolveFailedAsync(
        ReportAdminStore store, IAuditWriter audit, HttpContext http, int id, CancellationToken ct) =>
        Guarded(async () =>
        {
            if (!await store.ResolveFailedAsync(id, ct))
            {
                return Results.NotFound(new { error = "ردیف پیدا نشد.", code = "failed_not_found" });
            }

            await audit.WriteAsync(new AuditEntry(
                DateTimeOffset.UtcNow,
                Actor(http),
                "report",
                "report.failed.resolve",
                $"failed:{id}"), ct);

            return Results.Ok(new { id, resolved = true });
        });

    // --------------------------------------------------------------- settings

    private static Task<IResult> SettingsAsync(ReportAdminStore store, CancellationToken ct) =>
        Guarded(async () => Results.Ok(await store.ListSettingsAsync(ct)));

    private static Task<IResult> SaveSettingsAsync(
        ReportAdminStore store, IAuditWriter audit, HttpContext http, JsonElement body, CancellationToken ct) =>
        Guarded(async () =>
        {
            var values = JsonBody.StringMap(body, "values");

            // Intervals and retention counts are read by the Python workers as integers,
            // so a non-number is rejected here instead of failing a worker at night.
            var invalid = InputValidation.Settings(values);
            if (invalid is not null)
            {
                return Results.BadRequest(new { error = invalid.Message, code = invalid.Code, field = invalid.Field });
            }

            var unknown = await store.UpdateSettingsAsync(values, ct);
            if (unknown.Count > 0)
            {
                return Results.BadRequest(new { error = "کلید ناشناخته.", code = "unknown_settings", unknown });
            }

            await audit.WriteAsync(new AuditEntry(
                DateTimeOffset.UtcNow,
                Actor(http),
                "report",
                "report.settings.update",
                "settings",
                values.ToDictionary(pair => pair.Key, pair => (string?)pair.Value)), ct);

            return Results.Ok(new { updated = values.Keys.ToArray() });
        });

    // ---------------------------------------------------------------- helpers

    private static string Actor(HttpContext http) =>
        http.User.FindFirstValue(ClaimTypes.NameIdentifier) ?? http.User.Identity?.Name ?? "anonymous";

    internal static async Task<IResult> Guarded(Func<Task<IResult>> action)
    {
        try
        {
            return await action();
        }
        catch (NpgsqlException)
        {
            return Results.Problem(
                title: "پایگاه داده در دسترس نیست",
                detail: "اتصال به PostgreSQL برقرار نشد. تنظیمات ConnectionStrings:Report را بررسی کنید.",
                statusCode: StatusCodes.Status503ServiceUnavailable,
                extensions: new Dictionary<string, object?> { ["code"] = "database_unavailable" });
        }
    }
}
