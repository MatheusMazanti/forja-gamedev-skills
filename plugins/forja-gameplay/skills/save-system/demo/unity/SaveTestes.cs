using System;
using System.Collections.Generic;
using System.IO;
using System.Threading;
using NUnit.Framework;

// Testes da lógica com arquivos de verdade: rodam com dotnet test aqui, e na Unity como Edit Mode (os .asmdef estão em unity-workflow).
public class SaveTestes
{
    string pasta, caminho;

    [SetUp] public void CriarPasta() { pasta = Path.Combine(Path.GetTempPath(), "ação " + Guid.NewGuid().ToString("N")); caminho = Path.Combine(pasta, "save.dat"); }
    [TearDown] public void ApagarPasta() { if (Directory.Exists(pasta)) Directory.Delete(pasta, true); }

#if UNITY_5_3_OR_NEWER
    static void Preencher(string json, object alvo) => UnityEngine.JsonUtility.FromJsonOverwrite(json, alvo);
    static string EmJson(object o) => UnityEngine.JsonUtility.ToJson(o);
#else // fora da Unity o JsonUtility não existe: outro leitor de JSON faz o papel dele, também só com campos públicos
    static readonly System.Text.Json.JsonSerializerOptions Campos = new System.Text.Json.JsonSerializerOptions { IncludeFields = true };
    static string EmJson(object o) => System.Text.Json.JsonSerializer.Serialize(o, Campos);
    static void Preencher(string json, object alvo)
    {
        object lido = System.Text.Json.JsonSerializer.Deserialize(json, alvo.GetType(), Campos);
        foreach (var campo in alvo.GetType().GetFields()) if (json.Contains("\"" + campo.Name + "\"")) campo.SetValue(alvo, campo.GetValue(lido));
    }
#endif

    ArquivoDeSave Abrir(int versao = 3) => new ArquivoDeSave(caminho, versao);
    static string Json(int moedas) => "{\"moedas\":" + moedas + "}";
    void GravarDuasVezes() { var a = Abrir(); a.Gravar(Json(10), 1); a.Gravar(Json(20), 2); }
    void Escrever(string arquivo, string texto) { Directory.CreateDirectory(pasta); File.WriteAllText(arquivo, texto); }

    /// O arquivo que outra versão do jogo teria gravado.
    string DeOutraVersao(int versao, string json)
    {
        string outro = Path.Combine(pasta, "outra.dat");
        new ArquivoDeSave(outro, versao).Gravar(json, 1);
        string texto = File.ReadAllText(outro);
        File.Delete(outro);
        return texto;
    }

    [Test]
    public void LeOUltimoEGuardaOAnterior()
    {
        Assert.That(Abrir().Ler().Estado, Is.EqualTo(EstadoDoSave.NaoExiste), "inventou um save");
        GravarDuasVezes();
        Assert.That(Abrir().Ler().Json, Is.EqualTo(Json(20)), "não leu o último");
        File.Delete(caminho); // o jogo morreu entre as duas trocas de nome do File.Replace: o principal sumiu, e a cópia está lá
        Assert.That(Abrir().Ler().Json, Is.EqualTo(Json(10)), "sem o principal, não abriu a cópia");
        Abrir().Gravar(Json(30), 1);
        Assert.That(Abrir().Ler().Json, Is.EqualTo(Json(30)), "não voltou a gravar");
    }

    [Test]
    public void ArquivoCortadoEmQualquerPontoVoltaParaACopia()
    {
        GravarDuasVezes();
        byte[] inteiro = File.ReadAllBytes(caminho);
        for (int n = 0; n < inteiro.Length; n++) // n = 0 é o arquivo vazio
        {
            File.WriteAllBytes(caminho, inteiro.AsSpan(0, n).ToArray());
            Assert.That(Abrir().Ler().Json, Is.EqualTo(Json(10)), "aceitou o arquivo cortado");
        }
        Abrir().Gravar(Json(30), 1);
        Assert.That(Abrir().Ler().Json, Is.EqualTo(Json(30)), "não se recuperou do arquivo corrompido");
        Escrever(caminho, "");
        Assert.That(Abrir().Ler().Json, Is.EqualTo(Json(10)), "a cópia boa foi trocada pelo arquivo corrompido");
    }

    [Test]
    public void NumeroTrocadoNaMaoReprova()
    {
        GravarDuasVezes();
        string bom = File.ReadAllText(caminho);
        Escrever(caminho, bom.Replace(":20}", ":99}"));
        Assert.That(Abrir().Ler().Json, Is.EqualTo(Json(10)), "a soma não pegou um número trocado");
        Escrever(caminho, bom.Replace(" 3 {", " 2 {"));
        Assert.That(Abrir().Ler().Json, Is.EqualTo(Json(10)), "a soma não pegou a versão trocada");
    }

