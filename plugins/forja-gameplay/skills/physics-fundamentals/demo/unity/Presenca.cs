// trecho: presenca
using System;
using System.Collections.Generic;

/// Quem está dentro de um gatilho. Conta colisores por corpo, segura quem treme na borda e serve uma vez só, se for o caso.
public sealed class Presenca<T>
{
    readonly Dictionary<T, int> colisores = new Dictionary<T, int>();
    readonly Dictionary<T, float> saindo = new Dictionary<T, float>();
    readonly float folga;       // s do lado de fora até a saída valer
    readonly bool umaVez;       // moeda, porta, conversa
    bool usado;
    public event Action<T> Entrou, Saiu;
    public IReadOnlyCollection<T> Dentro => colisores.Keys;

    public Presenca(float folga = 0.2f, bool umaVez = false) { this.folga = folga; this.umaVez = umaVez; }

    public void Tocar(T corpo)
    {
        bool novo = !colisores.TryGetValue(corpo, out int n);
        colisores[corpo] = n + 1;
        saindo.Remove(corpo);
        if (!novo || usado) return; // o segundo colisor do mesmo corpo, ou o segundo corpo no mesmo passo
        usado = umaVez;
        Entrou?.Invoke(corpo);
    }
    public void Largar(T corpo)
    {
        if (!colisores.TryGetValue(corpo, out int n)) return;
        colisores[corpo] = Math.Max(0, n - 1);
        if (n <= 1) saindo[corpo] = folga;
    }
    /// Uma vez por FixedUpdate. sumiu diz quem foi destruído ou desativado: a Unity não avisa a saída desses.
    public void Passo(float dt, Predicate<T> sumiu)
    {
        foreach (T corpo in new List<T>(colisores.Keys))
        {
            bool foi = sumiu(corpo);
            if (!foi)
            {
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
