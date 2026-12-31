// trecho: planta
using System;
using System.Collections.Generic;
using UnityEngine;

public readonly struct Peca
{
    public readonly char Tipo;
    public readonly Vector3 Posicao;
    public Peca(char tipo, Vector3 posicao) { Tipo = tipo; Posicao = posicao; }
}

/// Lê um nível escrito em texto: # parede, o moeda, J jogador, . vazio. A primeira linha é o fundo (z maior) e o centro fica em (0, 0, 0).
public static class PlantaDoNivel
{
    public const char Parede = '#', Moeda = 'o', Jogador = 'J', Vazio = '.';

    public static List<Peca> Ler(string texto, float celula)
    {
        string[] linhas = texto.Replace("\r", "").Trim('\n').Split('\n'); // no Windows o arquivo vem com \r\n
        int largura = linhas[0].Length, jogadores = 0;
        var pecas = new List<Peca>();
        for (int l = 0; l < linhas.Length; l++)
        {
            if (linhas[l].Length != largura) throw new FormatException($"linha {l + 1}: tem {linhas[l].Length} colunas, e a primeira tem {largura}");
            for (int c = 0; c < largura; c++)
            {
                char tipo = linhas[l][c];
                if (tipo == Vazio) continue;
                if (tipo != Parede && tipo != Moeda && tipo != Jogador) throw new FormatException($"linha {l + 1}, coluna {c + 1}: '{tipo}' não é uma peça");
                if (tipo == Jogador) jogadores++;
                pecas.Add(new Peca(tipo, new Vector3((c - (largura - 1) * 0.5f) * celula, 0f, ((linhas.Length - 1) * 0.5f - l) * celula)));
            }
        }
        if (jogadores != 1) throw new FormatException($"o nível precisa de um jogador (J), e tem {jogadores}");
        return pecas;
    }
}
// fim: planta
