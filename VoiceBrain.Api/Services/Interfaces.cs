namespace VoiceBrain.Api.Services;

public record ParsedItem(string Type, string Title, string? Due, List<string> Tags);
public record TaskEdit(string? Title, string? Due);


public class AiResponseException : Exception
{
    public AiResponseException(string message, Exception? inner = null) : base(message, inner) { }
}

public interface ITelegramClient
{
    Task<byte[]> DownloadFileAsync(string fileId, CancellationToken ct = default);
    Task<int> SendMessageAsync(long chatId, string text,
        IEnumerable<(string Label, string Data)>? buttons = null, CancellationToken ct = default);
    Task EditMessageAsync(long chatId, int messageId, string text, CancellationToken ct = default);
    Task AnswerCallbackAsync(string callbackId, CancellationToken ct = default);
}

public interface ITranscriber
{
    Task<string> TranscribeAsync(byte[] audio, CancellationToken ct = default);
}

public interface IStructurer
{
    Task<List<ParsedItem>> StructureAsync(string transcript, CancellationToken ct = default);
}


public interface IEditInterpreter
{
    Task<TaskEdit> InterpretAsync(string text, CancellationToken ct = default);
}