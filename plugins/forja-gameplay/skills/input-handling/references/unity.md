# Input handling na Unity

**Prova:** compila e a lógica foi testada; não rodou no editor (não executado aqui; confirme na sua versão). Escrito para a Unity 6.3 LTS (6000.3) ou mais nova, até a 6.7, com o pacote Input System 1.14 ou mais novo.

Os testes estão em [EntradaTestes.cs](../demo/unity/EntradaTestes.cs) e servem também no Edit Mode do seu projeto. Eles imitam a ordem de quadros da Unity e cobrem o botão guardado, os conflitos, os ícones e o arquivo de ações.

## Ligue no projeto

1. *Package Manager*: Input System. Em *Project Settings → Player → Other Settings → Active Input Handling*, escolha o pacote novo. O editor reinicia.
2. Copie [Controles.inputactions](../demo/unity/Controles.inputactions) para `Assets/`. Ele já traz os mapas `Jogo` (Mover, Olhar, Pular, Atacar, Pausar) e `Menu` (Voltar), com teclado e controle.
3. Em *Project Settings → Input System Package*, ponha esse arquivo como *Project-wide Actions*. Com dois jogadores na mesma tela, pule este passo.
4. No `EventSystem`, use `InputSystemUIInputModule`. Ele move os menus com ações próprias do pacote.

Se for escrever o `.inputactions` à mão, é um JSON. Três cuidados:

