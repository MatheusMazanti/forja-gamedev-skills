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
        // DefaultGameObjects já traz câmera e luz. Se elas vêm em fixos, a cena começa vazia, ou ficaria com duas de cada.
        Scene cena = EditorSceneManager.NewScene(nivel.fixos.Length > 0 ? NewSceneSetup.EmptyScene : NewSceneSetup.DefaultGameObjects, NewSceneMode.Single);

        Transform raiz = new GameObject("Nivel").transform;
        foreach (Peca p in pecas)
        {
            var objeto = (GameObject)PrefabUtility.InstantiatePrefab(nivel.Prefab(p.Tipo), raiz); // Instantiate faria uma cópia sem ligação
            objeto.transform.localPosition = p.Posicao;
            PrefabUtility.RecordPrefabInstancePropertyModifications(objeto.transform); // sem isto, a posição se perde ao salvar e reabrir
        }
        foreach (GameObject fixo in nivel.fixos) PrefabUtility.InstantiatePrefab(fixo);
        int cameras = cena.GetRootGameObjects().Sum(o => o.GetComponentsInChildren<Camera>().Length);
        if (cameras != 1) Debug.LogWarning($"{nivel.name}: {cameras} câmeras. O normal é uma, em fixos ou no prefab do jogador");

        if (!AssetDatabase.IsValidFolder(Pasta)) AssetDatabase.CreateFolder("Assets", "NiveisGerados"); // SaveScene não cria pasta
        string caminho = $"{Pasta}/{nivel.name}.unity";
        if (!EditorSceneManager.SaveScene(cena, caminho)) throw new IOException($"a Unity não salvou {caminho}");

        EditorBuildSettingsScene[] lista = EditorBuildSettings.scenes;
        if (!lista.Any(c => c.path == caminho)) EditorBuildSettings.scenes = lista.Append(new EditorBuildSettingsScene(caminho, true)).ToArray();
        Debug.Log($"{caminho}: {pecas.Count} peças");
    }
}
// fim: montar
