using FootballAnalyzer.Api.Models;
using Microsoft.EntityFrameworkCore;

namespace FootballAnalyzer.Api.Data;

// Provider-agnostic: the provider is chosen in Program.cs (UseSqlite now, UseSqlServer later).
public class AppDbContext(DbContextOptions<AppDbContext> options) : DbContext(options)
{
    public DbSet<Match> Matches => Set<Match>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<Match>(e =>
        {
            e.Property(m => m.Title).HasMaxLength(200).IsRequired();
            e.Property(m => m.Team0Name).HasMaxLength(100);
            e.Property(m => m.Team1Name).HasMaxLength(100);
            e.Property(m => m.Status).HasConversion<string>().HasMaxLength(20);
            e.Property(m => m.OriginalVideoPath).HasMaxLength(500).IsRequired();
            e.Property(m => m.AnnotatedVideoPath).HasMaxLength(500);
            e.Property(m => m.MlJobId).HasMaxLength(64);
            e.Property(m => m.Error).HasMaxLength(2000);
            e.HasIndex(m => m.Status);
            e.HasIndex(m => m.CreatedAt);
        });
    }
}
