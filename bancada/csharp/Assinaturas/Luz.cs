// Luz, câmera e textura: só assinaturas. Ver a nota no começo de Nucleo.cs.
using System;
using UnityEngine.Rendering;

namespace UnityEngine
{
    public enum LightType { Spot = 0, Directional = 1, Point = 2, Rectangle = 3, Disc = 4 }
    public enum LightShadows { None = 0, Hard = 1, Soft = 2 }
    public enum ColorSpace { Uninitialized = -1, Gamma = 0, Linear = 1 }
    public enum TextureWrapMode { Repeat = 0, Clamp = 1, Mirror = 2, MirrorOnce = 3 }
    public enum TextureFormat { RGBA32 = 4, RGBAHalf = 17, RGBAFloat = 20, BC6H = 24 }
    public enum RenderTextureFormat { ARGB32 = 0, ARGBHalf = 2, Default = 7, DefaultHDR = 9, ARGBFloat = 11 }
    public enum RenderTextureReadWrite { Default = 0, Linear = 1, sRGB = 2 }

    public sealed class Light : Behaviour
    {
        public LightType type { get => throw So.Assinatura; set => throw So.Assinatura; }
        public Color color { get => throw So.Assinatura; set => throw So.Assinatura; }
        public float intensity { get => throw So.Assinatura; set => throw So.Assinatura; }
        public bool useColorTemperature { get => throw So.Assinatura; set => throw So.Assinatura; }
        public LightShadows shadows { get => throw So.Assinatura; set => throw So.Assinatura; }
        public float shadowStrength { get => throw So.Assinatura; set => throw So.Assinatura; }
        public float shadowBias { get => throw So.Assinatura; set => throw So.Assinatura; }
        public float shadowNormalBias { get => throw So.Assinatura; set => throw So.Assinatura; }
    }

    public sealed class Camera : Behaviour
    {
        public static Camera main => throw So.Assinatura;
        public bool allowHDR { get => throw So.Assinatura; set => throw So.Assinatura; }
        public float fieldOfView { get => throw So.Assinatura; set => throw So.Assinatura; }
        public float aspect { get => throw So.Assinatura; set => throw So.Assinatura; }
        public float nearClipPlane { get => throw So.Assinatura; set => throw So.Assinatura; }
        public float farClipPlane { get => throw So.Assinatura; set => throw So.Assinatura; }
        public bool orthographic { get => throw So.Assinatura; set => throw So.Assinatura; }
    }

    public class Texture : Object
    {
        public virtual int width { get => throw So.Assinatura; set => throw So.Assinatura; }
        public virtual int height { get => throw So.Assinatura; set => throw So.Assinatura; }
        public int mipmapCount => throw So.Assinatura;
        public virtual bool isReadable => throw So.Assinatura;
        public TextureWrapMode wrapModeU { get => throw So.Assinatura; set => throw So.Assinatura; }
        public TextureWrapMode wrapModeV { get => throw So.Assinatura; set => throw So.Assinatura; }
    }

    public sealed class Texture2D : Texture
    {
        public Texture2D(int width, int height) { }
        public Texture2D(int width, int height, TextureFormat textureFormat, bool mipChain) { }
        public Texture2D(int width, int height, TextureFormat textureFormat, bool mipChain, bool linear) { }
        public Color[] GetPixels() => throw So.Assinatura;
        public Color[] GetPixels(int miplevel) => throw So.Assinatura;
        public void SetPixels(Color[] colors) => throw So.Assinatura;
        public void SetPixels(Color[] colors, int miplevel) => throw So.Assinatura;
        public void ReadPixels(Rect source, int destX, int destY) => throw So.Assinatura;
        public void Apply() => throw So.Assinatura;
    }

    public class RenderTexture : Texture
    {
        public static RenderTexture active { get => throw So.Assinatura; set => throw So.Assinatura; }
        public static RenderTexture GetTemporary(int width, int height, int depthBuffer, RenderTextureFormat format, RenderTextureReadWrite readWrite) => throw So.Assinatura;
        public static void ReleaseTemporary(RenderTexture temp) => throw So.Assinatura;
    }

    public class Graphics { public static void Blit(Texture source, RenderTexture dest) => throw So.Assinatura; }

    public sealed class Shader : Object { public static Shader Find(string name) => throw So.Assinatura; }

    public class Material : Object
    {
        public Material(Shader shader) { }
        public Shader shader { get => throw So.Assinatura; set => throw So.Assinatura; }
        public Texture mainTexture { get => throw So.Assinatura; set => throw So.Assinatura; }
        public bool HasProperty(string name) => throw So.Assinatura;
        public float GetFloat(string name) => throw So.Assinatura;
        public void SetFloat(string name, float value) => throw So.Assinatura;
    }

