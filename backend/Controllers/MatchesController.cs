using FootballAnalyzer.Api.Dtos;
using FootballAnalyzer.Api.Services;
using Microsoft.AspNetCore.Mvc;

namespace FootballAnalyzer.Api.Controllers;

[ApiController]
[Route("api/matches")]
public class MatchesController(IMatchService matches) : ControllerBase
{
    public class UploadMatchRequest
    {
        public IFormFile Video { get; set; } = null!;
        public string? Title { get; set; }
    }

    [HttpPost]
    [RequestSizeLimit(long.MaxValue)] // real limit: Storage:MaxUploadBytes (Kestrel + form options)
    [RequestFormLimits(MultipartBodyLengthLimit = long.MaxValue)]
    [ProducesResponseType<MatchDetailDto>(StatusCodes.Status201Created)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    public async Task<ActionResult<MatchDetailDto>> Upload([FromForm] UploadMatchRequest request, CancellationToken ct)
    {
        try
        {
            var match = await matches.CreateAsync(request.Video, request.Title, ct);
            return CreatedAtAction(nameof(Get), new { id = match.Id }, match);
        }
        catch (InvalidMatchRequestException ex)
        {
            return ValidationProblem(new ValidationProblemDetails(
                new Dictionary<string, string[]> { [nameof(request.Video)] = [ex.Message] }));
        }
    }

    [HttpGet]
    public async Task<IReadOnlyList<MatchSummaryDto>> List(CancellationToken ct) => await matches.ListAsync(ct);

    [HttpGet("{id:int}")]
    [ProducesResponseType<MatchDetailDto>(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<MatchDetailDto>> Get(int id, CancellationToken ct)
    {
        var match = await matches.GetAsync(id, ct);
        return match is null ? NotFound() : match;
    }

    /// <summary>Rename the match and/or its teams (Arabic or English).</summary>
    [HttpPatch("{id:int}")]
    [ProducesResponseType<MatchDetailDto>(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<MatchDetailDto>> Update(int id, UpdateMatchRequest request, CancellationToken ct)
    {
        try
        {
            var match = await matches.UpdateAsync(id, request, ct);
            return match is null ? NotFound() : match;
        }
        catch (InvalidMatchRequestException ex)
        {
            return ValidationProblem(new ValidationProblemDetails(
                new Dictionary<string, string[]> { [nameof(request.Title)] = [ex.Message] }));
        }
    }

    /// <summary>Deletes the match and its video files.</summary>
    [HttpDelete("{id:int}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> Delete(int id, CancellationToken ct) =>
        await matches.DeleteAsync(id, ct) ? NoContent() : NotFound();

    /// <summary>Re-runs analysis for a failed match.</summary>
    [HttpPost("{id:int}/retry")]
    [ProducesResponseType<MatchDetailDto>(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    public async Task<ActionResult<MatchDetailDto>> Retry(int id, CancellationToken ct)
    {
        try
        {
            var match = await matches.RetryAsync(id, ct);
            return match is null ? NotFound() : match;
        }
        catch (MatchConflictException ex)
        {
            return Problem(ex.Message, statusCode: StatusCodes.Status409Conflict);
        }
    }

    /// <summary>Annotated video; supports HTTP range requests for seeking.</summary>
    [HttpGet("{id:int}/video")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status206PartialContent)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> Video(int id, CancellationToken ct)
    {
        var path = await matches.GetAnnotatedVideoPathAsync(id, ct);
        return path is null ? NotFound() : PhysicalFile(path, "video/mp4", enableRangeProcessing: true);
    }
}
