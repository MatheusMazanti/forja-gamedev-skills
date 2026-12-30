// trecho: corrida
using System;
using UnityEngine;

/// Velocidade no chão, em m/s: arrancar, parar e virar, cada um no seu tempo. Em 2D, use só o x.
[Serializable]
public sealed class Corrida
{
    public float maxima = 7f;                                          // m/s
    public float ateMaxima = 0.10f, ateParar = 0.08f, paraVirar = 0.08f; // s
    bool virando;

    public Vector3 Passo(Vector3 atual, Vector3 alvo, float dt)
    {
        if (atual.sqrMagnitude > 0.01f && Vector3.Angle(atual, alvo) > 45f) virando = true; // e continua até o alvo: a segunda metade também é virada
        else if (alvo == Vector3.zero || atual == alvo) virando = false;
        float tempo = alvo == Vector3.zero ? ateParar : virando ? paraVirar * 0.5f : ateMaxima; // virar muda o dobro da velocidade
        return Vector3.MoveTowards(atual, alvo, maxima / tempo * dt);
    }

    /// Só em 2D: para a direita, ao longo do chão. No ar, a normal é Vector2.up.
    public static Vector2 Rumo(Vector2 normal) => new Vector2(normal.y, -normal.x);
    /// Só em 2D: segue a rampa e encosta nela. Com a velocidade só na horizontal, ele desce quicando e, parado, escorrega.
    public static Vector2 NoChao(Vector2 normal, float v) => Rumo(normal) * v - normal * 0.5f;
}
// fim: corrida