    [Test]
    public void SeparaOsTresMotivosParaNaoHaverSave()
    {
        Escrever(caminho, "3F");
        Assert.That(Abrir().Ler().Estado, Is.EqualTo(EstadoDoSave.Corrompido), "corrompido sem cópia");
        foreach (int futura in new[] { 4, 99 }) // a seguinte é a de quem voltou uma versão
        {
            Escrever(caminho, DeOutraVersao(futura, Json(500)));
            SaveLido lido = Abrir().Ler();
            Assert.That(lido.Estado, Is.EqualTo(EstadoDoSave.VersaoNova), "não reconheceu a versão do futuro");
            Assert.That(lido.Json, Is.Null, "entregou os dados de uma versão que não conhece");
        }
    }

    [TestCase(true)] [TestCase(false)]
    public void DoisAutosavesNaoApagamOSaveDeVersaoMaisNova(bool noPrincipal)
    {
        string futuro = DeOutraVersao(4, Json(500)), antigo = noPrincipal ? DeOutraVersao(3, Json(1)) : "3F";
        Escrever(caminho, noPrincipal ? futuro : antigo);
        Escrever(caminho + ".bak", noPrincipal ? antigo : futuro);
        var jogo = Abrir();
        for (int k = 1; k <= 2; k++) Assert.Throws<InvalidOperationException>(() => jogo.Gravar(Json(k), k), "gravou por cima de versão mais nova");
        Assert.That(File.ReadAllText(caminho) + File.ReadAllText(caminho + ".bak"), Is.EqualTo(noPrincipal ? futuro + antigo : antigo + futuro), "mexeu nos arquivos");
    }

    /// O disco aceita a gravação e guarda só a metade, sem reclamar.
    sealed class DiscoCheio : ArquivoDeSave
    {
        public DiscoCheio(string caminho) : base(caminho, 3) { }
        protected override void Escrever(string destino, byte[] bytes) => base.Escrever(destino, bytes.AsSpan(0, bytes.Length / 2).ToArray());
    }

    [Test]
    public void GravacaoQueFalhaAvisaENaoMexeNoSave()
    {
        GravarDuasVezes();
        Assert.Throws<IOException>(() => new DiscoCheio(caminho).Gravar(Json(30), 1), "o arquivo pela metade entrou no lugar do bom");
        Assert.That(Abrir().Ler().Json, Is.EqualTo(Json(20)), "o save anterior se perdeu");
        File.Delete(caminho + ".tmp");
        Directory.CreateDirectory(caminho + ".tmp"); // não dá para escrever ali
        Assert.Catch(() => Abrir().Gravar(Json(30), 1), "falhou calado");
        Assert.That(Abrir().Ler().Json, Is.EqualTo(Json(20)), "o save anterior se perdeu");
    }

    [Test]
    public void OSaveNovoEntraPorTrocaDeNome()
    {
        Abrir().Gravar(Json(10), 1);
        byte[] antes = File.ReadAllBytes(caminho), visto = new byte[antes.Length];
        // Quem já tinha o arquivo aberto continua vendo o antigo inteiro. Gravado por cima, veria o novo, ou metade dele.
        using (var aberto = new FileStream(caminho, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete))
        {
            Assert.DoesNotThrow(() => Abrir().Gravar(Json(20), 1), "gravou por cima do save, em vez de trocar o nome");
            Assert.That(aberto.Read(visto, 0, visto.Length), Is.EqualTo(antes.Length));
        }
        Assert.That(visto, Is.EqualTo(antes), "gravou por cima do save, em vez de trocar o nome");
        Assert.That(Abrir().Ler().Json, Is.EqualTo(Json(20)), "não leu o último");
    }

    [Test]
    public void FotoVelhaQueChegaAtrasadaEIgnorada()
    {
        var jogo = Abrir();
        jogo.Gravar(Json(2), 2); // o jogador saiu, e a gravação da thread principal passou na frente
        jogo.Gravar(Json(1), 1);
        Assert.That(jogo.Ler().Json, Is.EqualTo(Json(2)), "a foto velha apagou a nova");
    }

    /// O jogo morre depois de apagar tantos arquivos.
    sealed class MorreNoMeio : ArquivoDeSave
    {
        int restam;
        public MorreNoMeio(string caminho, int restam) : base(caminho, 3) { this.restam = restam; }
        protected override void Remover(string arquivo) { if (restam-- == 0) throw new IOException("o jogo morreu"); base.Remover(arquivo); }
    }

