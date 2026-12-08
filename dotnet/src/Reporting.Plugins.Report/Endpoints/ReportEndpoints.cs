using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Routing;
using Npgsql;
using Reporting.Plugins.Report.Data;

namespace Reporting.Plugins.Report.Endpoints;

public static class ReportEndpoints
{
    public static void Map(RouteGroupBuilder group)
    {
        group.MapGet("/search", SearchAsync).RequireAuthorization("report.search");
        group.MapGet("/stats", StatsAsync).RequireAuthorization("report.view");
        group.MapGet("/types", TypesAsync).RequireAuthorization("report.view");
        group.MapGet("/reports/{id:int}", ReportAsync).RequireAuthorization("report.view");
    }

    /// <summary>
    /// A missing database is an operational state, not a bug: answer 503 with a Persian
    /// message instead of leaking a stack trace through the generic error handler.
    /// </summary>
    private static async Task<IResult> Guarded(Func<Task<IResult>> action)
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

    private static Task<IResult> SearchAsync(
        ReportStore store,
        string? q,
        string? mode,
        string? report_type,
        DateOnly? date_from,
        DateOnly? date_to,
        string? equipment,
        int? limit,
        int? offset,
        CancellationToken ct)
    {
        if (date_from is not null && date_to is not null && date_from > date_to)
        {
            return Task.FromResult<IResult>(Results.BadRequest(new { error = "date_from بعد از date_to است.", code = "date_range_invalid" }));
        }

        return Guarded(async () =>
        {
        var filters = new SearchFilters(q, mode ?? "fulltext", report_type, date_from, date_to, equipment);
        var page = await store.SearchAsync(filters, limit ?? 50, offset ?? 0, ct);
        return Results.Ok(page);
        });
    }

    private static Task<IResult> StatsAsync(ReportStore store, CancellationToken ct) =>
        Guarded(async () => Results.Ok(await store.StatsAsync(ct)));

    private static Task<IResult> TypesAsync(ReportStore store, CancellationToken ct) =>
        Guarded(async () => Results.Ok(await store.TypesAsync(ct)));

    private static Task<IResult> ReportAsync(ReportStore store, int id, CancellationToken ct) =>
        Guarded(async () =>
        {
            var report = await store.ReportAsync(id, ct);
            return report is null ? Results.NotFound(new { error = "گزارش پیدا نشد.", code = "report_not_found" }) : Results.Ok(report);
        });
}
