using System.Text.Json;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.Authorization;
using Microsoft.Extensions.Options;
using Reporting.Platform.Abstractions;
using Reporting.Platform.Core;
using Reporting.Platform.Core.Audit;
using Reporting.Platform.Core.Identity;
using Reporting.Platform.Web.Hosting;
using Reporting.Plugins.Report;

// Turns a password into the hash that appsettings.json expects:
//   dotnet run --project src/Reporting.Platform.Web -- --hash-password "secret"
if (args is ["--hash-password", var plain])
{
    Console.WriteLine(PasswordHasher.Hash(plain));
    return;
}

var builder = WebApplication.CreateBuilder(args);

// Runs as a normal console app in development and as a Windows service in production.
// The call does nothing on Linux or when started from a console.
builder.Host.UseWindowsService(options => options.ServiceName = "ReportingPlatformHost");

// Local overrides (password hashes, connection strings) stay out of the repository.
builder.Configuration.AddJsonFile("appsettings.Local.json", optional: true, reloadOnChange: false);

// ---------------------------------------------------------------- plugins
// The only place the host names a plugin. Adding one is one line here plus a
// project reference; the approved list in Master Plan Phase 12 follows the same shape.
IDashboardPlugin[] plugins = [new ReportPlugin()];

// A Windows service has no console, so the log also lands in a daily file.
// Set Platform:FileLog to false to keep stdout only.
if (builder.Configuration.GetValue("Platform:FileLog", true))
{
    var logFolder = builder.Configuration["Platform:LogFolder"] ?? "logs";
    if (!Path.IsPathRooted(logFolder))
    {
        logFolder = Path.Combine(builder.Environment.ContentRootPath, logFolder);
    }

    builder.Logging.AddProvider(new FileLoggerProvider(logFolder, LogLevel.Information, keepDays: 14));
}

var stateFile = builder.Configuration["Platform:PluginStateFile"]
    ?? Path.Combine(builder.Environment.ContentRootPath, "data", "plugin-states.json");

var stateStore = new FilePluginStateStore(stateFile);
var registry = new PluginRegistry(plugins, stateStore);

builder.Services.AddSingleton(registry);
builder.Services.AddSingleton<IPluginStateStore>(stateStore);
builder.Services.AddSingleton<IReadOnlyList<IDashboardPlugin>>(plugins);

var auditFile = builder.Configuration["Platform:AuditFile"]
    ?? Path.Combine(builder.Environment.ContentRootPath, "data", "audit.jsonl");

builder.Services.AddSingleton<IAuditWriter>(new FileAuditWriter(auditFile));
builder.Services.AddSingleton(TimeProvider.System);

// ---------------------------------------------------------------- identity
builder.Services.Configure<LocalAuthOptions>(builder.Configuration.GetSection(LocalAuthOptions.SectionName));
builder.Services.AddSingleton<IIdentityProvider, LocalIdentityProvider>();

builder.Services
    .AddAuthentication(CookieAuthenticationDefaults.AuthenticationScheme)
    .AddCookie(options =>
    {
        options.Cookie.Name = "reporting_auth";
        options.Cookie.HttpOnly = true;
        options.Cookie.SameSite = SameSiteMode.Lax;
        options.Cookie.SecurePolicy = CookieSecurePolicy.SameAsRequest;
        options.LoginPath = "/login";
        options.LogoutPath = "/api/auth/logout";
        options.AccessDeniedPath = "/denied";
        options.ExpireTimeSpan = TimeSpan.FromHours(8);
        options.SlidingExpiration = true;
        options.Events.OnRedirectToLogin = context =>
        {
            // API callers get 401 instead of an HTML redirect.
            if (context.Request.Path.StartsWithSegments("/api"))
            {
                context.Response.StatusCode = StatusCodes.Status401Unauthorized;
                return Task.CompletedTask;
            }

            context.Response.Redirect(context.RedirectUri);
            return Task.CompletedTask;
        };
        options.Events.OnRedirectToAccessDenied = context =>
        {
            if (context.Request.Path.StartsWithSegments("/api"))
            {
                context.Response.StatusCode = StatusCodes.Status403Forbidden;
                return Task.CompletedTask;
            }

            context.Response.Redirect(context.RedirectUri);
            return Task.CompletedTask;
        };
    });

// One policy per permission a plugin declares, plus the two platform policies.
builder.Services.AddAuthorization(options =>
{
    options.AddPolicy(Policies.Authenticated, policy => policy.RequireAuthenticatedUser());
    options.AddPolicy(Policies.PluginAdmin, policy => policy
        .RequireAuthenticatedUser()
        .RequireAssertion(ctx => PluginRegistry.HasPermission(ctx.User, Policies.PluginAdmin)));

    foreach (var permission in plugins.SelectMany(p => p.Permissions).DistinctBy(p => p.Name))
    {
        options.AddPolicy(permission.Name, policy => policy
            .RequireAuthenticatedUser()
            .RequireAssertion(ctx => PluginRegistry.HasPermission(ctx.User, permission.Name)));
    }
});

// snake_case on the wire so the .NET host and the existing Python preview API
// return the same JSON shapes for the same data.
builder.Services.ConfigureHttpJsonOptions(options =>
{
    options.SerializerOptions.PropertyNamingPolicy = JsonNamingPolicy.SnakeCaseLower;
});

builder.Services.AddProblemDetails();

foreach (var plugin in plugins)
{
    plugin.ConfigureServices(builder.Services, builder.Configuration);
}

var app = builder.Build();

// A placeholder hash means every sign-in fails; say so loudly at startup instead of
// leaving an operator to debug a 401.
var authOptions = app.Services.GetRequiredService<IOptions<LocalAuthOptions>>().Value;
if (authOptions.Users.Any(u => string.IsNullOrWhiteSpace(u.PasswordHash) || u.PasswordHash == "REPLACE_WITH_HASH"))
{
    app.Logger.LogWarning(
        "Auth:Users has a placeholder password hash; sign-in will fail. " +
        "Run 'dotnet run --project src/Reporting.Platform.Web -- --hash-password <secret>' " +
        "and put the result in appsettings.Local.json.");
}

app.UseExceptionHandler();
app.UseStatusCodePages();
app.UseAuthentication();
app.UseAuthorization();
app.UseDefaultFiles();
app.UseStaticFiles();

AuthEndpoints.Map(app);
ShellEndpoints.Map(app);

foreach (var plugin in plugins)
{
    plugin.MapEndpoints(app);
}

// A cheap probe for the service monitor and the backup script: no database access,
// so a stopped database still answers and the operator sees the difference.
app.MapGet("/api/health", (IConfiguration configuration) => Results.Ok(new
{
    status = "ok",
    pid = Environment.ProcessId,
    started_at = System.Diagnostics.Process.GetCurrentProcess().StartTime.ToUniversalTime(),
    version = typeof(Program).Assembly.GetName().Version?.ToString(),
    content_root = AppContext.BaseDirectory,
    auth_configured = configuration.GetSection("Auth:Users").Exists(),
})).AllowAnonymous();

app.MapFallbackToFile("index.html");

app.Run();
