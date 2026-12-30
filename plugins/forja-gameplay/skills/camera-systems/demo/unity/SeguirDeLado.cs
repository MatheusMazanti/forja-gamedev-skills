// trecho: de-lado
using System;
using UnityEngine;

/// Câmera 2D: zona morta, antecipação na direção do movimento, mola, e corte quando o alvo teleporta.
[Serializable]
public sealed class SeguirDeLado
{
    public float zonaMorta = 0.8f;                   // unidades para cada lado, sem mexer a tela
    public float antecipar = 0.4f, maisAFrente = 3f; // s à frente, e o limite em unidades
    public float tempo = 0.2f;                       // s da mola na horizontal
    public float corte = 36f;                        // unidades: 2 telas de largura (4 × Size × Aspect, com Size 5 em 16:9)
    public AlturaDePouso vertical = new AlturaDePouso();

    public Vector2 Posicao { get; private set; }
    float v;

    public void Iniciar(Vector2 alvo) { Posicao = alvo; v = 0f; vertical.Iniciar(alvo.y); }

    public void Passo(Vector2 alvo, float velocidadeX, bool noChao, float dt)
    {
        if ((alvo - Posicao).magnitude > corte) { Iniciar(alvo); return; } // deslizar por meia fase dá enjoo
        float x = Posicao.x, meta = alvo.x + Mathf.Clamp(velocidadeX * antecipar, -maisAFrente, maisAFrente);
        meta = Mathf.Abs(meta - x) <= zonaMorta ? x : meta - Mathf.Sign(meta - x) * zonaMorta; // só o que passou da zona
        Posicao = new Vector2(Mathf.SmoothDamp(x, meta, ref v, tempo, Mathf.Infinity, dt), vertical.Passo(alvo.y, noChao, dt));
    }
}
// fim: de-lado
