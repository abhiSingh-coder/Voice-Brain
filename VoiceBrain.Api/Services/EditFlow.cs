using Microsoft.EntityFrameworkCore;
using VoiceBrain.Api.Data;
using VoiceBrain.Api.Domain;

namespace VoiceBrain.Api.Services;

public interface IEditFlow
{
    Task StartAsync(int taskId, long chatId, CancellationToken ct);
    Task<bool> TryHandleMessageAsync(TgMessage msg, CancellationToken ct);
    Task ApplyAsync(int pendingId, long chatId, int? messageId, CancellationToken ct);
    Task CancelAsync(int pendingId, long chatId, int? messageId, CancellationToken ct);
}

public class EditFlow : IEditFlow
{
    private static readonly TimeSpan Window = TimeSpan.FromMinutes(5);

    private readonly AppDbContext _db;
    private readonly ITelegramClient _tg;
    private readonly ITranscriber _stt;
    private readonly IEditInterpreter _ai;
    private readonly IDateResolver _dates;
    private readonly TimeProvider _clock;
    private readonly ILogger<EditFlow> _log;
    private readonly IReminderSchedule _schedule;

    public EditFlow(AppDbContext db, ITelegramClient tg, ITranscriber stt, IEditInterpreter ai,
        IDateResolver dates, TimeProvider clock, ILogger<EditFlow> log ,  IReminderSchedule schedule)
    {
        _db = db; _tg = tg; _stt = stt; _ai = ai; _dates = dates; _clock = clock; _log = log;_schedule = schedule;
    }

    public async Task StartAsync(int taskId, long chatId, CancellationToken ct)
    {
        var task = await _db.Tasks.AsNoTracking().FirstOrDefaultAsync(t => t.Id == taskId, ct);
        if (task is null) { await _tg.SendMessageAsync(chatId, "That task no longer exists.", null, ct); return; }

        // one open edit per chat
        _db.PendingEdits.RemoveRange(_db.PendingEdits.Where(p => p.ChatId == chatId));
        var pending = new PendingEdit { ChatId = chatId, TodoTaskId = taskId, ExpiresAt = _clock.GetUtcNow() + Window };
        _db.PendingEdits.Add(pending);
        await _db.SaveChangesAsync(ct);

        await _tg.SendMessageAsync(chatId,
            $"Editing: {task.Title}\nWhat should change? Send text or a voice note (5 minutes).",
            new[] { ("Cancel", $"editno:{pending.Id}") }, ct);
    }

    // returns true if the message was consumed by an open edit
    public async Task<bool> TryHandleMessageAsync(TgMessage msg, CancellationToken ct)
    {
        var chatId = msg.Chat.Id;
        var now = _clock.GetUtcNow();

        var pending = await _db.PendingEdits.FirstOrDefaultAsync(p => p.ChatId == chatId && !p.HasProposal, ct);
        if (pending is null) return false;

        if (pending.ExpiresAt <= now)
        {
            _db.PendingEdits.Remove(pending);
            await _db.SaveChangesAsync(ct);
            return false;   // treat the message as a normal one
        }

        string? text = msg.Text;
        try
        {
            if (text is null && msg.Voice is not null)
            {
                var audio = await _tg.DownloadFileAsync(msg.Voice.FileId, ct);
                text = await _stt.TranscribeAsync(audio, ct);
            }
        }
        catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException)
        {
            _log.LogError(ex, "Edit transcription failed");
            await _tg.SendMessageAsync(chatId, "⚠️ Couldn't read that. Try again.", null, ct);
            return true;
        }
        if (string.IsNullOrWhiteSpace(text)) return false;

        TaskEdit edit;
        try { edit = await _ai.InterpretAsync(text, ct); }
        catch (Exception ex) when (ex is AiResponseException or HttpRequestException or TaskCanceledException)
        {
            _log.LogError(ex, "Edit interpretation failed");
            await _tg.SendMessageAsync(chatId, "⚠️ Couldn't understand that. Try again.", null, ct);
            return true;
        }

