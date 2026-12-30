// trecho: presenca
using System;
using System.Collections.Generic;

/// Quem está dentro de um gatilho. Guarda os colisores de cada corpo, segura quem treme na borda e serve uma vez só, se for o caso. Só avisa a saída de quem entrou.
public sealed class Presenca<TCorpo, TColisor>
{
    readonly Dictionary<TCorpo, HashSet<TColisor>> colisores = new Dictionary<TCorpo, HashSet<TColisor>>();
    readonly Dictionary<TCorpo, float> saindo = new Dictionary<TCorpo, float>();
    readonly float folga;       // s do lado de fora até a saída valer
    readonly bool umaVez;       // moeda, porta, conversa
    bool usado;
    public event Action<TCorpo> Entrou, Saiu;
    public IReadOnlyCollection<TCorpo> Dentro => colisores.Keys;

    public Presenca(float folga = 0.2f, bool umaVez = false) { this.folga = folga; this.umaVez = umaVez; }

    public void Tocar(TCorpo corpo, TColisor colisor)
    {
        bool novo = !colisores.TryGetValue(corpo, out HashSet<TColisor> dele);
        if (novo && usado) return; // o segundo corpo, mesmo que no mesmo passo: não entrou, e por isso não sai
        if (novo) colisores[corpo] = dele = new HashSet<TColisor>();
        dele.Add(colisor);
        saindo.Remove(corpo);
        if (!novo) return; // o segundo colisor do mesmo corpo
        usado = umaVez;
        Entrou?.Invoke(corpo);
    }
    public void Largar(TCorpo corpo, TColisor colisor)
    {
        if (colisores.TryGetValue(corpo, out HashSet<TColisor> dele) && dele.Remove(colisor) && dele.Count == 0) saindo[corpo] = folga;
    }
    /// Uma vez por FixedUpdate. A Unity não avisa a saída do colisor desligado nem do corpo destruído: apagado e morto dizem quais são.
    public void Passo(float dt, Predicate<TColisor> apagado, Predicate<TCorpo> morto)
    {
        foreach (TCorpo corpo in new List<TCorpo>(colisores.Keys))
        {
            if (!morto(corpo))
            {
                HashSet<TColisor> dele = colisores[corpo];
                if (dele.RemoveWhere(apagado) > 0 && dele.Count == 0) saindo[corpo] = folga; // agachou trocando a cápsula: a nova chega antes de a folga acabar
                if (!saindo.TryGetValue(corpo, out float falta)) continue;
                saindo[corpo] = falta -= dt;
                if (falta > 0f) continue;
            }
            colisores.Remove(corpo); saindo.Remove(corpo);
            Saiu?.Invoke(corpo);
        }
    }
}
// fim: presenca
