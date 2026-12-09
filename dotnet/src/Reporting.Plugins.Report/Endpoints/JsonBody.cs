using System.Text.Json;

namespace Reporting.Plugins.Report.Endpoints;

/// <summary>
/// Reads request bodies by trying every spelling a caller may use.
/// Responses are snake_case, but a hand-written curl or an older client often sends
/// camelCase; rejecting that over a naming detail is a bad trade for an internal tool.
/// </summary>
internal static class JsonBody
{
    public static string? String(JsonElement body, params string[] names)
    {
        if (body.ValueKind != JsonValueKind.Object)
        {
            return null;
        }

        foreach (var property in body.EnumerateObject())
        {
            if (!names.Contains(property.Name, StringComparer.OrdinalIgnoreCase))
            {
                continue;
            }

            return property.Value.ValueKind switch
            {
                JsonValueKind.String => property.Value.GetString(),
                JsonValueKind.Number => property.Value.GetRawText(),
                JsonValueKind.True => "true",
                JsonValueKind.False => "false",
                _ => null,
            };
        }

        return null;
    }

    public static bool Bool(JsonElement body, bool fallback, params string[] names)
    {
        var raw = String(body, names);
        return bool.TryParse(raw, out var value) ? value : fallback;
    }

    public static Dictionary<string, string> StringMap(JsonElement body, string name)
    {
        var result = new Dictionary<string, string>(StringComparer.Ordinal);
        if (body.ValueKind != JsonValueKind.Object
            || !body.TryGetProperty(name, out var map)
            || map.ValueKind != JsonValueKind.Object)
        {
            return result;
        }

        foreach (var property in map.EnumerateObject())
        {
            result[property.Name] = property.Value.ValueKind switch
            {
                JsonValueKind.String => property.Value.GetString() ?? "",
                JsonValueKind.Null => "",
                _ => property.Value.GetRawText(),
            };
        }

        return result;
    }
}
