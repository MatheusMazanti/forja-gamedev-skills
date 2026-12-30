using System;
using NUnit.Framework;

// Testes da lógica: rodam com dotnet test aqui, e na Unity como Edit Mode (os .asmdef estão em unity-workflow: o de testes só enxerga código que também tem o dele).
// Os números são os da tabela medida em scripts/impacto.mjs.
public class ImpactoTestes
{
    // Joga 1 s com um golpe no primeiro quadro, na ordem da Unity: a escala escrita em um quadro só vale no seguinte.
    static (float treme, float gira, float seguro, float baixo, float volume, float aosMeio) Golpear(int nivel, float forca = 1f, int fps = 60, bool noFixedUpdate = false)
    {
        var escala = new EscalaDoTempo(); var tremor = new Tremor { forca = forca }; var mola = new Mola(); NivelDeImpacto n = NivelDeImpacto.Todos[nivel];
        float dt = 1f / fps, timeScale = 1f, jogo = 0f, treme = 0f, gira = 0f, baixo = 1f, volume = 0f, aosMeio = 1f;
        void Golpe() { if (n.pausa > 0f) { escala.Golpear(n.pausa, 0); timeScale = escala.Passo(0f, 0); } tremor.Bater(n.trauma); mola.Chutar(n.chute); }
        for (int q = 0; q < fps; q++)
        {
            jogo += dt * timeScale;                       // Time.deltaTime já saiu calculado com a escala do quadro anterior
            if (q == 0 && noFixedUpdate) Golpe();         // o golpe em OnTriggerEnter vem antes do Update do Relogio
            timeScale = escala.Passo(dt, q);
            if (q == 0 && !noFixedUpdate) Golpe();        // e o golpe em um Update vem depois
            var (x, _, giro) = tremor.Passo(dt); var (y, lados) = mola.Passo(dt);
            treme = Math.Max(treme, Math.Abs(x)); gira = Math.Max(gira, Math.Abs(giro)); baixo = Math.Min(baixo, y); volume = Math.Max(volume, Math.Abs(lados * y * lados - 1f));
            if (q == fps / 2) aosMeio = x;
        }
        return (treme, gira, 1f - jogo, baixo, volume, aosMeio);
    }

    [TestCase(0, 0.0014f, 0f, 0.939f)] [TestCase(1, 0.019f, 0.063f, 0.848f)] [TestCase(2, 0.118f, 0.127f, 0.727f)]
    public void CadaNivelDaOsNumerosDaTabela(int nivel, float treme, float seguro, float baixo)
    {
        foreach (bool noFixedUpdate in new[] { false, true })
        {
            var r = Golpear(nivel, noFixedUpdate: noFixedUpdate);
            Assert.That(r.aosMeio, Is.EqualTo(0f), "meio segundo depois do golpe, a câmera ainda treme");
            Assert.That(r.treme, Is.EqualTo(treme).Within(treme * 0.1f), "maior tremor");
            Assert.That(r.seguro, Is.EqualTo(seguro).Within(0.002f), "segundos que o jogo segurou");
            Assert.That(r.baixo, Is.EqualTo(baixo).Within(0.005f), "altura mínima do alvo");
            Assert.That(r.volume, Is.LessThan(1e-5f), "o alvo mudou de volume");
        }
    }

    [TestCase(30)] [TestCase(60)] [TestCase(144)]
    public void APausaDuraOMesmoEmQualquerFps(int fps) =>
        Assert.That(Golpear(2, fps: fps).seguro, Is.EqualTo(0.12f).Within(1.1f / fps), "a pausa depende do FPS");

    [Test]
    public void ComATremorDesligadoACameraFicaParadaEOAlvoAindaReage()
    {
        var r = Golpear(2, forca: 0f);
        Assert.That(r.treme + r.gira, Is.EqualTo(0f), "com a opção em 0, a câmera tremeu");
        Assert.That(r.baixo, Is.LessThan(0.75f), "com a opção em 0, o alvo deixou de reagir");
    }

