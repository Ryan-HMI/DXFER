using System.Reflection;
using DXFER.Blazor.Components;
using DXFER.Core.Operations;
using FluentAssertions;
using Microsoft.JSInterop;

namespace DXFER.Core.Tests.Components;

public sealed class CanvasDisplayUpdateTests
{
    [Fact]
    public async Task ParentRendersOnlySendChangedDisplaySettings()
    {
        var canvas = new Probe();
        var bridge = new Bridge();
        typeof(DrawingCanvas).GetField("_canvasInstance", BindingFlags.NonPublic | BindingFlags.Instance)!.SetValue(canvas, bridge);
        await canvas.RefreshAsync();
        string[] options = ["setOriginAxesVisible", "setShowAllConstraints", "setGrainDirection",
            "setConstructionMode", "setAutomaticSnapConstraints", "setInvertWheelZoom"];
        bridge.Calls.Should().Contain(options);
        bridge.Calls.Clear();

        await canvas.RefreshAsync();
        bridge.Calls.Should().BeEmpty("unchanged settings must not redraw geometry on hover or selection");
        await canvas.ChangeOptionsAsync();
        bridge.Calls.Should().BeEquivalentTo(options);
        bridge.Calls.Clear();

        await canvas.ChangeAngleAsync();
        bridge.Calls.Should().Equal("setGrainDirection");
        bridge.Calls.Clear();
        await canvas.RefreshAsync();
        bridge.Calls.Should().BeEmpty();
    }

    private sealed class Probe : DrawingCanvas
    {
        public Task RefreshAsync() => OnParametersSetAsync();

        public Task ChangeOptionsAsync()
        {
            ShowOriginAxes = ShowAllConstraints = ConstructionMode = InvertWheelZoom = true;
            AutomaticSnapConstraints = false;
            GrainDirection = GrainDirection.GlobalX;
            return RefreshAsync();
        }

        public Task ChangeAngleAsync()
        {
            GrainAngleDegrees = 15;
            return RefreshAsync();
        }
    }

    private sealed class Bridge : IJSObjectReference
    {
        public List<string> Calls { get; } = [];
        public ValueTask<T> InvokeAsync<T>(string identifier, object?[]? args) => InvokeAsync<T>(identifier, default, args);
        public ValueTask<T> InvokeAsync<T>(string identifier, CancellationToken cancellationToken, object?[]? args)
        {
            Calls.Add(identifier);
            return ValueTask.FromResult(default(T)!);
        }
        public ValueTask DisposeAsync() => ValueTask.CompletedTask;
    }
}
