using System;
using System.Collections.Generic;
using System.Linq;

/// As regras de um jogo de turnos, sem nada da Unity. Só os três Mudar() escrevem no estado.
public sealed partial class Mesa
{
    public readonly DadosDeTurnos Dados;
    public readonly EstadoDaMesa E;
    public readonly Grade Grade; // null em jogo sem mapa
    public EstadoDaMesa Inicio { get; private set; } // a tela parte daqui e toca Fatos: a primeira mão chega carta por carta. null em partida aberta de um save
    public List<FatoDeTurno> Fatos { get; private set; } = new List<FatoDeTurno>();
    readonly Dictionary<string, TipoDeBoneco> tipos;
    readonly Dictionary<string, AcaoDeTurno> acoes;
    readonly Dictionary<string, Boneco> porId;
    readonly Stack<(ComandoDeTurno cmd, List<Anotacao> diario, bool revelou)> historico = new Stack<(ComandoDeTurno, List<Anotacao>, bool)>();
    List<Anotacao> diario = new List<Anotacao>();
    int contados;
    bool revelou;

    struct Anotacao { public Boneco b; public int qual, numero; public int[] cartas; public Andamento agora; }

    public Mesa(DadosDeTurnos dados, EstadoDaMesa estado)
    {
        Dados = dados; E = estado; Grade = dados.temMapa ? new Grade(dados.mapa) : null;
        tipos = dados.tipos.ToDictionary(t => t.id); acoes = dados.acoes.ToDictionary(a => a.id);
        foreach (Boneco b in estado.bonecos) b.Completar();
        porId = estado.bonecos.ToDictionary(b => b.id);
    }
    public static Mesa Nova(DadosDeTurnos dados, uint semente)
    {
        var copias = new List<CopiaDeCarta>();
        var bonecos = dados.unidades.Select(l => new Boneco { id = l.id, tipo = l.tipo, lado = l.lado }).ToArray();
        var m = new Mesa(dados, new EstadoDaMesa { versao = dados.versao, agora = new Andamento { sorte = semente, vez = new string[0], pilha = new ItemDaPilha[0], fim = "" }, bonecos = bonecos });
        for (int k = 0; k < bonecos.Length; k++)
        {
            Boneco b = bonecos[k]; TipoDeBoneco t = m.Tipo(b);
            b.numeros[(int)Campo.Em] = dados.unidades[k].em; b.numeros[(int)Campo.Vida] = t.vida; b.numeros[(int)Campo.Reacao] = t.reacoes.Length > 0 ? 1 : 0; b.numeros[(int)Campo.Quando] = 10000 / t.vel;
            int primeira = copias.Count; // cada cópia da carta é uma, e a mão guarda o número dela
            foreach (string acao in t.baralho) copias.Add(new CopiaDeCarta { acao = acao, custo = m.acoes[acao].custo });
            b.montes[(int)Zona.Compra].cartas = m.Embaralhar(Enumerable.Range(primeira, t.baralho.Length).ToArray());
        }
        m.E.copias = copias.ToArray();
        m.Limpar();
        m.Inicio = m.E.Copia();
        m.Resolver();
        return m;
    }
    void Limpar() { diario = new List<Anotacao>(); Fatos = new List<FatoDeTurno>(); contados = 0; revelou = false; }

    // trecho: miolo
    /// Guardam o valor antigo: desfazer é ler o diário de trás para frente.
    void Mudar(Boneco b, Campo c, int valor) { if (b[c] == valor) return; diario.Add(new Anotacao { b = b, qual = (int)c, numero = b[c] }); b.numeros[(int)c] = valor; }
    void Mudar(Boneco b, Zona z, int[] cartas) { diario.Add(new Anotacao { b = b, qual = (int)z, cartas = b[z] }); b.montes[(int)z].cartas = cartas; }
    void Mudar(Andamento novo) { diario.Add(new Anotacao { agora = E.agora }); E.agora = novo; }
    void Voltar(List<Anotacao> um)
    {
        for (int i = um.Count - 1; i >= 0; i--)
            if (um[i].b == null) E.agora = um[i].agora;
            else if (um[i].cartas != null) um[i].b.montes[um[i].qual].cartas = um[i].cartas;
            else um[i].b.numeros[um[i].qual] = um[i].numero;
    }

    FatoDeTurno Fato(TipoDeFato tipo, string quem = "", string alvo = "", string nome = "", int n = 0)
    {
        var f = new FatoDeTurno { tipo = tipo, quem = quem, alvo = alvo, nome = nome, n = n };
        if (explorar != null) return f;
        for (; contados < diario.Count; contados++)
        {
            Anotacao x = diario[contados];
            if (x.b == null) continue;
            if (x.cartas != null) f.montes.Add((x.b.id, (Zona)x.qual, x.b.montes[x.qual].cartas));
            else f.numeros.Add((x.b.id, (Campo)x.qual, x.b.numeros[x.qual]));
        }
        Fatos.Add(f);
        return f;
    }

