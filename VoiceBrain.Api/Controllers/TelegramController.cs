using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using VoiceBrain.Api.Data;
using VoiceBrain.Api.Domain;
using VoiceBrain.Api.Options;
using VoiceBrain.Api.Services;

namespace VoiceBrain.Api.Controllers;

[ApiController]
[Route("api/telegram")]
public class TelegramController : ControllerBase
{
    private readonly AppDbContext _db;
    private readonly ITelegramClient _tg;
    private readonly IServiceScopeFactory _scopes;
    private readonly TelegramOptions _opts;
    private readonly ILogger<TelegramController> _log;
    private readonly ICallbackHandler _callbacks;
    private readonly IEditFlow _edits;

    public TelegramController(AppDbContext db, ITelegramClient tg, IServiceScopeFactory scopes,
        IOptions<TelegramOptions> opts, ILogger<TelegramController> log , ICallbackHandler callbackHandler, IEditFlow editFlow)
    {
        _db = db; _tg = tg; _scopes = scopes; _opts = opts.Value; _log = log; _callbacks = callbackHandler; _edits = editFlow;
    }

    [HttpPost("webhook")]
    public async Task<IActionResult> Webhook([FromBody] TgUpdate update, CancellationToken ct)
    {
        // 1) is this really Telegram?
        var header = Request.Headers["X-Telegram-Bot-Api-Secret-Token"].ToString();
        if (string.IsNullOrEmpty(_opts.WebhookSecret) || header != _opts.WebhookSecret)
        {
            _log.LogWarning("Webhook call with bad secret");
            return Unauthorized();
        }

        if (update.CallbackQuery is { } cb)
        {
          var cbChat = cb.Message?.Chat.Id ?? 0;
          if (_opts.AllowedChatId == 0 || cbChat != _opts.AllowedChatId)
         {
           _log.LogWarning("Ignored callback from chat {ChatId}", cbChat);
            return Ok();
         }
            await _callbacks.HandleAsync(cb, cbChat, ct);
           return Ok();
        }

        var msg = update.Message;
        if (msg is null) return Ok();   // callbacks are handled in step 6b/7

        // 2) is this you?
        if (_opts.AllowedChatId == 0)
        {
            await _tg.SendMessageAsync(msg.Chat.Id,
                $"Your chat ID is {msg.Chat.Id}. Put it in Telegram__AllowedChatId and restart.", null, ct);
            return Ok();
        }
        if (msg.Chat.Id != _opts.AllowedChatId)
        {
            _log.LogWarning("Ignored message from chat {ChatId}", msg.Chat.Id);
            return Ok();
        }
        if (await _edits.TryHandleMessageAsync(msg, ct))
           return Ok();

        // 3) voice note -> save, then process in the background
        if (msg.Voice is not null)
        {
            var input = new VoiceInput { ChatId = msg.Chat.Id, TelegramFileId = msg.Voice.FileId };
            _db.VoiceInputs.Add(input);
            await _db.SaveChangesAsync(ct);

            var id = input.Id;
            _ = Task.Run(async () =>
            {
                using var scope = _scopes.CreateScope();
                var pipeline = scope.ServiceProvider.GetRequiredService<IVoicePipeline>();
                await pipeline.ProcessAsync(id);
            });
            return Ok();
        }

        await _tg.SendMessageAsync(msg.Chat.Id, "Send me a voice note and I'll sort it into tasks and notes.", null, ct);
        return Ok();
    }
}