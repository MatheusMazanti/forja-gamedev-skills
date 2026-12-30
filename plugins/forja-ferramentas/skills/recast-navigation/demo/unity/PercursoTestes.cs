using System;
using System.Collections.Generic;
using System.Linq;
using NUnit.Framework;
using UnityEngine;

// Testes da lógica: rodam com dotnet test aqui, e na Unity como Edit Mode.
public class PercursoTestes
{
    // Imita o NavMeshAgent em linha reta: o caminho leva 2 quadros para sair, e enquanto isso remainingDistance vale 0.
    sealed class Agente
    {
        public Percurso p = new Percurso();
        public Vector3 posicao;
        public float velocidade = 4f, limite = float.MaxValue; // limite: x em que o navmesh acaba (alvo além dele é caminho parcial)
        public int conta = 3;        // quadros até o caminho sair
        public bool preso, semMapa, gastaCaminho; // gastaCaminho: ao chegar, o agente fica sem caminho e remainingDistance volta a 0
        public readonly List<float> pedidos = new List<float>();
        public readonly List<Situacao> fases = new List<Situacao>();
        Vector3 destino; int espera = -1; bool temCaminho, aceito = true; float t;

        public void Rodar(int hz, float segundos, Func<float, Vector3> alvo, Action<float> cadaQuadro = null)
        {
            float dt = 1f / hz;
            for (int i = 0; i < Mathf.RoundToInt(hz * segundos); i++, t += dt)
            {
                if (espera > 0 && --espera == 0) temCaminho = true;
                Vector3 fim = new Vector3(Mathf.Min(destino.x, limite), destino.y, destino.z);
                bool pendente = espera > 0;
                var l = new Leitura { posicao = posicao, alvo = alvo(t), pendente = pendente, resta = pendente || !temCaminho ? 0f : Vector3.Distance(posicao, fim), parcial = temCaminho && !pendente && destino.x > limite, semCaminho = !aceito };
                if (p.Passo(l, dt)) { pedidos.Add(t); aceito = !semMapa; if (aceito) { destino = l.alvo; espera = conta; } } // sem mapa, SetDestination devolve falso
                if (fases.Count == 0 || fases[fases.Count - 1] != p.Agora) fases.Add(p.Agora);
                if (gastaCaminho && p.Agora == Situacao.Chegou && !pendente) temCaminho = false;
                if (!preso && temCaminho && !pendente && (p.Agora == Situacao.Andando || p.Agora == Situacao.Travou)) posicao = Vector3.MoveTowards(posicao, fim, velocidade * dt);
                cadaQuadro?.Invoke(t);
            }
        }
    }

    static Vector3 X(float x) => new Vector3(x, 0f, 0f);
    static readonly Situacao[] Normal = { Situacao.Calculando, Situacao.Andando, Situacao.Chegou };

    [TestCase(30)] [TestCase(60)] [TestCase(144)]
    public void ChegaUmaVezSoESoDepoisDeTerCaminho(int hz)
    {
        var a = new Agente(); float chegou = -1f;
        a.Rodar(hz, 10f, _ => X(10f), t => { if (chegou < 0f && a.p.Agora == Situacao.Chegou) chegou = t; });
        Assert.That(a.fases, Is.EqualTo(Normal), "fases do percurso"); // resta vale 0 antes de haver caminho: isso não é chegada
        Assert.That(a.pedidos.Count, Is.EqualTo(1), "alvo parado: um caminho basta");
        Assert.That(a.posicao.x, Is.InRange(9.4f, 9.4f + 4.1f / hz), "onde parou");
        Assert.That(chegou, Is.InRange(2.35f, 2.35f + 0.25f + 5f / hz), "tempo até chegar"); // 9,4 m a 4 m/s, mais a espera pelo primeiro caminho
    }

    [Test]
    public void EmpurraoPequenoNaBordaNaoFazTremer()
    {
        var a = new Agente(); a.Rodar(60, 5f, _ => X(10f));
        a.preso = true;
        a.Rodar(60, 5f, _ => X(10f), t => a.posicao = X(9.4f - 0.2f * Mathf.Abs(Mathf.Sin(t * 9f)))); // os vizinhos o empurram até 20 cm
        Assert.That(a.fases, Is.EqualTo(Normal), "tremeu na borda da chegada");
    }

    [TestCase(false)] [TestCase(true)]
    public void EmpurradoParaLongeVolta(bool gastaCaminho)
    {
        var a = new Agente { gastaCaminho = gastaCaminho }; a.Rodar(60, 5f, _ => X(10f));
        a.posicao = X(8f);
        a.Rodar(60, 2f, _ => X(10f));
        Assert.That(a.posicao.x, Is.GreaterThan(9.35f), "empurrado para longe, não voltou");
        Assert.That(a.p.Agora, Is.EqualTo(Situacao.Chegou));
    }

    [TestCase(30)] [TestCase(60)] [TestCase(144)]
    public void AlvoQueFogePedeNoMaximoQuatroCaminhosPorSegundo(int hz)
    {
        var a = new Agente(); a.Rodar(hz, 10f, t => X(10f + 6f * t));
        Assert.That(a.pedidos.Count, Is.InRange(38, 40), "caminhos em 10 s");
    }

