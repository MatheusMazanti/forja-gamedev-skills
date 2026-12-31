// trecho: anel
using System;

/// Um quadro medido. Negativo quer dizer "a plataforma não informou".
public struct Quadro
{
    public float ms;                                  // tempo real de um quadro ao outro: é o que o jogador sente
    public float total, principal, render, gpu, espera; // ms de quatro quadros antes, os cinco do mesmo quadro; "espera" é VSync e limite de FPS
    public int chamadas, setpass, lixo;               // lixo em bytes
    public float memoria;                             // MB
}

/// Guarda os últimos quadros. Todo o espaço é reservado no começo: medir não pode criar o lixo que se quer medir.
public sealed class AnelDeQuadros
{
    readonly Quadro[] itens;
    int proximo;

    public AnelDeQuadros(int capacidade) => itens = new Quadro[capacidade];
    public int Quantos { get; private set; }
    public Quadro this[int i] => itens[(proximo - Quantos + i + itens.Length) % itens.Length]; // 0 é o mais antigo

    public void Por(in Quadro q)
    {
        itens[proximo] = q;
        proximo = (proximo + 1) % itens.Length;
        Quantos = Math.Min(Quantos + 1, itens.Length); // cheio, o novo entra no lugar do mais antigo
    }
}
// fim: anel
