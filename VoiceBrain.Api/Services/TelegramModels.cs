using System.Text.Json.Serialization;

namespace VoiceBrain.Api.Services;

public class TgUpdate
{
    [JsonPropertyName("update_id")] public long UpdateId { get; set; }
    [JsonPropertyName("message")] public TgMessage? Message { get; set; }
    [JsonPropertyName("callback_query")] public TgCallback? CallbackQuery { get; set; }
}

public class TgMessage
{
    [JsonPropertyName("message_id")] public int MessageId { get; set; }
    [JsonPropertyName("chat")] public TgChat Chat { get; set; } = new();
    [JsonPropertyName("text")] public string? Text { get; set; }
    [JsonPropertyName("voice")] public TgVoice? Voice { get; set; }
}

public class TgChat { [JsonPropertyName("id")] public long Id { get; set; } }

public class TgVoice
{
    [JsonPropertyName("file_id")] public string FileId { get; set; } = "";
    [JsonPropertyName("duration")] public int Duration { get; set; }
}

public class TgCallback
{
    [JsonPropertyName("id")] public string Id { get; set; } = "";
    [JsonPropertyName("data")] public string? Data { get; set; }
    [JsonPropertyName("message")] public TgMessage? Message { get; set; }
}