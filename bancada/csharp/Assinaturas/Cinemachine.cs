// Pacote com.unity.cinemachine 3.1: só assinaturas. Ver a nota no começo de Nucleo.cs.
using System;
using Unity.Cinemachine.TargetTracking;
using UnityEngine;

namespace Unity.Cinemachine
{
    public class CinemachineImpulseManager
    {
        public static CinemachineImpulseManager Instance => throw So.Assinatura;
        public bool IgnoreTimeScale;
        public void Clear() => throw So.Assinatura;
    }

    public class CinemachineImpulseSource : MonoBehaviour
    {
        public Vector3 DefaultVelocity;
        public void GenerateImpulse() => throw So.Assinatura;
        public void GenerateImpulseWithForce(float force) => throw So.Assinatura;
        public void GenerateImpulseWithVelocity(Vector3 velocity) => throw So.Assinatura;
        public void GenerateImpulseAtPositionWithVelocity(Vector3 position, Vector3 velocity) => throw So.Assinatura;
    }

    [Serializable] public struct PrioritySettings
    {
        public bool Enabled;
        public int Value { get => throw So.Assinatura; set => throw So.Assinatura; }
        public static implicit operator int(PrioritySettings p) => throw So.Assinatura;
        public static implicit operator PrioritySettings(int p) => throw So.Assinatura;
    }

    [Flags] public enum OutputChannels { Default = 1, Channel01 = 2, Channel02 = 4 }

    [Serializable] public struct LensSettings
    {
        public float FieldOfView, OrthographicSize, NearClipPlane, FarClipPlane, Dutch;
        public static LensSettings Default => throw So.Assinatura;
    }

    public abstract class CinemachineVirtualCameraBase : MonoBehaviour
    {
        public PrioritySettings Priority;
        public OutputChannels OutputChannel;
        public abstract Transform Follow { get; set; }
        public abstract Transform LookAt { get; set; }
        public bool IsLive => throw So.Assinatura;
        public virtual bool PreviousStateIsValid { get => throw So.Assinatura; set => throw So.Assinatura; }
        public void Prioritize() => throw So.Assinatura;
        public virtual void OnTargetObjectWarped(Transform target, Vector3 positionDelta) => throw So.Assinatura;
    }

    public sealed class CinemachineCamera : CinemachineVirtualCameraBase
    {
        public LensSettings Lens;
        public override Transform Follow { get => throw So.Assinatura; set => throw So.Assinatura; }
        public override Transform LookAt { get => throw So.Assinatura; set => throw So.Assinatura; }
    }

    public static class CinemachineCore { public static void OnTargetObjectWarped(Transform target, Vector3 positionDelta) => throw So.Assinatura; }

    [Serializable] public struct CinemachineBlendDefinition
    {
        public enum Styles { Cut, EaseInOut, EaseIn, EaseOut, HardIn, HardOut, Linear, Custom }
        public Styles Style;
        public float Time;
        public CinemachineBlendDefinition(Styles style, float time) { Style = style; Time = time; }
    }

    public class CinemachineBrain : MonoBehaviour
    {
        public enum UpdateMethods { FixedUpdate, LateUpdate, SmartUpdate, ManualUpdate }
        public UpdateMethods UpdateMethod;
        public CinemachineBlendDefinition DefaultBlend;
        public OutputChannels ChannelMask;
        public bool IgnoreTimeScale;
        public bool IsBlending => throw So.Assinatura;
    }

    public abstract class CinemachineComponentBase : MonoBehaviour { }
    public abstract class CinemachineExtension : MonoBehaviour { }

    [Serializable] public struct LookaheadSettings { public bool Enabled; public float Time, Smoothing; public bool IgnoreY; }

    [Serializable] public struct ScreenComposerSettings
    {
        [Serializable] public struct DeadZoneSettings { public bool Enabled; public Vector2 Size; }
        public Vector2 ScreenPosition;
        public DeadZoneSettings DeadZone;
    }

    public class CinemachineFollow : CinemachineComponentBase { public TrackerSettings TrackerSettings; public Vector3 FollowOffset; }

    [Serializable] public struct InputAxis { public float Value, Center; public Vector2 Range; public bool Wrap; public float ClampValue(float v) => throw So.Assinatura; }

    public class CinemachineOrbitalFollow : CinemachineComponentBase
    {
        public Vector3 TargetOffset;
        public TrackerSettings TrackerSettings;
        public float Radius;
        public InputAxis HorizontalAxis, VerticalAxis, RadialAxis;
    }

    public class CinemachineRotationComposer : CinemachineComponentBase { public ScreenComposerSettings Composition; public Vector3 TargetOffset; public Vector2 Damping; public LookaheadSettings Lookahead; }
    public class CinemachinePositionComposer : CinemachineComponentBase { public float CameraDistance; public ScreenComposerSettings Composition; public Vector3 TargetOffset, Damping; public LookaheadSettings Lookahead; }
    public class CinemachineConfiner2D : CinemachineExtension { public Collider2D BoundingShape2D; public float Damping; public void InvalidateBoundingShapeCache() => throw So.Assinatura; }

    public class CinemachineDeoccluder : CinemachineExtension
    {
        [Serializable] public struct ObstacleAvoidance
        {
            [Serializable] public struct FollowTargetSettings { public bool Enabled; public float YOffset; }
            public enum ResolutionStrategy { PullCameraForward, PreserveCameraHeight, PreserveCameraDistance }
            public bool Enabled;
            public float DistanceLimit, MinimumOcclusionTime, CameraRadius;
            public FollowTargetSettings UseFollowTarget;
            public ResolutionStrategy Strategy;
            public int MaximumEffort;
            public float SmoothingTime, Damping, DampingWhenOccluded;
        }
        public LayerMask CollideAgainst, TransparentLayers;
        public string IgnoreTag;
        public float MinimumDistanceFromTarget;
        public ObstacleAvoidance AvoidObstacles;
    }
}

namespace Unity.Cinemachine.TargetTracking
{
    public enum BindingMode { LockToTargetOnAssign, LockToTargetWithWorldUp, LockToTargetNoRoll, LockToTarget, WorldSpace, LazyFollow }
    public enum AngularDampingMode { Euler, Quaternion }
    [Serializable] public struct TrackerSettings
    {
        public BindingMode BindingMode;
        public Vector3 PositionDamping, RotationDamping;
        public AngularDampingMode AngularDampingMode;
        public float QuaternionDamping;
        public static TrackerSettings Default => throw So.Assinatura;
    }
}
