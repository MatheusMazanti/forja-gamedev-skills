// trecho: compasso
using System;

/// A grade de compassos de um trecho, no relógio do áudio (AudioSettings.dspTime).
/// Tudo em double: depois de 1 hora, um float já anda em degraus de 0,24 ms.
public readonly struct Compasso
{
    public readonly double inicio, batida, duracao; // segundos

    public Compasso(double inicio, double bpm, int batidas)
    {
        this.inicio = inicio;
        batida = 60.0 / bpm;
        duracao = batida * batidas;
    }

    /// O começo do próximo compasso que ainda dá tempo de agendar.
    public double Proximo(double agora, double margem) => inicio + Math.Max(0, Math.Ceiling((agora + margem - inicio) / duracao)) * duracao;

    /// Quanto um loop passa (ou falta) de um número inteiro de compassos. Mais de 1 ms, e ele sai do lugar a cada volta.
    public double Sobra(double segundos) => segundos - Math.Max(1, Math.Round(segundos / duracao)) * duracao;
}
// fim: compasso
