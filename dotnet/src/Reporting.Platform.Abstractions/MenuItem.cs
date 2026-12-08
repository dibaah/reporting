namespace Reporting.Platform.Abstractions;

/// <summary>A single navigation entry contributed by a plugin.</summary>
/// <param name="Key">Stable identifier inside the plugin, e.g. "search".</param>
/// <param name="Title">Persian caption shown in the sidebar.</param>
/// <param name="Href">Host-relative route, e.g. "/report/search".</param>
/// <param name="Permission">Permission required to see the item; null means "any signed-in user".</param>
/// <param name="Order">Sort weight inside its group.</param>
/// <param name="Group">Sidebar group caption.</param>
/// <param name="TitleEn">English caption; the shell falls back to <paramref name="Title"/>.</param>
/// <param name="GroupEn">English group caption.</param>
public sealed record MenuItem(
    string Key,
    string Title,
    string Href,
    string? Permission = null,
    int Order = 100,
    string Group = "عمومی",
    string? TitleEn = null,
    string? GroupEn = null);

/// <summary>A tile rendered on the dashboard home page.</summary>
/// <param name="TitleEn">English title; falls back to <paramref name="Title"/>.</param>
/// <param name="ValueEn">English value, for word values such as "no data".</param>
/// <param name="HintEn">English hint.</param>
public sealed record SummaryCard(
    string Key,
    string Title,
    string Value,
    string? Hint = null,
    string? Href = null,
    string Tone = "info",
    int Order = 100,
    string? TitleEn = null,
    string? ValueEn = null,
    string? HintEn = null);

/// <summary>A permission a plugin introduces. The host turns it into a claim policy.</summary>
/// <param name="Name">Machine name, e.g. "report.search".</param>
/// <param name="Title">Persian label shown in the admin screen.</param>
public sealed record PermissionDefinition(
    string Name, string Title, string Group, string? TitleEn = null, string? GroupEn = null);
