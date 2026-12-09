namespace Reporting.Platform.Abstractions;

/// <summary>
/// Optional capabilities a plugin can ask from the platform core.
/// The host decides which of them are switched on; a plugin must degrade
/// gracefully when a feature is off instead of failing to load.
/// </summary>
[Flags]
public enum PluginFeature
{
    None = 0,
    Workflow = 1 << 0,
    Signatures = 1 << 1,
    Notifications = 1 << 2,
    Audit = 1 << 3,
    Attachments = 1 << 4,
}
