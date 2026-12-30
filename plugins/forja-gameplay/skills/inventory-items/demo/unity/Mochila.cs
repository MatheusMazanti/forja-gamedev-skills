// trecho: mochila
using System;
using System.Collections.Generic;
using UnityEngine;

/// Liga a lógica à cena. A tela lê Itens e Corpo, chama Mover e desenha de novo quando Mudou dispara.
public sealed class Mochila : MonoBehaviour
{
    [SerializeField] CatalogoDeItens catalogo;
    [SerializeField] int vagas = 20;
    [SerializeField] int pesoMaximo; // 0 é sem limite
    [SerializeField] string[] encaixes = { "arma", "corpo", "anel", "anel" };

    public Bolsa Itens { get; private set; }
    public Bolsa Corpo { get; private set; }
    public event Action Mudou;
    List<PilhaDeItem> fora = new List<PilhaDeItem>(); // não coube, ou o item saiu do jogo: fica no save

    void Awake() => Esvaziar();
    void Esvaziar() { Itens = new Bolsa(catalogo.PorId, vagas, pesoMaximo); Corpo = new Bolsa(catalogo.PorId, encaixes); }

    /// Devolve null, ou o motivo para a tela explicar por que o ícone voltou.
    public string Mover(Bolsa de, int v, Bolsa para, int w, int n = 0) => Avisar(Bolsa.Mover(de, v, para, w, n));
    public string Equipar(int v) => Avisar(Bolsa.Equipar(Itens, v, Corpo));
    string Avisar(string motivo) { if (motivo == null) Mudou?.Invoke(); return motivo; }

    [Serializable] sealed class Dados { public BolsaSalva itens, corpo; public List<PilhaDeItem> fora = new List<PilhaDeItem>(); }
    public string ParaJson() => JsonUtility.ToJson(new Dados { itens = Itens.Salvar(), corpo = Corpo.Salvar(), fora = fora });

    public void DeJson(string json, IReadOnlyDictionary<string, string> apelidos = null)
    {
        var d = JsonUtility.FromJson<Dados>(json);
        var uids = new HashSet<int>();
        Esvaziar();
        fora = Itens.Carregar(d.itens, apelidos, uids);
        fora.AddRange(Corpo.Carregar(d.corpo, apelidos, uids));
        fora.AddRange(d.fora);
        fora = Itens.Devolver(fora, apelidos);
        Mudou?.Invoke();
    }
}
// fim: mochila
