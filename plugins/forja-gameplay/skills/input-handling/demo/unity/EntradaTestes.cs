using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Runtime.CompilerServices;
using System.Text.RegularExpressions;
using NUnit.Framework;

// Testes da lógica: rodam com dotnet test aqui, e na Unity como Edit Mode (os .asmdef estão em unity-workflow: o de testes só enxerga código que também tem o dele).
public class EntradaTestes
{
    // A ordem da Unity com Process Events In Dynamic Update: FixedUpdate (0, 1 ou mais vezes), entrada, Update.
    // Vinte toques de um quadro. Devolve quantos cada jeito de ler viu, no FixedUpdate.
    static (int guardado, int direto) VinteToques(int tela, int fisica)
    {
        var botao = new BotaoGuardado(); double dt = 1.0 / tela, h = 1.0 / fisica, fixo = 0; int guardado = 0, direto = 0; bool apertou = false;
        int intervalo = tela / 4 + 1; // uns 4 toques por segundo, sem casar com a física
        for (int q = 1; q <= intervalo * 21; q++)
        {
            double t = q * dt;
            while (fixo + h <= t) { fixo += h; if (apertou) direto++; if (botao.Consumir((float)fixo)) guardado++; }
            apertou = q % intervalo == 0 && q / intervalo <= 20; // WasPressedThisFrame vale até a próxima leitura da entrada
            if (apertou) botao.Marcar((float)t);
        }
        return (guardado, direto);
    }

    [Test]
    public void ACadaToqueUmaAcao()
    {
        foreach (int tela in new[] { 30, 60, 144, 240 }) Assert.That(VinteToques(tela, 50).guardado, Is.EqualTo(20), $"ações com vinte toques de um quadro, com a tela a {tela}");
    }

    [Test]
    public void LerNoFixedUpdatePerdeERepete()
    {
        Assert.That(VinteToques(240, 50).direto, Is.InRange(2, 6), "com a tela a 240, WasPressedThisFrame no FixedUpdate deveria perder a maioria");
        Assert.That(VinteToques(30, 50).direto, Is.InRange(30, 36), "com a tela a 30, WasPressedThisFrame no FixedUpdate deveria repetir");
    }

    [TestCase(30)] [TestCase(50)] [TestCase(60)] [TestCase(144)]
    public void OApertoVale12Centesimos(int fisica)
    {
        // Aperta, espera sem poder agir, e pousa. Conta as ações do meio segundo seguinte.
        int AcoesPousandoDepoisDe(float espera)
        {
            var pulo = new BotaoGuardado(); int n = 0; const float agora = 10f;
            pulo.Marcar(agora);
            for (int i = 0; i < fisica; i++) { float t = i / (float)fisica; if (t >= espera - 1e-4f && pulo.Consumir(agora + t)) n++; }
            return n;
        }
        Assert.That(AcoesPousandoDepoisDe(0f), Is.EqualTo(1), "um aperto no chão deveria valer uma ação só");
        Assert.That(AcoesPousandoDepoisDe(0.08f), Is.EqualTo(1), "o aperto de 0,08 s antes de pousar");
        Assert.That(AcoesPousandoDepoisDe(0.14f), Is.Zero, "o aperto de 0,14 s antes já não vale");
    }

    [Test]
    public void AMesmaClasseFazAToleranciaDeBorda()
    {
        var borda = new BotaoGuardado { guardar = 0.10f };
        borda.Marcar(5f); // último passo no chão
        Assert.That(borda.Valendo(5.06f), Is.True, "0,06 s depois da borda ainda dá para pular");
        Assert.That(borda.Valendo(5.20f), Is.False, "0,20 s depois da borda já não dá");
        borda.Marcar(6f); borda.Esquecer();
        Assert.That(borda.Valendo(6f), Is.False, "esquecer não esqueceu");
        Assert.That(new BotaoGuardado().Consumir(0f), Is.False, "ninguém apertou, e o jogo começou pulando");
    }

    static readonly Guid Baixo = Guid.NewGuid(), Atacar = Guid.NewGuid();
    static List<Ligacao> Mapa(string baixo) => new List<Ligacao>
    {
        new Ligacao(Guid.NewGuid(), "Salvar", "OneModifier", true, false),
        new Ligacao(Guid.NewGuid(), "Salvar (modifier)", "<Keyboard>/ctrl", false, true),
        new Ligacao(Guid.NewGuid(), "Salvar (binding)", "<Keyboard>/s", false, true),
        new Ligacao(Guid.NewGuid(), "Mover", "2DVector", true, false),
        new Ligacao(Guid.NewGuid(), "Mover (up)", "<Keyboard>/w", false, true),
        new Ligacao(Baixo, "Mover (down)", baixo, false, true),
        new Ligacao(Atacar, "Atacar", "<Gamepad>/buttonWest", false, false),
        new Ligacao(Guid.NewGuid(), "Pular", "<Gamepad>/buttonSouth", false, false),
    };

