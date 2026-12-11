using System.ComponentModel.DataAnnotations;
using VoiceBrain.Api.Domain;

namespace VoiceBrain.Api.Dtos;

public record TaskDto(int Id, string Title, DateTimeOffset? DueAt, string Status,
    DateTimeOffset CreatedAt, string RowVersion, int? VoiceInputId);

public record CreateTaskRequest(
    [Required, StringLength(300, MinimumLength = 1)] string Title,
    DateTimeOffset? DueAt);

public record UpdateTaskRequest(
    [Required, StringLength(300, MinimumLength = 1)] string Title,
    DateTimeOffset? DueAt,
    [Required] TodoStatus Status,
    [Required] string RowVersion);

public record NoteDto(int Id, string Text, string Tags, DateTimeOffset CreatedAt, int? VoiceInputId);

public record CreateNoteRequest(
    [Required, StringLength(2000, MinimumLength = 1)] string Text,
    [StringLength(200)] string? Tags);

public record UpdateNoteRequest(
    [Required, StringLength(2000, MinimumLength = 1)] string Text,
    [StringLength(200)] string? Tags);

public record TranscriptDto(int Id, string? Transcript, string Status, DateTimeOffset CreatedAt);