using System;
using System.Collections.Generic;
using System.Linq;

/// O adversário simples: experimenta as jogadas em uma cópia, desfaz e fica com a melhor. Não usa nada da Unity: pode rodar fora da linha principal.
public sealed class Adversario
{
    readonly Mesa m;
    readonly string eu;
    readonly int largura;
    int folego;
    Adversario(Mesa mesa, string lado, int largura, int folego) { m = mesa; eu = lado; this.largura = largura; this.folego = folego; }

    /// O melhor comando de quem tem a vez. Olha 2 jogadas do próprio turno, pela média dos resultados, e supõe que o adversário escolhe a pior reação.
    /// O limite é em jogadas testadas, e não em tempo: com relógio, a mesma partida daria outra em um aparelho lento.
    public static ComandoDeTurno Pensar(Mesa mesa, int fundo = 2, int largura = 6, int folego = 4000)
        => mesa.Anunciado() ?? new Adversario(mesa.SemSegredo(mesa.LadoDaVez), mesa.LadoDaVez, largura, folego).Melhor(fundo).cmd; // quem mostrou a intenção faz o que mostrou

    (ComandoDeTurno cmd, double nota) Melhor(int resta)
    {
        bool meu = m.LadoDaVez == eu;
        if (m.E.agora.fim != "" || resta == 0 || folego < 0 || (!meu && !m.E.agora.espera.Aberta)) return (default, Avaliar(m, eu));
        double sinal = meu ? 1 : -1;
        var lista = m.Comandos().Select(c => (cmd: c, nota: Media(c, x => Avaliar(x, eu)))).ToList();
        lista = lista.OrderByDescending(x => sinal * x.nota).Take(largura).ToList(); // OrderBy é estável: empate fica na ordem de Comandos()
        var melhor = (cmd: default(ComandoDeTurno), nota: 0.0); bool tem = false;
        foreach (var x in lista)
        {
            double nota = resta > 1 && x.cmd.tipo != TipoDeComando.Passar ? Media(x.cmd, _ => Melhor(resta - 1).nota) : x.nota;
            if (!tem || sinal * (nota - melhor.nota) > 1e-9) { melhor = (x.cmd, nota); tem = true; } // empate fica com o primeiro, e passar vem antes de andar à toa
        }
        return melhor;
    }
    double Media(ComandoDeTurno cmd, Func<Mesa, double> nota)
    {
        double soma = 0, pesos = 0;
        foreach (var (peso, valor) in m.Ramos(cmd, nota, 64)) { folego--; soma += peso * valor; pesos += peso; }
        return soma / pesos;
    }

    /// Quanto a situação vale para um lado. É aqui que se dá personalidade: um tipo pesa mais a própria vida, outro a distância.
    public static double Avaliar(Mesa m, string lado)
    {
        if (m.E.agora.fim != "") return m.E.agora.fim == lado ? 1000 : -1000;
        int nota = 0;
        foreach (Boneco u in m.Vivos)
        {
            int vale = 20 + 3 * u[Campo.Vida] + u[Campo.Bloqueio];
            foreach (EstadoDeBoneco s in m.Dados.estados) vale -= 3 * Math.Max(1, s.dano) * u[s.campo];
            nota += u.lado == lado ? vale : -vale;
            if (m.Grade != null && u.lado == lado) nota -= 3 * m.Inimigos(u).Min(x => m.Grade.Distancia(u[Campo.Em], x[Campo.Em]));
        }
        return nota;
    }
}

public sealed partial class Mesa
{
    /// Cópia para a máquina pensar: a mão do adversário e a ordem dos baralhos são trocadas por outras possíveis. Sem isto, ela joga vendo as cartas.
    public Mesa SemSegredo(string lado)
    {
        var m = new Mesa(Dados, E.Copia());
        m.E.agora.sorte = 1; // nem a sorte de verdade ela conhece
        foreach (Boneco u in m.E.bonecos)
        {
            int mao = u.lado == lado ? 0 : u[Zona.Mao].Length;
            int[] tudo = m.Embaralhar(u[Zona.Compra].Concat(u[Zona.Mao].Take(mao)).OrderBy(c => c).ToArray()); // em ordem antes: senão a ordem de verdade vaza
            if (mao > 0) u.montes[(int)Zona.Mao].cartas = tudo.Take(mao).ToArray();
            u.montes[(int)Zona.Compra].cartas = tudo.Skip(mao).ToArray();
        }
        m.Limpar();
        return m;
    }
}
