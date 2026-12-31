// XR: só assinaturas. Ver a nota no começo de Nucleo.cs.
// Pacotes com.unity.xr.interaction.toolkit 3.7 e com.unity.xr.core-utils 2.5, e o módulo XR da engine.
using System.Collections.Generic;
using UnityEngine;
using UnityEngine.XR.Interaction.Toolkit.Interactables;
using UnityEngine.XR.Interaction.Toolkit.Interactors;

namespace UnityEngine
{
    public class IntegratedSubsystem { public bool running => throw So.Assinatura; }
    public static class SubsystemManager { public static void GetSubsystems<T>(List<T> subsystems) => throw So.Assinatura; }
}

namespace UnityEngine.XR
{
    public class XRDisplaySubsystem : IntegratedSubsystem { public bool TryGetDisplayRefreshRate(out float displayRefreshRate) => throw So.Assinatura; }
}

namespace Unity.XR.CoreUtils
{
    public class XROrigin : MonoBehaviour
    {
        public GameObject Origin { get => throw So.Assinatura; set => throw So.Assinatura; }
        public GameObject CameraFloorOffsetObject { get => throw So.Assinatura; set => throw So.Assinatura; }
        public float CameraInOriginSpaceHeight => throw So.Assinatura;
    }
}

namespace UnityEngine.XR.Interaction.Toolkit
{
    public static class XRInteractionUpdateOrder { public enum UpdatePhase { Fixed, Dynamic, Late, OnBeforeRender } }
    public class SelectEnterEventArgs { public IXRSelectInteractor interactorObject { get => throw So.Assinatura; set => throw So.Assinatura; } }
}

namespace UnityEngine.XR.Interaction.Toolkit.Interactors
{
    public interface IXRInteractor { Transform transform { get; } Transform GetAttachTransform(IXRInteractable interactable); }
    public interface IXRSelectInteractor : IXRInteractor { }
}

namespace UnityEngine.XR.Interaction.Toolkit.Interactables
{
    public interface IXRInteractable { }

    public abstract class XRBaseInteractable : MonoBehaviour, IXRInteractable
    {
        public List<IXRSelectInteractor> interactorsSelecting => throw So.Assinatura;
        public bool isSelected => throw So.Assinatura;
        protected virtual void Awake() => throw So.Assinatura;
        public virtual Transform GetAttachTransform(IXRInteractor interactor) => throw So.Assinatura;
        public virtual void ProcessInteractable(XRInteractionUpdateOrder.UpdatePhase updatePhase) => throw So.Assinatura;
        protected virtual void OnSelectEntered(SelectEnterEventArgs args) => throw So.Assinatura;
    }

    public class XRGrabInteractable : XRBaseInteractable
    {
        public bool throwOnDetach { get => throw So.Assinatura; set => throw So.Assinatura; }
        protected virtual void Detach() => throw So.Assinatura;
    }
}

namespace UnityEngine.XR.Interaction.Toolkit.Locomotion { public abstract class LocomotionProvider : MonoBehaviour { } }

namespace UnityEngine.XR.Interaction.Toolkit.Locomotion.Turning
{
    public class SnapTurnProvider : LocomotionProvider { public float turnAmount { get => throw So.Assinatura; set => throw So.Assinatura; } }
    public class ContinuousTurnProvider : LocomotionProvider { }
}

namespace UnityEngine.XR.Interaction.Toolkit.Locomotion.Movement { public class ContinuousMoveProvider : LocomotionProvider { } }

namespace UnityEngine.XR.Interaction.Toolkit.Locomotion.Comfort { public class TunnelingVignetteController : MonoBehaviour { } }
