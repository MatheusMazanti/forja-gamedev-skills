// trecho: tanque
/// <summary>Regra do jogo em classe comum: sem Node, testa fora da engine.</summary>
public sealed class Tanque
{
    public float Capacidade { get; }
    public float Resta { get; private set; }

    public Tanque(float capacidade) => Resta = Capacidade = capacidade;

    public bool Gastar(float quanto)
    {
        if (Resta <= 0f) return false;
        Resta = System.MathF.Max(0f, Resta - quanto);
        return true;
    }

    public void Encher() => Resta = Capacidade;
}
// fim: tanque
