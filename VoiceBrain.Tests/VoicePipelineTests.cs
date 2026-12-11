using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Time.Testing;
using Moq;
using VoiceBrain.Api.Domain;
using VoiceBrain.Api.Services;

namespace VoiceBrain.Tests;

public class VoicePipelineTests
{
    private static readonly DateTimeOffset Now = DateTimeOffset.Parse("2026-12-10T04:35:00+00:00"); // Thu 10:05 IST

    private static (VoicePipeline pipe, TestDb db, Mock<ITelegramClient> tg, Mock<ITranscriber> stt, Mock<IStructurer> ai)
        Build()
    {
        var db = new TestDb();
        var tg = new Mock<ITelegramClient>();
        var stt = new Mock<ITranscriber>();
        var ai = new Mock<IStructurer>();
        var clock = new FakeTimeProvider(Now);
        tg.Setup(t => t.DownloadFileAsync(It.IsAny<string>(), It.IsAny<CancellationToken>())).ReturnsAsync(new byte[] { 1 });
        var pipe = new VoicePipeline(db.Db, tg.Object, stt.Object, ai.Object,
            new DateResolver(clock), clock, NullLogger<VoicePipeline>.Instance);
        return (pipe, db, tg, stt, ai);
    }

    private static int Seed(TestDb db)
    {
        var v = new VoiceInput { ChatId = 1, TelegramFileId = "f" };
        db.Db.VoiceInputs.Add(v);
        db.Db.SaveChanges();
        return v.Id;
    }

    [Fact]
    public async Task Happy_path_saves_draft_task_and_note_and_asks_for_confirmation()
    {
        var (pipe, db, tg, stt, ai) = Build();
        using var _ = db;
        var id = Seed(db);
        stt.Setup(s => s.TranscribeAsync(It.IsAny<byte[]>(), It.IsAny<CancellationToken>())).ReturnsAsync("lab file Friday 5 PM and idea rate limiting");
        ai.Setup(a => a.StructureAsync(It.IsAny<string>(), It.IsAny<CancellationToken>())).ReturnsAsync(new List<ParsedItem>
        {
            new("task", "Submit lab file", "Friday 5 PM", new()),
            new("note", "Add rate limiting", null, new() { "idea" })
        });

        await pipe.ProcessAsync(id);

        var task = await db.Db.Tasks.SingleAsync();
        Assert.Equal(TodoStatus.Draft, task.Status);
        Assert.Equal(new DateTimeOffset(2026, 12, 11, 17, 0, 0, TimeSpan.FromHours(5.5)), task.DueAt);
        Assert.Equal("idea", (await db.Db.Notes.SingleAsync()).Tags);
        Assert.Equal(VoiceInputStatus.Structured, (await db.Db.VoiceInputs.SingleAsync()).Status);
        tg.Verify(t => t.SendMessageAsync(1, It.IsAny<string>(), It.Is<IEnumerable<(string, string)>>(b => b.Count() == 2), It.IsAny<CancellationToken>()), Times.Once);
    }

    [Fact]
    public async Task Past_due_date_is_dropped_not_saved()
    {
        var (pipe, db, _, stt, ai) = Build();
        using var _ = db;
        var id = Seed(db);
        stt.Setup(s => s.TranscribeAsync(It.IsAny<byte[]>(), It.IsAny<CancellationToken>())).ReturnsAsync("x");
        ai.Setup(a => a.StructureAsync(It.IsAny<string>(), It.IsAny<CancellationToken>()))
          .ReturnsAsync(new List<ParsedItem> { new("task", "Old", "today at 9 am", new()) });

        await pipe.ProcessAsync(id);

        Assert.Null((await db.Db.Tasks.SingleAsync()).DueAt);
    }

    [Fact]
    public async Task Bad_ai_json_falls_back_to_saving_transcript_as_note()
    {
        var (pipe, db, _, stt, ai) = Build();
        using var _ = db;
        var id = Seed(db);
        stt.Setup(s => s.TranscribeAsync(It.IsAny<byte[]>(), It.IsAny<CancellationToken>())).ReturnsAsync("some words");
        ai.Setup(a => a.StructureAsync(It.IsAny<string>(), It.IsAny<CancellationToken>()))
          .ThrowsAsync(new AiResponseException("bad"));

        await pipe.ProcessAsync(id);

        var note = await db.Db.Notes.SingleAsync();
        Assert.Equal("some words", note.Text);
        Assert.Equal("unsorted", note.Tags);
        Assert.Empty(db.Db.Tasks);
    }

    [Fact]
    public async Task Transcription_failure_marks_failed_and_tells_the_user()
    {
        var (pipe, db, tg, stt, _) = Build();
        using var _ = db;
        var id = Seed(db);
        stt.Setup(s => s.TranscribeAsync(It.IsAny<byte[]>(), It.IsAny<CancellationToken>()))
           .ThrowsAsync(new HttpRequestException("down"));

        await pipe.ProcessAsync(id);

        var v = await db.Db.VoiceInputs.SingleAsync();
        Assert.Equal(VoiceInputStatus.Failed, v.Status);
        Assert.Contains("down", v.Error);
        tg.Verify(t => t.SendMessageAsync(1, It.Is<string>(s => s.Contains("Couldn't process")), null, It.IsAny<CancellationToken>()), Times.Once);
        stt.Verify(s => s.TranscribeAsync(It.IsAny<byte[]>(), It.IsAny<CancellationToken>()), Times.Exactly(3));
    }
}