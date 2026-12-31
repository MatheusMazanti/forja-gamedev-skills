// trecho: visual
using UnityEngine;
using UnityEngine.Rendering;
using UnityEngine.Rendering.Universal;

/// Monta a luz da cena a partir de um céu HDR: fundo, luz ambiente, reflexo, sol, sombra, exposição e curva. Um por cena.
[DisallowMultipleComponent, RequireComponent(typeof(Volume), typeof(ReflectionProbe))]
public sealed class VisualURP : MonoBehaviour
{
    const int Largura = 1024, Altura = 512;                       // cópia pequena do céu, só para as contas

    [SerializeField] Material ceu;                                // shader Skybox/Panoramic, com o .hdr em Spherical
    [SerializeField] Light sol;                                   // a Directional Light da cena
    [SerializeField] bool alinharSol = true;                      // desligue em céu encoberto, que não tem sol para achar, e gire a luz à mão
    [SerializeField, Range(-1f, 360f)] float azimuteDoSol = -1f;  // gira o céu até o sol ficar neste lado: 0 é +Z, 90 é +X. Com -1, o céu fica como está
    [SerializeField] Color corDoSol = new Color(1f, 0.69f, 0.4f); // laranja de fim de tarde
    [SerializeField, Range(0.05f, 0.5f)] float luzNaSombra = 0.15f; // em dia claro, a sombra tem de 1/10 a 1/5 da luz do sol
    [SerializeField] TonemappingMode curva = TonemappingMode.ACES;  // Neutral para estilizado e cor de marca
    [SerializeField] float ajusteEV;                              // soma na exposição calculada
    [SerializeField] float alcanceDaSombra = 80f;                 // m; 0 deixa o URP Asset como está

    void Start() => Aplicar();

    /// Chame de novo ao trocar o céu ou o Rotation dele.
    [ContextMenu("Aplicar agora")]
    public void Aplicar()
    {
        UniversalRenderPipelineAsset urp = UniversalRenderPipeline.asset;
        if (urp == null || sol == null || ceu == null || ceu.mainTexture == null) { Debug.LogError("VisualURP: falta o material do céu com a imagem, a Directional Light, ou o projeto não está em URP.", this); return; }
        if (QualitySettings.activeColorSpace != ColorSpace.Linear) Debug.LogWarning("VisualURP: use Color Space em Linear (Player Settings). Em Gamma, nenhuma destas contas vale.", this);

        Color[] px = Ler(ceu.mainTexture);
        Vector3 daImagem = SolDoCeu.Achar(px, Largura, Altura);
        Exposicao.Limitar(px, 50f);
        float luzDoCeu = Exposicao.LuzDoCeu(px, Largura, Altura);
        if (luzDoCeu <= 0f) { Debug.LogError("VisualURP: a imagem do céu está preta.", ceu); return; }

        // O céu: fundo e luz ambiente, no lugar da cor fixa.
        if (azimuteDoSol >= 0f) ceu.SetFloat("_Rotation", SolDoCeu.RotationPara(daImagem, azimuteDoSol));
        RenderSettings.skybox = ceu;
        RenderSettings.ambientMode = AmbientMode.Skybox;
        RenderSettings.ambientIntensity = RenderSettings.reflectionIntensity = 1f;
        DynamicGI.UpdateEnvironment();      // sem isto, a luz ambiente continua a do céu antigo

        // O reflexo do céu: uma sonda que cobre a cena e só fotografa o céu. Sondas de interior têm importância maior e ganham dela.
        ReflectionProbe sonda = GetComponent<ReflectionProbe>();
        QualitySettings.realtimeReflectionProbes = true;
        sonda.mode = ReflectionProbeMode.Realtime;
        sonda.refreshMode = ReflectionProbeRefreshMode.ViaScripting;
        sonda.timeSlicingMode = ReflectionProbeTimeSlicingMode.NoTimeSlicing;
        sonda.clearFlags = ReflectionProbeClearFlags.Skybox;
        sonda.cullingMask = 0;
        sonda.hdr = true;
        sonda.resolution = 256;
        sonda.importance = 0;
        sonda.size = Vector3.one * 10000f;
        sonda.RenderProbe();

        // O sol: mesma direção do sol da imagem, e força tirada da luz do céu.
        if (alinharSol) sol.transform.rotation = SolDoCeu.RotacaoDaLuz(SolDoCeu.Girar(daImagem, ceu.GetFloat("_Rotation")));
        RenderSettings.sun = sol;           // é a Main Light: a única direcional que faz sombra na URP
        sol.useColorTemperature = false;
        sol.color = corDoSol;
        sol.intensity = Exposicao.DoSol(luzDoCeu, luzNaSombra, corDoSol);
        sol.shadows = LightShadows.Soft;
        sol.shadowStrength = 1f;            // quem clareia a sombra é o céu
        if (alcanceDaSombra > 0f) { urp.shadowDistance = alcanceDaSombra; urp.shadowCascadeCount = 4; }
        if (!urp.supportsMainLightShadows || !urp.supportsSoftShadows) Debug.LogWarning("VisualURP: ligue no URP Asset Lighting > Main Light > Cast Shadows e Shadows > Soft Shadows.", urp);

        // A curva e a exposição, em um Volume global. Volume.profile é uma cópia: o asset do projeto não muda.
        urp.supportsHDR = true;
        Volume volume = GetComponent<Volume>();
        volume.isGlobal = true;
        if (!volume.profile.TryGet(out Tonemapping tom)) tom = volume.profile.Add<Tonemapping>();
        if (!volume.profile.TryGet(out ColorAdjustments cor)) cor = volume.profile.Add<ColorAdjustments>();
        tom.mode.Override(curva);
        cor.postExposure.Override(Exposicao.EmEV(luzDoCeu, luzNaSombra) + ajusteEV);
        Camera cam = Camera.main;
        if (cam == null) { Debug.LogWarning("VisualURP: nenhuma câmera com a tag MainCamera. Ligue nela Post Processing e HDR.", this); return; }
        cam.allowHDR = true;
        cam.GetUniversalAdditionalCameraData().renderPostProcessing = true; // desligado, o Volume não faz nada, e sem aviso
    }

    // Copia o céu pela GPU: assim a textura pode estar comprimida e sem Read/Write.
    static Color[] Ler(Texture imagem)
    {
        RenderTexture alvo = RenderTexture.GetTemporary(Largura, Altura, 0, RenderTextureFormat.ARGBHalf, RenderTextureReadWrite.Linear), antes = RenderTexture.active;
        var copia = new Texture2D(Largura, Altura, TextureFormat.RGBAHalf, false, true);
        Graphics.Blit(imagem, alvo);
        RenderTexture.active = alvo;
        copia.ReadPixels(new Rect(0, 0, Largura, Altura), 0, 0);
        RenderTexture.active = antes;
        RenderTexture.ReleaseTemporary(alvo);
        Color[] px = copia.GetPixels();
        if (Application.isPlaying) Destroy(copia); else DestroyImmediate(copia);
        return px;
    }
}
// fim: visual
