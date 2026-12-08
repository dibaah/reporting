using Reporting.Plugins.Report.Endpoints;
using Xunit;

namespace Reporting.Platform.Tests;

/// <summary>
/// The write endpoints reject bad input before it reaches PostgreSQL, because a wrong
/// interval would otherwise crash a Python worker hours later. These cases pin that.
/// </summary>
public class InputValidationTests
{
    [Theory]
    [InlineData("live_import_interval_minutes", "abc")]
    [InlineData("live_import_interval_minutes", "0")]
    [InlineData("keyword_check_interval_minutes", "-5")]
    [InlineData("backup_retention_count", "2.5")]
    [InlineData("missing_report_grace_minutes", "")]
    public void IntegerSetting_RejectsNonPositiveText(string key, string value)
    {
        var error = InputValidation.Settings(new Dictionary<string, string> { [key] = value });

        // An empty string means "leave as is" and must be accepted.
        if (value.Length == 0)
        {
            Assert.Null(error);
        }
        else
        {
            Assert.NotNull(error);
            Assert.Equal("invalid_integer", error.Code);
            Assert.Equal(key, error.Field);
        }
    }

    [Theory]
    [InlineData("1440", true)]
    [InlineData("5", true)]
    [InlineData("0", false)]
    [InlineData("x", false)]
    public void BackupInterval_IsValidated(string value, bool accepted)
    {
        var error = InputValidation.Settings(new Dictionary<string, string> { ["backup_interval_minutes"] = value });
        Assert.Equal(accepted, error is null);
    }

    [Theory]
    [InlineData("08:00", true)]
    [InlineData("00:00", true)]
    [InlineData("23:59", true)]
    [InlineData("24:00", false)]
    [InlineData("8:00", false)]
    [InlineData("08:60", false)]
    [InlineData("08.00", false)]
    public void DigestTime_RequiresHourColonMinute(string value, bool accepted)
    {
        var error = InputValidation.Settings(new Dictionary<string, string> { ["daily_digest_time"] = value });
        Assert.Equal(accepted, error is null);
    }

    [Fact]
    public void Settings_RejectsEmptyPayload()
    {
        Assert.NotNull(InputValidation.Settings(new Dictionary<string, string>()));
    }

    [Fact]
    public void Settings_AcceptsPlainTextKeys()
    {
        var error = InputValidation.Settings(new Dictionary<string, string>
        {
            ["timezone"] = "Asia/Tehran",
            ["notification_email"] = "ops@example.com",
            ["backup_location"] = @"\\fileserver\backups",
            ["theme"] = "dark",
        });

        Assert.Null(error);
    }

    [Fact]
    public void Theme_RejectsUnknownValue()
    {
        var error = InputValidation.Settings(new Dictionary<string, string> { ["theme"] = "blue" });
        Assert.NotNull(error);
    }

    [Fact]
    public void Keyword_AcceptsPlainWord()
    {
        Assert.Null(InputValidation.Keyword("gas leak", "phrase", "critical", "both"));
    }

    [Theory]
    [InlineData("vibration", "word", "warning", "email", true)]
    [InlineData("v", "word", "warning", "email", false)]
    [InlineData("trip", "exact", "warning", "email", false)]
    [InlineData("trip", "word", "fatal", "email", false)]
    [InlineData("trip", "word", "warning", "pager", false)]
    [InlineData("(unclosed", "regex", "critical", "email", false)]
    [InlineData("GT-\\d+", "regex", "critical", "teams", true)]
    public void Keyword_ChecksMatchTypeSeverityChannel(
        string keyword, string matchType, string severity, string channel, bool accepted)
    {
        var error = InputValidation.Keyword(keyword, matchType, severity, channel);
        Assert.Equal(accepted, error is null);
    }

    [Fact]
    public void Keyword_RejectsOverlongText()
    {
        var error = InputValidation.Keyword(new string('a', 201), "word", "info", "email");
        Assert.NotNull(error);
    }
}
