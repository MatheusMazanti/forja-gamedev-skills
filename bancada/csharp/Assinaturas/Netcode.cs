// Pacotes com.unity.netcode.gameobjects, com.unity.services.multiplayer, core e authentication: só assinaturas. Ver a nota no começo de Nucleo.cs.
using System;
using System.Collections.Generic;
using System.Threading.Tasks;
using UnityEngine;
using UnityEngine.SceneManagement;

namespace Unity.Netcode
{
    internal static class So { internal static Exception Assinatura => new NotSupportedException("só assinatura: isto roda apenas na Unity"); }

    public enum SendTo { Owner, NotOwner, Server, NotServer, Me, NotMe, Everyone, ClientsAndHost, SpecifiedInParams }
    public enum RpcDelivery { Reliable, Unreliable }
    public enum RpcInvokePermission { Everyone, Server, Owner }
    public enum NetworkVariableReadPermission { Everyone, Owner }
    public enum NetworkVariableWritePermission { Server, Owner }

    [AttributeUsage(AttributeTargets.Method)]
    public class RpcAttribute : Attribute
    {
        public RpcDelivery Delivery;
        public RpcInvokePermission InvokePermission;
        public bool DeferLocal;
        public bool AllowTargetOverride;
        [Obsolete("Erro de compilação no 3.x: use InvokePermission.")] public bool RequireOwnership;
        public RpcAttribute(SendTo target) { }
    }

    public struct RpcParams { public RpcReceiveParams Receive; }
    public struct RpcReceiveParams { public ulong SenderClientId; }

    public struct NetworkTime { public double Time => throw So.Assinatura; public int Tick => throw So.Assinatura; public float TimeAsFloat => throw So.Assinatura; }
    public class NetworkTickSystem { public event Action Tick; public uint TickRate => throw So.Assinatura; }

    public class NetworkClient { public ulong ClientId; public NetworkObject PlayerObject; }

    public enum SceneEventProgressStatus { None, Started, SceneNotLoaded, SceneEventInProgress, InvalidSceneName, SceneFailedVerification, InternalNetcodeError, SceneManagementNotEnabled, ServerOnlyAction, SessionOwnerOnlyAction }

    public class NetworkSceneManager
    {
        public delegate void OnLoadCompleteDelegateHandler(ulong clientId, string sceneName, LoadSceneMode loadSceneMode);
        public delegate void OnEventCompletedDelegateHandler(string sceneName, LoadSceneMode loadSceneMode, List<ulong> clientsCompleted, List<ulong> clientsTimedOut);
        public event OnLoadCompleteDelegateHandler OnLoadComplete;
        public event OnEventCompletedDelegateHandler OnLoadEventCompleted;
        public SceneEventProgressStatus LoadScene(string sceneName, LoadSceneMode loadSceneMode) => throw So.Assinatura;
    }

    public class NetworkManager : MonoBehaviour
    {
        public static NetworkManager Singleton => throw So.Assinatura;
        public IReadOnlyDictionary<ulong, NetworkClient> ConnectedClients => throw So.Assinatura;
        public IReadOnlyList<NetworkClient> ConnectedClientsList => throw So.Assinatura;
        public NetworkSceneManager SceneManager => throw So.Assinatura;
        public bool IsServer => throw So.Assinatura;
        public bool ShutdownInProgress => throw So.Assinatura;
        public event Action OnServerStarted;
        public event Action<bool> OnClientStopped;
        public NetworkTime LocalTime => throw So.Assinatura;
        public NetworkTime ServerTime => throw So.Assinatura;
        public NetworkTickSystem NetworkTickSystem => throw So.Assinatura;
        public ulong LocalClientId => throw So.Assinatura;
        public string DisconnectReason => throw So.Assinatura;
        public event Action<ulong> OnClientConnectedCallback;
        public event Action<ulong> OnClientDisconnectCallback;
        public bool StartHost() => throw So.Assinatura;
        public bool StartClient() => throw So.Assinatura;
        public bool StartServer() => throw So.Assinatura;
        public void Shutdown(bool discardMessageQueue = false) => throw So.Assinatura;
        public void DisconnectClient(ulong clientId) => throw So.Assinatura;
        public void DisconnectClient(ulong clientId, string reason = null) => throw So.Assinatura;
    }

