// trecho: remapeador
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
// fim: remapeador
