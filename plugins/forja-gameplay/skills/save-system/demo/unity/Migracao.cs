// trecho: migracao
using System;
using System.Collections.Generic;

// O formato de cada versão publicada, congelado. Nunca edite uma destas classes: os saves dos jogadores estão assim.
[Serializable] public sealed class DadosV1 { public int ouro; public bool passou_fase_1; }
[Serializable] public sealed class DadosV2 { public int moedas; public bool passou_fase_1; }

/// Leva um save antigo até a versão atual, um degrau por vez.
public sealed class Migracao
{
    readonly List<Func<string, string>> degraus = new List<Func<string, string>>();
    readonly Action<string, object> preencher;
    readonly Func<object, string> escrever;

    /// Na Unity: new Migracao(JsonUtility.FromJsonOverwrite, JsonUtility.ToJson).
    public Migracao(Action<string, object> preencher, Func<object, string> escrever)
    {
        this.preencher = preencher; this.escrever = escrever;
        // 1 para 2: "ouro" virou "moedas".
        Degrau<DadosV1, DadosV2>(d => new DadosV2 { moedas = d.ouro, passou_fase_1 = d.passou_fase_1 });
        // 2 para 3: a única fase marcada virou uma lista.
        Degrau<DadosV2, DadosDoJogo>(d =>
        {
            var novo = new DadosDoJogo { moedas = d.moedas };
            if (d.passou_fase_1) novo.fases.Add("1");
            return novo;
        });
    }

    /// A versão que este jogo grava. Sai do número de degraus: acrescentar um degrau já sobe a versão, e não dá para esquecer um dos dois.
    public int Versao => degraus.Count + 1;

    public DadosDoJogo Abrir(SaveLido save)
    {
        string json = save.Json;
        for (int v = save.Versao; v < Versao; v++) json = degraus[v - 1](json);
        return Ler<DadosDoJogo>(json);
    }

    void Degrau<TDe, TPara>(Func<TDe, TPara> subir) where TDe : class, new() => degraus.Add(json => escrever(subir(Ler<TDe>(json))));

    T Ler<T>(string json) where T : class, new()
    {
        var dados = new T(); // campo que não existe no JSON fica com o valor inicial da classe
        preencher(json, dados);
        return dados;
    }
}
// fim: migracao
