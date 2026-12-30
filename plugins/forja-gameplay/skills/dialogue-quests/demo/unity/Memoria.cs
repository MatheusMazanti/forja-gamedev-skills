// trecho: memoria
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

/// O que o mundo lembra, tudo em número: marca (0 ou 1), conta (amizade) e quantas vezes algo aconteceu ("matou:lobo"). Vai inteiro para o save.
public sealed class Memoria
{
    static readonly Regex Termo = new Regex(@"^(!?)([\p{L}_][\p{L}\p{N}_.:-]*)(?:\s*(>=|<=|=|>|<)\s*(-?\d+))?$");
    public readonly Dictionary<string, int> Valores;
    /// Para moedas, itens e missões: devolvem null quando o nome não é delas. Copiar para cá ficaria velho.
    public readonly List<Func<string, int?>> Fontes = new List<Func<string, int?>>();
    public Memoria(Dictionary<string, int> valores = null) => Valores = valores ?? new Dictionary<string, int>();

    public int Ler(string nome)
    {
        if (string.IsNullOrEmpty(nome)) return 0; // missão sem falha pergunta por ninguém
        return DeFonte(nome) ?? (Valores.TryGetValue(nome, out int v) ? v : 0);
    }
    public int? DeFonte(string nome) { foreach (var fonte in Fontes) if (fonte(nome) is int x) return x; return null; }
    public void Somar(string nome, int n = 1) { Valores.TryGetValue(nome, out int v); Valores[nome] = v + n; }

    /// "mentiu", "!mentiu", "amizade>=3", e juntas: "peca.pronta e !brigou". O que não dá para entender vale falso.
    public bool Vale(string se)
    {
        if (string.IsNullOrWhiteSpace(se)) return true;
        foreach (string parte in se.Split(new[] { " e " }, StringSplitOptions.RemoveEmptyEntries))
        {
            Match m = Termo.Match(parte.Trim());
            if (!m.Success) return false;
            int a = Ler(m.Groups[2].Value), b = m.Groups[4].Success ? int.Parse(m.Groups[4].Value) : 1;
            bool certo = m.Groups[3].Value switch { "<=" => a <= b, "=" => a == b, ">" => a > b, "<" => a < b, _ => a >= b };
            if (certo == (m.Groups[1].Value == "!")) return false;
        }
        return true;
    }
}
// fim: memoria
