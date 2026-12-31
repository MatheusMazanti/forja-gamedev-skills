# Game UI na Unity

**Prova:** compila e a lógica foi testada; não rodou no editor (não executado aqui; confirme na sua versão). Escrito para a Unity 6.3 LTS (6000.3) e a 6.7, com o pacote Input System e as ações padrão do projeto (mapas `Player` e `UI`).

Os testes estão em [demo/unity/InterfaceTestes.cs](../demo/unity/InterfaceTestes.cs) e servem no Edit Mode do seu projeto. Eles cobrem a pilha, a escala, as margens do recorte, a barra no mundo e as opções.

## UI Toolkit ou uGUI

| Caso | Use |
|---|---|
| menu, opções, inventário, loja | **UI Toolkit**: estilo em um lugar só (USS), lista que recicla linhas, texto da direita para a esquerda |
| barra de vida em cima do inimigo, painel preso a um objeto | **uGUI** com *Canvas* em *World Space*: aceita luz do cenário, e a referência é um campo no Inspector |
| tela animada por `Animator` ou Timeline, na 6.3 | **uGUI** |
| projeto que já tem tudo em uGUI | fique nele: a pilha e a escala abaixo servem do mesmo jeito |

A UI Toolkit também desenha no mundo na 6.3, com *Render Mode* em *World Space* no *Panel Settings*. A comparação das duas está nas páginas da [6.3](https://docs.unity3d.com/6000.3/Documentation/Manual/UI-system-compare.html) e da [6.7](https://docs.unity3d.com/6000.7/Documentation/Manual/UI-system-compare.html), abertas em 30/12/2026: na 6.7, só a uGUI aceita luz da cena e ordem de navegação feita à mão, e só a UI Toolkit tem folha de estilo e transição.

## Pilha.cs, a lógica

```csharp demo/unity/Pilha.cs#pilha
using System;
using System.Collections.Generic;

/// Pilha de telas. Pausa, foco e trava do jogo saem daqui, e não de cada tela. T é a tela; o foco é o que você guardar.
public sealed class Pilha<T> where T : class
{
    public sealed class Camada { public T Tela; public object Foco; public bool Sobre, Fixa, SemPausa; public float Espera; public Action AoCancelar; }

    readonly List<Camada> camadas = new List<Camada>();
    public event Action Mudou;
    public bool Livre { get; private set; } = true;                          // o jogo só lê a entrada com isto em true
    public Camada Topo => camadas.Count > 0 ? camadas[camadas.Count - 1] : null;
    public bool Pausado => camadas.Exists(c => !c.SemPausa);                  // nenhuma tela mexe na pausa sozinha

    /// A tela que abriu sozinha, como a de fim, ainda não aceita botão: senão o último pulo aperta "De novo".
    public bool Esperando => Topo != null && Topo.Espera > 0f;

    /// A tela aparece se está no topo, ou se tudo o que está em cima dela é janela.
    public bool Visivel(T tela)
    {
        for (int i = camadas.Count - 1; i >= 0; i--)
        {
            if (camadas[i].Tela == tela) return true;
            if (!camadas[i].Sobre) return false;
        }
        return false;
    }

    public void Abrir(T tela, object focoDeAgora = null, bool sobre = false, bool fixa = false, bool semPausa = false, Action aoCancelar = null, float espera = 0f)
    {
        if (Topo != null) Topo.Foco = focoDeAgora;                            // de onde a pessoa saiu
        camadas.Add(new Camada { Tela = tela, Sobre = sobre, Fixa = fixa, SemPausa = semPausa, Espera = espera, AoCancelar = aoCancelar });
        Livre = false;
        Mudou?.Invoke();
    }

    public void Voltar(bool confirmou = false)
    {
        if (Topo == null || Topo.Fixa) return;
        var saiu = Topo;
        camadas.RemoveAt(camadas.Count - 1);
        Mudou?.Invoke();
        if (!confirmou) saiu.AoCancelar?.Invoke();
    }

    /// "Jogar" no título (fecha até a tela fixa), "Continuar" na pausa e troca de cena. Pergunta aberta conta como cancelada.
    public void FecharTudo()
    {
        var fechadas = camadas.ToArray();
        camadas.Clear();
        Mudou?.Invoke();
        foreach (var c in fechadas) c.AoCancelar?.Invoke();
    }

    /// A cada quadro, com o tempo real. Devolve true no quadro em que a espera acaba.
    public bool Passou(float dt)
    {
        if (!Esperando) return false;
        Topo.Espera -= dt;
        return !Esperando;
    }

    /// A cada quadro. Devolve true no quadro em que o jogo volta: o B que fechou o menu precisa ser solto antes.
    public bool Quadro(bool botaoApertado)
    {
        if (Livre || camadas.Count > 0 || botaoApertado) return false;
        return Livre = true;
    }
}
```

## BotaoDoMenu.cs

```csharp demo/unity/BotaoDoMenu.cs#botao
/// Diz se um botão do menu ainda segura a volta do jogo. O A do pulo, preso desde antes da pausa, é do jogo e não conta.
public sealed class BotaoDoMenu
{
    bool antes, daqui;

    /// A cada quadro. noMenu: do instante em que a pilha abre até o jogo voltar, que é !Pilha.Livre.
    public bool Preso(bool apertado, bool noMenu)
    {
        if (!apertado) daqui = false;
        else if (!antes && noMenu) daqui = true;
        antes = apertado;
        return daqui;
    }
}
```

Sem ela, `confirmar.action.IsPressed()` sozinho segura a volta: quem pausou no meio do pulo, com o A preso, ficaria com o jogo parado até soltá-lo.

## Telas.cs, a ligação com a UI Toolkit

No objeto do `UIDocument`. No UXML, cada tela é um `VisualElement` filho da raiz, com nome e com a classe `tela`; dentro dela, os botões ficam em um `ScrollView` com a classe `coluna`, e a classe `primeiro` marca onde o foco começa:

```xml
<ui:UXML xmlns:ui="UnityEngine.UIElements">
  <ui:Style src="Interface.uss" />
  <ui:VisualElement name="pausa" class="tela"><ui:ScrollView class="coluna">
    <ui:Button name="continuar" class="primeiro" text="Continuar" /><ui:Button name="abrir-opcoes" text="Opções" />
  </ui:ScrollView></ui:VisualElement>
  <ui:VisualElement name="opcoes" class="tela"><ui:ScrollView class="coluna">
    <ui:Slider name="volume" class="primeiro" label="Volume" low-value="0" high-value="1" />
    <ui:Slider name="interface" label="Tamanho da interface" low-value="0.8" high-value="1.5" />
    <ui:Toggle name="tela_cheia" label="Tela cheia" /><ui:Button name="voltar" text="Voltar" />
  </ui:ScrollView></ui:VisualElement>
  <ui:VisualElement name="loja" class="tela"><ui:ListView name="itens" class="lista primeiro" /><ui:Button name="sair-da-loja" text="Voltar" /></ui:VisualElement>
</ui:UXML>
```

No Inspector, ligue o arquivo de ações do projeto e, do mapa `UI`, *Navigate*, *Submit*, *Cancel* e *Point*.

```csharp demo/unity/Telas.cs#telas
using System;
using UnityEngine;
using UnityEngine.InputSystem;
using UnityEngine.UIElements;

/// Uma por jogo, no objeto do UIDocument. Cada tela é um filho direto da raiz do UXML, com nome: "pausa", "opcoes"...
[RequireComponent(typeof(UIDocument))]
public sealed class Telas : MonoBehaviour
{
    [SerializeField] InputActionAsset acoes;                                  // o mesmo do jogo, com os mapas "Player" e "UI"
    [SerializeField] InputActionReference navegar, confirmar, cancelar;       // do mapa "UI"
    [SerializeField] InputActionReference ponteiro;                           // UI/Point
    [SerializeField] bool prendeMouse;                                        // jogo de tiro: o cursor volta a ficar preso

    public readonly Pilha<VisualElement> Pilha = new Pilha<VisualElement>();
    VisualElement raiz;
    InputActionMap jogo;
    readonly BotaoDoMenu confirma = new BotaoDoMenu(), cancela = new BotaoDoMenu();
    Vector2 mouse;
    int abriuEm = -1;
    bool aberto;

    void OnEnable()                                                           // no Awake, a raiz do UIDocument ainda pode ser nula
    {
        jogo = acoes.FindActionMap("Player", true);
        acoes.FindActionMap("UI", true).Enable();
        raiz = GetComponent<UIDocument>().rootVisualElement;
        foreach (var tela in raiz.Query<VisualElement>(className: "tela").ToList()) tela.style.display = DisplayStyle.None;
        raiz.RegisterCallback<FocusInEvent>(RolarAteOFoco);
        raiz.RegisterCallback<PointerMoveEvent>(FocarEmbaixoDoMouse);
        Pilha.Mudou += Desenhar;
    }

    void OnDisable() { Pilha.Mudou -= Desenhar; Cursor.visible = !prendeMouse; }

    /// espera: segundos sem aceitar botão, para a tela que abre sozinha. Na de fim, 0.7f.
    public void Abrir(string nome, bool sobre = false, bool fixa = false, bool semPausa = false, float espera = 0f) =>
        Pilha.Abrir(raiz.Q(nome), raiz.focusController.focusedElement, sobre, fixa, semPausa, espera: espera);
    public void Voltar() => Pilha.Voltar();

    void Desenhar()
    {
        foreach (var tela in raiz.Query<VisualElement>(className: "tela").ToList())
        {
            tela.style.display = Pilha.Visivel(tela) ? DisplayStyle.Flex : DisplayStyle.None;
            tela.SetEnabled(Pilha.Topo?.Tela == tela && !Pilha.Esperando);    // a tela de baixo aparece, mas o direcional não chega nela
        }
        abriuEm = Time.frameCount;
        if (Pilha.Topo == null) { aberto = false; (raiz.focusController.focusedElement as VisualElement)?.Blur(); return; } // o jogo volta no Update
        if (!aberto)                                                          // a pausa veio de uma tecla ou do Start: o anel já aparece no primeiro botão
        {
            aberto = true;
            raiz.EnableInClassList("foco-visivel", SystemInfo.deviceType != DeviceType.Handheld);
            mouse = ponteiro.action.ReadValue<Vector2>();                     // o que ele andou durante o jogo não conta
        }
        jogo.Disable();                                                       // trava a entrada do jogo inteira, sem um "if" em cada script
        Time.timeScale = Pilha.Pausado ? 0f : 1f;
        Cursor.lockState = CursorLockMode.None;
        raiz.schedule.Execute(Focar);                                         // no quadro seguinte: a tela ainda não tem layout, e o clique de agora tomaria o foco
    }

    void Focar()
    {
        var topo = Pilha.Topo;
        if (topo == null || Pilha.Esperando || (raiz.focusController.focusedElement is VisualElement atual && topo.Tela.Contains(atual))) return; // alguém já focou, como TelaDeItens
        if (topo.Foco is VisualElement volta && volta.canGrabFocus && topo.Tela.Contains(volta)) { volta.Focus(); return; }
        (topo.Tela.Q(className: "primeiro") ?? topo.Tela.Q<Button>())?.Focus(); // marque com a classe "primeiro" onde a tela começa
    }

    static void RolarAteOFoco(FocusInEvent e)                                 // senão, em menu alto, o direcional leva o foco para fora da imagem
    {
        var alvo = e.target as VisualElement;
        var rolagem = alvo?.GetFirstAncestorOfType<ScrollView>();
        if (rolagem != null && rolagem.contentContainer.Contains(alvo)) rolagem.ScrollTo(alvo);
    }

    void FocarEmbaixoDoMouse(PointerMoveEvent e)                              // um destaque só
    {
        var botao = (e.target as VisualElement)?.GetFirstOfType<Button>();
        if (botao != null && botao.canGrabFocus && !raiz.ClassListContains("foco-visivel")) botao.Focus();
    }

    void Update()
    {
        bool a = confirma.Preso(confirmar.action.IsPressed(), !Pilha.Livre), b = cancela.Preso(cancelar.action.IsPressed(), !Pilha.Livre);
        if (Pilha.Passou(Time.unscaledDeltaTime)) Desenhar();
        if (Pilha.Quadro(a || b))
        {
            Time.timeScale = 1f;
            jogo.Enable();
            Cursor.lockState = prendeMouse ? CursorLockMode.Locked : CursorLockMode.None;
            Cursor.visible = !prendeMouse;                                    // o direcional do menu o escondeu
        }
        if (Pilha.Topo == null) return;
        if (cancelar.action.WasPressedThisFrame() && abriuEm != Time.frameCount) Pilha.Voltar(); // o mesmo Esc que abriu a pausa não a fecha
        if (navegar.action.WasPressedThisFrame() || confirmar.action.WasPressedThisFrame())
        {
            raiz.EnableInClassList("foco-visivel", true);                     // o USS desenha o anel só com esta classe
            Cursor.visible = false;
            if (raiz.focusController.focusedElement == null) Focar();         // clicaram no vazio, ou o botão com foco sumiu
        }
        Vector2 agora = ponteiro.action.ReadValue<Vector2>();
        if ((agora - mouse).magnitude < 8f) return;                           // a mesa tremeu: não é troca de aparelho
        mouse = agora;
        raiz.EnableInClassList("foco-visivel", false);
        Cursor.visible = true;
    }

    /// Pergunta do que não tem volta. O foco nasce em Cancelar, B cancela, e o botão diz o verbo ("Apagar"), nunca "Sim".
    /// Com prazo, em segundos, cancela sozinha: é o "Manter esta resolução?", que volta atrás se a tela ficou preta.
    public void Perguntar(string frase, string verbo, string textoCancelar, Action sim, Action nao = null, int prazo = 0)
    {
        var veu = new VisualElement(); veu.AddToClassList("tela"); veu.AddToClassList("veu");
        var painel = new VisualElement(); painel.AddToClassList("painel"); veu.Add(painel);
        painel.Add(new Label(frase));
        var seguro = new Button(Voltar) { text = textoCancelar }; painel.Add(seguro);
        var fazer = new Button(() => { Pilha.Voltar(true); veu.RemoveFromHierarchy(); sim(); }) { text = verbo };
        fazer.AddToClassList("perigo"); painel.Add(fazer);
        raiz.Add(veu);
        Pilha.Abrir(veu, raiz.focusController.focusedElement, sobre: true, aoCancelar: () => { veu.RemoveFromHierarchy(); nao?.Invoke(); });
        if (prazo > 0) veu.schedule.Execute(() => { seguro.text = $"{textoCancelar} ({--prazo})"; if (prazo == 0) Pilha.Voltar(); }).Every(1000).StartingIn(1000);
    }
}
```

- **Abrir a pausa:** no script do jogo, `if (pausar.action.WasPressedThisFrame()) telas.Abrir("pausa");`, com a ação no mapa `Player`. Acrescente *Start* ao *Cancel* do mapa `UI` para ele também fechar.
- **Botões:** `raiz.Q<Button>("abrir-opcoes").clicked += () => telas.Abrir("opcoes");`, em `OnEnable`.
- **Tela que abre sozinha:** `telas.Abrir("fim", fixa: true, espera: 0.7f)`. Sem a espera, o último pulo aperta "De novo", e o resultado some.
- **Jogo em rede:** `telas.Abrir("menu", semPausa: true)` trava a entrada e deixa o tempo correr.
- **Usa `PlayerInput`?** Troque `jogo.Disable()` e `jogo.Enable()` por `SwitchCurrentActionMap("UI")` e `SwitchCurrentActionMap("Player")`: cada `PlayerInput` tem a sua cópia das ações.
- **"Jogar" e "Continuar":** `telas.Pilha.FecharTudo()`, que fecha até a tela fixa.
- **Resolução nova:** guarde a atual, aplique a nova e chame `telas.Perguntar("Manter esta resolução?", "Manter", "Cancelar", Gravar, VoltarAnterior, 10)`. O relógio de `schedule` é o real, e corre com `timeScale` em 0 (lido no [código da Unity 6.3](https://github.com/Unity-Technologies/UnityCsReference/blob/6000.3/Modules/UIElements/Core/Panel.cs), aberto em 30/12/2026).
- **Fechar as opções:** o botão de voltar chama `telas.Voltar()` e `ligarOpcoes.Salvar()`. O B do controle não passa por ele: chame `Salvar()` também em `telas.Pilha.Mudou`. Sem mudança, ele não grava nada.
- **Trocar de cena com a pausa aberta:** `telas.Pilha.FecharTudo()` e `Time.timeScale = 1f` antes de carregar. O tempo parado atravessa a troca.

O tema, em `Interface.uss`, ligado ao UXML pela linha `Style`:

```css
:root { --botao: #2a3448; --sobre: #35425c; --texto: #f2f5fa; --foco: #ffc53d; --perigo: #a8323a; }
.tela { position: absolute; left: 0; top: 0; right: 0; bottom: 0; align-items: center; color: var(--texto); font-size: 22px; }
.veu { justify-content: center; background-color: rgba(0, 0, 0, 0.6); }
.coluna, .lista { width: 100%; max-width: 560px; flex-grow: 1; }
.coluna > * > * > .unity-scroll-view__content-container { flex-grow: 1; justify-content: center; } /* no meio quando cabe; do topo, e rolando, quando não cabe */
.painel { padding: 24px; background-color: #1b2230; border-radius: 12px; max-width: 560px; }
.painel > Label { white-space: normal; }
Button, Slider, Toggle, ListView { border-width: 3px; border-radius: 8px; border-color: rgba(0, 0, 0, 0); }
Button, Slider, Toggle { min-height: 48px; margin: 6px 0; }
Button { width: 100%; max-width: 560px; white-space: normal; background-color: var(--botao); color: var(--texto); font-size: 22px; }
Button:hover { background-color: var(--sobre); }
Button.perigo { background-color: var(--perigo); }
.foco-visivel Button:focus, .foco-visivel Slider:focus, .foco-visivel Toggle:focus, .foco-visivel ListView:focus { border-color: var(--foco); }
```

Não o ponha no *Theme Style Sheet*. O que um tema importa vale como folha de fábrica, e ali vence o seletor mais específico: `Button` perde para `.unity-button`, que prende o texto em uma linha e corta o alemão (lido no [código da Unity 6.3](https://github.com/Unity-Technologies/UnityCsReference/blob/6000.3/Modules/UIElements/Core/StyleSheets/StyleSelectorHelper.cs), aberto em 30/12/2026).

A borda existe sempre, transparente: se ela só aparecesse no foco, o botão mudaria de tamanho e a coluna inteira pularia.

## Escala e área segura

```csharp demo/unity/Escala.cs#escala
using System;
using UnityEngine;

/// Quantos pixels vale uma unidade da interface, e quanto a área segura tira de cada lado.
public static class Escala
{
    /// densidade: pixels por dp no celular (Screen.dpi / 160); 1 no computador.
    public static float Unidade(float largura, float altura, float densidade = 1f, float opcao = 1f)
    {
        float maior = Math.Max(largura, altura), menor = Math.Min(largura, altura);
        float cabe = Math.Min(maior / 1280f, menor / 720f);                  // no monitor, o desenho de 1280x720 cresce até encostar
        return Math.Min(Math.Max(cabe, densidade) * opcao, menor / 360f);     // nunca menos de 360 unidades no lado curto
    }

    /// Margens em unidades. Screen.safeArea mede de baixo para cima; a interface, de cima para baixo.
    public static (float esquerda, float cima, float direita, float baixo) Margens(Rect segura, float largura, float altura, float unidade, float minima = 24f)
    {
        float Lado(float pixels) => Math.Max(minima, pixels / unidade);
        return (Lado(segura.x), Lado(altura - (segura.y + segura.height)), Lado(largura - (segura.x + segura.width)), Lado(segura.y));
    }

    /// Escala de um Canvas no mundo para ele ocupar sempre a mesma fração da altura da tela, a qualquer distância.
    public static float NoMundo(float distancia, float campoDeVisao, float alturaDoCanvas, float fracaoDaTela) =>
        2f * distancia * (float)Math.Tan(campoDeVisao * Math.PI / 360.0) * fracaoDaTela / alturaDoCanvas;
}
```

```csharp demo/unity/AjusteDeTela.cs#ajuste
using UnityEngine;
using UnityEngine.UIElements;

/// No mesmo objeto do UIDocument. Escolhe a escala do painel e afasta as telas do recorte do aparelho.
[RequireComponent(typeof(UIDocument))]
public sealed class AjusteDeTela : MonoBehaviour
{
    [Range(0.8f, 1.5f)] public float opcao = 1f;                              // a opção "tamanho da interface"
    UIDocument documento;
    (int, int, Rect, float, int) visto;

    void Awake()
    {
        documento = GetComponent<UIDocument>();
        documento.panelSettings = Instantiate(documento.panelSettings);       // cópia: mexer no original grava no projeto
        documento.panelSettings.scaleMode = PanelScaleMode.ConstantPixelSize;
    }

    void OnEnable() => visto = default;                                       // o UIDocument refaz as telas quando é religado

    void Update()
    {
        var raiz = documento.rootVisualElement;
        if (raiz == null) return;                                             // o UIDocument está desligado
        var agora = (Screen.width, Screen.height, Screen.safeArea, opcao, raiz.childCount);
        if (agora.Equals(visto)) return;                                      // girou o celular, mudou a janela ou a opção, ou uma pergunta entrou
        visto = agora;
        float densidade = SystemInfo.deviceType == DeviceType.Handheld && Screen.dpi > 0f ? Screen.dpi / 160f : 1f;
        float u = Escala.Unidade(Screen.width, Screen.height, densidade, opcao);
        documento.panelSettings.scale = u;
        var m = Escala.Margens(Screen.safeArea, Screen.width, Screen.height, u);
        foreach (var tela in raiz.Query<VisualElement>(className: "tela").ToList()) // em cada tela: elemento absoluto não obedece ao padding do pai
        {
            var estilo = tela.style;
            estilo.paddingLeft = m.esquerda; estilo.paddingTop = m.cima; estilo.paddingRight = m.direita; estilo.paddingBottom = m.baixo;
        }
    }
}
```

Em uGUI, a mesma conta entra no *Canvas Scaler* em *Constant Pixel Size*, com `scaler.scaleFactor = u`, e as margens nos `offsetMin` e `offsetMax` de um painel que envolve as telas.

## Lista longa

```csharp demo/unity/TelaDeItens.cs#itens
using System;
using System.Collections.Generic;
using UnityEngine.UIElements;

/// Lista longa: o ListView já recicla as linhas. O que falta nele é a altura fixa, a seleção ligada e o foco inicial.
public sealed class TelaDeItens
{
    readonly ListView lista;
    public event Action<int> Escolhido;                                       // A, Enter ou clique duplo

    public TelaDeItens(ListView lista, List<string> itens)
    {
        this.lista = lista;
        lista.itemsSource = itens;
        lista.fixedItemHeight = 48f;
        lista.selectionType = SelectionType.Single;                           // com None, a lista ignora o controle e o teclado
        lista.makeItem = () => { var l = new Label(); l.AddToClassList("item"); return l; };
        lista.bindItem = (linha, i) => ((Label)linha).text = itens[i];        // roda ao rolar: nada de += em evento aqui, a linha é reaproveitada
        lista.itemsChosen += _ => { if (lista.selectedIndex >= 0) Escolhido?.Invoke(lista.selectedIndex); };
    }

    /// Ao abrir a tela, e depois de comprar, vender ou filtrar: a lista não percebe sozinha que os dados mudaram.
    public void Mostrar(int i)
    {
        lista.RefreshItems();
        i = Math.Min(i, lista.itemsSource.Count - 1);
        if (i < 0) return;                                                    // vazia: deixe o foco no botão de voltar
        lista.SetSelection(i); lista.ScrollToItem(i); lista.Focus();
    }

    /// L1 e R1: Pular(-8) e Pular(8). Item por item, a 10 por segundo, 800 itens levam 80 s.
    public void Pular(int itens) => Mostrar(Math.Max(0, lista.selectedIndex + itens));
}
```

Uso: `loja = new TelaDeItens(raiz.Q<ListView>("itens"), nomes); loja.Escolhido += UsarItem;`, e `loja.Mostrar(0)` depois de `telas.Abrir("loja")`. Comprou ou vendeu? Mude a mesma `List` e chame `Mostrar(i)`. L1 e R1 chamam `Pular`. A lista precisa de altura no USS, e fica fora do `ScrollView`: é a classe `lista` do exemplo. Em grade, cada linha da lista é uma fileira de 4 a 6 itens: a `ListView` não faz grade nem rola de lado.

## Barra no mundo, em uGUI

```csharp demo/unity/BarraDeVida.cs#barra
using UnityEngine;
using UnityEngine.UI;

/// uGUI no mundo: um Canvas em World Space em cima do inimigo, com uma Image do tipo Filled.
public sealed class BarraDeVida : MonoBehaviour
{
    [SerializeField] Canvas canvas;
    [SerializeField] Image cheia;
    [SerializeField] float alturaDoCanvas = 20f, fracaoDaTela = 0.012f, some = 40f; // unidades do RectTransform; 1,2% da altura da tela; metros
    Camera olho;

    void Awake() => olho = Camera.main;
    public void Mostrar(float vida, float maxima) => cheia.fillAmount = vida / maxima; // chame quando a vida mudar, e não todo quadro

    void LateUpdate()                                                         // depois da câmera, senão a barra treme
    {
        float d = Vector3.Distance(olho.transform.position, transform.position);
        canvas.enabled = d < some && cheia.fillAmount < 1f && cheia.fillAmount > 0f; // desligar o Canvas é barato; desligar o objeto refaz a malha
        if (!canvas.enabled) return;
        transform.rotation = olho.transform.rotation;                         // paralela à tela. LookAt inclina a barra no canto da imagem
        transform.localScale = Vector3.one * Escala.NoMundo(d, olho.fieldOfView, alturaDoCanvas, fracaoDaTela);
    }
}
```

*Canvas* em *World Space*, com 100×20 de tamanho e a `Image` com um sprite branco em *Source Image*, em *Filled*, *Horizontal*. Sem sprite, o Inspector esconde o *Image Type*, e `fillAmount` não faz nada. Desligue *Raycast Target* e tire o *Graphic Raycaster*, senão a barra entra na conta de todo clique. Com mais de umas 100 barras na tela, troque por um quad instanciado com a vida em uma propriedade do material.

## Opções

```csharp demo/unity/Opcoes.cs#opcoes
using System;
using System.Collections.Generic;

/// Opções que valem na hora, sobrevivem ao fechar e aguentam valor velho ou estragado. Liga e desliga é 0 ou 1.
public sealed class Opcoes
{
    readonly Dictionary<string, (float padrao, float min, float max)> regras;
    readonly Dictionary<string, float> valores = new Dictionary<string, float>();
    readonly HashSet<string> mudadas = new HashSet<string>();
    public event Action<string, float> Mudou;

    /// ler(chave, padrao) é PlayerPrefs.GetFloat. Fora da Unity, qualquer função serve: é assim que o teste roda.
    public Opcoes(Dictionary<string, (float padrao, float min, float max)> regras, Func<string, float, float> ler)
    {
        this.regras = regras;
        foreach (var r in regras) valores[r.Key] = Aceitar(r.Key, ler(r.Key, r.Value.padrao));
    }

    public float this[string chave] => valores[chave];

    public void Mudar(string chave, float valor)
    {
        valores[chave] = Aceitar(chave, valor);
        mudadas.Add(chave);
        Mudou?.Invoke(chave, valores[chave]);
    }

    /// Ao abrir o jogo, antes da primeira tela: entrega cada valor a quem aplica volume, letra e tremor.
    public void AplicarTudo() { foreach (var chave in regras.Keys) Mudou?.Invoke(chave, valores[chave]); }

    /// Ao sair da tela de opções. Grava só o que mudou e diz se houve algo para gravar.
    public bool Salvar(Action<string, float> gravar)
    {
        foreach (var chave in mudadas) gravar(chave, valores[chave]);
        bool houve = mudadas.Count > 0;
        mudadas.Clear();
        return houve;
    }

    float Aceitar(string chave, float v)
    {
        var (padrao, min, max) = regras[chave];
        return float.IsNaN(v) ? padrao : Math.Min(max, Math.Max(min, v));
    }
}
```

Os controles são os da tela `opcoes` do UXML:

```csharp demo/unity/LigarOpcoes.cs#ligar
using System.Collections.Generic;
using UnityEngine;
using UnityEngine.UIElements;

/// Liga as opções aos controles da tela "opcoes" e a quem aplica cada valor. Um por jogo, no mesmo objeto de Telas.
[RequireComponent(typeof(UIDocument), typeof(AjusteDeTela))]
public sealed class LigarOpcoes : MonoBehaviour
{
    Opcoes opcoes;

    void OnEnable()
    {
        opcoes = new Opcoes(new Dictionary<string, (float, float, float)> { ["volume"] = (0.8f, 0f, 1f), ["interface"] = (1f, 0.8f, 1.5f), ["tela_cheia"] = (1f, 0f, 1f) }, PlayerPrefs.GetFloat);
        opcoes.Mudou += Aplicar;
        opcoes.AplicarTudo();
        var raiz = GetComponent<UIDocument>().rootVisualElement;
        foreach (var chave in new[] { "volume", "interface" })
        {
            var controle = raiz.Q<Slider>(chave);
            controle.value = opcoes[chave];                                   // antes de ligar o evento, senão abrir a tela já conta como mudança
            controle.RegisterValueChangedCallback(e => opcoes.Mudar(chave, e.newValue));
        }
        var cheia = raiz.Q<Toggle>("tela_cheia");                             // liga e desliga: 1 ou 0
        cheia.value = opcoes["tela_cheia"] > 0.5f;
        cheia.RegisterValueChangedCallback(e => opcoes.Mudar("tela_cheia", e.newValue ? 1f : 0f));
    }

    void Aplicar(string chave, float v)
    {
        if (chave == "volume") AudioListener.volume = v;
        else if (chave == "interface") GetComponent<AjusteDeTela>().opcao = v;
        else Screen.fullScreen = v > 0.5f;
    }

    public void Salvar() { if (opcoes.Salvar(PlayerPrefs.SetFloat)) PlayerPrefs.Save(); } // chame ao sair da tela de opções
    void OnApplicationPause(bool parou) { if (parou) Salvar(); }              // no celular, o jogo pode morrer em segundo plano sem outro aviso
    void OnDisable() => Salvar();
}
```

## Conferir no editor

- *Window → UI Toolkit → Debugger* na lista de mil itens: umas 15 linhas, e não mil.
- *Device Simulator* com um celular de recorte, em pé e deitado: nenhum botão embaixo do recorte, também na pergunta. Deitado, uma tela com nove botões rola, e o primeiro aparece.
- Abra a pausa pelo Start: o anel já está no primeiro botão. Desça até a barra de volume: ela também tem anel.
- Sem mouse, no *Play Mode*: abra a pausa, entre em opções e volte. `Time.timeScale` continua 0.
- Segure B ao fechar: o personagem só reage depois de soltar. Segure A desde o jogo, pause e feche com B: ele volta sem você soltar o A.

## Só na Unity

- **O pulo que estava no ar volta solto.** `jogo.Disable()` cancela as ações, e ação do tipo *Button* não olha, ao ligar, se o botão já está preso ([documentação do Input System 1.14](https://docs.unity3d.com/Packages/com.unity.inputsystem@1.14/manual/RespondingToActions.html), aberta em 30/12/2026). Para o pulo de altura variável, leia o controle, e não a ação: `Gamepad.current.buttonSouth.isPressed`, ou cada item de `pular.action.controls`.
- **O exemplo de `Screen.safeArea` da documentação** faz `Screen.height - safeArea.y`, que é a borda de baixo. O topo é `Screen.height - safeArea.yMax`, como em `Escala.Margens`. Conferido com um recorte de 177 pixels em cima e 102 embaixo.
- **Mexer no `PanelSettings` original** durante o *Play Mode* grava no arquivo do projeto. `AjusteDeTela` trabalha em uma cópia.
- **`EventSystem` na cena muda quem lê a entrada.** Com uGUI e UI Toolkit juntas, os valores do *Input System UI Input Module* valem para as duas. Sem uGUI, a UI Toolkit não precisa de `EventSystem`.
- **`SetEnabled(false)` tira o botão do foco,** e a pessoa não descobre o motivo. Para explicar ("Faltam 30 moedas"), use uma classe do USS com o mesmo visual e ignore o clique.
- **`padding` na raiz não afasta tela absoluta.** `position: absolute` se mede pela borda do pai, e a área segura some sem aviso. Medido com a Yoga 3.2.1, o motor de layout que a UI Toolkit segue. Por isso `AjusteDeTela` põe as margens em cada tela.
- **`Cursor.visible = false` sobrevive ao menu.** Quem fecha a pausa pelo controle volta ao jogo de mouse sem cursor: `Telas` o devolve.
- **`:focus` acende também com o mouse.** O USS não tem `:focus-visible`: é o papel da classe `foco-visivel`.
- **`ListView` com *Selection Type* em *None*** ignora controle e teclado, e ela não pega o foco sozinha ao abrir.
- **`bindItem` com `clicked +=`** soma uma ligação a cada rolagem, e um clique vira dez. Ligue em `makeItem` e guarde o índice em `userData`.
- **Animação e `WaitForSeconds` do menu param com `timeScale` em 0.** Use transição de USS, `unscaledDeltaTime` ou `WaitForSecondsRealtime`.
- **Prender o texto em `Label.text` no código** impede a troca de idioma. Veja `localization`.
