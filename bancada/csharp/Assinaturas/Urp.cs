// URP e Volume: só assinaturas. Ver a nota no começo de Nucleo.cs. Pacotes com.unity.render-pipelines.core e .universal, 17.0 a 17.7.
// Na Unity 7 (7000.0), distância e cascatas da sombra saem do URP Asset e vão para o override ShadowsVolumeOverride.
using System;
using System.Collections.Generic;

namespace UnityEngine.Rendering
{
    public abstract class VolumeParameter { public virtual bool overrideState { get => throw So.Assinatura; set => throw So.Assinatura; } }
    public class VolumeParameter<T> : VolumeParameter
    {
        public virtual T value { get => throw So.Assinatura; set => throw So.Assinatura; }
        public void Override(T x) => throw So.Assinatura;
    }
    public class FloatParameter : VolumeParameter<float> { }
    public class ClampedFloatParameter : FloatParameter { }

    public class VolumeComponent : ScriptableObject { public bool active; }

    public sealed class VolumeProfile : ScriptableObject
    {
        public T Add<T>(bool overrides = false) where T : VolumeComponent => throw So.Assinatura;
        public bool TryGet<T>(out T component) where T : VolumeComponent => throw So.Assinatura;
    }

    public class Volume : MonoBehaviour
    {
        public VolumeProfile sharedProfile;
        public float priority, weight, blendDistance;
        public bool isGlobal { get => throw So.Assinatura; set => throw So.Assinatura; }
        public VolumeProfile profile { get => throw So.Assinatura; set => throw So.Assinatura; }
    }

    public abstract class RenderPipelineAsset : ScriptableObject { }
}

namespace UnityEngine.Rendering.Universal
{
    public enum SoftShadowQuality { UsePipelineSettings, Low, Medium, High }
    public enum TonemappingMode { None, Neutral, ACES }

    public sealed class UniversalRenderPipeline { public static UniversalRenderPipelineAsset asset => throw So.Assinatura; }

    public class UniversalRenderPipelineAsset : RenderPipelineAsset
    {
        public bool supportsHDR { get => throw So.Assinatura; set => throw So.Assinatura; }
        public bool supportsMainLightShadows => throw So.Assinatura;
        public bool supportsAdditionalLightShadows => throw So.Assinatura;
        public bool supportsSoftShadows => throw So.Assinatura;
        public int mainLightShadowmapResolution { get => throw So.Assinatura; set => throw So.Assinatura; }
        public float shadowDistance { get => throw So.Assinatura; set => throw So.Assinatura; }
        public int shadowCascadeCount { get => throw So.Assinatura; set => throw So.Assinatura; }
        public float cascade2Split { get => throw So.Assinatura; set => throw So.Assinatura; }
        public Vector2 cascade3Split { get => throw So.Assinatura; set => throw So.Assinatura; }
        public Vector3 cascade4Split { get => throw So.Assinatura; set => throw So.Assinatura; }
        public float cascadeBorder { get => throw So.Assinatura; set => throw So.Assinatura; }
        public float shadowDepthBias { get => throw So.Assinatura; set => throw So.Assinatura; }
        public float shadowNormalBias { get => throw So.Assinatura; set => throw So.Assinatura; }
    }

    public class UniversalAdditionalLightData : MonoBehaviour
    {
        public bool usePipelineSettings { get => throw So.Assinatura; set => throw So.Assinatura; }
        public SoftShadowQuality softShadowQuality { get => throw So.Assinatura; set => throw So.Assinatura; }
    }
    public static class LightExtensions { public static UniversalAdditionalLightData GetUniversalAdditionalLightData(this Light light) => throw So.Assinatura; }

    public class UniversalAdditionalCameraData : MonoBehaviour
    {
        public bool renderPostProcessing { get => throw So.Assinatura; set => throw So.Assinatura; }
        public bool renderShadows { get => throw So.Assinatura; set => throw So.Assinatura; }
    }
    public static class CameraExtensions { public static UniversalAdditionalCameraData GetUniversalAdditionalCameraData(this Camera camera) => throw So.Assinatura; }

    public sealed class TonemappingModeParameter : VolumeParameter<TonemappingMode> { }
    public sealed class Tonemapping : VolumeComponent { public TonemappingModeParameter mode; }
    public sealed class ColorAdjustments : VolumeComponent { public FloatParameter postExposure; public ClampedFloatParameter contrast, saturation; }
}
