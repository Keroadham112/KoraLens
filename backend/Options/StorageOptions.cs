namespace FootballAnalyzer.Api.Options;

public class StorageOptions
{
    public const string Section = "Storage";

    /// <summary>Root folder for videos; relative paths resolve against the content root.</summary>
    public string RootPath { get; set; } = "storage";
    public long MaxUploadBytes { get; set; } = 2L * 1024 * 1024 * 1024;
    public string[] AllowedExtensions { get; set; } = [".mp4", ".avi", ".mov", ".mkv", ".webm"];
}
