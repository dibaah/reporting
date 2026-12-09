using System.Text.Json;

namespace Reporting.Platform.Core;

/// <summary>JSON-file store: one file, human editable, no database dependency.</summary>
public sealed class FilePluginStateStore : IPluginStateStore
{
    private static readonly JsonSerializerOptions JsonOptions = new()
    {
        WriteIndented = true,
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
    };

    private readonly string _path;
    private readonly Lock _gate = new();
    private Dictionary<string, PluginState>? _cache;

    public FilePluginStateStore(string path) => _path = path;

    public PluginState Get(string pluginId)
    {
        lock (_gate)
        {
            var data = Load();
            return data.TryGetValue(pluginId, out var state) ? state : new PluginState();
        }
    }

    public void Save(string pluginId, PluginState state)
    {
        lock (_gate)
        {
            var data = Load();
            data[pluginId] = state;
            var directory = Path.GetDirectoryName(_path);
            if (!string.IsNullOrEmpty(directory))
            {
                Directory.CreateDirectory(directory);
            }

            File.WriteAllText(_path, JsonSerializer.Serialize(data, JsonOptions));
            _cache = data;
        }
    }

    private Dictionary<string, PluginState> Load()
    {
        if (_cache is not null)
        {
            return _cache;
        }

        if (!File.Exists(_path))
        {
            return _cache = new Dictionary<string, PluginState>(StringComparer.OrdinalIgnoreCase);
        }

        var json = File.ReadAllText(_path);
        var parsed = JsonSerializer.Deserialize<Dictionary<string, PluginState>>(json, JsonOptions);
        return _cache = new Dictionary<string, PluginState>(
            parsed ?? new Dictionary<string, PluginState>(),
            StringComparer.OrdinalIgnoreCase);
    }
}
