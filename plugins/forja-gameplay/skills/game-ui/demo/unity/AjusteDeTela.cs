// trecho: ajuste
using UnityEngine;
using UnityEngine.UIElements;

/// No mesmo objeto do UIDocument. Escolhe a escala do painel e afasta as telas do recorte do aparelho.
[RequireComponent(typeof(UIDocument))]
public sealed class AjusteDeTela : MonoBehaviour
{
    [Range(0.8f, 1.5f)] public float opcao = 1f;                              // a opção "tamanho da interface"
    UIDocument documento;
    (int, int, Rect, float, int) visto;

    void Awake()
    {
        documento = GetComponent<UIDocument>();
        documento.panelSettings = Instantiate(documento.panelSettings);       // cópia: mexer no original grava no projeto
        documento.panelSettings.scaleMode = PanelScaleMode.ConstantPixelSize;
    }

    void OnEnable() => visto = default;                                       // o UIDocument refaz as telas quando é religado

    void Update()
    {
        var raiz = documento.rootVisualElement;
        if (raiz == null) return;                                             // o UIDocument está desligado
        var agora = (Screen.width, Screen.height, Screen.safeArea, opcao, raiz.childCount);
        if (agora.Equals(visto)) return;                                      // girou o celular, mudou a janela ou a opção, ou uma pergunta entrou
        visto = agora;
        float densidade = SystemInfo.deviceType == DeviceType.Handheld && Screen.dpi > 0f ? Screen.dpi / 160f : 1f;
        float u = Escala.Unidade(Screen.width, Screen.height, densidade, opcao);
        documento.panelSettings.scale = u;
        var m = Escala.Margens(Screen.safeArea, Screen.width, Screen.height, u);
        foreach (var tela in raiz.Query<VisualElement>(className: "tela").ToList()) // em cada tela: elemento absoluto não obedece ao padding do pai
        {
            var estilo = tela.style;
            estilo.paddingLeft = m.esquerda; estilo.paddingTop = m.cima; estilo.paddingRight = m.direita; estilo.paddingBottom = m.baixo;
        }
    }
}
// fim: ajuste
