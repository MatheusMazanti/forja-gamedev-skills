# Input handling na Unreal

**Prova:** compila e a lógica foi testada; não rodou no editor (não executado aqui; confirme na sua versão). Escrito para a Unreal 5.9, com o Enhanced Input.

O Enhanced Input já vem ligado e faz metade da lista da skill: ações, contextos, zona morta e remapeamento salvo por jogador. Aqui está o que falta. **Projeto sem nenhum asset de entrada?** Comece por `unreal-character-input`, que cria ações e contextos e explica gatilhos, prioridade e menu.

Copie os arquivos para `Source/<SeuJogo>/`. No `<SeuJogo>.Build.cs`: `Core`, `CoreUObject`, `Engine`, `InputCore`, `EnhancedInput`, `GameplayTags`, `Slate` e `SlateCore`. O teste, [EntradaTestes.cpp](../demo/unreal/EntradaTestes.cpp), aparece no *Session Frontend* como `Forja.Entrada`.

## Zona morta

Na linha do analógico, dentro do *Input Mapping Context*, acrescente o modificador *Dead Zone*: tipo *Radial* (na lista, *Smoothed Radial*), *Lower Threshold* em 0,2 e *Upper Threshold* em 1. Ele corta pelo tamanho do vetor e reescala, como a conta da skill: 0,12 dá zero e 0,6 dá 0,5. Sem o modificador, o analógico chega cru.

## Botão guardado

```cpp demo/unreal/BotaoGuardado.h#botao
#pragma once
#include "CoreMinimal.h"

/** Lembra de um aperto por um tempo curto e o entrega uma vez. Serve também para a tolerância de borda: marque a cada quadro no chão, com Guardar em 0,10. */
struct FBotaoGuardado
{
    float Guardar = 0.12f; // s

    /** Agora: GetWorld()->GetTimeSeconds(). Para no menu de pausa, e o aperto não envelhece. */
    void Marcar(double Agora) { Quando = Agora; }
    bool Valendo(double Agora) const { return Agora - Quando <= Guardar; }
    void Esquecer() { Quando = -1.e9; }

    /** Pergunte só quando a ação puder acontecer: responder "sim" gasta o aperto, e um toque vale uma ação. */
    bool Consumir(double Agora)
    {
        const bool bSim = Valendo(Agora);
        if (bSim) { Esquecer(); }
        return bSim;
    }

private:
    double Quando = -1.e9;
};
```

No personagem, marque no evento e gaste no `Tick`:

```text
AoApertarAtaque():  Ataque.Marcar(GetWorld()->GetTimeSeconds());            // ligado em ETriggerEvent::Started
Tick():             if (PodeAtacar() && Ataque.Consumir(GetWorld()->GetTimeSeconds())) { Atacar(); }
```

Com o personagem de `character-controller` ou de `unreal-character-input`, o pulo já guarda o botão. Não guarde duas vezes.

## Remapear, salvar e restaurar

A engine guarda, aplica e salva. Falta recusar conflito e trocar só o aparelho mexido.

1. *Project Settings → Engine → Enhanced Input*: ligue *Enable User Settings*. Sem isto, `GetUserSettings()` devolve nulo.
2. Cada linha da tela precisa de um nome: na *Input Action*, em *Player Mappable Key Settings*, preencha *Name* e *Display Name*. Em uma ação de quatro direções, faça isso em cada tecla do *Input Mapping Context*, com *Setting Behavior* em *Override Settings*.
3. Ao entrar no jogo, registre o contexto: `GetUserSettings()->RegisterInputMappingContext(Contexto)`. É o registro que traz de volta as trocas salvas.

```cpp demo/unreal/TrocaDeTecla.h#troca
#pragma once
#include "CoreMinimal.h"

/** Uma tecla da tela de controles. Vaga: o Slot da engine; cada linha tem uma para o teclado e uma para o controle. */
struct FTeclaUsada
{
    FName Linha, Tecla;
    bool bControle = false;
    int32 Vaga = 0;
};

struct FTrocaDeTecla
{
    FName Conflito;  // vazio: pode trocar. Senão, a linha que já usa a tecla
    int32 Vaga = 0;  // onde gravar

    /** A tecla nova entra no lugar da antiga do mesmo aparelho. A do outro aparelho não é tocada. */
    static FTrocaDeTecla Decidir(FName Linha, FName Nova, bool bControle, const TArray<FTeclaUsada>& Mapa)
    {
        FTrocaDeTecla R;
        bool bAchou = false;
        TArray<int32> Ocupadas;
        for (const FTeclaUsada& T : Mapa)
        {
            if (T.Linha == Linha)
            {
                Ocupadas.Add(T.Vaga);
                if (T.bControle == bControle && !bAchou) { R.Vaga = T.Vaga; bAchou = true; }
            }
            else if (T.Tecla == Nova) { R.Conflito = T.Linha; }
        }
        while (!bAchou && Ocupadas.Contains(R.Vaga)) { R.Vaga++; } // linha que ainda não tinha tecla neste aparelho
        return R;
    }
};
```

