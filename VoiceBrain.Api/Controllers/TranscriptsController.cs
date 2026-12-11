using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using VoiceBrain.Api.Data;
using VoiceBrain.Api.Dtos;

namespace VoiceBrain.Api.Controllers;

[Authorize]
[ApiController]
[Route("api/v1/transcripts")]
public class TranscriptsController : ControllerBase
{
    private readonly AppDbContext _db;
    public TranscriptsController(AppDbContext db) => _db = db;

    [HttpGet]
    public async Task<ActionResult<List<TranscriptDto>>> List([FromQuery] string? q, CancellationToken ct)
    {
        var query = _db.VoiceInputs.AsNoTracking().Where(v => v.Transcript != null);
        if (!string.IsNullOrWhiteSpace(q))
            query = query.Where(v => v.Transcript!.Contains(q));

        return await query.OrderByDescending(v => v.CreatedAt).Take(100)
            .Select(v => new TranscriptDto(v.Id, v.Transcript, v.Status.ToString(), v.CreatedAt))
            .ToListAsync(ct);
    }
}