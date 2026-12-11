using VoiceBrain.Api.Domain;

namespace VoiceBrain.Api.Dtos;

public static class Mapping
{
    public static TaskDto ToDto(this TodoTask t) => new(t.Id, t.Title, t.DueAt, t.Status.ToString(),
        t.CreatedAt, Convert.ToBase64String(t.RowVersion), t.VoiceInputId);

    public static NoteDto ToDto(this Note n) => new(n.Id, n.Text, n.Tags, n.CreatedAt, n.VoiceInputId);
}