namespace Reporting.Platform.Core;

/// <summary>Per-plugin switches owned by the host, never by the plugin itself.</summary>
public sealed class PluginState
{
    public bool Enabled { get; set; } = true;

    /// <summary>Features the host grants to this plugin.</summary>
    public HashSet<string> Features { get; set; } = new(StringComparer.OrdinalIgnoreCase);
}

/// <summary>Persistence boundary for plugin switches.</summary>
/// <remarks>
/// The skeleton ships a file-based store so the host has no schema of its own yet.
/// Phase 10 replaces it with a <c>platform.plugin_states</c> table; nothing else changes.
/// </remarks>
public interface IPluginStateStore
{
    PluginState Get(string pluginId);

    void Save(string pluginId, PluginState state);
}