    public sealed class NetworkObject : MonoBehaviour
    {
        public ulong OwnerClientId => throw So.Assinatura;
        public bool IsSpawned => throw So.Assinatura;
        public void Spawn(bool destroyWithScene = false) => throw So.Assinatura;
        public void SpawnWithOwnership(ulong clientId, bool destroyWithScene = false) => throw So.Assinatura;
        public void Despawn(bool destroy = true) => throw So.Assinatura;
    }

    public abstract class NetworkBehaviour : MonoBehaviour
    {
        public bool IsServer => throw So.Assinatura;
        public bool IsClient => throw So.Assinatura;
        public bool IsHost => throw So.Assinatura;
        public bool IsOwner => throw So.Assinatura;
        public bool IsSpawned => throw So.Assinatura;
        public bool HasAuthority => throw So.Assinatura;
        public ulong OwnerClientId => throw So.Assinatura;
        public NetworkManager NetworkManager => throw So.Assinatura;
        public NetworkObject NetworkObject => throw So.Assinatura;
        public virtual void OnNetworkSpawn() => throw So.Assinatura;
        public virtual void OnNetworkDespawn() => throw So.Assinatura;
        public virtual void OnDestroy() => throw So.Assinatura;
    }

    public abstract class NetworkVariableBase { }
    public class NetworkVariable<T> : NetworkVariableBase
    {
        public delegate void OnValueChangedDelegate(T previousValue, T newValue);
        public OnValueChangedDelegate OnValueChanged;
        public NetworkVariable(T value = default, NetworkVariableReadPermission readPerm = NetworkVariableReadPermission.Everyone, NetworkVariableWritePermission writePerm = NetworkVariableWritePermission.Server) { }
        public virtual T Value { get => throw So.Assinatura; set => throw So.Assinatura; }
    }

    public abstract class NetworkTransport : MonoBehaviour { }
}

namespace Unity.Netcode.Transports.UTP
{
    public class UnityTransport : NetworkTransport
    {
        public void SetConnectionData(string ipv4Address, ushort port, string listenAddress = null) => throw So.Assinatura;
        public ulong GetCurrentRtt(ulong clientId) => throw So.Assinatura;
        [Obsolete("Não tem mais efeito: use o Network Simulator do pacote Multiplayer Tools.")] public void SetDebugSimulatorParameters(int packetDelay, int packetJitter, int dropRate) => throw So.Assinatura;
    }
}

namespace Unity.Services.Core
{
    public enum ServicesInitializationState { Uninitialized, Initializing, Initialized }
    public static class UnityServices { public static ServicesInitializationState State => throw new NotSupportedException(); public static Task InitializeAsync() => throw new NotSupportedException(); }
}

namespace Unity.Services.Authentication
{
    public sealed class SignInOptions { public bool CreateAccount { get; set; } }
    public interface IAuthenticationService { bool IsSignedIn { get; } string PlayerId { get; } Task SignInAnonymouslyAsync(SignInOptions options = null); }
    public static class AuthenticationService { public static IAuthenticationService Instance => throw new NotSupportedException(); }
}

namespace Unity.Services.Multiplayer
{
    public abstract class BaseSessionOptions { }
    public class SessionOptions : BaseSessionOptions { public int MaxPlayers { get; set; } public string Name { get; set; } public bool IsPrivate { get; set; } }
    public static class SessionOptionsExtensions { public static T WithRelayNetwork<T>(this T options, string region = null) where T : SessionOptions => throw new NotSupportedException(); }
    public interface ISession { string Id { get; } string Code { get; } int PlayerCount { get; } int MaxPlayers { get; } Task LeaveAsync(); }
    public interface IHostSession : ISession { }
    public interface IMultiplayerService { Task<IHostSession> CreateSessionAsync(SessionOptions sessionOptions); Task<ISession> JoinSessionByCodeAsync(string sessionCode); }
    public static class MultiplayerService { public static IMultiplayerService Instance => throw new NotSupportedException(); }
}
