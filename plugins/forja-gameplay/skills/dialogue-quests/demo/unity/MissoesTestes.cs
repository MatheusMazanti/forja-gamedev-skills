using System;
using System.Collections.Generic;
using System.Linq;
using NUnit.Framework;

public class MissoesTestes
{
    int engrenagens, pagos; bool espaco;
    Memoria m; Missoes q;
    [SetUp] public void Comecar() { engrenagens = pagos = 0; espaco = true; Montar(); }
    void Montar(Dictionary<string, int> valores = null, Dictionary<string, Feita> feitas = null, params DefMissao[] defs)
    {
        m = new Memoria(valores); m.Fontes.Add(nome => nome.Equals("engrenagem") ? engrenagens : (int?)null);
        q = new Missoes(defs.Length > 0 ? defs : Exemplos.Ler<DefMissao[]>("missoes.json"), m, feitas);
    }
    bool Pagar(Premio p) { if (!espaco) return false; foreach (var par in p.leva) engrenagens -= par.Value; pagos++; return true; }
    string Novas() { string s = string.Join(" ", q.Novas.Select(x => x.que)); q.Novas.Clear(); return s; }
    string Feitos(string id) => string.Join(" ", q.EtapaDe(id).objetivos.Select(o => q.Progresso(id, o)));

    [Test] public void DoAceiteAoPremio()
    {
        Assert.That(q.Estado("estrada") + q.Aceitar("estrada") + q.Aceitar("peca") + q.Aceitar("peca") + m.Ler("peca.achar"), Is.EqualTo("bloqueadaFalseTrueFalse1"), "pré-requisito ou aceite");
        Assert.That(q.Entregar("peca", Pagar), Is.False, "entregou missão que não estava pronta");
        engrenagens = 3; q.Atualizar(); q.Atualizar();
        Assert.That(Novas(), Is.EqualTo("aceita pronta"), "avisou que ficou pronta zero ou duas vezes");
        engrenagens = 2; q.Atualizar();
        Assert.That(q.Estado("peca"), Is.EqualTo("ativa"), "vendeu a peça e a missão continuou pronta");
        engrenagens = 3; espaco = false;
        Assert.That(q.Entregar("peca", Pagar) + q.Estado("peca"), Is.EqualTo("Falsepronta"), "a mochila cheia perdeu o prêmio, ou a missão");
        espaco = true;
        Assert.Throws<InvalidOperationException>(() => q.Entregar("peca", _ => throw new InvalidOperationException()));
        Assert.That(q.Estado("peca"), Is.EqualTo("pronta"), "um erro ao pagar perdeu a missão");
        q.Entregar("peca", p => { q.Entregar("peca", Pagar); return Pagar(p); }); // o prêmio dispara outra entrega
        q.Entregar("peca", Pagar);
        Assert.That(pagos, Is.EqualTo(1), "vezes que o prêmio saiu");
        Assert.That(q.Estado("peca") + q.Estado("estrada") + engrenagens, Is.EqualTo("entreguedisponivel0"), "a entrega não abriu a próxima");
    }

    [Test] public void OQueJaFoiFeitoESave()
    {
        engrenagens = 3; q.Aceitar("peca");
        Assert.That(q.Estado("peca"), Is.EqualTo("pronta"), "o que a pessoa já carregava não valeu");
        q.Entregar("peca", Pagar);
        q.Registrar("matou:lobo", 4); q.Registrar("acendeu:fogueira", 2); m.Somar("falou:oficina");
        q.Aceitar("estrada");
        Assert.That(Feitos("estrada"), Is.EqualTo("0 2"), "só as fogueiras valem de antes");
        q.Registrar("matou:lobo", 4);
        var salvas = Exemplos.Ida(q.Feitas);
        Montar(Exemplos.Ida(m.Valores), salvas.Reverse().ToDictionary(p => p.Key, p => p.Value));
        Assert.That(Feitos("estrada"), Is.EqualTo("4 2"), "o progresso não voltou do save");
        Assert.That(string.Join(" ", q.Diario().Select(d => d.def.id + ":" + d.estado)), Is.EqualTo("peca:entregue estrada:ativa"), "a ordem do diário mudou");
        q.Registrar("matou:lobo");
        Assert.That(q.EtapaDe("estrada").id + q.Estado("estrada"), Is.EqualTo("avisarativa"), "não passou para a segunda etapa, ou a conversa de antes contou");
        q.Registrar("falou:oficina");
        Assert.That(q.Entregar("estrada", Pagar), Is.True, "segundo prêmio");
    }

