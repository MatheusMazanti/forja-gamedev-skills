using System;
using System.Collections.Generic;
using System.Linq;

public sealed partial class Mesa
{
    void Aplicar(ComandoDeTurno c)
    {
        Boneco u = porId[c.quem];
        if (c.tipo == TipoDeComando.Mover) // casa a casa, para a reação caber no meio
        {
            Destinos(u, out Grade.Alcancadas alcance);
            Empilhar(alcance.Caminho(c.para).Select(casa => new ItemDaPilha { tipo = TipoDeEfeito.Passo, de = u.id, casa = casa }).ToArray());
        }
        else if (c.tipo == TipoDeComando.Agir)
        {
            AcaoDeTurno def = Uso(u, c, out int custo);
            Mudar(u, Campo.Energia, u[Campo.Energia] - custo);
            Mudar(u, Campo.Demora, u[Campo.Demora] + def.tempo);
            if (c.carta >= 0) // sai da mão antes do efeito: "compre 2" com a mão cheia já conta esta vaga
            {
                Zona destino = def.exila ? Zona.Exilio : Zona.Descarte;
                Mudar(u, Zona.Mao, u[Zona.Mao].Where(k => k != c.carta).ToArray());
                Mudar(u, destino, u[destino].Append(c.carta).ToArray());
            }
            Fato(TipoDeFato.Agiu, u.id, c.alvo, def.id);
            Lancar(def, u, c.alvo, false);
        }
        else if (c.tipo == TipoDeComando.Passar) Empilhar(new ItemDaPilha { tipo = TipoDeEfeito.FimDaVez, de = u.id });
        else
        {
            Andamento a = E.agora; string contra = a.espera.contra;
            a.espera = default; Mudar(a);
            if (c.reacao != "") Empilhar(new ItemDaPilha { tipo = TipoDeEfeito.Reagir, de = u.id, em = contra, reacao = c.reacao });
        }
    }

    /// Põe na pilha os efeitos de uma ação, carta ou reação, para cada alvo.
    void Lancar(AcaoDeTurno def, Boneco de, string alvo, bool reagindo)
    {
        IEnumerable<string> alvos = def.alvo == Alvo.Eu ? new[] { de.id } : def.alvo != Alvo.Todos ? new[] { alvo }
            : Inimigos(de).Where(x => Grade == null || Grade.Distancia(de[Campo.Em], x[Campo.Em]) <= def.alcance).Select(x => x.id);
        Empilhar(alvos.SelectMany(em => def.faz.Select(x => new ItemDaPilha { tipo = x.tipo, de = de.id, em = em, n = x.n, campo = x.campo, chance = x.chance, min = x.min, max = x.max, mais = x.mais, reagindo = reagindo })).ToArray());
    }

    /// Um caso por tipo de efeito. Carta, golpe, veneno e reação nova entram nos dados, e não aqui.
    void Efeito(ItemDaPilha x)
    {
        Boneco de = Vivo(x.de), em = Vivo(x.em); // null quando caiu, ou quando o efeito não usa
        switch (x.tipo)
        {
            case TipoDeEfeito.ProximaVez: ProximaVez(); break;
            case TipoDeEfeito.ComecoDaVez: ComecoDaVez(porId[x.de]); break;
            case TipoDeEfeito.FimDaVez: FimDaVez(porId[x.de]); break;
            case TipoDeEfeito.Passo:
                if (de == null) break; // caiu no meio do caminho
                Mudar(de, Campo.Passos, de[Campo.Passos] - Grade.Custo[x.casa]);
                Mudar(de, Campo.Em, x.casa);
                Fato(TipoDeFato.Andou, x.de).casa = x.casa;
                Empilhar(Inimigos(de).Select(i => new ItemDaPilha { tipo = TipoDeEfeito.Janela, quando = Momento.Passo, de = i.id, em = x.de }).ToArray());
                break;
            case TipoDeEfeito.Golpe: if (de != null && em != null) Golpe(x, de); break;
            case TipoDeEfeito.Janela: if (de != null && em != null) Janela(x.quando, de, x.em); break;
            case TipoDeEfeito.Reagir:
                de = porId[x.de];
                Mudar(de, Campo.Reacao, de[Campo.Reacao] - 1);
                revelou = true;
                Fato(TipoDeFato.Reagiu, x.de, x.em, x.reacao);
                Lancar(Tipo(de).reacoes.First(r => r.id == x.reacao), de, x.em, true);
                break;
            case TipoDeEfeito.Anular: { Andamento a = E.agora; a.pilha = a.pilha.Take(a.pilha.Length - 1).ToArray(); Mudar(a); break; } // o que está embaixo da reação é o golpe que ela interrompeu
            case TipoDeEfeito.Dano: if (em != null) Dano(em, x.n, x.direto); break;
            case TipoDeEfeito.Cura: if (em != null) { Mudar(em, Campo.Vida, Math.Min(Tipo(em).vida, em[Campo.Vida] + x.n)); Fato(TipoDeFato.Curou, x.em, n: x.n); } break;
            case TipoDeEfeito.Soma: if (em != null) { Mudar(em, x.campo, em[x.campo] + x.n); Fato(TipoDeFato.Somou, x.em, nome: x.campo.ToString(), n: x.n); } break; // bloqueio, energia, veneno, fraco
            case TipoDeEfeito.Comprar: if (em != null) Comprar(em, x.n); break;
            case TipoDeEfeito.Empurrar: if (em != null) Empurrar(porId[x.de], em, x.n); break;
            default: throw new InvalidOperationException($"efeito sem regra: {x.tipo}");
        }
    }

