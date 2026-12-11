using VoiceBrain.Api.Services;

namespace VoiceBrain.Tests;

public class EscalatingScheduleTests
{
    private readonly EscalatingSchedule _s = new();
    private static readonly DateTimeOffset Due = new(2026, 12, 11, 17, 0, 0, TimeSpan.FromHours(5.5));

    [Fact]
    public void Steps_are_ordered_and_offset_from_due()
    {
        var steps = _s.StepsFor(Due);
        Assert.Equal(new[] { "1d", "3h", "30m", "due", "missed" }, steps.Select(x => x.Kind));
        Assert.Equal(Due.AddHours(-3), steps[1].At);
        Assert.True(steps[4].IsMissed);
    }

    [Fact]
    public void NextAt_skips_steps_already_in_the_past()
        => Assert.Equal(Due.AddMinutes(-30), _s.NextAt(Due, Due.AddHours(-2)));

    [Fact]
    public void NextAt_skips_logged_kinds()
        => Assert.Equal(Due.AddHours(-3), _s.NextAt(Due, Due.AddDays(-2), new[] { "1d" }));

    [Fact]
    public void NextAt_is_null_after_the_missed_step()
        => Assert.Null(_s.NextAt(Due, Due.AddHours(2)));

    [Fact]
    public void NextAt_is_null_when_there_is_no_due_date()
        => Assert.Null(_s.NextAt(null, Due));
}