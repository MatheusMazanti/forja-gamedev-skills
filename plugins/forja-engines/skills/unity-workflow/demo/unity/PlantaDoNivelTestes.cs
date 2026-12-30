using System;
using System.Linq;
using NUnit.Framework;
using UnityEngine;

// Rodam com dotnet test aqui, e na Unity como Edit Mode.
public class PlantaDoNivelTestes
{
    const string Nivel = "#####\n#J.o#\n#####\n";

    static Peca Unica(string texto, char tipo, float celula = 2f) => PlantaDoNivel.Ler(texto, celula).Single(p => p.Tipo == tipo);

    [Test]
    public void ContaAsPecas()
    {
        var pecas = PlantaDoNivel.Ler(Nivel, 2f);
        Assert.That(pecas.Count, Is.EqualTo(14), "quantidade de peças: o vazio não vira objeto");
        Assert.That(pecas.Count(p => p.Tipo == PlantaDoNivel.Parede), Is.EqualTo(12), "quantidade de paredes");
    }

    [Test]
    public void OMapaDaPaginaTem33Pecas() => // o exemplo de references/script-de-editor.md
        Assert.That(PlantaDoNivel.Ler("#########\n#J..o...#\n#.###.#.#\n#...o.#o#\n#########", 2f).Count, Is.EqualTo(33), "peças do mapa de exemplo");

    [Test]
    public void OCentroDoNivelFicaNaOrigem()
    {
        Assert.That(Unica(Nivel, 'J').Posicao, Is.EqualTo(new Vector3(-2f, 0f, 0f)), "posição do jogador");
        Assert.That(Unica(Nivel, 'o').Posicao, Is.EqualTo(new Vector3(2f, 0f, 0f)), "posição da moeda");
    }

    [Test]
    public void APrimeiraLinhaFicaNoFundo()
    {
        float moeda = Unica("o\nJ", 'o').Posicao.z, jogador = Unica("o\nJ", 'J').Posicao.z;
        Assert.That(moeda - jogador, Is.EqualTo(2f), "a linha de cima do texto é a mais longe da câmera");
    }

    [Test]
    public void FimDeLinhaDoWindowsNaoMudaNada() =>
        Assert.DoesNotThrow(() => PlantaDoNivel.Ler(Nivel.Replace("\n", "\r\n"), 2f), "texto com fim de linha do Windows");

    [TestCase("###\n#J\n###", "linha 2")]
    [TestCase("###\n#Jx\n###", "linha 2, coluna 3")]
    [TestCase("###\n#.#\n###", "tem 0")]
    [TestCase("JJ", "tem 2")]
    public void ErroDizOndeEsta(string texto, string trecho)
    {
        string mensagem = "nenhum erro";
        try { PlantaDoNivel.Ler(texto, 1f); } catch (FormatException e) { mensagem = e.Message; }
        Assert.That(mensagem, Does.Contain(trecho), "mensagem do erro no texto do nível");
    }
}
