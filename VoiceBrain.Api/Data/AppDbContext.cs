using Microsoft.EntityFrameworkCore;
using VoiceBrain.Api.Domain;

namespace VoiceBrain.Api.Data;

public class AppDbContext : DbContext
{
    public AppDbContext(DbContextOptions<AppDbContext> options) : base(options) { }

    public DbSet<VoiceInput> VoiceInputs => Set<VoiceInput>();
    public DbSet<TodoTask> Tasks => Set<TodoTask>();
    public DbSet<Note> Notes => Set<Note>();
    public DbSet<PendingEdit> PendingEdits => Set<PendingEdit>();
    public DbSet<ReminderLog> ReminderLogs => Set<ReminderLog>();

    protected override void OnModelCreating(ModelBuilder b)
    {
        b.Entity<VoiceInput>(e =>
        {
            e.Property(x => x.TelegramFileId).HasMaxLength(200).IsRequired();
            e.Property(x => x.Error).HasMaxLength(1000);
            e.Property(x => x.Status).HasConversion<string>().HasMaxLength(20);
            e.HasIndex(x => x.ChatId);
        });

        b.Entity<TodoTask>(e =>
        {
            e.ToTable("Tasks");
            e.Property(x => x.Title).HasMaxLength(300).IsRequired();
            e.Property(x => x.Status).HasConversion<string>().HasMaxLength(20);
            e.HasIndex(x => new { x.Status, x.NextReminderAt });
            e.HasOne(x => x.VoiceInput).WithMany(v => v.Tasks)
             .HasForeignKey(x => x.VoiceInputId).OnDelete(DeleteBehavior.SetNull);
        });

        b.Entity<Note>(e =>
        {
            e.Property(x => x.Text).HasMaxLength(2000).IsRequired();
            e.Property(x => x.Tags).HasMaxLength(200);
            e.HasOne(x => x.VoiceInput).WithMany(v => v.Notes)
             .HasForeignKey(x => x.VoiceInputId).OnDelete(DeleteBehavior.SetNull);
        });

        b.Entity<PendingEdit>(e =>
        {
            e.HasIndex(x => x.ChatId);
        });

        b.Entity<ReminderLog>(e =>
        {
            e.Property(x => x.Kind).HasMaxLength(10).IsRequired();
            e.HasIndex(x => new { x.TodoTaskId, x.Kind }).IsUnique();
        });
    }
}