    [Test]
    public void GolpesSeguidosNaoSomamPausas()
    {
        var e = new EscalaDoTempo(); int lentos = 0;
        for (int q = 0; q < 120; q++) { if (q == 0 || q == 2) e.Golpear(0.08f, q); if (e.Passo(1f / 60f, q) < 1f) lentos++; }
        Assert.That(lentos, Is.InRange(6, 8), "as pausas somaram");
        Assert.That(e.Passo(1f / 60f, 200), Is.EqualTo(1f), "o tempo não voltou ao normal");
        e.Golpear(5f, 300); int preso = 0;
        for (int q = 301; e.Passo(1f / 60f, q) < 1f && preso < 999; q++) preso++;
        Assert.That(preso, Is.LessThanOrEqualTo(12), "uma pausa de 5 s prendeu o jogo");
    }

    [Test]
    public void MenuNoMeioDoGolpeNaoDeixaOJogoPreso()
    {
        var e = new EscalaDoTempo();
        e.Golpear(0.06f, 0); e.Passo(1f / 60f, 1); e.menu = true;
        for (int q = 2; q < 60; q++) Assert.That(e.Passo(1f / 60f, q), Is.EqualTo(0f), "com o menu aberto, o jogo andou");
        e.menu = false;
        Assert.That(e.Passo(1f / 60f, 60), Is.EqualTo(0.05f), "a pausa do golpe se perdeu no menu");
        for (int q = 61; q < 65; q++) e.Passo(1f / 60f, q);
        Assert.That(e.Passo(1f / 60f, 65), Is.EqualTo(1f), "depois do menu, o jogo ficou preso");
        e.cameraLenta = 0.3f;
        Assert.That(e.Passo(1f / 60f, 66), Is.EqualTo(0.3f), "a câmera lenta não vale fora do golpe");
        e.Golpear(0.06f, 67);
        Assert.That(e.Passo(1f / 60f, 68), Is.EqualTo(0.015f).Within(1e-6f), "em câmera lenta, o golpe acelerou o jogo");
    }

    [Test]
    public void ABatidaTremeSemPular()
    {
        var t = new Tremor(); t.Bater(1f); float antes = t.Passo(1f / 240f).x, salto = 0f; int voltas = 0;
        for (int i = 0; i < 119; i++) { float x = t.Passo(1f / 240f).x; salto = Math.Max(salto, Math.Abs(x - antes)); if (x * antes < 0f) voltas++; antes = x; }
        Assert.That(salto, Is.LessThan(0.06f), "o tremor pula de um quadro para o outro");
        Assert.That(voltas, Is.GreaterThan(5), "o tremor não vai e volta");
        for (int i = 0; i < 20; i++) t.Bater(0.6f);
        for (int i = 0; i < 240; i++) Assert.That(Math.Abs(t.Passo(1f / 240f).x), Is.LessThanOrEqualTo(t.maximo), "vinte golpes juntos passaram do tremor máximo");
        Assert.That(t.Passo(1f / 240f).x, Is.Zero, "1 s depois de vinte golpes, a câmera ainda treme");
    }

    [Test]
    public void AMolaNaoDependeDoFpsENaoExplode()
    {
        (float min, float fim) Rodar(int fps) { var m = new Mola(); m.Chutar(-3f); m.Chutar(-3f); float min = 1f, y = 1f; for (int i = 0; i < fps; i++) { y = m.Passo(1f / fps).y; min = Math.Min(min, y); } return (min, y); }
        var a = Rodar(30); var b = Rodar(144);
        Assert.That(a.min, Is.EqualTo(b.min).Within(0.02f), "a mola depende do FPS");
        Assert.That(a.min, Is.LessThan(0.83f), "a mola depende do FPS");
        Assert.That(a.fim, Is.EqualTo(1f).Within(0.01f), "a mola não voltou ao repouso");
        var doida = new Mola(); doida.Chutar(-99f);
        Assert.That(doida.Passo(0.05f).y, Is.EqualTo(0.5f), "o alvo virou panqueca");
        doida.Chutar(400f);
        Assert.That(doida.Passo(0.05f).y, Is.EqualTo(1.6f), "o alvo virou agulha");
    }
}
