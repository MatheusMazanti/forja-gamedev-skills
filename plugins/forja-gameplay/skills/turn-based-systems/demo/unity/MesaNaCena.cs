// trecho: componente
using System;
using System.Collections;
using System.Collections.Generic;
using System.Threading.Tasks;
using UnityEngine;

/// Liga as regras à tela. Só este componente chama Fazer(). Cada boneco é um Transform, com o id no nome do objeto.
public sealed class MesaNaCena : MonoBehaviour
{
    [SerializeField] JogoDeTurnos jogo;
    [SerializeField] Transform[] bonecos;
    [SerializeField] string ladoDaMaquina = "rubro";
    [SerializeField] float casa = 1f, tempoPorCasa = 0.12f, tempoDoDano = 0.3f;

    public Mesa Mesa { get; private set; }
    public event Action<string> Recusou, Acabou; // "longe", "energia", "visao"...: a tela explica
    readonly Dictionary<string, Transform> porId = new Dictionary<string, Transform>();
    GravacaoDeTurnos gravacao;
    FilaDaTela fila;
    Task<ComandoDeTurno> pensando;

    void Awake() { foreach (Transform t in bonecos) porId[t.name] = t; }
    public void Comecar(uint semente)
    {
        foreach (string erro in jogo.dados.Erros()) Debug.LogError(erro, jogo);
        (gravacao, Mesa) = GravacaoDeTurnos.Comecar(jogo.dados, semente);
        Ligar();
        fila.Receber(Mesa.Fatos);
    }
    public string ParaJson() => JsonUtility.ToJson(gravacao);
    public void DeJson(string json)
    {
        gravacao = JsonUtility.FromJson<GravacaoDeTurnos>(json);
        Mesa = gravacao.Abrir(jogo.dados);
        Ligar();
    }
    void Ligar() { pensando = null; fila = new FilaDaTela(Mesa.Inicio ?? Mesa.E, Tocar); Arrumar(); }

    void Update()
    {
        if (fila == null) return;
        fila.Quadro(Time.deltaTime);
        if (fila.Ocupada) return; // a próxima jogada só sai depois da animação da anterior
        if (Mesa.E.agora.fim != "") { fila = null; Acabou?.Invoke(Mesa.E.agora.fim); return; }
        if (Mesa.LadoDaVez != ladoDaMaquina) return;
#if UNITY_WEBGL && !UNITY_EDITOR
        Mandar(Adversario.Pensar(Mesa, folego: 1000)); // o build web não tem outra linha de execução
#else
        if (pensando == null) { var copia = new Mesa(Mesa.Dados, Mesa.E.Copia()); pensando = Task.Run(() => Adversario.Pensar(copia)); } // em uma cópia, porque a tela ainda chama Prever()
        else if (pensando.IsCompleted) { ComandoDeTurno c = pensando.Result; pensando = null; Mandar(c); }
#endif
    }

    /// O clique vira comando. Para acender as casas, use Mesa.Destinos; para mostrar o golpe antes, Mesa.Prever.
    public void Pedir(ComandoDeTurno c) { if (fila != null && !fila.Ocupada && Mesa.LadoDaVez != ladoDaMaquina) Mandar(c); }
    void Mandar(ComandoDeTurno c)
    {
        string motivo = gravacao.Fazer(Mesa, c);
        if (motivo == "") fila.Receber(Mesa.Fatos); else Recusou?.Invoke(motivo);
    }
    public void Desfazer()
    {
        if (fila == null || fila.Ocupada || !Mesa.PodeDesfazer) return;
        gravacao.Desfazer(Mesa);
        fila.Igualar(Mesa.E);
        Arrumar();
    }

    Vector3 Lugar(int c) => new Vector3(c % Mesa.Grade.Largura, 0f, -(c / Mesa.Grade.Largura)) * casa;
    void Arrumar() { foreach (Boneco b in fila.Visto.Values) { porId[b.id].position = Lugar(b[Campo.Em]); porId[b.id].gameObject.SetActive(b.Vivo); } }

    float Tocar(FatoDeTurno f)
    {
        if (f.casa >= 0) { StartCoroutine(Andar(porId[f.quem], Lugar(f.casa))); return tempoPorCasa; } // andou, ou foi empurrado
        if (f.tipo == TipoDeFato.Caiu) porId[f.quem].gameObject.SetActive(false);
        return f.tipo == TipoDeFato.Dano ? tempoDoDano : 0f; // número, som e tremor entram aqui, com f.n e f.seguro
    }
    IEnumerator Andar(Transform t, Vector3 ate)
    {
        Vector3 de = t.position;
        for (float p = 0f; p < 1f; p += Time.deltaTime / tempoPorCasa) { t.position = Vector3.Lerp(de, ate, p); yield return null; }
        t.position = ate;
    }
}
// fim: componente
