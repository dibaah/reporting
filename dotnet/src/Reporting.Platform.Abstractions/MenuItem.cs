namespace Reporting.Platform.Abstractions;

/// <summary>A single navigation entry contributed by a plugin.</summary>
/// <param name="Key">Stable identifier inside the plugin, e.g. "search".</param>
/// <param name="Title">Persian caption shown in the sidebar.</param>
/// <param name="Href">Host-relative route, e.g. "/report/search".</param>
/// <param name="Permission">Permission required to see the item; null means "any signed-in user".</param>
/// <param name="Order">Sort weight inside its group.</param>
/// <param name="Group">Sidebar group caption.</param>
public sealed record MenuItem(
    string Key,
    string Title,
    string Href,
    string? Permission = null,
    int Order = 100,
    string Group = "عمومی");

/// <summary>A tile rendered on the dashboard home page.</summary>
public sealed record SummaryCard(
    string Key,
    string Title,
    string Value,
    string? Hint = null,
    string? Href = null,
    string Tone = "info",
    int Order = 100);

/// <summary>A permission a plugin introduces. The host turns it into a claim policy.</summary>
/// <param name="Name">Machine name, e.g. "report.search".</param>
/// <param name="Title">Persian label shown in the admin screen.</param>
public sealed record PermissionDefinition(string Name, string Title, string Group);
