using System;
using NUnit.Framework;

// Testes da lógica: rodam com dotnet test aqui, e na Unity como Edit Mode (os .asmdef estão em unity-workflow).
public class AnelDeQuadrosTestes
{
    static Quadro Um(float ms) => new Quadro { ms = ms };

    [Test]
    public void CheioGuardaOsUltimosNaOrdem()
    {
        var anel = new AnelDeQuadros(3);
        anel.Por(Um(1f));
        Assert.That((anel.Quantos, anel[0].ms), Is.EqualTo((1, 1f)), "o anel ainda não encheu, e já mudou a ordem");
        for (int i = 2; i <= 5; i++) anel.Por(Um(i));
        Assert.That((anel.Quantos, anel[0].ms, anel[1].ms, anel[2].ms), Is.EqualTo((3, 3f, 4f, 5f)), "cheio, o anel guarda os três últimos, do mais antigo para o mais novo");
    }

    [Test]
    public void GuardarQuadroNaoAlocaMemoria()
    {
        var anel = new AnelDeQuadros(1000); Quadro q = Um(16.67f);
        anel.Por(q);
        long antes = GC.GetAllocatedBytesForCurrentThread();
        for (int i = 0; i < 100000; i++) anel.Por(q);
        Assert.That(GC.GetAllocatedBytesForCurrentThread() - antes, Is.EqualTo(0), "bytes de lixo em 100 mil quadros");
    }
}
