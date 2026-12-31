// Medição de desempenho (tempos de quadro, contadores do Profiler, aparelho): só assinaturas. Ver a nota no começo de Nucleo.cs.
using System;
using UnityEngine.Rendering;

namespace UnityEngine
{
    /// Tempos em ms. Os da CPU já vêm sem a espera; zero na GPU quer dizer "não informado".
    public struct FrameTiming { public double cpuFrameTime, cpuMainThreadFrameTime, cpuMainThreadPresentWaitTime, cpuRenderThreadFrameTime, gpuFrameTime; }

    public static class FrameTimingManager
    {
        public static void CaptureFrameTimings() => throw So.Assinatura;
        public static uint GetLatestTimings(uint numFrames, FrameTiming[] timings) => throw So.Assinatura;
        public static bool IsFeatureEnabled() => throw So.Assinatura;
    }

    public static class SystemInfo
    {
        public static string deviceModel => throw So.Assinatura;
        public static DeviceType deviceType => throw So.Assinatura;
        public static float batteryLevel => throw So.Assinatura;
        public static GraphicsDeviceType graphicsDeviceType => throw So.Assinatura;
    }

    public class Display
    {
        public static Display main => throw So.Assinatura;
        public int renderingWidth => throw So.Assinatura;
        public int renderingHeight => throw So.Assinatura;
        public void SetRenderingResolution(int w, int h) => throw So.Assinatura; // só Android e iOS
    }
}

namespace UnityEngine.Rendering
{
    public enum GraphicsDeviceType { OpenGLES3 = 11, Metal = 16, Vulkan = 21 }
}

namespace Unity.Profiling
{
    [Flags] public enum ProfilerRecorderOptions { WrapAroundWhenCapacityReached = 8, SumAllSamplesInFrame = 16, Default = 24 }

    public struct ProfilerCategory
    {
        public static ProfilerCategory Memory => throw UnityEngine.So.Assinatura;
        public static ProfilerCategory Render => throw UnityEngine.So.Assinatura;
    }

    public struct ProfilerRecorder : IDisposable
    {
        public static ProfilerRecorder StartNew(ProfilerCategory category, string statName, int capacity = 1, ProfilerRecorderOptions options = ProfilerRecorderOptions.Default) => throw UnityEngine.So.Assinatura;
        public bool Valid => throw UnityEngine.So.Assinatura;
        public long LastValue => throw UnityEngine.So.Assinatura;
        public void Dispose() => throw UnityEngine.So.Assinatura;
    }
}
