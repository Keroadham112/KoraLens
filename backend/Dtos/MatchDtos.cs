using System.ComponentModel.DataAnnotations;
using System.Text.Json;
using FootballAnalyzer.Api.Models;

namespace FootballAnalyzer.Api.Dtos;

public record MatchSummaryDto(
    int Id,
    string Title,
    string? Team0Name,
    string? Team1Name,
    DateTime CreatedAt,
    MatchStatus Status,
    int Progress,
    string? Error);

public record MatchDetailDto(
    int Id,
    string Title,
    string? Team0Name,
    string? Team1Name,
    DateTime CreatedAt,
    MatchStatus Status,
    int Progress,
    string? Error,
    string? VideoUrl,
    JsonElement? Stats);

public record MatchProgressDto(int MatchId, MatchStatus Status, int Progress);

/// <summary>Partial update: null leaves a field unchanged, an empty string clears a team name.</summary>
public record UpdateMatchRequest(
    [StringLength(200)] string? Title,
    [StringLength(100)] string? Team0Name,
    [StringLength(100)] string? Team1Name);

public static class MatchMappings
{
    public static MatchSummaryDto ToSummary(this Match m) =>
        new(m.Id, m.Title, m.Team0Name, m.Team1Name, DateTime.SpecifyKind(m.CreatedAt, DateTimeKind.Utc),
            m.Status, m.Progress, m.Error);

    public static MatchDetailDto ToDetail(this Match m) =>
        new(m.Id, m.Title, m.Team0Name, m.Team1Name, DateTime.SpecifyKind(m.CreatedAt, DateTimeKind.Utc),
            m.Status, m.Progress, m.Error,
            m.AnnotatedVideoPath is null ? null : $"/api/matches/{m.Id}/video",
            m.StatsJson is null ? null : JsonDocument.Parse(m.StatsJson).RootElement.Clone());

    public static MatchProgressDto ToProgress(this Match m) => new(m.Id, m.Status, m.Progress);
}
