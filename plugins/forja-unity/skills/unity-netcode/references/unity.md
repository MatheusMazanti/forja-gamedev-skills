# Netcode for GameObjects: o código e a montagem

**Prova:** compila e a lógica foi testada; não rodou no editor (não executado aqui; confirme na sua versão). Escrito para a Unity 6.3 LTS com o NGO 2.14 e para a 6.7, a LTS atual, com o NGO 3.3: os nomes foram conferidos na documentação dos dois.

São sete arquivos. Os quatro primeiros fazem a conta e não conhecem a rede: `Movimento`, `Previsao`, `Autoridade` e `Interpolador`. Os testes estão em [PrevisaoTestes.cs](../demo/unity/PrevisaoTestes.cs) e [AutoridadeTestes.cs](../demo/unity/AutoridadeTestes.cs), e servem também no Edit Mode do seu projeto.

## Pacotes

| Pacote | Unity 6.7 | Unity 6.3 | Para quê |
|---|---|---|---|
| `com.unity.netcode.gameobjects` | 3.3.1 | 2.14.0 | NGO. Traz o Unity Transport |
| `com.unity.services.multiplayer` | 2.6.0 | 2.6.0 | sessão, código de convite e Relay |
| `com.unity.multiplayer.playmode` | já vem no editor | 2.0.2 | até 4 jogadores no editor |
| `com.unity.multiplayer.tools` | 2.2.13 | 2.2.13 | Network Simulator e gráficos de rede |
| `com.unity.inputsystem` | a do projeto | a do projeto | entrada |