    [Test] public void EventosDaConversa()
    {
        var cobrados = new List<int>(); bool Caixa(Premio p) { cobrados.Add(p.moedas); return cobrados.Count < 2; }
        q.Aceitar("peca");
        string Dizer(string e, Func<Premio, bool> pagar) => q.Evento(e, pagar)?.ToString() ?? "outro";
        Assert.That(string.Join(" ", new[] { "aceitar:peca", "entregar:estrada", "entregar:peca", "cobrar:5", "cobrar:6", "cobrar:-7", "cobrar", "dormir" }.Select(e => Dizer(e, Caixa))), Is.EqualTo("False False False True False False False outro"), "a conversa mandou um evento que foi recusado, e a resposta saiu errada");
        Assert.That(cobrados, Is.EqualTo(new[] { -5, -6 }), "moedas cobradas");
        engrenagens = 3; espaco = false;
        Assert.That(Dizer("entregar:peca", Pagar) + q.Estado("peca"), Is.EqualTo("Truepronta"), "mochila cheia é assunto da conversa, e não um evento errado");
        // Etapas que já estavam cumpridas passam todas no aceite, na mesma chamada.
        Etapa E(string id) => new Etapa { id = id, objetivos = new[] { new Objetivo { id = "o", conta = "viu:tudo", antes = true } } };
        Montar(new Dictionary<string, int> { ["viu:tudo"] = 1 }, null, new DefMissao { id = "p", etapas = new[] { E("um"), E("dois"), E("tres") } });
        q.Aceitar("p");
        Assert.That(q.Estado("p") + " " + Novas(), Is.EqualTo("pronta aceita etapa etapa pronta"), "aceitar uma missão já cumprida não passou por todas as etapas na hora");
    }

    [Test] public void FalhaRepeticaoEAtualizacao()
    {
        engrenagens = 3; q.Aceitar("peca"); q.Registrar("morreu:lia");
        Assert.That(q.Estado("peca") + q.Entregar("peca", Pagar) + q.Aceitar("peca"), Is.EqualTo("falhouFalseFalse"), "não falhou, ou falhou e pagou");
        Montar(new Dictionary<string, int> { ["morreu:lia"] = 1 });
        Assert.That(q.Estado("peca"), Is.EqualTo("bloqueada"), "aceitou missão de quem já morreu");
        var caca = new DefMissao { id = "caca", repete = true, falha = "morreu:eu", etapas = new[] { new Etapa { id = "e", objetivos = new[] { new Objetivo { id = "l", conta = "matou:lobo", n = 2 } } } } };
        Montar(new Dictionary<string, int> { ["morreu:eu"] = 5, ["matou:lobo"] = 9 }, null, caca);
        for (int volta = 1; volta <= 3; volta++)
        {
            Assert.That(q.Aceitar("caca") + q.Estado("caca"), Is.EqualTo("Trueativa"), "a missão que repete começou pronta, ou falhada");
            q.Registrar("matou:lobo", 2); q.Entregar("caca", Pagar);
            Assert.That(m.Ler("caca.vezes"), Is.EqualTo(volta), "voltas pagas");
        }
        Assert.That(m.Ler("caca.entregue") + m.Ler("caca.disponivel"), Is.EqualTo(2), "depois de pagar, a conversa da missão que repete acha que a mochila estava cheia");
        q.Aceitar("caca");
        Assert.That(m.Ler("caca.entregue") * 10 + m.Ler("caca.ativa"), Is.EqualTo(1), "aceitou de novo, e continuou entregue");
        DefMissao Facao(string id, string outra) => new DefMissao { id = id, se = $"!{outra}.entregue", falha = $"{outra}.entregue", etapas = new[] { new Etapa { id = "e", objetivos = new[] { new Objetivo { id = "l", conta = "matou:lobo" } } } } };
        Montar(null, null, Facao("reis", "rebeldes"), Facao("rebeldes", "reis"));
        q.Aceitar("reis"); q.Aceitar("rebeldes"); q.Registrar("matou:lobo"); q.Entregar("reis", Pagar); q.Atualizar();
        Assert.That(q.Estado("reis") + q.Estado("rebeldes"), Is.EqualTo("entreguefalhou"), "duas missões que se excluem: entregar uma deveria fechar a outra");
        var defs = Exemplos.Ler<DefMissao[]>("missoes.json");
        defs[1].etapas = new[] { new Etapa { id = "mapa", objetivos = new[] { new Objetivo { id = "m", conta = "pegou:mapa" } } } }.Concat(defs[1].etapas).ToArray();
        Montar(null, new Dictionary<string, Feita> { ["estrada"] = new Feita { estado = "ativa", etapa = "limpar" }, ["sumiu"] = new Feita { estado = "ativa", etapa = "x" } }, defs);
        q.Atualizar();
        Assert.That(q.EtapaDe("estrada").id, Is.EqualTo("limpar"), "uma etapa nova fez a missão andar para trás");
        Assert.That(q.Diario().Count() + ":" + q.Feitas.Count, Is.EqualTo("1:2"), "missão que saiu do jogo derrubou o diário, ou sumiu do save");
        q.Feitas["estrada"].etapa = "apagada";
        Assert.That(q.EtapaDe("estrada").id, Is.EqualTo("mapa"), "a etapa apagada travou a missão");
    }
}
