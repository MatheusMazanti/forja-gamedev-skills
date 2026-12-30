// trecho: dados
using System;
using System.Collections.Generic;
using System.Linq;

public enum Iniciativa { Lados, Velocidade, Linha }
public enum Campo { Em, Vida, Bloqueio, Energia, Passos, Reacao, Agiu, Demora, Quando, Veneno, Fraco } // estado novo entra no fim: o número vai para o save
public enum Zona { Compra, Mao, Descarte, Exilio }
public enum Alvo { Inimigo, Aliado, Eu, Todos }
public enum Momento { Antes, Depois, Passo }
public enum TipoDeEfeito { Passo, Janela, Reagir, ProximaVez, ComecoDaVez, FimDaVez, Golpe, Dano, Cura, Soma, Comprar, Anular, Empurrar } // os seis primeiros são do motor. Efeito novo entra no fim: o Inspector grava o número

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
        void Se(bool ruim, string texto) { if (ruim) erros.Add(texto); }
        void Acao(AcaoDeTurno a, string onde)
        {
            Se(a.faz == null || a.faz.Length == 0, $"{onde}: sem efeitos");
            Se(temMapa && a.alcance < 1 && (a.alvo == Alvo.Inimigo || a.alvo == Alvo.Aliado), $"{onde}: alcance 0 não acerta ninguém");
            foreach (EfeitoDeTurno x in a.faz ?? new EfeitoDeTurno[0])
            {
                Se(x.tipo == TipoDeEfeito.Golpe ? x.chance < 1 || x.chance > 100 || x.max < x.min : x.tipo <= TipoDeEfeito.FimDaVez, $"{onde}: efeito {x.tipo} com chance {x.chance} e dano de {x.min} a {x.max}");
                Se(x.mais.Any(y => y.tipo <= TipoDeEfeito.Golpe), $"{onde}: 'mais' só aceita efeito simples");
            }
        }
        foreach (AcaoDeTurno a in acoes) Acao(a, $"ação {a.id}");
        foreach (EstadoDeBoneco s in estados) Se(s.dano == 0 && s.forca == 0, $"estado {s.campo}: força 0 zera o dano de quem o carrega");
        foreach (TipoDeBoneco t in tipos)
        {
            Se(t.vida < 1 || t.vel < 1, $"tipo {t.id}: vida e vel começam em 1");
            foreach (string nome in t.acoes.Concat(t.baralho)) Se(acoes.All(a => a.id != nome), $"tipo {t.id}: a ação '{nome}' não existe");
            foreach (ReacaoDeTurno r in t.reacoes) Acao(r, $"reação {t.id}/{r.id}");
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
[Serializable] public sealed class EstadoDeBoneco { public Campo campo; public int dano; public int forca = 100; } // forca: porcentagem do dano que o portador causa
[Serializable] public sealed class TipoDeBoneco { public string id; public int vida, vel, energia, passos, mao; public string[] acoes = { }, baralho = { }; public ReacaoDeTurno[] reacoes = { }; }
[Serializable] public class AcaoDeTurno { public string id; public Alvo alvo; public int custo, alcance = 99, tempo = 100; public bool visao, exila; public EfeitoDeTurno[] faz; }
[Serializable] public sealed class ReacaoDeTurno : AcaoDeTurno { public Momento quando; public bool pergunta; }
[Serializable] public class EfeitoSimples { public TipoDeEfeito tipo; public int n; public Campo campo; }
[Serializable] public sealed class EfeitoDeTurno : EfeitoSimples { public int chance = 100, min, max; public EfeitoSimples[] mais = { }; } // mais: só quando o golpe acerta
[Serializable] public sealed class LugarInicial { public string id, tipo, lado; public int em = -1; }
// fim: dados
