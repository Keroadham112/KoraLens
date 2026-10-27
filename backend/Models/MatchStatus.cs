namespace FootballAnalyzer.Api.Models;

public enum MatchStatus
{
    /// <summary>Saved locally, not yet accepted by the ML service (submission is retried).</summary>
    Pending,
    Queued,
    Processing,
    Done,
    Failed,
}
