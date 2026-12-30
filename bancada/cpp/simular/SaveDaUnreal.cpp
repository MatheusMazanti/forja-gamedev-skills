// Joga com o Partida.cpp, o IdDeSave.cpp e o BauQueLembra.cpp publicados na skill unreal-savegame, sem mudar uma linha deles, em um motor de mentira.
// Quem compila e roda é bancada/testes/unreal-save.test.mjs: no editor e empacotado, com e sem o ArquivoDoSave.h da save-system.
#include "Ganchos.h"
#include "Partida.cpp"
#include "IdDeSave.cpp"
#include "VersaoDaPartida.cpp"
#include "BauQueLembra.cpp"
#include "Motor.h"

// ---------- As frases dos casos
using R = EResultadoDoSave;
static const FGuid IdDoBau(1, 2, 3, 4);
static const TCHAR* Um = TEXT("um");
static const TCHAR* Dois = TEXT("dois");
static const TCHAR* Praia = TEXT("Praia");

static void Jogar(const TCHAR* Slot, const TCHAR* PrimeiraFase = Praia) { Partida->Comecar(Slot, PrimeiraFase); Viajar(); }
static void Continuar(const TCHAR* Slot) { Partida->Carregar(Slot); Viajar(); }
static void GravarAteOFim() { Partida->Gravar(); TerminarTudo(); }
static void Reabrir(const TCHAR* Slot) { AbrirOJogo(); Continuar(Slot); }
static void IrAte(double X) { Fichas[Corpo].Lugar.SetLocation(FVector(X, 0, 0)); }
static double Onde() { return Corpo->GetActorLocation().X; }

/** O que está no disco, lido pelo mesmo caminho do jogo. */
static UPartidaSalva* NoDisco(const TCHAR* Slot) { bool bMaisNova = false; return Cast<UPartidaSalva>(LerDoDisco(Slot, bMaisNova)); }
static double LugarSalvo(const TCHAR* Slot) { const UPartidaSalva* S = NoDisco(Slot); return S ? S->Jogador.Lugar.GetLocation().X : -1; }
static int32 ItensSalvos(const TCHAR* Slot, const TCHAR* NaFase = Praia) { return NoDisco(Slot)->Estado.ParaCriar(NaFase).Num(); }
static int32 LinhasDaLista() { bool bMaisNova = false; const UListaDeSaves* L = Cast<UListaDeSaves>(LerDoDisco(ArquivoDaLista, bMaisNova)); return L ? L->Slots.Num() : 0; }

/** Troca a versão de tudo que já foi gravado, como se outro jogo tivesse gravado. */
static void SavesDaVersao(int32 Versao)
{
    for (USaveGame* Copia : Copias)
    {
        UPartidaSalva* S = Cast<UPartidaSalva>(Copia);
        if (!S) { continue; }
        S->Versao = Versao;
        for (auto& NaFase : S->Estado.Fases) { for (auto& Ator : NaFase.Value.Atores) { Ator.Value.Versao = Versao; } }
    }
}

struct FCaso { const char* Nome; void (*Rodar)(); };
static std::vector<FCaso> Casos;
struct FRegistro { FRegistro(const char* Nome, void (*Rodar)()) { Casos.push_back({Nome, Rodar}); } };
#define CASO_(Nome, N) static void Caso##N(); static const FRegistro Registro##N(Nome, Caso##N); static void Caso##N()
#define CASO_NA_LINHA(Nome, N) CASO_(Nome, N)
#define CASO(Nome) CASO_NA_LINHA(Nome, __LINE__)

// ---------- Gravar, sair e apagar
CASO("salvar e sair com um checkpoint em curso")
{
    Jogar(Um);
    IrAte(100); Partida->Gravar(); // o checkpoint
    IrAte(500); Partida->Gravar(); // "Salvar e sair", com o disco ainda no primeiro
    Tela.AoOuvir = []() { CONFERE(LugarSalvo(Um) == 500 && LinhasDaLista() == 1); }; // no aviso, já está tudo no disco
    TerminarTudo();
    CONFERE(Tela.Veio({R::Gravou}));
    CONFERE(MaxGravando == 1);
    AbrirOJogo();
    EXIGE(Partida->GetSlots().Num() == 1);
    Continuar(*Partida->GetSlots()[0].Slot);
    CONFERE(Fase == Praia && Onde() == 500);
}

CASO("salvar e ir para o menu antes de o disco terminar")
{
    Jogar(Um);
    IrAte(100); Partida->Gravar();
    IrAte(500); Partida->Gravar();
    IrAoMenu(); // aqui não há mais corpo para fotografar
    TerminarTudo();
    CONFERE(LugarSalvo(Um) == 500);
}

