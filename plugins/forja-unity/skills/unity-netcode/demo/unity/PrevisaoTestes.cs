using System;
using System.Collections.Generic;
using NUnit.Framework;
using UnityEngine;

// Cliente e servidor de verdade, com uma rede de mentira no meio. Rodam com dotnet test aqui, e na Unity como Edit Mode.
public class PrevisaoTestes
{
    static readonly Vector3 Origem = Vector3.zero;

    // Chão em y = 0 e, se pedida, uma parede em x. É o papel do CharacterController no jogo.
    static Func<Vector3, Vector3, Vector3> Mundo(float parede = 1e9f) => (de, quanto) =>
        new Vector3(Mathf.Min(de.x + quanto.x, parede), Mathf.Max(de.y + quanto.y, 0f), de.z + quanto.z);

    sealed class Partida
    {
        public float ping = 0.15f, variacao = 0.02f, perda = 0.1f, paredeDoServidor = 1e9f;
        public double quedaDe = -1, quedaAte = -1;
        public int semente = 1;
        public Vector3 empurraoEm; public double empurraoAos = -1;

        public float maiorCorrecao, maiorSalto;
        public int travados;
        public double obedeceuAos = -1;
        public Previsao cliente; public Autoridade servidor;

        // Relógio de 1 ms: física a 50 por segundo, rede a 30, tela a 60.
        public Partida Jogar(double segundos, Func<double, Vector2> controle)
        {
            var sorte = new System.Random(semente);
            var ida = new List<(double chega, int numero, sbyte[] eixos)>();
            var volta = new List<(double chega, int confirmado, Estado estado)>();
            cliente = new Previsao(default); servidor = new Autoridade(default, 0);
            var aqui = Mundo(); var la = Mundo(paredeDoServidor);
            double chegada() => ping / 2 + sorte.NextDouble() * variacao;
            int ms = (int)(segundos * 1000), fisica = 0, rede = 0, quadro = 0;
            for (int m = 0; m <= ms; m++)
            {
                double t = m / 1000.0;
                for (int i = 0; i < ida.Count; i++) if (ida[i].chega <= t)
                {
                    int antes = servidor.Confirmado;
                    servidor.Receber(ida[i].numero, ida[i].eixos, t, la);
                    if (obedeceuAos < 0 && t >= quedaAte && servidor.Confirmado > antes) obedeceuAos = t;
                    ida.RemoveAt(i--);
                }
                if (empurraoAos >= 0 && t >= empurraoAos) { var e = servidor.Estado; e.posicao += empurraoEm; servidor.Impor(e); empurraoAos = -1; }
                for (int i = 0; i < volta.Count; i++) if (volta[i].chega <= t)
                {
                    Vector3 antes = cliente.Atual.posicao, vistaAntes = cliente.Mostrar(1f, 0f);
                    cliente.Receber(volta[i].confirmado, volta[i].estado, aqui);
                    float correcao = (cliente.Atual.posicao - antes).magnitude;
                    maiorCorrecao = Mathf.Max(maiorCorrecao, correcao);
                    if (correcao < 3f) maiorSalto = Mathf.Max(maiorSalto, (cliente.Mostrar(1f, 0f) - vistaAntes).magnitude);
                    volta.RemoveAt(i--);
                }
                if (m >= fisica * 20) { fisica++; if (!cliente.Andar(controle(t), aqui)) travados++; }
                if (m >= rede * 1000.0 / 30) // o Tick da rede: o cliente manda os comandos, o servidor manda o estado
                {
                    rede++;
                    bool fora = t >= quedaDe && t < quedaAte;
                    var (numero, eixos) = cliente.Pacote();
                    if (!fora && sorte.NextDouble() >= perda) ida.Add((t + chegada(), numero, eixos));
                    if (!fora && sorte.NextDouble() >= perda) volta.Add((t + chegada(), servidor.Confirmado, servidor.Estado));
                }
                if (m >= quadro * 1000.0 / 60) { quadro++; cliente.Mostrar(1f, 1f / 60f); }
            }
            return this;
        }
        public float Diferenca => (cliente.Atual.posicao - servidor.Estado.posicao).magnitude;
    }

