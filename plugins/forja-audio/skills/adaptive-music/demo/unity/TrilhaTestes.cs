using System;
using System.Collections.Generic;
using NUnit.Framework;

// Testes da lógica: rodam com dotnet test aqui, e na Unity como Edit Mode (os .asmdef estão em unity-workflow: o de testes só enxerga código que também tem o dele).
// O relógio do áudio é imitado: anda em blocos de 1024 amostras a 48 kHz, como AudioSettings.dspTime.
public class TrilhaTestes
{
    const int Exploracao = 0, Combate = 1, Vitoria = 2;
    const double Margem = 0.15, DuracaoDaVitoria = 0.9;

    // Joga com o estado que estado(t) devolve e anota quando cada trecho entra. A 240 BPM em 4/4, um compasso dura 1 s, como no teste de Godot.
    static List<(int trecho, double quando, double agendado)> Jogar(double segundos, int fps, Func<double, int> estado, double pedirVitoria = -1, double inicio = 100, bool semEspera = false)
    {
        var trocas = new List<(int, double, double)>(); var agenda = new Agenda(Exploracao, new Compasso(inicio, 240, 4));
        int deUmaVez = -1; bool pediu = false; var calma = new Calma();
        if (semEspera) calma.espera = 0f;
        for (int q = 0; q < segundos * fps; q++)
        {
            double t = (double)q / fps, agora = inicio + Math.Floor(t * 48000 / 1024) * 1024 / 48000;
            agenda.Passo(agora);
            if (pedirVitoria >= 0 && t >= pedirVitoria && !pediu) { deUmaVez = Vitoria; pediu = true; }
            calma.Passo(estado(t), 1f / fps);
            int quer = deUmaVez >= 0 ? deUmaVez : calma.Trecho;
            if (agenda.Atual == Vitoria && agenda.Livre) { agenda.Marcar(estado(t), 240, 4, agenda.Inicio + DuracaoDaVitoria); trocas.Add((agenda.Proximo, agenda.Troca - inicio, agora - inicio)); calma.Voltar(estado(t)); }
            else if (agenda.Pedir(quer, 240, 4, agora, Margem)) { trocas.Add((quer, agenda.Troca - inicio, agora - inicio)); deUmaVez = -1; }
        }
        return trocas;
    }

    [TestCase(30)] [TestCase(60)] [TestCase(144)]
    public void OCombateEntraNoCompasso(int fps)
    {
        var trocas = Jogar(4, fps, t => t >= 0.74 ? Combate : Exploracao);
        Assert.That(trocas.Count, Is.EqualTo(1), "uma mudança de estado virou mais de uma troca");
        Assert.That(trocas[0].quando, Is.EqualTo(1.0).Within(1e-9), "o combate não entrou no compasso");
        Assert.That(Jogar(4, fps, t => t >= 0.95 ? Combate : Exploracao)[0].quando, Is.EqualTo(2.0).Within(1e-9), "agendou sem antecedência"); // faltam só 50 ms para o compasso
    }

    [Test]
    public void OProximoCompassoSempreDaTempoENuncaPassaDeUm()
    {
        foreach (double inicio in new[] { 0.0, 12.3456, 86400.0 }) foreach (double bpm in new[] { 87.0, 120.0, 174.0 })
        {
            var c = new Compasso(inicio, bpm, 4);
            for (int i = 0; i < 2000; i++)
            {
                double agora = inicio + i * 0.0371, quando = c.Proximo(agora, Margem), n = (quando - inicio) / c.duracao;
                Assert.That(n, Is.EqualTo(Math.Round(n)).Within(1e-6), "fora do compasso");
                Assert.That(quando - agora, Is.InRange(Margem - 1e-9, Margem + c.duracao + 1e-6), "agendou sem antecedência");
            }
        }
        Assert.That(new Compasso(0, 120, 4).duracao, Is.EqualTo(2.0), "120 BPM em 4/4 dá compasso de 2 s");
    }

    // O jogador entra e sai do combate 10 vezes em 1 minuto: 3 s dentro, 3 s fora.
    [TestCase(30)] [TestCase(144)]
    public void EntrarESairDoCombateNaoViraSirene(int fps)
    {
        var trocas = Jogar(75, fps, t => t < 60 && t % 6 < 3 ? Combate : Exploracao);
        Assert.That(trocas.Count, Is.EqualTo(2), "a música virou sirene: trocas de trecho com 10 combates em 1 minuto");
        Assert.That(trocas[0].quando, Is.LessThan(2.01), "o combate demorou a entrar");
        Assert.That(trocas[1].quando - 57, Is.InRange(5.0, 10.0), "segundos até a calma voltar, depois do último combate");
    }

