// trecho: vida-testes
using NUnit.Framework;

public class VidaTestes
{
    [TestCase(30)] [TestCase(60)] [TestCase(144)]
    public void InvulneravelDuraOMesmoEmQualquerTaxa(int fps)
    {
        var vida = new Vida(maxima: 100, invulneravel: 0.5f);
        int golpes = 0;
        for (int quadro = 0; quadro < fps * 2; quadro++) // 2 s encostado no inimigo
        {
            if (vida.Ferir(10)) golpes++;
            vida.Passo(1f / fps);
        }
        Assert.That(golpes, Is.EqualTo(4), "golpes em 2 s, com 0,5 s de invulnerabilidade");
    }

    [Test]
    public void MorreUmaVezSo()
    {
        var vida = new Vida(maxima: 10, invulneravel: 0f);
        int avisos = 0;
        vida.Morreu += () => avisos++;
        vida.Ferir(999);
        vida.Ferir(999);
        Assert.That(vida.Atual, Is.EqualTo(0), "vida não pode ficar negativa");
        Assert.That(avisos, Is.EqualTo(1), "avisos de morte");
    }

    [Test]
    public void CuraTemLimiteENaoRessuscita()
    {
        var vida = new Vida(maxima: 10, invulneravel: 0f);
        vida.Ferir(3);
        vida.Curar(50);
        Assert.That(vida.Atual, Is.EqualTo(10), "cura acima do máximo");
        vida.Ferir(10);
        vida.Curar(5);
        Assert.That(vida.Atual, Is.EqualTo(0), "cura depois da morte");
    }
}
// fim: vida-testes
