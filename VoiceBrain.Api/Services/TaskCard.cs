using System.Globalization;
using VoiceBrain.Api.Domain;

namespace VoiceBrain.Api.Services;

public static class Display
{
    private static readonly TimeSpan Ist = TimeSpan.FromHours(5.5);

    public static string Due(DateTimeOffset? d) => d is null
        ? "no due date"
        : d.Value.ToOffset(Ist).ToString("ddd d MMM, h:mm tt", CultureInfo.InvariantCulture);
}

public static class TaskCard
{
    public static string Text(TodoTask t) => $"📌 {t.Title}\n⏰ {Display.Due(t.DueAt)}";

    public static (string Label, string Data)[] Buttons(int id) => new[]
    {
        ("Done", $"done:{id}"),
        ("Snooze 1h", $"snooze:{id}"),
        ("Edit", $"edit:{id}"),
        ("Delete", $"del:{id}")
    };

    public static (string Label, string Data)[] ReminderButtons(int id) => new[]
{
    ("Done", $"done:{id}"),
    ("Snooze 1h", $"snooze:{id}"),
    ("Delete", $"del:{id}")
};
}