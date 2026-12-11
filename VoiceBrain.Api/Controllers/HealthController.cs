using Microsoft.AspNetCore.Mvc;
using VoiceBrain.Api.Data;

namespace VoiceBrain.Api.Controllers;

[ApiController]
[Route("api/[controller]")]
public class HealthController : ControllerBase
{
    private readonly AppDbContext _db;

    public HealthController(AppDbContext db) => _db = db;

    [HttpGet]
    public async Task<IActionResult> Get()
    {
        var canConnect = await _db.Database.CanConnectAsync();
        return Ok(new { status = canConnect ? "ok" : "db-unreachable", serverTimeUtc = DateTimeOffset.UtcNow });
    }
}