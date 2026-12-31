// trecho: vida-no-servidor
using System;

/// A conta da vida. Só o servidor tem uma: os clientes recebem o resultado.
public sealed class VidaNoServidor
{
    public const int Cheia = 100;
    public const double Espera = 3;         // s entre morrer e renascer
    public const double Protecao = 2;       // s sem levar dano depois de nascer

    double morreuEm, protegidoAte;

    public int Atual { get; private set; }

    public VidaNoServidor(double agora) => Encher(agora);

    /// Devolve true só no golpe que mata: dois tiros no mesmo quadro contam uma morte no placar.
    public bool Ferir(int dano, double agora)
    {
        if (Atual == 0 || dano <= 0 || agora < protegidoAte) return false;
        Atual = Math.Max(0, Atual - dano);
        morreuEm = agora;
        return Atual == 0;
    }

    public bool HoraDeRenascer(double agora) => Atual == 0 && agora >= morreuEm + Espera;

    public void Encher(double agora) { Atual = Cheia; protegidoAte = agora + Protecao; }
}
// fim: vida-no-servidor
