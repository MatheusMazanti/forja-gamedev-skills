using System;
using NUnit.Framework;
using UnityEngine;

// O servidor contra um cliente que mente. A régua é um jogador honesto correndo 10 s.
public class AutoridadeTestes
{
    static Vector3 Mundo(Vector3 de, Vector3 quanto) => new Vector3(de.x + quanto.x, Mathf.Max(de.y + quanto.y, 0f), de.z + quanto.z);
    static sbyte[] Frente(int comandos) { var e = new sbyte[comandos * 2]; for (int i = 0; i < comandos; i++) e[2 * i] = 127; return e; }

    static float Correr(int porPasso)
    {
        var s = new Autoridade(default, 0);
        for (int q = 1; q <= 500; q++) s.Receber(q * porPasso, Frente(porPasso), q * 0.02, Mundo);
        return s.Estado.posicao.x;
    }

    [Test]
    public void MandarMaisComandosNaoCorreMais()
    {
        float honesto = Correr(1), apressado = Correr(5);
        Assert.That(honesto, Is.EqualTo(79.7f).Within(0.1f), "metros do jogador honesto em 10 s");
        Assert.That(apressado, Is.EqualTo(84.3f).Within(0.1f), "mandar 5 vezes mais comandos acelerou o jogador");
    }

    [Test]
    public void FicarParadoNaoJuntaCredito()
    {
        var s = new Autoridade(default, 0);
        for (int k = 1; k <= 200; k++) s.Receber(k * 25, Frente(25), 60, Mundo); // um minuto calado e 5.000 comandos de uma vez
        Assert.That(s.Estado.posicao.x, Is.EqualTo(4.5f).Within(0.1f), "um minuto parado virou crédito para uma rajada");
    }

    [Test]
    public void PacoteRepetidoNaoAndaDeNovo()
    {
        var s = new Autoridade(default, 0);
        var umaVez = new Autoridade(default, 0); umaVez.Receber(4, Frente(4), 0.08, Mundo);
        s.Receber(3, Frente(3), 0.06, Mundo); s.Receber(3, Frente(3), 0.12, Mundo); s.Receber(2, Frente(2), 0.18, Mundo);
        s.Receber(4, Frente(4), 0.24, Mundo); // três repetidos e um novo
        Assert.That(s.Confirmado, Is.EqualTo(4), "o comando novo que veio junto dos repetidos se perdeu");
        Assert.That(s.Estado.posicao.x, Is.EqualTo(umaVez.Estado.posicao.x), "comando repetido andou de novo");
    }

    [Test]
    public void BuracoGrandeNaoTravaOJogador()
    {
        var s = new Autoridade(default, 0);
        s.Receber(1, Frente(1), 0.02, Mundo); float x = s.Estado.posicao.x;
        s.Receber(200, Frente(25), 4, Mundo);
        Assert.That(s.Confirmado, Is.EqualTo(200), "um buraco na sequência travou o jogador");
        Assert.That(s.Estado.posicao.x, Is.GreaterThan(x + 1f), "um buraco na sequência travou o jogador");
    }

    [Test]
    public void ComandoRecusadoTambemEConfirmado()
    {
        var s = new Autoridade(default, 0); var c = new Previsao(default);
        for (int k = 1; k <= 60; k++) // o cliente roda a física 5 vezes mais rápido que o relógio
        {
            for (int v = 0; v < 5; v++) c.Andar(new Vector2(1f, 0f), Mundo);
            var (n, eixos) = c.Pacote(); s.Receber(n, eixos, k * 0.02, Mundo); c.Receber(s.Confirmado, s.Estado, Mundo);
        }
        Assert.That(c.Atual.posicao.x, Is.EqualTo(s.Estado.posicao.x).Within(0.001f), "o cliente acelerado seguiu andando sozinho na tela dele");
    }