```cpp demo/unreal/RemapeadorDeTeclas.h#remapeador
#pragma once
#include "CoreMinimal.h"
#include "InputCoreTypes.h"
#include "Subsystems/LocalPlayerSubsystem.h"
#include "RemapeadorDeTeclas.generated.h"

class UEnhancedInputUserSettings;

/** Um por jogador local, criado pela engine. Em Blueprint: Get Remapeador De Teclas. As linhas são os nomes dados em Player Mappable Key Settings. */
UCLASS()
class URemapeadorDeTeclas : public ULocalPlayerSubsystem
{
    GENERATED_BODY()
public:
    /** Ligue no On Key Selected do widget Input Key Selector. Devolve true se trocou. Senão, JaUsadaEm diz a linha que tem a tecla; vazio, a troca falhou, e o log diz por quê. */
    UFUNCTION(BlueprintCallable, Category = "Controles") bool Trocar(FName Linha, FKey Nova, FName& JaUsadaEm);
    UFUNCTION(BlueprintCallable, Category = "Controles") void Restaurar();
    UFUNCTION(BlueprintPure, Category = "Controles") FKey TeclaDe(FName Linha, bool bControle) const;

private:
    UEnhancedInputUserSettings* Ajustes() const;
};
```

```cpp demo/unreal/RemapeadorDeTeclas.cpp#remapeador-corpo
#include "RemapeadorDeTeclas.h"
#include "Engine/LocalPlayer.h"
#include "EnhancedInputSubsystems.h"
#include "TrocaDeTecla.h"
#include "UserSettings/EnhancedInputUserSettings.h"

UEnhancedInputUserSettings* URemapeadorDeTeclas::Ajustes() const
{
    const auto* Entradas = ULocalPlayer::GetSubsystem<UEnhancedInputLocalPlayerSubsystem>(GetLocalPlayer());
    return Entradas ? Entradas->GetUserSettings() : nullptr; // nulo: falta Enable User Settings
}

bool URemapeadorDeTeclas::Trocar(FName Linha, FKey Nova, FName& JaUsadaEm)
{
    JaUsadaEm = NAME_None;
    UEnhancedInputUserSettings* A = Ajustes();
    if (!A) { UE_LOG(LogTemp, Error, TEXT("Trocar: ligue Enable User Settings em Project Settings, Enhanced Input")); }
    if (!A || !Nova.IsValid()) { return false; }
    // A pausa não se remapeia: sem ela, o jogador fica sem menu.
    TArray<FTeclaUsada> Mapa = {{FName(TEXT("Pausar")), EKeys::Escape.GetFName(), false, 0}, {FName(TEXT("Pausar")), EKeys::Gamepad_Special_Right.GetFName(), true, 1}};
    for (const auto& Par : A->GetActiveKeyProfile()->GetPlayerMappingRows())
    {
        for (const FPlayerKeyMapping& M : Par.Value.Mappings)
        {
            Mapa.Add({Par.Key, M.GetCurrentKey().GetFName(), M.GetCurrentKey().IsGamepadKey(), static_cast<int32>(M.GetSlot())});
        }
    }
    const FTrocaDeTecla Troca = FTrocaDeTecla::Decidir(Linha, Nova.GetFName(), Nova.IsGamepadKey(), Mapa);
    JaUsadaEm = Troca.Conflito;
    if (!JaUsadaEm.IsNone()) { return false; }

    FMapPlayerKeyArgs Pedido;
    Pedido.MappingName = Linha;
    Pedido.Slot = static_cast<EPlayerMappableKeySlot>(Troca.Vaga);
    Pedido.NewKey = Nova;
    FGameplayTagContainer Falha;
    A->MapPlayerKey(Pedido, Falha);
    if (!Falha.IsEmpty()) { UE_LOG(LogTemp, Error, TEXT("Trocar %s: a engine recusou, %s"), *Linha.ToString(), *Falha.ToString()); return false; } // nome de linha errado, por exemplo
    A->ApplySettings();
    A->AsyncSaveSettings(); // sem isto, a troca some ao fechar o jogo
    return true;
}

void URemapeadorDeTeclas::Restaurar()
{
    if (UEnhancedInputUserSettings* A = Ajustes()) { A->GetActiveKeyProfile()->ResetToDefault(); A->ApplySettings(); A->AsyncSaveSettings(); }
}

FKey URemapeadorDeTeclas::TeclaDe(FName Linha, bool bControle) const
{
    if (const UEnhancedInputUserSettings* A = Ajustes())
    {
        for (const auto& Par : A->GetActiveKeyProfile()->GetPlayerMappingRows())
        {
            if (Par.Key != Linha) { continue; }
            for (const FPlayerKeyMapping& M : Par.Value.Mappings) { if (M.GetCurrentKey().IsGamepadKey() == bControle) { return M.GetCurrentKey(); } }
        }
    }
    return FKey();
}
```