    [Test]
    public void OSaveApagadoNaoVolta()
    {
        GravarDuasVezes();
        Abrir().Apagar(3);
        Assert.That(Abrir().Ler().Estado, Is.EqualTo(EstadoDoSave.NaoExiste), "o save apagado voltou pela cópia");
        for (int quantos = 0; quantos < 3; quantos++)
        {
            GravarDuasVezes();
            Escrever(caminho + ".tmp", "3F"); // sobra de uma gravação cortada
            Assert.Throws<IOException>(() => new MorreNoMeio(caminho, quantos).Apagar(1));
            Assert.That(Abrir().Ler().Json, Is.EqualTo(Json(20)), "o jogo morreu no meio de apagar, e abriu o save antigo");
        }
        var jogo = Abrir();
        jogo.Gravar(Json(30), 5);
        jogo.Apagar(7);
        Assert.That(Directory.GetFiles(pasta), Is.Empty, "apagar deixou um arquivo para trás");
        jogo.Gravar(Json(30), 6); // o autosave que estava em curso quando a corrida acabou
        Assert.That(jogo.Ler().Estado, Is.EqualTo(EstadoDoSave.NaoExiste), "a foto velha que chegou atrasada trouxe o save apagado");
        jogo.Gravar(Json(1), 8);
        Assert.That(jogo.Ler().Json, Is.EqualTo(Json(1)), "depois de apagar, não gravou a partida nova");
        string futuro = DeOutraVersao(4, Json(500));
        Escrever(caminho, futuro);
        Assert.Throws<InvalidOperationException>(() => Abrir().Apagar(1), "apagou um save de versão mais nova");
        Assert.That(File.Exists(caminho) ? File.ReadAllText(caminho) : "", Is.EqualTo(futuro), "apagou um save de versão mais nova");
    }

    [Test]
    public void DuasThreadsNaoGravamAoMesmoTempo()
    {
        var jogo = Abrir();
        int numero = 0, erros = 0;
        void Autosaves() { for (int k = 0; k < 100; k++) { try { int n = Interlocked.Increment(ref numero); jogo.Gravar(Json(n), n); } catch (Exception) { Interlocked.Increment(ref erros); } } }
        var outra = new Thread(Autosaves);
        outra.Start(); Autosaves(); outra.Join();
        Assert.That(erros, Is.Zero, "duas gravações ao mesmo tempo se atropelaram");
        Assert.That(jogo.Ler().Json, Is.EqualTo(Json(200)), "a última gravação não é a mais nova");
    }

    DadosDoJogo Migrar(int versao, string json)
    {
        Escrever(caminho, DeOutraVersao(versao, json));
        var migracao = new Migracao(Preencher, EmJson);
        return migracao.Abrir(Abrir(migracao.Versao).Ler());
    }

    [Test]
    public void MigraEmDegraus()
    {
        DadosDoJogo v1 = Migrar(1, "{\"ouro\":7,\"passou_fase_1\":true}");
        Assert.That(v1.moedas, Is.EqualTo(7), "moedas vindas da versão 1");
        Assert.That(v1.fases, Is.EqualTo(new List<string> { "1" }), "fases vindas da versão 1");
        DadosDoJogo v2 = Migrar(2, "{\"moedas\":5,\"passou_fase_1\":false}");
        Assert.That(v2.moedas, Is.EqualTo(5), "a versão 2 repetiu o degrau 1");
        Assert.That(v2.fases, Is.Empty, "fases vindas da versão 2");
    }

    [Test]
    public void CampoNovoNaoPrecisaDeDegrau()
    {
        DadosDoJogo antes = Migrar(3, "{\"moedas\":9,\"fases\":[\"1\",\"2\"]}"); // gravado quando "objetos" ainda não existia
        Assert.That(antes.fases, Has.Count.EqualTo(2), "a versão atual passou por um degrau");
        Assert.That(antes.objetos, Is.Empty, "o campo novo não ficou com o valor inicial");
    }

    [Test]
    public void VersaoAtualVaiEVolta()
    {
        var migracao = new Migracao(Preencher, EmJson);
        Assert.That(migracao.Versao, Is.EqualTo(3), "versão do jogo");
        var dados = new DadosDoJogo { moedas = 12, fases = { "1", "lago" }, objetos = { "a1b2" } };
        Abrir(migracao.Versao).Gravar(EmJson(dados), 1);
        DadosDoJogo lido = migracao.Abrir(Abrir(migracao.Versao).Ler());
        Assert.That((lido.moedas, lido.fases[1], lido.objetos[0]), Is.EqualTo((12, "lago", "a1b2")), "o que gravou não é o que leu");
    }

    [Test]
    public void SoVazioERepetidoGanhamIdentificadorNovo() =>
        Assert.That(IdEstavel.PrecisamDeNovo(new[] { "a", "", "b", "a", null, "b" }), Is.EqualTo(new[] { 1, 3, 4, 5 }), "identificadores a trocar");
}