CASO("o baú aberto enquanto o save espera a vez: as moedas e a tampa vão juntas")
{
    Jogar(Um);
    ABauDoJogo& Bau = DaFase(IdDoBau, 50);
    Partida->Gravar();
    Partida->Gravar(); // este espera o disco
    Partida->GetPartida()->Progresso.Moedas += Bau.Abrir();
    TerminarTudo();
    Reabrir(Um);
    CONFERE(Partida->GetPartida()->Progresso.Moedas == 0 && DaFase(IdDoBau, 50).Moedas == 50); // o instante do pedido. Com 50 e 50, o jogador dobraria as moedas
}

CASO("dar Play direto na fase grava no editor, e no jogo empacotado avisa que não gravou")
{
    IrPara(Praia);
    GravarAteOFim();
    CONFERE(Tela.Veio({WITH_EDITOR ? R::Gravou : R::NaoGravou}));
}

CASO("o autosave não traz de volta o slot apagado")
{
    Jogar(Um);
    GravarAteOFim();
    Partida->Apagar(Um);
    GravarAteOFim();
    CONFERE(!NoDisco(Um));
    CONFERE(Tela.Veio({R::Gravou, R::NaoGravou, R::Gravou})); // o save, o autosave recusado e a lista sem o slot
}

CASO("gravar e apagar no mesmo instante")
{
    Jogar(Um);
    Partida->Gravar();
    Partida->Apagar(Um);
    TerminarTudo();
    CONFERE(!NoDisco(Um) && LinhasDaLista() == 0 && Partida->GetSlots().Num() == 0);
    CONFERE(!Disco.count(TEXT("um")) && !Disco.count(TEXT("um_a")) && !Disco.count(TEXT("um_b")));
}

CASO("apagar dois slots em seguida")
{
    for (const TCHAR* Slot : {Um, Dois, TEXT("tres")}) { Jogar(Slot); GravarAteOFim(); }
    MaxGravando = 0;
    Partida->Apagar(Um);
    Partida->Apagar(Dois);
    TerminarTudo();
    CONFERE(MaxGravando == 1);
    CONFERE(LinhasDaLista() == 1 && Partida->GetSlots()[0].Slot == TEXT("tres"));
}

CASO("disco cheio: avisa, e não põe na lista um save que não existe")
{
    Jogar(Um);
    bDiscoCheio = true;
    GravarAteOFim();
    CONFERE(Tela.Veio({R::NaoGravou}) && Partida->GetSlots().Num() == 0 && LinhasDaLista() == 0);
    bDiscoCheio = false;
    GravarAteOFim();
    CONFERE(Tela.Veio({R::Gravou}) && LinhasDaLista() == 1);
}

CASO("depois de fechar o jogo, nenhum evento da engine chama a partida")
{
    FecharOJogo();
    CONFERE(ViagemFalhou.Ouvintes.Lista.empty() && FCoreDelegates::ApplicationWillEnterBackgroundDelegate.Ouvintes.Lista.empty());
}

// ---------- Trocar de fase e de partida
CASO("atravessar a porta para outra fase e voltar")
{
    Jogar(Um);
    IrAte(500);
    DaFase(IdDoBau, 50).Abrir();
    Largar(1);
    GravarAteOFim();
    IrPara(TEXT("Caverna"));
    CONFERE(ItensNoChao() == 0 && DaFase(IdDoBau, 50).Moedas == 50); // o mesmo identificador em outra fase é outro baú
    IrPara(Praia);
    CONFERE(ItensNoChao() == 1 && DaFase(IdDoBau, 50).Moedas == 0);
    CONFERE(Onde() == 0); // quem anda de uma fase para outra chega no Player Start, e não no lugar salvo
}

CASO("a fase nova não abre: a partida de antes continua")
{
    Jogar(Dois, TEXT("FaseSemArquivo")); IrAte(7); GravarAteOFim();
    Jogar(Um); IrAte(100); Partida->GetPartida()->Progresso.Moedas = 5; GravarAteOFim();
    Tela.Avisos.Empty();
    Partida->Carregar(Dois);
    Partida->Gravar(); // o autosave entre o pedido e a troca
    CONFERE(Tela.Veio({R::NaoGravou}));
    ViagemNaoSai();
    CONFERE(Tela.Veio({R::NaoAbriu}));
    IrAte(900); GravarAteOFim();
    CONFERE(Tela.Veio({R::Gravou}));
    CONFERE(LugarSalvo(Um) == 900 && NoDisco(Um)->Progresso.Moedas == 5);
    CONFERE(LugarSalvo(Dois) == 7 && NoDisco(Dois)->Progresso.Moedas == 0);
}

