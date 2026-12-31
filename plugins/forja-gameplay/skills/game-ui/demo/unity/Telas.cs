// trecho: telas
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
// fim: telas
