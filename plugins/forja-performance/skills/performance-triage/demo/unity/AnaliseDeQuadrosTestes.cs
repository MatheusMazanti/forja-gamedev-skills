using System;
using System.Globalization;
using System.Linq;
using NUnit.Framework;

// Os casos e os textos são os do autoteste de scripts/quadros.py: os dois precisam dar o mesmo diagnóstico para os mesmos tempos.
public class AnaliseDeQuadrosTestes
{
    static AnaliseDeQuadros Analisar(int n, int alvo, Func<int, float> ms, Func<int, Quadro> resto = null)
    {
        var anel = new AnelDeQuadros(n);
        for (int i = 0; i < n; i++)
        {
            Quadro q = resto?.Invoke(i) ?? new Quadro { principal = -1f, render = -1f, gpu = -1f, chamadas = -1, memoria = -1f };
            q.ms = ms(i);
            anel.Por(q);
        }
        return new AnaliseDeQuadros(anel, alvo);
    }
    static string Diz(AnaliseDeQuadros a) => string.Join(" | ", a.Diagnostico);

    [TestCase(30, 33.3)] [TestCase(60, 16.7)] [TestCase(120, 8.3)]
    public void OrcamentoDeCadaAlvo(int alvo, double ms)
    {
        AnaliseDeQuadros a = Analisar(600, alvo, i => i % 2 == 0 ? 0.80f * (float)ms : 0.70f * (float)ms);
        Assert.That(a.Orcamento, Is.EqualTo(ms).Within(0.05), "orçamento do alvo");
        Assert.That(a.Diagnostico[0], Is.EqualTo("dentro do orçamento"), "com 20% de folga, foi acusado de lento");
        Assert.That(Diz(Analisar(600, alvo, i => 2f * (float)ms)), Does.Contain(FormattableString.Invariant($"lento o tempo todo: falta cortar {ms:F1} ms")), "o dobro do orçamento é lento o tempo todo");
    }

    [TestCase(60, 24f, 16, "lento em parte do tempo: 6%")] [TestCase(60, 24f, 60, "picos: 1.7%")] [TestCase(60, 18.5f, 5, "lento em parte do tempo: 20%")]
    [TestCase(30, 45f, 25, "picos: 4.0%")] [TestCase(120, 33.33f, 10, "lento em parte do tempo: 10%")]
    public void CaudaLentaAparece(int alvo, float lento, int umEm, string espera) =>
        Assert.That(Diz(Analisar(1200, alvo, i => i % umEm == 3 ? lento : 1000f / alvo)), Does.StartWith(espera), "a cauda lenta sumiu na média");

    // No limitador de FPS, o quadro depois do lento sai mais curto e a média fica na batida. O balanço do VSync vai até 3,5 ms a 60 FPS.
    [TestCase(60, 19.7f, "dentro do orçamento")] [TestCase(120, 9.9f, "dentro do orçamento")] [TestCase(30, 38.5f, "lento em parte do tempo: 10%")] [TestCase(120, 11.5f, "lento em parte do tempo: 10%")] [TestCase(60, 21f, "lento em parte do tempo: 10%")]
    public void BalancoDoVSyncNaoELentidao(int alvo, float atrasado, string espera)
    {
        float batida = 1000f / alvo;
        Assert.That(Diz(Analisar(1200, alvo, i => i % 10 == 3 ? atrasado : i % 10 == 4 ? 2 * batida - atrasado : batida)), Does.StartWith(espera), "o balanço do VSync");
    }

    // Dez quadros perdidos em 1200 puxam a média para cima. Eles não entram nela: senão o balanço dos outros viraria lentidão.
    [Test]
    public void QuadroPerdidoNaoEstragaAContaDoBalanco() =>
        Assert.That(Analisar(1200, 60, i => i % 120 == 7 ? 33.33f : i % 10 == 3 ? 18.9f : i % 10 == 4 ? 14.43f : 16.67f).Diagnostico[0], Does.StartWith("engasgos"), "o balanço do VSync virou lentidão por causa de dez quadros perdidos");

