// trecho: de-lado
using System;
using UnityEngine;

/// Câmera 2D: zona morta, antecipação na direção do movimento, mola, e corte quando o alvo teleporta. Tudo em fração da tela: serve a qualquer Size.
[Serializable]
public sealed class SeguirDeLado
{
    public float tela = 17.8f;                  // unidades de largura que a câmera mostra: 2 × Size × Aspect (Size 5 em 16:9)
    public float velocidadeMaxima = 6f;         // a do personagem, em unidades por segundo
    public float frente = 0.15f, morta = 0.02f; // frações da tela: quanto ela olha à frente, e quanto ele anda sem mexê-la
    public float tempo = 0.3f;                  // s da mola na horizontal
    public AlturaDePouso vertical = new AlturaDePouso();

    public Vector2 Posicao { get; private set; }
    float v;

    public void Iniciar(Vector2 alvo) { Posicao = alvo; v = 0f; vertical.Iniciar(alvo.y); }

    public void Passo(Vector2 alvo, float velocidadeX, bool noChao, float dt)
    {
        float corte = 2f * tela, zonaMorta = morta * tela, maisAFrente = frente * tela, antecipar = maisAFrente / velocidadeMaxima;
        if ((alvo - Posicao).magnitude > corte) { Iniciar(alvo); return; } // deslizar por meia fase dá enjoo
        float x = Posicao.x, meta = alvo.x + Mathf.Clamp(velocidadeX * antecipar, -maisAFrente, maisAFrente);
        meta = Mathf.Abs(meta - x) <= zonaMorta ? x : meta - Mathf.Sign(meta - x) * zonaMorta; // só o que passou da zona
        meta += velocidadeX * tempo; // a mola fica velocidade × tempo para trás: isto devolve
        Posicao = new Vector2(Mathf.SmoothDamp(x, meta, ref v, tempo, Mathf.Infinity, dt), vertical.Passo(alvo.y, noChao, dt));
    }
}
// fim: de-lado
