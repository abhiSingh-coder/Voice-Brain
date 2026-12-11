using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.Extensions.Options;
using VoiceBrain.Api.Options;

namespace VoiceBrain.Api.Services;

public class GroqEditInterpreter : IEditInterpreter
{
    private const string SystemPrompt = """
        The speaker wants to change an existing task. Return ONLY a JSON object: {"title":string|null,"due":string|null}
        Rules:
        - Fill "title" only if the speaker wants to rename the task, with the new title in their words.
        - Fill "due" only if they want a new time or date, exactly as said (e.g. "Saturday 6 PM"). Never convert it to a date.
        - Use null for anything they did not ask to change.
        """;

    private static readonly JsonSerializerOptions Json = new() { PropertyNameCaseInsensitive = true };
    private record Raw(string? Title, string? Due);

    private readonly HttpClient _http;
    private readonly GroqOptions _opts;

    public GroqEditInterpreter(HttpClient http, IOptions<GroqOptions> opts)
    {
        _http = http;
        _opts = opts.Value;
        _http.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", _opts.ApiKey);
    }

    public async Task<TaskEdit> InterpretAsync(string text, CancellationToken ct = default)
    {
        var body = new
        {
            model = _opts.ChatModel,
            temperature = 0,
            response_format = new { type = "json_object" },
            messages = new object[]
            {
                new { role = "system", content = SystemPrompt },
                new { role = "user", content = text }
            }
        };

        using var res = await _http.PostAsJsonAsync("chat/completions", body, ct);
        res.EnsureSuccessStatusCode();

        using var doc = JsonDocument.Parse(await res.Content.ReadAsStringAsync(ct));
        var content = doc.RootElement.GetProperty("choices")[0]
                         .GetProperty("message").GetProperty("content").GetString();

        Raw? raw;
        try { raw = JsonSerializer.Deserialize<Raw>(content ?? "", Json); }
        catch (JsonException ex) { throw new AiResponseException("Model returned malformed JSON", ex); }

        return new TaskEdit(Clean(raw?.Title), Clean(raw?.Due));
    }

    private static string? Clean(string? s) => string.IsNullOrWhiteSpace(s) ? null : s.Trim();
}