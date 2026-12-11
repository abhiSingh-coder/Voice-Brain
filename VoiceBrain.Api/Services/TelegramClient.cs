using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.Extensions.Options;
using VoiceBrain.Api.Options;

namespace VoiceBrain.Api.Services;

public class TelegramClient : ITelegramClient
{
    private readonly HttpClient _http;
    private readonly string _token;

    public TelegramClient(HttpClient http, IOptions<TelegramOptions> opts)
    {
        _http = http;
        _token = opts.Value.Token;
    }

    public async Task<byte[]> DownloadFileAsync(string fileId, CancellationToken ct = default)
    {
        // 1) ask Telegram where the file lives, 2) download it
        using var meta = await _http.GetAsync($"./bot{_token}/getFile?file_id={Uri.EscapeDataString(fileId)}", ct);
        meta.EnsureSuccessStatusCode();
        using var doc = JsonDocument.Parse(await meta.Content.ReadAsStringAsync(ct));
        var path = doc.RootElement.GetProperty("result").GetProperty("file_path").GetString()
                   ?? throw new InvalidOperationException("Telegram returned no file_path");

        return await _http.GetByteArrayAsync($"file/bot{_token}/{path}", ct);
    }

    public async Task<int> SendMessageAsync(long chatId, string text,
        IEnumerable<(string Label, string Data)>? buttons = null, CancellationToken ct = default)
    {
        object body = buttons is null
            ? new { chat_id = chatId, text }
            : new
            {
                chat_id = chatId,
                text,
                reply_markup = new
                {
                    inline_keyboard = new[]
                    {
                        buttons.Select(b => new { text = b.Label, callback_data = b.Data }).ToArray()
                    }
                }
            };

        using var res = await _http.PostAsJsonAsync($"./bot{_token}/sendMessage", body, ct);
        res.EnsureSuccessStatusCode();
        using var doc = JsonDocument.Parse(await res.Content.ReadAsStringAsync(ct));
        return doc.RootElement.GetProperty("result").GetProperty("message_id").GetInt32();
    }

    public async Task EditMessageAsync(long chatId, int messageId, string text, CancellationToken ct = default)
    {
        using var res = await _http.PostAsJsonAsync($"./bot{_token}/editMessageText",
            new { chat_id = chatId, message_id = messageId, text }, ct);
        res.EnsureSuccessStatusCode();
    }

    public async Task AnswerCallbackAsync(string callbackId, CancellationToken ct = default)
    {
        using var res = await _http.PostAsJsonAsync($"./bot{_token}/answerCallbackQuery",
            new { callback_query_id = callbackId }, ct);
        res.EnsureSuccessStatusCode();
    }
}