CASO("trocar de partida duas vezes seguidas, e a segunda não abre: volta a que se jogava")
{
    Jogar(Dois); IrAte(7); GravarAteOFim();
    Jogar(Um); IrAte(100); GravarAteOFim();
    Partida->Comecar(TEXT("tres"), Praia);
    Partida->Carregar(Dois); // mudou de ideia antes de a fase abrir
    ViagemNaoSai();
    IrAte(900); GravarAteOFim();
    CONFERE(LugarSalvo(Um) == 900 && LugarSalvo(Dois) == 7 && !NoDisco(TEXT("tres")));
}

CASO("carregar com gravação em curso: abre depois dela, e nada passa de uma partida para a outra")
{
    Jogar(Dois); IrAte(7); GravarAteOFim();
    Jogar(Um); IrAte(1); Largar(50); Partida->Gravar();
    IrAte(2); Partida->Gravar();
    Partida->Carregar(Dois);
    CONFERE(FasePedida.IsEmpty()); // ainda não: há gravação na frente
    Tela.Avisos.Empty();
    IrAte(3); Partida->Gravar();
    CONFERE(Tela.Veio({R::NaoGravou}));
    TerminarTudo();
    Viajar(); // a fase velha fecha com o item dela no chão, e a partida nova já está aberta
    CONFERE(ItensNoChao() == 0 && Onde() == 7);
    CONFERE(LugarSalvo(Um) == 2);
    GravarAteOFim();
    CONFERE(ItensSalvos(Um) == 1 && ItensSalvos(Dois) == 0);
}

CASO("o save de versão mais nova é recusado, e o que não existe também")
{
    Jogar(Um); GravarAteOFim();
    Tela.Avisos.Empty();
    SavesDaVersao(99);
    Partida->Carregar(Um);
    CONFERE(FasePedida.IsEmpty() && Tela.Veio({R::VersaoMaisNova}));
    Partida->Carregar(TEXT("nada"));
    CONFERE(FasePedida.IsEmpty() && Tela.Veio({R::NaoAbriu}));
}

CASO("o save da versão 1 é convertido uma vez só")
{
    Jogar(Um);
    DaFase(IdDoBau, 3);
    Partida->GetPartida()->Progresso.Moedas = 3; // três sacos de 10
    GravarAteOFim();
    SavesDaVersao(1);
    Reabrir(Um);
    CONFERE(Partida->GetPartida()->Progresso.Moedas == 30 && DaFase(IdDoBau, 3).Moedas == 30);
    GravarAteOFim();
    Reabrir(Um);
    CONFERE(Partida->GetPartida()->Progresso.Moedas == 30 && DaFase(IdDoBau, 3).Moedas == 30);
}

// ---------- O jogador e os itens largados
CASO("gravou no meio da queda: volta ao último chão")
{
    Jogar(Um);
    IrAte(100); Partida->Gravar();
    IrAte(600); bCaindo = true;
    GravarAteOFim();
    CONFERE(LugarSalvo(Um) == 100);
}

CASO("três itens largados: voltam três, e não seis")
{
    Jogar(Um);
    for (const double X : {1, 2, 3}) { Largar(X); }
    GravarAteOFim();
    IrAoMenu();
    for (int32 i = 0; i < 2; i++) { Continuar(Um); CONFERE(ItensNoChao() == 3); GravarAteOFim(); }
}

CASO("a classe do item mudou de nome: ele fica no save")
{
    Jogar(Um); Largar(1); GravarAteOFim();
    bClasseSumiu = true;
    Reabrir(Um); GravarAteOFim();
    CONFERE(ItensNoChao() == 0 && ItensSalvos(Um) == 1);
    bClasseSumiu = false;
    Reabrir(Um);
    CONFERE(ItensNoChao() == 1);
}

// ---------- Os atores da fase
CASO("o baú aberto continua aberto quando a célula dele sai e volta, e depois de fechar o jogo")
{
    const auto Lembra = []() { const ABauDoJogo& Bau = DaFase(IdDoBau, 50); return Bau.Moedas == 0 && Bau.bAberto && Fichas[&Bau].bTampaAberta; };
    Jogar(Um);
    ABauDoJogo& Bau = DaFase(IdDoBau, 50);
    CONFERE(!Bau.bAberto && Bau.Abrir() == 50);
    Sai(Bau, EEndPlayReason::RemovedFromWorld);
    CONFERE(Lembra());
    GravarAteOFim();
    Reabrir(Um);
    CONFERE(Lembra());
}

