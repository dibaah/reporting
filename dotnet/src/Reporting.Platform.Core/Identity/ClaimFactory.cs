using System.Security.Claims;
using Microsoft.Extensions.Options;

namespace Reporting.Platform.Core.Identity;

/// <summary>Expands roles into permission claims exactly once, at sign-in.</summary>
public static class ClaimFactory
{
    public static ClaimsPrincipal Build(AuthenticatedUser user, IOptions<LocalAuthOptions> roleOptions)
    {
        var bundles = roleOptions.Value.Roles;
        var permissions = new SortedSet<string>(StringComparer.Ordinal);

        foreach (var role in user.Roles)
        {
            if (!bundles.TryGetValue(role, out var granted))
            {
                continue;
            }

            foreach (var permission in granted.Where(p => !string.IsNullOrWhiteSpace(p)))
            {
                permissions.Add(permission.Trim());
            }
        }

        var claims = new List<Claim>
        {
            new(ClaimTypes.NameIdentifier, user.Name),
            new(ClaimTypes.Name, user.Name),
            new(ClaimTypesConstants.DisplayName, user.DisplayName),
        };

        if (!string.IsNullOrWhiteSpace(user.DisplayNameEn))
        {
            claims.Add(new Claim(ClaimTypesConstants.DisplayNameEn, user.DisplayNameEn));
        }

        claims.AddRange(user.Roles.Select(r => new Claim(ClaimTypes.Role, r)));
        claims.AddRange(permissions.Select(p => new Claim(ClaimTypesConstants.Permission, p)));

        var identity = new ClaimsIdentity(claims, authenticationType: "Reporting");
        return new ClaimsPrincipal(identity);
    }
}