    public sealed class RenderSettings : Object
    {
        public static Material skybox { get => throw So.Assinatura; set => throw So.Assinatura; }
        public static Light sun { get => throw So.Assinatura; set => throw So.Assinatura; }
        public static AmbientMode ambientMode { get => throw So.Assinatura; set => throw So.Assinatura; }
        public static float ambientIntensity { get => throw So.Assinatura; set => throw So.Assinatura; }
        public static float reflectionIntensity { get => throw So.Assinatura; set => throw So.Assinatura; }
        public static DefaultReflectionMode defaultReflectionMode { get => throw So.Assinatura; set => throw So.Assinatura; }
    }

    public sealed class DynamicGI { public static void UpdateEnvironment() => throw So.Assinatura; }

    public sealed class QualitySettings : Object
    {
        public static ColorSpace activeColorSpace => throw So.Assinatura;
        public static bool realtimeReflectionProbes { get => throw So.Assinatura; set => throw So.Assinatura; }
    }

    public sealed class ReflectionProbe : Behaviour
    {
        public ReflectionProbeMode mode { get => throw So.Assinatura; set => throw So.Assinatura; }
        public ReflectionProbeRefreshMode refreshMode { get => throw So.Assinatura; set => throw So.Assinatura; }
        public ReflectionProbeTimeSlicingMode timeSlicingMode { get => throw So.Assinatura; set => throw So.Assinatura; }
        public ReflectionProbeClearFlags clearFlags { get => throw So.Assinatura; set => throw So.Assinatura; }
        public int cullingMask { get => throw So.Assinatura; set => throw So.Assinatura; }
        public int resolution { get => throw So.Assinatura; set => throw So.Assinatura; }
        public int importance { get => throw So.Assinatura; set => throw So.Assinatura; }
        public bool hdr { get => throw So.Assinatura; set => throw So.Assinatura; }
        public bool boxProjection { get => throw So.Assinatura; set => throw So.Assinatura; }
        public float blendDistance { get => throw So.Assinatura; set => throw So.Assinatura; }
        public Vector3 size { get => throw So.Assinatura; set => throw So.Assinatura; }
        public int RenderProbe() => throw So.Assinatura;
    }
}

namespace UnityEngine.Rendering
{
    public enum AmbientMode { Skybox = 0, Trilight = 1, Flat = 3, Custom = 4 }
    public enum DefaultReflectionMode { Skybox = 0, Custom = 1 }
    public enum ReflectionProbeMode { Baked = 0, Realtime = 1, Custom = 2 }
    public enum ReflectionProbeRefreshMode { OnAwake = 0, EveryFrame = 1, ViaScripting = 2 }
    public enum ReflectionProbeTimeSlicingMode { AllFacesAtOnce = 0, IndividualFaces = 1, NoTimeSlicing = 2 }
    public enum ReflectionProbeClearFlags { Skybox = 1, SolidColor = 2 }
}

namespace UnityEditor
{
    using UnityEngine;

    public enum TextureImporterShape { Texture2D = 1, TextureCube = 2 }
    public enum TextureImporterNPOTScale { None = 0, ToNearest = 1, ToLarger = 2, ToSmaller = 3 }
    public enum TextureImporterCompression { Uncompressed = 0, Compressed = 1, CompressedHQ = 2, CompressedLQ = 3 }

    public class AssetImporter : Object { }

    public sealed class TextureImporter : AssetImporter
    {
        public TextureImporterShape textureShape { get => throw So.Assinatura; set => throw So.Assinatura; }
        public TextureImporterNPOTScale npotScale { get => throw So.Assinatura; set => throw So.Assinatura; }
        public TextureImporterCompression textureCompression { get => throw So.Assinatura; set => throw So.Assinatura; }
        public int maxTextureSize { get => throw So.Assinatura; set => throw So.Assinatura; }
        public bool mipmapEnabled { get => throw So.Assinatura; set => throw So.Assinatura; }
        public TextureWrapMode wrapModeU { get => throw So.Assinatura; set => throw So.Assinatura; }
        public TextureWrapMode wrapModeV { get => throw So.Assinatura; set => throw So.Assinatura; }
    }

    /// OnPreprocessTexture e OnPostprocessTexture são chamadas pelo nome, como Update: não há método para sobrescrever.
    public class AssetPostprocessor
    {
        public string assetPath { get => throw So.Assinatura; set => throw So.Assinatura; }
        public AssetImporter assetImporter => throw So.Assinatura;
        public virtual uint GetVersion() => throw So.Assinatura;
    }

    public class Undo { public static void RegisterCreatedObjectUndo(Object objectToUndo, string name) => throw So.Assinatura; }
}
