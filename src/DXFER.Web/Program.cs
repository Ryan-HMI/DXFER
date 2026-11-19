using System.Globalization;
using System.Reflection;
using System.Security.Cryptography;
using System.Text;
using DXFER.CadIO;
using DXFER.Blazor.Components;
using DXFER.Core.Documents;
using DXFER.Core.Operations;
using DXFER.Core.Sync;
using DXFER.Web.Components;
using Microsoft.AspNetCore.Http.Features;

var builder = WebApplication.CreateBuilder(args);
builder.WebHost.UseStaticWebAssets();

// Add services to the container.
builder.Services.AddRazorComponents()
    .AddInteractiveServerComponents(options =>
    {
        options.DetailedErrors = builder.Environment.IsDevelopment();
    });
builder.Services.AddScoped<WorkbenchMenuCommandService>();
builder.Services.AddScoped<ToolHotkeyService>();
builder.Services.AddScoped<HttpClient>();
builder.Services.AddHttpClient<SyncCallbackClient>();

var app = builder.Build();

// Configure the HTTP request pipeline.
if (!app.Environment.IsDevelopment())
{
    app.UseExceptionHandler("/Error", createScopeForErrors: true);
    // The default HSTS value is 30 days. You may want to change this for production scenarios, see https://aka.ms/aspnetcore-hsts.
    app.UseHsts();
}

app.UseHttpsRedirection();

app.UseStaticFiles();
app.UseAntiforgery();

app.MapRazorComponents<App>()
    .AddInteractiveServerRenderMode();

app.MapGet("/api/dxfer/capabilities", () => Results.Json(new
{
    contractVersion = 1,
    buildVersion = typeof(Program).Assembly.GetCustomAttribute<AssemblyInformationalVersionAttribute>()?.InformationalVersion,
    launchParameters = new[]
    {
        "syncBaseUrl",
        "artifactId",
        "jobId",
        "editToken",
        "inputPath",
        "downloadUrl",
        "returnUrl",
        "jobFolder",
        "saveToSync"
    },
    callbackPath = "/api/dxfer/edit-callback",
    normalizeEndpoint = "/api/dxfer/normalize",
    syncImportEndpoint = "/api/dxfer/normalize",
    syncExportCallbackPath = "/api/dxfer/edit-callback",
    manualFileControls = new[]
    {
        "Open local DXF/DWG",
        "Download DXF"
    },
    grainDirections = Enum.GetNames<GrainDirectionOption>(),
    sourceOfTruth = "Sync validates token and artifact ownership, stores artifacts, updates metadata, and marks geometry clean."
}));

