// trecho: filtro
using System.Collections.Generic;

/// Na mistura de andar com correr, os dois clipes chamam o evento de passo. Aqui passa um só por apoio do pé.
public sealed class FiltroDePasso
{
    const float Intervalo = 0.15f; // s: maior que a diferença entre os dois clipes, menor que a volta do mesmo pé
    readonly Dictionary<string, float> ultimo = new Dictionary<string, float>();

    public bool Deixa(string pe, float agora)
    {
        if (ultimo.TryGetValue(pe, out float antes) && agora - antes < Intervalo) return false;
        ultimo[pe] = agora;
        return true;
    }
}
// fim: filtro
