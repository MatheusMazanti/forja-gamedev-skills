// trecho: acervo
using System;
using System.Collections.Generic;

/// Um pedido por chave, contagem de donos e uma espera antes de fechar. TPedido é o handle do Addressables, no jogo.
public sealed class Acervo<TPedido>
{
    sealed class Item { public TPedido pedido; public int donos; public double livreDesde; }

    readonly Dictionary<string, Item> itens = new Dictionary<string, Item>();
    readonly List<string> vencidos = new List<string>();
    readonly Func<string, TPedido> abrir;
    readonly Action<TPedido> fechar;
    readonly Func<TPedido, bool> falhou;
    readonly double espera;

    public Acervo(Func<string, TPedido> abrir, Action<TPedido> fechar, Func<TPedido, bool> falhou, double espera)
    { this.abrir = abrir; this.fechar = fechar; this.falhou = falhou; this.espera = espera; }

    public int Abertos => itens.Count;

    /// Mais um dono. Só abre na primeira vez, ou de novo se a tentativa anterior falhou.
    public TPedido Pegar(string chave)
    {
        if (!itens.TryGetValue(chave, out Item item)) itens[chave] = item = new Item { pedido = abrir(chave) };
        else if (falhou(item.pedido)) { fechar(item.pedido); item.pedido = abrir(chave); } // senão a falha ficaria guardada para sempre
        item.donos++;
        return item.pedido;
    }

    /// Menos um dono. O pedido continua aberto durante a espera: se alguém pegar de novo, nada recarrega.
    public void Soltar(string chave, double agora)
    {
        if (!itens.TryGetValue(chave, out Item item) || item.donos == 0) throw new InvalidOperationException($"{chave}: solto mais vezes do que foi pego");
        if (--item.donos == 0) item.livreDesde = agora;
    }

    /// Fecha quem está sem dono há mais tempo que a espera. Com double.PositiveInfinity, fecha tudo o que está sem dono.
    public int Limpar(double agora)
    {
        vencidos.Clear();
        foreach (var par in itens) if (par.Value.donos == 0 && agora - par.Value.livreDesde >= espera) vencidos.Add(par.Key);
        foreach (string chave in vencidos) { fechar(itens[chave].pedido); itens.Remove(chave); }
        return vencidos.Count;
    }

    /// Quem ainda tem dono, um por linha. No menu principal, tudo o que aparecer aqui é vazamento.
    public string EmUso()
    {
        var linhas = new List<string>();
        foreach (var par in itens) if (par.Value.donos > 0) linhas.Add($"{par.Key}: {par.Value.donos}");
        linhas.Sort(StringComparer.Ordinal);
        return string.Join("\n", linhas);
    }
}
// fim: acervo
