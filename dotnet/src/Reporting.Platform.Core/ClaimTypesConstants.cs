namespace Reporting.Platform.Core;

/// <summary>Claim names the host issues. Plugins read permissions through these.</summary>
public static class ClaimTypesConstants
{
    public const string Permission = "perm";
    public const string DisplayName = "display_name";
    public const string DisplayNameEn = "display_name_en";
    public const string Plugin = "plugin";
}

/// <summary>Authorization policy names shared by host and plugins.</summary>
public static class Policies
{
    public const string Authenticated = "authenticated";
    public const string PluginAdmin = "platform.plugins.admin";
}
