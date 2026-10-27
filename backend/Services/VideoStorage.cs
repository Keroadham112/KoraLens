using FootballAnalyzer.Api.Options;
using Microsoft.Extensions.Options;

namespace FootballAnalyzer.Api.Services;

/// <summary>Resolves where original uploads and annotated videos live on disk.</summary>
public class VideoStorage
{
    public string UploadsDir { get; }
    public string AnnotatedDir { get; }

    public VideoStorage(IOptions<StorageOptions> options, IWebHostEnvironment env)
    {
        var root = Path.GetFullPath(Path.Combine(env.ContentRootPath, options.Value.RootPath));
        UploadsDir = Path.Combine(root, "uploads");
        AnnotatedDir = Path.Combine(root, "annotated");
        Directory.CreateDirectory(UploadsDir);
        Directory.CreateDirectory(AnnotatedDir);
    }

    public string NewUploadPath(string extension) =>
        Path.Combine(UploadsDir, $"{Guid.NewGuid():N}{extension.ToLowerInvariant()}");

    public string AnnotatedPath(int matchId) => Path.Combine(AnnotatedDir, $"match-{matchId}.mp4");
}
