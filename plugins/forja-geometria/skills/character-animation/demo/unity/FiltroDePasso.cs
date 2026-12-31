// trecho: filtro
using System.Collections.Generic;

/// Na mistura de andar com correr, os dois clipes chamam o evento de passo. Aqui passa um só por apoio do pé.
public sealed class FiltroDePasso
{
    const float Intervalo = 0.15f; // s: maior que a diferença entre os dois clipes, menor que a volta do mesmo pé
    const float PesoMinimo = 0.1f; // abaixo disto, o clipe não aparece na pose. Acima de 0,5, o passo sumiria no meio da mistura
    readonly Dictionary<string, float> ultimo = new Dictionary<string, float>();

    /// peso: AnimationEvent.animatorClipInfo.weight, o do clipe que disparou.
    public bool Deixa(string pe, float peso, float agora)
    {
        if (peso < PesoMinimo) return false;
        if (ultimo.TryGetValue(pe, out float antes) && agora - antes < Intervalo) return false;
        ultimo[pe] = agora;
        return true;
    }
}
// fim: filtro
