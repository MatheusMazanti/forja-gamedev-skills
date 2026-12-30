// trecho: toque
using UnityEngine;
using UnityEngine.InputSystem;
using UnityEngine.InputSystem.EnhancedTouch;
using UnityEngine.InputSystem.OnScreen;
using UnityEngine.InputSystem.UI;
using Touch = UnityEngine.InputSystem.EnhancedTouch.Touch; // sem isto, o nome briga com o Touch antigo

// No Canvas dos controles de toque. O analógico e o botão imitam um Gamepad, então as ações não mudam.
public sealed class ControlesDeToque : MonoBehaviour
{
    [SerializeField] GameObject painel;        // o que aparece e some: um filho, e não este objeto
    [SerializeField] OnScreenStick analogico;  // em uma Image
    [SerializeField] OnScreenButton pular;     // em outra Image
    [SerializeField] InputSystemUIInputModule interfaceDoJogo;
    [SerializeField] AparelhoAtivo aparelho;

    void Awake() // antes do Start do analógico, que monta a área de toque com estes números
    {
        analogico.controlPath = "<Gamepad>/leftStick";
        analogico.behaviour = OnScreenStick.Behaviour.ExactPositionWithDynamicOrigin; // nasce onde o dedo encosta
        analogico.movementRange = 80f;       // unidades do Canvas até o fim do curso
        analogico.dynamicOriginRange = 250f; // raio da área em que ele pode nascer
        analogico.useIsolatedInputActions = true; // senão ele pula para o centro quando o PlayerInput troca de aparelho
        pular.controlPath = "<Gamepad>/buttonSouth";
        Mostrar();
    }

    void OnEnable() { EnhancedTouchSupport.Enable(); aparelho.Mudou += Mostrar; }
    void OnDisable() { EnhancedTouchSupport.Disable(); aparelho.Mudou -= Mostrar; }
    void Mostrar() => painel.SetActive(Touchscreen.current != null && (aparelho.Atual == null || aparelho.Familia == FamiliaDeBotoes.Toque)); // some quando a pessoa pega o controle

    /// Quanto girar a câmera, em pixels deste quadro: o dedo que nasceu na metade direita, fora dos botões. Trate como mouse.
    public Vector2 Arrasto()
    {
        Vector2 soma = Vector2.zero;
        foreach (Touch t in Touch.activeTouches)
            if (t.startScreenPosition.x > Screen.width * 0.5f && !interfaceDoJogo.IsPointerOverGameObject(t.touchId)) soma += t.delta;
        return soma;
    }
}
// fim: toque
