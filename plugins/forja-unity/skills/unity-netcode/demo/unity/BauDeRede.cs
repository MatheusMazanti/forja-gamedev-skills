// trecho: bau
using Unity.Netcode;
using UnityEngine;

/// Um baú que só abre uma vez para todos. O cliente pede, o servidor confere e decide.
public sealed class BauDeRede : NetworkBehaviour
{
    [SerializeField] GameObject fechado, aberto;
    [SerializeField] float alcance = 2.5f; // m, com folga: o servidor vê o jogador um pouco atrás

    // Todos leem e só o servidor escreve: é o padrão da NetworkVariable. Quem entra depois já recebe o valor.
    readonly NetworkVariable<bool> abriu = new NetworkVariable<bool>();

    public override void OnNetworkSpawn() { abriu.OnValueChanged += Mudou; Mudou(false, abriu.Value); }
    public override void OnNetworkDespawn() => abriu.OnValueChanged -= Mudou;

    void Mudou(bool antes, bool agora) { fechado.SetActive(!agora); aberto.SetActive(agora); }

    /// Chame no clique ou no botão de interagir, em qualquer máquina.
    public void PedirParaAbrir() => AbrirRpc();

    // Everyone porque o baú não é de nenhum jogador. Quem pediu vem do pacote, e nunca de um parâmetro que o cliente preenche.
    [Rpc(SendTo.Server, InvokePermission = RpcInvokePermission.Everyone)]
    void AbrirRpc(RpcParams p = default)
    {
        if (abriu.Value) return; // dois pediram juntos: só o primeiro leva
        if (!NetworkManager.ConnectedClients.TryGetValue(p.Receive.SenderClientId, out NetworkClient quem) || quem.PlayerObject == null) return;
        if ((quem.PlayerObject.transform.position - transform.position).sqrMagnitude > alcance * alcance) return;
        abriu.Value = true;      // sorteie e entregue o prêmio aqui, no servidor
    }
}
// fim: bau
