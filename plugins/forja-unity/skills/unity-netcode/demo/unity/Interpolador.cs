// trecho: interpolador
using System.Collections.Generic;
using UnityEngine;

/// Os outros jogadores, mostrados um pouco no passado, entre duas posições que já chegaram.
public sealed class Interpolador
{
    public const double Atraso = 0.1;       // s, somados aos 0,05 s que o ServerTime do cliente já guarda: cobre 3 pacotes perdidos seguidos
    const float Teleporte = 3f;             // m entre duas posições seguidas: nasceu em outro lugar, então não desliza

    readonly List<(double tempo, Vector3 posicao)> fotos = new List<(double, Vector3)>(32);

    public void Guardar(double tempo, Vector3 posicao)
    {
        if (fotos.Count > 0)
        {
            var ultima = fotos[fotos.Count - 1];
            if (tempo <= ultima.tempo) return; // fora de ordem
            if ((posicao - ultima.posicao).magnitude > Teleporte) fotos.Clear(); // aparece já no lugar novo, e não por mais 0,15 s onde morreu
        }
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
        posicao = Vector3.Lerp(posicao, fotos[1].posicao, (float)((tempo - fotos[0].tempo) / (fotos[1].tempo - fotos[0].tempo)));
        return true;
    }
}
// fim: interpolador
