using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Routing;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;
using Npgsql;
using Reporting.Platform.Abstractions;
using Reporting.Plugins.Report.Data;
using Reporting.Plugins.Report.Endpoints;

namespace Reporting.Plugins.Report;

/// <summary>
/// The REPORT plugin: read-only browsing and search over the <c>report</c> schema.
/// Workflow is deliberately not requested; reports are final when they arrive by mail.
/// </summary>
public sealed class ReportPlugin : IDashboardPlugin
{
    public string Id => "report";

    public string DisplayName => "گزارش‌ها";

    public string DisplayNameEn => "Reports";

    public int Order => 100;

    public PluginFeature SupportedFeatures => PluginFeature.Notifications | PluginFeature.Audit;

    public IReadOnlyList<MenuItem> Menu { get; } =
    [
        new("search", "جست‌وجوی گزارش", "/report/search", "report.search", 10, "گزارش‌ها",
            "Search", "Reports"),
        new("reports", "فهرست گزارش‌ها", "/report/reports", "report.view", 20, "گزارش‌ها",
            "Report list", "Reports"),
        new("alerts", "هشدارها", "/report/alerts", "report.alerts", 30, "گزارش‌ها",
            "Alerts", "Reports"),
        new("keywords", "کلیدواژه‌ها", "/report/keywords", "report.keywords", 40, "مدیریت",
            "Keywords", "Administration"),
        new("failed", "فایل‌های ناموفق", "/report/failed", "report.failed", 50, "مدیریت",
            "Failed files", "Administration"),
        new("settings", "تنظیمات گزارش", "/report/settings", "report.settings", 90, "مدیریت",
            "Report settings", "Administration"),
    ];

    public IReadOnlyList<PermissionDefinition> Permissions { get; } =
    [
        new("report.view", "دیدن فهرست و جزئیات گزارش", "گزارش‌ها",
            "View the report list and a report", "Reports"),
        new("report.search", "جست‌وجو در متن گزارش‌ها", "گزارش‌ها",
            "Search inside report text", "Reports"),
        new("report.alerts", "دیدن هشدارهای کلمات کلیدی", "گزارش‌ها",
            "View keyword alerts", "Reports"),
        new("report.alerts.ack", "تأیید هشدار و ثبت یادداشت", "گزارش‌ها",
            "Acknowledge an alert with a note", "Reports"),
        new("report.keywords", "مدیریت کلیدواژه‌ها و شدت هشدار", "مدیریت",
            "Manage keywords and severity", "Administration"),
        new("report.failed", "دیدن و بستن فایل‌های ناموفق", "مدیریت",
            "View and resolve failed files", "Administration"),
        new("report.settings", "ویرایش تنظیمات پلاگین گزارش", "مدیریت",
            "Edit the report plugin settings", "Administration"),
    ];

    public void ConfigureServices(IServiceCollection services, IConfiguration configuration)
    {
        services.Configure<ReportOptions>(configuration.GetSection(ReportOptions.SectionName));

        var options = configuration.GetSection(ReportOptions.SectionName).Get<ReportOptions>() ?? new ReportOptions();
        var connectionString = configuration.GetConnectionString(options.ConnectionStringName)
            ?? throw new InvalidOperationException(
                $"ConnectionStrings:{options.ConnectionStringName} is missing; the report plugin cannot start.");

        // One pooled data source for the whole plugin. The password stays in the connection
        // string, which stays in configuration/environment, never in code.
        services.AddSingleton(_ => new NpgsqlDataSourceBuilder(connectionString).Build());
        services.AddSingleton<ReportStore>();
        services.AddSingleton<ReportAdminStore>();
    }

    public void MapEndpoints(IEndpointRouteBuilder endpoints)
    {
        var group = endpoints.MapGroup("/api/report");
        ReportEndpoints.Map(group);
        AdminEndpoints.Map(group);
    }

    public async Task<IReadOnlyList<SummaryCard>> GetCardsAsync(PluginContext context, CancellationToken cancellationToken)
    {
        var store = context.Services.GetRequiredService<ReportStore>();
        var options = context.Services.GetRequiredService<IOptions<ReportOptions>>().Value;

        try
        {
            var stats = await store.StatsAsync(cancellationToken);
            var hasRange = stats.FirstReportDate is not null && stats.LastReportDate is not null;
            var range = hasRange
                ? $"{stats.FirstReportDate:yyyy/MM/dd} – {stats.LastReportDate:yyyy/MM/dd}"
                : "بدون داده";
            var rangeEn = hasRange
                ? $"{stats.FirstReportDate:yyyy/MM/dd} – {stats.LastReportDate:yyyy/MM/dd}"
                : "No data";

            return
            [
                new("report.count", "گزارش‌های ثبت‌شده", stats.Reports.ToString("N0"), "همه انواع",
                    "/report/reports", "info", 10,
                    TitleEn: "Reports stored", HintEn: "All types"),
                new("report.lines", "خطوط استخراج‌شده", stats.Lines.ToString("N0"), "قابل جست‌وجو",
                    "/report/search", "success", 20,
                    TitleEn: "Lines extracted", HintEn: "Searchable"),
                new("report.range", "بازه پوشش", range, "اولین و آخرین گزارش", null, "neutral", 30,
                    TitleEn: "Coverage", ValueEn: rangeEn, HintEn: "First and last report"),
                new("report.alerts.open", "هشدارهای رسیدگی‌نشده", stats.OpenAlerts.ToString("N0"),
                    stats.OpenAlerts == 0 ? "همه هشدارها بررسی شده‌اند" : "در انتظار تأیید",
                    "/report/alerts", stats.OpenAlerts == 0 ? "success" : "warning", 35,
                    TitleEn: "Open alerts",
                    HintEn: stats.OpenAlerts == 0 ? "All alerts are handled" : "Waiting for acknowledgement"),
                new("report.failed", "فایل‌های ناموفق", stats.FailedFiles.ToString("N0"),
                    stats.FailedFiles == 0 ? "همه فایل‌ها پردازش شدند" : "نیاز به بررسی",
                    "/report/failed", stats.FailedFiles == 0 ? "success" : "critical", 40,
                    TitleEn: "Failed files",
                    HintEn: stats.FailedFiles == 0 ? "Every file was processed" : "Needs attention"),
            ];
        }
        catch (Exception)
        {
            // A card must never break the home page; show that data is unavailable instead.
            return [new("report.unavailable", "گزارش‌ها", "در دسترس نیست", "اتصال به پایگاه داده برقرار نشد",
                null, "warning", 10,
                TitleEn: "Reports", ValueEn: "Unavailable", HintEn: "The database connection failed")];
        }
    }
}
