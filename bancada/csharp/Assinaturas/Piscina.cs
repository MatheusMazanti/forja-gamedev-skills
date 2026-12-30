// Piscina de objetos, partículas e trilha: só assinaturas. Ver a nota no começo de Nucleo.cs.
using System;

namespace UnityEngine.Pool
{
    public interface IObjectPool<T> where T : class { int CountInactive { get; } T Get(); void Release(T element); void Clear(); }

    public class ObjectPool<T> : IDisposable, IObjectPool<T> where T : class
    {
        public ObjectPool(Func<T> createFunc, Action<T> actionOnGet = null, Action<T> actionOnRelease = null, Action<T> actionOnDestroy = null, bool collectionCheck = true, int defaultCapacity = 10, int maxSize = 10000) { }
        public int CountAll => throw So.Assinatura;
        public int CountActive => throw So.Assinatura;
        public int CountInactive => throw So.Assinatura;
        public T Get() => throw So.Assinatura;
        public void Release(T element) => throw So.Assinatura;
        public void Clear() => throw So.Assinatura;
        public void Dispose() => throw So.Assinatura;
    }
}

namespace UnityEngine
{
    public enum ParticleSystemStopAction { None, Disable, Destroy, Callback }
    public enum ParticleSystemStopBehavior { StopEmittingAndClear, StopEmitting }

    public class Renderer : Component { public bool enabled { get => throw So.Assinatura; set => throw So.Assinatura; } public bool isVisible => throw So.Assinatura; }

    public sealed class TrailRenderer : Renderer
    {
        public bool emitting { get => throw So.Assinatura; set => throw So.Assinatura; }
        public bool autodestruct { get => throw So.Assinatura; set => throw So.Assinatura; }
        public float time { get => throw So.Assinatura; set => throw So.Assinatura; }
        public void Clear() => throw So.Assinatura;
    }

    public sealed class ParticleSystem : Component
    {
        public MainModule main => throw So.Assinatura;
        public bool isPlaying => throw So.Assinatura;
        public void Play(bool withChildren) => throw So.Assinatura;
        public void Play() => throw So.Assinatura;
        public void Stop(bool withChildren, ParticleSystemStopBehavior stopBehavior) => throw So.Assinatura;
        public void Stop() => throw So.Assinatura;
        public void Clear(bool withChildren) => throw So.Assinatura;
        public void Clear() => throw So.Assinatura;
        public bool IsAlive(bool withChildren) => throw So.Assinatura;

        public struct MainModule
        {
            public float duration { get => throw So.Assinatura; set => throw So.Assinatura; }
            public bool loop { get => throw So.Assinatura; set => throw So.Assinatura; }
            public bool playOnAwake { get => throw So.Assinatura; set => throw So.Assinatura; }
            public ParticleSystemStopAction stopAction { get => throw So.Assinatura; set => throw So.Assinatura; }
        }
    }
}
