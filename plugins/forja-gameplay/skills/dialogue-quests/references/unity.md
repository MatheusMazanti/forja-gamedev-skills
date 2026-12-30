# Dialogue and quests na Unity

**Prova:** compila e a lógica foi testada; não rodou no editor (não executado aqui; confirme na sua versão). Escrito para a Unity 6.3 LTS ou mais nova, com o pacote `com.unity.nuget.newtonsoft-json`.

A lógica não usa nada da Unity: `Cena.cs` (os dados), `Memoria.cs`, `Conversa.cs` e `Missoes.cs`. Os testes leem os mesmos JSON da web e do Godot e estão em [demo/unity/ConversaTestes.cs](../demo/unity/ConversaTestes.cs) e [demo/unity/MissoesTestes.cs](../demo/unity/MissoesTestes.cs). Para levar ao seu Edit Mode, troque o leitor de JSON deles, como diz o comentário.

## Cena.cs

```csharp demo/unity/Cena.cs#cena
using System.Collections.Generic;

// Os mesmos nomes do JSON, para o leitor preencher sozinho. JsonUtility não serve: ele não lê dicionário.
public sealed class Cena { public string id, inicio; public Dictionary<string, No> nos; }

/// O que uma fala ou uma opção pode mudar no mundo.
public class Efeito { public string marca, evento, vai; public Dictionary<string, int> soma; }
public sealed class No : Efeito { public string quem, texto; public bool desvio; public Opcao[] opcoes; }
public sealed class Opcao : Efeito { public string id, texto, se; }

public sealed class DefMissao
{
    public string id, titulo, se, falha;
    public bool repete;
    public Etapa[] etapas;
    public Premio premio = new Premio();
}
public sealed class Etapa { public string id, texto; public Objetivo[] objetivos; }
public sealed class Objetivo { public string id, texto, conta; public int n = 1; public bool antes; }
public sealed class Premio { public Dictionary<string, int> leva = new Dictionary<string, int>(), da = new Dictionary<string, int>(); public int moedas; }

/// Vai para o save.
public sealed class Feita
{
    public int ordem, vezes, falhas;
    public string estado, etapa;
    public bool avisada;
    public Dictionary<string, int> marco = new Dictionary<string, int>(); // o contador no momento em que a etapa começou
}
```

## Memoria.cs

```csharp demo/unity/Memoria.cs#memoria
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
```

## Conversa.cs

```csharp demo/unity/Conversa.cs#conversa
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
```

## Missoes.cs

```csharp demo/unity/Missoes.cs#missoes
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
```

## DialogoNaCena.cs

Um por jogo, em um objeto que não é destruído na troca de cena. Arraste o `missoes.json` para o campo. Cada personagem chama `Falar` com o `TextAsset` da conversa dela.