Lido nas páginas de pacotes dos manuais da [6.7](https://docs.unity.com/en-us/engine/6000.7/manual/packages-list/packages-all/pack-safe/com-unity-netcode-gameobjects) e da [6.3](https://docs.unity.com/en-us/engine/6000.3/manual/packages-list/packages-all/pack-preview/com-unity-netcode-gameobjects), abertas em 30/12/2026. O da 6.3 ainda marca o 2.14 como *pre-release*.

Se o seu código usa `.asmdef`, referencie `Unity.Netcode.Runtime`, `Unity.InputSystem`, `Unity.Services.Core`, `Unity.Services.Authentication` e `Unity.Services.Multiplayer`.

## Montar a cena

1. **`NetworkManager`:** objeto vazio com o componente *Network Manager*. Em *Network Transport*, escolha *UnityTransport*. Deixe *Tick Rate* em 30 e *Enable Scene Management* ligado.
2. **Prefab do jogador:** na raiz, `NetworkObject`, `CharacterController` (com *Min Move Distance* 0) e `JogadorDeRede`. A malha fica em um filho, ligado no campo *Visual*. Arraste o prefab para *Default Player Prefab*, no `NetworkManager`.
3. **Outros prefabs de rede** (inimigo, projétil) entram na lista de prefabs do `NetworkManager`. Quem cria é o servidor, com `Spawn()`.
4. **Camada `Jogador`** que não colide com ela mesma, em *Edit → Project Settings → Physics*.
5. **Cena na lista** do *File → Build Profiles*. Sem isso, os convidados não carregam a cena.

## Movimento.cs

```csharp demo/unity/Movimento.cs#movimento
using System;
using UnityEngine;

/// Tudo o que o próximo passo precisa saber. O que ficar de fora (tempo de pulo, fôlego) faz a previsão errar.
public struct Estado { public Vector3 posicao, velocidade; }

/// Um passo de movimento. O cliente e o servidor chamam esta mesma função.
public static class Movimento
{
    public const float Passo = 0.02f;       // s: igual ao Fixed Timestep do projeto
    public const float Velocidade = 8f;     // m/s
    public const float Aceleracao = 80f;    // m/s²: 0,1 s até a máxima
    public const float Gravidade = 25f;     // m/s²

    /// mover recebe de onde sair e quanto andar, resolve as colisões e devolve onde parou.
    public static Estado Andar(Estado e, sbyte x, sbyte z, Func<Vector3, Vector3, Vector3> mover)
    {
        Vector3 quer = Vector3.ClampMagnitude(new Vector3(x / 127f, 0f, z / 127f), 1f) * Velocidade; // nenhum par de bytes passa da máxima
        Vector3 plano = Vector3.MoveTowards(new Vector3(e.velocidade.x, 0f, e.velocidade.z), quer, Aceleracao * Passo);
        e.velocidade = new Vector3(plano.x, e.velocidade.y - Gravidade * Passo, plano.z);
        float semChao = e.posicao.y + e.velocidade.y * Passo;
        e.posicao = mover(e.posicao, e.velocidade * Passo);
        if (e.posicao.y > semChao + 0.0001f) e.velocidade.y = 0f; // o chão segurou a queda
        return e;
    }
}
```

Para o pulo, junte ao `Estado` o que ele lê: tempo da borda, tempo do botão e se está pulando. E mande o botão em mais um byte do comando.

## Previsao.cs, na máquina do dono

```csharp demo/unity/Previsao.cs#previsao
using System;
using System.Collections.Generic;
using UnityEngine;

/// O jogador local, no cliente: anda na hora, guarda os comandos sem confirmação e os refaz quando o estado oficial chega.
public sealed class Previsao
{
    public const int Reenvio = 25;          // comandos repetidos em cada pacote: 0,5 s
    const float Teleporte = 3f;             // m: correção maior que isto não desliza, pula

    readonly List<(sbyte x, sbyte z)> pendentes = new List<(sbyte x, sbyte z)>(Reenvio);
    int ultimo, visto;
    Vector3 anterior, erro;

    public Estado Atual { get; private set; }
    public bool SemResposta => pendentes.Count >= Reenvio;

    public Previsao(Estado inicial) { Atual = inicial; anterior = inicial.posicao; }

    /// Um passo com a entrada de agora. Devolve false, e não anda, depois de 0,5 s sem resposta do servidor.
    public bool Andar(Vector2 entrada, Func<Vector3, Vector3, Vector3> mover)
    {
        anterior = Atual.posicao;
        if (SemResposta) return false;      // andar às cegas acabaria em um puxão de muitos metros
        entrada = Vector2.ClampMagnitude(entrada, 1f);
        var c = (x: (sbyte)Mathf.RoundToInt(entrada.x * 127f), z: (sbyte)Mathf.RoundToInt(entrada.y * 127f));
        ultimo++;
        pendentes.Add(c);
        Atual = Movimento.Andar(Atual, c.x, c.z, mover); // com os mesmos bytes que o servidor vai receber
        return true;
    }

    /// Todos os comandos sem confirmação, em pares x e z, e o número do último. Um pacote perdido não vira buraco.
    public (int numero, sbyte[] eixos) Pacote()
    {
        var eixos = new sbyte[pendentes.Count * 2];
        for (int i = 0; i < pendentes.Count; i++) { eixos[2 * i] = pendentes[i].x; eixos[2 * i + 1] = pendentes[i].z; }
        return (ultimo, eixos);
    }

    /// Parte do estado oficial e refaz o que o servidor ainda não viu.
    public void Receber(int confirmado, Estado oficial, Func<Vector3, Vector3, Vector3> mover)
    {
        if (confirmado < visto) return;     // pacote velho, fora de ordem
        visto = confirmado;
        pendentes.RemoveRange(0, Mathf.Clamp(pendentes.Count - (ultimo - confirmado), 0, pendentes.Count));
        Vector3 antes = Atual.posicao;
        foreach (var c in pendentes) oficial = Movimento.Andar(oficial, c.x, c.z, mover);
        Atual = oficial;
        Vector3 mudou = Atual.posicao - antes;
        anterior += mudou;
        erro -= mudou;                      // a malha fica onde estava e desliza até o lugar certo
        if (erro.magnitude > Teleporte) erro = Vector3.zero;
    }

    /// Onde desenhar a malha. fracao: de 0 a 1, quanto do passo atual já passou.
    public Vector3 Mostrar(float fracao, float dt)
    {
        erro *= Mathf.Exp(-12f * dt);       // 95% da correção some em 0,25 s, em qualquer FPS
        return Vector3.Lerp(anterior, Atual.posicao, fracao) + erro;
    }
}
```

## Autoridade.cs, no servidor

```csharp demo/unity/Autoridade.cs#autoridade
using System;

/// O mesmo jogador, no servidor. Tudo o que entra aqui veio da rede e pode ser mentira.
public sealed class Autoridade
{
    public const double Folga = 0.6;        // s de jogo atrasado aceitos de uma vez: os 0,5 s do reenvio e 0,1 s de variação da rede

    double visto, credito = Folga;

    public Estado Estado { get; private set; }
    public int Confirmado { get; private set; }

    public Autoridade(Estado inicial, double agora) { Estado = inicial; visto = agora; }

    /// agora: segundos do relógio do servidor. Nunca um tempo que o cliente mandou.
    public void Receber(int numero, sbyte[] eixos, double agora, Func<UnityEngine.Vector3, UnityEngine.Vector3, UnityEngine.Vector3> mover)
    {
        credito = Math.Min(Folga, credito + (agora - visto));
        visto = agora;
        if (eixos == null || eixos.Length % 2 != 0 || numero <= Confirmado) return;
        int quantos = eixos.Length / 2;
        for (int i = Math.Max(0, quantos - Previsao.Reenvio); i < quantos; i++)
        {
            int n = numero - (quantos - 1 - i);
            if (n <= Confirmado) continue;  // repetido: já andou
            Confirmado = n;                 // confirma também o que vai recusar, senão o cliente nunca é corrigido
            if (!(credito >= Movimento.Passo)) continue; // um segundo de jogo por segundo real
            credito -= Movimento.Passo;
            Estado = Movimento.Andar(Estado, eixos[2 * i], eixos[2 * i + 1], mover);
        }
    }

    /// Empurrão, teleporte, renascer: só o servidor chama. O cliente recebe no próximo estado.
    public void Impor(Estado novo) => Estado = novo;
}
```

## Interpolador.cs, para os outros jogadores

```csharp demo/unity/Interpolador.cs#interpolador
using System.Collections.Generic;
using UnityEngine;

/// Os outros jogadores, mostrados um pouco no passado, entre duas posições que já chegaram.
public sealed class Interpolador
{
    public const double Atraso = 0.05;      // s, somados aos 0,05 s que o ServerTime do cliente já guarda
    const float Teleporte = 3f;             // m entre duas posições seguidas: renasceu, então não desliza

    readonly List<(double tempo, Vector3 posicao)> fotos = new List<(double, Vector3)>(32);

    public void Guardar(double tempo, Vector3 posicao)
    {
        if (fotos.Count > 0 && tempo <= fotos[fotos.Count - 1].tempo) return; // fora de ordem
        if (fotos.Count == 32) fotos.RemoveAt(0);
        fotos.Add((tempo, posicao));
    }

    /// Posição no instante pedido. Devolve false enquanto não chegou nada.
    public bool Em(double tempo, out Vector3 posicao)
    {
        posicao = default;
        if (fotos.Count == 0) return false;
        while (fotos.Count > 1 && fotos[1].tempo <= tempo) fotos.RemoveAt(0);
        posicao = fotos[0].posicao;
        if (fotos.Count == 1 || tempo <= fotos[0].tempo) return true; // sem foto nova, espera parado em vez de inventar
        Vector3 depois = fotos[1].posicao;
        if ((depois - posicao).magnitude > Teleporte) return true;
        posicao = Vector3.Lerp(posicao, depois, (float)((tempo - fotos[0].tempo) / (fotos[1].tempo - fotos[0].tempo)));
        return true;
    }
}
```

## JogadorDeRede.cs

O anfitrião passa pelo mesmo caminho de um convidado, com ping zero: os RPCs dele rodam na própria máquina. Assim há um código só para testar.

```csharp demo/unity/JogadorDeRede.cs#jogador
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
```

O exemplo não gira o personagem. Vire o *Visual* para onde ele anda, em cada máquina, sem gastar rede. Se a mira é separada do andar, mande o giro em mais um byte.

O manual sugere igualar o *Tick Rate* ao passo de física. Aqui não precisa: cada comando leva o próprio número, e o tick só diz quando mandar.

## O caminho simples: o dono manda

Para co-op entre amigos, dispense tudo acima. Ponha um `NetworkTransform` no jogador, escolha *Authority Mode = Owner* e mova só se for o dono: `if (!IsOwner) return;`. O movimento responde na hora, e o convidado pode trapacear na posição. Vida, itens e portas continuam no servidor, como no baú.

O NGO também traz um meio-termo, o `AnticipatedNetworkTransform`: ele antecipa o resultado e volta quando o servidor discorda, mas refazer os comandos fica por sua conta, em `OnReanticipate`.

## BauDeRede.cs: estado, pedido e conferência

```csharp demo/unity/BauDeRede.cs#bau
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
```

O baú precisa de um `NetworkObject`, como todo objeto com `NetworkBehaviour`. `OnValueChanged` não dispara para quem entra depois. Por isso o código chama `Mudou` uma vez em `OnNetworkSpawn`. A `NetworkVariable` guarda só o último valor: se ela muda duas vezes no mesmo tick, os clientes veem uma mudança.

## Sala.cs: convite pela internet ou teste local

Ligue o projeto à nuvem em *Edit → Project Settings → Services* antes de usar `Criar` e `Entrar`. `Local` funciona sem conta.

```csharp demo/unity/Sala.cs#sala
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
```

- Os três métodos esperam a rede e lançam exceção quando ela falha (`SessionException` tem o motivo). Chame dentro de `try`, e mostre a mensagem ao jogador.
- O Relay usa uma região só, escolhida por quem hospeda, e aceita até [150 jogadores por partida](https://docs.unity.com/en-us/mps-sdk/relay-limitations) (página aberta em 30/12/2026). O limite de verdade é a máquina do anfitrião.
- Relay e sessão entram na cobrança dos serviços da Unity. Veja a tabela de preços antes de lançar.
- Na Web, o transporte precisa de WebSocket: marque *Use Web Sockets* no `UnityTransport`.

## Rede ruim e quatro jogadores na mesma máquina

1. *Window → Play Mode → Scenarios*, botão **+**, e acrescente até três *Additional Editor Instances*. O Play abre todas.
2. O pacote só funciona no Windows e no macOS. No Linux, faça um build e abra duas cópias dele, com `Local(true)` em uma e `Local(false)` na outra.
3. Ponha o componente `NetworkSimulator` no objeto do `NetworkManager` e escolha o *Connection Preset*. *Home Broadband* é o PC comum, e *Mobile 4G* é o celular.
4. No mesmo componente, dispare o *Lag Spike* e a desconexão com o jogo rodando.
5. Confira o ping que saiu: `UnityTransport.GetCurrentRtt(clientId)` devolve milissegundos.
6. Build de lançamento não tem simulador. Use Clumsy no Windows ou Network Link Conditioner no macOS.

Com a Unity 6.7 e o NGO 3.3, a Unity CLI comanda o editor aberto por texto, o que serve bem a um agente: `unity command netcode.gameobjects.session start --mode Host`, `unity command netcode.gameobjects.simulator lag_spike`, `unity command netcode.gameobjects audit`. Precisa do pacote Unity Pipeline. Está na [página dos comandos](https://docs.unity3d.com/Packages/com.unity.netcode.gameobjects@3.3/manual/unity-cli-commands.html), aberta em 30/12/2026.

## Conferir no editor

- Como convidado, com *Mobile 4G*, aperte e solte o direcional: o personagem sai no mesmo quadro de física, sem esperar a rede.
- Com o editor principal como convidado, desative nele uma parede do cenário. O personagem atravessa um pouco e desliza de volta, sem pulo: quem manda é o servidor.
- Com um *Lag Spike* de 2.000 ms, `SemResposta` vira `true` em 0,5 s. Quando a rede volta, o jogador anda de onde parou.
- Um jogador correndo mede 8 m/s na tela dos outros, e a malha não treme.
- No Profiler, o módulo de rede do Multiplayer Tools mostra uns 30 envios por segundo para cada jogador.
- `Time.fixedDeltaTime` é 0,02 em todas as máquinas.

## Só na Unity

- **`CharacterController` ligado ignora `transform.position`.** Para voltar ao estado oficial, o código desliga, move e liga de novo.
- **`transform` da raiz e malha são coisas diferentes aqui.** Câmera, efeito e nome acima da cabeça seguem o filho *Visual*. Tiro e distância usam a raiz, no servidor.
- **`Start` antes ou depois de `OnNetworkSpawn`?** Em objeto criado na hora, depois; em objeto que já estava na cena, antes. Ponha o começo da rede sempre em `OnNetworkSpawn`.
- **Só a janela em foco recebe o teclado.** Cada jogador do Multiplayer Play Mode é um editor à parte: clique na janela dele antes de testar.
- **Dois builds na mesma máquina são a mesma conta anônima,** porque ela fica salva no `PlayerPrefs`. Para testar `Criar` e `Entrar` assim, inicie os serviços com um perfil diferente em cada um (`InitializationOptions.SetProfile`).
- **`Library/VP` corrompida** faz os jogadores virtuais ficarem fora de sincronia. Feche o editor e apague a pasta: ele a recria.
- **Do NGO 2.x para o 3.x muda pouco no código:** tipos de tempo foram para `Unity.Netcode.GameObjects.Timing`, `RequireOwnership` virou erro, e tipo privado dentro de `NetworkVariable` não compila mais.