    static Vector2 VaiEVem(double t) => new Vector2((int)t % 2 == 0 ? 1f : -1f, 0.5f);
    static Vector2 Correr(double t) => new Vector2(1f, 0f);

    [Test]
    public void OComandoApareceNoMesmoPasso()
    {
        var c = new Previsao(default);
        c.Andar(new Vector2(1f, 0f), Mundo());
        Assert.That(c.Atual.posicao.x, Is.GreaterThan(0f), "o comando não apareceu na hora");
    }

    [Test]
    public void VelocidadeEAceleracaoSaoAsDoTexto()
    {
        var c = new Previsao(default);
        for (int i = 1; i <= 5; i++) c.Andar(new Vector2(3f, 4f), Mundo());
        Assert.That(new Vector2(c.Atual.velocidade.x, c.Atual.velocidade.z).magnitude, Is.EqualTo(8f).Within(0.05f), "velocidade máxima em 0,1 s, também na diagonal");
        Assert.That(c.Atual.velocidade.y, Is.EqualTo(0f), "o chão não segurou a queda");
    }

    [Test]
    public void RedeRuimNaoMexeNoJogadorLocal()
    {
        for (int semente = 1; semente <= 10; semente++)
        {
            var p = new Partida { semente = semente }.Jogar(10, VaiEVem);
            Assert.That(p.maiorCorrecao, Is.LessThan(0.001f), "correção sem motivo com 150 ms de ping e 10% de perda");
            Assert.That(p.travados, Is.EqualTo(0), "travou o controle com a rede só ruim");
        }
    }

    [Test]
    public void SoTravaQuandoOPingPassaDoReenvio()
    {
        Assert.That(new Partida { ping = 0.35f, perda = 0.05f }.Jogar(10, VaiEVem).travados, Is.EqualTo(0), "travou o controle com 350 ms de ping");
        Assert.That(new Partida { ping = 0.5f, perda = 0f }.Jogar(10, VaiEVem).travados, Is.GreaterThan(0), "com 500 ms de ping o reenvio não cobre a ida e a volta, e o texto avisa");
    }

    [Test]
    public void ParedeQueSoOServidorConheceCorrigeSemPulo()
    {
        var p = new Partida { perda = 0f, paredeDoServidor = 3f }.Jogar(3, Correr);
        Assert.That(p.maiorCorrecao, Is.GreaterThan(0.2f), "a parede do servidor não corrigiu o cliente");
        Assert.That(p.maiorSalto, Is.LessThan(0.001f), "a malha pulou na hora da correção");
    }

    [Test]
    public void EmpurraoDoServidorChegaNoCliente()
    {
        var p = new Partida { empurraoEm = new Vector3(0f, 0f, 2f), empurraoAos = 1 }.Jogar(4, t => t < 3 ? Correr(t) : Vector2.zero);
        Assert.That(p.cliente.Atual.posicao.z, Is.EqualTo(2f).Within(0.01f), "o empurrão do servidor se perdeu");
        Assert.That(p.maiorSalto, Is.LessThan(0.001f), "a malha pulou na hora da correção");
    }

    [Test]
    public void ACorrecaoSomeEmUmQuartoDeSegundo()
    {
        foreach (int fps in new[] { 20, 60, 240 })
        {
            var c = new Previsao(default);
            c.Receber(0, new Estado { posicao = new Vector3(1f, 0f, 0f) }, Mundo());
            Assert.That(c.Mostrar(1f, 0f).x, Is.EqualTo(0f).Within(0.001f), "a malha pulou na hora da correção");
            Vector3 v = Origem;
            for (int i = 0; i < fps / 4; i++) v = c.Mostrar(1f, 1f / fps);
            Assert.That(v.x, Is.EqualTo(0.95f).Within(0.01f), "95% da correção em 0,25 s");
            c.Receber(0, new Estado { posicao = new Vector3(20f, 0f, 0f) }, Mundo());
            Assert.That(c.Mostrar(1f, 0f).x, Is.EqualTo(20f).Within(0.001f), "teleporte não pode deslizar pelo mapa");
        }
    }