Na tela de controles, cada linha é um widget *Input Key Selector*, que espera a tecla sozinho:

- *Allow Modifier Keys* desligado, *Allow Gamepad Keys* ligado, *Escape Keys* com *Escape* e *Gamepad Special Right*, que desistem da troca.
- Em *On Key Selected*: chame `Trocar` com o nome da linha e o campo *Key* de *Selected Key*. Se voltar falso, devolva ao widget a tecla de `TeclaDe`: com nome em *Ja Usada Em*, mostre "Já usado em: ..."; sem nome, a troca falhou, e o motivo está no log.
- A tecla da tela vem de `TeclaDe(Linha, bControle)`, com *Get Key Display Name* no teclado, que segue o idioma, e a sua imagem no controle.
- *Restaurar padrão*: `Restaurar()`.

O arquivo é um por jogador, na pasta de saves, ao lado dos outros. Mudar o *Name* de uma linha depois de publicar perde a troca de quem já remapeou.

## Aparelho em uso, ícones e pausa automática

```cpp demo/unreal/FamiliaDeBotoes.h#familia
#pragma once
#include "CoreMinimal.h"

/** Que desenho de botão mostrar. O nome vira o começo do nome da imagem: "ps_", "xbox_". */
struct FFamiliaDeBotoes
{
    /** Aparelho: FHardwareDeviceIdentifier::HardwareDeviceIdentifier. */
    static FName De(const FString& Aparelho, bool bControle, bool bToque)
    {
        if (bToque) { return FName(TEXT("toque")); }
        if (!bControle) { return FName(TEXT("teclado")); }
        if (Aparelho.Contains(TEXT("Dual"))) { return FName(TEXT("ps")); } // DualSense, DualShock4
        if (Aparelho.Contains(TEXT("Switch")) || Aparelho.Contains(TEXT("JoyCon"))) { return FName(TEXT("nintendo")); }
        return FName(TEXT("xbox")); // o desenho de quem não se conhece
    }
};
```

```cpp demo/unreal/AparelhoDoJogador.h#aparelho
#pragma once
#include "CoreMinimal.h"
#include "GenericPlatform/GenericPlatformInputDeviceMapper.h"
#include "Subsystems/LocalPlayerSubsystem.h"
#include "AparelhoDoJogador.generated.h"

DECLARE_DYNAMIC_MULTICAST_DELEGATE(FAparelhoMudou);

/** Um por jogador local, criado pela engine. Diz que botões desenhar e avisa quando é hora de pausar sozinho. */
UCLASS()
class UAparelhoDoJogador : public ULocalPlayerSubsystem
{
    GENERATED_BODY()
public:
    virtual void Initialize(FSubsystemCollectionBase& Colecao) override;
    virtual void Deinitialize() override;

    UPROPERTY(BlueprintAssignable, Category = "Aparelho") FAparelhoMudou AoMudar;  // refaça os rótulos com Familia
    UPROPERTY(BlueprintAssignable, Category = "Aparelho") FAparelhoMudou AoSumir;  // abra o menu: o controle em uso caiu, ou o jogo perdeu o foco
    UPROPERTY(BlueprintReadOnly, Category = "Aparelho") FName Familia;             // teclado, xbox, ps, nintendo ou toque

private:
    UFUNCTION() void AoTrocar(const FPlatformUserId Quem, const FInputDeviceId Qual);
    void AoLigarOuDesligar(EInputDeviceConnectionState Estado, FPlatformUserId Quem, FInputDeviceId Qual);
    void AoMudarOFoco(const bool bAtivo);
};
```

