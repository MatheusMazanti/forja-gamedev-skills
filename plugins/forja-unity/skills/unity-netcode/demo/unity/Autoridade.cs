// trecho: autoridade
using System;
using UnityEngine;

/// O mesmo jogador, no servidor. Tudo o que entra aqui veio da rede e pode ser mentira.
public sealed class Autoridade
{
    public const double Folga = 0.6;        // s de jogo atrasado aceitos de uma vez: os 0,5 s do reenvio e 0,1 s de variação da rede

    double visto, credito = Folga, calado;

    public Estado Estado { get; private set; }
    public int Confirmado { get; private set; }

    public Autoridade(Estado inicial, double agora) { Estado = inicial; visto = agora; }

    /// agora: segundos do relógio do servidor. Nunca um tempo que o cliente mandou.
    public void Receber(int numero, sbyte[] eixos, double agora, Func<Vector3, Vector3, Vector3> mover)
    {
        credito = Math.Min(Folga, credito + (agora - visto));
        visto = agora;
        if (eixos == null || eixos.Length % 2 != 0 || numero <= Confirmado) return;
        int quantos = eixos.Length / 2;
        for (int i = Math.Max(0, quantos - Previsao.Reenvio); i < quantos; i++)
        {
            int n = numero - (quantos - 1 - i);
            if (n <= Confirmado) continue;  // repetido: já andou
            Confirmado = n;                 // confirma também o que vai recusar, senão o cliente nunca é corrigido
            if (!(credito >= Movimento.Passo)) continue; // um segundo de jogo por segundo real
            credito -= Movimento.Passo;
            calado = Math.Max(0, calado - Movimento.Passo);
            Estado = Movimento.Andar(Estado, eixos[2 * i], eixos[2 * i + 1], mover);
        }
    }

    /// Chame a cada passo de física. Quem para de mandar no meio do pulo não flutua: passada a folga, cai reto, sem ele.
    public void Passar(Func<Vector3, Vector3, Vector3> mover)
    {
        calado += Movimento.Passo;
        if (calado <= Folga) return;
        calado -= Movimento.Passo;
        Vector3 v = Estado.velocidade;
        Estado caiu = Movimento.Andar(new Estado { posicao = Estado.posicao, velocidade = new Vector3(0f, v.y, 0f) }, 0, 0, mover);
        if (caiu.velocidade.y == 0f) calado = 0; // no chão, o silêncio não muda nada
        Estado = new Estado { posicao = caiu.posicao, velocidade = new Vector3(v.x, caiu.velocidade.y, v.z), parado = Estado.parado };
    }

    /// Empurrão, teleporte, renascer: só o servidor chama. O cliente recebe no próximo estado.
    public void Impor(Estado novo) => Estado = novo;
}
// fim: autoridade
