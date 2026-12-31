# HDRI sky na Unity, em URP

**Prova:** compila e a lógica foi testada; não rodou no editor (não executado aqui; confirme na sua versão). Escrito para a Unity 6.3 LTS (6000.3) até a 6.7 LTS (6000.7), com o pacote Universal RP e o projeto em *Color Space Linear*. Na Unity 7, veja "Versões" no fim.

Este é também o caminho para "deixar o visual em URP bonito": um script só monta céu, luz ambiente, reflexo, sol, sombra, exposição e tone mapping, a partir de uma imagem `.hdr`.

## O caminho

1. Copie os arquivos:

| Arquivo | O que faz | Onde vai |
|---|---|---|
| `SolDoCeu.cs` | acha o sol na imagem e gira a luz | `Assets/Scripts`, classe comum, testada |
| `Exposicao.cs` | calcula a força do sol e a exposição | `Assets/Scripts`, classe comum, testada |
| `VisualURP.cs` | aplica tudo na cena | `Assets/Scripts` |
| `CeuImportado.cs` | importa o céu com os ajustes certos | uma pasta `Editor` |
| `MontarVisualURP.cs` | menu que cria o material e o objeto | uma pasta `Editor` |
| `CeuPorCodigo.cs` | menu que pinta um céu, para quem não tem um `.hdr` | uma pasta `Editor` |

