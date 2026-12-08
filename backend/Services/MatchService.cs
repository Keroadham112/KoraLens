using FootballAnalyzer.Api.Data;
using FootballAnalyzer.Api.Dtos;
using FootballAnalyzer.Api.Hubs;
using FootballAnalyzer.Api.Models;
using FootballAnalyzer.Api.Options;
using Microsoft.AspNetCore.SignalR;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace FootballAnalyzer.Api.Services;

public class InvalidMatchRequestException(string message) : Exception(message);

/// <summary>The request is valid but the match is in the wrong state for it (HTTP 409).</summary>
public class MatchConflictException(string message) : Exception(message);

public interface IMatchService
{
    Task<MatchDetailDto> CreateAsync(IFormFile video, string? title, CancellationToken ct);
    Task<IReadOnlyList<MatchSummaryDto>> ListAsync(CancellationToken ct);
    Task<MatchDetailDto?> GetAsync(int id, CancellationToken ct);
    Task<MatchDetailDto?> UpdateAsync(int id, UpdateMatchRequest request, CancellationToken ct);
    Task<bool> DeleteAsync(int id, CancellationToken ct);
    Task<MatchDetailDto?> RetryAsync(int id, CancellationToken ct);
    Task<string?> GetAnnotatedVideoPathAsync(int id, CancellationToken ct);
}

