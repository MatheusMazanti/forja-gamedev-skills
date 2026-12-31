// trecho: placar
using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;

/// Compara a cena normal com cada corte. O que conta é o trabalho (o maior entre CPU e GPU): no celular o VSync não desliga, e o tempo de quadro anda em degraus.
public sealed class PlacarDeCortes
{
    public const double Decide = 0.2; // um corte que tira 20% do trabalho aponta o gargalo. Ponto de partida
    readonly List<(string nome, string culpado, AnaliseDeQuadros a)> cortes = new List<(string, string, AnaliseDeQuadros)>();
    readonly List<AnaliseDeQuadros> normais = new List<AnaliseDeQuadros>();

    /// Antes e depois dos cortes: se as duas não batem, o aparelho esquentou no meio, e a conta não vale.
    public void Normal(AnaliseDeQuadros a) => normais.Add(a);
    public void Corte(string nome, string culpado, AnaliseDeQuadros a) => cortes.Add((nome, culpado, a));

    // Uma régua só para todos. Se faltou a GPU em alguma medida, vale a média do tempo de quadro em todas: a mediana só anda em degraus.
    bool TemGpu => normais.Concat(cortes.Select(c => c.a)).All(a => a.Gpu > 0);
    double Peso(AnaliseDeQuadros a) => TemGpu ? a.Trabalho : a.Media;

    public string Veredito()
    {
        double normal = normais.Average(Peso), balanco = normais.Max(Peso) / normais.Min(Peso) - 1;
        if (balanco > Decide / 2) return Texto($"a cena normal variou {balanco * 100:F0}% entre o começo e o fim: deixe o aparelho esfriar e repita");
        var decidem = cortes.Where(c => 1 - Peso(c.a) / normal >= Decide).OrderBy(c => Peso(c.a)).ToArray();
        return decidem.Length == 0 ? "nenhum corte muda: o limite é VSync, rede ou disco, ou o custo está espalhado. Abra o Profiler" : "gargalo: " + string.Join("; depois ", decidem.Select(c => c.culpado));
    }

    public override string ToString() => Texto($"normal: {normais.Average(Peso):F1} ms {(TemGpu ? "de trabalho" : "por quadro, porque a GPU não foi informada")}\n")
        + string.Concat(cortes.Select(c => Texto($"{c.nome}: {Peso(c.a):F1} ms ({(Peso(c.a) / normais.Average(Peso) - 1) * 100:+0;-0;0}%)\n"))) + Veredito();

    static string Texto(FormattableString s) => s.ToString(CultureInfo.InvariantCulture);
}
// fim: placar
