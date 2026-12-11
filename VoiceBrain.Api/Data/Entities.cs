using System.ComponentModel.DataAnnotations;

namespace VoiceBrain.Api.Domain;

public class VoiceInput
{
    public int Id { get; set; }
    public long ChatId { get; set; }
    public string TelegramFileId { get; set; } = "";
    public string? Transcript { get; set; }
    public VoiceInputStatus Status { get; set; } = VoiceInputStatus.Received;
    public string? Error { get; set; }
    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;

    public List<TodoTask> Tasks { get; set; } = new();
    public List<Note> Notes { get; set; } = new();
}

public class TodoTask
{
    public int Id { get; set; }
    public string Title { get; set; } = "";
    public DateTimeOffset? DueAt { get; set; }
    public TodoStatus Status { get; set; } = TodoStatus.Pending;
    public DateTimeOffset? NextReminderAt { get; set; }
    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;

    [Timestamp]
    public byte[] RowVersion { get; set; } = Array.Empty<byte>();

    public int? VoiceInputId { get; set; }
    public VoiceInput? VoiceInput { get; set; }
}

public class Note
{
    public int Id { get; set; }
    public string Text { get; set; } = "";
    public string Tags { get; set; } = "";
    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;

    public int? VoiceInputId { get; set; }
    public VoiceInput? VoiceInput { get; set; }
}

public class PendingEdit
{
    public int Id { get; set; }
    public long ChatId { get; set; }
    public int TodoTaskId { get; set; }
    public DateTimeOffset ExpiresAt { get; set; }

    // filled once your sentence has been interpreted, applied only after Confirm
    public bool HasProposal { get; set; }
    public string? ProposedTitle { get; set; }
    public DateTimeOffset? ProposedDueAt { get; set; }
}

public class ReminderLog
{
    public int Id { get; set; }
    public int TodoTaskId { get; set; }
    public string Kind { get; set; } = "";
    public DateTimeOffset SentAt { get; set; } = DateTimeOffset.UtcNow;
}