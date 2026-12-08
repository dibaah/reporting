using Microsoft.AspNetCore.Authorization;
using Reporting.Platform.Abstractions;
using Reporting.Platform.Core;
using Reporting.Platform.Core.Audit;
using System.Security.Claims;

namespace Reporting.Platform.Web.Hosting;

public sealed record PluginSwitch(bool Enabled, string[]? Features);

public static class ShellEndpoints
{
    public static void Map(WebApplication app)
    {
        var shell = app.MapGroup("/api/shell").RequireAuthorization(Policies.Authenticated);

        // Sidebar: already filtered by plugin state, feature switches and permissions.
        shell.MapGet("/menu", (HttpContext http, PluginRegistry registry) =>
        {
            var groups = registry.MenuFor(http.User)
                .GroupBy(entry => entry.Item.Group)
                .Select(group => new
                {
                    group = group.Key,
                    // The shell picks one of the two spellings; both are always present.
                    group_en = group.Select(entry => entry.Item.GroupEn).FirstOrDefault(name => name is not null) ?? group.Key,
                    items = group.Select(entry => new
                    {
                        plugin = entry.PluginId,
                        key = entry.Item.Key,
                        title = entry.Item.Title,
                        title_en = entry.Item.TitleEn ?? entry.Item.Title,
                        href = entry.Item.Href,
                    }).ToArray(),
                })
                .ToArray();

            return Results.Ok(new { groups });
        });

        // Home tiles: every enabled plugin contributes its own, the host only sorts them.
        shell.MapGet("/cards", async (PluginRegistry registry, IServiceProvider services, CancellationToken ct) =>
        {
            var cards = new List<object>();
            foreach (var plugin in registry.Plugins.Where(p => registry.IsEnabled(p.Id)))
            {
                var context = new PluginContext(
                    plugin.Id,
                    IsEnabled: true,
                    IsFeatureEnabled: feature => registry.IsFeatureEnabled(plugin.Id, feature),
                    Services: services);

                foreach (var card in await plugin.GetCardsAsync(context, ct))
                {
                    cards.Add(new
                    {
                        plugin = plugin.Id,
                        key = card.Key,
                        title = card.Title,
                        title_en = card.TitleEn ?? card.Title,
                        value = card.Value,
                        value_en = card.ValueEn ?? card.Value,
                        hint = card.Hint,
                        hint_en = card.HintEn ?? card.Hint,
                        href = card.Href,
                        tone = card.Tone,
                        order = card.Order,
                    });
                }
            }

            return Results.Ok(new { cards });
        });

        shell.MapGet("/plugins", (PluginRegistry registry) => Results.Ok(new
        {
            plugins = registry.Plugins.Select(plugin => new
            {
                id = plugin.Id,
                display_name = plugin.DisplayName,
                display_name_en = plugin.DisplayNameEn,
                order = plugin.Order,
                enabled = registry.IsEnabled(plugin.Id),
                supported_features = Enum.GetValues<PluginFeature>()
                    .Where(feature => plugin.SupportedFeatures.HasFlag(feature) && feature != PluginFeature.None)
                    .Select(feature => feature.ToString())
                    .ToArray(),
                menu = plugin.Menu.Count,
                permissions = plugin.Permissions.Select(p => p.Name).ToArray(),
            }).ToArray(),
        })).RequireAuthorization(Policies.PluginAdmin);

        // Runtime feature switches. This is how Phase 10 turns workflow on for FCR
        // without redeploying anything, and why plugins must degrade when a feature is off.
        shell.MapPost("/plugins/{id}/switches", async (
            HttpContext http,
            string id,
            PluginSwitch body,
            PluginRegistry registry,
            IPluginStateStore store,
            IAuditWriter audit) =>
        {
            var plugin = registry.Find(id);
            if (plugin is null)
            {
                return Results.NotFound(new { error = "پلاگین پیدا نشد.", code = "plugin_not_found" });
            }

            var requested = (body.Features ?? []).Select(f => f.Trim()).Where(f => f.Length > 0).ToArray();
            var unsupported = requested
                .Where(feature => !Enum.TryParse<PluginFeature>(feature, ignoreCase: true, out var parsed)
                                  || !plugin.SupportedFeatures.HasFlag(parsed))
                .ToArray();

            if (unsupported.Length > 0)
            {
                return Results.BadRequest(new
                {
                    error = "قابلیت پشتیبانی نمی‌شود.",
                    code = "feature_not_supported",
                    unsupported,
                });
            }

            store.Save(id, new PluginState
            {
                Enabled = body.Enabled,
                Features = new HashSet<string>(requested, StringComparer.OrdinalIgnoreCase),
            });

            await audit.WriteAsync(new AuditEntry(
                DateTimeOffset.UtcNow,
                http.User.FindFirstValue(ClaimTypes.NameIdentifier) ?? "unknown",
                "platform",
                "platform.plugin.switches",
                $"plugin:{id}",
                new Dictionary<string, string?>
                {
                    ["enabled"] = body.Enabled.ToString(),
                    ["features"] = string.Join(',', requested),
                }));

            return Results.Ok(new { id, enabled = body.Enabled, features = requested });
        }).RequireAuthorization(Policies.PluginAdmin);
    }
}
