// trecho: tensao
using System;

/// O estado do jogo em um número de 0 a 1. Sobe rápido e desce devagar, senão a música vira sirene.
[Serializable]
public sealed class Tensao
{
    public float sobe = 1f, desce = 6f; // s de ponta a ponta
    public float Valor { get; private set; }

    public void Passo(float pedida, float dt)
    {
        pedida = Math.Min(1f, Math.Max(0f, pedida));
        Valor = pedida > Valor ? Math.Min(pedida, Valor + dt / sobe) : Math.Max(pedida, Valor - dt / desce);
    }

    /// Ganho linear de uma camada, para AudioSource.volume: começa a soar em entra e fica cheia em cheia. Com as duas em 0, toca sempre.
    public float Ganho(float entra, float cheia) => cheia <= entra ? (Valor >= entra ? 1f : 0f) : Math.Min(1f, Math.Max(0f, (Valor - entra) / (cheia - entra)));

    /// O AudioMixer pede decibéis, e não o ganho. -80 dB é o fundo dele.
    public static float EmDb(float ganho) => ganho <= 0.0001f ? -80f : 20f * (float)Math.Log10(ganho);
}
// fim: tensao
