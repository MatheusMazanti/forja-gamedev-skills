using System.Linq;
using NUnit.Framework;

public class PlacarDeCortesTestes
{
    static AnaliseDeQuadros Cena(float cpu, float gpu, float ms = 33.33f)
    {
        var anel = new AnelDeQuadros(200);
        for (int i = 0; i < 200; i++) anel.Por(new Quadro { ms = ms, principal = cpu, render = 4f, gpu = gpu });
        return new AnaliseDeQuadros(anel, 60);
    }
    static PlacarDeCortes Placar(AnaliseDeQuadros normal, AnaliseDeQuadros depois, params (string, AnaliseDeQuadros)[] cortes)
    {
        var p = new PlacarDeCortes();
        p.Normal(normal);
        foreach (var (culpado, a) in cortes) p.Corte("corte de " + culpado, culpado, a);
        p.Normal(depois);
        return p;
    }

    [Test]
    public void OCorteQueTiraTrabalhoApontaOGargalo()
    {
        // Presa na GPU: cortar o código do jogo pela metade não muda o quadro, porque os dois trabalham ao mesmo tempo.
        PlacarDeCortes p = Placar(Cena(10f, 28f), Cena(10f, 28f), ("código", Cena(5f, 28f)), ("sombra", Cena(9f, 21f)), ("pixels", Cena(10f, 11f)));
        Assert.That(p.Veredito(), Is.EqualTo("gargalo: pixels; depois sombra"), "o gargalo, do corte maior para o menor");
        Assert.That(p.ToString(), Does.Contain("normal: 28.0 ms").And.Contain("corte de código: 28.0 ms (0%)").And.Contain("corte de pixels: 11.0 ms (-61%)"), "o placar de cada corte");
    }

    [Test]
    public void SemCorteQueMudeNaoHaGargalo() =>
        Assert.That(Placar(Cena(10f, 28f), Cena(10f, 28f), ("pixels", Cena(10f, 24f))).Veredito(), Does.StartWith("nenhum corte muda"), "14% a menos virou gargalo");

    [Test]
    public void AparelhoQueEsquentouNoMeioAnulaAConta() =>
        Assert.That(Placar(Cena(10f, 28f), Cena(10f, 35f), ("pixels", Cena(10f, 11f))).Veredito(), Does.Contain("deixe o aparelho esfriar"), "a cena normal mudou no meio do teste, e a conta valeu");

    [Test]
    public void SemMedidaDaGpuValeOTempoDoQuadro() =>
        Assert.That(Placar(Cena(10f, -1f), Cena(10f, -1f), ("pixels", Cena(10f, -1f, 16.67f))).Veredito(), Is.EqualTo("gargalo: pixels"), "sem a GPU, o corte que derrubou o quadro passou em branco");

    // A GPU sumiu só na medida do corte. Comparar 28 ms de trabalho com 33,3 ms de quadro diria que cortar piora.
    [Test]
    public void FaltouAGpuEmUmaMedidaEARegraMudaEmTodas()
    {
        PlacarDeCortes p = Placar(Cena(10f, 28f), Cena(10f, 28f), ("pixels", Cena(10f, -1f, 16.67f)), ("sombra", Cena(9f, 20f, 33.33f)));
        Assert.That(p.Veredito(), Is.EqualTo("gargalo: pixels"), "misturou trabalho com tempo de quadro na mesma conta");
        Assert.That(p.ToString(), Does.StartWith("normal: 33.3 ms por quadro, porque a GPU não foi informada\n").And.Contain("corte de pixels: 16.7 ms (-50%)"), "o placar não diz qual régua usou");
    }
}
