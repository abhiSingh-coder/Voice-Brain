
using System.Text;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;
using Serilog;
using VoiceBrain.Api.Data;
using VoiceBrain.Api.Options;
using VoiceBrain.Api.Services;

var builder = WebApplication.CreateBuilder(args);

builder.Host.UseSerilog((ctx, cfg) => cfg
    .ReadFrom.Configuration(ctx.Configuration)
    .Enrich.FromLogContext()
    .MinimumLevel.Override("Microsoft.AspNetCore",
        Serilog.Events.LogEventLevel.Warning)
    .MinimumLevel.Override("System.Net.Http.HttpClient",
        Serilog.Events.LogEventLevel.Warning)
    .WriteTo.Console());

// Controllers
builder.Services.AddControllers()
    .AddJsonOptions(o => o.JsonSerializerOptions.Converters.Add(
        new System.Text.Json.Serialization.JsonStringEnumConverter()));

builder.Services.AddProblemDetails();
builder.Services.AddHttpClient();

// Database
builder.Services.AddDbContext<AppDbContext>(opt =>
    opt.UseSqlServer(builder.Configuration.GetConnectionString("Default")));

// Configuration
builder.Services.Configure<TelegramOptions>(
    builder.Configuration.GetSection("Telegram"));

builder.Services.Configure<GroqOptions>(
    builder.Configuration.GetSection("Groq"));

builder.Services.Configure<ReminderOptions>(
    builder.Configuration.GetSection("Reminders"));

builder.Services.Configure<AuthOptions>(
    builder.Configuration.GetSection("Auth"));

// Telegram
builder.Services.AddHttpClient<ITelegramClient, TelegramClient>(c =>
    c.BaseAddress = new Uri("https://api.telegram.org/"));

// Groq
builder.Services.AddHttpClient<ITranscriber, GroqTranscriber>(c =>
{
    c.BaseAddress = new Uri("https://api.groq.com/openai/v1/");
    c.Timeout = TimeSpan.FromSeconds(60);
});

builder.Services.AddHttpClient<IStructurer, GroqStructurer>(c =>
{
    c.BaseAddress = new Uri("https://api.groq.com/openai/v1/");
    c.Timeout = TimeSpan.FromSeconds(30);
});

builder.Services.AddHttpClient<IEditInterpreter, GroqEditInterpreter>(c =>
{
    c.BaseAddress = new Uri("https://api.groq.com/openai/v1/");
    c.Timeout = TimeSpan.FromSeconds(30);
});

// Time
builder.Services.AddSingleton(TimeProvider.System);
builder.Services.AddSingleton<IDateResolver, DateResolver>();

// Application services
builder.Services.AddScoped<IVoicePipeline, VoicePipeline>();
builder.Services.AddScoped<ICallbackHandler, CallbackHandler>();
builder.Services.AddScoped<IEditFlow, EditFlow>();

// Reminder services
builder.Services.AddSingleton<IReminderSchedule, EscalatingSchedule>();
builder.Services.AddScoped<IReminderService, ReminderService>();

// Authentication
var auth = builder.Configuration.GetSection("Auth").Get<AuthOptions>()
    ?? new AuthOptions();

if (string.IsNullOrWhiteSpace(auth.JwtKey) || auth.JwtKey.Length < 32)
    throw new InvalidOperationException(
        "Auth:JwtKey must be at least 32 characters.");

builder.Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddJwtBearer(o => o.TokenValidationParameters =
        new TokenValidationParameters
        {
            ValidateIssuer = true,
            ValidIssuer = auth.Issuer,
            ValidateAudience = true,
            ValidAudience = auth.Issuer,
            ValidateLifetime = true,
            ValidateIssuerSigningKey = true,
            IssuerSigningKey = new SymmetricSecurityKey(
                Encoding.UTF8.GetBytes(auth.JwtKey))
        });

builder.Services.AddAuthorization();

// CORS
builder.Services.AddCors(o => o.AddPolicy("web", p => p
    .WithOrigins(
        builder.Configuration.GetSection("Cors:Origins")
            .Get<string[]>() ?? new[] { "http://localhost:4200" })
    .AllowAnyHeader()
    .AllowAnyMethod()));

// Rate limiting
builder.Services.AddRateLimiter(o =>
{
    o.RejectionStatusCode = StatusCodes.Status429TooManyRequests;

    o.AddFixedWindowLimiter("login", l =>
    {
        l.PermitLimit = 5;
        l.Window = TimeSpan.FromMinutes(1);
    });
});

// Swagger / OpenAPI
builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen(c =>
{
    c.AddSecurityDefinition("Bearer", new Microsoft.OpenApi.OpenApiSecurityScheme
    {
        Type = Microsoft.OpenApi.SecuritySchemeType.Http,
        Scheme = "bearer",
        BearerFormat = "JWT"
    });
});

builder.Services.AddOpenApi();

var app = builder.Build();

// HTTP request pipeline

app.UseSerilogRequestLogging();
app.UseExceptionHandler();
app.UseStatusCodePages();
app.UseHttpsRedirection();

app.UseCors("web");
app.UseRateLimiter();

app.UseAuthentication();
app.UseAuthorization();

// Swagger
if (app.Environment.IsDevelopment())
{
    app.UseSwagger();
    app.UseSwaggerUI();
    app.MapOpenApi();

    // app.MapGet("/dev/hash",
    //     (string p) => VoiceBrain.Api.Services.PasswordHasher.Hash(p));
}

// Endpoints
app.MapControllers();

app.MapGet("/health", () => Results.Ok(new { status = "ok" }));

if (app.Configuration.GetValue<bool>("AutoMigrate"))
{
    using var scope = app.Services.CreateScope();
    var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
    var log = scope.ServiceProvider.GetRequiredService<ILogger<Program>>();

    for (var attempt = 1; ; attempt++)
    {
        try
        {
            db.Database.Migrate();
            log.LogInformation("Database migrated");
            break;
        }
        catch (Exception ex) when (attempt < 10)
        {
            log.LogWarning(ex, "Database not ready (attempt {Attempt}), retrying in 5s", attempt);
            Thread.Sleep(TimeSpan.FromSeconds(5));
        }
    }
}

app.Run();

public partial class Program { }
