// trecho: explosao
using System.Collections.Generic;
using UnityEngine;

public static class ExplosaoDeFisica
{
    static readonly Collider[] achados = new Collider[256]; // cheio, o resto fica de fora sem aviso: por isso o LogWarning

    /// impulso em N·s, no centro. Devolve quem foi atingido, para o dano: o CharacterController também, que não tem Rigidbody. Chame no FixedUpdate.
    public static List<GameObject> Explodir(Vector3 centro, float raio, float impulso)
    {
        const int alvos = 1 << CamadasDoJogo.Jogador | 1 << CamadasDoJogo.Inimigo | 1 << CamadasDoJogo.Objeto;
        var atingidos = new List<GameObject>();
        int n = Physics.OverlapSphereNonAlloc(centro, raio, achados, alvos, QueryTriggerInteraction.Ignore);
        if (n == achados.Length) Debug.LogWarning("explosão com colisores demais: aumente o vetor");
        for (int i = 0; i < n; i++)
        {
            GameObject quem = GatilhoDePresenca.Corpo(achados[i]);
            if (atingidos.Contains(quem)) continue; // vem um por colisor: o corpo de três colisores levaria três explosões
            Vector3 meio = achados[i].bounds.center; // e não a posição: a do personagem costuma ser o pé, colado no chão
            if (Physics.Linecast(centro, meio, 1 << CamadasDoJogo.Cenario)) continue; // atrás da parede
            atingidos.Add(quem);
            Rigidbody corpo = achados[i].attachedRigidbody;
            if (corpo == null) continue;
            Vector3 para = meio - centro;
            corpo.AddForce((para.normalized + Vector3.up * 0.5f) * (impulso * ContaDeFisica.QuedaDaExplosao(para.magnitude, raio)), ForceMode.Impulse);
        }
        return atingidos;
    }
}
// fim: explosao
