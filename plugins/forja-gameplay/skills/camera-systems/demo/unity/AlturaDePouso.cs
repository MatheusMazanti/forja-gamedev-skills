// trecho: altura
using System;
using UnityEngine;

/// Altura que a câmera segue: espera o pouso para subir, e acompanha a queda.
[Serializable]
public sealed class AlturaDePouso
{
    public float subir = 0.4f;  // s da mola, depois de pousar mais alto
    public float descer = 0.1f; // s da mola na queda: quem cai precisa ver onde vai pousar
    public float folga = 3f;    // m acima do último chão sem mexer a câmera: um pouco mais que o pulo

    public float Valor { get; private set; }
    float chao, v;

    public void Iniciar(float y) { Valor = chao = y; v = 0f; }

    public float Passo(float y, bool noChao, float dt)
    {
        if (noChao || y < chao) chao = y;
        else if (y > chao + folga) chao = y - folga; // elevador, trampolim, voo
        return Valor = Mathf.SmoothDamp(Valor, chao, ref v, chao < Valor ? descer : subir, Mathf.Infinity, dt);
    }
}
// fim: altura
