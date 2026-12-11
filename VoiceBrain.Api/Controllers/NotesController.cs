using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using VoiceBrain.Api.Data;
using VoiceBrain.Api.Domain;
using VoiceBrain.Api.Dtos;

namespace VoiceBrain.Api.Controllers;

[Authorize]
[ApiController]
[Route("api/v1/notes")]
public class NotesController : ControllerBase
{
    private readonly AppDbContext _db;
    public NotesController(AppDbContext db) => _db = db;

    [HttpGet]
    public async Task<ActionResult<List<NoteDto>>> List([FromQuery] string? q, [FromQuery] string? tag, CancellationToken ct)
    {
        var query = _db.Notes.AsNoTracking().AsQueryable();
        if (!string.IsNullOrWhiteSpace(q))
            query = query.Where(n => n.Text.Contains(q) || n.Tags.Contains(q));
        if (!string.IsNullOrWhiteSpace(tag))
            query = query.Where(n => ("," + n.Tags + ",").Contains("," + tag.ToLower() + ","));

        var rows = await query.OrderByDescending(n => n.CreatedAt).ToListAsync(ct);
        return rows.Select(n => n.ToDto()).ToList();
    }

    [HttpGet("{id:int}")]
    public async Task<ActionResult<NoteDto>> Get(int id, CancellationToken ct)
    {
        var n = await _db.Notes.AsNoTracking().FirstOrDefaultAsync(x => x.Id == id, ct);
        return n is null ? NotFound() : n.ToDto();
    }

    [HttpPost]
    public async Task<ActionResult<NoteDto>> Create(CreateNoteRequest req, CancellationToken ct)
    {
        var n = new Note { Text = req.Text.Trim(), Tags = NormalizeTags(req.Tags) };
        _db.Notes.Add(n);
        await _db.SaveChangesAsync(ct);
        return CreatedAtAction(nameof(Get), new { id = n.Id }, n.ToDto());
    }

    [HttpPut("{id:int}")]
    public async Task<ActionResult<NoteDto>> Update(int id, UpdateNoteRequest req, CancellationToken ct)
    {
        var n = await _db.Notes.FirstOrDefaultAsync(x => x.Id == id, ct);
        if (n is null) return NotFound();
        n.Text = req.Text.Trim();
        n.Tags = NormalizeTags(req.Tags);
        await _db.SaveChangesAsync(ct);
        return n.ToDto();
    }

    [HttpDelete("{id:int}")]
    public async Task<IActionResult> Delete(int id, CancellationToken ct)
    {
        var n = await _db.Notes.FirstOrDefaultAsync(x => x.Id == id, ct);
        if (n is null) return NotFound();
        _db.Notes.Remove(n);
        await _db.SaveChangesAsync(ct);
        return NoContent();
    }

    private static string NormalizeTags(string? tags) => string.Join(",",
        (tags ?? "").Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
            .Select(t => t.ToLowerInvariant()).Distinct());
}