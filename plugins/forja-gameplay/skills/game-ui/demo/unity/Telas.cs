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
    Vector2 mouse;
    int abriuEm = -1;

    void OnEnable()                                                           // no Awake, a raiz do UIDocument ainda pode ser nula
    {
        jogo = acoes.FindActionMap("Player", true);
        acoes.FindActionMap("UI", true).Enable();
        raiz = GetComponent<UIDocument>().rootVisualElement;
        foreach (var tela in raiz.Query<VisualElement>(className: "tela").ToList()) tela.style.display = DisplayStyle.None;
        Pilha.Mudou += Desenhar;
    }

    void OnDisable() => Pilha.Mudou -= Desenhar;

    public void Abrir(string nome, bool sobre = false, bool fixa = false, bool semPausa = false) =>
        Pilha.Abrir(raiz.Q(nome), raiz.focusController.focusedElement, sobre, fixa, semPausa);
    public void Voltar() => Pilha.Voltar();

    void Desenhar()
    {
        foreach (var tela in raiz.Query<VisualElement>(className: "tela").ToList())
        {
            tela.style.display = Pilha.Visivel(tela) ? DisplayStyle.Flex : DisplayStyle.None;
            tela.SetEnabled(Pilha.Topo?.Tela == tela);                        // a tela de baixo aparece, mas o direcional não chega nela
        }
        abriuEm = Time.frameCount;
        if (Pilha.Topo == null) { (raiz.focusController.focusedElement as VisualElement)?.Blur(); return; } // o jogo volta no Update
        jogo.Disable();                                                       // trava a entrada do jogo inteira, sem um "if" em cada script
        Time.timeScale = Pilha.Pausado ? 0f : 1f;
        Cursor.lockState = CursorLockMode.None;
        raiz.schedule.Execute(Focar);                                         // no quadro seguinte: a tela ainda não tem layout, e o clique de agora tomaria o foco
    }

    void Focar()
    {
        var topo = Pilha.Topo;
        if (topo == null) return;
        if (topo.Foco is VisualElement volta && volta.canGrabFocus && topo.Tela.Contains(volta)) { volta.Focus(); return; }
        (topo.Tela.Q(className: "primeiro") ?? topo.Tela.Q<Button>())?.Focus(); // marque com a classe "primeiro" onde a tela começa
    }

    void Update()
    {
        if (Pilha.Quadro(confirmar.action.IsPressed() || cancelar.action.IsPressed()))
        {
            Time.timeScale = 1f;
            jogo.Enable();
            Cursor.lockState = prendeMouse ? CursorLockMode.Locked : CursorLockMode.None;
        }
        if (Pilha.Topo == null) return;
        if (cancelar.action.WasPressedThisFrame() && abriuEm != Time.frameCount) Pilha.Voltar(); // o mesmo Esc que abriu a pausa não a fecha
        if (navegar.action.WasPressedThisFrame())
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
