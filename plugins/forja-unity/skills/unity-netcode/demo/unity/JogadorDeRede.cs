// trecho: jogador
using System;
using System.Collections.Generic;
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
    public bool Parado => autoridade != null ? autoridade.Estado.parado : previsao != null && previsao.Atual.parado; // morto, ou esperando a fase
    public event Action Nasceu;                     // só no servidor

    public override void OnNetworkSpawn()
    {
        Time.fixedDeltaTime = Movimento.Passo;
        corpo = GetComponent<CharacterController>();
        corpo.enabled = IsServer || IsOwner;        // nos outros, a posição já vem pronta
        andar = Andar;
        if (IsServer) { autoridade = new Autoridade(new Estado { posicao = transform.position }, Time.timeAsDouble); Nascer(); }
        if (IsOwner) { previsao = new Previsao(new Estado { posicao = transform.position }); mover.action.Enable(); }
        NetworkManager.NetworkTickSystem.Tick += AoTick;
    }

    public override void OnNetworkDespawn()
    {
        NetworkManager.NetworkTickSystem.Tick -= AoTick;
        previsao = null;
        autoridade = null;
    }

    /// Só no servidor. Entrar, renascer e começar a fase: no ponto com a tag Respawn mais longe dos outros jogadores.
    public void Nascer(bool parado = false)
    {
        var pontos = new List<Vector3>(); var outros = new List<Vector3>();
        foreach (GameObject p in GameObject.FindGameObjectsWithTag("Respawn")) pontos.Add(p.transform.position);
        foreach (NetworkClient c in NetworkManager.ConnectedClientsList)
            if (c.PlayerObject != null && c.PlayerObject != NetworkObject) outros.Add(c.PlayerObject.transform.position);
        Colocar(pontos.Count > 0 ? Nascimento.Escolher(pontos, outros) : transform.position, parado);
        Nasceu?.Invoke();
    }

    /// Só no servidor. Trocar transform.position direto não serve: o comando seguinte devolve o jogador ao Estado.
    public void Colocar(Vector3 onde, bool parado = false) => Impor(new Estado { posicao = onde, parado = parado });

    public void Empurrar(Vector3 velocidade) { Estado e = autoridade.Estado; e.velocidade += velocidade; Impor(e); }

    public void Prender(bool parado) { Estado e = autoridade.Estado; e.parado = parado; Impor(e); }

    void Impor(Estado novo) { autoridade.Impor(novo); Levar(novo.posicao); }

    void Levar(Vector3 onde) { corpo.enabled = false; transform.position = onde; corpo.enabled = true; } // ligado, ele ignora a troca

    void FixedUpdate()
    {
        if (autoridade != null) autoridade.Passar(andar);
        if (previsao == null) return;
        Vector2 e = mover.action.ReadValue<Vector2>();
        Vector3 d = Quaternion.Euler(0f, giroDaCamera, 0f) * new Vector3(e.x, 0f, e.y);
        previsao.Andar(new Vector2(d.x, d.z), andar);
    }

    void AoTick() // Tick Rate do NetworkManager: 30 por segundo
    {
        if (IsOwner) { var (numero, eixos) = previsao.Pacote(); ComandosRpc(numero, eixos); }
        if (!IsServer) return;
        Estado e = autoridade.Estado;
        EstadoRpc(autoridade.Confirmado, NetworkManager.ServerTime.Time, e.posicao, e.velocidade, e.parado);
    }

    [Rpc(SendTo.Server, InvokePermission = RpcInvokePermission.Owner, Delivery = RpcDelivery.Unreliable)]
    void ComandosRpc(int numero, sbyte[] eixos) => autoridade.Receber(numero, eixos, Time.timeAsDouble, andar);

    // Sem a permissão Server, um cliente trapaceiro também consegue mandar este.
    [Rpc(SendTo.ClientsAndHost, InvokePermission = RpcInvokePermission.Server, Delivery = RpcDelivery.Unreliable)]
    void EstadoRpc(int confirmado, double tempo, Vector3 posicao, Vector3 velocidade, bool parado)
    {
        if (IsOwner) previsao.Receber(confirmado, new Estado { posicao = posicao, velocidade = velocidade, parado = parado }, andar);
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
        if (transform.position != de) Levar(de);
        corpo.Move(quanto);
        return transform.position;
    }
}
// fim: jogador