CASO("a mesma sala duas vezes, cada uma em um nível")
{
    ULevelStreaming SalaA, SalaB, SalaGirada; // três cópias do mesmo arquivo, com os mesmos identificadores dentro
    SalaA.LevelTransform = FTransform(FVector(1000, 0, 0));
    SalaB.LevelTransform = FTransform(FVector(2000, 0, 0));
    SalaGirada.LevelTransform = FTransform(FRotator(0, 90, 0), FVector(1000, 0, 0));
    Jogar(Um);
    ABauDoJogo& BauDeA = DaFase(IdDoBau, 50, &SalaA);
    ABauDoJogo& BauDeB = DaFase(IdDoBau, 50, &SalaB);
    DaFase(IdDoBau, 50, &SalaGirada);
    DaFase(IdDoBau, 50); // e um fora de sala, com o mesmo identificador
    BauDeB.Destroy();
    GravarAteOFim();
    CONFERE(NoDisco(Um)->Estado.Fases.FindRef(Praia).Atores.Num() == 4);
    // A engine pode devolver o mesmo objeto quando a sala sai e volta logo. Ele tem de continuar sendo o mesmo para o save.
    Sai(BauDeA, EEndPlayReason::RemovedFromWorld);
    Entra(BauDeA);
    BauDeA.Abrir();
    GravarAteOFim();
    Reabrir(Um);
    CONFERE(DaFase(IdDoBau, 50, &SalaA).bAberto);
    CONFERE(!Fichas[&DaFase(IdDoBau, 50, &SalaB)].bVivo);
    CONFERE(!DaFase(IdDoBau, 50, &SalaGirada).bAberto && !DaFase(IdDoBau, 50).bAberto);
}

#if WITH_EDITOR
CASO("salvar a fase e cozinhar copiam o GUID do editor para o componente")
{
    ABauDoJogo Bau;
    Fichas[&Bau].GuidDoEditor = IdDoBau;
    Fichas[&Bau].Componente->PreSave(FObjectPreSaveContext());
    CONFERE(FEngine::Id(*Fichas[&Bau].Componente) == IdDoBau);
}
void UObject::PreSave(FObjectPreSaveContext) {}
#endif

// ---------- Mundo aberto: o save fica a 1 km do Player Start
static const TCHAR* Aberto = TEXT("Mundo");
static constexpr double Longe = 100000;
static void SalvarLonge()
{
    bMundoAberto = true;
    Jogar(Um, Aberto);
    MeioDasCelulas = Longe; IrAte(Longe); Largar(Longe + 100);
    GravarAteOFim();
    AbrirOJogo();
    Continuar(Um); // as células carregadas ainda são as do Player Start
}

CASO("mundo aberto: o corpo espera o chão")
{
    SalvarLonge();
    CONFERE(Onde() == Longe && !bAnda);
    PassarTempo(10);
    CONFERE(!bAnda);
    MeioDasCelulas = Longe; PassarTempo();
    CONFERE(bAnda);
}

CASO("mundo aberto: o item largado espera o chão")
{
    SalvarLonge();
    CONFERE(ItensNoChao() == 0);
    PassarTempo(10); GravarAteOFim();
    CONFERE(ItensNoChao() == 0 && ItensSalvos(Um, Aberto) == 1);
    MeioDasCelulas = Longe; PassarTempo(10);
    CONFERE(ItensNoChao() == 1);
}

CASO("mundo aberto: o item sai com o chão e volta com ele, no último lugar firme")
{
    bMundoAberto = true;
    Jogar(Um, Aberto);
    ABauDoJogo& Item = Largar(100);
    PassarTempo();
    MeioDasCelulas = Longe; PassarTempo(10); // o jogador foi para longe, e o item já caiu um pouco quando a partida conferiu
    CONFERE(!Fichas[&Item].bVivo && ItensNoChao() == 0);
    GravarAteOFim();
    CONFERE(ItensSalvos(Um, Aberto) == 1);
    MeioDasCelulas = 0; PassarTempo(10);
    CONFERE(ItensNoChao() == 1);
    for (const AActor* Ator : Vivos()) { CONFERE(Ator->GetActorLocation() == FVector(100, 0, 0)); }
}

CASO("mundo aberto: gravou com o item já caindo, antes de a partida conferir o chão")
{
    bMundoAberto = true;
    Jogar(Um, Aberto);
    ABauDoJogo& Item = Largar(100);
    PassarTempo();
    MeioDasCelulas = Longe;
    Fichas[&Item].Lugar = FTransform(FVector(100, 0, -30));
    GravarAteOFim();
    Reabrir(Um);
    EXIGE(ItensNoChao() == 1);
    CONFERE(Vivos()[0]->GetActorLocation() == FVector(100, 0, 0));
}

