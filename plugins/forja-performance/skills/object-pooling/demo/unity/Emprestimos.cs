// trecho: emprestimos
using System;
using System.Collections.Generic;

public enum Falta { Crescer, Recusar, ReciclarMaisAntigo }

/// Regras da piscina: quem está em uso e há quanto tempo, o que fazer quando acaba, e quanto foi usado de verdade.
public sealed class Emprestimos<T> where T : class
{
    sealed class Ficha { public LinkedListNode<T> lugar; public int vez; }

    readonly Dictionary<T, Ficha> fichas;                 // uma por objeto, feita no carregamento: emprestar não aloca
    readonly LinkedList<T> emUso = new LinkedList<T>();   // na ordem em que saíram: o primeiro é o mais antigo
    readonly Falta quandoFalta;
    readonly Func<T> tirar;                               // do lugar onde ficam os guardados; cria, se está vazio
    readonly Action<T> guardar;

    public int Tamanho { get; }
    public int EmUso => emUso.Count;
    public int Pico { get; private set; }
    public int Faltas { get; private set; }

    /// Vivos ao mesmo tempo = nascimentos por segundo × vida, mais 20% de folga.
    public static int TamanhoPara(float nascemPorSegundo, float vidaEmSegundos) => ComFolga((int)Math.Ceiling(nascemPorSegundo * vidaEmSegundos));
    /// Para acertar o campo depois de jogar com Falta.Crescer. Nas outras duas políticas o pico não passa do tamanho: olhe as faltas.
    public int TamanhoSugerido => ComFolga(Pico);
    static int ComFolga(int vivos) => vivos + (vivos + 4) / 5;

    public Emprestimos(int tamanho, Falta quandoFalta, Func<T> tirar, Action<T> guardar)
    {
        Tamanho = tamanho;
        this.quandoFalta = quandoFalta;
        this.tirar = tirar;
        this.guardar = guardar;
        fichas = new Dictionary<T, Ficha>(tamanho);
    }

    /// Ao criar o objeto.
    public void Registrar(T objeto) => fichas.Add(objeto, new Ficha { lugar = new LinkedListNode<T>(objeto) });

    /// Nulo quando a política é Recusar e acabou.
    public T Pegar()
    {
        if (!Pode(out T antigo)) return null;
        if (antigo != null) Devolver(antigo);
        T objeto;
        do objeto = tirar(); while (!fichas.ContainsKey(objeto)); // destruído enquanto estava guardado: tira outro
        Saiu(objeto);
        return objeto;
    }

    /// Só guarda se estava em uso: a bala que toca dois alvos no mesmo passo de física devolve duas vezes.
    public bool Devolver(T objeto)
    {
        if (!Voltou(objeto)) return false;
        guardar(objeto);
        return true;
    }

    bool Pode(out T devolverAntes)
    {
        devolverAntes = null;
        if (emUso.Count < Tamanho) return true;
        Faltas++;
        if (quandoFalta == Falta.ReciclarMaisAntigo) devolverAntes = emUso.First.Value;
        return quandoFalta != Falta.Recusar;
    }

    void Saiu(T objeto)
    {
        Ficha ficha = fichas[objeto];
        ficha.vez++;
        emUso.AddLast(ficha.lugar);
        Pico = Math.Max(Pico, emUso.Count);
    }

    bool Voltou(T objeto)
    {
        Ficha ficha = fichas[objeto];
        if (ficha.lugar.List == null) return false;
        emUso.Remove(ficha.lugar);
        return true;
    }

    /// Alguém destruiu o objeto em vez de devolver: ele deixa a vaga, e não vira o mais antigo para sempre.
    public void Esquecer(T objeto) { Voltou(objeto); fichas.Remove(objeto); }

    /// Número deste empréstimo. Quem guarda referência a um objeto da piscina guarda este número junto.
    public int Vez(T objeto) => fichas[objeto].vez;
    /// Falso se o objeto voltou para a piscina, mesmo que já tenha saído outra vez como outro inimigo.
    public bool Vale(T objeto, int vez) => fichas[objeto] is var f && f.lugar.List != null && f.vez == vez;
}
// fim: emprestimos
