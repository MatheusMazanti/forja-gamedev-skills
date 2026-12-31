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
    public float Velocidade = 1f; // 3 no botão de acelerar

    public Mesa Mesa { get; private set; }
    public IReadOnlyDictionary<string, Boneco> Visto => fila?.Visto; // desenhe isto, e nunca Mesa.E: ela já está no fim da jogada
    public CopiaDeCarta[] Cartas => fila?.Cartas;
    public event Action<string> Recusou, Acabou; // "longe", "energia", "visao"...: a tela explica
    readonly Dictionary<string, Transform> porId = new Dictionary<string, Transform>();
    readonly Dictionary<string, Coroutine> andando = new Dictionary<string, Coroutine>();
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
        fila.Velocidade = Velocidade;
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

    /// Botão de pular: o resultado é o mesmo, sem esperar.
    public void Pular() { if (fila == null) return; fila.Pular(); Arrumar(); }

    /// null em jogo sem mapa: ali, o lugar de cada um é o da sua cena.
    public static Vector3? Lugar(Grade g, int c, float casa) => g == null || c < 0 ? (Vector3?)null : new Vector3(c % g.Largura, 0f, -(c / g.Largura)) * casa;
    void Arrumar()
    {
        foreach (Coroutine c in andando.Values) StopCoroutine(c); // senão, depois de pular ou desfazer, a animação velha ainda leva o boneco embora
        andando.Clear();
        foreach (Boneco b in fila.Visto.Values)
        {
            if (Lugar(Mesa.Grade, b[Campo.Em], casa) is Vector3 p) porId[b.id].position = p;
            porId[b.id].gameObject.SetActive(b.Vivo);
        }
    }

    float Tocar(FatoDeTurno f)
    {
        if (Lugar(Mesa.Grade, f.casa, casa) is Vector3 p) // andou, ou foi empurrado
        {
            if (andando.TryGetValue(f.quem, out Coroutine antes)) StopCoroutine(antes);
            andando[f.quem] = StartCoroutine(Andar(porId[f.quem], p));
            return tempoPorCasa;
        }
        if (f.tipo == TipoDeFato.Caiu) porId[f.quem].gameObject.SetActive(false);
        return f.tipo == TipoDeFato.Dano ? tempoDoDano : 0f; // número, som e tremor entram aqui, com f.n e f.seguro
    }
    IEnumerator Andar(Transform t, Vector3 ate)
    {
        Vector3 de = t.position;
        for (float p = 0f; p < 1f; p += Time.deltaTime * Velocidade / tempoPorCasa) { t.position = Vector3.Lerp(de, ate, p); yield return null; }
        t.position = ate;
    }
}
// fim: componente