    [Test]
    public void QuedaDeDoisSegundosTravaEVoltaSemPuxao()
    {
        var p = new Partida { ping = 0.12f, perda = 0.05f, quedaDe = 3, quedaAte = 5 }.Jogar(10, t => t < 9 ? Correr(t) : Vector2.zero);
        Assert.That(p.travados, Is.InRange(60, 110), "o controle não travou depois de 0,5 s sem resposta");
        Assert.That(p.maiorCorrecao, Is.LessThan(0.001f), "puxão depois da queda de 2 s");
        Assert.That(p.obedeceuAos - 5, Is.EqualTo(0.061).Within(0.005), "o servidor demorou a voltar a obedecer");
        Assert.That(p.Diferenca, Is.LessThan(0.001f), "cliente e servidor terminaram em lugares diferentes");
    }

    [Test]
    public void EstadoVelhoNaoVoltaNoTempo()
    {
        var c = new Previsao(default); var s = new Autoridade(default, 0);
        for (int i = 0; i < 10; i++) c.Andar(new Vector2(1f, 0f), Mundo());
        var (n, eixos) = c.Pacote(); s.Receber(n, eixos, 0.2, Mundo());
        c.Receber(s.Confirmado, s.Estado, Mundo());
        Vector3 certo = c.Atual.posicao;
        c.Receber(0, default, Mundo());
        Assert.That(c.Atual.posicao.x, Is.EqualTo(certo.x), "um estado fora de ordem puxou o jogador para trás");
    }

    // Os outros jogadores: o servidor manda 30 posições por segundo de alguém a 8 m/s, e elas chegam fora do ritmo.
    static float MaiorPassoNaTela(bool interpolar, double perda, int semente)
    {
        var sorte = new System.Random(semente);
        var chegando = new List<(double chega, double tempo, Vector3 p)>();
        for (int i = 0; i < 300; i++) if (sorte.NextDouble() >= perda) chegando.Add((i / 30.0 + 0.075 + sorte.NextDouble() * 0.02, i / 30.0, new Vector3(8f * i / 30f, 0f, 0f)));
        var passado = new Interpolador(); Vector3 crua = Origem, antes = Origem; float maior = 0f; bool comecou = false;
        for (int q = 0; q < 600; q++)
        {
            double t = q / 60.0;
            foreach (var c in chegando.FindAll(c => c.chega <= t)) { passado.Guardar(c.tempo, c.p); crua = c.p; }
            chegando.RemoveAll(c => c.chega <= t);
            // O ServerTime do cliente fica meio ping e 0,05 s atrás do servidor.
            Vector3 p = crua;
            if (interpolar && !passado.Em(t - 0.075 - 0.05 - Interpolador.Atraso, out p)) continue;
            if (comecou && t > 1 && t < 9) maior = Mathf.Max(maior, (p - antes).magnitude);
            antes = p; comecou = true;
        }
        return maior;
    }

    [Test]
    public void OsOutrosAndamSemSolavanco()
    {
        for (int semente = 1; semente <= 3; semente++)
        {
            Assert.That(MaiorPassoNaTela(true, 0, semente), Is.EqualTo(8f / 60f).Within(0.002f), "solavanco com a interpolação");
            Assert.That(MaiorPassoNaTela(false, 0, semente), Is.EqualTo(0.267f).Within(0.002f), "sem interpolação deveria dar solavanco");
        }
    }

    [Test]
    public void InterpoladorNaoInventaNemDeslizaNoTeleporte()
    {
        var i = new Interpolador();
        Assert.That(i.Em(0, out _), Is.False, "inventou posição antes de chegar alguma");
        i.Guardar(1.0, new Vector3(1f, 0f, 0f)); i.Guardar(1.1, new Vector3(2f, 0f, 0f)); i.Guardar(1.05, new Vector3(9f, 0f, 0f));
        i.Em(1.05, out Vector3 meio); Assert.That(meio.x, Is.EqualTo(1.5f).Within(0.001f), "posição entre duas fotos");
        i.Em(5.0, out Vector3 fim); Assert.That(fim.x, Is.EqualTo(2f), "sem foto nova, ele espera parado");
        i.Guardar(1.2, new Vector3(50f, 0f, 0f));
        i.Em(1.19, out Vector3 antes); Assert.That(antes.x, Is.EqualTo(2f), "deslizou pelo mapa em um teleporte");
        i.Em(1.2, out Vector3 depois); Assert.That(depois.x, Is.EqualTo(50f), "não chegou ao destino do teleporte");
    }
}
