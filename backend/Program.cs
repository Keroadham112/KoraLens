using System.Text.Json;
using System.Text.Json.Serialization;
using FootballAnalyzer.Api.Data;
using FootballAnalyzer.Api.Hubs;
using FootballAnalyzer.Api.Options;
using FootballAnalyzer.Api.Services;
using Microsoft.AspNetCore.Http.Features;
using Microsoft.EntityFrameworkCore;

var builder = WebApplication.CreateBuilder(args);

const string FrontendCors = "Frontend";

builder.Services.Configure<MlServiceOptions>(builder.Configuration.GetSection(MlServiceOptions.Section));
builder.Services.Configure<StorageOptions>(builder.Configuration.GetSection(StorageOptions.Section));
var storageOptions = builder.Configuration.GetSection(StorageOptions.Section).Get<StorageOptions>() ?? new();
var mlOptions = builder.Configuration.GetSection(MlServiceOptions.Section).Get<MlServiceOptions>() ?? new();

// C: is nearly full: buffer large multipart uploads under our storage folder (on D:) instead of %TEMP%.
// ASP.NET reads ASPNETCORE_TEMP lazily on the first buffered request body.
var tempDir = Path.GetFullPath(Path.Combine(builder.Environment.ContentRootPath, storageOptions.RootPath, "tmp"));
Directory.CreateDirectory(tempDir);
Environment.SetEnvironmentVariable("ASPNETCORE_TEMP", tempDir);

builder.WebHost.ConfigureKestrel(k => k.Limits.MaxRequestBodySize = storageOptions.MaxUploadBytes);
builder.Services.Configure<FormOptions>(o => o.MultipartBodyLengthLimit = storageOptions.MaxUploadBytes);

// Swap UseSqlite for UseSqlServer here when moving to SQL Server; the DbContext has no provider specifics.
builder.Services.AddDbContext<AppDbContext>(o =>
    o.UseSqlite(builder.Configuration.GetConnectionString("Default")));

builder.Services.AddSingleton<VideoStorage>();
builder.Services.AddScoped<IMatchService, MatchService>();
builder.Services.AddHttpClient<MlServiceClient>(c =>
{
    c.BaseAddress = new Uri(mlOptions.BaseUrl.TrimEnd('/') + "/");
    c.Timeout = TimeSpan.FromMinutes(mlOptions.UploadTimeoutMinutes);
});
builder.Services.AddHostedService<MatchProgressWorker>();

var enumConverter = new JsonStringEnumConverter(JsonNamingPolicy.CamelCase);
builder.Services.AddControllers()
    .AddJsonOptions(o => o.JsonSerializerOptions.Converters.Add(enumConverter));
builder.Services.AddSignalR()
    .AddJsonProtocol(o => o.PayloadSerializerOptions.Converters.Add(enumConverter));

builder.Services.AddCors(o => o.AddPolicy(FrontendCors, p => p
    .WithOrigins(builder.Configuration.GetSection("Cors:Origins").Get<string[]>() ?? ["http://localhost:5173"])
    .AllowAnyHeader()
    .AllowAnyMethod()
    .AllowCredentials()));

builder.Services.AddOpenApi();

var app = builder.Build();

using (var scope = app.Services.CreateScope())
{
    scope.ServiceProvider.GetRequiredService<AppDbContext>().Database.Migrate();
}

if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
}
else
{
    app.UseHttpsRedirection();
}

app.UseCors(FrontendCors);
app.UseAuthorization();

app.MapControllers();
app.MapHub<MatchesHub>("/hubs/matches");

app.Run();
