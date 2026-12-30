// trecho: montar
using System;
using System.IO;
using System.Linq;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.SceneManagement;

public static class MontarNivel
{
    const string Pasta = "Assets/NiveisGerados"; // ninguém edita estas cenas à mão

    [MenuItem("Jogo/Montar todos os níveis")]
    public static void Todos()
    {
        // NewScene joga fora o que está aberto e não foi salvo. Sem janela não há o que perder nem quem responder.
        if (!Application.isBatchMode && !EditorSceneManager.SaveCurrentModifiedScenesIfUserWantsTo()) return;
        string[] achados = AssetDatabase.FindAssets("t:Nivel");
        if (achados.Length == 0) throw new InvalidOperationException("nenhum asset do tipo Nivel no projeto");
        foreach (string guid in achados) Montar(AssetDatabase.LoadAssetAtPath<Nivel>(AssetDatabase.GUIDToAssetPath(guid)));
    }

    static void Montar(Nivel nivel)
    {
        var pecas = PlantaDoNivel.Ler(nivel.planta.text, nivel.celula); // erro no texto aparece antes de mexer em qualquer cena
        Scene cena = EditorSceneManager.NewScene(NewSceneSetup.DefaultGameObjects, NewSceneMode.Single); // já vem com câmera e luz

        Transform raiz = new GameObject("Nivel").transform;
        foreach (Peca p in pecas)
        {
            var objeto = (GameObject)PrefabUtility.InstantiatePrefab(nivel.Prefab(p.Tipo), raiz); // Instantiate faria uma cópia sem ligação
            objeto.transform.localPosition = p.Posicao;
            PrefabUtility.RecordPrefabInstancePropertyModifications(objeto.transform); // sem isto, a posição se perde ao salvar e reabrir
        }
        foreach (GameObject fixo in nivel.fixos) PrefabUtility.InstantiatePrefab(fixo);

        if (!AssetDatabase.IsValidFolder(Pasta)) AssetDatabase.CreateFolder("Assets", "NiveisGerados"); // SaveScene não cria pasta
        string caminho = $"{Pasta}/{nivel.name}.unity";
        if (!EditorSceneManager.SaveScene(cena, caminho)) throw new IOException($"a Unity não salvou {caminho}");

        EditorBuildSettingsScene[] lista = EditorBuildSettings.scenes;
        if (!lista.Any(c => c.path == caminho)) EditorBuildSettings.scenes = lista.Append(new EditorBuildSettingsScene(caminho, true)).ToArray();
        Debug.Log($"{caminho}: {pecas.Count} peças");
    }
}
// fim: montar
