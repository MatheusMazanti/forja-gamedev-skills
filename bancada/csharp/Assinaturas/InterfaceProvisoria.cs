// Tipos que a Etapa 4 já criou em InputSystem.cs no outro ramo. Ao juntar os ramos, apague este arquivo e acrescente Screen.safeArea e Screen.fullScreen lá.
namespace UnityEngine
{
    public enum CursorLockMode { None, Locked, Confined }
    public static class Cursor { public static bool visible { get => throw So.Assinatura; set => throw So.Assinatura; } public static CursorLockMode lockState { get => throw So.Assinatura; set => throw So.Assinatura; } }

    public static class Screen
    {
        public static int width => throw So.Assinatura;
        public static int height => throw So.Assinatura;
        public static float dpi => throw So.Assinatura;
        public static Rect safeArea => throw So.Assinatura;
        public static bool fullScreen { get => throw So.Assinatura; set => throw So.Assinatura; }
    }
}

namespace UnityEngine.InputSystem
{
    public sealed class InputActionMap { public string name => throw So.Assinatura; public void Enable() => throw So.Assinatura; public void Disable() => throw So.Assinatura; }
    public class InputActionAsset : ScriptableObject { public InputActionMap FindActionMap(string nameOrId, bool throwIfNotFound = false) => throw So.Assinatura; }
}
