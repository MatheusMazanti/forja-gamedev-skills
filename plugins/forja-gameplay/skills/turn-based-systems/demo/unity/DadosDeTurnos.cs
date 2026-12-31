// trecho: dados
using System;
using System.Collections.Generic;
using System.Linq;

public enum Iniciativa { Lados, Velocidade, Linha }
public enum Campo { Em, Vida, Bloqueio, Energia, Passos, Reacao, Agiu, Demora, Quando, Veneno, Fraco } // estado novo entra no fim: o número vai para o save
public enum Zona { Compra, Mao, Descarte, Exilio, Jogo } // Jogo: a carta que está sendo resolvida
public enum Alvo { Inimigo, Aliado, Eu, Todos, Carta }  // Carta: outra carta da mão
public enum Momento { Antes, Depois, Passo }
public enum TipoDeEfeito { Passo, Janela, Reagir, ProximaVez, ComecoDaVez, Guardar, FimDaVez, Golpe, Dano, Cura, Soma, Comprar, Anular, Empurrar, Parar, Baratear, Planejar } // os sete primeiros e Planejar são do motor. Efeito novo entra no fim: o Inspector grava o número

/// O que o jogo tem, igual para todas as partidas. Ponha em um ScriptableObject e edite no Inspector. Um id não pode se repetir na lista dele.
[Serializable] public sealed class DadosDeTurnos
{
    public int versao = 1;
    public Iniciativa iniciativa;
    public string[] lados;
    public bool temMapa;
    public MapaDaGrade mapa;
    public EstadoDeBoneco[] estados;
    public TipoDeBoneco[] tipos;
    public AcaoDeTurno[] acoes;     // golpe, magia e carta são a mesma coisa
    public LugarInicial[] unidades;

    /// Erros de preenchimento, para mostrar ao começar. Item novo em lista do Inspector pode nascer zerado, sem os padrões daqui.
    public List<string> Erros()
    {
        var erros = new List<string>();
        var somaveis = new HashSet<Campo>(estados.Select(s => s.campo)) { Campo.Bloqueio, Campo.Energia, Campo.Passos, Campo.Reacao };
        void Se(bool ruim, string texto) { if (ruim) erros.Add(texto); }
        void Acao(AcaoDeTurno a, string onde)
        {
            Se(a.faz == null || a.faz.Length == 0, $"{onde}: sem efeitos");
            Se(temMapa && a.alcance < 1 && (a.alvo == Alvo.Inimigo || a.alvo == Alvo.Aliado), $"{onde}: alcance 0 não acerta ninguém");
            var momento = (a as ReacaoDeTurno)?.quando;
            Se(momento != null && a.alvo == Alvo.Carta, $"{onde}: reação não escolhe carta");
            foreach (EfeitoDeTurno x in a.faz ?? new EfeitoDeTurno[0])
            {
                Se(x.tipo == TipoDeEfeito.Golpe ? x.chance < 1 || x.chance > 100 || x.max < x.min : x.tipo <= TipoDeEfeito.FimDaVez || x.tipo == TipoDeEfeito.Planejar, $"{onde}: efeito {x.tipo} com chance {x.chance} e dano de {x.min} a {x.max}");
                Se(x.mais.Any(y => y.tipo <= TipoDeEfeito.Golpe), $"{onde}: 'mais' só aceita efeito simples");
                foreach (EfeitoSimples y in x.mais.Prepend(x))
                {
                    bool simples = y.tipo == TipoDeEfeito.Dano || y.tipo == TipoDeEfeito.Cura || y.tipo == TipoDeEfeito.Comprar;
                    Se((simples || y.tipo == TipoDeEfeito.Empurrar || y.tipo == TipoDeEfeito.Baratear) && y.n < 1, $"{onde}: {y.tipo} com n {y.n}");
                    Se(y.tipo == TipoDeEfeito.Soma && !somaveis.Contains(y.campo), $"{onde}: Soma no campo {y.campo}, que não é número de jogo nem está em estados");
                    Se(y.emMim && !simples && y.tipo != TipoDeEfeito.Soma, $"{onde}: emMim não vale em {y.tipo}");
                    Se(y.tipo == TipoDeEfeito.Empurrar && !temMapa, $"{onde}: Empurrar precisa de mapa");
                    Se(y.tipo == TipoDeEfeito.Anular && momento != Momento.Antes, $"{onde}: Anular só vale em reação Antes. Para interromper quem anda, use Parar");
                    Se(y.tipo == TipoDeEfeito.Parar && momento != Momento.Passo, $"{onde}: Parar só vale em reação Passo");
                    Se(y.tipo == TipoDeEfeito.Baratear && a.alvo != Alvo.Carta, $"{onde}: Baratear precisa de alvo Carta");
                }
            }
        }
        foreach (AcaoDeTurno a in acoes) Acao(a, $"ação {a.id}");
        foreach (EstadoDeBoneco s in estados)
        {
            Se(s.campo < Campo.Veneno, $"estado no campo {s.campo}, que é do motor: escolha o campo dele"); // Em, a casa do boneco, é o primeiro da lista e o padrão do Inspector
            Se(s.forca < 1 || s.sofre < 1, $"estado {s.campo}: forca ou sofre em 0 zera o dano");
        }
        if (temMapa)
        {
            Se(mapa.custo == null || mapa.custo.Length == 0 || mapa.largura < 1 || mapa.custo.Length % mapa.largura != 0, "mapa: o custo precisa de linhas completas");
            Se(mapa.cobertura.Length > 0 && mapa.cobertura.Length != mapa.custo?.Length, "mapa: cobertura precisa de um número por casa, ou ficar vazia");
        }
        foreach (TipoDeBoneco t in tipos)
        {
            Se(t.vida < 1 || t.vel < 1, $"tipo {t.id}: vida e vel começam em 1");
            Se(t.reacoes.Length > 0 && t.reage < 1, $"tipo {t.id}: tem reações, e reage 0 não deixa usar nenhuma");
            foreach (string nome in t.acoes.Concat(t.baralho)) Se(acoes.All(a => a.id != nome), $"tipo {t.id}: a ação '{nome}' não existe");
            foreach (ReacaoDeTurno r in t.reacoes) Acao(r, $"reação {t.id}/{r.id}");
            Se(t.plano.Length > 0 && temMapa, $"tipo {t.id}: plano é para jogo sem mapa");
            foreach (PassoDoPlano p in t.plano)
            {
                Se(p.opcoes.Length == 0, $"tipo {t.id}: passo vazio no plano");
                foreach (string nome in p.opcoes) Se(!t.acoes.Contains(nome) || acoes.Any(a => a.id == nome && (a.custo > t.energia || a.alvo == Alvo.Carta)), $"tipo {t.id}: a jogada '{nome}' do plano não está nas ações dele, custa mais que a energia ou pede uma carta");
            }
        }
        foreach (LugarInicial u in unidades)
        {
            Se(tipos.All(t => t.id != u.tipo) || !lados.Contains(u.lado), $"boneco {u.id}: tipo '{u.tipo}' ou lado '{u.lado}' não existe");
            Se(unidades.Count(x => x.id == u.id || (temMapa && x.em == u.em)) > 1, $"boneco {u.id}: id repetido, ou dois na mesma casa");
            Se(temMapa && (u.em < 0 || u.em >= mapa.custo.Length || mapa.custo[u.em] < 1), $"boneco {u.id}: a casa {u.em} é parede ou está fora do mapa");
        }
        return erros;
    }
}
[Serializable] public sealed class EstadoDeBoneco { public Campo campo; public int dano; public int forca = 100, sofre = 100; } // porcentagem do dano que o portador causa, e do que ele leva
[Serializable] public sealed class TipoDeBoneco { public string id; public int vida, vel, energia, passos, mao, reage = 1; public string[] acoes = { }, baralho = { }; public ReacaoDeTurno[] reacoes = { }; public PassoDoPlano[] plano = { }; } // reage: quantas reações por rodada. plano: o inimigo mostra o que vai fazer, nesta ordem, em roda
[Serializable] public sealed class PassoDoPlano { public string[] opcoes = { }; } // mais de uma: sorteio. Repetir o nome aumenta a chance
[Serializable] public class AcaoDeTurno { public string id; public Alvo alvo; public int custo, alcance = 99, tempo = 100; public bool visao, exila, encerra; public EfeitoDeTurno[] faz; } // encerra: quem usa não anda nem age mais nesta vez
[Serializable] public sealed class ReacaoDeTurno : AcaoDeTurno { public Momento quando; public bool pergunta; }
[Serializable] public class EfeitoSimples { public TipoDeEfeito tipo; public int n; public Campo campo; public bool emMim; } // emMim: cai em quem usou, e não no alvo
[Serializable] public sealed class EfeitoDeTurno : EfeitoSimples { public int chance = 100, min, max; public EfeitoSimples[] mais = { }; } // mais: só quando o golpe acerta
[Serializable] public sealed class LugarInicial { public string id, tipo, lado; public int em = -1; }
// fim: dados
