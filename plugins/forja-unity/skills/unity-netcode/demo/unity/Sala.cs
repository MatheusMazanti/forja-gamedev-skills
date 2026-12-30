// trecho: sala
using System;
using System.Threading.Tasks;
using Unity.Netcode;
using Unity.Netcode.Transports.UTP;
using Unity.Services.Authentication;
using Unity.Services.Core;
using Unity.Services.Multiplayer;
using UnityEngine;
using UnityEngine.SceneManagement;

/// No objeto do NetworkManager. Abre e fecha partidas: pela internet, com convite, ou na própria máquina, para testar.
[RequireComponent(typeof(NetworkManager))]
public sealed class Sala : MonoBehaviour
{
    [SerializeField] int jogadores = 4;
    [SerializeField] string menu = "Menu";          // para onde todos voltam quando a partida acaba

    NetworkManager rede;
    Task saida = Task.CompletedTask;

    public ISession Sessao { get; private set; }
    public string Aviso { get; private set; } = ""; // por que a partida acabou: o menu mostra

    void Awake() { rede = GetComponent<NetworkManager>(); rede.OnClientStopped += AoParar; }
    void OnDestroy() { if (rede != null) rede.OnClientStopped -= AoParar; }

    /// Cria a partida, vira anfitrião e devolve o código para mandar aos amigos.
    public async Task<string> Criar()
    {
        await Sair();                               // a anterior pode ainda estar fechando
        await Identificar();
        var opcoes = new SessionOptions { MaxPlayers = jogadores }.WithRelayNetwork();
        Sessao = await MultiplayerService.Instance.CreateSessionAsync(opcoes); // também liga o NetworkManager
        return Sessao.Code;
    }

    public async Task Entrar(string codigo)
    {
        await Sair();
        await Identificar();
        Sessao = await MultiplayerService.Instance.JoinSessionByCodeAsync(codigo.Trim());
    }

    /// Fecha a partida, da internet ou local. Dois cliques esperam a mesma saída.
    public Task Sair() => saida.IsCompleted ? saida = Fechar() : saida;

    async Task Fechar()
    {
        ISession sessao = Sessao;
        Sessao = null;
        try { if (sessao != null) await sessao.LeaveAsync(); }
        finally
        {
            rede.Shutdown();                        // a partida local não tem sessão que a desligue
            while (rede.ShutdownInProgress) await Task.Yield(); // o anfitrião leva até 5 s avisando os convidados
        }
    }

    // A rede parou nesta máquina: a pessoa saiu, o anfitrião fechou ou a internet caiu.
    async void AoParar(bool eraAnfitriao)
    {
        Aviso = saida.IsCompleted ? "A partida acabou: o anfitrião saiu ou a conexão caiu." : ""; // aberta: a pessoa pediu para sair
        if (SceneManager.GetActiveScene().name != menu) SceneManager.LoadScene(menu); // sem rede, é o SceneManager comum
        try { await Sair(); }                       // sem o anfitrião, a sessão continua viva na nuvem, com outro no lugar dele
        catch (Exception e) { Debug.LogWarning(e); }
    }

    static async Task Identificar()
    {
        if (UnityServices.State == ServicesInitializationState.Uninitialized) await UnityServices.InitializeAsync();
        if (!AuthenticationService.Instance.IsSignedIn) await AuthenticationService.Instance.SignInAnonymouslyAsync();
    }

    /// Sem internet e sem conta: dois processos na mesma máquina.
    public bool Local(bool anfitriao)
    {
        if (!saida.IsCompleted) return false;
        rede.GetComponent<UnityTransport>().SetConnectionData("127.0.0.1", 7777);
        return anfitriao ? rede.StartHost() : rede.StartClient();
    }
}
// fim: sala
