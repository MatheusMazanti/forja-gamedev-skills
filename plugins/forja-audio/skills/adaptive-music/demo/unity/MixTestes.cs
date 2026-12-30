using System.Collections.Generic;
using System.Linq;
using NUnit.Framework;

// Testes da lógica do mix: rodam com dotnet test aqui, e na Unity como Edit Mode, com EstadoDoMix.cs no projeto.
public class MixTestes
{
    // Joga 8 s a 50 quadros. Aviso de 2 s em cada instante de avisos, e menu aberto de abre até fecha. Devolve o mix a cada segundo e meio segundo.
    static string Jogar(double abre, double fecha, params double[] avisos)
    {
        var e = new EstadoDoMix(); var visto = new List<Mix>();
        for (int q = 0; q < 400; q++)
        {
            double t = q / 50.0;
            foreach (double a in avisos) if (q == (int)(a * 50)) e.Avisar(t, 2.0);
            e.menu = t >= abre && t < fecha;
            if (q % 50 == 25) visto.Add(e.Em(t)); // 0,5 s, 1,5 s, 2,5 s...
        }
        return string.Concat(visto.Select(m => m.ToString()[0]));
    }

    [Test]
    public void OFimDoAvisoNaoDesfazOMenu()
    {
        Assert.That(Jogar(9, 9), Is.EqualTo("NNNNNNNN"), "sem menu nem aviso, o mix é o normal");
        Assert.That(Jogar(9, 9, 1), Is.EqualTo("NAANNNNN"), "o aviso não baixou a música pelo tempo dele");
        Assert.That(Jogar(2, 6, 1), Is.EqualTo("NAMMMMNN"), "o aviso acabou com o menu aberto, e a música voltou limpa");
        Assert.That(Jogar(1.2, 1.8, 1), Is.EqualTo("NMANNNNN"), "o menu fechou no meio do aviso, e a música subiu antes da hora");
        Assert.That(Jogar(9, 9, 1, 2), Is.EqualTo("NAAANNNN"), "o fim do primeiro aviso subiu a música no meio do segundo");
    }
}
