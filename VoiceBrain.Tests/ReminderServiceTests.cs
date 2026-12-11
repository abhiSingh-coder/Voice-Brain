using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;
using Microsoft.Extensions.Time.Testing;
using Moq;
using VoiceBrain.Api.Domain;
using VoiceBrain.Api.Options;
using VoiceBrain.Api.Services;

namespace VoiceBrain.Tests;

public class ReminderServiceTests
{
    private static readonly DateTimeOffset Now = DateTimeOffset.Parse("2026-12-10T12:00:00+00:00");

    private static (ReminderService svc, TestDb db, Mock<ITelegramClient> tg) Build()
    {
        var db = new TestDb();
        var tg = new Mock<ITelegramClient>();
        var svc = new ReminderService(db.Db, tg.Object, new EscalatingSchedule(),
            Mock.Of<IVoicePipeline>(), new FakeTimeProvider(Now),
            Options.Create(new TelegramOptions { AllowedChatId = 99 }),
            NullLogger<ReminderService>.Instance);
        return (svc, db, tg);
    }

    [Fact]
    public async Task Due_task_gets_a_reminder_and_the_step_is_logged()
    {
        var (svc, db, tg) = Build();
        using var _ = db;
        db.Db.Tasks.Add(new TodoTask { Title = "T", Status = TodoStatus.Pending,
            DueAt = Now.AddMinutes(20), NextReminderAt = Now.AddMinutes(-1) });
        db.Db.SaveChanges();

        var r = await svc.TickAsync();

        Assert.Equal(1, r.Reminded);
        Assert.Contains(await db.Db.ReminderLogs.ToListAsync(), l => l.Kind == "30m");
        tg.Verify(t => t.SendMessageAsync(99, It.Is<string>(s => s.Contains("30 minutes")), It.IsAny<IEnumerable<(string, string)>>(), It.IsAny<CancellationToken>()), Times.Once);
    }

    [Fact]
    public async Task Same_tick_twice_does_not_send_twice()
    {
        var (svc, db, tg) = Build();
        using var _ = db;
        db.Db.Tasks.Add(new TodoTask { Title = "T", Status = TodoStatus.Pending,
            DueAt = Now.AddMinutes(20), NextReminderAt = Now.AddMinutes(-1) });
        db.Db.SaveChanges();

        await svc.TickAsync();
        await svc.TickAsync();

        tg.Verify(t => t.SendMessageAsync(It.IsAny<long>(), It.IsAny<string>(), It.IsAny<IEnumerable<(string, string)>>(), It.IsAny<CancellationToken>()), Times.Once);
    }

    [Fact]
    public async Task Task_past_missed_step_becomes_missed_and_stops_reminding()
    {
        var (svc, db, tg) = Build();
        using var _ = db;
        db.Db.Tasks.Add(new TodoTask { Title = "T", Status = TodoStatus.Pending,
            DueAt = Now.AddHours(-2), NextReminderAt = Now.AddMinutes(-1) });
        db.Db.SaveChanges();

        var r = await svc.TickAsync();

        Assert.Equal(1, r.Missed);
        var t = await db.Db.Tasks.SingleAsync();
        Assert.Equal(TodoStatus.Missed, t.Status);
        Assert.Null(t.NextReminderAt);
    }

    [Fact]
    public async Task Done_and_draft_tasks_are_ignored()
    {
        var (svc, db, tg) = Build();
        using var _ = db;
        db.Db.Tasks.AddRange(
            new TodoTask { Title = "A", Status = TodoStatus.Done, DueAt = Now.AddMinutes(5), NextReminderAt = Now.AddMinutes(-1) },
            new TodoTask { Title = "B", Status = TodoStatus.Draft, DueAt = Now.AddMinutes(5), NextReminderAt = Now.AddMinutes(-1) });
        db.Db.SaveChanges();

        var r = await svc.TickAsync();

        Assert.Equal(0, r.Reminded);
        tg.Verify(t => t.SendMessageAsync(It.IsAny<long>(), It.IsAny<string>(), It.IsAny<IEnumerable<(string, string)>>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task Without_an_allowed_chat_nothing_is_sent()
    {
        var db = new TestDb();
        var tg = new Mock<ITelegramClient>();
        var svc = new ReminderService(db.Db, tg.Object, new EscalatingSchedule(), Mock.Of<IVoicePipeline>(),
            new FakeTimeProvider(Now), Options.Create(new TelegramOptions { AllowedChatId = 0 }),
            NullLogger<ReminderService>.Instance);

        var r = await svc.TickAsync();

        Assert.Equal(0, r.Reminded);
        db.Dispose();
    }
}