using System;
using NUnit.Framework;

// Testes da lógica: rodam com dotnet test aqui, e na Unity como Edit Mode (os .asmdef estão em unity-workflow: o de testes só enxerga código que também tem o dele).
public class PuloTestes
{
    // Joga um pulo inteiro sobre um chão em y = 0 e devolve altura, tempo até o topo, tempo total e quantas vezes saiu do chão.
    // Com atrasado, "no chão" chega um passo depois, como em Rigidbody2D.IsTouching. Com segundo, aperta outra vez nesse instante.
    static (float altura, float topo, float total, int saidas) Jogar(Pulo p, int hz, Func<float, bool> segura, float teto = 99f, bool atrasado = false, float segundo = 0f)
    {
        float dt = 1f / hz, y = 0f, altura = 0f, topo = 0f, total = 0f; int saidas = 0; bool noChao = true, noChaoAntes = true;
        p.Passo(true, false, dt);
        p.Apertar();
        for (int i = 0; i < hz * 3; i++)
        {
            bool antes = noChao, leitura = atrasado ? noChaoAntes : noChao;
            if (segundo > 0f && i == (int)Math.Round(segundo * hz)) p.Apertar();
            y += p.Passo(leitura, segura(i * dt), dt);
            noChaoAntes = noChao;
            if (y > teto) { y = teto; p.BaterNoTeto(); }
            noChao = y <= 0f && p.Velocidade <= 0f;
            if (antes && !noChao) saidas++;
            if (y > altura) { altura = y; topo = (i + 1) * dt; }
            if (noChao) { y = 0f; if (total == 0f) total = (i + 1) * dt; }
        }
        return (altura, topo, total, saidas);
    }

    [TestCase(30)] [TestCase(60)] [TestCase(144)] [TestCase(240)]
    public void AlturaETempoSaemIguaisEmQualquerTaxa(int hz)
    {
        var r = Jogar(new Pulo(), hz, _ => true);
        Assert.That(r.altura, Is.EqualTo(2.2f).Within(0.02f), "altura do pulo");
        Assert.That(r.topo, Is.EqualTo(0.36f).Within(1.01f / hz), "tempo até o topo");
        Assert.That(r.total, Is.EqualTo(0.64f).Within(2.01f / hz), "tempo do pulo inteiro");
    }

    [TestCase(30)] [TestCase(60)] [TestCase(240)]
    public void SoltarCedoEncurtaOPulo(int hz)
    {
        var r = Jogar(new Pulo(), hz, t => t == 0f); // solta no segundo passo
        Assert.That(r.altura, Is.InRange(0.68f, 0.7f + 12.3f / hz), "altura do pulo curto"); // no passo do aperto ainda sobe a 12,2 m/s
    }

    [Test]
    public void ToleranciaDeBordaValeDepoisDeSairDoChao()
    {
        bool PulaDepoisDe(float espera)
        {
            var p = new Pulo(); const float dt = 1f / 100f;
            p.Passo(true, false, dt);
            for (float t = 0f; t < espera - dt / 2f; t += dt) p.Passo(false, false, dt);
            p.Apertar(); p.Passo(false, true, dt);
            return p.Velocidade > 0f;
        }
        Assert.That(PulaDepoisDe(0.06f), Is.True, "tolerância de borda");
        Assert.That(PulaDepoisDe(0.20f), Is.False, "tolerância de borda não pode durar para sempre");
    }

    [Test]
    public void BotaoApertadoCedoPulaAoPousar()
    {
        bool PulaPousandoDepoisDe(float espera)
        {
            var p = new Pulo(); const float dt = 1f / 100f;
            for (int i = 0; i < 50; i++) p.Passo(false, false, dt); // caindo há meio segundo
            p.Apertar();
            for (float t = 0f; t < espera - dt / 2f; t += dt) p.Passo(false, true, dt);
            p.Passo(true, true, dt);
            return p.Velocidade > 0f;
        }
        Assert.That(PulaPousandoDepoisDe(0.08f), Is.True, "memória do botão");
        Assert.That(PulaPousandoDepoisDe(0.20f), Is.False, "memória do botão não pode durar para sempre");
    }

    [Test]
    public void ApertarDeNovoNoArNaoPulaOutraVez([Values(30, 50, 60, 120)] int hz, [Values(0.04f, 0.06f, 0.10f)] float segundo, [Values] bool atrasado) =>
        Assert.That(Jogar(new Pulo(), hz, _ => true, atrasado: atrasado, segundo: segundo).altura, Is.EqualTo(2.2f).Within(0.02f), "apertar de novo no ar deu pulo duplo");

    [Test]
    public void DepoisDoTetoEDoPousoVoltaAoNormal()
    {
        var p = new Pulo(); const float dt = 1f / 60f; float y = 0f;
        p.Passo(true, false, dt); p.Apertar();
        while (y < 0.5f) y += p.Passo(y <= 0f, true, dt);
        p.BaterNoTeto();
        Assert.That(p.Passo(false, true, dt), Is.LessThan(0f), "bateu no teto e ficou parado no ar");
        Assert.That(p.Pulando, Is.True, "no ar, o pulo ainda não acabou");
        p.Passo(true, true, dt);
        Assert.That(p.Pulando, Is.False, "pousou, e o pulo ainda não acabou"); // é o que liga de novo o "cola na rampa"
    }

    [TestCase(60)] [TestCase(240)]
    public void UmApertoDaUmPuloSoSobTetoBaixo(int hz) =>
        Assert.That(Jogar(new Pulo(), hz, _ => true, teto: 0.12f).saidas, Is.EqualTo(1), "um aperto virou mais de um pulo");

    [Test]
    public void QuedaTemLimite()
    {
        var p = new Pulo();
        for (int i = 0; i < 300; i++) p.Passo(false, false, 1f / 60f);
        Assert.That(p.Velocidade, Is.EqualTo(-22f), "velocidade máxima de queda");
    }
}