    [Test]
    public void EngasgosComESemRitmo()
    {
        AnaliseDeQuadros gc = Analisar(1200, 60, i => i % 120 == 60 ? 43f : 13f);
        Assert.That(gc.Engasgos, Is.EqualTo(10), "número de engasgos");
        Assert.That(Diz(gc), Does.Contain("engasgos em intervalo regular"), "engasgo com ritmo é tarefa periódica");
        Assert.That(Diz(Analisar(1200, 60, i => new[] { 50, 77, 600, 1100 }.Contains(i) ? 53f : 13f)), Does.Contain("engasgos irregulares"), "engasgo sem ritmo não é tarefa periódica");
        Assert.That(Diz(Analisar(1200, 60, i => i % 200 == 7 ? 33.33f : 16.67f)), Does.StartWith("engasgos em intervalo regular"), "um quadro perdido no VSync é engasgo");
        Assert.That(Analisar(1200, 60, i => i % 50 == 7 ? 30f : 20f).Engasgos, Is.EqualTo(0), "jogo lento que balança de 20 para 30 ms não engasga");
        Assert.That(Analisar(1200, 60, i => i % 50 == 7 ? 12f : 5f).Engasgos, Is.EqualTo(0), "12 ms cabem em 16,7: não é engasgo, mesmo sendo o dobro dos outros");
        Assert.That(gc.PiorUmPorCento, Is.EqualTo((10 * 43 + 2 * 13) / 12.0).Within(0.01), "média do 1% pior");
        Assert.That(gc.Media, Is.EqualTo(13.25).Within(0.01), "média");
    }

    // Dez minutos a 60 FPS. O aparelho aguenta quatro, e vai perdendo velocidade até o fim.
    static AnaliseDeQuadros DezMinutos(Func<float, Quadro> resto) => Analisar(36000, 60, i => 13f * (1f + 0.6f * Math.Max(0f, i / 36000f - 0.4f)), i => resto(i / 36000f));

    [Test]
    public void OQueFezOTempoPiorar()
    {
        Quadro Igual(float t) => new Quadro { chamadas = 180, memoria = 700f, principal = 6f, render = 3f, gpu = 12f };
        Assert.That(Diz(DezMinutos(Igual)), Does.Contain("piora com o tempo").And.Contain("aquecimento, se o jogo fez a mesma coisa"), "o aquecimento não apareceu");
        Assert.That(Diz(DezMinutos(t => { Quadro q = Igual(t); q.chamadas = 180 + (int)(200 * t); return q; })), Does.Contain("as chamadas de desenho foram de 205 para 355"), "objetos que não somem saíram como aquecimento");
        Assert.That(Diz(DezMinutos(t => { Quadro q = Igual(t); q.memoria = 700f + 400f * t; return q; })), Does.Contain("a memória foi de 750 para 1050 MB: vazamento"), "vazamento saiu como aquecimento");
        Assert.That(Diz(DezMinutos(t => new Quadro { chamadas = -1, memoria = -1f })), Does.Contain("sem contadores para dizer qual dos três"), "sem contador, inventou o motivo da piora");
        Assert.That(Diz(Analisar(36000, 60, i => i < 18000 ? 13f : 14.3f)), Does.Not.Contain("piora"), "10% de diferença não é piora");
    }

    [Test]
    public void QuemSeguraOQuadro()
    {
        string Diz33(float principal, float render, float gpu) => Analisar(600, 60, i => 33.33f, i => new Quadro { principal = principal, render = render, gpu = gpu, chamadas = 1, memoria = 1f }).Diagnostico.Last();
        Assert.That(Diz33(9f, 6f, 27f), Is.EqualTo("quem segura: GPU, com 27.0 ms de 16.7"), "a GPU segura");
        Assert.That(Diz33(9f, 21f, 12f), Is.EqualTo("quem segura: CPU, na thread de render, com 21.0 ms de 16.7"), "a thread de render segura");
        Assert.That(Diz33(24f, 6f, 12f), Is.EqualTo("quem segura: CPU, na thread principal, com 24.0 ms de 16.7"), "a thread principal segura");
        Assert.That(Diz33(7f, 4f, 9f), Does.StartWith("não é lentidão, é limite: o trabalho cabe em 9.0 ms, e sai um quadro a cada 33.3 ms"), "o limite de 30 FPS do celular saiu como lentidão");
        Assert.That(Diz33(7f, 4f, 15.5f), Does.StartWith("o trabalho cabe por pouco: GPU, com 15.5 ms de 16.7"), "trabalho de 15,5 ms perde a vez da tela, e saiu como limite");
        Assert.That(Diz33(-1f, -1f, -1f), Does.StartWith("sem CPU e GPU separadas"), "sem medida, inventou um culpado");
    }

    [Test]
    public void SemAGpuOTextoAvisa()
    {
        string Diz(float ms, float principal) => Analisar(600, 60, i => ms, i => new Quadro { principal = principal, render = 4f, gpu = -1f }).Diagnostico.Last();
        Assert.That(Diz(33.33f, 7f), Does.StartWith("a CPU cabe: CPU, na thread principal, com 7.0 ms de 16.7"), "sem a GPU, não dá para culpar o limite");
        Assert.That(Analisar(600, 60, i => 16.67f, i => new Quadro { principal = 7f, render = 4f, gpu = -1f }).ToString(), Does.Contain("principal 7.0 | render 4.0 | GPU ? ms"), "a falta de medida saiu como -1 ms");
        Assert.That(Diz(16.67f, 7f), Does.StartWith("em dia").And.Contain("A GPU não foi informada"), "o jogo está em dia, e o texto escondeu que falta a GPU");
        Assert.That(Diz(33.33f, 24f), Does.StartWith("quem segura: CPU, na thread principal, com 24.0 ms").And.Contain("A GPU não foi informada"), "a CPU passa do orçamento, e o texto escondeu que falta a GPU");
    }