- **Todo item leva um `id` fixo.** Sem ele, a Unity inventa um a cada importação, e o remapeamento salvo dos jogadores aponta para o nada.
- **A linha do composto (`2DVector`) também leva o grupo.** Antes da versão 1.20 do pacote, sem isso o rótulo do WASD sai vazio ([mudanças](https://docs.unity3d.com/Packages/com.unity.inputsystem@6.7/changelog/CHANGELOG.html), abertas em 30/12/2026).
- **`<Keyboard>/w` é a posição da tecla,** e não a letra: em teclado francês, continua sendo a de cima do S. A letra certa para a tela vem de `GetBindingDisplayString`.

### Três jeitos de chegar em uma ação

| Jeito | Quando | Cuidado |
|---|---|---|
| `InputActionReference` no Inspector | um jogador, componente pequeno | aponta para o asset; com dois jogadores, os dois respondem a tudo |
| `asset.FindActionMap("Jogo", true)` | um ou dois jogadores: é o do código abaixo | nome errado só aparece ao rodar; o `true` faz dar erro na hora |
| Classe gerada (*Generate C# Class* no arquivo) | quem quer erro de compilação ao renomear ação | `new Controles()` cria **outra cópia** das ações: o que `Remapeador` troca no asset não chega nela |

Fique com um só. A regra que evita a maioria dos defeitos: todo mundo lê e remapeia **o mesmo objeto** `InputActionAsset`.

## A conta: botão guardado, conflito e ícone

```csharp demo/unity/BotaoGuardado.cs#botao-guardado
using System;

/// Lembra de um aperto por um tempo curto e o entrega uma vez. Quem aperta pulo um pouco antes de pousar quis pular.
/// Serve também para a tolerância de borda: marque a cada passo no chão, com guardar em 0,10.
[Serializable]
public sealed class BotaoGuardado
{
    public float guardar = 0.12f; // s
    float quando = float.NegativeInfinity;

    /// agora: Time.time, tanto no Update quanto no FixedUpdate.
    public void Marcar(float agora) => quando = agora;
    public bool Valendo(float agora) => agora - quando <= guardar;
    public void Esquecer() => quando = float.NegativeInfinity;

    /// Pergunte só quando a ação puder acontecer: responder "sim" gasta o aperto, e um toque vale uma ação.
    public bool Consumir(float agora)
    {
        bool sim = Valendo(agora);
        if (sim) Esquecer();
        return sim;
    }
}
```

```csharp demo/unity/Conflitos.cs#conflitos
using System;
using System.Collections.Generic;

/// O que interessa de um InputBinding, na ordem em que ele aparece no mapa.
public readonly struct Ligacao
{
    public readonly Guid id;
    public readonly string nome, caminho; // caminho: o effectivePath, que já traz a troca feita pelo jogador
    public readonly bool composta, parte;
    public Ligacao(Guid id, string nome, string caminho, bool composta, bool parte) { this.id = id; this.nome = nome; this.caminho = caminho; this.composta = composta; this.parte = parte; }
}

public static class Conflitos
{
    /// Nome da ação do mesmo mapa que já usa a entrada, ou null. propria: a ligação que está sendo trocada.
    public static string Com(string caminho, Guid propria, IEnumerable<Ligacao> mapa)
    {
        bool atalho = false;
        foreach (Ligacao l in mapa)
        {
            if (l.composta) { atalho = l.caminho.Contains("Modifier"); continue; } // OneModifier, TwoModifiers
            if (l.parte && atalho) continue; // Ctrl+S não ocupa o S
            if (l.id != propria && string.Equals(l.caminho, caminho, StringComparison.OrdinalIgnoreCase)) return l.nome;
        }
        return null;
    }
}
```

```csharp demo/unity/Icones.cs#icones
using System;

public enum FamiliaDeBotoes { Teclado, Toque, Xbox, PlayStation, Nintendo }

public static class Icones
{
    /// layout: InputDevice.layout. naTela: o aparelho veio de um OnScreenButton. ehDo: InputSystem.IsFirstLayoutBasedOnSecond.
    public static FamiliaDeBotoes Familia(string layout, bool naTela, Func<string, string, bool> ehDo)
    {
        if (naTela || ehDo(layout, "Touchscreen")) return FamiliaDeBotoes.Toque;       // o botão da tela chega como Gamepad
        if (ehDo(layout, "DualShockGamepad")) return FamiliaDeBotoes.PlayStation;      // DualShock e DualSense
        if (ehDo(layout, "SwitchProControllerHID")) return FamiliaDeBotoes.Nintendo;
        return ehDo(layout, "Gamepad") ? FamiliaDeBotoes.Xbox : FamiliaDeBotoes.Teclado; // Xbox é o desenho de quem não se conhece
    }

    /// Nome do sprite no seu atlas: "ps_buttonSouth", "xbox_dpad_up".
    public static string Sprite(FamiliaDeBotoes familia, string controle)
    {
        string prefixo = familia == FamiliaDeBotoes.PlayStation ? "ps_" : familia == FamiliaDeBotoes.Nintendo ? "nintendo_" : "xbox_";
        return prefixo + controle.Replace('/', '_');
    }
}
```

## Ler as ações

```csharp demo/unity/EntradaDoJogador.cs#entrada
using UnityEngine;
using UnityEngine.InputSystem;

// Um por jogador. O resto do jogo lê daqui, e não sabe que tecla foi apertada. Quem liga e desliga os mapas é ModoDeEntrada.
public sealed class EntradaDoJogador : MonoBehaviour
{
    [SerializeField] InputActionAsset acoes; // Controles.inputactions; com um PlayerInput no mesmo objeto, vale a cópia dele
    [SerializeField] BotaoGuardado pulo = new BotaoGuardado(), ataque = new BotaoGuardado();
    InputActionMap jogo;
    InputAction mover, pular, atacar;

    public Vector2 Mover => mover.ReadValue<Vector2>(); // a zona morta e a diagonal do WASD já vêm prontas
    public bool SegurandoPulo => pular.IsPressed();     // para o pulo variável
    public BotaoGuardado Pulo => pulo;
    public BotaoGuardado Ataque => ataque;

    // O Gamepad já aplica zona morta radial com reescala. O padrão é 0,125; este é o número da skill, para todo analógico.
    [RuntimeInitializeOnLoadMethod(RuntimeInitializeLoadType.BeforeSceneLoad)]
    static void ZonaMorta() => InputSystem.settings.defaultDeadzoneMin = 0.2f;

    void Start() // no Awake, o PlayerInput ainda não fez a cópia
    {
        if (TryGetComponent(out PlayerInput jogador)) acoes = jogador.actions;
        jogo = acoes.FindActionMap("Jogo", true);
        mover = jogo.FindAction("Mover", true);
        pular = jogo.FindAction("Pular", true);
        atacar = jogo.FindAction("Atacar", true);
    }

    void Update() // no FixedUpdate, WasPressedThisFrame perde toque e repete toque
    {
        if (!jogo.enabled) { pulo.Esquecer(); ataque.Esquecer(); return; } // o aperto de antes do menu não vale depois dele
        if (pular.WasPressedThisFrame()) pulo.Marcar(Time.time);
        if (atacar.WasPressedThisFrame()) ataque.Marcar(Time.time);
    }
}
```

No seu personagem, no passo da física:

```text
if (noChao) borda.Marcar(Time.time);                          // borda: um BotaoGuardado com guardar em 0,10
if (borda.Valendo(Time.time) && entrada.Pulo.Consumir(Time.time)) { borda.Esquecer(); Pular(); }
```

Com o personagem de `character-controller`, não precisa disso: `Pulo.cs` já guarda o botão e a borda. Chame `pulo.Apertar()` no `Update` e não guarde duas vezes.

- **Por que marcar no `Update` e gastar no `FixedUpdate`:** `WasPressedThisFrame` vale um quadro da tela, e não um passo da física. Imitando a ordem da Unity, com 20 toques e física a 50 por segundo, lido direto no `FixedUpdate` ele deu 35 apertos com a tela a 30, 19 a 60, 7 a 144 e 3 a 240. Guardado, deu 20 em todas. A documentação [diz o mesmo](https://docs.unity3d.com/Packages/com.unity.inputsystem@1.14/manual/timing-missed-duplicate-events.html) (aberta em 30/12/2026): com *Process Events in Dynamic Update*, o padrão, ele só vale no `Update`; no `FixedUpdate`, perde o toque se a tela é mais rápida que a física e o repete se é mais lenta.
- **Zona morta:** o `Gamepad` já traz uma, radial e com reescala. O mínimo padrão é 0,125, e o código o troca por 0,2. O máximo fica em 0,925, porque muito analógico não chega a 1: em 0,12 a saída é zero, e em 0,6 é 0,55. Não acrescente *Stick Deadzone* na ligação, senão o corte acontece duas vezes ([documentação](https://docs.unity3d.com/Packages/com.unity.inputsystem@1.14/manual/Gamepad.html), aberta em 30/12/2026).
- **Diagonal:** o composto `2DVector` já sai com tamanho 1.
- **Olhar:** mouse e analógico pedem contas diferentes. Veja `Olhar.cs`, em `camera-systems`.

## Jogo, menu e pausa

```csharp demo/unity/ModoDeEntrada.cs#modo
using System;
using UnityEngine;
using UnityEngine.InputSystem;

// Um por cena. Troca entre jogo e menu, com um mapa ligado por vez, e pausa sozinho quando o jogador some.
public sealed class ModoDeEntrada : MonoBehaviour
{
    [SerializeField] InputActionAsset acoes;
    [SerializeField] AparelhoAtivo aparelho;
    [SerializeField] Remapeador remapeador;
    [SerializeField] bool prenderMouse = true; // jogo em que o mouse gira a câmera
    InputActionMap jogo, menu;
    InputAction pausar, voltar;

    public bool NoMenu { get; private set; }
    public event Action<bool> Mudou; // true: abriu o menu. Ligue aqui a tela e a pausa do tempo

    void Awake()
    {
        jogo = acoes.FindActionMap("Jogo", true);
        menu = acoes.FindActionMap("Menu", true);
        pausar = jogo.FindAction("Pausar", true);
        voltar = menu.FindAction("Voltar", true);
    }

    void OnEnable() { InputSystem.onDeviceChange += AoMudarAparelho; Mudar(false); }
    void OnDisable() { InputSystem.onDeviceChange -= AoMudarAparelho; jogo.Disable(); menu.Disable(); }

    void Update()
    {
        if (remapeador.Esperando) return; // senão o Esc que desiste da troca também fecha o menu
        if (pausar.WasPressedThisFrame()) Mudar(true);
        else if (voltar.WasPressedThisFrame()) Mudar(false);
    }

    void OnApplicationFocus(bool temFoco) { if (!temFoco && !NoMenu) Mudar(true); }

    void AoMudarAparelho(InputDevice qual, InputDeviceChange o)
    {
        bool saiu = o == InputDeviceChange.Disconnected || o == InputDeviceChange.Removed;
        if (saiu && !NoMenu && qual == aparelho.Atual) Mudar(true); // só o que está em uso: o segundo controle na gaveta não pausa
    }

    public void Mudar(bool noMenu)
    {
        NoMenu = noMenu;
        if (noMenu) { jogo.Disable(); menu.Enable(); }
        else { menu.Disable(); jogo.Enable(); }
        Cursor.lockState = noMenu || !prenderMouse ? CursorLockMode.None : CursorLockMode.Locked;
        Cursor.visible = noMenu || !prenderMouse;
        Mudou?.Invoke(noMenu);
    }
}
```

- Em `Mudou`, abra a tela e pare o tempo. Com `game-feel`, é `Relogio.Atual.Menu = noMenu`; sem ele, `Time.timeScale = noMenu ? 0f : 1f`.
- `Pausar` e `Voltar` usam a mesma tecla, em mapas diferentes. Ação do tipo *Button* não dispara ao ser ligada com a tecla já apertada, então um Esc não abre e fecha.
- No editor, clicar fora da *Game view* também pausa. É o mesmo aviso de perda de foco.

## Aparelho em uso e ícones

```csharp demo/unity/AparelhoAtivo.cs#aparelho
using System;
using UnityEngine;
using UnityEngine.InputSystem;
using UnityEngine.InputSystem.Controls;

// Um por cena. Diz que aparelho o jogador está usando e o que escrever no rótulo de cada ação.
public sealed class AparelhoAtivo : MonoBehaviour
{
    public InputDevice Atual { get; private set; } // null até a primeira ação
    public FamiliaDeBotoes Familia { get; private set; }
    public event Action Mudou; // refaça os rótulos

    void OnEnable() => InputSystem.onActionChange += AoAgir;
    void OnDisable() => InputSystem.onActionChange -= AoAgir;

    void AoAgir(object quem, InputActionChange o)
    {
        if (o != InputActionChange.ActionPerformed) return; // só o que virou ação: a folga do analógico não chega aqui
        InputControl controle = ((InputAction)quem).activeControl;
        if (controle == null || controle.device is Mouse && !(controle is ButtonControl)) return; // esbarrar no mouse não troca os ícones
        if (controle.device == Atual) return; // o analógico age quase todo quadro, e a conta da família gasta memória
        bool primeira = Atual == null;
        Atual = controle.device;
        FamiliaDeBotoes nova = Icones.Familia(Atual.layout, NaTela(Atual), InputSystem.IsFirstLayoutBasedOnSecond);
        if (nova == Familia && !primeira) return;
        Familia = nova;
        Mudou?.Invoke();
    }

    static bool NaTela(InputDevice d)
    {
        foreach (var uso in d.usages) if (uso.ToString() == "OnScreen") return true;
        return false;
    }

    /// Para um TMP_Text: a letra no teclado, que muda com o idioma dele, ou a imagem do botão no controle.
    public string Rotulo(InputAction acao)
    {
        if (Familia == FamiliaDeBotoes.Teclado) return acao.GetBindingDisplayString(group: "Teclado"); // "Space", "W/A/S/D"
        int i = acao.GetBindingIndex("Controle");
        if (Familia == FamiliaDeBotoes.Toque || i < 0) return ""; // o botão já está desenhado na tela
        acao.GetBindingDisplayString(i, out _, out string controle);
        return $"<sprite name=\"{Icones.Sprite(Familia, controle)}\">";
    }
}
```

`Rotulo` devolve texto para um `TMP_Text`: `rotulo.text = $"Pular {aparelho.Rotulo(acao)}"`. As imagens são sprites de um *TMP Sprite Asset* com os nomes que `Icones.Sprite` monta: `xbox_buttonSouth`, `ps_buttonSouth`, `nintendo_buttonEast`. Refaça os rótulos em `aparelho.Mudou` e em `remapeador.Mudou`.

O Steam Input e alguns adaptadores entregam qualquer controle como Xbox. Dê uma opção no menu para a pessoa escolher os ícones.

## Remapear, salvar e restaurar

```csharp demo/unity/Remapeador.cs#remapeador
using System;
using System.Collections.Generic;
using System.IO;
using UnityEngine;
using UnityEngine.InputSystem;

// Um por cena. A tela de controles chama Trocar no clique de cada linha e redesenha quando Mudou avisa.
[DefaultExecutionOrder(-100)] // aplica as trocas antes de alguém ler as ações
public sealed class Remapeador : MonoBehaviour
{
    [SerializeField] InputActionAsset acoes;
    InputActionRebindingExtensions.RebindingOperation espera;
    int quadroDoFim = -1;

    public bool Esperando => espera != null || Time.frameCount == quadroDoFim;
    public string Aviso { get; private set; } = ""; // texto da tela
    public event Action Mudou;

    void Awake() => Carregar(acoes);
    void OnDisable() => espera?.Cancel();

    /// ligacao: índice em acao.bindings, por exemplo acao.GetBindingIndex("Teclado"). Não pode ser a linha de um composto, só uma parte dele.
    public void Trocar(InputAction acao, int ligacao)
    {
        espera?.Cancel();
        Aviso = "";
        Esperar(acao, ligacao, acao.enabled);
    }

    void Esperar(InputAction acao, int ligacao, bool religar)
    {
        bool recusou = false;
        acao.Disable(); // com a ação ligada, a chamada seguinte dá exceção
        espera = acao.PerformInteractiveRebinding(ligacao)      // o grupo da ligação já limita ao mesmo aparelho
            .WithCancelingThrough("<Keyboard>/escape")          // para botão ela não vem pronta, e o Esc viraria o novo pulo
            .WithTimeout(8f)                                    // quem só tem controle não tem Esc para desistir
            .OnApplyBinding((_, caminho) =>
            {
                string outra = Conflitos.Com(caminho, acao.bindings[ligacao].id, Ligacoes(acao.actionMap));
                recusou = outra != null;
                if (recusou) Aviso = $"Já usado em: {outra}";
                else { acao.ApplyBindingOverride(ligacao, caminho); Aviso = ""; Salvar(acoes); }
            })
            .OnComplete(_ => Terminar())
            .OnCancel(_ => { Aviso = ""; Terminar(); })
            .Start();

        void Terminar()
        {
            espera.Dispose(); // sem isto, vaza memória nativa
            espera = null;
            quadroDoFim = Time.frameCount;
            if (recusou) Esperar(acao, ligacao, religar); // continua esperando outra tecla
            else if (religar) acao.Enable();
            Mudou?.Invoke();
        }
    }

    public void Restaurar() { acoes.RemoveAllBindingOverrides(); Salvar(acoes); Mudou?.Invoke(); }

    static List<Ligacao> Ligacoes(InputActionMap mapa)
    {
        var lista = new List<Ligacao>();
        foreach (InputBinding b in mapa.bindings) lista.Add(new Ligacao(b.id, b.isPartOfComposite ? $"{b.action} ({b.name})" : b.action, b.effectivePath, b.isComposite, b.isPartOfComposite));
        return lista;
    }

    static string Arquivo(int jogador) => Path.Combine(Application.persistentDataPath, $"controles{jogador}.json");

    /// Guarda só o que foi trocado, e não o mapa inteiro.
    public static void Salvar(InputActionAsset acoes, int jogador = 0) => File.WriteAllText(Arquivo(jogador), acoes.SaveBindingOverridesAsJson());

    /// Ao abrir o jogo, e para cada jogador que entra: o asset sempre começa com as teclas do projeto.
    public static void Carregar(InputActionAsset acoes, int jogador = 0)
    {
        acoes.RemoveAllBindingOverrides(); // a cópia do segundo jogador nasce com as trocas do primeiro
        if (!File.Exists(Arquivo(jogador))) return; // ninguém remapeou
        try { acoes.LoadBindingOverridesFromJson(File.ReadAllText(Arquivo(jogador))); }
        catch (Exception e) { acoes.RemoveAllBindingOverrides(); Debug.LogWarning($"Controles salvos ignorados: {e.Message}"); } // arquivo cortado ou editado
    }
}
```

Cada linha da tela é uma ação e um índice em `acao.bindings`:

- **Botão:** `remapeador.Trocar(pular, pular.GetBindingIndex("Teclado"))`, e outra linha com `"Controle"`. Trocar uma não toca na outra.
- **WASD:** cada direção é uma parte do composto, com o próprio índice. Percorra `bindings` e mostre as que têm `isPartOfComposite`.
- **Só o aparelho certo responde:** como a ligação tem o grupo `Teclado` ou `Controle`, e o arquivo tem um *Control Scheme* com esse nome, a espera ignora os outros aparelhos.
- **Restaurar o padrão:** `remapeador.Restaurar()`.
- **Na Web,** o arquivo só sobrevive a fechar a página com `autoSyncPersistentDataPath: true` no modelo dela ([documentação](https://docs.unity.com/en-us/engine/6000.3/manual/platform-specific/webgl/building-distribution/templates/web-templates-build-configuration), aberta em 30/12/2026).
- **Atalho com Ctrl:** S e Ctrl+S não contam como conflito, mas apertar Ctrl+S aciona os dois. Se isso atrapalha, ligue `InputSystem.settings.shortcutKeysConsumeInput`.

## Toque

```csharp demo/unity/ControlesDeToque.cs#toque
using UnityEngine;
using UnityEngine.InputSystem;
using UnityEngine.InputSystem.EnhancedTouch;
using UnityEngine.InputSystem.OnScreen;
using UnityEngine.InputSystem.UI;
using Touch = UnityEngine.InputSystem.EnhancedTouch.Touch; // sem isto, o nome briga com o Touch antigo

// No Canvas dos controles de toque. O analógico e o botão imitam um Gamepad, então as ações não mudam.
public sealed class ControlesDeToque : MonoBehaviour
{
    [SerializeField] GameObject painel;        // o que aparece e some: um filho, e não este objeto
    [SerializeField] OnScreenStick analogico;  // em uma Image
    [SerializeField] OnScreenButton pular;     // em outra Image
    [SerializeField] InputSystemUIInputModule interfaceDoJogo;
    [SerializeField] AparelhoAtivo aparelho;

    void Awake() // antes do Start do analógico, que monta a área de toque com estes números
    {
        analogico.controlPath = "<Gamepad>/leftStick";
        analogico.behaviour = OnScreenStick.Behaviour.ExactPositionWithDynamicOrigin; // nasce onde o dedo encosta
        analogico.movementRange = 80f;       // unidades do Canvas até o fim do curso
        analogico.dynamicOriginRange = 250f; // raio da área em que ele pode nascer
        analogico.useIsolatedInputActions = true; // senão ele pula para o centro quando o PlayerInput troca de aparelho
        pular.controlPath = "<Gamepad>/buttonSouth";
        Mostrar();
    }

    void OnEnable() { EnhancedTouchSupport.Enable(); aparelho.Mudou += Mostrar; }
    void OnDisable() { EnhancedTouchSupport.Disable(); aparelho.Mudou -= Mostrar; }
    void Mostrar() => painel.SetActive(Touchscreen.current != null && (aparelho.Atual == null || aparelho.Familia == FamiliaDeBotoes.Toque)); // some quando a pessoa pega o controle

    /// Quanto girar a câmera, em pixels deste quadro: o dedo que nasceu na metade direita, fora dos botões. Trate como mouse.
    public Vector2 Arrasto()
    {
        Vector2 soma = Vector2.zero;
        foreach (Touch t in Touch.activeTouches)
            if (t.startScreenPosition.x > Screen.width * 0.5f && !interfaceDoJogo.IsPointerOverGameObject(t.touchId)) soma += t.delta;
        return soma;
    }
}
```

- **Tamanho:** 48 px de tela comum são uns 7,6 mm. No `Canvas Scaler`, use *Constant Physical Size* em milímetros, ou dê ao botão 10% da altura da tela em paisagem.
- **Área maior que o desenho:** *Raycast Padding* negativo na `Image` do botão, por exemplo −20 nos quatro lados.
- **O analógico da tela chega como `Gamepad`:** passa pela mesma zona morta, e `AparelhoAtivo` o reconhece pelo uso `OnScreen`. Sem isso, o jogo mostraria ícones de Xbox no celular.
- **Mais de um dedo:** use `EnhancedTouch`. `Touchscreen.current` lido no `Update` perde toques rápidos.
- **Girar a câmera com o dedo:** passe `Arrasto()` para `Olhar.Graus`, de `camera-systems`, como se fosse o mouse.

## Dois jogadores na mesma tela

1. Prefab do jogador: `PlayerInput` com `Controles.inputactions` em *Actions*, *Default Action Map* em `Jogo`, e `EntradaDoJogador` no mesmo objeto.
2. Na cena: `PlayerInputManager`, com *Join Behavior* em *Join Players When Button Is Pressed*, esse prefab e *Limit Number of Players* em 2.
3. Tela dividida: ligue *Split-Screen* e ponha a câmera do prefab no campo *Camera* do `PlayerInput`.

```csharp demo/unity/DoisJogadores.cs#dois-jogadores
using UnityEngine;
using UnityEngine.InputSystem;

// Ao lado do PlayerInputManager. O prefab tem PlayerInput e EntradaDoJogador no mesmo objeto.
[RequireComponent(typeof(PlayerInputManager))]
public sealed class DoisJogadores : MonoBehaviour
{
    [SerializeField] Transform[] nascimento; // um por jogador
    PlayerInputManager gerente;

    void Awake()
    {
        gerente = GetComponent<PlayerInputManager>();
        gerente.notificationBehavior = PlayerNotifications.InvokeCSharpEvents; // com o padrão, Send Messages, os eventos abaixo não disparam
    }

    void OnEnable() => gerente.onPlayerJoined += Entrou;
    void OnDisable() => gerente.onPlayerJoined -= Entrou;

    void Entrou(PlayerInput jogador)
    {
        Remapeador.Carregar(jogador.actions, jogador.playerIndex); // cada um com o seu arquivo e a sua cópia das ações
        jogador.transform.position = nascimento[jogador.playerIndex].position;
        if (gerente.playerCount >= nascimento.Length) gerente.DisableJoining();
    }
}
```

- **Cada `PlayerInput` tem a sua cópia das ações,** só com os aparelhos dele. Leia de `jogador.actions`, nunca de `InputSystem.actions` nem de `InputActionReference`. É o que `EntradaDoJogador` faz. O primeiro fica com o asset original: se ele for o *Project-wide*, começa com todos os mapas ligados.
- **Pausa:** `ModoDeEntrada` liga e desliga o asset, e não as cópias. Com dois jogadores, chame `jogador.SwitchCurrentActionMap("Menu")` em cada um, e pause em `jogador.onDeviceLost`.
- **Lugar de nascer:** com `CharacterController`, chame `Physics.SyncTransforms()` depois de mudar `transform.position`, senão o próximo `Move` sai do lugar antigo.
- **Remapear:** passe `jogador.actions` e `jogador.playerIndex` para `Remapeador.Salvar` e `Carregar`. Cada um fica com o seu arquivo.
- **Dois no mesmo teclado:** crie dois *Control Schemes* e entre com `PlayerInput.Instantiate(prefab, controlScheme: "TecladoEsquerdo", pairWithDevice: Keyboard.current)`.

## Conferir no editor

- *Window → Analysis → Input Debugger*: mexa o controle e veja o valor chegar. Se ele não aparece ali, o problema é antes do seu código.
- Toque pulo 20 vezes, o mais rápido que der, com `Application.targetFrameRate` em 30 e depois em 240: 20 pulos nas duas.
- Remapeie uma tecla, pare e dê *Play* de novo: continua remapeada, e o botão do controle ainda funciona. O arquivo está em `Application.persistentDataPath`.
- Comece uma troca e aperte Esc: a troca desiste, e o menu continua aberto.
- Desligue o controle no meio do jogo: o menu abre. Ligue de novo e jogue sem mexer em nada.

## Só na Unity

- **`PerformInteractiveRebinding` com a ação ligada** dá exceção. Desligue antes, e religue só se ela estava ligada.
- **Esc não cancela a troca de um botão** sozinho: o pacote só o acrescenta para outros tipos de ação. Sem `WithCancelingThrough`, Esc vira o novo pulo. Lido no [código do pacote](https://github.com/Unity-Technologies/InputSystem/blob/1.14.0/Packages/com.unity.inputsystem/InputSystem/Actions/InputActionRebindingExtensions.cs), aberto em 30/12/2026.
- **`RebindingOperation` sem `Dispose`** vaza memória nativa a cada troca.
- **Ação que não responde** quase sempre está desligada. O asset *Project-wide* começa ligado, e os outros começam desligados.
- **Todos os mapas ligados ao mesmo tempo:** é como o *Project-wide* começa, e então o Esc abre e fecha o menu no mesmo quadro. `ModoDeEntrada` deixa um só.
- **Clicar em um botão da interface também ataca.** Antes de marcar o ataque, no `Update`, olhe `EventSystem.current.IsPointerOverGameObject()`. Dentro do evento `performed`, ele responde sobre o quadro anterior ([documentação](https://docs.unity3d.com/Packages/com.unity.inputsystem@1.14/manual/UISupport.html), aberta em 30/12/2026).
- **`Input.GetKey` e `Input.GetAxis`** dão exceção com *Active Input Handling* só no pacote novo.
