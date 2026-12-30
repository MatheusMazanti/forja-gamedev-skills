// Áudio: só assinaturas. Ver a nota no começo de Nucleo.cs.
using System;

namespace UnityEngine
{
    public enum AudioDataLoadState { Unloaded, Loading, Loaded, Failed }

    public sealed class AudioClip : Audio.AudioResource
    {
        public float length => throw So.Assinatura;
        public int samples => throw So.Assinatura;
        public int channels => throw So.Assinatura;
        public int frequency => throw So.Assinatura;
        public AudioDataLoadState loadState => throw So.Assinatura;
        public bool LoadAudioData() => throw So.Assinatura;
        public bool UnloadAudioData() => throw So.Assinatura;
    }

    public static class AudioSettings
    {
        public static double dspTime => throw So.Assinatura;
        public static int outputSampleRate { get => throw So.Assinatura; set => throw So.Assinatura; }
    }

    public sealed class AudioListener : Behaviour
    {
        public static bool pause { get => throw So.Assinatura; set => throw So.Assinatura; }
        public static float volume { get => throw So.Assinatura; set => throw So.Assinatura; }
    }

    public sealed class AudioSource : Behaviour
    {
        public AudioClip clip { get => throw So.Assinatura; set => throw So.Assinatura; }
        public float volume { get => throw So.Assinatura; set => throw So.Assinatura; }
        public float pitch { get => throw So.Assinatura; set => throw So.Assinatura; }
        public bool loop { get => throw So.Assinatura; set => throw So.Assinatura; }
        public bool playOnAwake { get => throw So.Assinatura; set => throw So.Assinatura; }
        public int priority { get => throw So.Assinatura; set => throw So.Assinatura; }
        public float spatialBlend { get => throw So.Assinatura; set => throw So.Assinatura; }
        public float minDistance { get => throw So.Assinatura; set => throw So.Assinatura; }
        public float maxDistance { get => throw So.Assinatura; set => throw So.Assinatura; }
        public bool isPlaying => throw So.Assinatura;
        public float time { get => throw So.Assinatura; set => throw So.Assinatura; }
        public int timeSamples { get => throw So.Assinatura; set => throw So.Assinatura; }
        public bool ignoreListenerPause { get => throw So.Assinatura; set => throw So.Assinatura; }
        public Audio.AudioMixerGroup outputAudioMixerGroup { get => throw So.Assinatura; set => throw So.Assinatura; }
        public void Play() => throw So.Assinatura;
        public void Stop() => throw So.Assinatura;
        public void Pause() => throw So.Assinatura;
        public void UnPause() => throw So.Assinatura;
        public void PlayOneShot(AudioClip clip, float volumeScale = 1f) => throw So.Assinatura;
        public void PlayScheduled(double time) => throw So.Assinatura;
        public void SetScheduledEndTime(double time) => throw So.Assinatura;
        public static void PlayClipAtPoint(AudioClip clip, Vector3 position, float volume = 1f) => throw So.Assinatura;
    }
}

namespace UnityEngine.Audio
{
    public enum AudioMixerUpdateMode { Normal, UnscaledTime }

    public abstract class AudioResource : Object { }
    public class AudioMixerGroup : Object { public AudioMixer audioMixer => throw So.Assinatura; }
    public class AudioMixerSnapshot : Object { public void TransitionTo(float timeToReach) => throw So.Assinatura; }

    public class AudioMixer : Object
    {
        public AudioMixerUpdateMode updateMode { get => throw So.Assinatura; set => throw So.Assinatura; }
        public bool SetFloat(string name, float value) => throw So.Assinatura;
        public bool GetFloat(string name, out float value) => throw So.Assinatura;
        public bool ClearFloat(string name) => throw So.Assinatura;
        public AudioMixerSnapshot FindSnapshot(string name) => throw So.Assinatura;
        public void TransitionToSnapshots(AudioMixerSnapshot[] snapshots, float[] weights, float timeToReach) => throw So.Assinatura;
    }
}
