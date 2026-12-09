using System.Security.Claims;
using Reporting.Platform.Abstractions;
using Reporting.Platform.Core;
using Reporting.Platform.Core.Identity;

namespace Reporting.Platform.Tests;

public sealed class PluginRegistryTests : IDisposable
{
    private readonly string _statePath = Path.Combine(Path.GetTempPath(), $"plugin-states-{Guid.NewGuid():N}.json");

    private sealed class FakePlugin : IDashboardPlugin
    {
        public string Id => "demo";
        public string DisplayName => "نمونه";
        public int Order => 1;
        public PluginFeature SupportedFeatures => PluginFeature.Workflow | PluginFeature.Audit;

        public IReadOnlyList<MenuItem> Menu { get; } =
        [
            new("open", "باز", "/demo/open", "demo.open", 10, "نمونه"),
            new("admin", "مدیریت", "/demo/admin", "demo.admin", 20, "مدیریت"),
        ];

        public IReadOnlyList<PermissionDefinition> Permissions { get; } =
        [
            new("demo.open", "باز کردن", "نمونه"),
            new("demo.admin", "مدیریت نمونه", "مدیریت"),
        ];

        public void ConfigureServices(IServiceCollection services, IConfiguration configuration) { }

        public void MapEndpoints(IEndpointRouteBuilder endpoints) { }

        public Task<IReadOnlyList<SummaryCard>> GetCardsAsync(PluginContext context, CancellationToken cancellationToken) =>
            Task.FromResult<IReadOnlyList<SummaryCard>>([]);
    }

    private PluginRegistry Registry(IPluginStateStore? store = null) =>
        new([new FakePlugin()], store ?? new FilePluginStateStore(_statePath));

    private static ClaimsPrincipal User(params string[] permissions)
    {
        var claims = permissions.Select(p => new Claim(ClaimTypesConstants.Permission, p));
        return new ClaimsPrincipal(new ClaimsIdentity(claims, "test"));
    }

    [Fact]
    public void Menu_only_lists_items_the_user_may_open()
    {
        var menu = Registry().MenuFor(User("demo.open"));

        Assert.Equal(["open"], menu.Select(e => e.Item.Key));
    }

    [Fact]
    public void Wildcard_permission_opens_every_item()
    {
        Assert.Equal(2, Registry().MenuFor(User("*")).Count);
    }

    [Fact]
    public void Anonymous_user_sees_nothing()
    {
        Assert.Empty(Registry().MenuFor(null));
    }

    [Fact]
    public void Feature_is_off_until_the_host_grants_it()
    {
        var store = new FilePluginStateStore(_statePath);
        var registry = Registry(store);

        Assert.False(registry.IsFeatureEnabled("demo", PluginFeature.Workflow));

        store.Save("demo", new PluginState { Enabled = true, Features = ["Workflow"] });

        Assert.True(registry.IsFeatureEnabled("demo", PluginFeature.Workflow));
        Assert.False(registry.IsFeatureEnabled("demo", PluginFeature.Signatures));
    }

    [Fact]
    public void Granted_feature_still_requires_plugin_support()
    {
        var store = new FilePluginStateStore(_statePath);
        store.Save("demo", new PluginState { Enabled = true, Features = ["Signatures"] });

        Assert.False(Registry(store).IsFeatureEnabled("demo", PluginFeature.Signatures));
    }

    [Fact]
    public void Disabled_plugin_disappears_from_menu_and_permissions()
    {
        var store = new FilePluginStateStore(_statePath);
        store.Save("demo", new PluginState { Enabled = false });
        var registry = Registry(store);

        Assert.Empty(registry.MenuFor(User("*")));
        Assert.Empty(registry.AllPermissions);
    }

    public void Dispose()
    {
        if (File.Exists(_statePath))
        {
            File.Delete(_statePath);
        }
    }
}
