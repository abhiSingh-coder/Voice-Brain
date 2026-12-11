namespace VoiceBrain.Api.Services;

public record ReminderStep(string Kind, DateTimeOffset At, bool IsMissed = false);

public interface IReminderSchedule
{
    IReadOnlyList<ReminderStep> StepsFor(DateTimeOffset due);
}

public class EscalatingSchedule : IReminderSchedule
{
    public IReadOnlyList<ReminderStep> StepsFor(DateTimeOffset due) => new[]
    {
        new ReminderStep("1d", due.AddDays(-1)),
        new ReminderStep("3h", due.AddHours(-3)),
        new ReminderStep("30m", due.AddMinutes(-30)),
        new ReminderStep("due", due),
        new ReminderStep("missed", due.AddHours(1), IsMissed: true),
    };
}

public static class ReminderScheduleExtensions
{
    // the first step that is still in the future and not yet logged
    public static DateTimeOffset? NextAt(this IReminderSchedule schedule, DateTimeOffset? due,
        DateTimeOffset now, ICollection<string>? logged = null)
    {
        if (due is null) return null;
        foreach (var s in schedule.StepsFor(due.Value))
            if (s.At > now && (logged is null || !logged.Contains(s.Kind)))
                return s.At;
        return null;
    }
}