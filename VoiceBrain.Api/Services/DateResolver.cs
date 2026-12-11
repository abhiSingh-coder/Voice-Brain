using System.Text.RegularExpressions;

namespace VoiceBrain.Api.Services;

public interface IDateResolver
{
    DateTimeOffset? Resolve(string? phrase);
}

public class DateResolver : IDateResolver
{
    private static readonly TimeSpan IstOffset = TimeSpan.FromHours(5.5);
    private static readonly TimeOnly DefaultTime = new(9, 0);

    private static readonly Dictionary<string, DayOfWeek> Days = new()
    {
        ["monday"] = DayOfWeek.Monday, ["mon"] = DayOfWeek.Monday,
        ["tuesday"] = DayOfWeek.Tuesday, ["tue"] = DayOfWeek.Tuesday,
        ["wednesday"] = DayOfWeek.Wednesday, ["wed"] = DayOfWeek.Wednesday,
        ["thursday"] = DayOfWeek.Thursday, ["thu"] = DayOfWeek.Thursday,
        ["friday"] = DayOfWeek.Friday, ["fri"] = DayOfWeek.Friday,
        ["saturday"] = DayOfWeek.Saturday, ["sat"] = DayOfWeek.Saturday,
        ["sunday"] = DayOfWeek.Sunday, ["sun"] = DayOfWeek.Sunday,
    };

    private static readonly Regex TimeRx = new(
    @"\b(?:at\s+)?(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm)?\b",
    RegexOptions.IgnoreCase | RegexOptions.Compiled);

    private readonly TimeProvider _clock;

    public DateResolver(TimeProvider clock) => _clock = clock;

    public DateTimeOffset? Resolve(string? phrase)
    {
        if (string.IsNullOrWhiteSpace(phrase)) return null;
        var text = phrase.Trim().ToLowerInvariant();
        text = text.Replace("a.m.", "am").Replace("p.m.", "pm");

        var now = _clock.GetUtcNow().ToOffset(IstOffset);
        var today = DateOnly.FromDateTime(now.DateTime);

        var time = ParseTime(text, out var textWithoutTime) ?? ParseWord(text) ?? DefaultTime;
        var date = ParseDate(textWithoutTime, today, time, now);
        if (date is null) return null;

        return new DateTimeOffset(date.Value.ToDateTime(time), IstOffset);
    }

    private static TimeOnly? ParseWord(string text)
    {
        if (text.Contains("noon")) return new TimeOnly(12, 0);
        if (text.Contains("morning")) return new TimeOnly(9, 0);
        if (text.Contains("afternoon")) return new TimeOnly(15, 0);
        if (text.Contains("evening")) return new TimeOnly(18, 0);
        if (text.Contains("tonight") || text.Contains("night")) return new TimeOnly(21, 0);
        return null;
    }

    private static TimeOnly? ParseTime(string text, out string remaining)
    {
        remaining = text;
        foreach (Match m in TimeRx.Matches(text))
        {
            var hasMinutes = m.Groups[2].Success;
            var meridiem = m.Groups[3].Value.Replace(".", "");
            var hasAt = m.Value.TrimStart().StartsWith("at", StringComparison.OrdinalIgnoreCase);

            // a bare number is only a time if it has am/pm, minutes, or "at" before it
            if (!hasMinutes && meridiem == "" && !hasAt) continue;

            var hour = int.Parse(m.Groups[1].Value);
            var minute = hasMinutes ? int.Parse(m.Groups[2].Value) : 0;
            if (minute > 59) continue;

            if (meridiem == "pm" && hour < 12) hour += 12;
            else if (meridiem == "am" && hour == 12) hour = 0;
            else if (meridiem == "" && hour is >= 1 and <= 6) hour += 12; // "at 5" means 5 PM

            if (hour > 23) continue;

            remaining = text.Remove(m.Index, m.Length);
            return new TimeOnly(hour, minute);
        }
        return null;
    }

    private static DateOnly? ParseDate(string text, DateOnly today, TimeOnly time, DateTimeOffset now)
    {
        if (text.Contains("day after tomorrow")) return today.AddDays(2);
        if (text.Contains("tomorrow")) return today.AddDays(1);
        if (text.Contains("today") || text.Contains("tonight")) return today;

        foreach (var (name, dow) in Days)
        {
            if (!Regex.IsMatch(text, $@"\b{name}\b")) continue;

            var diff = ((int)dow - (int)today.DayOfWeek + 7) % 7;
            var candidate = today.AddDays(diff);

            // same weekday but that time already passed today -> next week
            if (diff == 0 && new DateTimeOffset(candidate.ToDateTime(time), IstOffset) <= now)
                candidate = candidate.AddDays(7);

            if (text.Contains("next " + name)) candidate = candidate.AddDays(diff == 0 ? 0 : 7);
            return candidate;
        }

        // no day word: a bare time like "at 5 pm" means today, or tomorrow if already passed
        var bareTime = new DateTimeOffset(today.ToDateTime(time), IstOffset);
        if (text.Trim().Length == 0 || Regex.IsMatch(text, @"^\W*$"))
            return bareTime > now ? today : today.AddDays(1);

        return null;
    }
}