    /// Confere, aplica e enche Fatos. Devolve "" ou o motivo da recusa. Um erro no meio devolve o estado de antes.
    public string Fazer(ComandoDeTurno cmd)
    {
        string motivo = Validar(cmd);
        if (motivo != "") { Fatos = new List<FatoDeTurno>(); return motivo; }
        Limpar();
        try { Aplicar(cmd); Resolver(); } catch { Voltar(diario); throw; }
        for (int k = contados; k < diario.Count; k++) if (diario[k].b != null) { Fato(TipoDeFato.Ajuste); break; } // efeito novo que mudou um boneco e esqueceu de avisar
        historico.Push((cmd, diario, revelou));
        return "";
    }
    public bool Desfazer() { if (historico.Count == 0) return false; Voltar(historico.Pop().diario); return true; }
    /// Para o jogador: só volta o que não sorteou, não comprou carta e não passou a vez. Senão, desfazer vira espiar.
    public bool PodeDesfazer => historico.Count > 0 && !historico.Peek().revelou;

    /// A pilha resolve de cima para baixo, e cada efeito pode pôr outros em cima. Ela mora no estado: dá para salvar no meio de uma pergunta.
    void Empilhar(params ItemDaPilha[] itens) // o primeiro da lista fica em cima
    {
        Andamento a = E.agora;
        a.pilha = a.pilha.Concat(itens.Reverse()).ToArray();
        Mudar(a);
    }
    void Resolver()
    {
        for (int n = 0; E.agora.fim == "" && !E.agora.espera.Aberta; n++)
        {
            if (E.agora.pilha.Length == 0)
            {
                if (E.agora.vez.Length > 0) return;
                Empilhar(new ItemDaPilha { tipo = TipoDeEfeito.ProximaVez }); // ninguém da vez pode mais agir: passou, ou morreu no contra-ataque
            }
            Andamento a = E.agora; ItemDaPilha x = a.pilha[a.pilha.Length - 1];
            if (n == 500) throw new InvalidOperationException($"laço de efeitos: {x.tipo}");
            a.pilha = a.pilha.Take(a.pilha.Length - 1).ToArray();
            Mudar(a);
            Efeito(x);
        }
    }
    // fim: miolo

    /// De 0 a 2^32-1 (mulberry32). O gerador é um número só, dentro do estado: salvar, desfazer e repetir valem para ele também.
    uint Sortear()
    {
        unchecked
        {
            Andamento a = E.agora; a.sorte += 0x6D2B79F5; Mudar(a);
            revelou = true;
            uint s = a.sorte, t = (s ^ (s >> 15)) * (1 | s);
            t = (t + (t ^ (t >> 7)) * (61 | t)) ^ t;
            return t ^ (t >> 14);
        }
    }
    /// Um índice, com estes pesos: Escolha(70, 30) dá 0 em 70% das vezes. Todo acaso das regras passa por aqui, e por isso a prévia conhece todos os resultados.
    int Escolha(params int[] pesos)
    {
        int[] bons = Enumerable.Range(0, pesos.Length).Where(k => pesos[k] > 0).ToArray();
        if (bons.Length == 1) return bons[0]; // o que é certo não gasta sorte
        if (explorar != null) return explorar(pesos, bons);
        long x = Sortear() % (uint)pesos.Sum();
        foreach (int k in bons) if ((x -= pesos[k]) < 0) return k;
        return bons[bons.Length - 1];
    }
    int[] Embaralhar(int[] lista)
    {
        var c = (int[])lista.Clone();
        for (int i = c.Length - 1; i > 0; i--) { int k = (int)(Sortear() % (uint)(i + 1)); (c[i], c[k]) = (c[k], c[i]); }
        return c;
    }

    public Boneco Vivo(string id) => id != null && porId.TryGetValue(id, out Boneco b) && b.Vivo ? b : null;
    public IEnumerable<Boneco> Vivos => E.bonecos.Where(b => b.Vivo);
    public IEnumerable<Boneco> Inimigos(Boneco u) => Vivos.Where(x => x.lado != u.lado);
    public TipoDeBoneco Tipo(Boneco u) => tipos[u.tipo];
    public string LadoDaVez { get { string id = E.agora.espera.Aberta ? E.agora.espera.quem : E.agora.vez.FirstOrDefault(); return id == null ? "" : porId[id].lado; } }

