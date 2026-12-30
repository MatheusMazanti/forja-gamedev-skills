# Netcode for GameObjects: o código e a montagem

**Prova:** compila e a lógica foi testada; não rodou no editor (não executado aqui; confirme na sua versão). Escrito para a Unity 6.3 LTS com o NGO 2.14 e para a 6.7, a LTS atual, com o NGO 3.3: os nomes foram conferidos na documentação dos dois.

São onze arquivos. Seis fazem a conta e não conhecem a rede: `Movimento`, `Previsao`, `Autoridade`, `Interpolador`, `Nascimento` e `VidaNoServidor`. Os testes estão em [PrevisaoTestes.cs](../demo/unity/PrevisaoTestes.cs), [AutoridadeTestes.cs](../demo/unity/AutoridadeTestes.cs) e [NascimentoTestes.cs](../demo/unity/NascimentoTestes.cs), e servem também no Edit Mode do seu projeto.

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

1. **`NetworkManager`:** objeto vazio com os componentes *Network Manager*, `Sala` e `FasesDeRede`, em uma cena de abertura que só roda uma vez e carrega o menu. Ele atravessa as cenas sozinho: se morar no menu, cada volta ao menu cria outro. Em *Network Transport*, escolha *UnityTransport*. Deixe *Tick Rate* em 30 e *Enable Scene Management* ligado.
2. **Prefab do jogador:** na raiz, `NetworkObject`, `CharacterController` (com *Min Move Distance* 0), `JogadorDeRede` e `VidaDeRede`. Um filho vazio, `Visual`, vai no campo *Visual*. A malha fica dentro dele, no campo *Malha* da vida. No campo *Mover*, escolha a ação *Player/Move* do asset de Input Actions: vazio, ele lança exceção ao nascer, e o dono não anda. Arraste o prefab para *Default Player Prefab*, no `NetworkManager`.
3. **Outros prefabs de rede** (inimigo, projétil) entram na lista de prefabs do `NetworkManager`. Quem cria é o servidor, com `Spawn()`. O que vem de Addressables não está na lista: carregue e registre com `NetworkManager.AddNetworkPrefab`, em todas as máquinas, [antes de ligar a rede](https://docs.unity3d.com/Packages/com.unity.netcode.gameobjects@2.14/api/Unity.Netcode.NetworkPrefabHandler.html) (página aberta em 30/12/2026).
4. **Camada `Jogador`** que não colide com ela mesma, em *Edit → Project Settings → Physics*.
5. **Pontos de nascimento:** em cada fase, um objeto vazio por jogador, com a tag *Respawn*, que [já vem na Unity](https://docs.unity3d.com/6000.3/Documentation/Manual/Tags.html). Deixe-o na altura em que fica a raiz do jogador em pé.
6. **Todas as cenas na *Scene List***, em *File → Build Profiles*: a abertura, o menu e as fases. O NGO só troca para cena que está lá, e devolve `InvalidSceneName` para o resto. Se o projeto usa Addressables, as fases continuam na lista e só prefabs e arte viram Addressable.

## Movimento.cs

```csharp demo/unity/Movimento.cs#movimento
using System;
using UnityEngine;

/// Tudo o que o próximo passo precisa saber. O que ficar de fora (tempo de pulo, fôlego) faz a previsão errar.
/// parado: morto, ou esperando os outros carregarem a fase. O direcional não vale, e a gravidade continua.
public struct Estado { public Vector3 posicao, velocidade; public bool parado; }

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
        if (e.parado) x = z = 0;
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
using UnityEngine;

/// O mesmo jogador, no servidor. Tudo o que entra aqui veio da rede e pode ser mentira.
public sealed class Autoridade
{
    public const double Folga = 0.6;        // s de jogo atrasado aceitos de uma vez: os 0,5 s do reenvio e 0,1 s de variação da rede

    double visto, credito = Folga, calado;

    public Estado Estado { get; private set; }
    public int Confirmado { get; private set; }

    public Autoridade(Estado inicial, double agora) { Estado = inicial; visto = agora; }

    /// agora: segundos do relógio do servidor. Nunca um tempo que o cliente mandou.
    public void Receber(int numero, sbyte[] eixos, double agora, Func<Vector3, Vector3, Vector3> mover)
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
            calado = Estado.velocidade.y == 0f ? 0 : Math.Max(0, calado - Movimento.Passo); // no chão, o silêncio de antes não conta
        }
    }

    /// Chame a cada passo de física. Quem para de mandar no meio do pulo não flutua: passada a folga, cai reto, sem ele.
    public void Passar(Func<Vector3, Vector3, Vector3> mover)
    {
        calado += Movimento.Passo;
        if (calado <= Folga) return;
        calado -= Movimento.Passo;
        Vector3 v = Estado.velocidade;
        Estado caiu = Movimento.Andar(new Estado { posicao = Estado.posicao, velocidade = new Vector3(0f, v.y, 0f) }, 0, 0, mover);
        Estado = new Estado { posicao = caiu.posicao, velocidade = new Vector3(v.x, caiu.velocidade.y, v.z), parado = Estado.parado };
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
    public const double Atraso = 0.1;       // s, somados aos 0,05 s que o ServerTime do cliente já guarda: cobre 3 pacotes perdidos seguidos
    const float Teleporte = 3f;             // m entre duas posições seguidas: nasceu em outro lugar, então não desliza

    readonly List<(double tempo, Vector3 posicao)> fotos = new List<(double, Vector3)>(32);

    public void Guardar(double tempo, Vector3 posicao)
    {
        if (fotos.Count > 0)
        {
            var ultima = fotos[fotos.Count - 1];
            if (tempo <= ultima.tempo) return; // fora de ordem
            if ((posicao - ultima.posicao).magnitude > Teleporte) fotos.Clear(); // aparece já no lugar novo, e não por mais 0,15 s onde morreu
        }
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
        posicao = Vector3.Lerp(posicao, fotos[1].posicao, (float)((tempo - fotos[0].tempo) / (fotos[1].tempo - fotos[0].tempo)));
        return true;
    }
}
```

## JogadorDeRede.cs

O anfitrião passa pelo mesmo caminho de um convidado, com ping zero: os RPCs dele rodam na própria máquina. Assim há um código só para testar.

```csharp demo/unity/JogadorDeRede.cs#jogador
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
```

Para mexer no jogador de fora, use `Nascer`, `Colocar`, `Empurrar` e `Prender`, sempre no servidor. Eles mudam o estado oficial, e o dono recebe no próximo envio.

O exemplo não gira o personagem. Vire o *Visual* para onde ele anda, em cada máquina, sem gastar rede. Se a mira é separada do andar, mande o giro em mais um byte.

O manual sugere igualar o *Tick Rate* ao passo de física. Aqui não precisa: cada comando leva o próprio número, e o tick só diz quando mandar.

## Vida, morte e renascer

O servidor tira a vida, prende o corpo por 3 s e faz o jogador nascer cheio, no ponto mais longe dos outros. Quem nasce não leva dano por 2 s. A vida é estado, então vai em `NetworkVariable`: quem entra no meio da partida já vê certo.

```csharp demo/unity/Nascimento.cs#nascimento
using System.Collections.Generic;
using UnityEngine;

/// Onde nascer: no ponto mais longe de quem já está em jogo. Com um ponto por jogador, dois nunca nascem juntos.
public static class Nascimento
{
    public static Vector3 Escolher(IReadOnlyList<Vector3> pontos, IReadOnlyList<Vector3> outros)
    {
        Vector3 escolhido = pontos[0];
        float melhor = -1f;
        foreach (Vector3 ponto in pontos)
        {
            float maisPerto = float.MaxValue;
            foreach (Vector3 outro in outros) maisPerto = Mathf.Min(maisPerto, (outro - ponto).sqrMagnitude);
            if (maisPerto <= melhor) continue;
            melhor = maisPerto;
            escolhido = ponto;
        }
        return escolhido;
    }
}
```

```csharp demo/unity/VidaNoServidor.cs#vida-no-servidor
using System;

/// A conta da vida. Só o servidor tem uma: os clientes recebem o resultado.
public sealed class VidaNoServidor
{
    public const int Cheia = 100;
    public const double Espera = 3;         // s entre morrer e renascer
    public const double Protecao = 2;       // s sem levar dano depois de nascer

    double morreuEm, protegidoAte;

    public int Atual { get; private set; }

    public VidaNoServidor(double agora) => Encher(agora);

    /// Devolve true só no golpe que mata: dois tiros no mesmo quadro contam uma morte no placar.
    public bool Ferir(int dano, double agora)
    {
        if (Atual == 0 || dano <= 0 || agora < protegidoAte) return false;
        Atual = Math.Max(0, Atual - dano);
        morreuEm = agora;
        return Atual == 0;
    }

    public bool HoraDeRenascer(double agora) => Atual == 0 && agora >= morreuEm + Espera;

    public void Encher(double agora) { Atual = Cheia; protegidoAte = agora + Protecao; }
}
```

```csharp demo/unity/VidaDeRede.cs#vida
using Unity.Netcode;
using UnityEngine;

/// No prefab do jogador. O servidor fere, mata e faz renascer. Todos leem a vida, inclusive quem entra depois.
[RequireComponent(typeof(JogadorDeRede))]
public sealed class VidaDeRede : NetworkBehaviour
{
    [SerializeField] GameObject malha;              // filho do Visual: some enquanto o jogador está morto

    readonly NetworkVariable<int> pontos = new NetworkVariable<int>(VidaNoServidor.Cheia);
    VidaNoServidor vida;                            // só existe no servidor
    JogadorDeRede jogador;

    public int Pontos => pontos.Value;              // para o HUD

    public override void OnNetworkSpawn()
    {
        jogador = GetComponent<JogadorDeRede>();
        pontos.OnValueChanged += Mudou;
        Mudou(0, pontos.Value);
        if (!IsServer) return;
        vida = new VidaNoServidor(Time.timeAsDouble);
        jogador.Nasceu += Encher;
    }

    public override void OnNetworkDespawn()
    {
        pontos.OnValueChanged -= Mudou;
        jogador.Nasceu -= Encher;
        vida = null;
    }

    void Mudou(int antes, int agora) => malha.SetActive(agora > 0);

    /// Chame no servidor, do projétil, da armadilha ou do inimigo. O dano vem da tabela deles, e nunca de quem atirou.
    public void Ferir(int dano)
    {
        if (vida == null || jogador.Parado) return; // morto, ou esperando a fase abrir: não apanha
        if (vida.Ferir(dano, Time.timeAsDouble)) jogador.Prender(true);
        pontos.Value = vida.Atual;
    }

    void FixedUpdate()
    {
        if (vida != null && vida.HoraDeRenascer(Time.timeAsDouble)) jogador.Nascer();
    }

    void Encher()                                   // nasceu de novo, ou começou outra fase
    {
        vida.Encher(Time.timeAsDouble);
        pontos.Value = vida.Atual;
    }
}
```

O tiro, a armadilha ou o inimigo chama `Ferir`. Nos clientes a chamada não faz nada, então serve em um `OnTriggerEnter` comum: `if (outro.TryGetComponent(out VidaDeRede v)) v.Ferir(25);`. No HUD, mostre `Pontos`; com zero, mostre a contagem para renascer.

## Trocar de fase com todos juntos

Só o servidor troca, e os outros vão atrás. Ele carrega primeiro, põe cada jogador em um ponto da fase nova e segura todos ali. O jogo começa quando o último avisa que carregou.

```csharp demo/unity/FasesDeRede.cs#fases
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
```

- **Começar a partida:** depois de `Criar` ou `Local(true)`, o anfitrião chama `Trocar("Fase1")`. O convidado só entra: a fase atual vem sozinha, também para quem chega no meio.
- **Tela de carga:** mostre "esperando os outros" enquanto `JogadorDeRede.Parado` for verdadeiro e a vida não for zero.
- **Um PC lento segura todos** até o *Load Scene Time Out* do `NetworkManager`, 120 s de fábrica. Ponto de partida: 60. Quem não carregou até lá entra com o jogo andando.
- **Não troque de fase dentro de `OnLoadComplete` nem de `OnLoadEventCompleted`:** a [página da API](https://docs.unity3d.com/Packages/com.unity.netcode.gameobjects@2.14/api/Unity.Netcode.NetworkSceneManager.html) proíbe (aberta em 30/12/2026).
- **`clientsTimedOut` engana:** no [código do NGO](https://github.com/Unity-Technologies/com.unity.netcode.gameobjects/blob/develop-2.0.0/com.unity.netcode.gameobjects/Runtime/SceneManagement/SceneEventProgress.cs), a lista traz quem se desconectou durante a carga, e não quem demorou. Para achar o atrasado, compare `ConnectedClientsIds` com a lista de quem completou.

## O caminho simples: o dono manda

Para co-op entre amigos, dispense tudo acima. Ponha um `NetworkTransform` no jogador, escolha *Authority Mode = Owner* e mova só se for o dono: `if (!IsOwner) return;`. O movimento responde na hora, e o convidado pode trapacear na posição. Vida, itens e portas continuam no servidor, como no baú. Para renascer e trocar de fase, quem move é o dono: peça a ele com `[Rpc(SendTo.Owner, InvokePermission = RpcInvokePermission.Server)]`, e ele chama `NetworkTransform.Teleport`.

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

## Sala.cs: convite, teste local e a queda do anfitrião

Ligue o projeto à nuvem em *Edit → Project Settings → Services* antes de usar `Criar` e `Entrar`. `Local` funciona sem conta.

```csharp demo/unity/Sala.cs#sala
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
```

- **O anfitrião saiu:** o NGO para sozinho em cada convidado e chama `OnClientStopped`. O código volta ao menu, que mostra `NetworkManager.Singleton.GetComponent<Sala>().Aviso`. A partida acaba aí: [a sessão na nuvem escolhe outro anfitrião](https://docs.unity.com/en-us/mps-sdk/leave-a-session) e continua aberta, por isso cada um ainda sai dela.
- **Fechado à força ou sem internet, ele não avisa.** Os convidados só percebem depois de [30 s sem receber nada](https://docs.unity3d.com/Packages/com.unity.transport@2.6/api/Unity.Networking.Transport.NetworkParameterConstants.html), o *Disconnect Timeout MS* do `UnityTransport`. Até lá, `SemResposta` já mostra "sem conexão" em 0,5 s. As duas páginas foram abertas em 30/12/2026.
- **`NetworkManager.DisconnectReason`** traz um texto técnico em inglês quando ninguém escreveu o motivo. Mande para o Console, e não para a tela.
- `Criar`, `Entrar` e `Sair` esperam a rede e lançam exceção quando ela falha (`SessionException` tem o motivo). Chame dentro de `try`, e mostre a mensagem ao jogador.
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

- No servidor, chame `Ferir(100)` no convidado, no meio de um pulo. O corpo cai, a malha some nas duas telas e volta 3 s depois em outro ponto, sem deslizar pelo mapa.
- Chame `Trocar` com um convidado andando. Os dois aparecem em pontos diferentes da fase nova e só andam quando os dois carregaram.
- Pare o Play do anfitrião. O convidado volta ao menu com o aviso, e `Local` abre outra partida em seguida.
- Como convidado, com *Mobile 4G*, aperte e solte o direcional: o personagem sai no mesmo quadro de física, sem esperar a rede.
- Com o editor principal como convidado, desative nele uma parede do cenário. O personagem atravessa um pouco e desliza de volta, sem pulo: quem manda é o servidor.
- Com um *Lag Spike* de 2.000 ms, `SemResposta` vira `true` em 0,5 s. Quando a rede volta, o jogador anda de onde parou.
- Um jogador correndo mede 8 m/s na tela dos outros, e a malha não treme.
- No Profiler, o módulo de rede do Multiplayer Tools mostra uns 30 envios por segundo para cada jogador.
- `Time.fixedDeltaTime` é 0,02 em todas as máquinas.

## Só na Unity

- **`CharacterController` ligado ignora `transform.position`.** Por isso o código desliga, move e liga de novo. E mesmo assim não escreva na posição do jogador por fora: o comando seguinte desfaz. Use `Colocar`.
- **`transform` da raiz e malha são coisas diferentes aqui.** Câmera, efeito e nome acima da cabeça seguem o filho *Visual*. Tiro e distância usam a raiz, no servidor.
- **`Start` antes ou depois de `OnNetworkSpawn`?** Em objeto criado na hora, depois; em objeto que já estava na cena, antes. Ponha o começo da rede sempre em `OnNetworkSpawn`.
- **Só a janela em foco recebe o teclado.** Cada jogador do Multiplayer Play Mode é um editor à parte: clique na janela dele antes de testar.
- **Dois builds na mesma máquina são a mesma conta anônima,** porque ela fica salva no `PlayerPrefs`. Para testar `Criar` e `Entrar` assim, inicie os serviços com um perfil diferente em cada um (`InitializationOptions.SetProfile`).
- **`Library/VP` corrompida** faz os jogadores virtuais ficarem fora de sincronia. Feche o editor e apague a pasta: ele a recria.
- **Do NGO 2.x para o 3.x muda pouco no código:** tipos de tempo foram para `Unity.Netcode.GameObjects.Timing`, `RequireOwnership` virou erro, e tipo privado dentro de `NetworkVariable` não compila mais.
