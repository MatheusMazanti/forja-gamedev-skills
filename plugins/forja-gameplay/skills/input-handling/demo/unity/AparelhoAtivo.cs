// trecho: aparelho
using System;
using UnityEngine;
using UnityEngine.InputSystem;
using UnityEngine.InputSystem.Controls;

// Um por cena. Diz que aparelho o jogador está usando e o que escrever no rótulo de cada ação.
public sealed class AparelhoAtivo : MonoBehaviour
{
    public InputDevice Atual { get; private set; } // null até a primeira ação
    public FamiliaDeBotoes Familia { get; private set; }
    public event Action Mudou; // refaça os rótulos

    void OnEnable() => InputSystem.onActionChange += AoAgir;
    void OnDisable() => InputSystem.onActionChange -= AoAgir;

    void AoAgir(object quem, InputActionChange o)
    {
        if (o != InputActionChange.ActionPerformed) return; // só o que virou ação: a folga do analógico não chega aqui
        InputControl controle = ((InputAction)quem).activeControl;
        if (controle == null || controle.device is Mouse && !(controle is ButtonControl)) return; // esbarrar no mouse não troca os ícones
        if (controle.device == Atual) return; // o analógico age quase todo quadro, e a conta da família gasta memória
        bool primeira = Atual == null;
        Atual = controle.device;
        FamiliaDeBotoes nova = Icones.Familia(Atual.layout, NaTela(Atual), InputSystem.IsFirstLayoutBasedOnSecond);
        if (nova == Familia && !primeira) return;
        Familia = nova;
        Mudou?.Invoke();
    }

    static bool NaTela(InputDevice d)
    {
        foreach (var uso in d.usages) if (uso.ToString() == "OnScreen") return true;
        return false;
    }

    /// Para um TMP_Text: a letra no teclado, que muda com o idioma dele, ou a imagem do botão no controle.
    public string Rotulo(InputAction acao)
    {
        if (Familia == FamiliaDeBotoes.Teclado) return acao.GetBindingDisplayString(group: "Teclado"); // "Space", "W/A/S/D"
        int i = acao.GetBindingIndex("Controle");
        if (Familia == FamiliaDeBotoes.Toque || i < 0) return ""; // o botão já está desenhado na tela
        acao.GetBindingDisplayString(i, out _, out string controle);
        return $"<sprite name=\"{Icones.Sprite(Familia, controle)}\">";
    }
}
// fim: aparelho