    [Test]
    public void OConflitoDizQualAcaoJaUsa()
    {
        Assert.That(Conflitos.Com("<Gamepad>/buttonSouth", Atacar, Mapa("<Keyboard>/s")), Is.EqualTo("Pular"), "botão que já é de outra ação");
        Assert.That(Conflitos.Com("<keyboard>/W", Baixo, Mapa("<Keyboard>/s")), Is.EqualTo("Mover (up)"), "tecla de outra parte do mesmo WASD");
        Assert.That(Conflitos.Com("<Keyboard>/s", Baixo, Mapa("<Keyboard>/x")), Is.Null, "quem trocou a tecla de baixo não conseguiu voltar para S, por causa do Ctrl+S");
        Assert.That(Conflitos.Com("<Gamepad>/buttonWest", Atacar, Mapa("<Keyboard>/s")), Is.Null, "escolher a mesma tecla de antes");
    }

    [Test]
    public void OsIconesSeguemOAparelho()
    {
        // Quem deriva de quem, no Input System 1.14.
        var pai = new Dictionary<string, string> { ["DualSenseGamepadHID"] = "DualShockGamepad", ["DualShockGamepad"] = "Gamepad", ["SwitchProControllerHID"] = "Gamepad", ["XInputControllerWindows"] = "XInputController", ["XInputController"] = "Gamepad" };
        bool EhDo(string a, string b) { for (string x = a; x != null; x = pai.TryGetValue(x, out string p) ? p : null) if (x == b) return true; return false; }
        FamiliaDeBotoes De(string layout, bool naTela = false) => Icones.Familia(layout, naTela, EhDo);
        Assert.That(new[] { De("DualSenseGamepadHID"), De("SwitchProControllerHID"), De("XInputControllerWindows"), De("Gamepad"), De("Keyboard"), De("Mouse") },
            Is.EqualTo(new[] { FamiliaDeBotoes.PlayStation, FamiliaDeBotoes.Nintendo, FamiliaDeBotoes.Xbox, FamiliaDeBotoes.Xbox, FamiliaDeBotoes.Teclado, FamiliaDeBotoes.Teclado }), "família de cada aparelho");
        Assert.That(De("Gamepad", true), Is.EqualTo(FamiliaDeBotoes.Toque), "o botão da tela mostrou ícone de Xbox");
        Assert.That(Icones.Sprite(FamiliaDeBotoes.PlayStation, "buttonSouth") + Icones.Sprite(FamiliaDeBotoes.Xbox, "dpad/up"), Is.EqualTo("ps_buttonSouthxbox_dpad_up"), "nome do sprite");
    }

    // Na Unity, procura em Assets. Aqui, ao lado deste arquivo.
    static string Asset([CallerFilePath] string aqui = "") =>
        File.ReadAllText(Directory.GetFiles(Directory.Exists("Assets") ? "Assets" : Path.GetDirectoryName(aqui), "Controles.inputactions", SearchOption.AllDirectories)[0]);

    static List<string> ComOCampo(string texto, string campo) => Regex.Matches(texto, @"\{[^{}]*\}").Cast<Match>().Select(m => m.Value).Where(o => Regex.IsMatch(o, $"\"{campo}\"\\s*:")).ToList();
    static string Campo(string objeto, string nome) => Regex.Match(objeto, $"\"{nome}\"\\s*:\\s*\"?([^\",}}\\s]*)").Groups[1].Value;

    // regravado: o editor de ações da Unity salva um campo por linha.
    [Test]
    public void OAssetTemOsDoisAparelhosSemConflito([Values] bool regravado)
    {
        string texto = Asset();
        if (regravado) texto = Regex.Replace(texto, @"(?<=[,{}\[\]])\s*", "\n    ");
        foreach (string mapa in Regex.Split(texto, "\"bindings\"\\s*:\\s*\\[").Skip(1))
        {
            var lidas = ComOCampo(mapa, "path");
            var ligacoes = lidas.Select(l => new Ligacao(Guid.Parse(Campo(l, "id")), Campo(l, "action"), Campo(l, "path"), Campo(l, "isComposite") == "true", Campo(l, "isPartOfComposite") == "true")).ToList();
            Assert.That(ligacoes.Count, Is.GreaterThan(1), "o teste não leu as ligações do asset");
            foreach (var l in ligacoes.Where(l => !l.composta)) Assert.That(Conflitos.Com(l.caminho, l.id, ligacoes), Is.Null, "duas ações do asset com a mesma entrada: " + l.caminho);
            foreach (var acao in lidas.GroupBy(l => Campo(l, "action"))) Assert.That(acao.Select(l => Campo(l, "groups").Trim(';')).Distinct(), Is.EquivalentTo(new[] { "Teclado", "Controle" }), "aparelhos da ação " + acao.Key);
        }
        var ids = Regex.Matches(texto, "\"id\"\\s*:\\s*\"([^\"]+)\"").Cast<Match>().Select(m => m.Groups[1].Value).ToList();
        Assert.That(ids.Distinct().Count(), Is.EqualTo(ids.Count), "id repetido no asset: a troca salva de uma ação cairia na outra");
        var acoes = ComOCampo(texto, "expectedControlType").Select(a => Campo(a, "name")).ToList();
        foreach (string nome in new[] { "Mover", "Olhar", "Pular", "Atacar", "Pausar", "Voltar" }) Assert.That(acoes, Does.Contain(nome), "ação que o código procura");
    }
}
