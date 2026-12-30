// trecho: jogador
using System;
using Unity.Netcode;
using UnityEngine;
using UnityEngine.InputSystem;

/// Na raiz do prefab do jogador, com NetworkObject e CharacterController, e sem NetworkTransform.
[RequireComponent(typeof(CharacterController))]
public sealed class JogadorDeRede : NetworkBehaviour
{
    [SerializeField] Transform visual;              // filho com a malha: a raiz anda aos pulos, ele desliza
    [SerializeField] InputActionReference mover;
    public float giroDaCamera;                      // graus: a sua câmera escreve aqui

    readonly Interpolador passado = new Interpolador();
    CharacterController corpo;
    Func<Vector3, Vector3, Vector3> andar;
    Previsao previsao;                              // só existe na máquina do dono
    Autoridade autoridade;                          // só existe no servidor

    public bool SemResposta => previsao != null && previsao.SemResposta; // mostre "sem conexão"

    public override void OnNetworkSpawn()
    {
        Time.fixedDeltaTime = Movimento.Passo;
        corpo = GetComponent<CharacterController>();
        corpo.enabled = IsServer || IsOwner;        // nos outros, a posição já vem pronta
        andar = Andar;
        var inicio = new Estado { posicao = transform.position };
        if (IsServer) autoridade = new Autoridade(inicio, Time.timeAsDouble);
        if (IsOwner) { previsao = new Previsao(inicio); mover.action.Enable(); }
        NetworkManager.NetworkTickSystem.Tick += AoTick;
    }

    public override void OnNetworkDespawn()
    {
        NetworkManager.NetworkTickSystem.Tick -= AoTick;
        previsao = null;
    }

    void FixedUpdate()
    {
        if (previsao == null) return;
        Vector2 e = mover.action.ReadValue<Vector2>();
        Vector3 d = Quaternion.Euler(0f, giroDaCamera, 0f) * new Vector3(e.x, 0f, e.y);
        previsao.Andar(new Vector2(d.x, d.z), andar);
    }

    void AoTick() // Tick Rate do NetworkManager: 30 por segundo
    {
        if (IsOwner) { var (numero, eixos) = previsao.Pacote(); ComandosRpc(numero, eixos); }
        if (IsServer) EstadoRpc(autoridade.Confirmado, NetworkManager.ServerTime.Time, autoridade.Estado.posicao, autoridade.Estado.velocidade);
    }

    [Rpc(SendTo.Server, InvokePermission = RpcInvokePermission.Owner, Delivery = RpcDelivery.Unreliable)]
    void ComandosRpc(int numero, sbyte[] eixos) => autoridade.Receber(numero, eixos, Time.timeAsDouble, andar);

    // Sem a permissão Server, um cliente trapaceiro também consegue mandar este.
    [Rpc(SendTo.ClientsAndHost, InvokePermission = RpcInvokePermission.Server, Delivery = RpcDelivery.Unreliable)]
    void EstadoRpc(int confirmado, double tempo, Vector3 posicao, Vector3 velocidade)
    {
        if (IsOwner) previsao.Receber(confirmado, new Estado { posicao = posicao, velocidade = velocidade }, andar);
        else passado.Guardar(tempo, posicao);
    }

    void Update()
    {
        if (!IsSpawned) return;
        if (IsOwner) { visual.position = previsao.Mostrar((Time.time - Time.fixedTime) / Time.fixedDeltaTime, Time.deltaTime); return; }
        if (!passado.Em(NetworkManager.ServerTime.Time - Interpolador.Atraso, out Vector3 p)) return;
        if (!IsServer) transform.position = p;      // no servidor a raiz fica na posição oficial, que é a que vale para acertar tiro
        visual.position = p;
    }

    Vector3 Andar(Vector3 de, Vector3 quanto)
    {
        if (transform.position != de) { corpo.enabled = false; transform.position = de; corpo.enabled = true; } // ligado, ele ignora a troca
        corpo.Move(quanto);
        return transform.position;
    }
}
// fim: jogador
