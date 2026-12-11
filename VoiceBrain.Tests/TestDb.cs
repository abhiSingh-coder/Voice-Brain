using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using VoiceBrain.Api.Data;
using VoiceBrain.Api.Domain;

namespace VoiceBrain.Tests;

// SQLite has no rowversion, so this stand-in stamps a new value on every save
public class TestAppDbContext : AppDbContext
{
    public TestAppDbContext(DbContextOptions<AppDbContext> options) : base(options) { }

   protected override void OnModelCreating(ModelBuilder b)
{
    base.OnModelCreating(b);

    b.Entity<TodoTask>().Property(x => x.RowVersion)
        .HasDefaultValueSql("randomblob(8)");

    // SQLite can't compare DateTimeOffset in SQL, so store it as UTC ticks in tests
    var toTicks = new Microsoft.EntityFrameworkCore.Storage.ValueConversion.DateTimeOffsetToBinaryConverter();
    foreach (var entity in b.Model.GetEntityTypes())
        foreach (var prop in entity.GetProperties()
                     .Where(p => p.ClrType == typeof(DateTimeOffset) || p.ClrType == typeof(DateTimeOffset?)))
            prop.SetValueConverter(toTicks);
}
}

public sealed class TestDb : IDisposable
{
    private readonly SqliteConnection _conn;
    public AppDbContext Db { get; }

    public TestDb()
    {
        _conn = new SqliteConnection("DataSource=:memory:");
        _conn.Open();
        var opts = new DbContextOptionsBuilder<AppDbContext>().UseSqlite(_conn).Options;
        Db = new TestAppDbContext(opts);
        Db.Database.EnsureCreated();
    }

    public void Dispose() { Db.Dispose(); _conn.Dispose(); }
}