2. Consiga o céu:
   - **Sem arquivo:** o menu *Forja → Criar céu por código* grava `Assets/Ceus/ceu-por-codigo.exr`, limpo e com o sol a 10°, e já o deixa selecionado.
   - **Com nuvens de verdade:** baixe um `.hdr` de 2K a 4K com o sol entre 5 e 15° do horizonte. Os da [Poly Haven](https://polyhaven.com/hdris) são CC0 ([dito por ela](https://github.com/Poly-Haven/Public-API), aberto em 30/12/2026). Confira a licença na página do arquivo e registre com `asset-licensing`. Ponha em `Assets/Ceus`, depois dos scripts. Se ele já estava lá, use *Reimport*.
3. Selecione a imagem e use o menu *Forja → Montar visual URP com o céu selecionado*. Salve a cena.
   Por código, no Editor: `Selection.activeObject = AssetDatabase.LoadAssetAtPath<Texture2D>("Assets/Ceus/tarde.hdr"); MontarVisualURP.Montar();`. Não use `-nographics`: o script lê o céu pela GPU.
4. Confira com as duas esferas, na seção "Conferir no editor".
5. **Tire a cara de plástico.** Todo material *URP/Lit* nasce com *Smoothness* 0,5 e brilha igual por inteiro. Ajuste cada um: 0,05 a 0,25 em asfalto e concreto, 0 a 0,15 em tecido e borracha, 0,2 a 0,4 em madeira, 0,75 a 0,9 em metal polido, este com *Metallic* 1 (pontos de partida). No que ocupa muito da tela, ponha também mapa de relevo (`normal-maps`) e mapa de brilho (`roughness-maps`).
6. Só então passe para `soft-shadows` (cascatas e bias), `ambient-occlusion`, `emissive-bloom` e `color-grading`, nessa ordem. Com o componente de `soft-shadows`, ponha `alcanceDaSombra` em 0 aqui, para a sombra ter um dono só.

Se o projeto usa *Assembly Definition*, o de `Assets/Scripts` precisa citar `Unity.RenderPipelines.Core.Runtime` e `Unity.RenderPipelines.Universal.Runtime`, e o do Editor precisa citar o de `Assets/Scripts`.

## Achar o sol e girar a luz

O shader `Skybox/Panoramic` põe o meio da imagem em +X, e o eixo +Z a um quarto da borda esquerda. É o espelho do three.js. A conta abaixo segue essa orientação e passa nos mesmos casos da demo: erra 0,1° com o sol a 9° do horizonte, não se perde com um brilho forte na água e acha inteiro um sol partido na emenda dos lados. Os testes estão em [CeuTestes.cs](../demo/unity/CeuTestes.cs).

```csharp demo/unity/SolDoCeu.cs#sol
using System.Collections.Generic;
using UnityEngine;

/// Lê um céu equiretangular como o shader Skybox/Panoramic o desenha. Os pixels vêm de Texture2D.GetPixels: a linha de baixo primeiro.
public static class SolDoCeu
{
    public static float Luminancia(Color c) => 0.2126f * c.r + 0.7152f * c.g + 0.0722f * c.b;

    /// Direção no mundo do ponto (u, v) da imagem, com Rotation em 0. O meio da imagem é +X, e +Z fica a 1/4 da borda esquerda.
    public static Vector3 Direcao(float u, float v)
    {
        float giro = (0.5f - u) * 2f * Mathf.PI, lat = (v - 0.5f) * Mathf.PI;
        return new Vector3(Mathf.Cos(lat) * Mathf.Cos(giro), Mathf.Sin(lat), Mathf.Cos(lat) * Mathf.Sin(giro));
    }

    /// Direção até o sol: o meio da mancha em volta do pixel mais claro. Devolve zero se a imagem é preta.
    public static Vector3 Achar(Color[] px, int largura, int altura)
    {
        int claro = 0;
        for (int n = 1; n < px.Length; n++) if (Luminancia(px[n]) > Luminancia(px[claro])) claro = n;
        float minimo = Luminancia(px[claro]) * 0.5f;
        var visto = new bool[px.Length];
        var fila = new Stack<int>();
        fila.Push(claro);
        Vector3 soma = Vector3.zero;
        while (fila.Count > 0) // anda de vizinho em vizinho: nuvem, janela ou brilho na água, longe do sol, ficam de fora
        {
            int n = fila.Pop();
            if (n < 0 || n >= px.Length || visto[n] || !(Luminancia(px[n]) > minimo)) continue;
            visto[n] = true;
            int x = n % largura, linha = n - x;
            fila.Push(n - largura); fila.Push(n + largura);
            fila.Push(linha + (x + 1) % largura); fila.Push(linha + (x + largura - 1) % largura); // a imagem emenda nos lados
            float v = (n / largura + 0.5f) / altura;
            soma += Direcao((x + 0.5f) / largura, v) * Mathf.Cos((v - 0.5f) * Mathf.PI); // perto do topo, o pixel cobre menos céu
        }
        return soma.normalized;
    }

    /// O que o Rotation do material faz com uma direção da imagem. O sentido é o contrário do Rotation Y do Transform.
    public static Vector3 Girar(Vector3 daImagem, float rotation) => Quaternion.AngleAxis(-rotation, Vector3.up) * daImagem;

    /// Rotation do material que põe o sol no azimute pedido, em graus: 0 é +Z e 90 é +X, como no Transform.
    public static float RotationPara(Vector3 daImagem, float azimute) => Mathf.Repeat(Mathf.Atan2(daImagem.x, daImagem.z) * Mathf.Rad2Deg - azimute, 360f);

    /// Rotação da luz direcional: ela olha para onde a luz vai, e não para o sol.
    public static Quaternion RotacaoDaLuz(Vector3 paraOSol) => Quaternion.LookRotation(-paraOSol);
}
```

**Girar o céu e girar um objeto são sentidos contrários.** *Rotation* 40 no material leva o sol 40° para o lado oposto de *Rotation Y* 40 no Transform. Para pôr o sol onde a fase pede, gire o céu com `azimuteDoSol`, e a luz vai junto.

## Força do sol e exposição

A regra da skill diz que a sombra fica com 1/10 a 1/5 da luz do sol. Como o céu dá a luz da sombra, dá para calcular o resto:

```csharp demo/unity/Exposicao.cs#exposicao
using UnityEngine;

/// Quanto o céu ilumina, e a partir disso a força do sol e a exposição. Os pixels vêm de Texture2D.GetPixels, em luz linear.
public static class Exposicao
{
    /// Teto de brilho que mantém a cor. O sol já é a luz direcional: sem teto, ele entra de novo pela luz ambiente, que nenhuma sombra bloqueia.
    public static void Limitar(Color[] px, float maximo)
    {
        for (int n = 0; n < px.Length; n++)
        {
            Color c = px[n];
            float k = maximo / Mathf.Max(maximo, Mathf.Max(c.r, Mathf.Max(c.g, c.b)));
            px[n] = new Color(c.r * k, c.g * k, c.b * k, c.a);
        }
    }

    /// Luz que o céu manda para um chão branco e aberto. Um céu inteiro de brilho 1 dá 1.
    public static float LuzDoCeu(Color[] px, int largura, int altura)
    {
        float soma = 0f;
        for (int y = altura / 2; y < altura; y++) // a metade de cima
        {
            float lat = ((y + 0.5f) / altura - 0.5f) * Mathf.PI, linha = 0f;
            for (int x = 0; x < largura; x++) linha += SolDoCeu.Luminancia(px[y * largura + x]);
            soma += linha * Mathf.Sin(lat) * Mathf.Cos(lat);
        }
        return soma * 2f * Mathf.PI / (largura * altura);
    }

    /// Light.intensity para a sombra ficar com esta fração da luz que há ao sol, em uma superfície virada para ele.
    public static float DoSol(float luzDoCeu, float luzNaSombra, Color corDoSol)
    {
        var linear = new Color(Mathf.Pow(corDoSol.r, 2.2f), Mathf.Pow(corDoSol.g, 2.2f), Mathf.Pow(corDoSol.b, 2.2f)); // a luz laranja ilumina menos que a branca
        return luzDoCeu * (1f / luzNaSombra - 1f) / SolDoCeu.Luminancia(linear);
    }

    /// Post Exposure, em EV, para um branco ao sol chegar a 1 antes da curva. Um cinza de 18% ao sol chega a 0,18, que são 46% na tela.
    public static float EmEV(float luzDoCeu, float luzNaSombra) => Mathf.Log(luzNaSombra / luzDoCeu) / Mathf.Log(2f);
}
```

Com o céu da demo, a luz do céu mede 0,40. Pedindo 15% na sombra, saem *Intensity* 4,2 e *Post Exposure* −1,4 EV.

Vindo do three.js, divida a intensidade da luz direcional por π: a URP multiplica a cor do material pela luz sem dividir por π, e 3 lá equivale a 0,95 aqui.

**O teto de brilho não é detalhe.** Um HDRI com o sol a 50.000 soma 1,07 à luz ambiente de toda superfície virada para ele, tanto quanto uma luz direcional branca de *Intensity* 1, e nenhuma sombra bloqueia isso. Com teto de 50, soma 0,001 (conta para um disco de 0,53°).

## O script da cena

```csharp demo/unity/VisualURP.cs#visual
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
```

Com `RequireComponent`, o *Volume* e a *Reflection Probe* entram junto no mesmo objeto. Se o projeto já tem um *Volume Profile*, arraste-o para esse *Volume*: o script copia o que há nele e só escreve por cima da curva e da exposição.

## A importação e o menu

```csharp demo/unity/CeuImportado.cs#importar
using UnityEditor;
using UnityEngine;

/// Fica em uma pasta Editor. Toda imagem em Assets/Ceus entra pronta para o Skybox/Panoramic, com o brilho do sol limitado.
public sealed class CeuImportado : AssetPostprocessor
{
    const string Pasta = "Assets/Ceus/";
    const float BrilhoMaximo = 50f;

    public override uint GetVersion() => 1;                 // aumente ao mudar um número daqui, e a Unity importa tudo de novo

    void OnPreprocessTexture()
    {
        if (!assetPath.StartsWith(Pasta)) return;
        var t = (TextureImporter)assetImporter;
        t.textureShape = TextureImporterShape.Texture2D;    // o Skybox/Panoramic lê a imagem aberta, e não um Cubemap
        t.mipmapEnabled = false;                            // com mipmap, aparece um risco vertical onde a imagem emenda
        t.wrapModeU = TextureWrapMode.Repeat;
        t.wrapModeV = TextureWrapMode.Clamp;
        t.npotScale = TextureImporterNPOTScale.None;
        t.maxTextureSize = 4096;                            // só o fundo usa a resolução alta. No celular, 2048
        t.textureCompression = TextureImporterCompression.CompressedHQ;
    }

    void OnPostprocessTexture(Texture2D textura)
    {
        if (!assetPath.StartsWith(Pasta)) return;
        Color[] px = textura.GetPixels();
        Exposicao.Limitar(px, BrilhoMaximo);
        textura.SetPixels(px);
    }
}
```

O céu por código tem o sol no meio da imagem. Para pô-lo onde a fase pede, use `azimuteDoSol`. A luz dele mede 0,40, como a da demo.

```csharp demo/unity/CeuPorCodigo.cs#codigo
using System.IO;
using UnityEditor;
using UnityEngine;

/// Fica em uma pasta Editor. Para quem não tem um .hdr: pinta um céu limpo de fim de tarde e grava em Assets/Ceus, já selecionado para o outro menu.
public static class CeuPorCodigo
{
    const float AlturaDoSol = 10f; // graus acima do horizonte. De 5 a 15, sombra longa e luz quente

    [MenuItem("Forja/Criar céu por código")]
    public static void Criar()
    {
        const int largura = 2048, altura = 1024;
        const string caminho = "Assets/Ceus/ceu-por-codigo.exr";
        var imagem = new Texture2D(largura, altura, TextureFormat.RGBAHalf, false, true);
        imagem.SetPixels(Pintar(largura, altura, AlturaDoSol));
        Directory.CreateDirectory("Assets/Ceus");
        File.WriteAllBytes(caminho, imagem.EncodeToEXR(Texture2D.EXRFlags.CompressZIP));
        Object.DestroyImmediate(imagem);
        AssetDatabase.Refresh();
        Selection.activeObject = AssetDatabase.LoadAssetAtPath<Texture2D>(caminho);
    }

    /// Sol no meio da imagem, horizonte claro, alto azul e chão escuro. A linha de baixo vem primeiro, como em SetPixels.
    public static Color[] Pintar(int largura, int altura, float alturaDoSol)
    {
        float h = alturaDoSol * Mathf.Deg2Rad;
        var sol = new Vector3(Mathf.Cos(h), Mathf.Sin(h), 0f);
        Color horizonte = Color.Lerp(new Color(1.5f, 0.75f, 0.4f), new Color(0.9f, 1.05f, 1.2f), alturaDoSol / 40f), alto = new Color(0.16f, 0.25f, 0.55f), chao = new Color(0.35f, 0.33f, 0.36f);
        var px = new Color[largura * altura];
        for (int n = 0; n < px.Length; n++)
        {
            Vector3 d = SolDoCeu.Direcao((n % largura + 0.5f) / largura, (n / largura + 0.5f) / altura);
            float perto = Mathf.Max(0f, Vector3.Dot(d, sol));
            float brilho = d.y < 0f ? 0f : 0.8f * Mathf.Pow(perto, 24f) + 50f * Mathf.Clamp01((perto - 0.9996f) / 0.0002f); // clarão em volta e disco de uns 1,5°
            Color c = d.y < 0f ? chao : Color.Lerp(horizonte, alto, Mathf.Sqrt(d.y));
            px[n] = new Color(c.r + brilho, c.g + 0.7f * brilho, c.b + 0.45f * brilho);
        }
        return px;
    }
}
```

Na primeira vez, a Unity pode reimportar as texturas do projeto, porque há um importador novo. Uma imagem de 4096 × 2048 ocupa 8 MB no PC (BC6H). No Android e no iOS, ASTC HDR 6×6 dá 3,6 MB, mas aparelho sem suporte abre a textura em 32 MB ou mais: use 2048, que gasta um quarto disso.

```csharp demo/unity/MontarVisualURP.cs#montar
using System.IO;
using System.Linq;
using UnityEditor;
using UnityEngine;
using UnityEngine.Rendering.Universal;
using UnityEngine.SceneManagement;

/// Fica em uma pasta Editor. Com o .hdr selecionado no Project, cria o material do céu e o objeto com VisualURP, e liga as sombras no URP Asset.
/// Pode rodar de novo com outro céu: reaproveita o que já existe na cena.
public static class MontarVisualURP
{
    [MenuItem("Forja/Montar visual URP com o céu selecionado")]
    public static void Montar()
    {
        var imagem = Selection.activeObject as Texture2D;
        UniversalRenderPipelineAsset urp = UniversalRenderPipeline.asset;
        if (imagem == null || urp == null) { Debug.LogError("Selecione no Project a imagem .hdr ou .exr do céu, em um projeto URP."); return; }

        string caminho = Path.ChangeExtension(AssetDatabase.GetAssetPath(imagem), ".mat");
        Material ceu = AssetDatabase.LoadAssetAtPath<Material>(caminho);
        if (ceu == null)
        {
            ceu = new Material(Shader.Find("Skybox/Panoramic")) { mainTexture = imagem };
            AssetDatabase.CreateAsset(ceu, caminho); // como asset usado na cena, ele leva o shader para o build
        }

        Light sol = RenderSettings.sun;
        if (sol == null || sol.type != LightType.Directional) // olha todas as luzes: pegar uma qualquer podia trazer um poste, e a cena ficava com dois sóis
            sol = SceneManager.GetActiveScene().GetRootGameObjects().SelectMany(raiz => raiz.GetComponentsInChildren<Light>()).FirstOrDefault(luz => luz.type == LightType.Directional);
        if (sol == null)
        {
            sol = new GameObject("Sol").AddComponent<Light>();
            sol.type = LightType.Directional;
            Undo.RegisterCreatedObjectUndo(sol.gameObject, "Criar o sol");
        }

        var asset = new SerializedObject(urp); // o código do jogo só consegue ler estas duas caixas
        foreach (string campo in new[] { "m_MainLightShadowsSupported", "m_SoftShadowsSupported" })
        {
            SerializedProperty caixa = asset.FindProperty(campo);
            if (caixa != null) caixa.boolValue = true;
        }
        asset.ApplyModifiedProperties();

        VisualURP visual = Object.FindAnyObjectByType<VisualURP>();
        if (visual == null)
        {
            visual = new GameObject("Visual URP").AddComponent<VisualURP>();
            Undo.RegisterCreatedObjectUndo(visual.gameObject, "Montar visual URP");
        }
        var campos = new SerializedObject(visual);
        campos.FindProperty("ceu").objectReferenceValue = ceu;
        campos.FindProperty("sol").objectReferenceValue = sol;
        campos.ApplyModifiedProperties();
        visual.Aplicar(); // o resultado aparece na hora; no jogo, o componente aplica de novo ao começar
        Selection.activeObject = visual.gameObject;
        AssetDatabase.SaveAssets();
    }
}
```

**Sem o menu:** crie um material `Skybox/Panoramic` com a imagem em *Spherical (HDR)*, ponha `VisualURP` em um objeto vazio e arraste o material e a *Directional Light*. No URP Asset, ligue *Lighting → Main Light → Cast Shadows* e *Shadows → Soft Shadows*.

## Reflexo dentro de casa

A sonda do script fotografa só o céu e serve para fora. Em cada interior, ponha outra *Reflection Probe* do tamanho da sala, com *Box Projection* ligado nela e também no URP Asset (*Lighting → Reflection Probes → Box Projection*). Ela já nasce com *Importance* 1, maior que a do céu, e ganha dele lá dentro. A luz ambiente do céu continua entrando pela parede: resolva com `light-baking`.

## Conferir no editor

- **Direção.** Ponha a câmera com *Rotation X* igual a menos o da luz e *Rotation Y* igual ao da luz mais 180. O sol do céu cai no centro. Com *Field of View* 40 em 1080p, 1° são 26 pixels.
- **Esfera espelhada** (material *URP/Lit*, *Metallic* 1, *Smoothness* 0,95): mostra o céu, com o sol do lado em que a sombra **não** cai.
- **Esfera cinza** (*Metallic* 0, *Smoothness* 0, *Base Map* com RGB 118). Com `curva` em *None*, o ponto virado para o sol tem luminosidade perto de 118 de 255. No lado da sombra, com 15% de luz, a conta dá uns 45; aceite de 35 a 60.
- **Desligue a Directional Light.** Sobra uma cena com volume e sem sombra nítida. Se tudo ficou preto, a luz ambiente não veio do céu.
- **Conte as luzes direcionais:** uma só. Duas somam, e na URP só uma faz sombra. O menu usa a do *Sun Source* ou a primeira direcional da cena, e só cria uma se não houver nenhuma. Se havia mais de uma, apague as outras.

## Só na Unity

- **O céu mudou e a luz continua a antiga.** Trocar `RenderSettings.skybox` no jogo só muda o fundo; quem atualiza a luz ambiente é `DynamicGI.UpdateEnvironment()`, e o resultado pode levar alguns quadros. No editor, a Unity 6 não refaz mais isso sozinha: para ver sem dar *Play*, use *Window → Rendering → Lighting → Generate Lighting*.
- **Metal preto ou com o céu errado.** A documentação só promete a atualização da luz ambiente. Por isso o reflexo sai de uma sonda, refeita por `RenderProbe()`.
- **O Volume não faz nada:** falta *Post Processing* na câmera (o script liga só na *MainCamera*), a *Volume Mask* da câmera não inclui a layer do objeto, ou *Post-processing* está desligado no *Universal Renderer*. *HDR* desligado no URP Asset também corta o céu em 1 antes da curva.
- **Não use Tint nem Exposure do material para acertar o brilho.** O *Tint* neutro é o cinza 128; branco multiplica o céu por 4,6. O *Exposure* passa pela conversão de cor de sRGB para linear, e 2 vira mais de 4. Use `ajusteEV`.
- **Risco vertical no céu** é mipmap ligado na textura do `Skybox/Panoramic`.
- **`Skybox/Cubemap`** (imagem importada com *Texture Shape* em *Cube*) também funciona como céu, mas a conta do sol foi escrita para o `Panoramic`. Se usar um Cubemap, alinhe a luz olhando a esfera espelhada.
- **A URP não tem exposição automática.** Para interior escuro, ponha um *Volume* local com outro *Post Exposure* e *Blend Distance* de 2 a 3 m (ponto de partida).
- **HDRP é outro caminho:** os shaders `Skybox/Panoramic` e `Skybox/Cubemap` não funcionam lá. O céu é um *Volume* com *Visual Environment* em *HDRI Sky*, que recebe um Cubemap e a intensidade em EV, multiplicador ou lux. A regra de alinhar o sol e limitar o brilho é a mesma.

## Versões

| Versão | O que muda |
|---|---|
| 6.0 a 6.6 | curvas *Neutral* e *ACES* |
| 6.7 LTS | ganha *AgX*, a mais suave com luz forte: troque o valor de `curva` |
| 7.0 (beta) | `shadowDistance` e `shadowCascadeCount` saem do URP Asset e vão para um override de *Volume*, `ShadowsVolumeOverride`. Ponha `alcanceDaSombra` em 0, apague a linha que usa os dois e ajuste a sombra nesse override |

## Fontes

Páginas da Unity abertas em 30/12/2026: [Skybox/Panoramic](https://docs.unity.com/en-us/engine/6000.3/manual/creating-environments/sky/skybox-material-reference/shader-skybox-panoramic), [RenderSettings.skybox](https://docs.unity.com/en-us/engine/6000.3/script-reference/unityengine/rendersettings/skybox), [DynamicGI.UpdateEnvironment](https://docs.unity.com/en-us/engine/6000.3/script-reference/unityengine/dynamicgi/updateenvironment), [luz ambiente na Unity 6](https://docs.unity.com/en-us/engine/6000.3/manual/upgrade-guides/upgrade-guide-unity6), [Reflection Probes na URP](https://docs.unity.com/en-us/engine/6000.3/manual/lighting-overview/lighting/reflection-probes/introduction), [Tonemapping](https://docs.unity.com/en-us/engine/6000.3/manual/post-processing-and-full-screen-effects/urp/effect-list/tonemapping), [formatos de textura](https://docs.unity.com/en-us/engine/6000.3/manual/materials-and-shaders/textures/textures-getting-started/texture-compression-formats/texture-formats-reference), [novidades da 6.7](https://docs.unity.com/en-us/engine/6000.7/manual/whats-new/unity67), [ShadowsVolumeOverride](https://docs.unity3d.com/Packages/com.unity.render-pipelines.universal@17.7/api/UnityEngine.Rendering.Universal.ShadowsVolumeOverride.html) [*Smoothness* de fábrica no Lit.shader](https://github.com/Unity-Technologies/Graphics/blob/6000.3/staging/Packages/com.unity.render-pipelines.universal/Shaders/Lit.shader) e [HDRI Sky do HDRP](https://docs.unity3d.com/Packages/com.unity.render-pipelines.high-definition@17.3/manual/create-an-hdri-sky.html). A orientação da imagem e do *Rotation* foi lida em uma [cópia pública do shader](https://github.com/TwoTailsGames/Unity-Built-in-Shaders/blob/master/DefaultResourcesExtra/Skybox-Panoramic.shader), aberta no mesmo dia.
