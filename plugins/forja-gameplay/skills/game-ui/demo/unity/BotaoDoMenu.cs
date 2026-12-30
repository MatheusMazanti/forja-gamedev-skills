// trecho: botao
/// Diz se um botão do menu ainda segura a volta do jogo. O A do pulo, preso desde antes da pausa, é do jogo e não conta.
public sealed class BotaoDoMenu
{
    bool antes, daqui;

    /// A cada quadro. noMenu: do instante em que a pilha abre até o jogo voltar, que é !Pilha.Livre.
    public bool Preso(bool apertado, bool noMenu)
    {
        if (!apertado) daqui = false;
        else if (!antes && noMenu) daqui = true;
        antes = apertado;
        return daqui;
    }
}
// fim: botao
