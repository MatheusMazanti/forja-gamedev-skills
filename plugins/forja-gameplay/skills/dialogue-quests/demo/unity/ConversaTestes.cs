using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Runtime.CompilerServices;
using System.Text.Json;
using NUnit.Framework;

/// Lê o mesmo JSON dos testes de web e Godot. Na Unity, troque o corpo de Ler por JsonConvert.DeserializeObject<T>(texto).
public static class Exemplos
{
    static string Pasta([CallerFilePath] string aqui = "") => Path.GetDirectoryName(Path.GetDirectoryName(aqui));
    public static T Ler<T>(string arquivo) => JsonSerializer.Deserialize<T>(File.ReadAllText(Path.Combine(Pasta(), arquivo)), new JsonSerializerOptions { IncludeFields = true });
    public static T Ida<T>(T x) => JsonSerializer.Deserialize<T>(JsonSerializer.Serialize(x, new JsonSerializerOptions { IncludeFields = true }), new JsonSerializerOptions { IncludeFields = true });
}

public class ConversaTestes
{
    readonly List<string> avisos = new List<string>(), eventos = new List<string>();
    Conversa Abrir(Cena cena, Memoria m, string retomar = null, Action<string> fazer = null, Func<string, string, string> traduzir = null) => new Conversa(cena, m, fazer ?? eventos.Add, avisos.Add, traduzir, retomar);
    [SetUp] public void Limpar() { avisos.Clear(); eventos.Clear(); }

    [Test] public void ExemploDaNarrativeDesign()
    {
        var cena = Exemplos.Ler<Cena>("cena.json");
        Conversa c = Abrir(cena, new Memoria());
        Assert.That(c.Fala.Quem + c.Fala.Texto + c.Fala.Opcoes.Count, Is.EqualTo("LiaEssa peça tem dono.2"), "a primeira fala do exemplo");
        Assert.That(c.Avancar() || c.No != "a", Is.False, "o toque duplo pulou uma escolha");
        c.Escolher("0"); c.Avancar(); c.Escolher("0");
        Assert.That(c.Fala.Texto, Is.EqualTo("Eu sei. Obrigada por dizer."), "quem mentiu não conseguiu confessar");
        Assert.That(c.Avancar() && c.Fala == null && !c.Avancar() && !c.Escolher("0"), Is.True, "a conversa não terminou");
        c = Abrir(cena, new Memoria());
        c.Escolher("1"); c.Avancar();
        Assert.That(string.Join("|", c.Fala.Opcoes.Select(o => o.texto)), Is.EqualTo("Não. Até amanhã."), "a opção de confessar apareceu para quem não mentiu");
        Assert.That(c.Escolher("0") || c.No != "d", Is.False, "escolheu uma opção escondida");
    }

    [Test] public void Condicoes()
    {
        var m = new Memoria(new Dictionary<string, int> { ["ouro"] = 5, ["tem_chave"] = 1, ["matou:lobo"] = 3, ["missão_ação"] = 1 });
        m.Fontes.Add(nome => nome == "peca.pronta" ? 1 : (int?)null);
        foreach (var (se, quer) in new[] { (null, true), ("tem_chave", true), ("!tem_chave", false), ("ouro>=5", true), ("ouro > 5", false), ("ouro=5", true), ("ouro<=4", false), ("ouro<6 e tem_chave", true), ("ouro>=5 e !tem_chave", false), ("!ouro>=9", true), ("peca.pronta e matou:lobo>=3", true), ("missão_ação", true), ("nada", false), ("ouro=>5", false) })
            Assert.That(m.Vale(se), Is.EqualTo(quer), $"a condição \"{se}\"");
    }