    void ProximaVez()
    {
        var (quem, virou) = Proximos(Vivos.ToArray());
        Andamento a = E.agora;
        if (virou || a.rodada == 0) a.rodada++;
        a.vez = quem.Select(u => u.id).ToArray();
        Mudar(a);
        if (virou) foreach (Boneco u in Vivos) Mudar(u, Campo.Agiu, 0);
        revelou = true;
        FatoDeTurno f = Fato(TipoDeFato.Vez, n: a.rodada); f.lista = a.vez;
        Empilhar(a.vez.Select(id => new ItemDaPilha { tipo = TipoDeEfeito.ComecoDaVez, de = id }).ToArray());
    }
    void ComecoDaVez(Boneco u)
    {
        TipoDeBoneco t = Tipo(u);
        Mudar(u, Campo.Energia, t.energia); Mudar(u, Campo.Passos, t.passos); Mudar(u, Campo.Reacao, t.reacoes.Length > 0 ? 1 : 0); Mudar(u, Campo.Bloqueio, 0); Mudar(u, Campo.Demora, 0);
        Fato(TipoDeFato.Comecou, u.id);
        if (t.mao > 0) Empilhar(new ItemDaPilha { tipo = TipoDeEfeito.Comprar, em = u.id, n = t.mao });
    }
    void FimDaVez(Boneco u)
    {
        var dores = new List<ItemDaPilha>();
        if (u[Zona.Mao].Length > 0) { Mudar(u, Zona.Descarte, u[Zona.Descarte].Concat(u[Zona.Mao]).ToArray()); Mudar(u, Zona.Mao, new int[0]); }
        foreach (EstadoDeBoneco s in Dados.estados) // o único lugar em que a duração cai
        {
            if (u[s.campo] <= 0) continue;
            if (s.dano > 0) dores.Add(new ItemDaPilha { tipo = TipoDeEfeito.Dano, em = u.id, n = s.dano, direto = true });
            Mudar(u, s.campo, u[s.campo] - 1);
        }
        Mudar(u, Campo.Agiu, 1);
        Mudar(u, Campo.Quando, u[Campo.Quando] + Espera(u, u[Campo.Demora]));
        TirarDaVez(u);
        Fato(TipoDeFato.Terminou, u.id);
        Empilhar(dores.ToArray());
    }
    void TirarDaVez(Boneco u) { Andamento a = E.agora; a.vez = a.vez.Where(id => id != u.id).ToArray(); Mudar(a); }

    void Golpe(ItemDaPilha x, Boneco de)
    {
        ItemDaPilha NaJanela(Momento quando) => new ItemDaPilha { tipo = TipoDeEfeito.Janela, quando = quando, de = x.em, em = x.de };
        if (!x.avisado) { x.avisado = true; Empilhar(NaJanela(Momento.Antes), x); return; } // volta para a pilha, embaixo da reação
        ItemDaPilha[] depois = x.reagindo ? new ItemDaPilha[0] : new[] { NaJanela(Momento.Depois) }; // ninguém revida um revide
        if (Escolha(x.chance, 100 - x.chance) == 1) { Fato(TipoDeFato.Errou, x.de, x.em); Empilhar(depois); return; }
        int n = x.min + Escolha(Enumerable.Repeat(1, x.max - x.min + 1).ToArray());
        foreach (EstadoDeBoneco s in Dados.estados) if (de[s.campo] > 0) n = n * s.forca / 100;
        var itens = new List<ItemDaPilha> { new ItemDaPilha { tipo = TipoDeEfeito.Dano, em = x.em, n = n } };
        foreach (EfeitoSimples y in x.mais) itens.Add(new ItemDaPilha { tipo = y.tipo, de = x.de, em = x.em, n = y.n, campo = y.campo });
        Empilhar(itens.Concat(depois).ToArray());
    }

