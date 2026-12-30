// trecho: sombra
using System.Text;
using UnityEngine;
using UnityEngine.Rendering.Universal;

/// Ajusta a sombra do sol no URP Asset ativo para o texel pedido perto da câmera, e escreve no Console o que cada cascata cobre.
[RequireComponent(typeof(Light))]
public sealed class SombraDoSol : MonoBehaviour
{
    [SerializeField] Camera cameraDoJogo;         // vazio: a MainCamera
    [SerializeField] float alcance = 80f;         // m da câmera: depois disto não há sombra
    [SerializeField] float texelPerto = 0.018f;   // m, na primeira cascata
    [SerializeField, Range(1, 4)] int cascatas = 4;
    [SerializeField] int resolucao = 2048;        // 1024, 2048 ou 4096: o mapa inteiro, que as cascatas repartem
    [SerializeField] SoftShadowQuality qualidade = SoftShadowQuality.Medium; // Low no celular
    [SerializeField, Range(0.3f, 1.5f)] float ajusteDoBias = 1f; // 1 segue a regra; desça até 0,7 se a sombra descolar do pé

    void Start() => Aplicar();

    /// Chame de novo se o jogo mudar o nível de qualidade, o alcance ou o campo de visão da câmera.
    [ContextMenu("Aplicar e conferir")]
    public void Aplicar()
    {
        Camera cam = cameraDoJogo != null ? cameraDoJogo : Camera.main;
        UniversalRenderPipelineAsset urp = UniversalRenderPipeline.asset;
        if (cam == null || urp == null) { Debug.LogError("SombraDoSol: falta uma câmera com a tag MainCamera, ou este nível de qualidade não usa URP.", this); return; }
        if (cam.orthographic) { Debug.LogError("SombraDoSol: a conta vale para câmera em perspectiva. Na ortográfica, use Cascade Count 1 e Max Distance só até o chão mais longe que aparece.", cam); return; }
        if (!urp.supportsMainLightShadows || !urp.supportsSoftShadows)
            Debug.LogWarning("SombraDoSol: ligue no URP Asset Lighting > Main Light > Cast Shadows e Shadows > Soft Shadows. O código do jogo só consegue ler os dois.", urp);

        float longe = Mathf.Min(alcance, cam.farClipPlane); // a URP também para no far da câmera
        float primeira = Cascatas.AlcanceDe(texelPerto, Cascatas.Lado(resolucao, cascatas), cam.fieldOfView, cam.aspect);
        int quantas = primeira < longe ? cascatas : 1;      // se a primeira já alcança tudo, as outras só gastam
        float[] fim = Cascatas.Divisoes(primeira, longe, quantas);
        urp.mainLightShadowmapResolution = resolucao;
        urp.shadowDistance = longe;
        urp.shadowCascadeCount = quantas;
        if (quantas == 2) urp.cascade2Split = fim[0] / longe;
        if (quantas == 3) urp.cascade3Split = new Vector2(fim[0], fim[1]) / longe;
        if (quantas == 4) urp.cascade4Split = new Vector3(fim[0], fim[1], fim[2]) / longe;

        Light sol = GetComponent<Light>();
        UniversalAdditionalLightData dados = sol.GetUniversalAdditionalLightData();
        RenderSettings.sun = sol;                 // é a Main Light: a única direcional que faz sombra na URP
        sol.shadows = LightShadows.Soft;
        dados.softShadowQuality = qualidade;
        dados.usePipelineSettings = false;        // Bias em Custom, só nesta luz
        sol.shadowBias = urp.shadowDepthBias;     // o Depth Bias continua o do projeto
        sol.shadowNormalBias = ajusteDoBias * Cascatas.NormalBias(qualidade == SoftShadowQuality.Low ? 1.5f : qualidade == SoftShadowQuality.High ? 3.5f : 2.5f);
        Debug.Log(Relatorio(cam, fim, longe), this);
    }

    string Relatorio(Camera cam, float[] fim, float longe)
    {
        int lado = Cascatas.Lado(resolucao, fim.Length + 1);
        float perto = cam.nearClipPlane;
        var texto = new StringBuilder($"Sombra do sol: mapa de {resolucao}, {lado} por cascata.");
        for (int i = 0; i <= fim.Length; i++)
        {
            float ate = i < fim.Length ? fim[i] : longe, cobre = Cascatas.Cobertura(perto, ate, cam.fieldOfView, cam.aspect);
            texto.Append($"\n  até {ate:F1} m da câmera: cobre {cobre:F0} m, texel de {Cascatas.Texel(cobre, lado) * 100f:F1} cm");
            perto = ate;
        }
        return texto.ToString();
    }
}
// fim: sombra
