// trecho: nascimento
using System.Collections.Generic;
using UnityEngine;

/// Onde nascer: no ponto mais longe de quem já está em jogo. Com um ponto por jogador, dois nunca nascem juntos.
public static class Nascimento
{
    public static Vector3 Escolher(IReadOnlyList<Vector3> pontos, IReadOnlyList<Vector3> outros)
    {
        Vector3 escolhido = pontos[0];
        float melhor = -1f;
        foreach (Vector3 ponto in pontos)
        {
            float maisPerto = float.MaxValue;
            foreach (Vector3 outro in outros) maisPerto = Mathf.Min(maisPerto, (outro - ponto).sqrMagnitude);
            if (maisPerto <= melhor) continue;
            melhor = maisPerto;
            escolhido = ponto;
        }
        return escolhido;
    }
}
// fim: nascimento