    /// O momento de reagir: antes do golpe, depois dele, ou a cada passo na área vigiada.
    void Janela(Momento quando, Boneco u, string contra)
    {
        if (u[Campo.Reacao] < 1) return; // cada um reage uma vez por rodada
        ReacaoDeTurno[] opcoes = Tipo(u).reacoes.Where(r => r.quando == quando && (r.alvo == Alvo.Eu || Mira(u, r, contra) == "")).ToArray();
        if (opcoes.Length == 0) return;
        if (!opcoes.Any(r => r.pergunta)) { Empilhar(new ItemDaPilha { tipo = TipoDeEfeito.Reagir, de = u.id, em = contra, reacao = opcoes[0].id }); return; }
        Andamento a = E.agora; // a partida para aqui, com a pilha guardada, até vir o comando Responder
        a.espera = new Pergunta { quem = u.id, contra = contra, opcoes = opcoes.Select(r => r.id).ToArray() };
        Mudar(a);
        revelou = true;
        Fato(TipoDeFato.Pergunta, u.id, contra).lista = a.espera.opcoes;
    }

    void Dano(Boneco t, int n, bool direto)
    {
        int seguro = direto ? 0 : Math.Min(t[Campo.Bloqueio], n);
        Mudar(t, Campo.Bloqueio, t[Campo.Bloqueio] - seguro);
        Mudar(t, Campo.Vida, Math.Max(0, t[Campo.Vida] - n + seguro));
        Fato(TipoDeFato.Dano, t.id, n: n - seguro).seguro = seguro;
        if (t.Vivo) return;
        TirarDaVez(t); // sem isto, o jogo espera para sempre a jogada de quem morreu no contra-ataque
        Fato(TipoDeFato.Caiu, t.id);
        string[] lados = Vivos.Select(u => u.lado).Distinct().ToArray();
        if (lados.Length > 1) return;
        Andamento a = E.agora; a.pilha = new ItemDaPilha[0]; a.fim = lados[0]; Mudar(a);
        Fato(TipoDeFato.Fim, nome: a.fim);
    }

    void Comprar(Boneco u, int n)
    {
        for (int i = 0; i < n && u[Zona.Mao].Length < 10; i++)
        {
            if (u[Zona.Compra].Length == 0) { Mudar(u, Zona.Compra, Embaralhar(u[Zona.Descarte])); Mudar(u, Zona.Descarte, new int[0]); }
            int[] compra = u[Zona.Compra];
            if (compra.Length == 0) return;
            int carta = compra[compra.Length - 1];
            Mudar(u, Zona.Compra, compra.Take(compra.Length - 1).ToArray());
            Mudar(u, Zona.Mao, u[Zona.Mao].Append(carta).ToArray());
            revelou = true;
            Fato(TipoDeFato.Comprou, u.id).carta = carta;
        }
    }

    // trecho: empurrar
    /// Empurra o alvo n casas para longe de quem bateu de perto. Parede, beirada do mapa ou outro boneco no caminho: para ali e leva 2 de dano.
    void Empurrar(Boneco de, Boneco alvo, int n)
    {
        var (q, r) = Grade.Eixo(de[Campo.Em]); var (s, t) = Grade.Eixo(alvo[Campo.Em]);
        for (int i = 1; i <= n; i++)
        {
            int casa = Grade.Casa(s + (s - q) * i, t + (t - r) * i);
            if (casa < 0 || Grade.Custo[casa] == 0 || Vivos.Any(u => u[Campo.Em] == casa))
            {
                Empilhar(new ItemDaPilha { tipo = TipoDeEfeito.Dano, em = alvo.id, n = 2 }); // o dano é outro efeito: a morte, a vez e o fim já estão lá
                return;
            }
            Mudar(alvo, Campo.Em, casa);
            Fato(TipoDeFato.Empurrado, alvo.id).casa = casa;
        }
    }
    // fim: empurrar
}
