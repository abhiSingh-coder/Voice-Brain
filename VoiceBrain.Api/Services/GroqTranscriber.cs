using System.Net.Http.Headers;
using System.Text.Json;
using Microsoft.Extensions.Options;
using VoiceBrain.Api.Options;

namespace VoiceBrain.Api.Services;

public class GroqTranscriber : ITranscriber
{
    private readonly HttpClient _http;
    private readonly GroqOptions _opts;

    public GroqTranscriber(HttpClient http, IOptions<GroqOptions> opts)
    {
        _http = http;
        _opts = opts.Value;
        _http.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", _opts.ApiKey);
    }

    public async Task<string> TranscribeAsync(byte[] audio, CancellationToken ct = default)
    {
        using var form = new MultipartFormDataContent();
        var file = new ByteArrayContent(audio);
        file.Headers.ContentType = new MediaTypeHeaderValue("audio/ogg");
        form.Add(file, "file", "voice.ogg");
        form.Add(new StringContent(_opts.WhisperModel), "model");
        form.Add(new StringContent("json"), "response_format");

        using var res = await _http.PostAsync("audio/transcriptions", form, ct);
        res.EnsureSuccessStatusCode();

        using var doc = JsonDocument.Parse(await res.Content.ReadAsStringAsync(ct));
        return doc.RootElement.GetProperty("text").GetString()?.Trim() ?? "";
    }
}