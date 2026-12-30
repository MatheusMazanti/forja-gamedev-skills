// trecho: modo
using System;
using UnityEngine;
using UnityEngine.InputSystem;

// Um por cena. Troca entre jogo e menu, com um mapa ligado por vez, e pausa sozinho quando o jogador some.
public sealed class ModoDeEntrada : MonoBehaviour
{
    [SerializeField] InputActionAsset acoes;
    [SerializeField] AparelhoAtivo aparelho;
    [SerializeField] Remapeador remapeador;
    [SerializeField] bool prenderMouse = true; // jogo em que o mouse gira a câmera
    InputActionMap jogo, menu;
    InputAction pausar, voltar;

    public bool NoMenu { get; private set; }
    public event Action<bool> Mudou; // true: abriu o menu. Ligue aqui a tela e a pausa do tempo

    void Awake()
    {
        jogo = acoes.FindActionMap("Jogo", true);
        menu = acoes.FindActionMap("Menu", true);
        pausar = jogo.FindAction("Pausar", true);
        voltar = menu.FindAction("Voltar", true);
    }

    void OnEnable() { InputSystem.onDeviceChange += AoMudarAparelho; Mudar(false); }
    void OnDisable() { InputSystem.onDeviceChange -= AoMudarAparelho; jogo.Disable(); menu.Disable(); }

    void Update()
    {
        if (remapeador.Esperando) return; // senão o Esc que desiste da troca também fecha o menu
        if (pausar.WasPressedThisFrame()) Mudar(true);
        else if (voltar.WasPressedThisFrame()) Mudar(false);
    }

    void OnApplicationFocus(bool temFoco) { if (!temFoco && !NoMenu) Mudar(true); }

    void AoMudarAparelho(InputDevice qual, InputDeviceChange o)
    {
        bool saiu = o == InputDeviceChange.Disconnected || o == InputDeviceChange.Removed;
        if (saiu && !NoMenu && qual == aparelho.Atual) Mudar(true); // só o que está em uso: o segundo controle na gaveta não pausa
    }

    public void Mudar(bool noMenu)
    {
        NoMenu = noMenu;
        if (noMenu) { jogo.Disable(); menu.Enable(); }
        else { menu.Disable(); jogo.Enable(); }
        Cursor.lockState = noMenu || !prenderMouse ? CursorLockMode.None : CursorLockMode.Locked;
        Cursor.visible = noMenu || !prenderMouse;
        Mudou?.Invoke(noMenu);
    }
}
// fim: modo
