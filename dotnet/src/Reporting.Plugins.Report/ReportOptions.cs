namespace Reporting.Plugins.Report;

public sealed class ReportOptions
{
    public const string SectionName = "Plugins:Report";

    /// <summary>Connection string name inside ConnectionStrings. Never a literal password.</summary>
    public string ConnectionStringName { get; set; } = "Report";

    /// <summary>Maximum rows a single search may return; mirrors search_engine MAX_LIMIT.</summary>
    public int MaxLimit { get; set; } = 500;

    public int DefaultLimit { get; set; } = 50;
}
