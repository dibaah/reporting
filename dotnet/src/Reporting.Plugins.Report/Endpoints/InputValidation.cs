using System.Text.RegularExpressions;

namespace Reporting.Plugins.Report.Endpoints;

/// <summary>
/// A rejection the client can translate: the code is stable, the message is a Persian
/// fallback for callers that only show text, and the field names the offending input.
/// </summary>
internal sealed record ValidationError(string Code, string? Field, string Message);

/// <summary>
/// Pure rules for the write endpoints. Kept out of the minimal-API handlers so they
/// can be tested without a database: a bad interval must be rejected here, not by a
/// Python worker that reads the value at 3 a.m.
/// </summary>
internal static class InputValidation
{
    public static readonly string[] MatchTypes = ["word", "phrase", "regex"];
    public static readonly string[] Severities = ["critical", "warning", "info"];
    public static readonly string[] Channels = ["email", "teams", "both"];

    /// <summary>Settings the Python workers parse as positive integers.</summary>
    public static readonly string[] IntegerSettings =
    [
        "live_import_interval_minutes",
        "keyword_check_interval_minutes",
        "backup_interval_minutes",
        "backup_retention_count",
        "missing_report_grace_minutes",
    ];

    private static readonly Regex Clock = new(@"^([01]\d|2[0-3]):[0-5]\d$", RegexOptions.Compiled);

    /// <summary>Returns the first problem with a keyword rule, or null when it is acceptable.</summary>
    public static ValidationError? Keyword(string keyword, string matchType, string severity, string channel)
    {
        if (keyword.Length < 2)
        {
            return new("keyword_too_short", "keyword", "کلیدواژه باید حداقل دو نویسه باشد.");
        }

        if (keyword.Length > 200)
        {
            return new("keyword_too_long", "keyword", "کلیدواژه بیش از حد بلند است.");
        }

        if (!MatchTypes.Contains(matchType))
        {
            return new("invalid_match_type", "match_type", "match_type باید word، phrase یا regex باشد.");
        }

        if (!Severities.Contains(severity))
        {
            return new("invalid_severity", "severity", "severity باید critical، warning یا info باشد.");
        }

        if (!Channels.Contains(channel))
        {
            return new("invalid_channel", "channel", "channel باید email، teams یا both باشد.");
        }

        if (matchType == "regex" && !IsValidRegex(keyword))
        {
            return new("invalid_regex", "keyword", "عبارت منظم معتبر نیست.");
        }

        return null;
    }

    /// <summary>Returns the first unusable setting value, or null when all are usable.</summary>
    public static ValidationError? Settings(IReadOnlyDictionary<string, string> values)
    {
        if (values.Count == 0)
        {
            return new("empty_payload", null, "هیچ مقداری ارسال نشد.");
        }

        foreach (var key in IntegerSettings)
        {
            if (values.TryGetValue(key, out var raw) && raw.Length > 0
                && (!int.TryParse(raw, out var number) || number <= 0))
            {
                return new("invalid_integer", key, $"{key} باید عددی بزرگ‌تر از صفر باشد.");
            }
        }

        if (values.TryGetValue("daily_digest_time", out var time) && time.Length > 0 && !Clock.IsMatch(time))
        {
            return new("invalid_digest_time", "daily_digest_time", "daily_digest_time باید به شکل HH:MM باشد.");
        }

        if (values.TryGetValue("theme", out var theme) && theme.Length > 0
            && theme is not ("light" or "dark" or "system"))
        {
            return new("invalid_theme", "theme", "theme باید light، dark یا system باشد.");
        }

        return null;
    }

    public static bool IsValidRegex(string pattern)
    {
        try
        {
            _ = new Regex(pattern, RegexOptions.None, TimeSpan.FromMilliseconds(200));
            return true;
        }
        catch (ArgumentException)
        {
            return false;
        }
    }
}
