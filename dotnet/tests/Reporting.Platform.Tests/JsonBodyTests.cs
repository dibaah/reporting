using System.Text.Json;
using Reporting.Plugins.Report.Endpoints;
using Xunit;

namespace Reporting.Platform.Tests;

/// <summary>
/// Responses are snake_case, but a curl call or an older client sends camelCase.
/// Reading both spellings is deliberate, so these cases pin the tolerance.
/// </summary>
public class JsonBodyTests
{
    private static JsonElement Parse(string json) => JsonDocument.Parse(json).RootElement.Clone();

    [Fact]
    public void String_ReadsSnakeCase()
    {
        var body = Parse("""{"user_name":"admin"}""");
        Assert.Equal("admin", JsonBody.String(body, "user_name", "userName"));
    }

    [Fact]
    public void String_ReadsCamelCase()
    {
        var body = Parse("""{"userName":"admin"}""");
        Assert.Equal("admin", JsonBody.String(body, "user_name", "userName"));
    }

    [Theory]
    [InlineData("5", "5")]
    [InlineData("true", "true")]
    [InlineData("false", "false")]
    public void String_ConvertsScalars(string json, string expected)
    {
        var body = Parse($$"""{"value":{{json}}}""");
        Assert.Equal(expected, JsonBody.String(body, "value"));
    }

    [Fact]
    public void String_ReturnsNullForObjectValue()
    {
        var body = Parse("""{"value":{"nested":1}}""");
        Assert.Null(JsonBody.String(body, "value"));
    }

    [Fact]
    public void String_ReturnsNullForNullLiteral()
    {
        var body = Parse("""{"value":null}""");
        Assert.Null(JsonBody.String(body, "value"));
    }

    [Fact]
    public void String_ReturnsNullOnNonObjectBody()
    {
        Assert.Null(JsonBody.String(Parse("[]"), "value"));
    }

    [Fact]
    public void Bool_FallsBackWhenMissing()
    {
        Assert.True(JsonBody.Bool(Parse("{}"), fallback: true, "is_active"));
        Assert.False(JsonBody.Bool(Parse("{}"), fallback: false, "is_active"));
    }

    [Fact]
    public void Bool_ReadsCamelCaseAlias()
    {
        Assert.False(JsonBody.Bool(Parse("""{"isActive":false}"""), fallback: true, "is_active", "isActive"));
    }

    [Fact]
    public void StringMap_ReadsValues()
    {
        var map = JsonBody.StringMap(Parse("""{"values":{"timezone":"Asia/Tehran","count":14}}"""), "values");

        Assert.Equal("Asia/Tehran", map["timezone"]);
        Assert.Equal("14", map["count"]);
    }

    [Fact]
    public void StringMap_TreatsNullAsEmpty()
    {
        var map = JsonBody.StringMap(Parse("""{"values":{"backup_location":null}}"""), "values");

        Assert.Equal("", map["backup_location"]);
    }

    [Fact]
    public void StringMap_ReturnsEmptyForWrongShape()
    {
        Assert.Empty(JsonBody.StringMap(Parse("""{"values":[1,2]}"""), "values"));
        Assert.Empty(JsonBody.StringMap(Parse("{}"), "values"));
    }
}
