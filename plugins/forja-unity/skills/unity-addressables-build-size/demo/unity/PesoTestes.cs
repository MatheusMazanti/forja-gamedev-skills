using System.Collections.Generic;
using NUnit.Framework;

public class PesoTestes
{
    [Test]
    public void JuntaOsPedacosDoMesmoArquivo()
    {
        var r = Peso.Somar(new[] { ("a.png", 100L), ("musica.ogg", 250L), ("a.png", 200L), ("b.png", 250L) });
        Assert.That(r, Is.EqualTo(new List<(string, long)> { ("a.png", 300), ("b.png", 250), ("musica.ogg", 250) }), "soma por arquivo, maior primeiro");
    }

    [TestCase("Texture2D", "Texturas")] [TestCase("Sprite", "Texturas")] [TestCase("AudioClip", "Áudio")] [TestCase("Mesh", "Malhas")]
    [TestCase("Shader", "Shaders")] [TestCase("Font", "Fontes")] [TestCase("MonoBehaviour", "Outros")] [TestCase(null, "Outros")]
    public void CategoriaPeloTipo(string tipo, string categoria) => Assert.That(Peso.Categoria(tipo), Is.EqualTo(categoria), "categoria do tipo");

    [Test]
    public void ComparaDoisBuilds()
    {
        var antes = new[] { ("musica.wav", 40L << 20), ("ceu.png", 21L << 20), ("igual.png", 5L), ("sumiu.png", 3L << 20) };
        var depois = new[] { ("musica.wav", 4L << 20), ("ceu.png", 16L << 20), ("igual.png", 5L), ("novo.png", 1L << 20) };
        Assert.That(Peso.Comparar(antes, depois), Is.EqualTo(new List<(string, long)> { ("musica.wav", -(36L << 20)), ("ceu.png", -(5L << 20)), ("sumiu.png", -(3L << 20)), ("novo.png", 1L << 20) }), "diferença entre dois builds, maior mudança primeiro");
    }

    [TestCase("ContentDirectory", true, 0, "ContentDirectory")] // Addressables refeitos depois do Player, na 6.7
    [TestCase("Player", false, 90, "falhou")]
    [TestCase("Player", true, 0, "Clean build")]
    public void RelatorioQueNaoServeDeMedida(string tipo, bool deuCerto, int pecas, string trecho) => Assert.That(Peso.Recusa(tipo, deuCerto, pecas) ?? "aceito", Does.Contain(trecho), "aceitou um relatório que não mede o jogo");

    [Test]
    public void RelatorioBomPassa() => Assert.That(Peso.Recusa("Player", true, 90), Is.Null, "recusou um build bom do Player");

    [Test]
    public void GravaELeOMesmo()
    {
        var itens = new List<(string, long)> { ("Assets/Arte, final/céu \"novo\".png", 22369620), ("(embutido)", 12) };
        Assert.That(Peso.Ler(Peso.Gravar(itens)), Is.EqualTo(itens), "o arquivo gravado não volta igual");
        Assert.That(Peso.Ler("12\ta.png\r\n7\tb.png\r\n"), Is.EqualTo(new List<(string, long)> { ("a.png", 12), ("b.png", 7) }), "fim de linha do Windows");
        Assert.That(Peso.Mega(22369620), Is.EqualTo("21.33 MB"), "megabytes");
    }
}
