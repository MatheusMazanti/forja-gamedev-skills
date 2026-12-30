using System;
using System.Collections.Generic;
using System.Linq;
using NUnit.Framework;

// Testes da lógica: rodam com dotnet test aqui, e na Unity como Edit Mode.
public class EmprestimosTestes
{
    sealed class Objeto { public int vence; }

    // Faz o papel do ObjectPool: uma pilha de guardados que cria quando está vazia.
    sealed class Mundo
    {
        public readonly Emprestimos<Objeto> uso;
        public readonly Stack<Objeto> guardados = new Stack<Objeto>();
        public int criados;

        public Mundo(int tamanho, Falta falta)
        {
            uso = new Emprestimos<Objeto>(tamanho, falta, () => guardados.Count > 0 ? guardados.Pop() : Criar(), guardados.Push);
            for (int i = 0; i < tamanho; i++) guardados.Push(Criar());
        }
        Objeto Criar() { var o = new Objeto(); uso.Registrar(o); criados++; return o; }
        public Objeto Pegar() => uso.Pegar();
        public bool Devolver(Objeto o) => uso.Devolver(o);
    }

    // 600 faíscas por segundo, com 0,5 s de vida, por 5 s de jogo.
    static Mundo Faiscas(int hz, int tamanho, Falta falta)
    {
        var m = new Mundo(tamanho, falta); var vivas = new List<Objeto>();
        for (int q = 0; q < hz * 5; q++)
        {
            foreach (var o in vivas.Where(o => o.vence == q).ToList()) { m.Devolver(o); vivas.Remove(o); }
            for (int i = 0; i < 600 / hz; i++) { var o = m.Pegar(); if (o == null) continue; o.vence = q + hz / 2; vivas.Remove(o); vivas.Add(o); }
        }
        return m;
    }

    [TestCase(30)] [TestCase(60)] [TestCase(120)]
    public void ContaDoTamanhoServeEmQualquerTaxa(int hz)
    {
        int tamanho = Emprestimos<Objeto>.TamanhoPara(600f, 0.5f);
        Assert.That(tamanho, Is.EqualTo(360), "300 vivos mais 20%");
        var m = Faiscas(hz, tamanho, Falta.Crescer);
        Assert.That(m.uso.Pico, Is.EqualTo(300), "pico de uso");
        Assert.That(m.uso.Faltas, Is.EqualTo(0), "faltas com o tamanho certo");
        Assert.That(m.criados, Is.EqualTo(360), "nasceu objeto em jogo");
    }

    [Test]
    public void CrescerContaAsFaltasESugereOTamanho()
    {
        var m = Faiscas(60, 100, Falta.Crescer);
        Assert.That(m.criados, Is.EqualTo(300), "cresceu até o pico");
        Assert.That(m.uso.Faltas, Is.GreaterThan(0), "a falta não foi contada");
        Assert.That(m.uso.TamanhoSugerido, Is.EqualTo(360), "tamanho sugerido depois de jogar");
    }

    [TestCase(Falta.Recusar)] [TestCase(Falta.ReciclarMaisAntigo)]
    public void QuemNaoCresceFicaNoLimite(Falta falta)
    {
        var m = Faiscas(60, 100, falta);
        Assert.That(m.criados, Is.EqualTo(100), "passou do limite");
        Assert.That(m.uso.Pico, Is.EqualTo(100));
        Assert.That(m.Pegar() == null, Is.EqualTo(falta == Falta.Recusar), "recusar devolve nulo, e reciclar nunca");
    }

    [Test]
    public void ReciclaQuemSaiuHaMaisTempo()
    {
        var m = new Mundo(3, Falta.ReciclarMaisAntigo);
        Objeto a = m.Pegar(), b = m.Pegar(), c = m.Pegar();
        m.Devolver(a); Assert.That(m.Pegar(), Is.SameAs(a)); // a voltou e saiu de novo: agora é o mais novo
        Assert.That(m.Pegar(), Is.SameAs(b), "reciclou o objeto errado");
        Assert.That(m.Pegar(), Is.SameAs(c), "reciclou o objeto errado");
        Assert.That(m.Pegar(), Is.SameAs(a), "reciclou o objeto errado");
    }

    [Test]
    public void DevolverDuasVezesGuardaUmaSo()
    {
        var m = new Mundo(2, Falta.Crescer); Objeto a = m.Pegar();
        Assert.That(m.Devolver(a), Is.True);
        Assert.That(m.Devolver(a), Is.False, "aceitou a segunda devolução");
        Assert.That(m.Pegar(), Is.Not.SameAs(m.Pegar()), "o mesmo objeto saiu para dois donos");
        Assert.That(m.uso.EmUso, Is.EqualTo(2));
    }

    [Test]
    public void ReferenciaVelhaNaoVale()
    {
        var m = new Mundo(1, Falta.Crescer); Objeto inimigo = m.Pegar(); int vez = m.uso.Vez(inimigo);
        Assert.That(m.uso.Vale(inimigo, vez), Is.True, "vivo, a referência vale");
        m.Devolver(inimigo);
        Assert.That(m.uso.Vale(inimigo, vez), Is.False, "guardado, ainda valia");
        Assert.That(m.Pegar(), Is.SameAs(inimigo));
        Assert.That(m.uso.Vale(inimigo, vez), Is.False, "renasceu como outro, e a referência velha valia");
    }

    [Test]
    public void ObjetoDestruidoDeixaAVaga()
    {
        var m = new Mundo(1, Falta.Recusar);
        m.uso.Esquecer(m.Pegar());
        Assert.That(m.uso.EmUso, Is.EqualTo(0), "o objeto destruído ainda ocupa a vaga");
        Assert.That(m.Pegar(), Is.Not.Null, "a piscina ficou sem vaga para sempre");
    }

    [Test]
    public void DestruidoEnquantoGuardadoNaoSai()
    {
        var m = new Mundo(2, Falta.Crescer); Objeto a = m.Pegar(); m.Devolver(a);
        m.uso.Esquecer(a); // o Destroy(gameObject, 3f) antigo disparou com a bala já de volta, no alto da pilha
        Assert.DoesNotThrow(() => { m.Pegar(); m.Pegar(); }, "um guardado foi destruído, e a piscina quebrou");
        Assert.That((m.criados, m.uso.EmUso), Is.EqualTo((3, 2)), "não criou outro no lugar do destruído");
    }

    [Test]
    public void EmprestarNaoAlocaMemoria()
    {
        var m = new Mundo(100, Falta.ReciclarMaisAntigo);
        for (int i = 0; i < 300; i++) m.Pegar(); // aquece
        long antes = GC.GetAllocatedBytesForCurrentThread();
        for (int i = 0; i < 10000; i++) m.Devolver(m.Pegar());
        Assert.That(GC.GetAllocatedBytesForCurrentThread() - antes, Is.EqualTo(0), "bytes de lixo em 10 mil empréstimos");
    }
}
