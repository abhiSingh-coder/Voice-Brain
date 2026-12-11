using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using VoiceBrain.Api.Data;
using VoiceBrain.Api.Domain;
using VoiceBrain.Api.Dtos;
using VoiceBrain.Api.Services;

namespace VoiceBrain.Api.Controllers;
[Authorize]
[ApiController]
[Route("api/v1/tasks")]
public class TasksController : ControllerBase
{
    private readonly AppDbContext _db;
    private readonly IReminderSchedule _schedule;
    private readonly TimeProvider _clock;

    public TasksController(AppDbContext db, IReminderSchedule schedule, TimeProvider clock)
    {
        _db = db; _schedule = schedule; _clock = clock;
    }

    [HttpGet]
    public async Task<ActionResult<List<TaskDto>>> List([FromQuery] string? status, [FromQuery] string? q, CancellationToken ct)
    {
        var query = _db.Tasks.AsNoTracking().Where(t => t.Status != TodoStatus.Draft);

        if (!string.IsNullOrWhiteSpace(status))
        {
            if (!Enum.TryParse<TodoStatus>(status, true, out var s))
                return BadRequest(new ProblemDetails { Title = "Invalid status", Detail = $"'{status}' is not a valid status." });
            query = query.Where(t => t.Status == s);
        }
        if (!string.IsNullOrWhiteSpace(q))
            query = query.Where(t => t.Title.Contains(q));

        var rows = await query.OrderBy(t => t.DueAt == null).ThenBy(t => t.DueAt).ToListAsync(ct);
        return rows.Select(t => t.ToDto()).ToList();
    }

    [HttpGet("{id:int}")]
    public async Task<ActionResult<TaskDto>> Get(int id, CancellationToken ct)
    {
        var t = await _db.Tasks.AsNoTracking().FirstOrDefaultAsync(x => x.Id == id && x.Status != TodoStatus.Draft, ct);
        return t is null ? NotFound() : t.ToDto();
    }

    [HttpPost]
    public async Task<ActionResult<TaskDto>> Create(CreateTaskRequest req, CancellationToken ct)
    {
        var now = _clock.GetUtcNow();
        if (req.DueAt is { } d && d <= now)
            return BadRequest(new ProblemDetails { Title = "Invalid due date", Detail = "Due date must be in the future." });

        var t = new TodoTask
        {
            Title = req.Title.Trim(),
            DueAt = req.DueAt,
            Status = TodoStatus.Pending,
            NextReminderAt = _schedule.NextAt(req.DueAt, now)
        };
        _db.Tasks.Add(t);
        await _db.SaveChangesAsync(ct);
        return CreatedAtAction(nameof(Get), new { id = t.Id }, t.ToDto());
    }

    [HttpPut("{id:int}")]
    public async Task<ActionResult<TaskDto>> Update(int id, UpdateTaskRequest req, CancellationToken ct)
    {
        if (req.Status == TodoStatus.Draft)
            return BadRequest(new ProblemDetails { Title = "Invalid status", Detail = "Status cannot be Draft." });

        byte[] version;
        try { version = Convert.FromBase64String(req.RowVersion); }
        catch (FormatException) { return BadRequest(new ProblemDetails { Title = "Invalid rowVersion" }); }

        var t = await _db.Tasks.FirstOrDefaultAsync(x => x.Id == id && x.Status != TodoStatus.Draft, ct);
        if (t is null) return NotFound();

        var now = _clock.GetUtcNow();
        var dueChanged = t.DueAt != req.DueAt;
        if (dueChanged && req.DueAt is { } d && d <= now)
            return BadRequest(new ProblemDetails { Title = "Invalid due date", Detail = "Due date must be in the future." });

        // tell EF which version the client started from; a mismatch makes SaveChanges throw
        _db.Entry(t).Property(x => x.RowVersion).OriginalValue = version;

        t.Title = req.Title.Trim();
        t.DueAt = req.DueAt;
        t.Status = req.Status;

        if (dueChanged)
        {
            _db.ReminderLogs.RemoveRange(_db.ReminderLogs.Where(l => l.TodoTaskId == id));
        }
        var active = t.Status is TodoStatus.Pending or TodoStatus.Snoozed or TodoStatus.Missed;
        if (active && (dueChanged || t.NextReminderAt is null))
        {
            if (t.Status == TodoStatus.Missed && !dueChanged) { /* stays missed, no reminders */ }
            else
            {
                t.Status = t.Status == TodoStatus.Snoozed ? TodoStatus.Snoozed : TodoStatus.Pending;
                t.NextReminderAt = _schedule.NextAt(t.DueAt, now);
            }
        }
        if (!active) t.NextReminderAt = null;

        try { await _db.SaveChangesAsync(ct); }
        catch (DbUpdateConcurrencyException)
        {
            return Conflict(new ProblemDetails
            {
                Title = "Task was changed elsewhere",
                Detail = "Reload the task and try again."
            });
        }
        return t.ToDto();
    }

    [HttpDelete("{id:int}")]
    public async Task<IActionResult> Delete(int id, CancellationToken ct)
    {
        var t = await _db.Tasks.FirstOrDefaultAsync(x => x.Id == id && x.Status != TodoStatus.Draft, ct);
        if (t is null) return NotFound();

        _db.ReminderLogs.RemoveRange(_db.ReminderLogs.Where(l => l.TodoTaskId == id));
        _db.Tasks.Remove(t);
        await _db.SaveChangesAsync(ct);
        return NoContent();
    }
}