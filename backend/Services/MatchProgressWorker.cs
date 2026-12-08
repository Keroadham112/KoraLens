using System.Net;
using FootballAnalyzer.Api.Data;
using FootballAnalyzer.Api.Dtos;
using FootballAnalyzer.Api.Hubs;
using FootballAnalyzer.Api.Models;
using FootballAnalyzer.Api.Options;
using Microsoft.AspNetCore.SignalR;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace FootballAnalyzer.Api.Services;

/// <summary>
/// Submits Pending matches to the ML service, polls active jobs, stores results,
/// and pushes progress to SignalR clients.
/// </summary>
public class MatchProgressWorker(
    IServiceScopeFactory scopeFactory,
    IHubContext<MatchesHub> hub,
    IOptions<MlServiceOptions> options,
    ILogger<MatchProgressWorker> logger) : BackgroundService
{
    private static readonly MatchStatus[] ActiveStatuses = [MatchStatus.Pending, MatchStatus.Queued, MatchStatus.Processing];
    private bool _mlWasDown;

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        var interval = TimeSpan.FromSeconds(options.Value.PollIntervalSeconds);
        while (!stoppingToken.IsCancellationRequested)
        {
            try
            {
                await TickAsync(stoppingToken);
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
            {
                break;
            }
            catch (Exception ex)
            {
                logger.LogError(ex, "Match progress tick failed");
            }

            try
            {
                await Task.Delay(interval, stoppingToken);
            }
            catch (OperationCanceledException)
            {
                break;
            }
        }
    }

    private async Task TickAsync(CancellationToken ct)
    {
        using var scope = scopeFactory.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var ml = scope.ServiceProvider.GetRequiredService<MlServiceClient>();
        var storage = scope.ServiceProvider.GetRequiredService<VideoStorage>();

        var matches = await db.Matches
            .Where(m => ActiveStatuses.Contains(m.Status))
            .OrderBy(m => m.Id)
            .ToListAsync(ct);

        foreach (var match in matches)
        {
            var before = (match.Status, match.Progress);
            try
            {
                await AdvanceAsync(match, ml, storage, ct);
                if (_mlWasDown)
                {
                    logger.LogInformation("ML service reachable again");
                    _mlWasDown = false;
                }
            }
            catch (Exception ex) when (IsTransient(ex, ct))
            {
                // ML service down or timing out: leave state as is and retry next tick.
                if (!_mlWasDown)
                    logger.LogWarning("ML service unavailable ({Message}); retrying every {Seconds}s",
                        ex.Message, options.Value.PollIntervalSeconds);
                _mlWasDown = true;
                break;
            }
            catch (Exception ex) when (ex is not OperationCanceledException)
            {
                logger.LogError(ex, "Match {MatchId} failed", match.Id);
                match.Status = MatchStatus.Failed;
                match.Error = ex is MlJobNotFoundException ? "The ML service lost this job." : ex.Message;
            }

            if ((match.Status, match.Progress) != before || match.Status == MatchStatus.Failed)
            {
                try
                {
                    await db.SaveChangesAsync(ct);
                }
                catch (DbUpdateConcurrencyException)
                {
                    // Deleted through the API during this tick: drop it, including a video just downloaded.
                    logger.LogInformation("Match {MatchId} was deleted while being analyzed", match.Id);
                    db.Entry(match).State = EntityState.Detached;
                    if (match.AnnotatedVideoPath is not null)
                        File.Delete(match.AnnotatedVideoPath);
                    continue;
                }
                await hub.Clients.All.SendAsync(MatchesHub.ProgressEvent, match.ToProgress(), ct);
            }
        }
    }

    private async Task AdvanceAsync(Match match, MlServiceClient ml, VideoStorage storage, CancellationToken ct)
    {
        if (match.Status == MatchStatus.Pending)
        {
            match.MlJobId = await ml.SubmitJobAsync(match.OriginalVideoPath, ct);
            match.Status = MatchStatus.Queued;
            match.Progress = 0;
            logger.LogInformation("Match {MatchId} submitted as ML job {JobId}", match.Id, match.MlJobId);
            return;
        }

        var job = await ml.GetJobAsync(match.MlJobId!, ct);
        switch (job.Status)
        {
            case "queued":
                match.Status = MatchStatus.Queued;
                match.Progress = 0;
                break;
            case "processing":
                match.Status = MatchStatus.Processing;
                match.Progress = Math.Clamp(job.Progress, 0, 99);
                break;
            case "done":
                var statsJson = await ml.GetResultJsonAsync(match.MlJobId!, ct);
                var videoPath = storage.AnnotatedPath(match.Id);
                await ml.DownloadVideoAsync(match.MlJobId!, videoPath, ct);
                match.StatsJson = statsJson;
                match.AnnotatedVideoPath = videoPath;
                match.Status = MatchStatus.Done;
                match.Progress = 100;
                logger.LogInformation("Match {MatchId} done", match.Id);
                break;
            case "failed":
                match.Status = MatchStatus.Failed;
                match.Error = job.Error ?? "Analysis failed.";
                break;
            default:
                throw new InvalidOperationException($"Unknown ML job status '{job.Status}'");
        }
    }

    private static bool IsTransient(Exception ex, CancellationToken ct) => ex switch
    {
        HttpRequestException { StatusCode: null } => true,                    // connection refused / reset
        HttpRequestException { StatusCode: { } code } => (int)code >= 500 || code == HttpStatusCode.TooManyRequests,
        TaskCanceledException when !ct.IsCancellationRequested => true,      // HttpClient timeout
        _ => false,
    };
}
