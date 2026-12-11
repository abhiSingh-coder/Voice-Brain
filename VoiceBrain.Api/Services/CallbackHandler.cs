using Microsoft.EntityFrameworkCore;
using VoiceBrain.Api.Data;
using VoiceBrain.Api.Domain;

namespace VoiceBrain.Api.Services;

public interface ICallbackHandler
{
    Task HandleAsync(TgCallback cb, long chatId, CancellationToken ct = default);
}

public class CallbackHandler : ICallbackHandler
{
    private readonly AppDbContext _db;
    private readonly ITelegramClient _tg;
    private readonly ILogger<CallbackHandler> _log;
    private readonly IEditFlow _edit;
    private readonly TimeProvider _clock;
    private readonly IReminderSchedule _schedule;

    public CallbackHandler(AppDbContext db, ITelegramClient tg, ILogger<CallbackHandler> log , IEditFlow edit,
    TimeProvider clock ,  IReminderSchedule schedule)
    {
        _db = db; _tg = tg; _log = log; _edit = edit; _clock = clock; _schedule = schedule;
    }

    public async Task HandleAsync(TgCallback cb, long chatId, CancellationToken ct = default)
    {
        await _tg.AnswerCallbackAsync(cb.Id, ct);   // stop the spinner on the button

        var parts = (cb.Data ?? "").Split(':', 2);
        if (parts.Length != 2 || !int.TryParse(parts[1], out var id))
        {
            _log.LogWarning("Bad callback data: {Data}", cb.Data);
            return;
        }

        var messageId = cb.Message?.MessageId;
        switch (parts[0])
        {
            case "confirm": await ConfirmAsync(id, chatId, messageId, ct); break;
            case "discard": await DiscardAsync(id, chatId, messageId, ct); break;
            case "done":
            case "snooze":
            case "del":     await TaskActionAsync(parts[0], id, chatId, messageId, ct); break;
            case "edit":    await _edit.StartAsync(id, chatId, ct); break;
            case "editok":  await _edit.ApplyAsync(id, chatId, messageId, ct); break;
            case "editno":  await _edit.CancelAsync(id, chatId, messageId, ct); break;
            default: _log.LogWarning("Unknown callback action {Action}", parts[0]); break;
        }
    }

    private async Task ConfirmAsync(int voiceInputId, long chatId, int? messageId, CancellationToken ct)
    {
        var input = await _db.VoiceInputs.FirstOrDefaultAsync(v => v.Id == voiceInputId && v.ChatId == chatId, ct);
        if (input is null || input.Status != VoiceInputStatus.Structured)
        {
            await Reply(chatId, messageId, "Already handled.", ct);
            return;
        }

        var drafts = await _db.Tasks
            .Where(t => t.VoiceInputId == voiceInputId && t.Status == TodoStatus.Draft)
            .ToListAsync(ct);

        foreach (var t in drafts)
        {
            t.Status = TodoStatus.Pending;
            t.NextReminderAt = _schedule.NextAt(t.DueAt,_clock.GetUtcNow());
        }

        input.Status = VoiceInputStatus.Confirmed;
        await _db.SaveChangesAsync(ct);
        _log.LogInformation("VoiceInput {Id} confirmed ({Tasks} tasks)", voiceInputId, drafts.Count);

        await Reply(chatId, messageId, "✅ Saved.", ct);

        foreach (var t in drafts)
          await _tg.SendMessageAsync(chatId, TaskCard.Text(t), TaskCard.Buttons(t.Id), ct);
    }

    private async Task DiscardAsync(int voiceInputId, long chatId, int? messageId, CancellationToken ct)
    {
        var input = await _db.VoiceInputs.FirstOrDefaultAsync(v => v.Id == voiceInputId && v.ChatId == chatId, ct);
        if (input is null || input.Status != VoiceInputStatus.Structured)
        {
            await Reply(chatId, messageId, "Already handled.", ct);
            return;
        }

        _db.Tasks.RemoveRange(_db.Tasks.Where(t => t.VoiceInputId == voiceInputId && t.Status == TodoStatus.Draft));
        _db.Notes.RemoveRange(_db.Notes.Where(n => n.VoiceInputId == voiceInputId));
        _db.VoiceInputs.Remove(input);
        await _db.SaveChangesAsync(ct);
        _log.LogInformation("VoiceInput {Id} discarded", voiceInputId);

        await Reply(chatId, messageId, "🗑️ Discarded.", ct);
    }

    private async Task Reply(long chatId, int? messageId, string text, CancellationToken ct)
    {
        if (messageId is not null) await _tg.EditMessageAsync(chatId, messageId.Value, text, ct);
        else await _tg.SendMessageAsync(chatId, text, null, ct);
    }

    private async Task TaskActionAsync(string action, int id, long chatId, int? messageId, CancellationToken ct)
{
    var t = await _db.Tasks.FirstOrDefaultAsync(x => x.Id == id && x.Status != TodoStatus.Draft, ct);
    if (t is null) { await Reply(chatId, messageId, "That task no longer exists.", ct); return; }

    string result;
    switch (action)
    {
        case "done":
            t.Status = TodoStatus.Done;
            t.NextReminderAt = null;
            result = $"✅ Done: {t.Title}";
            break;
        case "snooze":
            t.Status = TodoStatus.Snoozed;
            t.NextReminderAt = _clock.GetUtcNow().AddHours(1);
            result = $"😴 Snoozed until {Display.Due(t.NextReminderAt)}: {t.Title}";
            break;
        default: // "del"
            _db.ReminderLogs.RemoveRange(_db.ReminderLogs.Where(l => l.TodoTaskId == id));
            _db.Tasks.Remove(t);
            result = $"🗑️ Deleted: {t.Title}";
            break;
    }

    try { await _db.SaveChangesAsync(ct); }
    catch (DbUpdateConcurrencyException)
    {
        await Reply(chatId, messageId, "⚠️ This task changed elsewhere. Please try again.", ct);
        return;
    }

    _log.LogInformation("Task {Id}: {Action}", id, action);
    await Reply(chatId, messageId, result, ct);
}
}