    // No iPhone, gpu_ms conta os buracos entre as fases da GPU, e passa do tempo do quadro em um jogo cravado em 60 FPS.
    [Test]
    public void QuadroEmDiaNaoTemCulpado() =>
        Assert.That(Diz(Analisar(600, 60, i => 16.67f, i => new Quadro { principal = 7f, render = 4f, gpu = 18f })), Is.EqualTo("dentro do orçamento | em dia. O maior trabalho é GPU, com 18.0 ms de 16.7"), "jogo em dia saiu com culpado");

    // A mediana é a dos quadros bons. A GPU atrasa em um quadro, e o tempo que estica é o do seguinte: por isso as duas colunas não são lidas na mesma linha.
    [TestCase(10, 24f, "lento em parte do tempo: 10%", "quem segura os quadros lentos: GPU, com 24.0 ms de 16.7")]
    [TestCase(60, 28f, "picos: 1.7%", "quem segura os quadros lentos: GPU, com 28.0 ms de 16.7")]
    [TestCase(10, 9f, "lento em parte do tempo: 10%", "os quadros lentos não têm trabalho a mais")]
    public void QuemSeguraSoOsQuadrosLentos(int umEm, float gpu, string caso, string espera)
    {
        AnaliseDeQuadros a = Analisar(1200, 60, i => i % umEm == 3 ? 33.33f : 16.67f, i => new Quadro { principal = 8f, render = 5f, gpu = i % umEm == 2 ? gpu : 9f });
        Assert.That(a.Diagnostico[0], Does.StartWith(caso), "o caso do teste mudou");
        Assert.That(a.Diagnostico.Last(), Does.StartWith(espera), "a mediana escondeu quem segura os quadros lentos");
        Assert.That((a.Principal, a.Render, a.Gpu, a.Trabalho), Is.EqualTo((8.0, 5.0, 9.0, 9.0)), "o placar usa as medianas, e não os quadros lentos");
    }

    // Um engasgo de carga é o pior quadro, mas não é o problema de sempre.
    [TestCase(10, 100, "quem segura os quadros lentos: GPU, com 24.0 ms")]
    [TestCase(50, 1200, "quem segura os quadros lentos: GPU, com 24.0 ms")]
    public void OEngasgoNaoEscondeOProblemaDeSempre(int umEm, int cargaEm, string espera) =>
        Assert.That(Analisar(1200, 60, i => i % cargaEm == 60 ? 70f : i % umEm == 3 ? 33.33f : 16.67f, i => new Quadro { principal = i % cargaEm == 60 ? 65f : 8f, render = 5f, gpu = i % umEm == 3 ? 24f : 9f }).Diagnostico.Last(),
            Does.StartWith(espera), "o engasgo da carga levou a culpa");

    // A documentação avisa: a GPU pode deixar de responder em alguns quadros.
    [Test]
    public void GpuQueRespondeSoAsVezesContaPeloQueRespondeu() =>
        Assert.That(Analisar(600, 60, i => 33.33f, i => new Quadro { principal = 9f, render = 6f, gpu = i % 3 == 0 ? 27f : -1f }).Gpu, Is.EqualTo(27), "o quadro sem resposta entrou na conta da GPU");

    [Test]
    public void QuemSeguraOEngasgoRaro() => // quatro em 1200: nem o p99 vê
        Assert.That(Diz(Analisar(1200, 60, i => i % 300 == 60 ? 60f : 13f, i => new Quadro { principal = i % 300 == 60 ? 55f : 6f, render = 4f, gpu = i == 900 ? 400f : 9f })), // e uma vez a GPU respondeu bobagem
            Is.EqualTo("engasgos em intervalo regular: coleta de lixo ou tarefa periódica | quem segura os quadros lentos: CPU, na thread principal, com 55.0 ms de 16.7"), "o engasgo raro ficou sem culpado");

    [Test]
    public void ORelatorioSaiComPontoEmAparelhoEmPortugues()
    {
        var virgula = (CultureInfo)CultureInfo.InvariantCulture.Clone();
        virgula.NumberFormat.NumberDecimalSeparator = ",";
        CultureInfo.CurrentCulture = virgula;
        Assert.That(Analisar(600, 60, i => 25f).ToString(), Does.StartWith("600 quadros, orçamento de 16.7 ms\nmédia 25.0 | p50 25.0"), "o relatório muda com o idioma do aparelho, e não bate com o quadros.py");
    }
}
