// trecho: sala
using System.Threading.Tasks;
using Unity.Netcode;
using Unity.Netcode.Transports.UTP;
using Unity.Services.Authentication;
using Unity.Services.Core;
using Unity.Services.Multiplayer;
using UnityEngine;

/// Abre e fecha partidas: pela internet, com código de convite, ou na própria máquina, para testar.
public sealed class Sala : MonoBehaviour
{
    [SerializeField] int jogadores = 4;

    public ISession Sessao { get; private set; }

    /// Cria a partida, vira anfitrião e devolve o código para mandar aos amigos.
    public async Task<string> Criar()
    {
        await Identificar();
        var opcoes = new SessionOptions { MaxPlayers = jogadores }.WithRelayNetwork();
        Sessao = await MultiplayerService.Instance.CreateSessionAsync(opcoes); // também liga o NetworkManager
        return Sessao.Code;
    }

    public async Task Entrar(string codigo)
    {
        await Identificar();
        Sessao = await MultiplayerService.Instance.JoinSessionByCodeAsync(codigo.Trim());
    }

    public async Task Sair()
    {
        if (Sessao == null) return;
        await Sessao.LeaveAsync();
        Sessao = null;
    }

    static async Task Identificar()
    {
        if (UnityServices.State == ServicesInitializationState.Uninitialized) await UnityServices.InitializeAsync();
        if (!AuthenticationService.Instance.IsSignedIn) await AuthenticationService.Instance.SignInAnonymouslyAsync();
    }

    /// Sem internet e sem conta: dois processos na mesma máquina.
    public bool Local(bool anfitriao)
    {
        NetworkManager rede = NetworkManager.Singleton;
        rede.GetComponent<UnityTransport>().SetConnectionData("127.0.0.1", 7777);
        return anfitriao ? rede.StartHost() : rede.StartClient();
    }
}
// fim: sala
