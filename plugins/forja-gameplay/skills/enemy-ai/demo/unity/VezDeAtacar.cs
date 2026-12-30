// trecho: vez
using System.Collections.Generic;

/// Limita quantos do grupo atacam juntos. Uma só para o grupo inteiro.
public sealed class VezDeAtacar
{
    sealed class Dono { public object quem; public readonly Dictionary<object, float> espera = new Dictionary<object, float>(); }

    readonly int maximo;
    readonly float validade; // s sem agir até a vez passar adiante, quando há alguém esperando
    readonly List<Dono> donos = new List<Dono>();

    public VezDeAtacar(int maximo = 2, float validade = 0.5f) { this.maximo = maximo; this.validade = validade; }

    public int Ocupadas => donos.Count;

    /// Chame em todo passo em que o inimigo quer atacar. Devolve true quando a vez é dele.
    public bool Pedir(object quem, float dt)
    {
        if (Achar(quem) >= 0) return true;
        for (int i = donos.Count - 1; i >= 0; i--)
        {
            // Um dono destruído não avisa ninguém. Se ele parou de agir enquanto outro espera, a vez volta para a fila.
            donos[i].espera.TryGetValue(quem, out float parado);
            donos[i].espera[quem] = parado += dt;
            if (parado > validade) donos.RemoveAt(i);
        }
        if (donos.Count >= maximo) return false;
        donos.Add(new Dono { quem = quem });
        return true;
    }

    /// O dono avisa que segue agindo. Devolve false se a vez já não é dele.
    public bool Renovar(object quem)
    {
        int i = Achar(quem);
        if (i >= 0) donos[i].espera.Clear();
        return i >= 0;
    }

    public void Soltar(object quem)
    {
        int i = Achar(quem);
        if (i >= 0) donos.RemoveAt(i);
    }

    int Achar(object quem)
    {
        for (int i = 0; i < donos.Count; i++) if (donos[i].quem == quem) return i;
        return -1;
    }
}
// fim: vez
