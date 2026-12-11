using Microsoft.EntityFrameworkCore;
using VoiceBrain.Api.Data;
using VoiceBrain.Api.Domain;

namespace VoiceBrain.Api.Services;

public interface IVoicePipeline
{
    Task ProcessAsync(int voiceInputId, CancellationToken ct = default);
}

public class VoicePipeline : IVoicePipeline
{
    private readonly AppDbContext _db;
    private readonly ITelegramClient _tg;
    private readonly ITranscriber _stt;
    private readonly IStructurer _ai;
    private readonly IDateResolver _dates;
    private readonly TimeProvider _clock;
    private readonly ILogger<VoicePipeline> _log;

    public VoicePipeline(AppDbContext db, ITelegramClient tg, ITranscriber stt, IStructurer ai,
        IDateResolver dates, TimeProvider clock, ILogger<VoicePipeline> log)
    {
        _db = db; _tg = tg; _stt = stt; _ai = ai; _dates = dates; _clock = clock; _log = log;
    }

    public async Task ProcessAsync(int voiceInputId, CancellationToken ct = default)
    {
        var input = await _db.VoiceInputs.FindAsync(new object[] { voiceInputId }, ct);
        if (input is null) { _log.LogWarning("VoiceInput {Id} not found", voiceInputId); return; }

        try
        {
            // 1) download + transcribe (with retries)
            var audio = await _tg.DownloadFileAsync(input.TelegramFileId, ct);
            input.Transcript = await Retry(() => _stt.TranscribeAsync(audio, ct), 3, ct);
            input.Status = VoiceInputStatus.Transcribed;
            await _db.SaveChangesAsync(ct);
            _log.LogInformation("VoiceInput {Id} transcribed ({Chars} chars)", input.Id, input.Transcript.Length);

            if (string.IsNullOrWhiteSpace(input.Transcript))
            {
                await Fail(input, "No speech detected", ct);
                return;
            }

            // 2) structure (one retry on bad JSON, then fall back to a single note)
            List<ParsedItem> items;
            try { items = await Retry(() => _ai.StructureAsync(input.Transcript, ct), 2, ct, typeof(AiResponseException)); }
            catch (AiResponseException ex)
            {
                _log.LogWarning(ex, "VoiceInput {Id}: bad AI output, saving transcript as note", input.Id);
                items = new() { new ParsedItem("note", input.Transcript, null, new() { "unsorted" }) };
            }

            // 3) turn parsed items into rows
            var now = _clock.GetUtcNow();
            var summary = new List<string>();
            foreach (var item in items)
            {
                if (item.Type == "task")
                {
                    var due = _dates.Resolve(item.Due);
                    var dueNote = item.Due is null ? "no due date"
                                : due is null ? $"couldn't understand \"{item.Due}\", no due date set"
                                : due <= now ? $"\"{item.Due}\" is in the past, no due date set"
                                : $"due {due.Value:ddd d MMM, h:mm tt}";
                    if (due is not null && due <= now) due = null;

                    _db.Tasks.Add(new TodoTask { Title = item.Title, DueAt = due,
                        Status = TodoStatus.Draft, VoiceInputId = input.Id });
                    summary.Add($"✅ Task: {item.Title} ({dueNote})");
                }
                else
                {
                    _db.Notes.Add(new Note { Text = item.Title, Tags = string.Join(",", item.Tags),
                        VoiceInputId = input.Id });
                    var tags = item.Tags.Count > 0 ? $" #{string.Join(" #", item.Tags)}" : "";
                    summary.Add($"📝 Note: {item.Title}{tags}");
                }
            }

            input.Status = VoiceInputStatus.Structured;
            await _db.SaveChangesAsync(ct);

            // 4) reply with what we understood
            var text = $"I heard: \"{input.Transcript}\"\n\n{string.Join("\n", summary)}";
            await _tg.SendMessageAsync(input.ChatId, text, new[]
            {
                ("Confirm", $"confirm:{input.Id}"),
                ("Delete", $"discard:{input.Id}")
            }, ct);
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            _log.LogError(ex, "VoiceInput {Id} failed", input.Id);
            await Fail(input, ex.Message, ct);
        }
    }

    private async Task Fail(VoiceInput input, string reason, CancellationToken ct)
    {
        input.Status = VoiceInputStatus.Failed;
        input.Error = reason.Length > 900 ? reason[..900] : reason;
        await _db.SaveChangesAsync(ct);
        try { await _tg.SendMessageAsync(input.ChatId, $"⚠️ Couldn't process that voice note: {reason}", null, ct); }
        catch (Exception ex) { _log.LogError(ex, "Could not notify user of failure"); }
    }

    private static async Task<T> Retry<T>(Func<Task<T>> action, int attempts, CancellationToken ct, Type? noRetryOn = null)
    {
        for (var i = 1; ; i++)
        {
            try { return await action(); }
            catch (Exception ex) when (i < attempts && ex is not OperationCanceledException
                                       && (noRetryOn is null || ex.GetType() != noRetryOn || true))
            {
                await Task.Delay(TimeSpan.FromSeconds(i), ct);
            }
        }
    }
}