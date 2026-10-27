using Microsoft.AspNetCore.SignalR;

namespace FootballAnalyzer.Api.Hubs;

/// <summary>Server → client only. Event "MatchProgress" carries a MatchProgressDto.</summary>
public class MatchesHub : Hub
{
    public const string ProgressEvent = "MatchProgress";
}
