using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Options;

namespace Reporting.Platform.Core.Identity;

public sealed class LocalAuthOptions
{
    public const string SectionName = "Auth";

    /// <summary>Users kept in configuration for now. Phase 9 moves them to a table.</summary>
    public List<LocalUserOptions> Users { get; set; } = [];

    /// <summary>Role to permission bundles. "*" means every permission.</summary>
    public Dictionary<string, List<string>> Roles { get; set; } = new(StringComparer.OrdinalIgnoreCase);
}

public sealed class LocalUserOptions
{
    public string Name { get; set; } = "";
    public string DisplayName { get; set; } = "";

    /// <summary>Optional English display name; the account name is used when empty.</summary>
    public string DisplayNameEn { get; set; } = "";
    public List<string> Roles { get; set; } = [];
    public string PasswordHash { get; set; } = "";
}

/// <summary>Cookie login against a configuration-backed user list. Intended for pilots.</summary>
public sealed class LocalIdentityProvider(IOptions<LocalAuthOptions> options) : IIdentityProvider
{
    private readonly LocalAuthOptions _options = options.Value;

    public string DisplayName => "ورود محلی (نام کاربری و رمز)";

    public string DisplayNameEn => "Local sign-in (username and password)";

    public bool IsSingleSignOn => false;

    public Task<AuthenticatedUser?> SignInAsync(LoginRequest request, CancellationToken cancellationToken)
    {
        var user = _options.Users.FirstOrDefault(
            u => string.Equals(u.Name, request.UserName.Trim(), StringComparison.OrdinalIgnoreCase));

        if (user is null || !PasswordHasher.Verify(request.Password, user.PasswordHash))
        {
            return Task.FromResult<AuthenticatedUser?>(null);
        }

        var roles = user.Roles
            .Where(r => !string.IsNullOrWhiteSpace(r))
            .Select(r => r.Trim())
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .ToList();

        return Task.FromResult<AuthenticatedUser?>(
            new AuthenticatedUser(
                user.Name,
                string.IsNullOrWhiteSpace(user.DisplayName) ? user.Name : user.DisplayName,
                roles,
                string.IsNullOrWhiteSpace(user.DisplayNameEn) ? null : user.DisplayNameEn));
    }

    public Task<AuthenticatedUser?> ResolveAsync(HttpRequest request, CancellationToken cancellationToken) =>
        Task.FromResult<AuthenticatedUser?>(null);
}