        DateTimeOffset? due = null;
        if (edit.Due is not null)
        {
            due = _dates.Resolve(edit.Due);
            if (due is null || due <= now)
            {
                await _tg.SendMessageAsync(chatId,
                    $"I couldn't turn \"{edit.Due}\" into a future date. Try again, for example \"Saturday 6 PM\".", null, ct);
                return true;
            }
        }
        if (edit.Title is null && due is null)
        {
            await _tg.SendMessageAsync(chatId, "I didn't catch a change. Say a new title or a new time.", null, ct);
            return true;
        }

        var task = await _db.Tasks.AsNoTracking().FirstOrDefaultAsync(t => t.Id == pending.TodoTaskId, ct);
        if (task is null)
        {
            _db.PendingEdits.Remove(pending);
            await _db.SaveChangesAsync(ct);
            await _tg.SendMessageAsync(chatId, "That task no longer exists.", null, ct);
            return true;
        }

        pending.ProposedTitle = edit.Title;
        pending.ProposedDueAt = due;
        pending.HasProposal = true;
        pending.ExpiresAt = now + Window;
        await _db.SaveChangesAsync(ct);

        var lines = new List<string>();
        if (edit.Title is not null) lines.Add($"Title: {task.Title} → {edit.Title}");
        if (due is not null) lines.Add($"Due: {Display.Due(task.DueAt)} → {Display.Due(due)}");

        await _tg.SendMessageAsync(chatId, "Apply this change?\n" + string.Join("\n", lines), new[]
        {
            ("Confirm", $"editok:{pending.Id}"),
            ("Cancel", $"editno:{pending.Id}")
        }, ct);
        return true;
    }

    public async Task ApplyAsync(int pendingId, long chatId, int? messageId, CancellationToken ct)
    {
        var now = _clock.GetUtcNow();
        var p = await _db.PendingEdits.FirstOrDefaultAsync(x => x.Id == pendingId && x.ChatId == chatId && x.HasProposal, ct);
        if (p is null || p.ExpiresAt <= now)
        {
            if (p is not null) { _db.PendingEdits.Remove(p); await _db.SaveChangesAsync(ct); }
            await Reply(chatId, messageId, "That edit expired or was already handled. Tap Edit again.", ct);
            return;
        }

        var task = await _db.Tasks.FirstOrDefaultAsync(t => t.Id == p.TodoTaskId, ct);
        if (task is null)
        {
            _db.PendingEdits.Remove(p);
            await _db.SaveChangesAsync(ct);
            await Reply(chatId, messageId, "That task no longer exists.", ct);
            return;
        }

        if (p.ProposedTitle is not null) task.Title = p.ProposedTitle;
        if (p.ProposedDueAt is not null)
        {
            task.DueAt = p.ProposedDueAt;
            if (task.Status is TodoStatus.Pending or TodoStatus.Snoozed or TodoStatus.Missed)
            {
                task.Status = TodoStatus.Pending;
                _db.ReminderLogs.RemoveRange(_db.ReminderLogs.Where(l => l.TodoTaskId == task.Id));
                task.NextReminderAt = _schedule.NextAt(p.ProposedDueAt, _clock.GetUtcNow());
            }
        }
        _db.PendingEdits.Remove(p);

        try { await _db.SaveChangesAsync(ct); }
        catch (DbUpdateConcurrencyException)
        {
            _log.LogWarning("Concurrency conflict editing task {Id}", task.Id);
            await Reply(chatId, messageId, "⚠️ This task changed while you were editing. Tap Edit again.", ct);
            return;
        }

        _log.LogInformation("Task {Id} edited via Telegram", task.Id);
        await Reply(chatId, messageId, "✏️ Updated:\n" + TaskCard.Text(task), ct);
    }

    public async Task CancelAsync(int pendingId, long chatId, int? messageId, CancellationToken ct)
    {
        var p = await _db.PendingEdits.FirstOrDefaultAsync(x => x.Id == pendingId && x.ChatId == chatId, ct);
        if (p is not null) { _db.PendingEdits.Remove(p); await _db.SaveChangesAsync(ct); }
        await Reply(chatId, messageId, "Edit cancelled.", ct);
    }

    private async Task Reply(long chatId, int? messageId, string text, CancellationToken ct)
    {
        if (messageId is not null) await _tg.EditMessageAsync(chatId, messageId.Value, text, ct);
        else await _tg.SendMessageAsync(chatId, text, null, ct);
    }
}