    /// Onde u pode parar. Aliado deixa passar, inimigo barra, e ninguém para em cima de ninguém.
    public List<int> Destinos(Boneco u, out Grade.Alcancadas alcance, int passos = -1)
    {
        alcance = null;
        if (passos < 0) passos = u[Campo.Passos];
        if (Grade == null || passos < 1) return new List<int>();
        var cheias = new HashSet<int>(Vivos.Select(x => x[Campo.Em]));
        alcance = Grade.Alcance(u[Campo.Em], passos, new HashSet<int>(Inimigos(u).Select(x => x[Campo.Em])));
        return alcance.Ordem.Where(c => !cheias.Contains(c)).ToList();
    }
    /// Onde u consegue acertar alguém neste turno, andando antes: a área vermelha que a tela mostra ao tocar no inimigo.
    public List<int> Ameaca(Boneco u)
    {
        List<int> de = Destinos(u, out _, Tipo(u).passos); de.Add(u[Campo.Em]);
        AcaoDeTurno[] golpes = Tipo(u).acoes.Select(a => acoes[a]).Where(a => a.alvo == Alvo.Inimigo).ToArray();
        return Enumerable.Range(0, Grade.Custo.Length).Where(c => Grade.Custo[c] > 0 && golpes.Any(a => de.Any(d => Grade.Distancia(d, c) <= a.alcance && (!a.visao || Grade.Ve(d, c))))).ToList();
    }
    /// O que o comando usa: uma ação do tipo dele, ou uma carta da mão. Os dois são a mesma coisa daqui em diante.
    AcaoDeTurno Uso(Boneco u, ComandoDeTurno c, out int custo)
    {
        custo = 0;
        if (c.carta >= 0 ? !u[Zona.Mao].Contains(c.carta) : !Tipo(u).acoes.Contains(c.acao)) return null;
        AcaoDeTurno def = acoes[c.carta >= 0 ? E.copias[c.carta].acao : c.acao];
        custo = c.carta >= 0 ? E.copias[c.carta].custo : def.custo;
        return def;
    }
    /// Por que não vale mirar aí: "" quando vale.
    string Mira(Boneco u, AcaoDeTurno def, string alvo)
    {
        if (def.alvo == Alvo.Eu || def.alvo == Alvo.Todos) return alvo == "" ? "" : "alvo";
        Boneco t = Vivo(alvo);
        if (t == null || (t.lado == u.lado) != (def.alvo == Alvo.Aliado)) return "alvo";
        if (Grade != null && Grade.Distancia(u[Campo.Em], t[Campo.Em]) > def.alcance) return "longe";
        return Grade != null && def.visao && !Grade.Ve(u[Campo.Em], t[Campo.Em]) ? "visao" : "";
    }
    /// "" ou o motivo da recusa, para a tela explicar. O comando pode vir da rede: nada aqui confia nele.
    public string Validar(ComandoDeTurno c)
    {
        Andamento a = E.agora;
        if (a.fim != "") return "fim";
        if (a.espera.Aberta) return c.tipo == TipoDeComando.Responder && c.quem == a.espera.quem && (c.reacao == "" || a.espera.opcoes.Contains(c.reacao)) ? "" : "espera";
        if (!a.vez.Contains(c.quem)) return "vez";
        Boneco u = porId[c.quem];
        if (c.tipo == TipoDeComando.Passar) return "";
        if (c.tipo == TipoDeComando.Mover) return Destinos(u, out _).Contains(c.para) ? "" : "longe";
        AcaoDeTurno def = c.tipo == TipoDeComando.Agir ? Uso(u, c, out int custo) : Uso(u, default, out custo);
        return def == null ? "comando" : custo > u[Campo.Energia] ? "energia" : Mira(u, def, c.alvo);
    }
    /// Tudo o que dá para fazer agora. A tela acende, a máquina escolhe e o teste sorteia a partir daqui.
    public List<ComandoDeTurno> Comandos()
    {
        var saida = new List<ComandoDeTurno>(); Andamento a = E.agora;
        if (a.fim != "") return saida;
        if (a.espera.Aberta)
        {
            saida.Add(ComandoDeTurno.Responder(a.espera.quem, ""));
            saida.AddRange(a.espera.opcoes.Select(o => ComandoDeTurno.Responder(a.espera.quem, o)));
            return saida;
        }
        foreach (string quem in a.vez)
        {
            Boneco u = porId[quem];
            string[] alvos = new[] { "" }.Concat(E.bonecos.Select(b => b.id)).ToArray();
            saida.Add(ComandoDeTurno.Passar(quem));
            foreach (string acao in Tipo(u).acoes) saida.AddRange(alvos.Select(x => ComandoDeTurno.Agir(quem, acao, x)).Where(c => Validar(c) == ""));
            foreach (int carta in u[Zona.Mao]) saida.AddRange(alvos.Select(x => ComandoDeTurno.Jogar(quem, carta, x)).Where(c => Validar(c) == ""));
            saida.AddRange(Destinos(u, out _).Select(para => ComandoDeTurno.Mover(quem, para)));
        }
        return saida;
    }

