// trecho: componente
using System;
using System.IO;
using UnityEngine;
using UnityEngine.Events;

/// Vai na raiz do prefab Assets/Resources/SaveDoJogo.prefab, com a tela de aviso dentro. Abre o save antes da primeira cena e grava sozinho.
public sealed class SaveDoJogo : MonoBehaviour
{
    public static SaveDoJogo Atual { get; private set; }

    [SerializeField] string nome = "save.dat";
    [SerializeField] float intervalo = 30f;       // s, no mínimo, entre dois autosaves
    [SerializeField] UnityEvent<string> avisar;   // ligue no texto de aviso, que é filho deste objeto
    [SerializeField] UnityEvent<bool> gravando;   // ligue no ícone de salvando, também filho

    public DadosDoJogo Dados { get; private set; } = new DadosDoJogo();

    ArquivoDeSave arquivo;
    Migracao migracao;
    string aviso;
    bool alterado, emSegundoPlano, bloqueado;
    long ordem;
    float proximo;

    // Nasce sozinho, e não em uma cena: dar Play direto em uma fase também funciona.
    [RuntimeInitializeOnLoadMethod(RuntimeInitializeLoadType.BeforeSceneLoad)]
    static void Nascer() => Instantiate(Resources.Load<SaveDoJogo>("SaveDoJogo"));

    void Awake()
    {
        if (Atual != null) { Destroy(gameObject); return; }
        Atual = this;
        DontDestroyOnLoad(gameObject);
        migracao = new Migracao(JsonUtility.FromJsonOverwrite, JsonUtility.ToJson);
        arquivo = new ArquivoDeSave(Path.Combine(Application.persistentDataPath, nome), migracao.Versao); // persistentDataPath só abre na thread principal
        try
        {
            SaveLido save = arquivo.Ler();
            if (save.Estado == EstadoDoSave.Pronto) Dados = migracao.Abrir(save);
            else if (save.Estado == EstadoDoSave.Corrompido) aviso = "O save e a cópia estão danificados.";
            else if (save.Estado == EstadoDoSave.VersaoNova) { aviso = "Save de uma versão mais nova. Atualize o jogo para continuar."; bloqueado = true; }
        }
        catch (Exception e) // arquivo preso por outro programa, ou erro em um degrau da migração: o save está lá, e o jogo novo não pode gravar por cima dele
        {
            Debug.LogException(e);
            aviso = "Não foi possível abrir o save. Feche o jogo e tente de novo."; bloqueado = true;
        }
    }

    void Start() { if (aviso != null) avisar.Invoke(aviso); } // no Start, porque a tela de aviso já existe

    /// Chame depois de mexer em Dados. Pedidos próximos viram uma gravação só.
    public void MarcarAlterado() => alterado = true;

    void Update() { if (alterado && !emSegundoPlano && !bloqueado && Time.unscaledTime >= proximo) GravarEmSegundoPlano(); }

    // No celular o sistema pode encerrar o jogo pausado sem avisar: esta é a última chance, e precisa terminar antes de a função voltar.
    void OnApplicationPause(bool pausado) { if (pausado) GravarAgora(); }
    void OnApplicationFocus(bool comFoco) { if (!comFoco) GravarAgora(); }
    void OnApplicationQuit() => GravarAgora();

    /// Grava já, na thread principal. Use antes de fechar ou de trocar de conta. Devolve false se o progresso não está no disco.
    public bool GravarAgora()
    {
        if (arquivo == null || bloqueado) return false;
        if (!alterado && !emSegundoPlano) return true;
        alterado = false;
        Exception erro = Tentar(Foto(), ++ordem); // se há uma gravação em segundo plano, espera por ela
        Terminar(erro);
        return erro == null;
    }

    /// A corrida acabou, ou o jogador pediu para recomeçar. Devolve false se o save continua no disco.
    public bool Apagar()
    {
        if (arquivo == null || bloqueado) return false;
        try { arquivo.Apagar(++ordem); } // a gravação em curso termina antes, e a que chegar depois é ignorada
        catch (Exception e) { Debug.LogException(e); avisar.Invoke("Não foi possível apagar o save."); return false; }
        Dados = new DadosDoJogo();
        alterado = false;
        return true;
    }

    async void GravarEmSegundoPlano()
    {
        emSegundoPlano = true;
        gravando.Invoke(true);
        string json = Foto();
        long minha = ++ordem;
        alterado = false;
#if !UNITY_WEBGL || UNITY_EDITOR
        await Awaitable.BackgroundThreadAsync(); // na web não existe outra thread, e esta linha trava a página
#endif
        Exception erro = Tentar(json, minha);
        await Awaitable.MainThreadAsync();
        if (this == null) return; // o Play Mode acabou no meio
        emSegundoPlano = false;
        gravando.Invoke(false);
        Terminar(erro);
    }

    string Foto() => JsonUtility.ToJson(Dados); // só na thread principal: é nela que o jogo mexe em Dados

    Exception Tentar(string json, long numero)
    {
        try { arquivo.Gravar(json, numero); return null; }
        catch (Exception e) { return e; }
    }

    void Terminar(Exception erro)
    {
        proximo = Time.unscaledTime + intervalo;
        if (erro == null) return;
        alterado = true; // tenta de novo no próximo intervalo
        Debug.LogException(erro);
        avisar.Invoke("Não foi possível salvar."); // nunca falhe calado: o jogador fecha achando que salvou
    }
}
// fim: componente
