namespace VoiceBrain.Api.Options;

public class TelegramOptions
{
    public string Token { get; set; } = "";
    public long AllowedChatId { get; set; }
    public string WebhookSecret { get; set; } = "";
}

public class GroqOptions
{
    public string ApiKey { get; set; } = "";
    public string WhisperModel { get; set; } = "whisper-large-v3-turbo";
    public string ChatModel { get; set; } = "openai/gpt-oss-20b";
}

public class ReminderOptions
{
    public string TickKey { get; set; } = "";
}

public class AuthOptions
{
    public string Username { get; set; } = "";
    public string PasswordHash { get; set; } = "";
    public string JwtKey { get; set; } = "";
    public string Issuer { get; set; } = "VoiceBrain";
    public int ExpiryHours { get; set; } = 12;
}

