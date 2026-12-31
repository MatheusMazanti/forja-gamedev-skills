// trecho: vida
using System;

/// Vida com um tempo de invulnerabilidade depois do golpe. Não conhece Time nem GameObject: quem usa passa o tempo do quadro.
public sealed class Vida
{
    readonly float invulneravel; // s
    float resta;

    public int Maxima { get; }
    public int Atual { get; private set; }
    public event Action Morreu;

    public Vida(int maxima, float invulneravel) { Maxima = Atual = maxima; this.invulneravel = invulneravel; }

    public void Passo(float dt) => resta -= dt;

    /// Devolve false quando o golpe não contou.
    public bool Ferir(int dano)
    {
        if (Atual == 0 || resta > 0f) return false;
        Atual = Math.Max(0, Atual - dano);
        resta = invulneravel;
        if (Atual == 0) Morreu?.Invoke();
        return true;
    }

    public void Curar(int pontos)
    {
        if (Atual > 0) Atual = Math.Min(Maxima, Atual + pontos);
    }
}
// fim: vida