```csharp demo/unity/DialogoNaCena.cs#componente
using System;
using System.Collections.Generic;
using Newtonsoft.Json;
using UnityEngine;

/// Um por jogo. A tela ouve Mudou, desenha Fala e chama Avancar ou Escolher.
public sealed class DialogoNaCena : MonoBehaviour
{
    [SerializeField] TextAsset missoes;
    public Memoria Memoria { get; private set; }
    public Missoes Missoes { get; private set; }
    public Conversa Atual { get; private set; }
    public Fala Fala => Atual?.Fala; // null fecha a caixa
    public event Action Mudou;
    /// O inventário troca as duas. Fato("engrenagem") devolve quantas há, ou null se o nome não é dele.
    /// Pagar tira o que a missão leva e dá o prêmio em uma transação só, ou não mexe em nada e devolve false.
    public Func<Premio, bool> Pagar = _ => { Debug.LogError("DialogoNaCena.Pagar não foi ligado ao inventário"); return false; };
    public Func<string, int?> Fato = _ => null;
    /// Recebe a chave e o original. Vazio mostra o texto do JSON.
    public Func<string, string, string> Traduzir;
    /// Abrir loja, tocar animação. Devolve false para evento que não conhece.
    public Func<string, bool> OutroEvento = _ => false;
    string cenaAtual;

    sealed class Dados { public Dictionary<string, int> valores; public Dictionary<string, Feita> feitas; public string cena, no; }

    void Awake() => Montar(null, null);
    void Montar(Dictionary<string, int> valores, Dictionary<string, Feita> feitas)
    {
        Memoria = new Memoria(valores);
        Memoria.Fontes.Add(nome => Fato(nome)); // antes das missões, e de novo a cada carga
        Missoes = new Missoes(JsonConvert.DeserializeObject<DefMissao[]>(missoes.text), Memoria, feitas);
    }

    void Update() => Missoes.Atualizar();

    public void Falar(TextAsset cena, string retomar = null)
    {
        cenaAtual = cena.name;
        Atual = new Conversa(JsonConvert.DeserializeObject<Cena>(cena.text), Memoria, Fazer, x => Debug.LogError($"{cena.name}: {x}", cena), Traduzir, retomar);
        Mudou?.Invoke();
    }
    public void Avancar() { if (Atual != null && Atual.Avancar()) Mudou?.Invoke(); }
    public void Escolher(string id) { if (Atual != null && Atual.Escolher(id)) Mudou?.Invoke(); }

    void Fazer(string evento)
    {
        if (!(Missoes.Evento(evento, Pagar) ?? OutroEvento(evento))) Debug.LogError($"evento '{evento}' da conversa, recusado: missão que não está disponível ou pronta, moedas que faltam, ou nome que ninguém conhece");
    }

    public string ParaJson() => JsonConvert.SerializeObject(new Dados { valores = Memoria.Valores, feitas = Missoes.Feitas, cena = cenaAtual, no = Atual?.No });

    /// acharCena devolve o TextAsset pelo nome. Carregue o inventário antes: a conversa retomada já lê o que há na mochila.
    public void DeJson(string json, Func<string, TextAsset> acharCena)
    {
        var d = JsonConvert.DeserializeObject<Dados>(json);
        Montar(d.valores, d.feitas);
        Atual = null;
        if (d.no != null) Falar(acharCena(d.cena), d.no);
        else Mudou?.Invoke(); // carregou um save com a caixa aberta: sem isto, ela fica presa na tela
    }
}
```

Com a `Bolsa` da `inventory-items`, ligue o inventário uma vez, no `Start`: `dialogo.Fato = nome => nome == "ouro" ? (int)mochila.Itens.Moedas : catalogo.PorId.ContainsKey(nome) ? mochila.Itens.Quantos(nome) : (int?)null` e `dialogo.Pagar = p => mochila.Avisar(mochila.Itens.Premiar(p.leva, p.da, p.moedas, mochila.Fabrica.Criar)) == null`. `Avisar` faz a mochila aberta na tela se redesenhar.

Para traduzir, dê a `dialogo.Traduzir` uma função que procura a chave na sua tabela e devolve o original quando não acha. O CSV sai de `node scripts/missoes.mjs missoes.json oficina.json --textos`, e as chaves do diário estão no comentário de `Diario`. O nome de quem fala vem por `quem.Lia`.

## Conferir no editor

- Fale com Lia, aceite, pare o Play e comece de novo por `DeJson`: a missão está ativa, e a conversa, na mesma fala.
- Quebre o `vai` de uma opção no JSON e escolha essa opção: a conversa fecha, o Console mostra o erro com o nome da cena, e o jogador anda.
- *Window → Package Manager*: o pacote Newtonsoft Json está na lista do projeto, e não só como dependência de outro.

## Só na Unity

- **`JsonUtility` não lê o formato:** ele não aceita `Dictionary` ([regras](https://docs.unity3d.com/6000.3/Documentation/Manual/json-serialization.html), aberta em 30/12/2026). O [pacote da Unity](https://docs.unity3d.com/Packages/com.unity.nuget.newtonsoft-json@3.2/manual/index.html), aberto em 30/12/2026, traz o Json.NET 13.
- **IL2CPP corta o que parece sem uso.** As classes de `Cena.cs` só são criadas por reflexão. Se o editor lê o JSON e o build reclama de construtor, ponha essas classes em um `link.xml`.
- **`TextAsset.name` é o nome do arquivo.** Se você renomear a cena, o save feito no meio dela pede o nome antigo: trate isso em `acharCena`.
- **Entrada durante a conversa:** troque o mapa de ações do jogador pelo da interface, senão o botão de avançar também ataca.