    // Solta o jogador a 10 m do chão e devolve a altura depois de 1,7 s: os 0,9 s da queda, a folga de 0,6 s e 0,2 s de sobra.
    static float Altura(Func<int, int> comandosAteOPasso)
    {
        var s = new Autoridade(new Estado { posicao = new Vector3(0f, 10f, 0f) }, 0);
        for (int q = 1; q <= 85; q++) { int n = comandosAteOPasso(q); s.Receber(n, Frente(Math.Min(n, 25)), q * 0.02, Mundo); s.Passar(Mundo); }
        return s.Estado.posicao.y;
    }

    [Test]
    public void QuemParaDeMandarNaoFlutua()
    {
        Assert.That(Altura(q => Math.Min(q, 5)), Is.EqualTo(0f), "quem parou de mandar comandos ficou no ar");
        Assert.That(Altura(q => 1 + q / 25), Is.EqualTo(0f), "um comando a cada 0,5 s virou queda em câmera lenta");
    }

    [Test]
    public void SilencioNoChaoNaoMudaNada()
    {
        var s = new Autoridade(default, 0);
        for (int n = 1; n <= 20; n++) s.Receber(n, Frente(n), n * 0.02, Mundo);
        Estado antes = s.Estado;
        for (int q = 0; q < 500; q++) s.Passar(Mundo);
        Assert.That(s.Estado.posicao, Is.EqualTo(antes.posicao), "o servidor andou sozinho com um jogador no chão");
        Assert.That(s.Estado.velocidade, Is.EqualTo(antes.velocidade), "a volta da rede daria um puxão");
    }

    [Test]
    public void SilencioNaoSoltaQuemEstaPreso()
    {
        var s = new Autoridade(new Estado { posicao = new Vector3(0f, 1f, 0f), parado = true }, 0);
        for (int q = 0; q < 100; q++) s.Passar(Mundo);
        s.Receber(25, Frente(25), 2, Mundo);
        Assert.That(s.Estado.posicao.x, Is.EqualTo(0f), "o morto se soltou parando de mandar comandos");
    }

    [Test]
    public void SilencioNoChaoNaoGastaAFolgaDoProximoPulo()
    {
        foreach (int calado in new[] { 28, 100 }) // 0,56 s e 2 s sem rede, no chão
        {
            var s = new Autoridade(default, 0); int n = 0;
            for (int q = 0; q < calado; q++) s.Passar(Mundo);
            for (int q = 0; q < 10; q++) { n++; s.Receber(n, Frente(1), 5 + n * 0.02, Mundo); s.Passar(Mundo); }
            s.Impor(new Estado { posicao = new Vector3(0f, 10f, 0f) });
            for (int q = 0; q < 5; q++) s.Passar(Mundo); // 0,1 s de atraso comum, agora no ar
            Assert.That(s.Estado.posicao.y, Is.EqualTo(10f), "um atraso comum derrubou quem tinha ficado calado no chão");
        }
    }

    [Test]
    public void PacoteEstragadoNaoFazNada()
    {
        var s = new Autoridade(default, 0);
        s.Receber(1, null, 0.1, Mundo); s.Receber(1, new sbyte[3], 0.1, Mundo); s.Receber(0, new sbyte[0], 0.1, Mundo); s.Receber(int.MinValue, Frente(3), 0.1, Mundo);
        Assert.That(s.Confirmado, Is.EqualTo(0), "pacote estragado mexeu no jogador");
    }

    [Test]
    public void NenhumParDeBytesPassaDaMaxima()
    {
        var s = new Autoridade(default, 0); var tudo = new sbyte[50];
        for (int i = 0; i < 50; i++) tudo[i] = -128; // a diagonal inteira, no menor valor que o byte guarda
        s.Receber(25, tudo, 1, Mundo);
        Assert.That(new Vector2(s.Estado.velocidade.x, s.Estado.velocidade.z).magnitude, Is.EqualTo(8f).Within(0.001f), "um par de bytes passou da velocidade máxima");
    }
}
