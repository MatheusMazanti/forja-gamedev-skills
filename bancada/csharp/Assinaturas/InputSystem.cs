// Pacote com.unity.inputsystem: só assinaturas. Ver a nota no começo de Nucleo.cs.
using System;
using System.Collections;
using System.Collections.Generic;
using UnityEngine.InputSystem.Controls;
using UnityEngine.InputSystem.Utilities;

namespace UnityEngine
{
    public enum CursorLockMode { None, Locked, Confined }
    public class Cursor { public static CursorLockMode lockState { get => throw So.Assinatura; set => throw So.Assinatura; } public static bool visible { get => throw So.Assinatura; set => throw So.Assinatura; } }
    public sealed class Screen { public static int width => throw So.Assinatura; public static int height => throw So.Assinatura; public static float dpi => throw So.Assinatura; public static Rect safeArea => throw So.Assinatura; public static bool fullScreen { get => throw So.Assinatura; set => throw So.Assinatura; } }
}

namespace UnityEngine.InputSystem
{
    public enum InputActionPhase { Disabled, Waiting, Started, Performed, Canceled }
    public enum InputActionChange { ActionEnabled, ActionDisabled, ActionMapEnabled, ActionMapDisabled, ActionStarted, ActionPerformed, ActionCanceled, BoundControlsAboutToChange, BoundControlsChanged }
    public enum InputDeviceChange { Added, Removed, Disconnected, Reconnected, Enabled, Disabled, UsageChanged, ConfigurationChanged, SoftReset, HardReset }

    public abstract class InputControl
    {
        public string name => throw So.Assinatura;
        public string displayName => throw So.Assinatura;
        public string path => throw So.Assinatura;
        public string layout => throw So.Assinatura;
        public InputDevice device => throw So.Assinatura;
        public ReadOnlyArray<InternedString> usages => throw So.Assinatura;
    }

    public class InputDevice : InputControl { public int deviceId => throw So.Assinatura; public bool added => throw So.Assinatura; }
    public class Pointer : InputDevice { public static Pointer current => throw So.Assinatura; }
    public class Mouse : Pointer { public new static Mouse current => throw So.Assinatura; public ButtonControl leftButton => throw So.Assinatura; }
    public class Touchscreen : Pointer { public new static Touchscreen current => throw So.Assinatura; }
    public class Keyboard : InputDevice { public static Keyboard current => throw So.Assinatura; }
    public class Gamepad : InputDevice { public static Gamepad current => throw So.Assinatura; public StickControl leftStick => throw So.Assinatura; public ButtonControl buttonSouth => throw So.Assinatura; }

    public class InputAction
    {
        public string name => throw So.Assinatura;
        public Guid id => throw So.Assinatura;
        public bool enabled => throw So.Assinatura;
        public InputActionPhase phase => throw So.Assinatura;
        public InputActionMap actionMap => throw So.Assinatura;
        public InputControl activeControl => throw So.Assinatura;
        public ReadOnlyArray<InputBinding> bindings => throw So.Assinatura;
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

    public struct InputBinding
    {
        public Guid id { get => throw So.Assinatura; set => throw So.Assinatura; }
        public string name { get => throw So.Assinatura; set => throw So.Assinatura; }
        public string action { get => throw So.Assinatura; set => throw So.Assinatura; }
        public string groups { get => throw So.Assinatura; set => throw So.Assinatura; }
        public string path { get => throw So.Assinatura; set => throw So.Assinatura; }
        public string effectivePath => throw So.Assinatura;
        public bool isComposite { get => throw So.Assinatura; set => throw So.Assinatura; }
        public bool isPartOfComposite { get => throw So.Assinatura; set => throw So.Assinatura; }
        [Flags] public enum DisplayStringOptions { DontUseShortDisplayNames = 1, DontOmitDevice = 2, DontIncludeInteractions = 4, IgnoreBindingOverrides = 8 }
    }

    public interface IInputActionCollection2 { }

