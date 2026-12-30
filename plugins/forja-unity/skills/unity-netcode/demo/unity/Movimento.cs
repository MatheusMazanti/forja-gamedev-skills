// trecho: movimento
using System;
using UnityEngine;

/// Tudo o que o próximo passo precisa saber. O que ficar de fora (tempo de pulo, fôlego) faz a previsão errar.
/// parado: morto, ou esperando os outros carregarem a fase. O direcional não vale, e a gravidade continua.
public struct Estado { public Vector3 posicao, velocidade; public bool parado; }

/// Um passo de movimento. O cliente e o servidor chamam esta mesma função.
public static class Movimento
{
    public const float Passo = 0.02f;       // s: igual ao Fixed Timestep do projeto
    public const float Velocidade = 8f;     // m/s
    public const float Aceleracao = 80f;    // m/s²: 0,1 s até a máxima
    public const float Gravidade = 25f;     // m/s²

    /// mover recebe de onde sair e quanto andar, resolve as colisões e devolve onde parou.
    public static Estado Andar(Estado e, sbyte x, sbyte z, Func<Vector3, Vector3, Vector3> mover)
    {
        if (e.parado) x = z = 0;
        Vector3 quer = Vector3.ClampMagnitude(new Vector3(x / 127f, 0f, z / 127f), 1f) * Velocidade; // nenhum par de bytes passa da máxima
        Vector3 plano = Vector3.MoveTowards(new Vector3(e.velocidade.x, 0f, e.velocidade.z), quer, Aceleracao * Passo);
        e.velocidade = new Vector3(plano.x, e.velocidade.y - Gravidade * Passo, plano.z);
        float semChao = e.posicao.y + e.velocidade.y * Passo;
        e.posicao = mover(e.posicao, e.velocidade * Passo);
        if (e.posicao.y > semChao + 0.0001f) e.velocidade.y = 0f; // o chão segurou a queda
        return e;
    }
}
// fim: movimento