CASO("mundo aberto: o item que mora no nível de outro ator sai e volta, e o recolhido não volta")
{
    bMundoAberto = true;
    Jogar(Um, Aberto);
    ABauDoJogo& Item = Largar(100);
    MeioDasCelulas = Longe; Sai(Item, EEndPlayReason::RemovedFromWorld);
    PassarTempo(10);
    CONFERE(ItensNoChao() == 0);
    MeioDasCelulas = 0; PassarTempo(10);
    CONFERE(ItensNoChao() == 1);
    for (AActor* Ator : Vivos()) { Ator->Destroy(); } // o jogador pegou
    PassarTempo(10);
    CONFERE(ItensNoChao() == 0);
}

// ---------- Só com o ArquivoDoSave.h da save-system
#if PARTIDA_PROTEGIDA
static void IrParaOFundo() { FCoreDelegates::ApplicationWillEnterBackgroundDelegate.Ouvintes.Avisar(); }

CASO("o celular manda o jogo para o fundo com uma gravação em curso")
{
    Jogar(Um);
    IrAte(100); Partida->Gravar();
    IrAte(300); IrParaOFundo();
    CONFERE(LugarSalvo(Um) == 300 && LinhasDaLista() == 1); // antes de voltar: o sistema pode encerrar o jogo agora
    TerminarTudo();
    CONFERE(LugarSalvo(Um) == 300 && LinhasDaLista() == 1); // e a gravação que estava em curso não passa por cima
}

CASO("o celular manda o jogo para o fundo com um pedido na espera")
{
    Jogar(Um);
    IrAte(100); Partida->Gravar();
    IrAte(200); Partida->Gravar(); // na espera
    IrAte(300); IrParaOFundo();
    TerminarTudo(); // o jogador voltou, e a fila continua
    CONFERE(LugarSalvo(Um) == 300);
}

CASO("o celular manda o jogo para o fundo no meio da troca de partida")
{
    Jogar(Dois); IrAte(7); GravarAteOFim();
    Jogar(Um); IrAte(100); GravarAteOFim();
    Partida->Carregar(Dois);
    IrAte(500); IrParaOFundo(); // a fase velha ainda está na tela, e o slot já é o outro
    CONFERE(LugarSalvo(Dois) == 7 && LugarSalvo(Um) == 100);
    Viajar();
    CONFERE(Onde() == 7);
}

CASO("fechar o jogo no meio da gravação espera ela terminar")
{
    Jogar(Um);
    IrAte(100); Partida->Gravar();
    FecharOJogo();
    CONFERE(LugarSalvo(Um) == 100);
}

CASO("um byte estragado: abre o save anterior")
{
    Jogar(Um);
    IrAte(100); GravarAteOFim();
    IrAte(200); GravarAteOFim();
    Disco[TEXT("um_b")][12] ^= 64;
    CONFERE(LugarSalvo(Um) == 100);
}

CASO("quem voltou para o jogo velho não grava por cima do save novo")
{
    Jogar(Um);
    FDiscoDaPartida Slots;
    TArray<uint8> Bytes;
    UGameplayStatics::SaveGameToMemory(Partida->GetPartida(), Bytes);
    FArquivoDoSave(Slots, Um, 99).Gravar(Bytes);
    const TArray<uint8> Antes = Disco[TEXT("um_a")];
    Partida->Gravar(); Partida->Gravar(); TerminarTudo();
    CONFERE(Tela.Veio({R::NaoGravou}));
    CONFERE(Disco[TEXT("um_a")] == Antes && !Disco.count(TEXT("um_b")));
    Partida->Carregar(Um);
    CONFERE(Tela.Veio({R::VersaoMaisNova}));
}
#endif

int main()
{
    int32 Ruins = 0;
    for (const FCaso& Caso : Casos)
    {
        std::printf("  %s\n", Caso.Nome);
        std::fflush(stdout); // se o caso cair, o nome dele já saiu
        const int32 Antes = Reprovadas;
        Disco.clear(); bDiscoCheio = false; bMundoAberto = false; bClasseSumiu = false;
        AbrirOJogo();
        Caso.Rodar();
        if (Reprovadas > Antes) { Ruins++; std::printf("FALHOU %s\n", Caso.Nome); }
    }
    std::printf("%d casos, %d com falha\n", int32(Casos.size()), Ruins);
    return Ruins ? 1 : 0;
}