    [Test]
    public void FilaDeCaminhosCheiaNaoParaOAgente()
    {
        var a = new Agente { conta = 24 }; // 0,4 s para o caminho sair, mais que os 0,25 s entre dois pedidos
        a.Rodar(60, 10f, t => X(10f + 3f * t));
        Assert.That(a.posicao.x, Is.GreaterThan(8f), "pediu outro caminho no meio da conta, e não andou");
    }

    [TestCase(30, 14)] [TestCase(60, 7)] [TestCase(144, 4)]
    public void CemAgentesNaoCalculamJuntos(int hz, int maximo)
    {
        var porQuadro = new Dictionary<float, int>();
        for (int i = 0; i < 100; i++)
        {
            var a = new Agente(); a.p.Comecar(i);
            a.Rodar(hz, 5f, t => X(10f + 6f * t)); // o alvo de todos anda ao mesmo tempo
            foreach (float t in a.pedidos) porQuadro[t] = porQuadro.TryGetValue(t, out int n) ? n + 1 : 1;
        }
        Assert.That(porQuadro.Values.Max(), Is.LessThanOrEqualTo(maximo), "caminhos no mesmo quadro");
    }

    [TestCase(30)] [TestCase(60)] [TestCase(144)]
    public void TravadoEmUmSegundo(int hz)
    {
        var a = new Agente(); a.p.Comecar(0);
        a.Rodar(hz, 1f, _ => X(20f));
        Assert.That(a.p.Agora, Is.EqualTo(Situacao.Andando));
        a.preso = true; Vector3 onde = a.posicao; float travou = -1f;
        a.Rodar(hz, 4f, _ => X(20f), t => { a.posicao = onde + X(0.1f * Mathf.Sin(t * 40f)); if (travou < 0f && a.p.Agora == Situacao.Travou) travou = t - 1f; }); // vibra 10 cm, sem sair do lugar
        Assert.That(travou, Is.InRange(0.85f, 1.15f), "tempo até contar como travado");
        Assert.That(a.pedidos.Count, Is.InRange(4, 5), "travado, tenta outro caminho uma vez por segundo");
        a.preso = false; a.Rodar(hz, 5f, _ => X(20f));
        Assert.That(a.p.Agora, Is.EqualTo(Situacao.Chegou), "solto, volta a andar");
    }

    [Test]
    public void MultidaoParaEmVoltaDoAlvo()
    {
        // 50 agentes de 0,5 m de raio encostados, com 5% de folga: quanto falta para o que ficou mais longe?
        var fila = new List<float>();
        for (int i = -9; i <= 9; i++) for (int j = -9; j <= 9; j++) fila.Add(1.05f * Mathf.Sqrt(i * i + j * j + i * j));
        float ultimo = fila.OrderBy(d => d).ElementAt(49);
        var a = new Agente(); a.p.grupo = 50;
        a.Rodar(60, 20f, _ => X(20f), _ => { if (a.posicao.x > 20f - ultimo) a.posicao = X(20f - ultimo); });
        Assert.That(a.fases, Is.EqualTo(Normal), $"o último da fila, a {ultimo:0.0} m, não parou em volta");
        a.Rodar(60, 2f, _ => X(19f));
        Assert.That(a.posicao.x, Is.GreaterThan(18.3f), "o alvo veio para perto, e quem estava na fila não andou");
    }

    [Test]
    public void SemAcessoParaNoPontoMaisProximoENaoDizQueChegou()
    {
        var a = new Agente { limite = 6f };
        a.Rodar(60, 10f, t => X(10f + 2f * Mathf.Sin(3f * t))); // o alvo anda no telhado
        Assert.That(a.fases, Does.Not.Contain(Situacao.Chegou), "disse que chegou a um alvo inalcançável");
        Assert.That(a.p.Agora, Is.EqualTo(Situacao.SemAcesso), "não avisou que o alvo é inalcançável");
        Assert.That(a.posicao.x, Is.InRange(5.4f, 6f), "ponto mais próximo");
        Assert.That(a.pedidos.Count, Is.LessThanOrEqualTo(11), "a busca sem saída passou de uma por segundo");
        a.limite = float.MaxValue; a.Rodar(60, 5f, _ => X(10f));
        Assert.That(a.p.Agora, Is.EqualTo(Situacao.Chegou), "abriram a porta, e ele não foi");
    }

    [Test]
    public void SemCaminhoTentaDeNovo()
    {
        var a = new Agente { semMapa = true };
        a.Rodar(60, 3f, _ => X(10f));
        Assert.That(a.p.Agora, Is.EqualTo(Situacao.SemCaminho), "caminho inválido");
        a.semMapa = false; a.Rodar(60, 5f, _ => X(10f));
        Assert.That(a.p.Agora, Is.EqualTo(Situacao.Chegou), "o navmesh ficou pronto, e ele não foi");
    }
}
