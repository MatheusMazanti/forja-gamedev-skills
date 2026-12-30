// trecho: frase
using System;
using System.Collections.Generic;
using System.Linq;

/// Compara uma Smart String com a tradução dela: variável trocada e plural com o número errado de formas. Não usa nada da Unity.
public static class ConferirFrase
{
    // Quantas formas o pacote conta em cada idioma: PluralRules.cs do com.unity.localization 1.5.14. Ele escolhe pela posição, separada por "|".
    static readonly Dictionary<string, int> Formas = new Dictionary<string, int>
    {
        ["ja"] = 1, ["ko"] = 1, ["zh"] = 1, ["th"] = 1, ["vi"] = 1, ["id"] = 1, ["ms"] = 1, ["hu"] = 1, ["fa"] = 1,
        ["pt"] = 2, ["en"] = 2, ["es"] = 2, ["it"] = 2, ["de"] = 2, ["nl"] = 2, ["sv"] = 2, ["da"] = 2, ["nb"] = 2, ["fi"] = 2, ["tr"] = 2, ["el"] = 2, ["he"] = 2,
        ["fr"] = 2, ["hi"] = 2, ["fil"] = 2,
        ["ru"] = 3, ["uk"] = 3, ["pl"] = 3, ["cs"] = 3, ["ar"] = 6,
    };
    static readonly string[] SemFormaDeZero = { "fr", "hi", "fil" };         // 0 e 1 usam a primeira. Nos outros de duas, uma terceira na frente vale para zero

    public static bool DaDireita(string codigo) => new[] { "ar", "he", "fa", "ur" }.Contains(Lingua(codigo));
    static string Lingua(string codigo) => codigo.Split('-', '_')[0].ToLowerInvariant();

    public static List<string> Problemas(string origem, string traducao, string codigo)
    {
        var saida = new List<string>();
        var pedidas = new SortedSet<string>(); var tem = new SortedSet<string>(); var daOrigem = new List<int>(); var plurais = new List<int>();
        Ler(origem, pedidas, daOrigem);
        Ler(traducao, tem, plurais);
        foreach (var v in pedidas.Except(tem)) saida.Add($"falta a variável {{{v}}}");
        foreach (var v in tem.Except(pedidas)) saida.Add($"a origem não tem a variável {{{v}}}");
        string lingua = Lingua(codigo);
        if (!Formas.TryGetValue(lingua, out int certas)) return saida;
        if (certas > 1 && daOrigem.Count > 0 && plurais.Count == 0) saida.Add("a origem conta, e esta frase não: 1 e 5 saem iguais");
        foreach (int n in plurais)
            if (certas == 1) saida.Add($"o pacote não conta em {lingua}: escreva a frase sem plural"); // com uma alternativa só, ele dá erro
            else if (n != certas && !(certas == 2 && n == 3 && !SemFormaDeZero.Contains(lingua)))
                saida.Add($"plural com {n} forma(s): {lingua} usa {certas}");
        return saida;
    }

    /// Anota as variáveis de fora e de dentro de cada {nome:formato:...}, e quantas alternativas tem cada plural.
    static void Ler(string texto, SortedSet<string> variaveis, List<int> plurais)
    {
        int fundo = 0, comeco = 0;
        for (int i = 0; i < texto.Length; i++)
        {
            if (texto[i] == '{' && fundo++ == 0) comeco = i + 1;
            if (texto[i] != '}' || fundo == 0 || --fundo > 0) continue;
            string dentro = texto.Substring(comeco, i - comeco);
            string[] partes = dentro.Split(new[] { ':' }, 3);
            if (partes[0].Trim() != "") variaveis.Add(partes[0].Trim());     // {} dentro do plural repete a variável de fora
            string resto = partes.Length > 1 ? dentro.Substring(partes[0].Length + 1) : "";
            string formato = partes.Length == 3 ? partes[1].Split('(')[0] : "";
            if (formato == "plural" || formato == "p") plurais.Add(Alternativas(partes[2]));
            Ler(resto, variaveis, plurais);
        }
    }

    static int Alternativas(string s)
    {
        int fundo = 0, n = 1;
        foreach (char c in s)
        {
            if (c == '{') fundo++;
            else if (c == '}') fundo--;
            else if (c == '|' && fundo == 0) n++;
        }
        return n;
    }
}
// fim: frase
