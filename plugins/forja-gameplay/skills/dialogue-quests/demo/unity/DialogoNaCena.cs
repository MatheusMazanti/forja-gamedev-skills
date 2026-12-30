// trecho: componente
using System;
using System.Collections.Generic;
using Newtonsoft.Json;
using UnityEngine;

/// Um por jogo. A tela ouve Mudou, desenha Fala e chama Avancar ou Escolher.
public sealed class DialogoNaCena : MonoBehaviour
{
    [SerializeField] TextAsset missoes;
    public Memoria Memoria { get; private set; }
    public Missoes Missoes { get; private set; }
    public Conversa Atual { get; private set; }
    public Fala Fala => Atual?.Fala; // null fecha a caixa
    public event Action Mudou;
    /// O inventário troca as duas. Fato("engrenagem") devolve quantas há, ou null se o nome não é dele.
    /// Pagar tira o que a missão leva e dá o prêmio em uma transação só, ou não mexe em nada e devolve false.
    public Func<Premio, bool> Pagar = _ => { Debug.LogError("DialogoNaCena.Pagar não foi ligado ao inventário"); return false; };
    public Func<string, int?> Fato = _ => null;
    /// Recebe a chave e o original. Vazio mostra o texto do JSON.
    public Func<string, string, string> Traduzir;
    /// Abrir loja, tocar animação. Devolve false para evento que não conhece.
    public Func<string, bool> OutroEvento = _ => false;
    string cenaAtual;

    sealed class Dados { public Dictionary<string, int> valores; public Dictionary<string, Feita> feitas; public string cena, no; }

    void Awake() => Montar(null, null);
    void Montar(Dictionary<string, int> valores, Dictionary<string, Feita> feitas)
    {
        Memoria = new Memoria(valores);
        Memoria.Fontes.Add(nome => Fato(nome)); // antes das missões, e de novo a cada carga
        Missoes = new Missoes(JsonConvert.DeserializeObject<DefMissao[]>(missoes.text), Memoria, feitas);
    }

    void Update() => Missoes.Atualizar();

    public void Falar(TextAsset cena, string retomar = null)
    {
        cenaAtual = cena.name;
        Atual = new Conversa(JsonConvert.DeserializeObject<Cena>(cena.text), Memoria, Fazer, x => Debug.LogError($"{cena.name}: {x}", cena), Traduzir, retomar);
        Mudou?.Invoke();
    }
    public void Avancar() { if (Atual != null && Atual.Avancar()) Mudou?.Invoke(); }
    public void Escolher(string id) { if (Atual != null && Atual.Escolher(id)) Mudou?.Invoke(); }

    void Fazer(string evento)
    {
        if (!(Missoes.Evento(evento, Pagar) ?? OutroEvento(evento))) Debug.LogError($"evento '{evento}' da conversa, recusado: missão que não está disponível ou pronta, moedas que faltam, ou nome que ninguém conhece");
    }

    public string ParaJson() => JsonConvert.SerializeObject(new Dados { valores = Memoria.Valores, feitas = Missoes.Feitas, cena = cenaAtual, no = Atual?.No });

    /// acharCena devolve o TextAsset pelo nome. Carregue o inventário antes: a conversa retomada já lê o que há na mochila.
    public void DeJson(string json, Func<string, TextAsset> acharCena)
    {
        var d = JsonConvert.DeserializeObject<Dados>(json);
        Montar(d.valores, d.feitas);
        Atual = null;
        if (d.no != null) Falar(acharCena(d.cena), d.no);
        else Mudou?.Invoke(); // carregou um save com a caixa aberta: sem isto, ela fica presa na tela
    }
}
// fim: componente
