// trecho: missoes
using System;
using System.Collections.Generic;
using System.Linq;

/// Etapas, objetivos contados, falha, prêmio uma vez só e diário. O save guarda só o que não dá para calcular.
public sealed class Missoes
{
    readonly Dictionary<string, DefMissao> defs;
    readonly Memoria memoria;
    public readonly Dictionary<string, Feita> Feitas; // vai para o save
    public readonly Queue<(string id, string que)> Novas = new Queue<(string, string)>(); // aceita, etapa, pronta, entregue, falhou: a tela esvazia

    public Missoes(IEnumerable<DefMissao> lista, Memoria memoria, Dictionary<string, Feita> salvo = null)
    {
        defs = lista.ToDictionary(d => d.id);
        this.memoria = memoria;
        Feitas = salvo ?? new Dictionary<string, Feita>();
        memoria.Fontes.Add(Ler); // "peca.pronta" passa a valer em qualquer condição, inclusive nas conversas
    }

    /// peca.ativa, peca.pronta... e peca.achar, o nome da etapa atual. null para o que não é missão.
    int? Ler(string nome)
    {
        int ponto = nome.IndexOf('.');
        if (ponto < 0 || !defs.ContainsKey(nome.Substring(0, ponto))) return null;
        string id = nome.Substring(0, ponto), campo = nome.Substring(ponto + 1);
        Feitas.TryGetValue(id, out Feita f);
        if (campo == "vezes") return f?.vezes ?? 0;
        bool sim = campo == "bloqueada" || campo == "disponivel" ? Estado(id) == campo // só aqui o "se" da outra missão é lido: duas que se excluem não ficam perguntando uma para a outra sem fim
            : f?.estado == "ativa" ? campo == Estado(id) || campo == EtapaDe(id).id : campo == f?.estado;
        return sim ? 1 : 0;
    }

    /// bloqueada, disponivel, ativa, pronta, entregue ou falhou.
    public string Estado(string id)
    {
        DefMissao def = defs[id];
        Feitas.TryGetValue(id, out Feita f);
        if (f?.estado == "ativa") return EtapaDe(id) == def.etapas[^1] && Completa(id) ? "pronta" : "ativa";
        if (f != null && !def.repete) return f.estado;
        return memoria.Vale(def.se) ? "disponivel" : "bloqueada";
    }
    public Etapa EtapaDe(string id) => defs[id].etapas.FirstOrDefault(e => e.id == Feitas[id].etapa) ?? defs[id].etapas[0]; // por id: a versão nova pode ter posto uma etapa no meio

    /// O contador do mundo nunca zera. Cada objetivo desconta o que já estava lá no aceite, a não ser que diga "antes": true.
    public int Progresso(string id, Objetivo o)
    {
        Feitas[id].marco.TryGetValue(o.id, out int marco);
        return Math.Max(0, Math.Min(o.n, memoria.Ler(o.conta) - marco));
    }
    bool Completa(string id) => EtapaDe(id).objetivos.All(o => Progresso(id, o) >= o.n);

    public bool Aceitar(string id)
    {
        if (!defs.TryGetValue(id, out DefMissao def) || Estado(id) != "disponivel") return false;
        if (!Feitas.TryGetValue(id, out Feita f)) Feitas[id] = f = new Feita { ordem = Feitas.Count };
        (f.estado, f.avisada, f.falhas) = ("ativa", false, memoria.Ler(def.falha));
        Comecar(f, def.etapas[0]);
        Novas.Enqueue((id, "aceita"));
        Atualizar(); // o que já foi feito pode completar etapas na hora
        return true;
    }
    void Comecar(Feita f, Etapa e)
    {
        f.etapa = e.id;
        f.marco = e.objetivos.Where(o => !o.antes).ToDictionary(o => o.id, o => memoria.Ler(o.conta));
    }

    /// Tudo o que acontece no jogo passa por aqui: Registrar("matou:lobo").
    public void Registrar(string evento, int n = 1) { memoria.Somar(evento, n); Atualizar(); }

    /// Chame uma vez por quadro: item que entrou ou saiu da mochila e conversa que acabou não avisam ninguém.
    public void Atualizar()
    {
        foreach (var par in Feitas)
        {
            Feita f = par.Value;
            if (f.estado != "ativa" || !defs.TryGetValue(par.Key, out DefMissao def)) continue; // missão que saiu do jogo continua no save, parada
            if (def.falha != null && memoria.Ler(def.falha) > f.falhas) { f.estado = "falhou"; Novas.Enqueue((par.Key, "falhou")); continue; }
            for (int k = 0; k < def.etapas.Length && Completa(par.Key) && EtapaDe(par.Key) != def.etapas[^1]; k++) // com teto: duas etapas de mesmo id não congelam o jogo
            {
                Comecar(f, def.etapas[Array.IndexOf(def.etapas, EtapaDe(par.Key)) + 1]);
                Novas.Enqueue((par.Key, "etapa"));
            }
            bool pronta = Estado(par.Key) == "pronta";
            if (pronta && !f.avisada) Novas.Enqueue((par.Key, "pronta"));
            f.avisada = pronta; // vendeu a engrenagem: deixa de estar pronta, e avisa de novo quando voltar a estar
        }
    }

    /// pagar dá tudo e devolve true, ou não dá nada e devolve false (mochila cheia): aí a missão continua pronta.
    public bool Entregar(string id, Func<Premio, bool> pagar)
    {
        if (!defs.ContainsKey(id) || Estado(id) != "pronta") return false;
        Feita f = Feitas[id];
        bool pago = false;
        f.estado = "entregue"; // antes de pagar: se o prêmio disparar outro Entregar, ele encontra a porta fechada
        try { pago = pagar(defs[id].premio); } finally { if (pago) f.vezes++; else f.estado = "ativa"; }
        if (pago) Novas.Enqueue((id, "entregue"));
        return pago;
    }

    /// Os eventos da conversa que são daqui: aceitar:peca, entregar:peca e cobrar:5. false é recusado; null é evento de outra pessoa.
    public bool? Evento(string evento, Func<Premio, bool> pagar)
    {
        string[] partes = (evento + ":").Split(':');
        return partes[0] switch
        {
            "aceitar" => Aceitar(partes[1]),
            "entregar" => Entregar(partes[1], pagar) || Ler(partes[1] + ".pronta") == 1, // pronta e recusada é mochila cheia, e a próxima fala trata disso
            "cobrar" => int.TryParse(partes[1], out int n) && n > 0 && pagar(new Premio { moedas = -n }),
            _ => null,
        };
    }

    /// Para a tela do diário, na ordem em que foram aceitas. Textos por chave: missao.peca, missao.peca.achar, missao.peca.achar.engrenagens.
    public IEnumerable<(DefMissao def, string estado, Etapa etapa)> Diario() =>
        from par in Feitas where defs.ContainsKey(par.Key) orderby par.Value.ordem
        let ativa = par.Value.estado == "ativa"
        select (defs[par.Key], ativa ? Estado(par.Key) : par.Value.estado, ativa ? EtapaDe(par.Key) : null);
}
// fim: missoes
