using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.Extensions.Options;
using VoiceBrain.Api.Options;

namespace VoiceBrain.Api.Services;

public class GroqStructurer : IStructurer
{
    private const string SystemPrompt = """
    You convert a spoken transcript into structured items.
    Return ONLY a JSON object: {"items":[{"type":"task"|"note","title":string,"due":string|null,"tags":string[]}]}
    Rules:
    - "task": anything the speaker must do or be reminded about. Phrases like "remind me", "I need to", "I have to", "don't forget to" always make a task, even if no time is given. Put any spoken time or deadline in "due" exactly as said (e.g. "today at 6.30 pm", "Friday 5 PM"). Never convert it to a date.
    - "title" for a task is just the action, without the reminder wording (e.g. "Perform a task", not "Remind me that I need to perform a task").
    - "note": an idea or fact to remember that needs no action. Use "due": null and add 1-3 short lowercase tags (e.g. "idea").
    - If it is genuinely unclear whether something is an action or an idea, choose "note".
    - One transcript may produce several items. Do not invent items that were not spoken.
    """;

    private static readonly JsonSerializerOptions Json = new() { PropertyNameCaseInsensitive = true };

    private readonly HttpClient _http;
    private readonly GroqOptions _opts;

    public GroqStructurer(HttpClient http, IOptions<GroqOptions> opts)
    {
        _http = http;
        _opts = opts.Value;
        _http.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", _opts.ApiKey);
    }

    private record Envelope(List<Raw>? Items);
    private record Raw(string? Type, string? Title, string? Due, List<string>? Tags);

    public async Task<List<ParsedItem>> StructureAsync(string transcript, CancellationToken ct = default)
    {
        var body = new
        {
            model = _opts.ChatModel,
            temperature = 0,
            response_format = new { type = "json_object" },
            messages = new object[]
            {
                new { role = "system", content = SystemPrompt },
                new { role = "user", content = transcript }
            }
        };

        using var res = await _http.PostAsJsonAsync("chat/completions", body, ct);
        res.EnsureSuccessStatusCode();

        using var doc = JsonDocument.Parse(await res.Content.ReadAsStringAsync(ct));
        var content = doc.RootElement.GetProperty("choices")[0]
                         .GetProperty("message").GetProperty("content").GetString();

        Envelope? env;
        try { env = JsonSerializer.Deserialize<Envelope>(content ?? "", Json); }
        catch (JsonException ex) { throw new AiResponseException("Model returned malformed JSON", ex); }

        if (env?.Items is null) throw new AiResponseException("Model JSON had no 'items' array");

        return env.Items
            .Where(i => !string.IsNullOrWhiteSpace(i.Title))
            .Select(i => new ParsedItem(
                (i.Type ?? "note").ToLowerInvariant() == "task" ? "task" : "note",
                i.Title!.Trim(),
                string.IsNullOrWhiteSpace(i.Due) ? null : i.Due.Trim(),
                (i.Tags ?? new()).Select(t => t.Trim().ToLowerInvariant()).Where(t => t.Length > 0).ToList()))
            .ToList();
    }
}