// trecho: criar-moeda
using System;
using System.IO;
using UnityEditor;
using UnityEngine;
using Object = UnityEngine.Object;

public static class CriarMoeda
{
    const string Modelo = "Assets/Modelos/Moeda.fbx", Destino = "Assets/Prefabs/Moeda.prefab";

    [MenuItem("Jogo/Criar o prefab da moeda")]
    public static void Criar()
    {
        var modelo = AssetDatabase.LoadAssetAtPath<GameObject>(Modelo);
        if (modelo == null) throw new FileNotFoundException($"não achei {Modelo}");

        var raiz = new GameObject("Moeda", typeof(SphereCollider), typeof(Moeda));
        try
        {
            PrefabUtility.InstantiatePrefab(modelo, raiz.transform); // o modelo entra como filho: exportar o FBX de novo atualiza o prefab
            var toque = raiz.GetComponent<SphereCollider>();
            toque.isTrigger = true;
            toque.radius = 0.5f;
            Gravar(raiz.GetComponent<Moeda>(), "valor", campo => campo.intValue = 10);

            if (!AssetDatabase.IsValidFolder("Assets/Prefabs")) AssetDatabase.CreateFolder("Assets", "Prefabs");
            PrefabUtility.SaveAsPrefabAsset(raiz, Destino, out bool salvou); // por cima do que existe: o GUID continua o mesmo
            if (!salvou) throw new IOException($"a Unity não salvou {Destino}");
        }
        finally { Object.DestroyImmediate(raiz); } // a montagem aconteceu na cena aberta; não deixe sobra nela
    }

    /// Escreve em campo privado com [SerializeField], como o Inspector faz.
    static void Gravar(Object alvo, string nome, Action<SerializedProperty> mudar)
    {
        var dados = new SerializedObject(alvo);
        SerializedProperty campo = dados.FindProperty(nome);
        if (campo == null) throw new ArgumentException($"{alvo.GetType().Name} não tem o campo serializado '{nome}'"); // FindProperty não avisa
        mudar(campo);
        dados.ApplyModifiedPropertiesWithoutUndo();
    }
}
// fim: criar-moeda
