// trecho: entrada
using UnityEngine;
using UnityEngine.InputSystem;

// Um por jogador. O resto do jogo lê daqui, e não sabe que tecla foi apertada. Quem liga e desliga os mapas é ModoDeEntrada.
public sealed class EntradaDoJogador : MonoBehaviour
{
    [SerializeField] InputActionAsset acoes; // Controles.inputactions; com um PlayerInput no mesmo objeto, vale a cópia dele
    [SerializeField] BotaoGuardado pulo = new BotaoGuardado(), ataque = new BotaoGuardado();
    InputActionMap jogo;
    InputAction mover, pular, atacar;

    public Vector2 Mover => mover.ReadValue<Vector2>(); // a zona morta e a diagonal do WASD já vêm prontas
    public bool SegurandoPulo => pular.IsPressed();     // para o pulo variável
    public BotaoGuardado Pulo => pulo;
    public BotaoGuardado Ataque => ataque;

    // O Gamepad já aplica zona morta radial com reescala. O padrão é 0,125; este é o número da skill, para todo analógico.
    [RuntimeInitializeOnLoadMethod(RuntimeInitializeLoadType.BeforeSceneLoad)]
    static void ZonaMorta() => InputSystem.settings.defaultDeadzoneMin = 0.2f;

    void Start() // no Awake, o PlayerInput ainda não fez a cópia
    {
        if (TryGetComponent(out PlayerInput jogador)) acoes = jogador.actions;
        jogo = acoes.FindActionMap("Jogo", true);
        mover = jogo.FindAction("Mover", true);
        pular = jogo.FindAction("Pular", true);
        atacar = jogo.FindAction("Atacar", true);
    }

    void Update() // no FixedUpdate, WasPressedThisFrame perde toque e repete toque
    {
        if (!jogo.enabled) { pulo.Esquecer(); ataque.Esquecer(); return; } // o aperto de antes do menu não vale depois dele
        if (pular.WasPressedThisFrame()) pulo.Marcar(Time.time);
        if (atacar.WasPressedThisFrame()) ataque.Marcar(Time.time);
    }
}
// fim: entrada
