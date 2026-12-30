// Só para compilar fora da Unity. No projeto, o tipo vem do sample Starter Assets do XRI, e este arquivo não entra.
#if !UNITY_5_3_OR_NEWER
namespace UnityEngine.XR.Interaction.Toolkit.Samples.StarterAssets
{
    public class ControllerInputActionManager : MonoBehaviour { public bool smoothMotionEnabled { get; set; } public bool smoothTurnEnabled { get; set; } }
}
#endif
