namespace FootballAnalyzer.Api.Options;

public class MlServiceOptions
{
    public const string Section = "MlService";

    public string BaseUrl { get; set; } = "http://localhost:8000";
    public int PollIntervalSeconds { get; set; } = 2;
    public int UploadTimeoutMinutes { get; set; } = 10;
}
