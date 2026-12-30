// trecho: medidor
using System;
using System.Diagnostics;
using Unity.Profiling;
using UnityEngine;

/// Lê um quadro da Unity, sem alocar nada. Funciona em build de desenvolvimento e na final.
public sealed class MedidorDeQuadros : IDisposable
{
    readonly FrameTiming[] tempos = new FrameTiming[1];
    readonly ProfilerRecorder chamadas = ProfilerRecorder.StartNew(ProfilerCategory.Render, "Draw Calls Count");
    readonly ProfilerRecorder setpass = ProfilerRecorder.StartNew(ProfilerCategory.Render, "SetPass Calls Count");
    readonly ProfilerRecorder lixo = ProfilerRecorder.StartNew(ProfilerCategory.Memory, "GC Allocated In Frame"); // só existe em build de desenvolvimento
    readonly ProfilerRecorder memoria = ProfilerRecorder.StartNew(ProfilerCategory.Memory, "System Used Memory");
    long antes;

    /// Uma vez por quadro, no Update. Falso no primeiro: ele só marca a largada.
    public bool Ler(out Quadro q)
    {
        long agora = Stopwatch.GetTimestamp(); // o relógio do aparelho: pausa, câmera lenta e limite de deltaTime não mexem nele
        q = new Quadro { ms = (float)((agora - antes) * 1000.0 / Stopwatch.Frequency), total = -1f, principal = -1f, render = -1f, gpu = -1f, espera = -1f };
        bool inteiro = antes != 0;
        antes = agora;

        FrameTimingManager.CaptureFrameTimings();
        if (FrameTimingManager.GetLatestTimings(1, tempos) > 0) // zero na build final sem Frame Timing Stats, e nos quatro primeiros quadros
        {
            FrameTiming t = tempos[0];
            q.total = Informado(t.cpuFrameTime);
            q.principal = Informado(t.cpuMainThreadFrameTime); // já sem a espera pelo VSync e pela GPU
            q.render = Informado(t.cpuRenderThreadFrameTime);
            q.gpu = Informado(t.gpuFrameTime);
            q.espera = (float)t.cpuMainThreadPresentWaitTime;  // aqui zero é medida: a CPU não esperou
        }
        q.chamadas = Valor(chamadas);
        q.setpass = Valor(setpass);
        q.lixo = Valor(lixo);
        q.memoria = memoria.Valid ? memoria.LastValue / 1048576f : -1f;
        return inteiro;
    }

    /// O próximo quadro não conta: o jogo estava em segundo plano, ou carregando.
    public void Saltar() => antes = 0;

    static float Informado(double ms) => ms > 0 ? (float)ms : -1f; // zero é "não sei", e não "de graça"
    static int Valor(ProfilerRecorder r) => r.Valid ? (int)Math.Min(r.LastValue, int.MaxValue) : -1;

    public void Dispose() { chamadas.Dispose(); setpass.Dispose(); lixo.Dispose(); memoria.Dispose(); }
}
// fim: medidor