    Func<int[], int[], int> explorar; // só dentro de Ramos()

    /// Todos os resultados possíveis de um comando, cada um com o peso dele. Joga de verdade e desfaz: a prévia e o golpe não têm como discordar.
    public List<(double peso, T valor)> Ramos<T>(ComandoDeTurno cmd, Func<Mesa, T> ler, int limite = 256)
    {
        var saida = new List<(double, T)>();
        var fila = new Stack<List<int>>();
        fila.Push(new List<int>());
        try
        {
            while (fila.Count > 0 && saida.Count < limite)
            {
                List<int> roteiro = fila.Pop(); int i = 0; double peso = 1;
                explorar = (pesos, bons) =>
                {
                    if (i == roteiro.Count)
                    {
                        foreach (int outro in bons.Skip(1)) fila.Push(new List<int>(roteiro) { outro });
                        roteiro.Add(bons[0]);
                    }
                    int k = roteiro[i++];
                    peso *= (double)pesos[k] / pesos.Sum();
                    return k;
                };
                if (Fazer(cmd) != "") break;
                saida.Add((peso, ler(this)));
                Desfazer();
            }
        }
        finally { explorar = null; }
        return saida;
    }
    public sealed class Previsto { public double chance, cai; public int min = int.MaxValue, max = int.MinValue; }
    /// Para a tela, antes de confirmar: a chance de b1 perder vida, quanto, e a de cair. Perda negativa é cura. Para na pergunta ao adversário: a resposta é dele.
    public Dictionary<string, Previsto> Prever(ComandoDeTurno cmd)
    {
        var r = new Dictionary<string, Previsto>();
        int[] antes = E.bonecos.Select(b => b[Campo.Vida]).ToArray();
        foreach (var (peso, vidas) in Ramos(cmd, m => m.E.bonecos.Select(b => b[Campo.Vida]).ToArray()))
            for (int k = 0; k < antes.Length; k++)
            {
                int perde = antes[k] - vidas[k];
                if (perde == 0) continue;
                if (!r.TryGetValue(E.bonecos[k].id, out Previsto x)) r[E.bonecos[k].id] = x = new Previsto();
                x.chance += peso; x.min = Math.Min(x.min, perde); x.max = Math.Max(x.max, perde);
                if (vidas[k] == 0) x.cai += peso;
            }
        return r;
    }

    /// Quem age agora, e se a rodada virou. Os três modos usam a mesma função, e a barra de ordem também.
    (Boneco[] quem, bool virou) Proximos(Boneco[] quais)
    {
        // OrderBy, e não List.Sort: o Sort não é estável. E o id desempata byte a byte, porque a ordem alfabética muda com o idioma do aparelho.
        if (Dados.iniciativa == Iniciativa.Linha) return (quais.OrderBy(u => u[Campo.Quando]).ThenByDescending(u => Tipo(u).vel).ThenBy(u => u.id, StringComparer.Ordinal).Take(1).ToArray(), true); // aqui a rodada conta as vezes
        Boneco[] faltam = quais.Where(u => u[Campo.Agiu] == 0).ToArray(); bool virou = faltam.Length == 0;
        if (virou) faltam = quais;
        if (Dados.iniciativa == Iniciativa.Velocidade) return (faltam.OrderByDescending(u => Tipo(u).vel).ThenBy(u => u.id, StringComparer.Ordinal).Take(1).ToArray(), virou);
        string lado = Dados.lados.First(l => faltam.Any(u => u.lado == l)); // Lados: o lado inteiro age, na ordem que quiser
        return (faltam.Where(u => u.lado == lado).ToArray(), virou);
    }
    /// A espera na linha do tempo: ação rápida (tempo 50) volta antes. Inteiro, para não acumular erro.
    int Espera(Boneco u, int demora) => (demora > 0 ? demora : 50) * 100 / Tipo(u).vel;
    /// As próximas n vezes, para a barra de ordem, supondo ação comum de todos.
    public List<string> Ordem(int n)
    {
        Boneco[] copia = Vivos.Select(u => u.Copia()).ToArray(), quem = copia.Where(u => E.agora.vez.Contains(u.id)).ToArray();
        var saida = new List<string>();
        while (saida.Count < n)
        {
            foreach (Boneco u in quem) { saida.Add(u.id); u.numeros[(int)Campo.Agiu] = 1; u.numeros[(int)Campo.Quando] += Espera(u, 100); }
            bool virou; (quem, virou) = Proximos(copia);
            if (virou) foreach (Boneco u in copia) u.numeros[(int)Campo.Agiu] = 0;
        }
        return saida.GetRange(0, n);
    }
}