app.MapPost("/api/dxfer/normalize", async (HttpRequest request) =>
{
    if (!request.HasFormContentType)
    {
        return Results.BadRequest(new { error = "Expected multipart form data with a DXF file field named 'dxf' or 'file'." });
    }

    if (request.ContentLength > DxfInputReader.MaxRequestBytes)
        return Results.Json(new { error = DxfInputReader.TooLargeMessage }, statusCode: StatusCodes.Status413PayloadTooLarge);
    var requestSize = request.HttpContext.Features.Get<IHttpMaxRequestBodySizeFeature>();
    if (requestSize is { IsReadOnly: false }) requestSize.MaxRequestBodySize = DxfInputReader.MaxRequestBytes;
    IFormCollection form;
    try
    {
        form = await request.ReadFormAsync(request.HttpContext.RequestAborted);
    }
    catch (BadHttpRequestException ex) when (ex.StatusCode == StatusCodes.Status413PayloadTooLarge)
    {
        return Results.Json(new { error = DxfInputReader.TooLargeMessage }, statusCode: StatusCodes.Status413PayloadTooLarge);
    }
    catch (Exception ex) when (ex is InvalidDataException or IOException)
    {
        return Results.BadRequest(new { error = "DXF upload could not be read. Original file unchanged." });
    }
    var file = form.Files.GetFile("dxf") ?? form.Files.GetFile("file");
    if (file is null)
    {
        return Results.BadRequest(new { error = "Missing DXF file field named 'dxf' or 'file'." });
    }

    if (file.Length > DxfInputReader.MaxFileBytes)
    {
        return Results.Json(new { error = DxfInputReader.TooLargeMessage }, statusCode: StatusCodes.Status413PayloadTooLarge);
    }

    await using var stream = file.OpenReadStream();
    string sourceText;
    try
    {
        sourceText = await DxfInputReader.ReadAsync(stream, request.HttpContext.RequestAborted);
    }
    catch (DxfInputTooLargeException)
    {
        return Results.Json(new { error = DxfInputReader.TooLargeMessage }, statusCode: StatusCodes.Status413PayloadTooLarge);
    }
    ProductionPreparedDxf prepared;
    try
    {
        prepared = ProductionDxfPreparation.Prepare(sourceText, request.HttpContext.RequestAborted);
    }
    catch (ProductionDxfPreparationException ex)
    {
        return Results.BadRequest(new { error = ex.Message });
    }
    var sourceDocument = WithApiMetadata(prepared.Document, file.FileName, sourceText);
    if (sourceDocument.Entities.Count == 0)
    {
        return Results.BadRequest(new { error = "No supported DXF entities were found." });
    }

    var normalization = DrawingNormalizationService.AutoNormalize(sourceDocument);
    var normalizedFileName = GetNormalizedDxfFileName(file.FileName);
    var normalizedDocument = WithNormalizedFileName(normalization.NormalizedDocument, normalizedFileName);
    var normalizedDxf = DxfDocumentWriter.Write(normalizedDocument);
    var bounds = normalizedDocument.GetBounds();
    var cutLength = CutPathLengthService.Calculate(normalizedDocument);
    var contours = ClosedContourService.Calculate(normalizedDocument);

    return Results.Json(new
    {
        normalizedDxfFileName = normalizedFileName,
        normalizedDxf,
        productionCleanup = prepared.Cleanup,
        boundingWidth = bounds.Width,
        boundingHeight = bounds.Height,
        cutLengthInches = cutLength.CutLengthInches,
        cutLengthReviewReason = cutLength.CutLengthReviewReason,
        units = normalizedDocument.Metadata.Units.ToString(),
        closedContourCount = contours.ClosedContourCount,
        contourReviewReason = contours.ContourReviewReason,
        rotationDegrees = normalization.RotationDegrees,
        originShiftX = normalization.OriginShiftX,
        originShiftY = normalization.OriginShiftY,
        grainDirection = GrainDirectionOption.None.ToString(),
        manualOverride = false,
        warnings = normalizedDocument.Metadata.Warnings.Select(warning => new
        {
            warning.Code,
            severity = warning.Severity.ToString(),
            warning.Message
        }),
        unsupportedEntityCounts = normalizedDocument.Metadata.UnsupportedEntityCounts
    });
});

app.Run();

static DrawingDocument WithApiMetadata(DrawingDocument document, string fileName, string sourceText)
{
    var metadata = document.Metadata with
    {
        SourceFileName = fileName,
        SourceSha256 = ComputeSha256(sourceText),
        TrustedSource = true
    };

    return new DrawingDocument(
        document.Entities,
        document.Dimensions,
        document.Constraints,
        metadata);
}

static DrawingDocument WithNormalizedFileName(DrawingDocument document, string normalizedFileName)
{
    var metadata = document.Metadata with
    {
        NormalizedFileName = normalizedFileName
    };

    return new DrawingDocument(
        document.Entities,
        document.Dimensions,
        document.Constraints,
        metadata);
}

static string GetNormalizedDxfFileName(string fileName)
{
    var stem = Path.GetFileNameWithoutExtension(fileName);
    if (string.IsNullOrWhiteSpace(stem))
    {
        stem = "normalized";
    }

    return $"{stem}.normalized.dxf";
}

static string ComputeSha256(string content)
{
    using var sha256 = SHA256.Create();
    var hash = sha256.ComputeHash(Encoding.UTF8.GetBytes(content));
    return string.Concat(hash.Select(part => part.ToString("x2", CultureInfo.InvariantCulture)));
}
