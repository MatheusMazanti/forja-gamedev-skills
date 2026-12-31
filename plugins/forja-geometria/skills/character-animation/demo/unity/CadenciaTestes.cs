using System;
using NUnit.Framework;

// Testes da lógica: rodam com dotnet test aqui, e na Unity como Edit Mode (os .asmdef estão em unity-workflow: o de testes só enxerga código que também tem o dele).
public class CadenciaTestes
{
    static Cadencia Estavel(float velocidade)
    {
        var c = new Cadencia();
        for (int i = 0; i < 120; i++) c.Passo(velocidade, 1f / 60f);
        return c;
    }

    // Toca os dois clipes vizinhos no mesmo tempo normalizado, como a Blend Tree, e mede a que velocidade o pé apoiado recua.
    static float RecuoDoPe(Cadencia c)
    {
        int i = c.Mistura <= c.velocidades[1] ? 1 : 2;
        float w = (c.Mistura - c.velocidades[i - 1]) / (c.velocidades[i] - c.velocidades[i - 1]);
        double Pe(double fase, int clipe) => -c.velocidades[clipe] * c.duracoes[clipe] * fase; // posição na fase, com o pé no chão
        double dt = 1e-3, ciclo = ((1 - w) * c.duracoes[i - 1] + w * c.duracoes[i]) / c.Passada, f0 = 0.1, f1 = f0 + dt / ciclo;
        double Misturado(double f) => (1 - w) * Pe(f, i - 1) + w * Pe(f, i);
        return (float)((Misturado(f0) - Misturado(f1)) / dt);
    }

    [TestCase(0.1f)] [TestCase(0.5f)] [TestCase(1.2f)] [TestCase(1.5f)] [TestCase(2f)] [TestCase(2.75f)] [TestCase(4f)] [TestCase(6f)]
    public void OPeRecuaNaVelocidadeDoCorpo(float velocidade) =>
        Assert.That(RecuoDoPe(Estavel(velocidade)), Is.EqualTo(velocidade).Within(0.01f * velocidade), "o pé não recua na velocidade do corpo");

    [TestCase(0.9f, 1.5f, 0.6f)] [TestCase(1.5f, 1.5f, 1f)] [TestCase(6.4f, 4f, 1.6f)] [TestCase(9f, 4f, 1.6f)]
    public void PassadaFicaNosLimitesDaSkill(float velocidade, float mistura, float passada)
    {
        var c = Estavel(velocidade);
        Assert.That(c.Mistura, Is.EqualTo(mistura).Within(0.001f), "mistura errada");
        Assert.That(c.Passada, Is.EqualTo(passada).Within(0.001f), "passada fora de 0,6 a 1,6");
    }

    [Test]
    public void ParadoOClipeTocaNaVelocidadeNormal()
    {
        var c = Estavel(0f);
        Assert.That(c.Passada, Is.EqualTo(1f), "parado, o clipe de respirar mudou de velocidade");
        Assert.That(c.Mistura, Is.EqualTo(0f).Within(1e-4f), "parado, a mistura não voltou a zero");
    }

    [Test]
    public void SuavizarNaoDependeDoFps()
    {
        float Rodar(int fps) { float v = 0f; for (int i = 0; i < fps; i++) v = Cadencia.Suavizar(v, 1f, 0.1f, 1f / fps); return v; }
        Assert.That(Rodar(30), Is.EqualTo(Rodar(144)).Within(1e-5f), "suavização depende do FPS");
        Assert.That(Cadencia.Suavizar(0f, 1f, 0.1f, 0.1f), Is.EqualTo(0.5f).Within(1e-6f), "a meia-vida não leva à metade do caminho");
    }

    [Test]
    public void AoPararAMisturaChegaAZero()
    {
        var c = Estavel(4f);
        for (int i = 0; i < 60; i++) c.Passo(0f, 1f / 60f);
        Assert.That(c.Mistura, Is.EqualTo(0f), "parado há 1 s, o clipe de andar ainda tem peso, e o evento de passo dele dispara");
    }

    // Andar e correr misturados: o pé esquerdo toca 0,05 s mais tarde no clipe de correr, em ciclos de 0,5 s, como no teste de Godot.
    [Test]
    public void UmSomPorApoioDoPe()
    {
        var filtro = new FiltroDePasso(); int sons = 0;
        for (int volta = 0; volta < 3; volta++) foreach (float t in new[] { 0.20f, 0.25f }) if (filtro.Deixa("e", 0.5f, volta * 0.5f + t)) sons++;
        Assert.That(sons, Is.EqualTo(3), "o passo tocou em dobro na mistura");
        Assert.That(filtro.Deixa("d", 0.5f, 1.26f), Is.True, "um pé calou o outro");
        Assert.That(filtro.Deixa("e", 0.05f, 9f), Is.False, "um clipe com 5% do peso tocou o passo");
        Assert.That(filtro.Deixa("e", 0.95f, 9.02f), Is.True, "o clipe sem peso calou o que aparece");
    }
}