    [Test] public void ReageSalvaETraduz()
    {
        var cena = Exemplos.Ler<Cena>("oficina.json");
        var m = new Memoria(new Dictionary<string, int> { ["matou:lobo"] = 4 });
        m.Fontes.Add(nome => nome == "peca.disponivel" ? 1 : (int?)null);
        Conversa c = Abrir(cena, m);
        Assert.That(c.Fala.Texto, Is.EqualTo("Foi você que limpou a estrada dos lobos."), "não reagiu ao que o jogador já tinha feito");
        var m2 = new Memoria(Exemplos.Ida(m.Valores));
        Assert.That(Abrir(cena, m2, c.No).Fala.Texto, Is.EqualTo(c.Fala.Texto), "o save não voltou para a mesma fala");
        Assert.That(m2.Ler("amizade"), Is.EqualTo(1), "retomar o save repetiu o efeito da fala");
        Assert.That(Abrir(cena, new Memoria(), "fala_apagada").No, Is.EqualTo("pedido"), "save em uma fala que não existe mais deveria recomeçar");
        c.Avancar(); c.Escolher("o1");
        Assert.That(string.Join(" ", eventos), Is.EqualTo("aceitar:peca"), "evento da opção");
        c.Avancar();
        Assert.That(m.Ler("falou:oficina"), Is.EqualTo(1), "não contou a conversa");
        m2 = new Memoria(); m2.Fontes.Add(nome => nome == "peca.ativa" ? 1 : nome == "engrenagem" ? 2 : (int?)null);
        Assert.That(Abrir(cena, m2).Fala.Texto, Is.EqualTo("Você tem 2 de 3."), "o número não entrou no texto");
        Fala en = Abrir(cena, m2, null, null, (chave, _) => chave == "oficina.cobra" ? "Out of 3, you have {engrenagem}." : chave == "quem.Lia" ? "Leah" : "?").Fala;
        Assert.That(en.Texto, Is.EqualTo("Out of 3, you have 2."), "a tradução não entrou pela chave");
        Assert.That(en.Quem, Is.EqualTo("Leah"), "o nome de quem fala não foi traduzido");
    }

    [Test, Timeout(20000)] public void CenaQuebradaNaoPrende()
    {
        No F(string vai, params Opcao[] o) => new No { quem = "L", texto = "Oi.", vai = vai, opcoes = o.Length == 0 ? null : o };
        No D(params Opcao[] o) => new No { desvio = true, texto = "", opcoes = o };
        Opcao O(string vai, string se = null) => new Opcao { texto = vai, vai = vai, se = se };
        foreach (var (quer, a) in new[] { ("a fala 'x' não existe", F("x")), ("todas as opções sumiram, e a conversa terminou", F(null, O("b", "chave"))), ("todas as opções sumiram, e a conversa foi para 'b'", F("b", O("b", "chave"))),
            ("'ouro' vem da mochila", new No { texto = "Oi.", vai = "fim", soma = new Dictionary<string, int> { ["ouro"] = -5 } }), ("'ouro' vem da mochila", new No { texto = "Oi.", vai = "fim", marca = "ouro" }), ("desvios em círculo", D(new Opcao { texto = "", vai = "a", soma = new Dictionary<string, int> { ["voltas"] = 1 } })), ("nenhum desvio serve", D(O("b", "chave"))) })
        {
            avisos.Clear();
            var m = new Memoria(); m.Fontes.Add(nome => nome == "ouro" ? 5 : (int?)null);
            Conversa c = Abrir(new Cena { id = "ruim", inicio = "a", nos = new Dictionary<string, No> { ["a"] = a, ["b"] = F("fim") } }, m);
            for (int k = 0; k < 10 && c.No != null; k++) c.Avancar();
            Assert.That(m.Ler("voltas"), Is.LessThan(1000), "voltas em desvios em círculo: o jogo congelaria");
            Assert.That(c.No, Is.Null, $"a cena quebrada ({quer}) prendeu o jogador");
            Assert.That(string.Join("|", avisos), Does.Contain(quer), $"terminou calada: {quer}");
        }
        avisos.Clear();
        var vazia = Abrir(new Cena { id = "v", inicio = "a", nos = new Dictionary<string, No> { ["a"] = new No { texto = "Oi.", opcoes = new Opcao[0], vai = "b" }, ["b"] = F("fim") } }, new Memoria());
        Assert.That(vazia.Avancar() + vazia.No + avisos.Count, Is.EqualTo("Trueb0"), "lista de opções vazia com 'vai' foi tratada como defeito");
    }
}
