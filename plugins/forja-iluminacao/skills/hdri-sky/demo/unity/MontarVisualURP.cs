// trecho: montar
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
// fim: montar
