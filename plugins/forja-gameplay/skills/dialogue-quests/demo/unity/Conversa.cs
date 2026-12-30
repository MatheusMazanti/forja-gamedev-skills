// trecho: conversa
using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.RegularExpressions;

public sealed class Fala
{
    public string Quem, Texto;
    public List<(string id, string texto)> Opcoes; // vazia: a tela espera Avancar
}

/// Toca uma cena. Cena com defeito termina e devolve o controle; nunca prende o jogador.
public sealed class Conversa
{
    readonly Cena cena;
    readonly Memoria memoria;
    readonly Action<string> fazer, avisar;
    readonly Func<string, string, string> traduzir;
    public string No { get; private set; } // null quando acabou; é isto que vai para o save

    /// fazer executa "aceitar:peca" ou "abrir:loja" na hora. traduzir recebe a chave e o original. retomar não repete os efeitos da fala.
    public Conversa(Cena cena, Memoria memoria, Action<string> fazer, Action<string> avisar, Func<string, string, string> traduzir = null, string retomar = null)
    {
        this.cena = cena; this.memoria = memoria; this.fazer = fazer; this.avisar = avisar;
        this.traduzir = traduzir ?? ((_, original) => original);
        if (retomar != null && cena.nos.ContainsKey(retomar)) No = retomar; else Ir(cena.inicio);
    }

    public Fala Fala => No == null ? null : new Fala
    {
        Quem = cena.nos[No].quem is string quem ? traduzir($"quem.{quem}", quem) : null, Texto = Texto(No, cena.nos[No].texto),
        Opcoes = Abertas(cena.nos[No]).Select(o => (o.id, Texto(o.id, o.opcao.texto))).ToList(),
    };

    public bool Avancar()
    {
        if (No == null || Abertas(cena.nos[No]).Count > 0) return false; // toque duplo não pula uma escolha
        string vai = cena.nos[No].vai;
        if (cena.nos[No].opcoes?.Length > 0) avisar($"{No}: todas as opções sumiram, e a conversa {(vai == null ? "terminou" : $"foi para '{vai}'")}");
        Ir(vai ?? "fim");
        return true;
    }

    public bool Escolher(string id)
    {
        if (No == null) return false;
        Opcao o = Abertas(cena.nos[No]).FirstOrDefault(x => x.id == id).opcao; // confere de novo: o ouro pode ter acabado com a escolha na tela
        if (o == null) return false;
        Efeitos(o);
        Ir(o.vai);
        return true;
    }

    List<(string id, Opcao opcao)> Abertas(No no) =>
        (no.opcoes ?? Array.Empty<Opcao>()).Select((o, i) => (id: o.id ?? i.ToString(), opcao: o)).Where(x => memoria.Vale(x.opcao.se)).ToList();

    void Efeitos(Efeito x)
    {
        foreach (string nome in (x.soma?.Keys ?? Enumerable.Empty<string>()).Append(x.marca ?? ""))
            if (nome != "" && memoria.DeFonte(nome) != null) avisar($"'{nome}' vem da mochila ou das missões: marcar ou somar aqui não muda nada. Use um evento, como \"cobrar:5\"");
        if (x.marca != null) memoria.Valores[x.marca] = 1;
        if (x.soma != null) foreach (var par in x.soma) memoria.Somar(par.Key, par.Value);
        if (x.evento != null) fazer(x.evento);
    }

    void Ir(string destino)
    {
        for (int saltos = 0; destino != "fim"; saltos++)
        {
            if (destino == null || !cena.nos.TryGetValue(destino, out No no)) { avisar($"a fala '{destino}' não existe"); break; }
            Efeitos(no);
            if (!no.desvio) { No = destino; return; }
            Opcao o = Abertas(no).FirstOrDefault().opcao; // desvio não aparece na tela: segue a primeira opção que vale
            if (o == null || saltos > 100) { avisar($"{destino}: {(o == null ? "nenhum desvio serve" : "desvios em círculo")}"); break; } // sem o limite, o jogo congela aqui
            Efeitos(o);
            destino = o.vai;
        }
        No = null;
        memoria.Somar($"falou:{cena.id}"); // defeito ou não, toda conversa termina
    }

    /// Traduz e só depois troca {engrenagem} pelo número: cada idioma põe o número onde precisa.
    string Texto(string chave, string original) =>
        Regex.Replace(traduzir($"{cena.id}.{chave}", original), @"\{([^{}]+)\}", m => memoria.Ler(m.Groups[1].Value).ToString());
}
// fim: conversa
