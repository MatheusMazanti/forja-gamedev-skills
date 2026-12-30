// trecho: aplicar
using UnityEngine;

/// Copia a tabela de CamadasDoJogo para a matriz da Unity antes da primeira cena.
public static class AplicarCamadas
{
    [RuntimeInitializeOnLoadMethod(RuntimeInitializeLoadType.BeforeSceneLoad)]
    static void Aplicar()
    {
        for (int a = CamadasDoJogo.Primeira; a <= CamadasDoJogo.Ultima; a++)
            for (int b = a; b <= CamadasDoJogo.Ultima; b++)
                Physics.IgnoreLayerCollision(a, b, !CamadasDoJogo.Batem(a, b));
    }
}
// fim: aplicar
