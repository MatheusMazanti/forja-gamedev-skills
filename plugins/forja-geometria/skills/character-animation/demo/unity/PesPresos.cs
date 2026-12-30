// trecho: pes-presos
using System;
using UnityEngine;

/// Prende cada pé no ponto em que ele encostou e diz quanto o quadril desce para a perna alcançar.
/// Só faz a conta: recebe pontos do mundo e devolve pontos do mundo.
[Serializable]
public sealed class PesPresos
{
    public float folga = 0.02f;            // m: abaixo disto, no clipe, o pé está apoiado
    public float correcaoMaxima = 0.3f;    // m
    public float velocidadeNoAr = 2f;      // m/s com que o pé no ar acompanha a altura do terreno
    public float meiaVidaQuadril = 0.015f; // s: mais lento, o quadril chega tarde e o joelho estala; sem ela, o corpo salta

    struct Pe { public bool preso, solto; public Vector3 ponto, desvio; }
    readonly Pe[] pes = new Pe[2];
    float descida;

    /// Quanto o pé está longe do clipe. Some isto antes de procurar o chão.
    public Vector3 Desvio(int i) => pes[i].desvio;

    /// clipe: tornozelo que a animação pede. chao: ponto embaixo do pé. origemY: altura da origem do personagem.
    /// tornozelo: altura dele com a sola no chão. levou: quanto o piso andou desde o último quadro. Devolve onde o tornozelo deve ficar.
    public Vector3 Passo(int i, Vector3 clipe, Vector3 chao, float origemY, float tornozelo, bool noChao, float dt, Vector3 levou = default)
    {
        ref Pe p = ref pes[i];
        p.ponto += levou; // plataforma que se move leva o pé preso junto
        float altura = clipe.y - origemY - tornozelo; // da sola, no clipe
        bool apoiado = noChao && altura <= folga;
        chao.y = Mathf.Clamp(chao.y, origemY - correcaoMaxima, origemY + correcaoMaxima); // na beira de um buraco, a perna não estica até o fundo
        // O pé preso ainda sobe com o clipe enquanto a sola descola: quando solta, não há salto.
        Vector3 doChaoAoClipe = Vector3.up * (tornozelo + Mathf.Max(0f, altura)) - clipe;
        if (!apoiado) p.preso = p.solto = false;
        else if (p.preso && (p.ponto + doChaoAoClipe).magnitude > correcaoMaxima + 0.001f) { p.preso = false; p.solto = true; } // girou no lugar: só prende depois de levantar de novo

        if (apoiado && !p.solto)
        {
            if (!p.preso) { p.preso = true; p.ponto = chao; } // prende onde o pé já está
            p.desvio = p.ponto + doChaoAoClipe;
        }
        else // no pulo, o alvo volta a ser o clipe: senão a perna estica atrás do chão
            p.desvio = Vector3.MoveTowards(p.desvio, noChao ? Vector3.up * (chao.y - origemY) : Vector3.zero, velocidadeNoAr * dt);
        return clipe + p.desvio;
    }

    /// Chame depois dos dois pés. O mais baixo manda: sem isto, a perna de baixo não chega ao chão na rampa.
    public float Quadril(float dt)
    {
        float baixo = Mathf.Clamp(Mathf.Min(pes[0].desvio.y, pes[1].desvio.y), -correcaoMaxima, 0f);
        return descida = Cadencia.Suavizar(descida, baixo, meiaVidaQuadril, dt);
    }
}
// fim: pes-presos
