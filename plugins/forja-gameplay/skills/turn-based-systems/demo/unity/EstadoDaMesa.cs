using System;
using System.Collections.Generic;
using System.Linq;

/// Tudo o que muda na partida, só com tipos que o JsonUtility grava. Quem escreve aqui é a Mesa.
[Serializable] public sealed class EstadoDaMesa
{
    public int versao;
    public Andamento agora;
    public CopiaDeCarta[] copias;
    public Boneco[] bonecos;
    public EstadoDaMesa Copia() => new EstadoDaMesa { versao = versao, agora = agora, copias = (CopiaDeCarta[])copias.Clone(), bonecos = bonecos.Select(b => b.Copia()).ToArray() };
}
/// struct de propósito: guardar o valor antigo é copiar. Os vetores são trocados, e nunca alterados por dentro.
[Serializable] public struct Andamento { public uint sorte; public int rodada; public string[] vez; public ItemDaPilha[] pilha; public Pergunta espera; public string fim; }
[Serializable] public struct Pergunta { public string quem, contra; public string[] opcoes; public bool Aberta => !string.IsNullOrEmpty(quem); }
/// O que o inimigo anunciou: a ação e o alvo. O número nunca fica aqui, porque ele muda com o jogo. tem: o tipo dele tem plano.
[Serializable] public struct Intencao { public bool tem; public int plano; public string acao, alvo; public bool Aberta => tem && !string.IsNullOrEmpty(acao); }
[Serializable] public struct CopiaDeCarta { public string acao; public int custo; }
[Serializable] public struct MonteDeCartas { public int[] cartas; }
[Serializable] public struct ItemDaPilha
{
    public TipoDeEfeito tipo;
    public string de, em, reacao;
    public int n, casa, carta, chance, min, max;
    public int[] casas; // o resto do caminho, a partir de casa
    public Campo campo;
    public Zona zona;
    public Momento quando;
    public bool avisado, reagindo, direto;
    public EfeitoSimples[] mais;
}
[Serializable] public sealed class Boneco
{
    public static readonly int Campos = Enum.GetValues(typeof(Campo)).Length, Zonas = Enum.GetValues(typeof(Zona)).Length;
    public string id, tipo, lado;
    public Intencao intencao;
    public int[] numeros = new int[Campos];
    public MonteDeCartas[] montes = Enumerable.Range(0, Zonas).Select(_ => new MonteDeCartas { cartas = new int[0] }).ToArray();

    public int this[Campo c] => numeros[(int)c];
    public int[] this[Zona z] => montes[(int)z].cartas;
    public bool Vivo => this[Campo.Vida] > 0;
    public Boneco Copia() => new Boneco { id = id, tipo = tipo, lado = lado, intencao = intencao, numeros = (int[])numeros.Clone(), montes = (MonteDeCartas[])montes.Clone() };
    /// O save de uma versão com menos estados tem o vetor menor.
    public void Completar()
    {
        if (numeros.Length < Campos) Array.Resize(ref numeros, Campos);
        while (montes.Length < Zonas) montes = montes.Append(new MonteDeCartas { cartas = new int[0] }).ToArray();
    }
}

public enum TipoDeComando { Passar, Agir, Mover, Responder }
/// carta, outra e para valem -1 quando não se aplicam: 0 é uma carta, e uma casa.
[Serializable] public struct ComandoDeTurno
{
    public TipoDeComando tipo; public string quem, acao, alvo, reacao; public int carta, outra, para;
    static ComandoDeTurno Novo(TipoDeComando tipo, string quem) => new ComandoDeTurno { tipo = tipo, quem = quem, acao = "", alvo = "", reacao = "", carta = -1, outra = -1, para = -1 };
    public static ComandoDeTurno Passar(string quem) => Novo(TipoDeComando.Passar, quem);
    public static ComandoDeTurno Agir(string quem, string acao, string alvo = "", int outra = -1) { var c = Novo(TipoDeComando.Agir, quem); c.acao = acao; c.alvo = alvo; c.outra = outra; return c; }
    public static ComandoDeTurno Jogar(string quem, int carta, string alvo = "", int outra = -1) { var c = Novo(TipoDeComando.Agir, quem); c.carta = carta; c.alvo = alvo; c.outra = outra; return c; }
    public static ComandoDeTurno Mover(string quem, int para) { var c = Novo(TipoDeComando.Mover, quem); c.para = para; return c; }
    public static ComandoDeTurno Responder(string quem, string reacao) { var c = Novo(TipoDeComando.Responder, quem); c.reacao = reacao; return c; }
}

public enum TipoDeFato { Vez, Comecou, Terminou, Agiu, Andou, Errou, Dano, Caiu, Fim, Curou, Somou, Pergunta, Reagiu, Comprou, Guardou, Barateou, Empurrado, Parou, Ajuste, Planejou }
/// O que a tela mostra. numeros, montes, intencoes e copias levam tudo o que mudou em bonecos e cartas desde o fato anterior.
public sealed class FatoDeTurno
{
    public TipoDeFato tipo; public string quem = "", alvo = "", nome = ""; public int n, seguro, casa = -1, carta = -1; public string[] lista;
    public readonly List<(string id, Campo campo, int valor)> numeros = new List<(string, Campo, int)>();
    public readonly List<(string id, Zona zona, int[] cartas)> montes = new List<(string, Zona, int[])>();
    public readonly List<(string id, Intencao nova)> intencoes = new List<(string, Intencao)>();
    public readonly List<(int carta, CopiaDeCarta nova)> copias = new List<(int, CopiaDeCarta)>();
}
