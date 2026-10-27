namespace FootballAnalyzer.Api.Models;

public class Match
{
    public int Id { get; set; }
    public string Title { get; set; } = string.Empty;
    public string? Team0Name { get; set; }
    public string? Team1Name { get; set; }
    public DateTime CreatedAt { get; set; }
    public MatchStatus Status { get; set; }
    public int Progress { get; set; }
    public string OriginalVideoPath { get; set; } = string.Empty;
    public string? AnnotatedVideoPath { get; set; }
    public string? StatsJson { get; set; }
    public string? MlJobId { get; set; }
    public string? Error { get; set; }
}
