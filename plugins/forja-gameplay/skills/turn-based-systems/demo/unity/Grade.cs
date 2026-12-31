using System;
using System.Collections.Generic;
using System.Linq;

public enum FormaDaGrade { Quadrada, Diagonal, Hex }
[Serializable] public sealed class MapaDaGrade { public FormaDaGrade forma; public int largura; public int[] custo; public int[] cobertura = { }; }

/// O tabuleiro. Casa é um número: linha × largura + coluna. No hex, as linhas ímpares ficam meia casa para a direita.
public sealed class Grade
{
    static readonly (int q, int r)[][] formas =
    {
        new[] { (1, 0), (0, 1), (-1, 0), (0, -1) },
        new[] { (1, 0), (0, 1), (-1, 0), (0, -1), (1, 1), (-1, 1), (-1, -1), (1, -1) },
        new[] { (1, 0), (0, 1), (-1, 1), (-1, 0), (0, -1), (1, -1) }, // em coordenada axial
    };
    public readonly int[] Custo;    // o preço de ENTRAR em cada casa. 0 é parede: não passa e não deixa ver
    public readonly int[] Cobertura; // quantos pontos de chance perde o golpe contra quem está em cada casa
    public readonly int[][] Vizinhos;
    public readonly int Largura, Altura;
    readonly FormaDaGrade forma;

    public Grade(MapaDaGrade mapa)
    {
        forma = mapa.forma; Largura = mapa.largura; Custo = mapa.custo; Altura = Custo.Length / Largura;
        Cobertura = mapa.cobertura.Length > 0 ? mapa.cobertura : new int[Custo.Length];
        Vizinhos = new int[Custo.Length][];
        for (int c = 0; c < Custo.Length; c++)
        {
            var (q, r) = Eixo(c);
            var lista = new List<int>();
            foreach (var (a, b) in formas[(int)forma])
            {
                if (forma == FormaDaGrade.Diagonal && a != 0 && b != 0 && !(Livre(q + a, r) && Livre(q, r + b))) continue; // não corta quina de parede
                if (Livre(q + a, r + b)) lista.Add(Casa(q + a, r + b));
            }
            Vizinhos[c] = lista.ToArray();
        }
    }
    public (int q, int r) Eixo(int c) { int y = c / Largura, x = c % Largura; return (forma == FormaDaGrade.Hex ? x - (y - (y & 1)) / 2 : x, y); }
    public int Casa(int q, int r)
    {
        int x = forma == FormaDaGrade.Hex ? q + (r - (r & 1)) / 2 : q;
        return x < 0 || x >= Largura || r < 0 || r >= Altura ? -1 : r * Largura + x; // sem isto, sair pela direita entra na linha de baixo
    }
    bool Livre(int q, int r) { int c = Casa(q, r); return c >= 0 && Custo[c] > 0; }

    public int Distancia(int a, int b)
    {
        var (q, r) = Eixo(a); var (s, t) = Eixo(b);
        int dq = Math.Abs(s - q), dr = Math.Abs(t - r);
        return forma == FormaDaGrade.Quadrada ? dq + dr : forma == FormaDaGrade.Diagonal ? Math.Max(dq, dr) : (dq + dr + Math.Abs(s - q + t - r)) / 2;
    }

    /// De casa em casa, a direção que mais se afasta de a, para quem está em b.
    public (int q, int r) Rumo(int a, int b)
    {
        var (q, r) = Eixo(a); var (s, t) = Eixo(b); int x = s - q, y = t - r;
        return formas[(int)forma].OrderByDescending(d => d.q * x + d.r * y + (forma == FormaDaGrade.Hex ? (d.q + d.r) * (x + y) : 0)).First(); // empate fica com a primeira
    }

    /// Até onde dá para ir com tantos pontos: as casas em Ordem, o Gasto de cada uma e de onde Veio. Uma fila por custo, lida em ordem. O preço é da casa de chegada, então a primeira vez que uma casa aparece já é a mais barata. Se subir morro passar a custar mais que descer, compare os totais.
    public sealed class Alcancadas
    {
        public readonly List<int> Ordem = new List<int>();
        public readonly Dictionary<int, int> Gasto = new Dictionary<int, int>(), Veio = new Dictionary<int, int>();
        /// Do primeiro passo até o destino.
        public List<int> Caminho(int ate)
        {
            var casas = new List<int>();
            for (int c = ate; Veio.TryGetValue(c, out int antes); c = antes) casas.Insert(0, c);
            return casas;
        }
    }
    public Alcancadas Alcance(int de, int pontos, ICollection<int> barra = null)
    {
        var saida = new Alcancadas();
        var filas = new List<int>[pontos + 1];
        for (int g = 0; g <= pontos; g++) filas[g] = new List<int>();
        saida.Gasto[de] = 0; saida.Ordem.Add(de); filas[0].Add(de);
        for (int g = 0; g <= pontos; g++)
            foreach (int c in filas[g])
                foreach (int v in Vizinhos[c])
                {
                    int total = g + Custo[v];
                    if (total > pontos || saida.Gasto.ContainsKey(v) || (barra != null && barra.Contains(v))) continue;
                    saida.Ordem.Add(v); // a ordem de um Dictionary não é garantida no .NET
                    saida.Gasto[v] = total; saida.Veio[v] = c; filas[total].Add(v);
                }
        return saida;
    }

    /// a enxerga b? Cada ponto da linha sai da conta inteira, e não do ponto anterior: por isso a visão vale nos dois sentidos. Bem na divisa de duas casas, basta uma estar aberta.
    public bool Ve(int a, int b)
    {
        var (q, r) = Eixo(a); var (s, t) = Eixo(b);
        int n = forma == FormaDaGrade.Hex ? Distancia(a, b) : Math.Max(Math.Abs(s - q), Math.Abs(t - r));
        for (int i = 1; i < n; i++)
        {
            double x = q + (double)((s - q) * i) / n, y = r + (double)((t - r) * i) / n;
            if (!Aberta(x + 1e-6, y + 2e-6) && !Aberta(x - 1e-6, y - 2e-6)) return false;
        }
        return true;
    }
    bool Aberta(double q, double r)
    {
        int a = (int)Math.Floor(q + 0.5), b = (int)Math.Floor(r + 0.5);
        if (forma == FormaDaGrade.Hex)
        {
            int c = (int)Math.Floor(0.5 - q - r);
            double da = Math.Abs(a - q), db = Math.Abs(b - r), dc = Math.Abs(c + q + r);
            if (da > db && da > dc) a = -b - c; else if (db > dc) b = -a - c;
        }
        return Livre(a, b);
    }
}
