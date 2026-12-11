using System.Collections.Concurrent;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using VoiceBrain.Api.Data;
using VoiceBrain.Api.Domain;
using VoiceBrain.Api.Options;

namespace VoiceBrain.Api.Services;

public record TickResult(int Reminded, int Missed, int Reprocessed);

public interface IReminderService
{
    Task<TickResult> TickAsync(CancellationToken ct = default);
}

public class ReminderService : IReminderService
{
    private enum Outcome { None, Reminded, Missed }

    private static readonly ConcurrentDictionary<int, byte> InFlight = new();

    private readonly AppDbContext _db;
    private readonly ITelegramClient _tg;
    private readonly IReminderSchedule _schedule;
    private readonly IVoicePipeline _pipeline;
    private readonly TimeProvider _clock;
    private readonly TelegramOptions _opts;
    private readonly ILogger<ReminderService> _log;

    public ReminderService(AppDbContext db, ITelegramClient tg, IReminderSchedule schedule,
        IVoicePipeline pipeline, TimeProvider clock, IOptions<TelegramOptions> opts,
        ILogger<ReminderService> log)
    {
        _db = db; _tg = tg; _schedule = schedule; _pipeline = pipeline;
        _clock = clock; _opts = opts.Value; _log = log;
    }

    public async Task<TickResult> TickAsync(CancellationToken ct = default)
    {
        if (_opts.AllowedChatId == 0)
        {
            _log.LogWarning("Tick skipped: Telegram:AllowedChatId is not set");
            return new TickResult(0, 0, 0);
        }

        var now = _clock.GetUtcNow();
        int reminded = 0, missed = 0;

        var ids = await _db.Tasks.AsNoTracking()
            .Where(t => (t.Status == TodoStatus.Pending || t.Status == TodoStatus.Snoozed)
                        && t.NextReminderAt != null && t.NextReminderAt <= now)
            .OrderBy(t => t.NextReminderAt)
            .Select(t => t.Id)
            .Take(50)
            .ToListAsync(ct);

        foreach (var id in ids)
        {
            try
            {
                var outcome = await ProcessAsync(id, now, ct);
                if (outcome == Outcome.Reminded) reminded++;
                else if (outcome == Outcome.Missed) missed++;
            }
            catch (DbUpdateException ex)   // includes concurrency conflicts
            {
                _log.LogWarning(ex, "Task {Id} skipped: concurrent update", id);
                _db.ChangeTracker.Clear();
            }
        }

        var reprocessed = await RerunStuckAsync(now, ct);
        _log.LogInformation("Tick: {Reminded} reminded, {Missed} missed, {Reprocessed} re-run", reminded, missed, reprocessed);
        return new TickResult(reminded, missed, reprocessed);
    }

    private async Task<Outcome> ProcessAsync(int id, DateTimeOffset now, CancellationToken ct)
    {
        // reload and re-check: another tick or a button tap may have changed it
        var t = await _db.Tasks.FirstOrDefaultAsync(x => x.Id == id
            && (x.Status == TodoStatus.Pending || x.Status == TodoStatus.Snoozed)
            && x.NextReminderAt != null && x.NextReminderAt <= now, ct);
        if (t is null) return Outcome.None;

        var steps = t.DueAt is { } d ? _schedule.StepsFor(d) : Array.Empty<ReminderStep>();
        var logged = (await _db.ReminderLogs.Where(l => l.TodoTaskId == t.Id)
                          .Select(l => l.Kind).ToListAsync(ct)).ToHashSet();

        var passed = steps.Where(s => s.At <= now && !logged.Contains(s.Kind)).ToList();
        var goesMissed = passed.Any(s => s.IsMissed);
        var lastReminder = passed.LastOrDefault(s => !s.IsMissed);
        var wasSnoozed = t.Status == TodoStatus.Snoozed;

        // 1) claim: record every passed step so none can fire again
        foreach (var s in passed)
            _db.ReminderLogs.Add(new ReminderLog { TodoTaskId = t.Id, Kind = s.Kind, SentAt = now });

        if (goesMissed) { t.Status = TodoStatus.Missed; t.NextReminderAt = null; }
        else { t.Status = TodoStatus.Pending; t.NextReminderAt = _schedule.NextAt(t.DueAt, now, logged); }

        await _db.SaveChangesAsync(ct);

        // 2) send (after the claim succeeded)
        try
        {
            if (goesMissed)
            {
                await _tg.SendMessageAsync(_opts.AllowedChatId,
                    $"⚠️ Missed: {t.Title}\nWas due {Display.Due(t.DueAt)}", TaskCard.ReminderButtons(t.Id), ct);
                return Outcome.Missed;
            }
            if (wasSnoozed || lastReminder is not null)
            {
                await _tg.SendMessageAsync(_opts.AllowedChatId,
                    ReminderText(t, lastReminder?.Kind), TaskCard.ReminderButtons(t.Id), ct);
                return Outcome.Reminded;
            }
        }
        catch (HttpRequestException ex)
        {
            _log.LogError(ex, "Reminder for task {Id} was claimed but could not be sent", t.Id);
        }
        return Outcome.None;
    }

    private static string ReminderText(TodoTask t, string? kind)
    {
        var phrase = kind switch
        {
            "1d" => "due in 1 day",
            "3h" => "due in 3 hours",
            "30m" => "due in 30 minutes",
            "due" => "due now",
            _ => "snooze is over"
        };
        return $"⏰ {t.Title}\n{phrase} · {Display.Due(t.DueAt)}";
    }

    private async Task<int> RerunStuckAsync(DateTimeOffset now, CancellationToken ct)
    {
        var cutoff = now.AddMinutes(-5);
        var oldest = now.AddHours(-24);

        var id = await _db.VoiceInputs.AsNoTracking()
            .Where(v => (v.Status == VoiceInputStatus.Received || v.Status == VoiceInputStatus.Transcribed)
                        && v.CreatedAt <= cutoff && v.CreatedAt >= oldest)
            .OrderBy(v => v.CreatedAt)
            .Select(v => (int?)v.Id)
            .FirstOrDefaultAsync(ct);

        if (id is null || !InFlight.TryAdd(id.Value, 0)) return 0;
        try
        {
            _log.LogWarning("Re-running stuck VoiceInput {Id}", id);
            await _pipeline.ProcessAsync(id.Value, CancellationToken.None);
            return 1;
        }
        finally { InFlight.TryRemove(id.Value, out _); }
    }
}