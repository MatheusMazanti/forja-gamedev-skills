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
[Serializable] public struct CopiaDeCarta { public string acao; public int custo; }
[Serializable] public struct MonteDeCartas { public int[] cartas; }
[Serializable] public struct ItemDaPilha
{
    public TipoDeEfeito tipo;
    public string de, em, reacao;
    public int n, casa, chance, min, max;
    public Campo campo;
    public Momento quando;
    public bool avisado, reagindo, direto;
    public EfeitoSimples[] mais;
}
[Serializable] public sealed class Boneco
{
    public static readonly int Campos = Enum.GetValues(typeof(Campo)).Length;
    public string id, tipo, lado;
    public int[] numeros = new int[Campos];
    public MonteDeCartas[] montes = Enumerable.Range(0, 4).Select(_ => new MonteDeCartas { cartas = new int[0] }).ToArray();

    public int this[Campo c] => numeros[(int)c];
    public int[] this[Zona z] => montes[(int)z].cartas;
    public bool Vivo => this[Campo.Vida] > 0;
    public Boneco Copia() => new Boneco { id = id, tipo = tipo, lado = lado, numeros = (int[])numeros.Clone(), montes = (MonteDeCartas[])montes.Clone() };
    /// O save de uma versão com menos estados tem o vetor menor.
    public void Completar() { if (numeros.Length < Campos) Array.Resize(ref numeros, Campos); }
}

public enum TipoDeComando { Passar, Agir, Mover, Responder }
/// carta e para valem -1 quando não se aplicam: 0 é uma carta, e uma casa.
[Serializable] public struct ComandoDeTurno
{
    public TipoDeComando tipo; public string quem, acao, alvo, reacao; public int carta, para;
    static ComandoDeTurno Novo(TipoDeComando tipo, string quem) => new ComandoDeTurno { tipo = tipo, quem = quem, acao = "", alvo = "", reacao = "", carta = -1, para = -1 };
    public static ComandoDeTurno Passar(string quem) => Novo(TipoDeComando.Passar, quem);
    public static ComandoDeTurno Agir(string quem, string acao, string alvo = "") { var c = Novo(TipoDeComando.Agir, quem); c.acao = acao; c.alvo = alvo; return c; }
    public static ComandoDeTurno Jogar(string quem, int carta, string alvo = "") { var c = Novo(TipoDeComando.Agir, quem); c.carta = carta; c.alvo = alvo; return c; }
    public static ComandoDeTurno Mover(string quem, int para) { var c = Novo(TipoDeComando.Mover, quem); c.para = para; return c; }
    public static ComandoDeTurno Responder(string quem, string reacao) { var c = Novo(TipoDeComando.Responder, quem); c.reacao = reacao; return c; }
}

public enum TipoDeFato { Vez, Comecou, Terminou, Agiu, Andou, Errou, Dano, Caiu, Fim, Curou, Somou, Pergunta, Reagiu, Comprou, Empurrado, Ajuste }
/// O que a tela mostra. mudancas leva todo número e monte de boneco que mudou desde o fato anterior.
public sealed class FatoDeTurno
{
    public TipoDeFato tipo; public string quem = "", alvo = "", nome = ""; public int n, seguro, casa = -1, carta = -1; public string[] lista;
    public readonly List<(string id, Campo campo, int valor)> numeros = new List<(string, Campo, int)>();
    public readonly List<(string id, Zona zona, int[] cartas)> montes = new List<(string, Zona, int[])>();
}
