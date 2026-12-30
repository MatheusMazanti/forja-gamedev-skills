// trecho: opcoes
using System;
using System.Collections.Generic;

/// Opções que valem na hora, sobrevivem ao fechar e aguentam valor velho ou estragado. Liga e desliga é 0 ou 1.
public sealed class Opcoes
{
    readonly Dictionary<string, (float padrao, float min, float max)> regras;
    readonly Dictionary<string, float> valores = new Dictionary<string, float>();
    readonly HashSet<string> mudadas = new HashSet<string>();
    public event Action<string, float> Mudou;

    /// ler(chave, padrao) é PlayerPrefs.GetFloat. Fora da Unity, qualquer função serve: é assim que o teste roda.
    public Opcoes(Dictionary<string, (float padrao, float min, float max)> regras, Func<string, float, float> ler)
    {
        this.regras = regras;
        foreach (var r in regras) valores[r.Key] = Aceitar(r.Key, ler(r.Key, r.Value.padrao));
    }

    public float this[string chave] => valores[chave];

    public void Mudar(string chave, float valor)
    {
        valores[chave] = Aceitar(chave, valor);
        mudadas.Add(chave);
        Mudou?.Invoke(chave, valores[chave]);
    }

    /// Ao abrir o jogo, antes da primeira tela: entrega cada valor a quem aplica volume, letra e tremor.
    public void AplicarTudo() { foreach (var chave in regras.Keys) Mudou?.Invoke(chave, valores[chave]); }

    /// Ao sair da tela de opções. Grava só o que mudou e diz se houve algo para gravar.
    public bool Salvar(Action<string, float> gravar)
    {
        foreach (var chave in mudadas) gravar(chave, valores[chave]);
        bool houve = mudadas.Count > 0;
        mudadas.Clear();
        return houve;
    }

    float Aceitar(string chave, float v)
    {
        var (padrao, min, max) = regras[chave];
        return float.IsNaN(v) ? padrao : Math.Min(max, Math.Max(min, v));
    }
}
// fim: opcoes
