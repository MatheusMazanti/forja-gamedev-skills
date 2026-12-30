using System;
using System.Collections.Generic;
using System.Linq;
using NUnit.Framework;

public class SaqueTestes
{
    static TabelaDeSaque Bau(int vezes = 1, int garantiaEm = 50) => new TabelaDeSaque
    {
        id = "bau", vezes = vezes, garantia = "espada", garantiaEm = garantiaEm,
        itens = new[] { new Linha { id = "madeira", peso = 50, min = 3, max = 8 }, new Linha { id = "pocao", peso = 20, min = 1, max = 2 }, new Linha { peso = 28 }, new Linha { id = "espada", peso = 2, min = 1, max = 1 } },
    };

    [Test] public void FrequenciaIgualAoPeso()
    {
        var sorte = new Sorte(1); var secas = new Dictionary<string, int>(); var saiu = new Dictionary<string, int> { ["madeira"] = 0, ["pocao"] = 0, ["espada"] = 0 };
        for (int k = 0; k < 200000; k++)
            foreach (PilhaDeItem p in Bau(1, 0).Sortear(sorte, secas)) { saiu[p.id]++; if (p.id == "madeira") Assert.That(p.n, Is.InRange(3, 8), "quantidade de madeira"); }
        foreach (var (id, quer) in new[] { ("madeira", 0.5), ("pocao", 0.2), ("espada", 0.02) }) Assert.That(saiu[id] / 200000.0, Is.EqualTo(quer).Within(0.004), $"frequência de {id}");
    }

    [Test] public void Garantia()
    {
        var sorte = new Sorte(1); var secas = new Dictionary<string, int>(); int seca = 0, pior = 0, espadas = 0;
        for (int k = 0; k < 200000; k++)
        {
            if (Bau().Sortear(sorte, secas).Any(p => p.id == "espada")) { espadas++; seca = 0; } else pior = Math.Max(pior, ++seca);
        }
        Assert.That(pior, Is.EqualTo(49), "tentativas secas com garantia em 50");
        Assert.That(espadas / 200000.0, Is.EqualTo(0.0315).Within(0.0015), "a chance de verdade com garantia");
    }

    [Test] public void MesmaSementeMesmoBau()
    {
        string Abrir(int k) => string.Join(" ", Bau(2).Sortear(Sorte.De(42, $"bau:{k}"), new Dictionary<string, int>()).Select(p => p.id + p.n));
        var baus = Enumerable.Range(0, 100).Select(Abrir).ToList();
        Assert.That(Enumerable.Range(0, 100).Select(Abrir), Is.EqualTo(baus), "o baú muda ao recarregar");
        Assert.That(baus.Distinct().Count(), Is.GreaterThan(20), "os baús são todos iguais");
        Assert.That(string.Join("|", baus.Take(6)), Is.EqualTo("madeira6|pocao2 madeira4|pocao2 pocao2|madeira8 madeira6|madeira4|pocao1 pocao1"), "o baú da Unity não é o mesmo da versão web");
        var semFaixa = new TabelaDeSaque { id = "x", itens = new[] { new Linha { id = "carta", peso = 1 } } };
        Assert.That(semFaixa.Sortear(new Sorte(1), new Dictionary<string, int>())[0].n, Is.EqualTo(1), "linha sem min e max sorteou zero itens");
        var um = new Sorte(9); um.Proximo(); var dois = new Sorte(um.Estado);
        Assert.That(dois.Proximo(), Is.EqualTo(um.Proximo()), "o sorteio salvo não continua de onde parou");
    }
}
