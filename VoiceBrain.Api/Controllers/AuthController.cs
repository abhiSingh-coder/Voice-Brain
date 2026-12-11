using System.ComponentModel.DataAnnotations;
using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.Tokens;
using VoiceBrain.Api.Options;
using VoiceBrain.Api.Services;

namespace VoiceBrain.Api.Controllers;

public record LoginRequest([Required] string Username, [Required] string Password);
public record LoginResponse(string Token, DateTimeOffset ExpiresAt);

[ApiController]
[Route("api/v1/auth")]
public class AuthController : ControllerBase
{
    private readonly AuthOptions _opts;
    private readonly TimeProvider _clock;
    private readonly ILogger<AuthController> _log;

    public AuthController(IOptions<AuthOptions> opts, TimeProvider clock, ILogger<AuthController> log)
    {
        _opts = opts.Value; _clock = clock; _log = log;
    }

    [HttpPost("login")]
    [EnableRateLimiting("login")]
    public ActionResult<LoginResponse> Login(LoginRequest req)
    {
        var userOk = CryptographicOperations_Equals(req.Username, _opts.Username);
        var passOk = !string.IsNullOrEmpty(_opts.PasswordHash) && PasswordHasher.Verify(req.Password, _opts.PasswordHash);

        if (!userOk || !passOk)
        {
            _log.LogWarning("Failed login attempt");
            return Unauthorized(new ProblemDetails { Title = "Invalid credentials" });
        }

        var expires = _clock.GetUtcNow().AddHours(_opts.ExpiryHours);
        var key = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(_opts.JwtKey));
        var token = new JwtSecurityToken(
            issuer: _opts.Issuer,
            audience: _opts.Issuer,
            claims: new[] { new Claim(ClaimTypes.Name, _opts.Username) },
            expires: expires.UtcDateTime,
            signingCredentials: new SigningCredentials(key, SecurityAlgorithms.HmacSha256));

        _log.LogInformation("User logged in");
        return new LoginResponse(new JwtSecurityTokenHandler().WriteToken(token), expires);
    }

    private static bool CryptographicOperations_Equals(string a, string b) =>
        System.Security.Cryptography.CryptographicOperations.FixedTimeEquals(
            Encoding.UTF8.GetBytes(a), Encoding.UTF8.GetBytes(b));
}