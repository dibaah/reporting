using Microsoft.AspNetCore.Routing;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;

namespace Reporting.Platform.Abstractions;

/// <summary>
/// Contract every dashboard plugin implements. The host discovers implementations
/// through dependency injection, so adding a plugin is one line in Program.cs.
/// </summary>
public interface IDashboardPlugin
{
    /// <summary>Unique machine id, e.g. "report". Used in settings, routes and audit.</summary>
    string Id { get; }

    /// <summary>Persian display name.</summary>
    string DisplayName { get; }

    /// <summary>English display name; plugins that do not set it fall back to <see cref="DisplayName"/>.</summary>
    string DisplayNameEn => DisplayName;

    /// <summary>Sidebar / card ordering.</summary>
    int Order { get; }

    /// <summary>Features this plugin can use when the host enables them.</summary>
    PluginFeature SupportedFeatures { get; }

    IReadOnlyList<MenuItem> Menu { get; }

    IReadOnlyList<PermissionDefinition> Permissions { get; }

    /// <summary>Register the plugin's own services. Called once at startup.</summary>
    void ConfigureServices(IServiceCollection services, IConfiguration configuration);

    /// <summary>Map the plugin's API endpoints. Called once after the host maps its own.</summary>
    void MapEndpoints(IEndpointRouteBuilder endpoints);

    /// <summary>Values for the home page tiles. Must not throw when data is unavailable.</summary>
    Task<IReadOnlyList<SummaryCard>> GetCardsAsync(PluginContext context, CancellationToken cancellationToken);
}

/// <summary>Runtime information the host hands to a plugin while building cards.</summary>
/// <param name="IsFeatureEnabled">Asks the host whether a feature switch is on for this plugin.</param>
public sealed record PluginContext(
    string PluginId,
    bool IsEnabled,
    Func<PluginFeature, bool> IsFeatureEnabled,
    IServiceProvider Services);
