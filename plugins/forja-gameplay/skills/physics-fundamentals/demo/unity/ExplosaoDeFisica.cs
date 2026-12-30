// trecho: explosao
using System.Collections.Generic;
using UnityEngine;

public static class ExplosaoDeFisica
{
    static readonly Collider[] achados = new Collider[256]; // cheio, o resto fica de fora sem aviso: por isso o LogWarning

    /// impulso em N·s, no centro. Devolve os corpos atingidos, para o dano. Chame no FixedUpdate.
    public static List<Rigidbody> Explodir(Vector3 centro, float raio, float impulso)
    {
        const int alvos = 1 << CamadasDoJogo.Jogador | 1 << CamadasDoJogo.Inimigo | 1 << CamadasDoJogo.Objeto;
        var atingidos = new List<Rigidbody>();
        int n = Physics.OverlapSphereNonAlloc(centro, raio, achados, alvos, QueryTriggerInteraction.Ignore);
        if (n == achados.Length) Debug.LogWarning("explosão com colisores demais: aumente o vetor");
        for (int i = 0; i < n; i++)
        {
            Rigidbody corpo = achados[i].attachedRigidbody;
            if (corpo == null || atingidos.Contains(corpo)) continue; // vem um por colisor: o corpo de três colisores levaria três explosões
            Vector3 para = corpo.position - centro;
            if (Physics.Linecast(centro, corpo.position, 1 << CamadasDoJogo.Cenario)) continue; // atrás da parede
            atingidos.Add(corpo);
            corpo.AddForce((para.normalized + Vector3.up * 0.5f) * (impulso * ContaDeFisica.QuedaDaExplosao(para.magnitude, raio)), ForceMode.Impulse);
        }
        return atingidos;
    }
}
// fim: explosao
