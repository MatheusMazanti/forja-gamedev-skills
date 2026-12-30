using System;
using System.Collections.Generic;
using System.Linq;
using NUnit.Framework;

// Um Addressables de mentira conta quantas vezes cada pedido abriu e fechou. Roda com dotnet test aqui, e na Unity como Edit Mode.
public class AcervoTestes
{
    sealed class Pedido { public string chave; public bool falhou, fechado; }

    readonly List<Pedido> pedidos = new List<Pedido>();
    int Abriu => pedidos.Count;
    int NaMemoria => pedidos.Count(p => !p.fechado);

    Acervo<Pedido> Novo(double espera = 10)
    {
        pedidos.Clear();
        return new Acervo<Pedido>(
            chave => { var p = new Pedido { chave = chave }; pedidos.Add(p); return p; },
            p => { Assert.That(p.fechado, Is.False, "fechou o mesmo pedido duas vezes"); p.fechado = true; },
            p => p.falhou, espera);
    }

    [Test]
    public void DoisDonosUmPedidoSo()
    {
        var a = Novo();
        Assert.That(a.Pegar("inimigo"), Is.SameAs(a.Pegar("inimigo")), "o segundo dono abriu outro pedido");
        Assert.That(Abriu, Is.EqualTo(1), "o segundo dono abriu outro pedido");
        a.Soltar("inimigo", 0); a.Limpar(100);
        Assert.That(NaMemoria, Is.EqualTo(1), "fechou com um dono ainda usando");
        a.Soltar("inimigo", 100); a.Limpar(200);
        Assert.That(NaMemoria, Is.EqualTo(0), "ninguém mais usa e a memória não voltou");
        Assert.That(a.Abertos, Is.EqualTo(0), "ninguém mais usa e a memória não voltou");
    }

    [Test]
    public void TrocaDeFaseNaoRecarrega()
    {
        var a = Novo();
        a.Pegar("arvore");
        for (int fase = 1; fase <= 5; fase++)
        {
            double t = fase * 60;
            a.Soltar("arvore", t);
            for (double d = 0; d <= 3; d += 0.1) a.Limpar(t + d); // três segundos de tela de carregamento
            a.Pegar("arvore");
            a.Limpar(t + 30);
        }
        Assert.That(Abriu, Is.EqualTo(1), "a troca de fase fechou e recarregou o mesmo arquivo");
    }

    [Test]
    public void SoFechaDepoisDaEspera()
    {
        var a = Novo();
        a.Pegar("arvore"); a.Soltar("arvore", 5);
        Assert.That(a.Limpar(14.9), Is.EqualTo(0), "fechou antes da espera");
        Assert.That(a.Limpar(15), Is.EqualTo(1), "não fechou depois da espera");
        a.Pegar("arvore"); a.Pegar("pedra"); a.Soltar("arvore", 20);
        Assert.That(a.Limpar(double.PositiveInfinity), Is.EqualTo(1), "com pouca memória, fecha na hora o que está sem dono, e só isso");
    }

    [Test]
    public void FalhaNaoFicaGuardada()
    {
        var a = Novo();
        a.Pegar("remoto").falhou = true; // sem internet
        var outro = a.Pegar("remoto");
        Assert.That(outro.falhou, Is.False, "devolveu para sempre o pedido que falhou");
        Assert.That(NaMemoria, Is.EqualTo(1), "o pedido que falhou não foi fechado");
        a.Soltar("remoto", 0); a.Limpar(100);
        Assert.That(outro.fechado, Is.False, "perdeu a conta de donos ao tentar de novo");
    }

    [Test]
    public void SoltarDemaisAvisa()
    {
        var a = Novo();
        a.Pegar("espada"); a.Soltar("espada", 0);
        Assert.Throws<InvalidOperationException>(() => a.Soltar("espada", 0), "soltar duas vezes passou em silêncio");
        Assert.Throws<InvalidOperationException>(() => a.Soltar("nunca pego", 0), "soltar o que ninguém pegou passou em silêncio");
    }

    [Test]
    public void ListaDeVazamentos()
    {
        var a = Novo();
        a.Pegar("chefe"); a.Pegar("chefe"); a.Pegar("arvore"); a.Pegar("pedra"); a.Soltar("pedra", 0);
        Assert.That(a.EmUso(), Is.EqualTo("arvore: 1\nchefe: 2"), "lista de quem ainda tem dono");
    }
}
