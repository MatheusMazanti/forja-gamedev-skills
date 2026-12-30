// trecho: calma
using System;

/// O trecho que a música deve seguir. O perigo vale na hora; a volta ao trecho 0 espera a calma durar, senão a música vira sirene.
[Serializable]
public sealed class Calma
{
    public float espera = 6f; // s seguidos de trecho 0 pedido antes de a música voltar a ele
    public int Trecho { get; private set; }
    float desde;

    /// Uma vez por quadro, com o que o jogo pede agora.
    public void Passo(int pedido, float dt)
    {
        desde = pedido == 0 ? desde + dt : 0f;
        if (pedido != 0 || desde >= espera) Trecho = pedido;
    }

    /// Sem esperar: depois da vitória, a calma já veio.
    public void Voltar(int pedido) => Trecho = pedido;
}
// fim: calma
