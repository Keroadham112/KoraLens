using FootballAnalyzer.Api.Data;
using FootballAnalyzer.Api.Dtos;
using FootballAnalyzer.Api.Models;
using FootballAnalyzer.Api.Options;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace FootballAnalyzer.Api.Services;

public class InvalidMatchRequestException(string message) : Exception(message);

public interface IMatchService
{
    Task<MatchDetailDto> CreateAsync(IFormFile video, string? title, CancellationToken ct);
    Task<IReadOnlyList<MatchSummaryDto>> ListAsync(CancellationToken ct);
    Task<MatchDetailDto?> GetAsync(int id, CancellationToken ct);
    Task<MatchDetailDto?> UpdateAsync(int id, UpdateMatchRequest request, CancellationToken ct);
    Task<string?> GetAnnotatedVideoPathAsync(int id, CancellationToken ct);
}

public class MatchService(
    AppDbContext db,
    VideoStorage storage,
    IOptions<StorageOptions> storageOptions,
    ILogger<MatchService> logger) : IMatchService
{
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

    public async Task<string?> GetAnnotatedVideoPathAsync(int id, CancellationToken ct)
    {
        var path = await db.Matches.AsNoTracking()
            .Where(m => m.Id == id)
            .Select(m => m.AnnotatedVideoPath)
            .FirstOrDefaultAsync(ct);
        return path is not null && File.Exists(path) ? path : null;
    }
}
