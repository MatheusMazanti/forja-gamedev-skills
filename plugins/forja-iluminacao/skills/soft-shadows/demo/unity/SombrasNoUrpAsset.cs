// trecho: asset
using UnityEditor;
using UnityEngine;
using UnityEngine.Rendering.Universal;

/// Fica em uma pasta Editor. Liga as três caixas de sombra que o código do jogo só consegue ler, no URP Asset do nível de qualidade ativo.
public static class SombrasNoUrpAsset
{
    [MenuItem("Forja/Ligar sombras no URP Asset")]
    public static void Ligar()
    {
        UniversalRenderPipelineAsset urp = UniversalRenderPipeline.asset;
        if (urp == null) { Debug.LogError("Este nível de qualidade não usa URP."); return; }
        var dados = new SerializedObject(urp);
        foreach (string campo in new[] { "m_MainLightShadowsSupported", "m_SoftShadowsSupported", "m_AdditionalLightShadowsSupported" })
        {
            SerializedProperty caixa = dados.FindProperty(campo);
            if (caixa == null) Debug.LogError($"O URP desta versão não tem {campo}: ligue a caixa no Inspector.", urp);
            else caixa.boolValue = true;
        }
        dados.ApplyModifiedProperties();
        AssetDatabase.SaveAssets();
    }
}
// fim: asset
