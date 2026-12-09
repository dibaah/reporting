using Reporting.Plugins.Report.Data;

namespace Reporting.Platform.Tests;

public sealed class HighlightTests
{
    [Fact]
    public void Marks_matches_case_insensitively()
    {
        var html = ReportStore.Highlight("Pump K-101 tripped", ["k-101"]);

        Assert.Equal("Pump <mark>K-101</mark> tripped", html);
    }

    [Fact]
    public void Escapes_html_so_report_text_cannot_inject_markup()
    {
        var html = ReportStore.Highlight("<script>alert(1)</script>", ["alert"]);

        Assert.Contains("&lt;script&gt;", html);
        Assert.DoesNotContain("<script>", html);
        Assert.Contains("<mark>alert</mark>", html);
    }

    [Fact]
    public void Handles_empty_text_and_no_terms()
    {
        Assert.Equal("", ReportStore.Highlight(null, ["x"]));
        Assert.Equal("plain", ReportStore.Highlight("plain", []));
    }

    [Fact]
    public void Query_terms_drop_quotes_and_single_characters()
    {
        Assert.Equal(["pump", "K-101"], ReportStore.QueryTerms("\"pump\" K-101 a"));
    }
}
