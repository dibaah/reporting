using System.Security.Claims;
using Reporting.Platform.Abstractions;

namespace Reporting.Platform.Core;

/// <summary>
/// Single source of truth for "which plugins exist, which are on, what may this user see".
/// </summary>
public sealed class PluginRegistry
{
    private readonly Dictionary<string, IDashboardPlugin> _plugins;
    private readonly IPluginStateStore _states;

    public PluginRegistry(IEnumerable<IDashboardPlugin> plugins, IPluginStateStore states)
    {
        _plugins = plugins.ToDictionary(p => p.Id, StringComparer.OrdinalIgnoreCase);
        _states = states;
    }

    public IReadOnlyList<IDashboardPlugin> Plugins =>
        _plugins.Values.OrderBy(p => p.Order).ThenBy(p => p.Id, StringComparer.Ordinal).ToList();

    public IDashboardPlugin? Find(string pluginId) =>
        _plugins.TryGetValue(pluginId, out var plugin) ? plugin : null;

    public bool IsEnabled(string pluginId) =>
        Find(pluginId) is not null && _states.Get(pluginId).Enabled;

    /// <summary>
    /// A feature is on only when the host granted it AND the plugin declared support for it.
    /// This keeps a misconfigured settings file from handing a plugin something it cannot use.
    /// </summary>
    public bool IsFeatureEnabled(string pluginId, PluginFeature feature)
    {
        var plugin = Find(pluginId);
        if (plugin is null || !plugin.SupportedFeatures.HasFlag(feature))
        {
            return false;
        }

        var state = _states.Get(pluginId);
        return state.Enabled && state.Features.Contains(feature.ToString());
    }

    public IEnumerable<PermissionDefinition> AllPermissions =>
        Plugins.Where(p => IsEnabled(p.Id)).SelectMany(p => p.Permissions);

    /// <summary>Menu of every enabled plugin, filtered by the caller's permissions.</summary>
    public IReadOnlyList<MenuEntry> MenuFor(ClaimsPrincipal? user)
    {
        var entries = new List<MenuEntry>();
        foreach (var plugin in Plugins.Where(p => IsEnabled(p.Id)))
        {
            foreach (var item in plugin.Menu)
            {
                if (item.Permission is null || HasPermission(user, item.Permission))
                {
                    entries.Add(new MenuEntry(plugin.Id, item));
                }
            }
        }

        return entries
            .OrderBy(e => e.Item.Group, StringComparer.Ordinal)
            .ThenBy(e => e.Item.Order)
            .ThenBy(e => e.Item.Key, StringComparer.Ordinal)
            .ToList();
    }

    public static bool HasPermission(ClaimsPrincipal? user, string permission)
    {
        if (user?.Identity?.IsAuthenticated != true)
        {
            return false;
        }

        var granted = user.FindAll(ClaimTypesConstants.Permission).Select(c => c.Value).ToList();
        return granted.Contains("*", StringComparer.Ordinal)
               || granted.Contains(permission, StringComparer.OrdinalIgnoreCase);
    }
}

public sealed record MenuEntry(string PluginId, MenuItem Item);