public class MatchService(
    AppDbContext db,
    VideoStorage storage,
    MlServiceClient ml,
    IHubContext<MatchesHub> hub,
    IOptions<StorageOptions> storageOptions,
    ILogger<MatchService> logger) : IMatchService
{
    /// <summary>Cleanup on the ML service is best effort: don't hang a delete/retry when it's down.</summary>
    private static readonly TimeSpan MlCleanupTimeout = TimeSpan.FromSeconds(5);

    public async Task<MatchDetailDto> CreateAsync(IFormFile video, string? title, CancellationToken ct)
    {
        if (video.Length == 0)
            throw new InvalidMatchRequestException("The uploaded file is empty.");
        var extension = Path.GetExtension(video.FileName);
        if (!storageOptions.Value.AllowedExtensions.Contains(extension, StringComparer.OrdinalIgnoreCase))
            throw new InvalidMatchRequestException(
                $"Unsupported file type '{extension}'. Allowed: {string.Join(", ", storageOptions.Value.AllowedExtensions)}.");

        var path = storage.NewUploadPath(extension);
        await using (var target = File.Create(path))
        {
            await video.CopyToAsync(target, ct);
        }

        var match = new Match
        {
            Title = string.IsNullOrWhiteSpace(title) ? Path.GetFileNameWithoutExtension(video.FileName) : title.Trim(),
            CreatedAt = DateTime.UtcNow,
            Status = MatchStatus.Pending,
            OriginalVideoPath = path,
        };
        db.Matches.Add(match);
        await db.SaveChangesAsync(ct);
        logger.LogInformation("Match {MatchId} uploaded ({Bytes} bytes)", match.Id, video.Length);

        // MatchProgressWorker is the only writer that talks to the ML service: it submits Pending
        // matches on its next tick (and keeps retrying while the ML service is down).
        return match.ToDetail();
    }

    public async Task<IReadOnlyList<MatchSummaryDto>> ListAsync(CancellationToken ct)
    {
        var matches = await db.Matches.AsNoTracking()
            .OrderByDescending(m => m.CreatedAt)
            .ToListAsync(ct);
        return matches.Select(m => m.ToSummary()).ToList();
    }

    public async Task<MatchDetailDto?> GetAsync(int id, CancellationToken ct)
    {
        var match = await db.Matches.AsNoTracking().FirstOrDefaultAsync(m => m.Id == id, ct);
        return match?.ToDetail();
    }

    public async Task<MatchDetailDto?> UpdateAsync(int id, UpdateMatchRequest request, CancellationToken ct)
    {
        var match = await db.Matches.FirstOrDefaultAsync(m => m.Id == id, ct);
        if (match is null)
            return null;

        if (request.Title is not null)
        {
            if (string.IsNullOrWhiteSpace(request.Title))
                throw new InvalidMatchRequestException("Title cannot be empty.");
            match.Title = request.Title.Trim();
        }
        if (request.Team0Name is not null)
            match.Team0Name = NullIfBlank(request.Team0Name);
        if (request.Team1Name is not null)
            match.Team1Name = NullIfBlank(request.Team1Name);

        await db.SaveChangesAsync(ct);
        return match.ToDetail();
    }

    private static string? NullIfBlank(string value) => string.IsNullOrWhiteSpace(value) ? null : value.Trim();

    /// <summary>
    /// Removes the row, then (best effort) its uploaded and annotated videos and the ML job's files.
    /// A match still being analyzed can be deleted too: the worker drops its result when it finishes.
    /// </summary>
    public async Task<bool> DeleteAsync(int id, CancellationToken ct)
    {
        var match = await db.Matches.FirstOrDefaultAsync(m => m.Id == id, ct);
        if (match is null)
            return false;

        db.Matches.Remove(match);
        await db.SaveChangesAsync(ct);
        logger.LogInformation("Match {MatchId} deleted", match.Id);

        DeleteFile(match.OriginalVideoPath);
        DeleteFile(match.AnnotatedVideoPath ?? storage.AnnotatedPath(match.Id));
        await DeleteMlJobAsync(match.MlJobId);
        return true;
    }

    /// <summary>Puts a failed match back to Pending; MatchProgressWorker resubmits it on its next tick.</summary>
    public async Task<MatchDetailDto?> RetryAsync(int id, CancellationToken ct)
    {
        var match = await db.Matches.FirstOrDefaultAsync(m => m.Id == id, ct);
        if (match is null)
            return null;
        if (match.Status != MatchStatus.Failed)
            throw new MatchConflictException($"Only failed matches can be retried (this one is {match.Status.ToString().ToLowerInvariant()}).");
        if (!File.Exists(match.OriginalVideoPath))
            throw new MatchConflictException("The original video is missing, so this match can't be analyzed again. Upload it again.");

        var oldJobId = match.MlJobId;
        match.Status = MatchStatus.Pending;
        match.Progress = 0;
        match.Error = null;
        match.MlJobId = null;
        await db.SaveChangesAsync(ct);
        logger.LogInformation("Match {MatchId} queued for retry", match.Id);

        await hub.Clients.All.SendAsync(MatchesHub.ProgressEvent, match.ToProgress(), ct);
        await DeleteMlJobAsync(oldJobId);
        return match.ToDetail();
    }

    private void DeleteFile(string path)
    {
        try
        {
            File.Delete(path); // no-op when the file doesn't exist
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException)
        {
            logger.LogWarning(ex, "Could not delete {Path}", path);
        }
    }

    private async Task DeleteMlJobAsync(string? jobId)
    {
        if (jobId is null)
            return;
        using var timeout = new CancellationTokenSource(MlCleanupTimeout);
        try
        {
            await ml.DeleteJobAsync(jobId, timeout.Token);
        }
        catch (Exception ex) when (ex is HttpRequestException or OperationCanceledException)
        {
            // 409 = job still running on the GPU; it can't be cancelled, so its files stay until cleaned up by hand.
            logger.LogWarning("Could not delete ML job {JobId}: {Message}", jobId, ex.Message);
        }
    }

    public async Task<string?> GetAnnotatedVideoPathAsync(int id, CancellationToken ct)
    {
        var path = await db.Matches.AsNoTracking()
            .Where(m => m.Id == id)
            .Select(m => m.AnnotatedVideoPath)
            .FirstOrDefaultAsync(ct);
        return path is not null && File.Exists(path) ? path : null;
    }
}
