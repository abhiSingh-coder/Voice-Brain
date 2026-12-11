using Microsoft.Extensions.Time.Testing;
using VoiceBrain.Api.Services;

namespace VoiceBrain.Tests;

public class DateResolverTests
{

    [Fact]
   public void Messy_sentence_resolves_tomorrow_morning()
 {
    // Arrange
    var input = "call the recruiter tomorrow morning";

    // Act
    var result = _r.Resolve(input);

    // Assert
    Assert.Equal(Ist(2026, 12, 11, 9), result);
}
    // Thursday 10 Dec 2026, 10:05 IST  (= 04:35 UTC)
    private static DateResolver At(string utc)
        => new(new FakeTimeProvider(DateTimeOffset.Parse(utc)));

    private readonly DateResolver _r = At("2026-12-10T04:35:00+00:00");

    private static DateTimeOffset Ist(int y, int m, int d, int h, int min = 0)
        => new(y, m, d, h, min, 0, TimeSpan.FromHours(5.5));

    [Fact]
    public void Friday_5PM_resolves_to_tomorrow_17_00()
        => Assert.Equal(Ist(2026, 12, 11, 17), _r.Resolve("Friday 5 PM"));

    [Fact]
    public void Dotted_time_and_dotted_meridiem_are_parsed()
   {
    Assert.Equal(Ist(2026, 12, 10, 18, 30), _r.Resolve("today at 6.30 pm"));
    Assert.Equal(Ist(2026, 12, 10, 18, 30), _r.Resolve("today at 6.30 p.m."));
  }

    [Fact]
    public void Tomorrow_at_9_resolves_to_next_day_9_AM()
        => Assert.Equal(Ist(2026, 12, 11, 9), _r.Resolve("tomorrow at 9"));

    [Fact]
    public void Day_without_time_defaults_to_9_AM()
        => Assert.Equal(Ist(2026, 12, 12, 9), _r.Resolve("Saturday"));

    [Fact]
    public void Same_weekday_with_time_already_passed_goes_to_next_week()
        => Assert.Equal(Ist(2026, 12, 17, 9), _r.Resolve("Thursday 9 AM"));

    [Fact]
    public void Same_weekday_with_time_still_ahead_stays_today()
        => Assert.Equal(Ist(2026, 12, 10, 18), _r.Resolve("Thursday 6 PM"));

    [Fact]
    public void Time_word_evening_maps_to_18_00()
        => Assert.Equal(Ist(2026, 12, 11, 18), _r.Resolve("tomorrow evening"));

    [Fact]
    public void Minutes_are_parsed()
        => Assert.Equal(Ist(2026, 12, 11, 17, 30), _r.Resolve("tomorrow 5:30 pm"));

    [Fact]
    public void Bare_time_already_passed_rolls_to_tomorrow()
        => Assert.Equal(Ist(2026, 12, 11, 9), _r.Resolve("at 9 am"));

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("   ")]
    [InlineData("whenever")]
    public void Unrecognised_or_empty_returns_null(string? phrase)
        => Assert.Null(_r.Resolve(phrase));
}