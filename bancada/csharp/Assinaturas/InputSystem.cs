// Pacote com.unity.inputsystem: só assinaturas. Ver a nota no começo de Nucleo.cs.
using System;

namespace UnityEngine.InputSystem
{
    public enum InputActionPhase { Disabled, Waiting, Started, Performed, Canceled }

    public class InputAction
    {
        public string name => throw So.Assinatura;
        public bool enabled => throw So.Assinatura;
        public InputActionPhase phase => throw So.Assinatura;
        public event Action<CallbackContext> started;
        public event Action<CallbackContext> performed;
        public event Action<CallbackContext> canceled;
        public void Enable() => throw So.Assinatura;
        public void Disable() => throw So.Assinatura;
        public bool IsPressed() => throw So.Assinatura;
        public bool WasPressedThisFrame() => throw So.Assinatura;
        public bool WasReleasedThisFrame() => throw So.Assinatura;
        public bool WasPerformedThisFrame() => throw So.Assinatura;
        public TValue ReadValue<TValue>() where TValue : struct => throw So.Assinatura;
        public struct CallbackContext { public bool started => throw So.Assinatura; public bool performed => throw So.Assinatura; public bool canceled => throw So.Assinatura; public double time => throw So.Assinatura; public InputAction action => throw So.Assinatura; public TValue ReadValue<TValue>() where TValue : struct => throw So.Assinatura; }
    }

    public class InputActionReference : ScriptableObject { public InputAction action => throw So.Assinatura; }
}