    // Sem a espera da calma, para forçar uma troca por compasso.
    [TestCase(30)] [TestCase(144)]
    public void EstadoQuePiscaTrocaNoMaximoUmaVezPorCompasso(int fps)
    {
        var trocas = Jogar(10, fps, t => t < 9 && (int)(t * 20) % 2 == 1 ? Combate : Exploracao, semEspera: true); // muda a cada 50 ms
        Assert.That(trocas.Count, Is.GreaterThan(4), "o estado que pisca não chegou à agenda");
        for (int i = 1; i < trocas.Count; i++) Assert.That(trocas[i].quando - trocas[i - 1].quando, Is.GreaterThanOrEqualTo(1.0 - 1e-9), "duas trocas no mesmo compasso");
        for (int i = 1; i < trocas.Count; i++) Assert.That(trocas[i].agendado, Is.GreaterThanOrEqualTo(trocas[i - 1].quando + 0.25 - 1e-9), "agendou um trecho que ainda estava sumindo");
    }

    [TestCase(30)] [TestCase(60)] [TestCase(144)]
    public void VitoriaEntraNoCompassoEDevolveAMusica(int fps)
    {
        var trocas = Jogar(6, fps, t => t >= 0.4 && t < 2.5 ? Combate : Exploracao, pedirVitoria: 2.5);
        Assert.That(trocas.Count, Is.EqualTo(3), "a música não voltou depois da vitória");
        Assert.That((trocas[1].trecho, trocas[2].trecho), Is.EqualTo((Vitoria, Exploracao)), "a música não voltou depois da vitória");
        Assert.That(trocas[1].quando, Is.EqualTo(3.0).Within(1e-9), "a vitória não entrou no compasso");
        Assert.That(trocas[2].quando, Is.EqualTo(3.0 + DuracaoDaVitoria).Within(1e-9), "a música não voltou no instante em que a vitória acaba");
        Assert.That(trocas[2].quando - trocas[2].agendado, Is.GreaterThan(Margem), "a volta foi agendada em cima da hora");
    }

    [Test]
    public void OTrechoAnteriorSomeEmUmaBatida()
    {
        var a = new Agenda(Exploracao, new Compasso(0, 120, 4)); // uma batida dura 0,5 s
        a.Pedir(Combate, 174, 4, 0.1, Margem);
        Assert.That(a.Passo(1.99), Is.EqualTo(-1)); Assert.That(a.Atual, Is.EqualTo(Exploracao), "trocou antes da hora");
        a.Passo(2.0);
        Assert.That(a.Atual, Is.EqualTo(Combate), "não trocou na hora");
        Assert.That(a.GanhoDaSaida(2.25), Is.EqualTo(0.5f).Within(1e-6f), "o trecho anterior não some em uma batida");
        Assert.That(a.Passo(2.49), Is.EqualTo(-1), "parou o trecho antes de ele sumir");
        Assert.That(a.Passo(2.51), Is.EqualTo(Exploracao), "o trecho que sumiu não foi parado");
        a.Pedir(Exploracao, 120, 4, 2.6, Margem);
        Assert.That(a.Troca, Is.EqualTo(2.0 + 60.0 / 174 * 4).Within(1e-9), "a grade não seguiu o BPM do trecho novo");
    }

    [TestCase(30)] [TestCase(144)]
    public void TensaoSobeEm1SegundoEDesceEm6(int fps)
    {
        var x = new Tensao(); int q = 0;
        while (x.Valor < 1f && q < 9999) { x.Passo(1f, 1f / fps); q++; }
        Assert.That((float)q / fps, Is.EqualTo(1f).Within(1.5f / fps), "a tensão não sobe em 1 s");
        for (q = 0; x.Valor > 0f && q < 9999; q++) x.Passo(0f, 1f / fps);
        Assert.That((float)q / fps, Is.EqualTo(6f).Within(1.5f / fps), "a tensão não desce em 6 s");
    }

    [Test]
    public void GanhoDasCamadas()
    {
        var x = new Tensao { sobe = 0.001f };
        Assert.That((x.Ganho(0f, 0f), x.Ganho(0f, 1f), x.Ganho(0.5f, 1f)), Is.EqualTo((1f, 0f, 0f)), "sem tensão, só a base toca");
        x.Passo(0.5f, 1f);
        Assert.That(Tensao.EmDb(x.Ganho(0f, 1f)), Is.EqualTo(-6.02f).Within(0.01f), "meia tensão não deixa a camada 6 dB mais baixa");
        Assert.That(x.Ganho(0.5f, 1f), Is.EqualTo(0f), "a camada de tensão entrou antes da hora");
        x.Passo(1f, 1f);
        Assert.That((x.Ganho(0f, 0f), x.Ganho(0f, 1f), x.Ganho(0.5f, 1f)), Is.EqualTo((1f, 1f, 1f)), "com tensão máxima, falta camada");
        Assert.That(Tensao.EmDb(0f), Is.EqualTo(-80f), "ganho zero precisa virar -80 dB");
    }

    [Test]
    public void LoopQueNaoFechaEmCompassosEAcusado()
    {
        var c = new Compasso(0, 120, 4);
        Assert.That(Math.Abs(c.Sobra(16.0)), Is.LessThan(1e-9), "loop certo acusado");
        Assert.That(c.Sobra(16.039), Is.EqualTo(0.039).Within(1e-9), "loop de MP3 com 39 ms a mais não foi acusado");
        Assert.That(c.Sobra(15.98), Is.EqualTo(-0.02).Within(1e-9), "loop curto não foi acusado");
    }
}
