// trecho: saque
using System;
using System.Collections.Generic;
using System.Linq;

/// Sorteio que cabe no save: o estado é um número só. Mesma conta da versão web, então a mesma semente dá o mesmo baú.
public sealed class Sorte
{
    public uint Estado { get; private set; }
    public Sorte(uint semente) => Estado = semente;

    /// Uma sorte por baú: recarregar o save não muda o que tem dentro. Não use GetHashCode(): o valor muda entre plataformas e versões do .NET.
    public static Sorte De(long semente, string chave)
    {
        uint h = 2166136261;
        foreach (char c in $"{semente}|{chave}") h = unchecked((h ^ c) * 16777619);
        return new Sorte(h);
    }

    public double Proximo() // mulberry32, de 0 a menos de 1
    {
        unchecked
        {
            uint t = Estado += 0x6D2B79F5;
            t = (t ^ (t >> 15)) * (1 | t);
            t = (t + (t ^ (t >> 7)) * (61 | t)) ^ t;
            return (t ^ (t >> 14)) / 4294967296.0;
        }
    }
    public int Entre(int min, int max) => min + (int)(Proximo() * (max - min + 1));
}

[Serializable] public struct Linha { public string id; public int peso, min, max; } // id vazio é "nada"

[Serializable]
public sealed class TabelaDeSaque
{
    public string id;
    public int vezes = 1;
    public Linha[] itens;
    public string garantia;      // id que sai de qualquer jeito na tentativa número garantiaEm
    public int garantiaEm;       // 0 é sem garantia

    /// secas: quantas vezes seguidas a garantia não saiu, por tabela. Fica no save do jogador.
    public List<PilhaDeItem> Sortear(Sorte sorte, IDictionary<string, int> secas)
    {
        int total = itens.Sum(i => i.peso);
        var saida = new List<PilhaDeItem>();
        for (int k = 0; k < vezes; k++)
        {
            double r = sorte.Proximo() * total;
            Linha x = itens.First(i => (r -= i.peso) < 0);
            if (garantiaEm > 0)
            {
                secas.TryGetValue(id, out int seca);
                if (++seca >= garantiaEm) x = itens.First(i => i.id == garantia);
                secas[id] = x.id == garantia ? 0 : seca; // saiu, por sorte ou por garantia: recomeça a conta
            }
            if (!string.IsNullOrEmpty(x.id)) saida.Add(new PilhaDeItem(x.id, Math.Max(1, sorte.Entre(x.min, x.max)))); // linha nova no Inspector vem com min e max 0
        }
        return saida;
    }
}

/// Item novo no mundo. Só aqui nasce uid: UltimoUid fica no save e nunca volta. Uma por jogo.
public sealed class Fabrica
{
    readonly IReadOnlyDictionary<string, IItem> catalogo;
    readonly Sorte sorte;
    public int UltimoUid { get; private set; }
    public Fabrica(IReadOnlyDictionary<string, IItem> catalogo, Sorte sorte, int ultimoUid) { this.catalogo = catalogo; this.sorte = sorte; UltimoUid = ultimoUid; }

    /// Para a carga: o contador sobe até o maior uid que aparecer. Sem isto, um save sem o contador repetiria um número.
    public void Viu(int uid) => UltimoUid = Math.Max(UltimoUid, uid);
    public int NovoUid() => ++UltimoUid;

    public IEnumerable<PilhaDeItem> Criar(string id, int n) => Criar(id, n, sorte);
    /// No baú, passe a sorte dele: senão recarregar troca os atributos da espada.
    public IEnumerable<PilhaDeItem> Criar(string id, int n, Sorte sorte)
    {
        if (!catalogo.TryGetValue(id, out IItem item) || !item.Unico) return new[] { new PilhaDeItem(id, n) }; // id que não existe segue adiante, e o Por() recusa a transação
        return Enumerable.Range(0, n).Select(_ => new PilhaDeItem(id, 1)
        {
            uid = NovoUid(), durabilidade = item.Durabilidade,
            sorteio = item.Sorteio.Select(f => new Valor { nome = f.nome, x = sorte.Entre(f.min, f.max) }).ToArray(),
        }).ToArray(); // ToArray: sem ele, percorrer de novo criaria outros exemplares
    }
}
// fim: saque
