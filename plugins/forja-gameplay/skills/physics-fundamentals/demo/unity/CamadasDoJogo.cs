// trecho: camadas
using System;

/// Um lugar só decide quem bate em quem. O número é o da camada em Tags and Layers: as de 0 a 5 são da Unity.
public static class CamadasDoJogo
{
    public const int Cenario = 6, Jogador = 7, Inimigo = 8, TiroDoJogador = 9, TiroDoInimigo = 10, Objeto = 11, Gatilho = 12;
    public const int Primeira = Cenario, Ultima = Gatilho;

    static readonly (int a, int b)[] batem =
    {
        (Cenario, Jogador), (Cenario, Inimigo), (Cenario, TiroDoJogador), (Cenario, TiroDoInimigo), (Cenario, Objeto),
        (Jogador, Inimigo), (Jogador, TiroDoInimigo), (Jogador, Objeto), (Jogador, Gatilho),
        (Inimigo, Inimigo), (Inimigo, TiroDoJogador), (Inimigo, Objeto),
        (TiroDoJogador, Objeto), (TiroDoInimigo, Objeto), (Objeto, Objeto),
    };
    public static bool Batem(int a, int b) => Array.Exists(batem, p => (p.a == a && p.b == b) || (p.a == b && p.b == a));
    /// A máscara para Raycast, SphereCast e OverlapSphere: em quem esta camada bate.
    public static int Mascara(int camada)
    {
        int m = 0;
        for (int outra = Primeira; outra <= Ultima; outra++) if (Batem(camada, outra)) m |= 1 << outra;
        return m;
    }
}
// fim: camadas