```cpp demo/unreal/AparelhoDoJogador.cpp#aparelho-corpo
#include "AparelhoDoJogador.h"
#include "Engine/LocalPlayer.h"
#include "FamiliaDeBotoes.h"
#include "Framework/Application/SlateApplication.h"
#include "GameFramework/InputDeviceSubsystem.h"

void UAparelhoDoJogador::Initialize(FSubsystemCollectionBase& Colecao)
{
    Super::Initialize(Colecao);
    Familia = FName(TEXT("teclado"));
    if (UInputDeviceSubsystem* Aparelhos = UInputDeviceSubsystem::Get()) { Aparelhos->OnInputHardwareDeviceChanged.AddDynamic(this, &UAparelhoDoJogador::AoTrocar); }
    IPlatformInputDeviceMapper::Get().GetOnInputDeviceConnectionChange().AddUObject(this, &UAparelhoDoJogador::AoLigarOuDesligar);
    if (FSlateApplication::IsInitialized()) { FSlateApplication::Get().OnApplicationActivationStateChanged().AddUObject(this, &UAparelhoDoJogador::AoMudarOFoco); }
}

void UAparelhoDoJogador::Deinitialize()
{
    if (UInputDeviceSubsystem* Aparelhos = UInputDeviceSubsystem::Get()) { Aparelhos->OnInputHardwareDeviceChanged.RemoveDynamic(this, &UAparelhoDoJogador::AoTrocar); }
    IPlatformInputDeviceMapper::Get().GetOnInputDeviceConnectionChange().RemoveAll(this);
    if (FSlateApplication::IsInitialized()) { FSlateApplication::Get().OnApplicationActivationStateChanged().RemoveAll(this); }
    Super::Deinitialize();
}

void UAparelhoDoJogador::AoTrocar(const FPlatformUserId Quem, const FInputDeviceId Qual)
{
    if (Quem != GetLocalPlayer()->GetPlatformUserId()) { return; } // o outro jogador da mesma tela
    const FHardwareDeviceIdentifier Id = UInputDeviceSubsystem::Get()->GetMostRecentlyUsedHardwareDevice(Quem);
    const FName Nova = FFamiliaDeBotoes::De(Id.HardwareDeviceIdentifier.ToString(), Id.PrimaryDeviceType == EHardwareDevicePrimaryType::Gamepad, Id.PrimaryDeviceType == EHardwareDevicePrimaryType::Touch);
    if (Nova == Familia) { return; }
    Familia = Nova;
    AoMudar.Broadcast();
}

void UAparelhoDoJogador::AoLigarOuDesligar(EInputDeviceConnectionState Estado, FPlatformUserId Quem, FInputDeviceId Qual)
{
    if (Estado != EInputDeviceConnectionState::Disconnected || Quem != GetLocalPlayer()->GetPlatformUserId()) { return; }
    const UInputDeviceSubsystem* Aparelhos = UInputDeviceSubsystem::Get();
    const bool bUsandoControle = Aparelhos->GetMostRecentlyUsedHardwareDevice(Quem).PrimaryDeviceType == EHardwareDevicePrimaryType::Gamepad;
    // Só o que está em uso: o segundo controle, guardado na gaveta, não pausa o jogo de ninguém.
    if (bUsandoControle && Aparelhos->GetMostRecentlyUsedInputDeviceId(Quem, EHardwareDevicePrimaryType::Gamepad) == Qual) { AoSumir.Broadcast(); }
}

void UAparelhoDoJogador::AoMudarOFoco(const bool bAtivo) { if (!bAtivo) { AoSumir.Broadcast(); } }
```

Os dois subsistemas nascem sozinhos com cada jogador local. Em Blueprint, procure o nome deles no menu de nós; em C++, `GetLocalPlayer()->GetSubsystem<UAparelhoDoJogador>()`. Ligue `AoMudar` nos rótulos e `AoSumir` na função que abre o menu de pausa.

Com *Common UI* no projeto, use o que ele traz (`UCommonInputSubsystem`, *Controller Data* com as imagens) no lugar de `Familia`. `AoSumir` continua valendo.

