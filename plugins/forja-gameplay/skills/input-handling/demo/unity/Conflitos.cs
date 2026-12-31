// trecho: conflitos
using System;
using System.Collections.Generic;

/// O que interessa de um InputBinding, na ordem em que ele aparece no mapa.
public readonly struct Ligacao
{
    public readonly Guid id;
    public readonly string nome, caminho; // caminho: o effectivePath, que já traz a troca feita pelo jogador
    public readonly bool composta, parte;
    public Ligacao(Guid id, string nome, string caminho, bool composta, bool parte) { this.id = id; this.nome = nome; this.caminho = caminho; this.composta = composta; this.parte = parte; }
}

public static class Conflitos
{
    /// Nome da ação do mesmo mapa que já usa a entrada, ou null. propria: a ligação que está sendo trocada.
    public static string Com(string caminho, Guid propria, IEnumerable<Ligacao> mapa)
    {
        bool atalho = false;
        foreach (Ligacao l in mapa)
        {
            if (l.composta) { atalho = l.caminho.Contains("Modifier"); continue; } // OneModifier, TwoModifiers
            if (l.parte && atalho) continue; // Ctrl+S não ocupa o S
            if (l.id != propria && string.Equals(l.caminho, caminho, StringComparison.OrdinalIgnoreCase)) return l.nome;
        }
        return null;
    }
}
// fim: conflitos
