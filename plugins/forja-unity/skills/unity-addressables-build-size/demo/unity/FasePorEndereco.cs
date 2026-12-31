// trecho: fase
using System;
using System.Collections;
using UnityEngine;
using UnityEngine.AddressableAssets;
using UnityEngine.ResourceManagement.AsyncOperations;
using UnityEngine.ResourceManagement.ResourceProviders;
using UnityEngine.SceneManagement;

public static class FasePorEndereco
{
    /// Chame com StartCoroutine em um objeto que sobrevive à troca (DontDestroyOnLoad).
    public static IEnumerator Abrir(string endereco, Action<float> progresso = null)
    {
        AsyncOperationHandle<SceneInstance> pedido = Addressables.LoadSceneAsync(endereco, LoadSceneMode.Single);
        while (!pedido.IsDone) { progresso?.Invoke(pedido.PercentComplete); yield return null; }
        if (pedido.Status == AsyncOperationStatus.Succeeded) yield break; // a cena anterior sai e é solta sozinha
        Debug.LogError($"não abriu a cena {endereco}: {pedido.OperationException}");
        Addressables.Release(pedido);
    }
}
// fim: fase