## Toque

A engine desenha o analógico e os botões na tela, e eles **chegam como controle**: as ações não mudam.

1. *Project Settings → Engine → Input → Mobile → Default Touch Interface*: vem com um asset de dois analógicos. Duplique-o da pasta `Engine/MobileResources/HUD` para o seu projeto e troque ali.
2. Em *Controls*, cada item é um controle. *Main Input Key* e *Alt Input Key* dizem que tecla ele imita: *Gamepad Left Thumbstick X-Axis* e *Y-Axis* no analógico; no botão de pular, *Gamepad Face Button Bottom*, com *Treat as Button* ligado.
3. *Interaction Size* maior que *Visual Size*: é a área que o dedo acerta. Valor até 1 é fração da tela; acima, é absoluto. O mínimo da skill, 48 px de tela comum, são uns 10% da altura em paisagem.
4. *Prevent Recenter* desligado: o analógico nasce onde o dedo encosta.
5. Quando a pessoa liga um controle de verdade, esconda: `SetVirtualJoystickVisibility(false)` no `APlayerController`, a partir de `AoMudar`. Teste em um celular antes: como o analógico da tela imita um controle, ele mesmo pode ser contado como um.

Botão próprio, em UMG, também serve: em *On Pressed*, chame *Inject Input for Action* com a `IA_Pular`, no *Enhanced Input Local Player Subsystem*.

## Dois jogadores na mesma tela

Cada `ULocalPlayer` tem o seu subsistema de entrada, os seus contextos e o seu arquivo de teclas. O código acima já separa por jogador. Criar o segundo e escolher de quem é cada controle está em `unreal-character-input`.

## Conferir no editor

- Console: `showdebug enhancedinput` lista ações, contextos e valores ao vivo. Ação que não aparece ali não tem contexto adicionado.
- `Input.+key Gamepad_Left2D X=0.12 Y=0` e depois `X=0.6`: a ação mostra 0 e 0,5. `Input.-key Gamepad_Left2D` solta. O comando é da [página do Enhanced Input](https://dev.epicgames.com/documentation/en-us/unreal-engine/enhanced-input-in-unreal-engine) (aberta em 30/12/2026).
- Toque pulo 20 vezes, o mais rápido que der, com `t.MaxFPS 30` e depois `t.MaxFPS 144`: 20 pulos nas duas.
- Remapeie uma tecla, feche e abra o jogo: continua trocada, e o botão do controle ainda funciona.
- Tire o controle da tomada no meio do jogo: o menu abre. Alt+Tab também.

## Só na Unreal

- **`Triggered` dispara a cada quadro** enquanto a tecla está apertada, se a ação não tem gatilho. Para um aperto, ligue em `Started`; para soltar, `Completed`. `Canceled` só acontece com gatilho de tempo, como *Hold*.
- **Uma tecla, duas ações no mesmo contexto:** as duas disparam. Em contextos diferentes, vence o de maior prioridade, se *Consume Lower Priority Enhanced Input Mappings* estiver ligado na ação.
- **O menu de pausa não responde.** Com o jogo pausado, só dispara a ação com *Trigger When Paused* ligado.
- **`MapPlayerKey` sem `ApplySettings`** guarda a troca e não a usa; sem `AsyncSaveSettings`, ela some ao fechar.
- **Duas linhas com o mesmo *Name*** viram uma só na tela de controles.
- **`GetActiveKeyProfile`** é o nome da 5.9. Em versão mais antiga, procure `GetCurrentKeyProfile`.
- **Bater na mesa e mexer o mouse** pode contar como troca de aparelho e fazer os ícones piscarem. Se acontecer no seu projeto, só aceite a volta para `teclado` depois de uma tecla ou clique.
- **`BindKey` e as *Action Mappings* antigas** não passam pelo remapeamento.

Classes, funções e opções foram conferidas na referência da 5.9, aberta em 30/12/2026: [User Settings](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Plugins/EnhancedInput/UEnhancedInputUserSettings), [Input Device Subsystem](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/UInputDeviceSubsystem), [Touch Interface](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/UTouchInterface) e [ajustes de entrada do projeto](https://dev.epicgames.com/documentation/en-us/unreal-engine/input-settings-in-the-unreal-engine-project-settings). Os nomes de aparelho em `FFamiliaDeBotoes` e a pasta do asset de toque são conhecimento da área.
