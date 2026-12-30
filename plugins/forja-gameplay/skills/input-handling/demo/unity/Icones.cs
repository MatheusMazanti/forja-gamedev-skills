// trecho: icones
using System;

public enum FamiliaDeBotoes { Teclado, Toque, Xbox, PlayStation, Nintendo }

public static class Icones
{
    /// layout: InputDevice.layout. naTela: o aparelho veio de um OnScreenButton. ehDo: InputSystem.IsFirstLayoutBasedOnSecond.
    public static FamiliaDeBotoes Familia(string layout, bool naTela, Func<string, string, bool> ehDo)
    {
        if (naTela || ehDo(layout, "Touchscreen")) return FamiliaDeBotoes.Toque;       // o botão da tela chega como Gamepad
        if (ehDo(layout, "DualShockGamepad")) return FamiliaDeBotoes.PlayStation;      // DualShock e DualSense
        if (ehDo(layout, "SwitchProControllerHID")) return FamiliaDeBotoes.Nintendo;
        return ehDo(layout, "Gamepad") ? FamiliaDeBotoes.Xbox : FamiliaDeBotoes.Teclado; // Xbox é o desenho de quem não se conhece
    }

    /// Nome do sprite no seu atlas: "ps_buttonSouth", "xbox_dpad_up".
    public static string Sprite(FamiliaDeBotoes familia, string controle)
    {
        string prefixo = familia == FamiliaDeBotoes.PlayStation ? "ps_" : familia == FamiliaDeBotoes.Nintendo ? "nintendo_" : "xbox_";
        return prefixo + controle.Replace('/', '_');
    }
}
// fim: icones
