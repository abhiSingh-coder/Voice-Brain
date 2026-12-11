using System.Security.Cryptography;
using System.Text;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Options;
using VoiceBrain.Api.Options;
using VoiceBrain.Api.Services;

namespace VoiceBrain.Api.Controllers;

[ApiController]
[Route("api/reminders")]
public class RemindersController : ControllerBase
{
    private readonly IReminderService _svc;
    private readonly ReminderOptions _opts;
    private readonly ILogger<RemindersController> _log;

    public RemindersController(IReminderService svc, IOptions<ReminderOptions> opts,
        ILogger<RemindersController> log)
    {
        _svc = svc; _opts = opts.Value; _log = log;
    }

    [HttpPost("tick")]
    public async Task<IActionResult> Tick()
    {
        var supplied = Encoding.UTF8.GetBytes(Request.Headers["X-Tick-Key"].ToString());
        var expected = Encoding.UTF8.GetBytes(_opts.TickKey);

        if (expected.Length == 0 || !CryptographicOperations.FixedTimeEquals(supplied, expected))
        {
            _log.LogWarning("Tick call with bad key");
            return Unauthorized();
        }

        // CancellationToken.None: if the pinger hangs up, we still finish what we claimed
        var result = await _svc.TickAsync(CancellationToken.None);
        return Ok(result);
    }
}