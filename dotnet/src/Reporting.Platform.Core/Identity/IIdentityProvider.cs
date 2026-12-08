using Microsoft.AspNetCore.Http;
namespace Reporting.Platform.Core.Identity;

/// <summary>A user proven by some authority (local store, Windows/AD, Entra).</summary>
public sealed record AuthenticatedUser(
    string Name,
    string DisplayName,
    IReadOnlyList<string> Roles,
    string? DisplayNameEn = null);

/// <summary>Credentials handed to the provider on the login form.</summary>
public sealed record LoginRequest(string UserName, string Password);

/// <summary>
/// The only place that knows *how* a user is proven. Everything downstream works with
/// <see cref="AuthenticatedUser"/>, so swapping the local provider for Windows/AD later
/// touches this implementation and nothing else.
/// </summary>
public interface IIdentityProvider
{
    /// <summary>Shown on the login screen so operators know which mode is active.</summary>
    string DisplayName { get; }

    /// <summary>English label for the UI language switch. Falls back to <see cref="DisplayName"/>.</summary>
    string DisplayNameEn => DisplayName;

    /// <summary>True when the provider proves identity from the request itself (SSO).</summary>
    bool IsSingleSignOn { get; }

    /// <summary>Proves a user from a form post. Returns null when credentials are wrong.</summary>
    Task<AuthenticatedUser?> SignInAsync(LoginRequest request, CancellationToken cancellationToken);

    /// <summary>Proves a user from the ambient request (Windows/Negotiate). Null when absent.</summary>
    Task<AuthenticatedUser?> ResolveAsync(HttpRequest request, CancellationToken cancellationToken);
}
