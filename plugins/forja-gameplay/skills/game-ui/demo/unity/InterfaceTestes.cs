using System;
using System.Collections.Generic;
using NUnit.Framework;
using UnityEngine;

public class InterfaceTestes
{
    [Test]
    public void FecharAsOpcoesNaoDespausa()
    {
        var p = new Pilha<string>();
        p.Abrir("pausa");
        p.Abrir("opcoes", "botao-opcoes");
        Assert.IsFalse(p.Visivel("pausa"), "a tela nova não cobriu a de baixo");
        p.Voltar();
        Assert.IsTrue(p.Pausado, "fechar as opções despausou o jogo com o menu de pausa ainda aberto");
        Assert.AreEqual("botao-opcoes", p.Topo.Foco, "voltar perdeu o botão de origem");
    }

    [Test]
    public void PerguntaPorCima()
    {
        var p = new Pilha<string>(); int cancelou = 0;
        p.Abrir("pausa");
        p.Abrir("apagar?", null, sobre: true, aoCancelar: () => cancelou++);
        Assert.IsTrue(p.Visivel("pausa") && p.Visivel("apagar?"), "a janela escondeu a tela de baixo");
        p.Voltar();
        Assert.AreEqual(1, cancelou, "fechar a pergunta com B não cancelou");
        p.Abrir("apagar?", null, sobre: true, aoCancelar: () => cancelou++);
        p.Voltar(true);
        Assert.AreEqual(1, cancelou, "confirmar também cancelou");
    }

    [Test]
    public void OJogoEsperaSoltarOBotao()
    {
        var p = new Pilha<string>();
        p.Abrir("pausa");
        Assert.IsFalse(p.Quadro(false), "o jogo voltou com o menu aberto");
        p.Voltar();
        Assert.IsFalse(p.Quadro(true) || p.Livre, "o jogo voltou com o botão ainda apertado");
        Assert.IsTrue(p.Quadro(false) && p.Livre, "o jogo não voltou depois de soltar o botão");
        Assert.IsFalse(p.Quadro(false), "o jogo volta mais de uma vez");
        p.Abrir("titulo", fixa: true, semPausa: true);
        p.Voltar();
        Assert.IsTrue(p.Topo != null && !p.Pausado, "B fechou a tela de título, ou ela pausou o jogo");
        int cancelou = 0;
        p.Abrir("sair?", null, sobre: true, aoCancelar: () => cancelou++);
        p.FecharTudo();
        Assert.IsTrue(p.Topo == null && cancelou == 1, "o botão Jogar não fechou a tela de título, ou deixou uma pergunta sem resposta");
    }

    [Test]
    public void OPuloPresoNaoSeguraAVolta()
    {
        var a = new BotaoDoMenu(); var esc = new BotaoDoMenu();
        a.Preso(true, false);                                                    // o pulo, antes da pausa
        Assert.IsFalse(a.Preso(true, true) || esc.Preso(false, true), "o A preso desde antes da pausa contou como do menu");
        Assert.IsTrue(esc.Preso(true, true) && esc.Preso(true, true), "o jogo voltou com o Esc que fechou o menu ainda apertado");
        Assert.IsFalse(a.Preso(true, true) || esc.Preso(false, true), "quem pausou no meio do pulo ficou sem o jogo até soltar o botão");
        a.Preso(false, true);
        Assert.IsTrue(a.Preso(true, true), "o A apertado no menu não segurou a volta: ele viraria pulo");
    }

    [Test]
    public void ATelaQueAbreSozinhaEspera()
    {
        var p = new Pilha<string>();
        p.Abrir("fim", fixa: true, espera: 0.7f);
        Assert.IsTrue(p.Esperando && !p.Passou(0.4f), "a tela de fim aceitou o último pulo");
        Assert.IsTrue(p.Passou(0.4f) && !p.Esperando, "a tela de fim nunca aceita botão");
        Assert.IsFalse(p.Passou(0.4f), "a espera acaba mais de uma vez");
    }

    [TestCase(1280, 720, 1f, 1f, 1f)]
    [TestCase(3440, 1440, 1f, 1f, 2f)]
    [TestCase(1170, 2532, 2.875f, 1f, 2.875f)]   // 460 dpi: 407 dp de largura
    [TestCase(1280, 800, 1f, 1.5f, 1.5f)]
    [TestCase(1170, 2532, 2.875f, 1.5f, 3.25f)]  // a opção para em 360 unidades de largura
    public void Unidade(float w, float h, float densidade, float opcao, float esperado) =>
        Assert.AreEqual(esperado, Escala.Unidade(w, h, densidade, opcao), 1e-3f, "a escala saiu do combinado");

    [Test]
    public void MargensDoRecorte()
    {
        // Celular em pé de 1170x2532: 177 pixels de recorte em cima e 102 da barra embaixo, medidos a partir de baixo, como a Unity entrega.
        var m = Escala.Margens(new Rect(0, 102, 1170, 2253), 1170, 2532, 3f);
        Assert.AreEqual(59f, m.cima, 0.01f, "o recorte de cima foi parar embaixo");
        Assert.AreEqual(34f, m.baixo, 0.01f, "a barra de baixo foi parar em cima");
        Assert.AreEqual(24f, m.esquerda, 0.01f, "sem recorte, sumiu a margem mínima");
    }

    [Test]
    public void BarraDoMesmoTamanhoEmQualquerDistancia()
    {
        foreach (float d in new[] { 5f, 20f, 40f })
        {
            float alturaNoMundo = 20f * Escala.NoMundo(d, 60f, 20f, 0.012f), telaNoMundo = 2f * d * (float)Math.Tan(Math.PI / 6);
            Assert.AreEqual(0.012f, alturaNoMundo / telaNoMundo, 1e-5f, "a barra muda de tamanho com a distância");
        }
    }

    [Test]
    public void OpcoesValemNaHoraESobrevivem()
    {
        var disco = new Dictionary<string, float> { ["volume"] = 9f, ["tremor"] = float.NaN };
        var regras = new Dictionary<string, (float, float, float)> { ["volume"] = (0.8f, 0f, 1f), ["tremor"] = (1f, 0f, 1f), ["letra"] = (1f, 0.8f, 1.5f) };
        float Ler(string k, float padrao) => disco.TryGetValue(k, out var v) ? v : padrao;
        var o = new Opcoes(regras, Ler);
        Assert.AreEqual(1f, o["volume"], "valor velho fora da faixa passou");
        Assert.AreEqual(1f, o["tremor"], "valor estragado passou");
        var ouvido = new List<string>();
        o.Mudou += (k, v) => ouvido.Add($"{k}={v}");
        o.AplicarTudo();
        Assert.AreEqual(3, ouvido.Count, "ao abrir, nem toda opção foi aplicada");
        ouvido.Clear();
        o.Mudar("volume", 0.25f);
        Assert.AreEqual("volume=0.25", string.Join(",", ouvido), "mudar a opção não valeu na hora");
        Assert.AreEqual(9f, disco["volume"], "gravou a cada passo do controle deslizante");
        int gravou = 0;
        Assert.IsTrue(o.Salvar((k, v) => { disco[k] = v; gravou++; }));
        Assert.AreEqual(1, gravou, "gravou opção que ninguém mudou");
        Assert.AreEqual(0.25f, new Opcoes(regras, Ler)["volume"], "a opção não sobreviveu ao fechar");
        Assert.IsFalse(o.Salvar((k, v) => gravou++), "gravou de novo sem mudança");
    }
}
