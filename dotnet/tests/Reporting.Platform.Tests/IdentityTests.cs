using Microsoft.Extensions.Options;
using Reporting.Platform.Core.Identity;

namespace Reporting.Platform.Tests;

public sealed class IdentityTests
{
    private static IOptions<LocalAuthOptions> Options(string passwordHash) => Microsoft.Extensions.Options.Options.Create(new LocalAuthOptions
    {
        Users = [new LocalUserOptions { Name = "ali", DisplayName = "علی", Roles = ["operator"], PasswordHash = passwordHash }],
        Roles = new Dictionary<string, List<string>>(StringComparer.OrdinalIgnoreCase)
        {
            ["operator"] = ["report.view", "report.search"],
        },
    });

    [Fact]
    public void Hash_verifies_only_the_right_password()
    {
        var hash = PasswordHasher.Hash("s3cret");

        Assert.True(PasswordHasher.Verify("s3cret", hash));
        Assert.False(PasswordHasher.Verify("s3creT", hash));
        Assert.False(PasswordHasher.Verify("s3cret", "not-a-hash"));
    }

    [Fact]
    public async Task Local_provider_rejects_a_wrong_password()
    {
        var provider = new LocalIdentityProvider(Options(PasswordHasher.Hash("s3cret")));

        Assert.Null(await provider.SignInAsync(new LoginRequest("ali", "wrong"), CancellationToken.None));
        var user = await provider.SignInAsync(new LoginRequest(" ALI ", "s3cret"), CancellationToken.None);

        Assert.NotNull(user);
        Assert.Equal("علی", user!.DisplayName);
    }

    [Fact]
    public async Task Roles_expand_into_permission_claims()
    {
        var roleOptions = Options(PasswordHasher.Hash("s3cret"));
        var provider = new LocalIdentityProvider(roleOptions);
        var user = await provider.SignInAsync(new LoginRequest("ali", "s3cret"), CancellationToken.None);

        var principal = ClaimFactory.Build(user!, roleOptions);

        Assert.True(Reporting.Platform.Core.PluginRegistry.HasPermission(principal, "report.view"));
        Assert.False(Reporting.Platform.Core.PluginRegistry.HasPermission(principal, "report.admin"));
    }
}
