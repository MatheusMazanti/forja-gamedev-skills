// trecho: fases
using System.Collections.Generic;
using Unity.Netcode;
using UnityEngine;
using UnityEngine.SceneManagement;

/// No objeto do NetworkManager. O servidor troca a fase de todos, põe cada um no lugar e só começa quando o último carregou.
[RequireComponent(typeof(NetworkManager))]
public sealed class FasesDeRede : MonoBehaviour
{
    NetworkManager rede;

    void Awake() { rede = GetComponent<NetworkManager>(); rede.OnServerStarted += AoAbrir; }
    void OnDestroy() { if (rede != null) rede.OnServerStarted -= AoAbrir; }

    void AoAbrir()                                  // cada partida cria outro rede.SceneManager
    {
        rede.SceneManager.OnLoadComplete += UmCarregou;
        rede.SceneManager.OnLoadEventCompleted += TodosCarregaram;
    }

    /// Só no servidor. Devolve false, e ninguém sai do lugar, quando a fase não pôde abrir.
    public bool Trocar(string fase)
    {
        if (!rede.IsServer) return false;
        SceneEventProgressStatus situacao = rede.SceneManager.LoadScene(fase, LoadSceneMode.Single);
        if (situacao != SceneEventProgressStatus.Started) { Debug.LogError($"A fase {fase} não abriu: {situacao}"); return false; }
        foreach (JogadorDeRede j in Jogadores()) j.Prender(true);
        return true;
    }

    // O servidor carrega primeiro. Os jogadores atravessam a troca com a posição da fase velha, então ganham outra já aqui.
    void UmCarregou(ulong quem, string fase, LoadSceneMode modo)
    {
        if (quem != rede.LocalClientId || modo != LoadSceneMode.Single) return;
        foreach (JogadorDeRede j in Jogadores()) j.Nascer(parado: true);
    }

    // Veio de todos, ou acabou o Load Scene Time Out: o jogo começa no mesmo instante para quem está dentro.
    void TodosCarregaram(string fase, LoadSceneMode modo, List<ulong> prontos, List<ulong> sairam)
    {
        if (modo != LoadSceneMode.Single) return;
        foreach (JogadorDeRede j in Jogadores()) j.Prender(false);
    }

    List<JogadorDeRede> Jogadores()
    {
        var lista = new List<JogadorDeRede>();
        foreach (NetworkClient c in rede.ConnectedClientsList)
            if (c.PlayerObject != null && c.PlayerObject.TryGetComponent(out JogadorDeRede j)) lista.Add(j);
        return lista;
    }
}
// fim: fases