    public sealed class InputActionMap : IInputActionCollection2
    {
        public string name => throw So.Assinatura;
        public bool enabled => throw So.Assinatura;
        public ReadOnlyArray<InputAction> actions => throw So.Assinatura;
        public ReadOnlyArray<InputBinding> bindings => throw So.Assinatura;
        public void Enable() => throw So.Assinatura;
        public void Disable() => throw So.Assinatura;
        public InputAction FindAction(string actionNameOrId, bool throwIfNotFound = false) => throw So.Assinatura;
    }

    public class InputActionAsset : ScriptableObject, IInputActionCollection2
    {
        public ReadOnlyArray<InputActionMap> actionMaps => throw So.Assinatura;
        public void Enable() => throw So.Assinatura;
        public void Disable() => throw So.Assinatura;
        public InputAction FindAction(string actionNameOrId, bool throwIfNotFound = false) => throw So.Assinatura;
        public InputActionMap FindActionMap(string nameOrId, bool throwIfNotFound = false) => throw So.Assinatura;
    }

    public class InputActionReference : ScriptableObject { public InputAction action => throw So.Assinatura; }

    public static class InputActionRebindingExtensions
    {
        public static RebindingOperation PerformInteractiveRebinding(this InputAction action, int bindingIndex = -1) => throw So.Assinatura;
        public static void ApplyBindingOverride(this InputAction action, int bindingIndex, string path) => throw So.Assinatura;
        public static void RemoveBindingOverride(this InputAction action, int bindingIndex) => throw So.Assinatura;
        public static void RemoveAllBindingOverrides(this IInputActionCollection2 actions) => throw So.Assinatura;
        public static string SaveBindingOverridesAsJson(this IInputActionCollection2 actions) => throw So.Assinatura;
        public static void LoadBindingOverridesFromJson(this IInputActionCollection2 actions, string json, bool removeExisting = true) => throw So.Assinatura;
        public static int GetBindingIndex(this InputAction action, string group = null, string path = null) => throw So.Assinatura;
        public static string GetBindingDisplayString(this InputAction action, InputBinding.DisplayStringOptions options = default, string group = null) => throw So.Assinatura;
        public static string GetBindingDisplayString(this InputAction action, int bindingIndex, out string deviceLayoutName, out string controlPath, InputBinding.DisplayStringOptions options = default) => throw So.Assinatura;

        public sealed class RebindingOperation : IDisposable
        {
            public bool canceled => throw So.Assinatura;
            public bool completed => throw So.Assinatura;
            public InputControl selectedControl => throw So.Assinatura;
            public RebindingOperation WithCancelingThrough(string binding) => throw So.Assinatura;
            public RebindingOperation WithControlsExcluding(string path) => throw So.Assinatura;
            public RebindingOperation WithControlsHavingToMatchPath(string path) => throw So.Assinatura;
            public RebindingOperation WithTimeout(float timeInSeconds) => throw So.Assinatura;
            public RebindingOperation OnApplyBinding(Action<RebindingOperation, string> callback) => throw So.Assinatura;
            public RebindingOperation OnComplete(Action<RebindingOperation> callback) => throw So.Assinatura;
            public RebindingOperation OnCancel(Action<RebindingOperation> callback) => throw So.Assinatura;
            public RebindingOperation Start() => throw So.Assinatura;
            public void Cancel() => throw So.Assinatura;
            public void Dispose() => throw So.Assinatura;
        }
    }

    public class InputSettings : ScriptableObject
    {
        public float defaultDeadzoneMin { get => throw So.Assinatura; set => throw So.Assinatura; }
        public float defaultDeadzoneMax { get => throw So.Assinatura; set => throw So.Assinatura; }
    }

    public static class InputSystem
    {
        public static InputActionAsset actions { get => throw So.Assinatura; set => throw So.Assinatura; }
        public static InputSettings settings { get => throw So.Assinatura; set => throw So.Assinatura; }
        public static ReadOnlyArray<InputDevice> devices => throw So.Assinatura;
        public static event Action<object, InputActionChange> onActionChange;
        public static event Action<InputDevice, InputDeviceChange> onDeviceChange;
        public static bool IsFirstLayoutBasedOnSecond(string firstLayoutName, string secondLayoutName) => throw So.Assinatura;
    }

