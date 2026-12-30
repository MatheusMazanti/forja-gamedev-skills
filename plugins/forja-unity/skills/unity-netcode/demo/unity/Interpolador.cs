// trecho: interpolador
using System.Collections.Generic;
using UnityEngine;

/// Os outros jogadores, mostrados um pouco no passado, entre duas posições que já chegaram.
public sealed class Interpolador
{
    public const double Atraso = 0.05;      // s, somados aos 0,05 s que o ServerTime do cliente já guarda
    const float Teleporte = 3f;             // m entre duas posições seguidas: renasceu, então não desliza

    readonly List<(double tempo, Vector3 posicao)> fotos = new List<(double, Vector3)>(32);

    public void Guardar(double tempo, Vector3 posicao)
    {
        if (fotos.Count > 0 && tempo <= fotos[fotos.Count - 1].tempo) return; // fora de ordem
        if (fotos.Count == 32) fotos.RemoveAt(0);
        fotos.Add((tempo, posicao));
    }

    /// Posição no instante pedido. Devolve false enquanto não chegou nada.
    public bool Em(double tempo, out Vector3 posicao)
    {
        posicao = default;
        if (fotos.Count == 0) return false;
        while (fotos.Count > 1 && fotos[1].tempo <= tempo) fotos.RemoveAt(0);
        posicao = fotos[0].posicao;
        if (fotos.Count == 1 || tempo <= fotos[0].tempo) return true; // sem foto nova, espera parado em vez de inventar
        Vector3 depois = fotos[1].posicao;
        if ((depois - posicao).magnitude > Teleporte) return true;
        posicao = Vector3.Lerp(posicao, depois, (float)((tempo - fotos[0].tempo) / (fotos[1].tempo - fotos[0].tempo)));
        return true;
    }
}
// fim: interpolador
