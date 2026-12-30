// trecho: metades
using System;
using System.Collections;
using System.Collections.Generic;
using System.Linq;
using UnityEngine;
using UnityEngine.Events;
using UnityEngine.Rendering.Universal;
using UnityEngine.SceneManagement;

/// Corta uma coisa por vez, sozinho, no aparelho, e escreve no log o que cada corte economiza. Leva cerca de 75 s. Use com o GravadorDeQuadros desligado.
public sealed class TesteDasMetades : MonoBehaviour
{
    [SerializeField, Min(1)] int alvo = 60;
    [SerializeField] float esperar = 10f, medir = 8f; // s: a carga da cena, e cada corte
    [SerializeField] Camera visao;                    // a que desenha o jogo; vazia, vale a que tem a tag MainCamera
    [SerializeField] Behaviour[] logica;              // os scripts do jogo que rodam todo quadro
    [SerializeField] UnityEvent<string> aoTerminar;   // opcional: ligue ao texto da tela, para ler sem cabo

    readonly PlacarDeCortes placar = new PlacarDeCortes();
    MedidorDeQuadros medidor;
    AnaliseDeQuadros medida;

    void OnEnable() => medidor = new MedidorDeQuadros();
    void OnDisable() => medidor.Dispose();
    void OnApplicationPause(bool pausado) { if (!pausado) medidor?.Saltar(); } // o tempo fora do jogo não é quadro

    IEnumerator Start()
    {
        yield return new WaitForSecondsRealtime(esperar);
        yield return StartCoroutine(Medir());
        placar.Normal(medida);
        foreach (var (nome, culpado, cortar) in Cortes())
        {
            cortar(true);
            yield return StartCoroutine(Medir());
            cortar(false);
            placar.Corte(nome, culpado, medida);
        }
        yield return StartCoroutine(Medir());
        placar.Normal(medida);
        string resultado = placar.ToString();
        Debug.Log(resultado, this);
        aoTerminar?.Invoke(resultado);
    }

    IEnumerator Medir()
    {
        yield return new WaitForSecondsRealtime(1f); // CPU e GPU chegam com quatro quadros de atraso, e o corte leva alguns quadros para valer
        var anel = new AnelDeQuadros((int)(medir * 120f));
        medidor.Saltar();
        for (float passou = 0f; passou < medir;)
        {
            yield return null;
            if (!medidor.Ler(out Quadro q)) continue;
            anel.Por(q);
            passou += q.ms / 1000f;
        }
        medida = new AnaliseDeQuadros(anel, alvo);
    }

    List<(string nome, string culpado, Action<bool> cortar)> Cortes()
    {
        // Só o que está ligado agora: na volta, nada que estava desligado pode acordar.
        GameObject[] raizes = SceneManager.GetActiveScene().GetRootGameObjects();
        Renderer[] metade = raizes.SelectMany(r => r.GetComponentsInChildren<Renderer>()).Where(r => r.enabled).Where((r, i) => i % 2 == 0).ToArray();
        Light[] luzes = raizes.SelectMany(r => r.GetComponentsInChildren<Light>()).Where(l => l.shadows != LightShadows.None).ToArray();
        LightShadows[] sombras = luzes.Select(l => l.shadows).ToArray();
        Behaviour[] rodando = logica.Where(b => b && b.enabled).ToArray();
        UniversalAdditionalCameraData dados = (visao ? visao : Camera.main).GetUniversalAdditionalCameraData();
        bool pos = dados.renderPostProcessing;
        int largura = Display.main.renderingWidth, altura = Display.main.renderingHeight;
        float tempo = Time.timeScale;

        return new List<(string, string, Action<bool>)>
        {
            ("metade da resolução", "GPU, pixels", sim => Display.main.SetRenderingResolution(sim ? largura / 2 : largura, sim ? altura / 2 : altura)), // só muda em Android e iOS
            ("metade dos objetos", "CPU (chamadas) ou vértices", sim => { foreach (Renderer r in metade) if (r) r.enabled = !sim; }),
            ("sem sombra", "segunda passada da cena", sim => { for (int i = 0; i < luzes.Length; i++) if (luzes[i]) luzes[i].shadows = sim ? LightShadows.None : sombras[i]; }),
            ("sem pós-processamento", "passes de tela", sim => dados.renderPostProcessing = pos && !sim),
            ("lógica parada", "CPU, código do jogo", sim => { Time.timeScale = sim ? 0f : tempo; foreach (Behaviour b in rodando) if (b) b.enabled = !sim; }),
        };
    }
}
// fim: metades
