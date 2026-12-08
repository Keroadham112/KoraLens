using System.Net;
using System.Net.Http.Headers;
using System.Text.Json.Serialization;

namespace FootballAnalyzer.Api.Services;

public record MlJobStatus(
    [property: JsonPropertyName("status")] string Status,
    [property: JsonPropertyName("progress")] int Progress,
    [property: JsonPropertyName("error")] string? Error);

public class MlJobNotFoundException(string jobId) : Exception($"ML job {jobId} not found");

/// <summary>Typed HttpClient for the Python ML service (ml-service/main.py).</summary>
public class MlServiceClient(HttpClient http)
{
    private record CreateJobResponse([property: JsonPropertyName("job_id")] string JobId);

    public async Task<string> SubmitJobAsync(string videoPath, CancellationToken ct)
    {
        await using var file = File.OpenRead(videoPath);
        using var content = new MultipartFormDataContent();
        var fileContent = new StreamContent(file);
        fileContent.Headers.ContentType = new MediaTypeHeaderValue("application/octet-stream");
        content.Add(fileContent, "video", Path.GetFileName(videoPath));

        using var response = await http.PostAsync("jobs", content, ct);
        response.EnsureSuccessStatusCode();
        var body = await response.Content.ReadFromJsonAsync<CreateJobResponse>(ct);
        return body?.JobId ?? throw new InvalidOperationException("ML service returned no job_id");
    }

    public async Task<MlJobStatus> GetJobAsync(string jobId, CancellationToken ct)
    {
        using var response = await http.GetAsync($"jobs/{jobId}", ct);
        if (response.StatusCode == HttpStatusCode.NotFound)
            throw new MlJobNotFoundException(jobId);
        response.EnsureSuccessStatusCode();
        return await response.Content.ReadFromJsonAsync<MlJobStatus>(ct)
               ?? throw new InvalidOperationException("ML service returned an empty job status");
    }

    public async Task<string> GetResultJsonAsync(string jobId, CancellationToken ct)
    {
        using var response = await http.GetAsync($"jobs/{jobId}/result", ct);
        response.EnsureSuccessStatusCode();
        return await response.Content.ReadAsStringAsync(ct);
    }

    /// <summary>Deletes the job's files on the ML service. A job that is already gone counts as deleted.</summary>
    public async Task DeleteJobAsync(string jobId, CancellationToken ct)
    {
        using var response = await http.DeleteAsync($"jobs/{jobId}", ct);
        if (response.StatusCode != HttpStatusCode.NotFound)
            response.EnsureSuccessStatusCode();
    }

    public async Task DownloadVideoAsync(string jobId, string destinationPath, CancellationToken ct)
    {
        using var response = await http.GetAsync($"jobs/{jobId}/video", HttpCompletionOption.ResponseHeadersRead, ct);
        response.EnsureSuccessStatusCode();
        var tmpPath = destinationPath + ".part";
        await using (var target = File.Create(tmpPath))
        {
            await response.Content.CopyToAsync(target, ct);
        }
        File.Move(tmpPath, destinationPath, overwrite: true);
    }
}
