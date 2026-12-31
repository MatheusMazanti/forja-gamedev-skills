// trecho: mochila
using System;
using System.Collections.Generic;
using UnityEngine;

/// A mochila do jogador, uma por jogo. A tela lê Itens e Corpo, e desenha de novo quando Mudou dispara.
public sealed class Mochila : MonoBehaviour
{
    [SerializeField] CatalogoDeItens catalogo;
    [SerializeField] int vagas = 20;
    [SerializeField] int pesoMaximo; // 0 é sem limite
    [SerializeField] string[] encaixes = { "arma", "corpo", "anel", "anel" };

    public Bolsa Itens { get; private set; }
    public Bolsa Corpo { get; private set; }
    public Fabrica Fabrica { get; private set; } // o baú, a loja e a missão criam item por esta: um contador de exemplares só
    public event Action Mudou;
    Sorte sorte;
    List<PilhaDeItem> fora = new List<PilhaDeItem>(); // não coube, ou o item saiu do jogo: fica no save

    void Awake() => Montar(0, (uint)Environment.TickCount);
    void Montar(int ultimoUid, uint semente)
    {
        Itens = new Bolsa(catalogo.PorId, vagas, pesoMaximo);
        Corpo = new Bolsa(catalogo.PorId, encaixes);
        Fabrica = new Fabrica(catalogo.PorId, sorte = new Sorte(semente), ultimoUid);
    }

    /// Devolve null, ou o motivo para a tela explicar por que o ícone voltou.
    public string Mover(Bolsa de, int v, Bolsa para, int w, int n = 0) => Avisar(Bolsa.Mover(de, v, para, w, n));
    public string Equipar(int v) => Avisar(Bolsa.Equipar(Itens, v, Corpo));
    /// Toda operação chamada direto na Bolsa passa por aqui, senão a poção usada continua na tela: mochila.Avisar(mochila.Itens.Usar(v, serve, fazer)).
    public string Avisar(string motivo) { if (motivo == null) Mudou?.Invoke(); return motivo; }

    [Serializable] sealed class Dados { public BolsaSalva itens, corpo; public List<PilhaDeItem> fora = new List<PilhaDeItem>(); public int ultimoUid; public uint sorte; }
    public string ParaJson() => JsonUtility.ToJson(new Dados { itens = Itens.Salvar(), corpo = Corpo.Salvar(), fora = fora, ultimoUid = Fabrica.UltimoUid, sorte = sorte.Estado });

    public void DeJson(string json, IReadOnlyDictionary<string, string> apelidos = null)
    {
        var d = JsonUtility.FromJson<Dados>(json);
        var uids = new Dictionary<int, string>();
        Montar(d.ultimoUid, d.sorte);
        fora = Itens.Carregar(d.itens, Fabrica, apelidos, uids, Debug.LogWarning);
        fora.AddRange(Corpo.Carregar(d.corpo, Fabrica, apelidos, uids, Debug.LogWarning));
        fora.AddRange(d.fora);
        fora = Itens.Devolver(fora, Fabrica, apelidos, Debug.LogWarning);
        Mudou?.Invoke();
    }
}
// fim: mochila
