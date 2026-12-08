using System.Security.Claims;
using System.Text.Json;
using Microsoft.AspNetCore.Authentication;
using Microsoft.Extensions.Options;
using Microsoft.AspNetCore.Authentication.Cookies;
using Reporting.Platform.Core;
using Reporting.Platform.Core.Identity;

namespace Reporting.Platform.Web.Hosting;



public static class AuthEndpoints
{
    public static void Map(WebApplication app)
    {
        app.MapGet("/api/auth/methods", (IIdentityProvider provider) => Results.Ok(new
        {
            provider = provider.DisplayName,
            provider_en = provider.DisplayNameEn,
            sso = provider.IsSingleSignOn,
        })).AllowAnonymous();

        app.MapPost("/api/auth/login", async (
            HttpContext http,
            JsonElement body,
            IIdentityProvider provider,
            IOptions<LocalAuthOptions> roleOptions,
            ILoggerFactory loggers) =>
        {
            var userName = ReadString(body, "user_name", "userName", "username");
            var password = ReadString(body, "password", "pass");

            if (string.IsNullOrWhiteSpace(userName) || string.IsNullOrEmpty(password))
            {
                return Results.BadRequest(new { error = "نام کاربری و رمز عبور لازم است.", code = "credentials_required" });
            }

            var user = await provider.SignInAsync(new LoginRequest(userName, password), http.RequestAborted);

            if (user is null)
            {
                // Deliberately vague: do not reveal whether the account exists.
                loggers.CreateLogger("Auth").LogWarning("Failed sign-in for {User}", userName);
                await Task.Delay(250, http.RequestAborted);
                return Results.Unauthorized();
            }

            var principal = ClaimFactory.Build(user, roleOptions);
            await http.SignInAsync(CookieAuthenticationDefaults.AuthenticationScheme, principal, new AuthenticationProperties
            {
                IsPersistent = true,
                ExpiresUtc = DateTimeOffset.UtcNow.AddHours(8),
            });

            loggers.CreateLogger("Auth").LogInformation("Sign-in {User} roles={Roles}", user.Name, string.Join(',', user.Roles));
            return Results.Ok(Describe(principal));
        }).AllowAnonymous();

        app.MapPost("/api/auth/logout", async (HttpContext http) =>
        {
            await http.SignOutAsync(CookieAuthenticationDefaults.AuthenticationScheme);
            return Results.Ok(new { signed_out = true });
        }).RequireAuthorization(Policies.Authenticated);

        app.MapGet("/api/auth/me", (HttpContext http) => Results.Ok(Describe(http.User)))
            .RequireAuthorization(Policies.Authenticated);
    }

    /// <summary>
    /// Accepts snake_case (the wire format) and camelCase (hand-written requests), so a
    /// payload typed by a human in curl is not rejected over a naming detail.
    /// </summary>
    private static string ReadString(JsonElement body, params string[] names)
    {
        if (body.ValueKind != JsonValueKind.Object)
        {
            return "";
        }

        foreach (var property in body.EnumerateObject())
        {
            if (!names.Contains(property.Name, StringComparer.OrdinalIgnoreCase))
            {
                continue;
            }

            return property.Value.ValueKind switch
            {
                JsonValueKind.String => property.Value.GetString() ?? "",
                JsonValueKind.Number => property.Value.GetRawText(),
                _ => "",
            };
        }

        return "";
    }

    private static object Describe(ClaimsPrincipal user) => new
    {
        user_name = user.FindFirstValue(ClaimTypes.NameIdentifier) ?? user.Identity?.Name,
        display_name = user.FindFirstValue(ClaimTypesConstants.DisplayName),
        display_name_en = user.FindFirstValue(ClaimTypesConstants.DisplayNameEn)
            ?? user.FindFirstValue(ClaimTypesConstants.DisplayName),
        roles = user.FindAll(ClaimTypes.Role).Select(c => c.Value).ToArray(),
        permissions = user.FindAll(ClaimTypesConstants.Permission).Select(c => c.Value).ToArray(),
    };
}
