// trecho: remoto
using System;
using System.Collections;
using System.Collections.Generic;
using UnityEngine.AddressableAssets;
using UnityEngine.ResourceManagement.AsyncOperations;

public static class ConteudoRemoto
{
    /// Na tela de título, antes de carregar qualquer coisa. Sem internet, o jogo segue com o catálogo que já tem.
    public static IEnumerator AtualizarCatalogo()
    {
        AsyncOperationHandle<List<string>> busca = Addressables.CheckForCatalogUpdates(false);
        yield return busca;
        if (busca.Status == AsyncOperationStatus.Succeeded && busca.Result.Count > 0) yield return Addressables.UpdateCatalogs(busca.Result);
        Addressables.Release(busca);
    }

    /// Quantos bytes faltam baixar. Zero quer dizer que já está no aparelho. Mostre o número e peça permissão.
    public static IEnumerator Tamanho(string rotulo, Action<long> bytes)
    {
        AsyncOperationHandle<long> conta = Addressables.GetDownloadSizeAsync(rotulo);
        yield return conta;
        if (conta.Status == AsyncOperationStatus.Succeeded) bytes(conta.Result);
        Addressables.Release(conta);
    }

    /// Baixa tudo o que tem o rótulo, para o cache do aparelho. Se falhar, ofereça tentar de novo.
    public static IEnumerator Baixar(string rotulo, Action<float> progresso, Action<bool> terminou)
    {
        AsyncOperationHandle baixa = Addressables.DownloadDependenciesAsync(rotulo);
        while (!baixa.IsDone) { progresso(baixa.GetDownloadStatus().Percent); yield return null; } // PercentComplete conta operações, não bytes
        bool certo = baixa.Status == AsyncOperationStatus.Succeeded;
        Addressables.Release(baixa); // sem soltar, os bundles baixados ficam abertos na memória
        terminou(certo);
    }
}
// fim: remoto
