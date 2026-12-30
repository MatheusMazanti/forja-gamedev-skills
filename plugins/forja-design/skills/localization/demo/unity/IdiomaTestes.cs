using System.Linq;
using NUnit.Framework;

public class IdiomaTestes
{
    const string Origem = "{n:plural:{:N0} moeda|{:N0} moedas} de {quem}";
    static string Ver(string traducao, string idioma) => string.Join("; ", ConferirFrase.Problemas(Origem, traducao, idioma));

    [TestCase("{quem}: {n:plural:{:N0} монета|{:N0} монеты|{:N0} монет}", "ru")]
    [TestCase("{quem}のコイン{n:N0}枚", "ja")]
    [TestCase("{n:choose(0):Aucune pièce|{n:plural:{:N0} pièce|{:N0} pièces}} de {quem}", "fr")]
    [TestCase("{n:plural:{:N0} matbea|{:N0} matbeot} {quem}", "he-IL")]
    [TestCase("{n:p:nenhuma moeda|{} moeda|{} moedas} de {quem}", "pt-BR")]
    [TestCase("{quem} {n:plural:a|b|c|{} d|{} e|{} f}", "ar")]
    public void FraseCerta(string traducao, string idioma) => Assert.AreEqual("", Ver(traducao, idioma), "tradução certa foi reprovada");

    [Test]
    public void VariavelTrocada()
    {
        Assert.AreEqual("falta a variável {quem}; a origem não tem a variável {who}", Ver("{n:plural:{n} coin|{n} coins} of {who}", "en"), "não viu a variável trocada");
        Assert.AreEqual("falta a variável {quem}", Ver("{n:plural:{n} coin|{n} coins}", "en"), "não viu a variável que falta");
        Assert.AreEqual("a origem não tem a variável {x}", Ver("{n:plural:{n} coin|{x} coins} {quem}", "en"), "não olhou dentro do plural");
    }

    [Test]
    public void PluralIncompleto()
    {
        Assert.AreEqual("plural com 2 forma(s): ru usa 3", Ver("{n:plural:{n} монета|{n} монеты} {quem}", "ru"), "russo passou com duas formas");
        Assert.AreEqual("plural com 3 forma(s): ar usa 6", Ver("{n:plural:a|b|c} {quem}", "ar"), "árabe passou com três formas");
        Assert.AreEqual("", Ver("{n:plural:{n:choose(1|2):x|y}|b|c} {quem}", "ru"), "contou a barra de dentro de outra escolha");
    }

    [Test]
    public void PluralPerdido()
    {
        Assert.AreEqual("a origem conta, e esta frase não: 1 e 5 saem iguais", Ver("{n} coins of {quem}", "en"), "a tradução que perdeu o plural passou");
        Assert.AreEqual("plural com 3 forma(s): fr usa 2", Ver("{n:plural:Aucune pièce|{} pièce|{} pièces} de {quem}", "fr"), "em francês, a frase de zero apareceria para quem tem 1");
        Assert.AreEqual("o pacote não conta em ja: escreva a frase sem plural", Ver("{quem}のコイン{n:plural:{}枚}", "ja"), "plural de uma forma só dá erro no pacote, e passou");
    }

    [Test]
    public void Direcao() => Assert.AreEqual("ar,he-IL", string.Join(",", new[] { "pt-BR", "ar", "ja", "he-IL" }.Where(ConferirFrase.DaDireita)), "a direção do idioma saiu errada");
}