    public class PlayerInput : MonoBehaviour
    {
        public InputActionAsset actions { get => throw So.Assinatura; set => throw So.Assinatura; }
        public int playerIndex => throw So.Assinatura;
        public string currentControlScheme => throw So.Assinatura;
        public ReadOnlyArray<InputDevice> devices => throw So.Assinatura;
        public void SwitchCurrentActionMap(string mapNameOrId) => throw So.Assinatura;
        public event Action<PlayerInput> onDeviceLost;
        public event Action<PlayerInput> onDeviceRegained;
        public event Action<PlayerInput> onControlsChanged;
    }

    public class PlayerInputManager : MonoBehaviour
    {
        public static PlayerInputManager instance => throw So.Assinatura;
        public int playerCount => throw So.Assinatura;
        public PlayerNotifications notificationBehavior { get => throw So.Assinatura; set => throw So.Assinatura; }
        public event Action<PlayerInput> onPlayerJoined;
        public event Action<PlayerInput> onPlayerLeft;
        public void EnableJoining() => throw So.Assinatura;
        public void DisableJoining() => throw So.Assinatura;
    }

    public enum PlayerNotifications { SendMessages, BroadcastMessages, InvokeUnityEvents, InvokeCSharpEvents }
}

namespace UnityEngine.InputSystem.Controls
{
    public class ButtonControl : InputControl { public bool isPressed => throw So.Assinatura; public bool wasPressedThisFrame => throw So.Assinatura; public bool wasReleasedThisFrame => throw So.Assinatura; }
    public class StickControl : InputControl { }
}

namespace UnityEngine.InputSystem.Utilities
{
    public struct InternedString { public override string ToString() => throw So.Assinatura; }

    public struct ReadOnlyArray<TValue> : IReadOnlyList<TValue>
    {
        public int Count => throw So.Assinatura;
        [System.Runtime.CompilerServices.IndexerName("this")] public TValue this[int index] => throw So.Assinatura; // a página a mostra como this[int], e não como Item
        public Enumerator GetEnumerator() => throw So.Assinatura;
        IEnumerator<TValue> IEnumerable<TValue>.GetEnumerator() => throw So.Assinatura;
        IEnumerator IEnumerable.GetEnumerator() => throw So.Assinatura;
        public struct Enumerator : IEnumerator<TValue> { public TValue Current => throw So.Assinatura; object IEnumerator.Current => throw So.Assinatura; public bool MoveNext() => throw So.Assinatura; public void Reset() => throw So.Assinatura; public void Dispose() => throw So.Assinatura; }
    }
}

namespace UnityEngine.InputSystem.OnScreen
{
    public abstract class OnScreenControl : MonoBehaviour { public string controlPath { get => throw So.Assinatura; set => throw So.Assinatura; } public InputControl control => throw So.Assinatura; }
    public class OnScreenButton : OnScreenControl { }
    public class OnScreenStick : OnScreenControl
    {
        public enum Behaviour { RelativePositionWithStaticOrigin, ExactPositionWithStaticOrigin, ExactPositionWithDynamicOrigin }
        public Behaviour behaviour { get => throw So.Assinatura; set => throw So.Assinatura; }
        public float movementRange { get => throw So.Assinatura; set => throw So.Assinatura; }
        public float dynamicOriginRange { get => throw So.Assinatura; set => throw So.Assinatura; }
        public bool useIsolatedInputActions { get => throw So.Assinatura; set => throw So.Assinatura; }
    }
}

namespace UnityEngine.InputSystem.EnhancedTouch
{
    public static class EnhancedTouchSupport { public static void Enable() => throw So.Assinatura; public static void Disable() => throw So.Assinatura; }
    public struct Touch
    {
        public static ReadOnlyArray<Touch> activeTouches => throw So.Assinatura;
        public Vector2 delta => throw So.Assinatura;
        public Vector2 screenPosition => throw So.Assinatura;
        public Vector2 startScreenPosition => throw So.Assinatura;
        public int touchId => throw So.Assinatura;
        public bool began => throw So.Assinatura;
        public bool ended => throw So.Assinatura;
    }
}

namespace UnityEngine.InputSystem.UI
{
    public class InputSystemUIInputModule : MonoBehaviour { public bool IsPointerOverGameObject(int pointerOrTouchId) => throw So.Assinatura; }
}
