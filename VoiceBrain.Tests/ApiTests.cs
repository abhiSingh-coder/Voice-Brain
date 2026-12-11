using System.Net;
using System.Net.Http.Json;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.Configuration;

namespace VoiceBrain.Tests;

public class ApiTests : IClassFixture<WebApplicationFactory<Program>>
{
    private readonly HttpClient _client;

    public ApiTests(WebApplicationFactory<Program> factory)
    {
        _client = factory.WithWebHostBuilder(b => b.ConfigureAppConfiguration((_, cfg) =>
            cfg.AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["Auth:JwtKey"] = "test-key-test-key-test-key-test-key-1234",
                ["Auth:Username"] = "tester",
                ["ConnectionStrings:Default"] = "Server=localhost;Database=none;Trusted_Connection=True;TrustServerCertificate=True"
            })))
            .CreateClient();
    }

    [Fact]
    public async Task Health_is_open_and_returns_ok()
    {
        var res = await _client.GetAsync("/health");
        Assert.Equal(HttpStatusCode.OK, res.StatusCode);
    }

    [Theory]
    [InlineData("/api/v1/tasks")]
    [InlineData("/api/v1/notes")]
    [InlineData("/api/v1/transcripts")]
    public async Task Protected_endpoints_return_401_without_a_token(string url)
    {
        var res = await _client.GetAsync(url);
        Assert.Equal(HttpStatusCode.Unauthorized, res.StatusCode);
    }

    [Fact]
    public async Task Login_with_wrong_credentials_returns_401()
    {
        var res = await _client.PostAsJsonAsync("/api/v1/auth/login", new { username = "tester", password = "nope" });
        Assert.Equal(HttpStatusCode.Unauthorized, res.StatusCode);
    }

    [Fact]
    public async Task Telegram_webhook_rejects_a_missing_secret()
    {
        var res = await _client.PostAsJsonAsync("/api/telegram/webhook", new { update_id = 1 });
        Assert.Equal(HttpStatusCode.Unauthorized, res.StatusCode);
    }
}