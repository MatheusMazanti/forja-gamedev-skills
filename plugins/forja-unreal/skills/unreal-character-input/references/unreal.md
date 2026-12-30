# O código do personagem com Enhanced Input

**Prova:** compila e a lógica foi testada; não rodou no editor (não executado aqui; confirme na sua versão). Escrito para a Unreal 5.9.

| Arquivo | Para quê |
|---|---|
| `scripts/criar_entrada.py` | cria ações e contextos em `/Game/Entrada` |
| `PuloSimulado.h` | a conta do pulo, testada com uma rede de mentira |
| `MovimentoEmRede` | o pulo dentro do `CharacterMovementComponent`, com *saved moves* |
| `PersonagemEmRede` | liga as ações ao movimento: andar, pular, agachar, correr e dash |
| `ControleDoJogador` | contextos, pausa e menu; um por jogador |
| `ModoDeJogo` | diz que personagem e que controle nascem, e quantos na tela |
| `TelaComFoco.h` e `ControleComCommonUI` | menu com *Common UI*. Só copie se o projeto usa o plugin |

O teste é [PuloEmRedeTestes.cpp](../demo/unreal/PuloEmRedeTestes.cpp), e aparece no *Session Frontend* como `Forja.PuloEmRede`.

## 1. O projeto

Em `Source/<SeuJogo>/<SeuJogo>.Build.cs` (não executado aqui):

```text
PublicDependencyModuleNames.AddRange(new string[] { "Core", "CoreUObject", "Engine", "InputCore", "EnhancedInput", "GameplayTags", "UMG", "Slate", "SlateCore" });
// Só com TelaComFoco.h, e com o plugin Common UI ligado no .uproject:
// PublicDependencyModuleNames.AddRange(new string[] { "CommonUI", "CommonInput" });
```

Em `Config/DefaultEngine.ini`, troque `SeuJogo` pelo nome do módulo. Assim o jogo abre com estas classes, sem escolher nada no editor:

```text
[/Script/EngineSettings.GameMapsSettings]
GlobalDefaultGameMode=/Script/SeuJogo.ModoDeJogo
```

Em `Config/DefaultInput.ini`, para o remapeamento funcionar:

```text
[/Script/EnhancedInput.EnhancedInputDeveloperSettings]
bEnableUserSettings=True
```

Em `Config/DefaultGame.ini`, para os assets de entrada irem no jogo empacotado, já que só o C++ aponta para eles:

```text
[/Script/UnrealEd.ProjectPackagingSettings]
+DirectoriesToAlwaysCook=(Path="/Game/Entrada")
```

O nível precisa de um *Player Start*, e o *GameMode Override* dos *World Settings* precisa estar vazio, porque ele vence o arquivo.

## 2. Os assets de entrada

Compile o projeto e rode [scripts/criar_entrada.py](../scripts/criar_entrada.py), com o plugin *Python Editor Script Plugin* ligado:

```bash
UnrealEditor-Cmd "C:/jogo/Jogo.uproject" -run=pythonscript -script="C:/caminho/criar_entrada.py"
```

Com o editor aberto, no console: `py "C:/caminho/criar_entrada.py"`. As duas formas estão na [página de Python do editor](https://dev.epicgames.com/documentation/en-us/unreal-engine/scripting-the-unreal-editor-using-python) (aberta em 30/12/2026). Com o Unreal MCP ligado, o agente pode mandar esse mesmo comando pela ferramenta de console do editor; `unreal-workflow` ensina a ligar.

A tabela no começo do script é a sua entrada: mude as ações e as teclas ali e rode de novo. `python3 criar_entrada.py --teste`, fora da Unreal, confere se WASD anda para o lado certo, se nenhuma tecla está repetida e se o menu responde com o jogo pausado.

**À mão,** se o Python não puder rodar: no *Content Browser*, *Add → Input → Input Action* e *Input Mapping Context*, com os nomes e os modificadores da tabela, na pasta `Content/Entrada`.

## 3. O pulo que o servidor também calcula

```cpp demo/unreal/PuloSimulado.h#simulado
#pragma once
#include "CoreMinimal.h"

/** O que o jogador pediu neste passo. São os quatro bits livres que viajam com o movimento. */
struct FPedidoDePulo
{
    static constexpr uint8 BitApertou = 0x10, BitSegurando = 0x20, BitCorrendo = 0x40, BitDash = 0x80; // FLAG_Custom_0 a FLAG_Custom_3 do FSavedMove_Character

    bool bApertou = false;   // desde o passo anterior: um toque mais curto que o quadro também conta
    bool bSegurando = false;
    bool bCorrendo = false;
    bool bDash = false;      // um toque, como bApertou

    uint8 Bits() const { return static_cast<uint8>((bApertou ? BitApertou : 0) | (bSegurando ? BitSegurando : 0) | (bCorrendo ? BitCorrendo : 0) | (bDash ? BitDash : 0)); }
    static FPedidoDePulo De(uint8 Bits) { FPedidoDePulo P; P.bApertou = (Bits & BitApertou) != 0; P.bSegurando = (Bits & BitSegurando) != 0; P.bCorrendo = (Bits & BitCorrendo) != 0; P.bDash = (Bits & BitDash) != 0; return P; }
};

/** O que um passo lembra do anterior. Vai inteiro para o movimento guardado. */
struct FEstadoDoPulo
{
    float TempoNoAr = 0.f, TempoBotao = 0.f;
    bool bPulou = false, bSubindo = false;
    float Dash = 0.f, Espera = 0.f; // s que faltam do dash, e até poder outro
    bool bNoDash = false;
    FVector Rumo = FVector::ZeroVector; // do dash
};

/** A conta de character-controller com os números separados do estado: a mesma função roda no cliente, no servidor e na repetição. */
struct FPuloSimulado
{
    float Altura = 220.f;       // cm
    float AteTopo = 0.36f;      // s
    float Queda = 0.28f;        // s
    float AlturaMinima = 70.f;  // cm, soltando o botão cedo
    float Borda = 0.10f;        // s
    float Memoria = 0.12f;      // s

    float VelocidadeDoPulo() const { return 2.f * Altura / AteTopo; }
    float GravidadeDe(double VelocidadeZ) const { const float T = VelocidadeZ > 0. ? AteTopo : Queda; return 2.f * Altura / (T * T); }
    float VelocidadeAoSoltar() const { return FMath::Sqrt(2.f * GravidadeDe(1.) * AlturaMinima); }

    /** Uma vez por passo, antes de mover. Muda a velocidade vertical e devolve true se pulou agora. */
    bool Passo(FEstadoDoPulo& E, const FPedidoDePulo& Pedido, bool bNoChao, bool bPodePular, float Dt, double& VelocidadeZ) const
    {
        if (bNoChao) { E.TempoNoAr = 0.f; E.bPulou = E.bSubindo = false; } else { E.TempoNoAr += Dt; }
        if (Pedido.bApertou) { E.TempoBotao = Memoria; }
        const bool bPula = bPodePular && !E.bPulou && E.TempoBotao > 0.f && E.TempoNoAr <= Borda;
        E.TempoBotao = bPula ? 0.f : FMath::Max(0.f, E.TempoBotao - Dt);
        if (bPula) { VelocidadeZ = VelocidadeDoPulo(); E.bPulou = E.bSubindo = true; }
        E.bSubindo = E.bSubindo && VelocidadeZ > 0.;
        if (E.bSubindo && !Pedido.bSegurando) { VelocidadeZ = FMath::Min(VelocidadeZ, VelocidadeAoSoltar()); }
        return bPula;
    }
};

/** O dash dita a velocidade a cada passo. Um empurrão (LaunchCharacter) seria comido pelo atrito no chão, e no ar iria até pousar. */
struct FDashSimulado
{
    float Distancia = 500.f; // cm, igual no chão e no ar
    float Duracao = 0.18f;   // s
    float Espera = 0.6f;     // s, do começo de um ao começo do outro

    /** Uma vez por passo, antes do pulo. Devolve a velocidade deste passo em cm/s. Vale só com E.bNoDash. */
    float Passo(FEstadoDoPulo& E, bool bPediu, float Dt) const
    {
        E.Espera = FMath::Max(0.f, E.Espera - Dt);
        if (bPediu && E.Espera <= 0.f) { E.Dash = Duracao; E.Espera = Espera; }
        const float Usa = FMath::Min(E.Dash, Dt);
        E.bNoDash = Usa > 0.f;
        E.Dash -= Usa;
        return Distancia / Duracao * Usa / Dt; // o último passo costuma ser só um pedaço: assim a distância não muda com os quadros
    }
};

/** Depois de uma correção, a engine refaz os passos ainda não confirmados. O primeiro devolve o estado; os outros seguem do que a repetição deu. */
struct FRepeticaoDoPulo
{
    void Comecar() { bPrimeiro = true; }
    void Preparar(FEstadoDoPulo& DoJogo, FEstadoDoPulo& Guardado) { if (bPrimeiro) { DoJogo = Guardado; bPrimeiro = false; } else { Guardado = DoJogo; } }

private:
    bool bPrimeiro = false;
};
```

```cpp demo/unreal/MovimentoEmRede.h#movimento
#pragma once
#include "CoreMinimal.h"
#include "GameFramework/CharacterMovementComponent.h"
#include "PuloSimulado.h"
#include "MovimentoEmRede.generated.h"

/** O pulo é decidido dentro do passo de movimento: o servidor refaz a mesma conta, com o mesmo pedido e o mesmo tempo. */
UCLASS()
class UMovimentoEmRede : public UCharacterMovementComponent
{
    GENERATED_BODY()
public:
    // Os números: iguais no cliente e no servidor.
    FPuloSimulado Pulo;
    FDashSimulado Dash;
    float Corrida = 1.6f; // vezes MaxWalkSpeed

    // Só estes são para o personagem chamar. Agachar já vem pronto na engine.
    void ApertarPulo() { Botao.bApertou = Botao.bSegurando = true; }
    void SoltarPulo() { Botao.bSegurando = false; }
    void Correr(bool bSim) { Botao.bCorrendo = bSim; }
    void PedirDash() { Botao.bDash = true; }

    virtual float GetGravityZ() const override { return Estado.bNoDash ? 0.f : -Pulo.GravidadeDe(Velocity.Z); }
    virtual float GetMaxSpeed() const override { return Super::GetMaxSpeed() * (Pedido.bCorrendo && !IsCrouching() ? Corrida : 1.f); }
    virtual void CalcVelocity(float DeltaTime, float Friction, bool bFluid, float BrakingDeceleration) override;
    virtual FNetworkPredictionData_Client* GetPredictionData_Client() const override;

protected:
    virtual void ControlledCharacterMove(const FVector& InputVector, float DeltaSeconds) override;
    virtual void UpdateCharacterStateBeforeMovement(float DeltaSeconds) override;
    virtual void UpdateFromCompressedFlags(uint8 Flags) override;
    virtual bool ClientUpdatePositionAfterServerUpdate() override;

private:
    friend class FMovimentoGuardado;
    FPedidoDePulo Botao;       // o que a mão está fazendo agora
    FPedidoDePulo Pedido;      // o do passo que está rodando: do botão, da rede ou da repetição
    FEstadoDoPulo Estado;
    FRepeticaoDoPulo Repeticao;
};
```

```cpp demo/unreal/MovimentoEmRede.cpp#movimento-corpo
#include "MovimentoEmRede.h"
#include "GameFramework/Character.h"

static_assert(FPedidoDePulo::BitApertou == FSavedMove_Character::FLAG_Custom_0 && FPedidoDePulo::BitDash == FSavedMove_Character::FLAG_Custom_3);

/** Um passo do cliente, guardado até o servidor responder. */
class FMovimentoGuardado : public FSavedMove_Character
{
    FPedidoDePulo Pedido;
    FEstadoDoPulo Antes; // o estado no começo do passo

    static UMovimentoEmRede* De(const ACharacter* C) { return C->GetCharacterMovement<UMovimentoEmRede>(); }

public:
    virtual void Clear() override
    {
        FSavedMove_Character::Clear();
        Pedido = FPedidoDePulo(); Antes = FEstadoDoPulo(); // o objeto é reaproveitado
    }

    virtual void SetMoveFor(ACharacter* C, float InDeltaTime, FVector const& NewAccel, FNetworkPredictionData_Client_Character& ClientData) override
    {
        FSavedMove_Character::SetMoveFor(C, InDeltaTime, NewAccel, ClientData);
        Pedido = De(C)->Pedido;
        Antes = De(C)->Estado;
    }

    virtual uint8 GetCompressedFlags() const override { return static_cast<uint8>(FSavedMove_Character::GetCompressedFlags() | Pedido.Bits()); }

    virtual bool CanCombineWith(const FSavedMovePtr& NewMove, ACharacter* InCharacter, float MaxDelta) const override
    {
        const FPedidoDePulo& Novo = static_cast<const FMovimentoGuardado*>(NewMove.Get())->Pedido;
        const bool bIguais = !Pedido.bApertou && !Pedido.bDash && Pedido.Bits() == Novo.Bits(); // toque nunca se junta
        return bIguais && FSavedMove_Character::CanCombineWith(NewMove, InCharacter, MaxDelta);
    }

    virtual void CombineWith(const FSavedMove_Character* OldMove, ACharacter* InCharacter, APlayerController* PC, const FVector& OldStartLocation) override
    {
        FSavedMove_Character::CombineWith(OldMove, InCharacter, PC, OldStartLocation);
        Antes = De(InCharacter)->Estado = static_cast<const FMovimentoGuardado*>(OldMove)->Antes; // o corpo voltou ao começo do passo velho, e o pulo volta junto
    }

    virtual void PrepMoveFor(ACharacter* C) override
    {
        FSavedMove_Character::PrepMoveFor(C);
        De(C)->Repeticao.Preparar(De(C)->Estado, Antes);
    }
};

class FPrevisaoDoCliente : public FNetworkPredictionData_Client_Character
{
public:
    explicit FPrevisaoDoCliente(const UCharacterMovementComponent& Movimento) : FNetworkPredictionData_Client_Character(Movimento) {}
    virtual FSavedMovePtr AllocateNewMove() override { return FSavedMovePtr(new FMovimentoGuardado()); }
};

FNetworkPredictionData_Client* UMovimentoEmRede::GetPredictionData_Client() const
{
    if (!ClientPredictionData) { const_cast<UMovimentoEmRede*>(this)->ClientPredictionData = new FPrevisaoDoCliente(*this); } // quem apaga é a classe mãe
    return ClientPredictionData;
}

// Só na máquina de quem joga. Vem depois da repetição, que mexe em Pedido: por isso o botão mora em outra variável.
void UMovimentoEmRede::ControlledCharacterMove(const FVector& InputVector, float DeltaSeconds)
{
    Pedido = Botao;
    Botao.bApertou = Botao.bDash = false;
    Super::ControlledCharacterMove(InputVector, DeltaSeconds);
}

// No servidor, e no cliente durante a repetição.
void UMovimentoEmRede::UpdateFromCompressedFlags(uint8 Flags)
{
    Super::UpdateFromCompressedFlags(Flags);
    Pedido = FPedidoDePulo::De(Flags);
}

bool UMovimentoEmRede::ClientUpdatePositionAfterServerUpdate()
{
    Repeticao.Comecar();
    return Super::ClientUpdatePositionAfterServerUpdate();
}

void UMovimentoEmRede::CalcVelocity(float DeltaTime, float Friction, bool bFluid, float BrakingDeceleration)
{
    if (!Estado.bNoDash) { Super::CalcVelocity(DeltaTime, Friction, bFluid, BrakingDeceleration); } // no dash, nem atrito nem freio
}

// Em todas as máquinas que simulam, uma vez por passo, antes de mover.
void UMovimentoEmRede::UpdateCharacterStateBeforeMovement(float DeltaSeconds)
{
    Super::UpdateCharacterStateBeforeMovement(DeltaSeconds);
    ACharacter* Dono = GetCharacterOwner();
    const bool bEstavaNoDash = Estado.bNoDash;
    const float VelocidadeDoDash = Dash.Passo(Estado, Pedido.bDash && !IsCrouching(), DeltaSeconds);
    if (Estado.bNoDash)
    {
        if (!bEstavaNoDash) { Estado.Rumo = GetCurrentAcceleration().GetSafeNormal2D(); } // para onde o jogador aponta
        if (Estado.Rumo.IsZero()) { Estado.Rumo = Dono->GetActorForwardVector(); }
        Velocity = Estado.Rumo * VelocidadeDoDash; // com Z em zero: no ar, ele não cai
    }
    else if (bEstavaNoDash) { Velocity = Velocity.GetClampedToMaxSize(GetMaxSpeed()); } // no ar não há atrito: sem isto, ele segue voando

    if (Pulo.Passo(Estado, Pedido, IsMovingOnGround(), CanAttemptJump() && !Estado.bNoDash, DeltaSeconds, Velocity.Z))
    {
        SetMovementMode(MOVE_Falling);
        if (!Dono->bClientUpdating) { Dono->OnJumped(); } // na repetição, o som e a poeira não tocam de novo
    }
    Pedido.bApertou = Pedido.bDash = false; // o servidor pode andar de novo sem pedido novo
}
```

O caminho de um aperto, na ordem em que acontece:

| Onde | O que roda |
|---|---|
| Cliente | `ApertarPulo` muda `Botao` |
| Cliente | `ControlledCharacterMove` copia para `Pedido`; `SetMoveFor` guarda pedido e estado; `UpdateCharacterStateBeforeMovement` decide; o corpo anda |
| Rede | `GetCompressedFlags` leva o pedido nos 4 bits livres |
| Servidor | `UpdateFromCompressedFlags` lê; `UpdateCharacterStateBeforeMovement` decide com o estado **dele** |
| Cliente, se foi corrigido | `PrepMoveFor` devolve o estado do primeiro passo pendente, e os passos rodam de novo |

**Para pôr outra coisa no movimento** (corrida com fôlego, pulo na parede): o que o jogador pede vira um bit em `FPedidoDePulo`, e o que o passo lembra vira campo em `FEstadoDoPulo`. Os quatro bits já têm dono: use o da corrida ou o do dash, se o seu jogo não os tem. Direção, número ou um quinto pedido precisam de um `FCharacterNetworkMoveData` próprio ([guia do movimento em rede](https://dev.epicgames.com/documentation/en-us/unreal-engine/understanding-networked-movement-in-the-character-movement-component-for-unreal-engine), aberto em 30/12/2026). A corrida de `character-controller`, que para em 0,08 s e vira em 0,08 s, entra assim: leve o `CalcVelocity` de lá e guarde `bVirando` no estado.

## 4. O personagem

```cpp demo/unreal/PersonagemEmRede.h#personagem
#pragma once
#include "CoreMinimal.h"
#include "GameFramework/Character.h"
#include "UObject/SoftObjectPath.h"
#include "PersonagemEmRede.generated.h"

class UInputAction;
class UMovimentoEmRede;
struct FInputActionValue;

UCLASS()
class APersonagemEmRede : public ACharacter
{
    GENERATED_BODY()
public:
    APersonagemEmRede(const FObjectInitializer& Inicializador);

protected:
    virtual void SetupPlayerInputComponent(UInputComponent* Entrada) override;

    // Os caminhos são os que criar_entrada.py usa. Um Blueprint filho pode trocar.
    UPROPERTY(EditDefaultsOnly, Category = "Controles") TSoftObjectPtr<UInputAction> Mover = TSoftObjectPtr<UInputAction>(FSoftObjectPath(TEXT("/Game/Entrada/IA_Mover.IA_Mover")));
    UPROPERTY(EditDefaultsOnly, Category = "Controles") TSoftObjectPtr<UInputAction> Pular = TSoftObjectPtr<UInputAction>(FSoftObjectPath(TEXT("/Game/Entrada/IA_Pular.IA_Pular")));
    UPROPERTY(EditDefaultsOnly, Category = "Controles") TSoftObjectPtr<UInputAction> Agachar = TSoftObjectPtr<UInputAction>(FSoftObjectPath(TEXT("/Game/Entrada/IA_Agachar.IA_Agachar")));
    UPROPERTY(EditDefaultsOnly, Category = "Controles") TSoftObjectPtr<UInputAction> Correr = TSoftObjectPtr<UInputAction>(FSoftObjectPath(TEXT("/Game/Entrada/IA_Correr.IA_Correr")));
    UPROPERTY(EditDefaultsOnly, Category = "Controles") TSoftObjectPtr<UInputAction> Dash = TSoftObjectPtr<UInputAction>(FSoftObjectPath(TEXT("/Game/Entrada/IA_Dash.IA_Dash")));

private:
    void AoMover(const FInputActionValue& Valor);
    void AoApertarPulo();
    void AoSoltarPulo();
    void AoAgachar();
    void AoLevantar();
    void AoCorrer();
    void AoPararDeCorrer();
    void AoPedirDash();

    UPROPERTY() TObjectPtr<UMovimentoEmRede> Movimento;
};
```

```cpp demo/unreal/PersonagemEmRede.cpp#personagem-corpo
#include "PersonagemEmRede.h"
#include "EnhancedInputComponent.h"
#include "InputAction.h"
#include "InputActionValue.h"
#include "MovimentoEmRede.h"

APersonagemEmRede::APersonagemEmRede(const FObjectInitializer& Inicializador)
    : Super(Inicializador.SetDefaultSubobjectClass<UMovimentoEmRede>(ACharacter::CharacterMovementComponentName))
{
    Movimento = Cast<UMovimentoEmRede>(GetCharacterMovement());
    Movimento->MaxWalkSpeed = 500.f;
    Movimento->MaxAcceleration = 5000.f;            // 500 cm/s em 0,10 s
    Movimento->BrakingDecelerationWalking = 6250.f; // para em 0,08 s
    Movimento->BrakingFrictionFactor = 0.f;         // sem isto o atrito se soma, e ele para em 0,05 s
    Movimento->AirControl = 0.8f;
    Movimento->MaxWalkSpeedCrouched = 250.f;
    Movimento->GetNavAgentPropertiesRef().bCanCrouch = true; // de fábrica vem desligado, e Crouch não faz nada
    Movimento->bOrientRotationToMovement = true;
    bUseControllerRotationYaw = false;
}

void APersonagemEmRede::SetupPlayerInputComponent(UInputComponent* Entrada)
{
    Super::SetupPlayerInputComponent(Entrada);
    if (UEnhancedInputComponent* Melhorada = Cast<UEnhancedInputComponent>(Entrada))
    {
        Melhorada->BindAction(Mover.LoadSynchronous(), ETriggerEvent::Triggered, this, &APersonagemEmRede::AoMover);
        Melhorada->BindAction(Pular.LoadSynchronous(), ETriggerEvent::Started, this, &APersonagemEmRede::AoApertarPulo);
        Melhorada->BindAction(Pular.LoadSynchronous(), ETriggerEvent::Completed, this, &APersonagemEmRede::AoSoltarPulo);
        Melhorada->BindAction(Agachar.LoadSynchronous(), ETriggerEvent::Started, this, &APersonagemEmRede::AoAgachar);
        Melhorada->BindAction(Agachar.LoadSynchronous(), ETriggerEvent::Completed, this, &APersonagemEmRede::AoLevantar);
        Melhorada->BindAction(Correr.LoadSynchronous(), ETriggerEvent::Started, this, &APersonagemEmRede::AoCorrer);
        Melhorada->BindAction(Correr.LoadSynchronous(), ETriggerEvent::Completed, this, &APersonagemEmRede::AoPararDeCorrer);
        Melhorada->BindAction(Dash.LoadSynchronous(), ETriggerEvent::Started, this, &APersonagemEmRede::AoPedirDash);
    }
}

void APersonagemEmRede::AoMover(const FInputActionValue& Valor)
{
    const FVector2D Eixo = Valor.Get<FVector2D>();
    const FRotator Olhar(0., GetControlRotation().Yaw, 0.); // só o giro: olhar para baixo não pode frear o passo
    AddMovementInput(Olhar.RotateVector(FVector::ForwardVector), static_cast<float>(Eixo.Y));
    AddMovementInput(Olhar.RotateVector(FVector::RightVector), static_cast<float>(Eixo.X));
}

void APersonagemEmRede::AoApertarPulo() { Movimento->ApertarPulo(); }
void APersonagemEmRede::AoSoltarPulo() { Movimento->SoltarPulo(); }
void APersonagemEmRede::AoAgachar() { Crouch(); } // a engine já leva este pedido ao servidor
void APersonagemEmRede::AoLevantar() { UnCrouch(); } // embaixo de um teto baixo, só levanta quando couber
void APersonagemEmRede::AoCorrer() { Movimento->Correr(true); }
void APersonagemEmRede::AoPararDeCorrer() { Movimento->Correr(false); }
void APersonagemEmRede::AoPedirDash() { Movimento->PedirDash(); }
```

Ele nasce sem malha. Crie três Blueprints filhos, em `Content/`:

| Blueprint | Filho de | Preencha |
|---|---|---|
| `BP_Personagem` | `PersonagemEmRede` | a malha e a câmera (`camera-systems`) |
| `BP_Controle` | `ControleDoJogador` | *Tela De Pausa*, da seção 5 |
| `BP_ModoDeJogo` | `ModoDeJogo` | *Default Pawn Class* com `BP_Personagem`, *Player Controller Class* com `BP_Controle` |

Depois troque a linha do `DefaultEngine.ini`. Sem isto, o jogo continua abrindo com as classes de C++, sem malha e sem menu:

```text
GlobalDefaultGameMode=/Game/BP_ModoDeJogo.BP_ModoDeJogo_C
```

O `_C` no fim é a classe que o Blueprint gera. Pelo editor, é *Project Settings → Maps & Modes → Default GameMode*.

### Agachar, correr e dash

- **Agachar já vem pronto na engine,** com rede. Só que *Can Crouch* nasce desligado, e sem ele `Crouch` não faz nada. **Em Blueprint:** no *Character Movement*, em *Nav Movement → Movement Capabilities*, ligue *Can Crouch*; no evento da ação, *Started* chama o nó *Crouch* e *Completed* chama *Un Crouch*. A altura é *Crouched Half Height*, e o Animation Blueprint lê *Is Crouched*. A câmera desce de uma vez: suavize a altura do *Spring Arm*.
- **Correr** é `GetMaxSpeed()` lendo um bit do pedido. **Em Blueprint,** com um jogador só, troque *Max Walk Speed* em *Started* e em *Completed*. Em rede, isso muda uma máquina e não a outra, e vira correção.
- **O dash com *Launch Character* mal sai do lugar no chão e voa longe no ar.** No chão, o personagem pousa no quadro seguinte e a engine o freia: com os números de fábrica, um empurrão de 2000 cm/s anda 1 m. No ar não há atrito nem freio, e o mesmo empurrão dá 13 m em um pulo de 0,64 s. Mais força só piora a diferença. O `FDashSimulado` dita a velocidade a cada passo: 500 cm em 0,18 s nos dois casos, a 30, 60 e 144 quadros.
- **Dash em Blueprint,** com um jogador só: guarde e zere *Ground Friction*, *Braking Deceleration Walking* e *Gravity Scale*; chame *Launch Character* com 2780 cm/s na direção do dash e os dois *Override* ligados; *Delay* de 0,18 s; devolva os três valores e ponha *Velocity* de volta na velocidade de andar.

Os números do empurrão vêm da conta de freio da engine, refeita no teste com os valores de fábrica; os caminhos em Blueprint são conhecimento da área. Na referência da 5.9 estão [Crouch](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/ACharacter) e [Can Crouch](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/FMovementProperties) (abertas em 30/12/2026).

## 5. O controle do jogador, a pausa e o foco

```cpp demo/unreal/ControleDoJogador.h#controle
#pragma once
#include "CoreMinimal.h"
#include "GameFramework/PlayerController.h"
#include "UObject/SoftObjectPath.h"
#include "ControleDoJogador.generated.h"

class UInputAction;
class UInputMappingContext;
class UUserWidget;

/** Um por jogador. Continua vivo quando o personagem morre: por isso os contextos e o menu moram aqui, e não no personagem. */
UCLASS()
class AControleDoJogador : public APlayerController
{
    GENERATED_BODY()
public:
    UFUNCTION(BlueprintCallable, Category = "Menu") virtual void AbrirMenu();
    UFUNCTION(BlueprintCallable, Category = "Menu") virtual void FecharMenu(); // o botão Continuar da tela chama esta

protected:
    virtual void SetupInputComponent() override;

    UPROPERTY(EditDefaultsOnly, Category = "Controles") TSoftObjectPtr<UInputMappingContext> NoJogo = TSoftObjectPtr<UInputMappingContext>(FSoftObjectPath(TEXT("/Game/Entrada/IMC_Jogo.IMC_Jogo")));
    UPROPERTY(EditDefaultsOnly, Category = "Controles") TSoftObjectPtr<UInputMappingContext> NoMenu = TSoftObjectPtr<UInputMappingContext>(FSoftObjectPath(TEXT("/Game/Entrada/IMC_Menu.IMC_Menu")));
    UPROPERTY(EditDefaultsOnly, Category = "Controles") TSoftObjectPtr<UInputAction> Pausar = TSoftObjectPtr<UInputAction>(FSoftObjectPath(TEXT("/Game/Entrada/IA_Pausar.IA_Pausar")));
    UPROPERTY(EditDefaultsOnly, Category = "Controles") TSoftObjectPtr<UInputAction> Voltar = TSoftObjectPtr<UInputAction>(FSoftObjectPath(TEXT("/Game/Entrada/IA_Voltar.IA_Voltar")));
    UPROPERTY(EditDefaultsOnly, Category = "Menu") TSubclassOf<UUserWidget> TelaDePausa; // um Widget Blueprint, com Is Focusable ligado e Desired Focus Widget no primeiro botão
    UPROPERTY() TObjectPtr<UUserWidget> Tela;

private:
    void Trocar(UInputMappingContext* Sai, UInputMappingContext* Entra);
};
```

```cpp demo/unreal/ControleDoJogador.cpp#controle-corpo
#include "ControleDoJogador.h"
#include "Blueprint/UserWidget.h"
#include "Engine/LocalPlayer.h"
#include "EnhancedInputComponent.h"
#include "EnhancedInputSubsystems.h"
#include "InputAction.h"
#include "InputMappingContext.h"
#include "UserSettings/EnhancedInputUserSettings.h"

void AControleDoJogador::SetupInputComponent()
{
    Super::SetupInputComponent();
    auto* Entradas = ULocalPlayer::GetSubsystem<UEnhancedInputLocalPlayerSubsystem>(GetLocalPlayer());
    if (!Entradas) { return; }
    // Registrar faz as teclas aparecerem na tela de controles. Precisa de Enable User Settings; sem ele, vem nulo.
    if (UEnhancedInputUserSettings* Ajustes = Entradas->GetUserSettings()) { Ajustes->RegisterInputMappingContext(NoJogo.LoadSynchronous()); }
    Entradas->AddMappingContext(NoJogo.LoadSynchronous(), 0);

    if (UEnhancedInputComponent* Melhorada = Cast<UEnhancedInputComponent>(InputComponent))
    {
        Melhorada->BindAction(Pausar.LoadSynchronous(), ETriggerEvent::Started, this, &AControleDoJogador::AbrirMenu);
        Melhorada->BindAction(Voltar.LoadSynchronous(), ETriggerEvent::Started, this, &AControleDoJogador::FecharMenu);
    }
}

void AControleDoJogador::Trocar(UInputMappingContext* Sai, UInputMappingContext* Entra)
{
    auto* Entradas = ULocalPlayer::GetSubsystem<UEnhancedInputLocalPlayerSubsystem>(GetLocalPlayer());
    if (!Entradas) { return; }
    FModifyContextOptions Opcoes;
    Opcoes.bIgnoreAllPressedKeysUntilRelease = true; // o Esc que abriu não fecha, e a tecla do menu não vira pulo
    Entradas->RemoveMappingContext(Sai, Opcoes);
    Entradas->AddMappingContext(Entra, 0, Opcoes);
}

void AControleDoJogador::AbrirMenu()
{
    if (Tela || !TelaDePausa) { return; }
    Trocar(NoJogo.LoadSynchronous(), NoMenu.LoadSynchronous());
    SetPause(true); // em rede, tire: o pedido vai ao servidor e pode parar a partida de todos
    Tela = CreateWidget<UUserWidget>(this, TelaDePausa);
    Tela->AddToPlayerScreen();
    SetInputMode(FInputModeGameAndUI()); // só interface (UIOnly) deixaria o Enhanced Input sem o botão de voltar
    SetShowMouseCursor(true);
    Tela->SetFocus(); // sem foco, o controle não anda no menu
}

void AControleDoJogador::FecharMenu()
{
    if (!Tela) { return; }
    Tela->RemoveFromParent();
    Tela = nullptr;
    SetInputMode(FInputModeGameOnly());
    SetShowMouseCursor(false);
    SetPause(false);
    Trocar(NoMenu.LoadSynchronous(), NoJogo.LoadSynchronous());
}
```

`TelaDePausa` é um *Widget Blueprint*. Nele, em *Class Defaults → Interaction*: *Is Focusable* ligado e *Desired Focus Widget* no botão Continuar. O botão chama `FecharMenu`. O campo se preenche no `BP_Controle`, da seção 4: vazio, o botão de pausa não faz nada.

### Com Common UI

Vale a pena com várias telas empilhadas, imagens de botão por controle e consoles. A tela que está em cima diz sozinha quem recebe a entrada:

```cpp demo/unreal/TelaComFoco.h#tela
#pragma once
#include "CoreMinimal.h"
#include "CommonActivatableWidget.h"
#include "TelaComFoco.generated.h"

/** Com Common UI: a tela ativa diz quem recebe a entrada e onde nasce o foco. Os Widget Blueprints do HUD e dos menus são filhos desta. */
UCLASS(Abstract)
class UTelaComFoco : public UCommonActivatableWidget
{
    GENERATED_BODY()
public:
    virtual TOptional<FUIInputConfig> GetDesiredInputConfig() const override
    {
        return bMenu ? FUIInputConfig(ECommonInputMode::Menu, EMouseCaptureMode::NoCapture) : FUIInputConfig(ECommonInputMode::Game, EMouseCaptureMode::CapturePermanently);
    }

protected:
    virtual UWidget* NativeGetDesiredFocusTarget() const override { return Primeiro; }

    UPROPERTY(EditDefaultsOnly, Category = "Entrada") bool bMenu = true; // desligue no HUD, que fica ativo o jogo todo
    UPROPERTY(meta = (BindWidgetOptional)) TObjectPtr<UWidget> Primeiro; // o botão com este nome recebe o foco
};
```

O controle troca de classe mãe: o `BP_Controle` passa a ser filho deste, e a tela de pausa, filha de `TelaComFoco`.

```cpp demo/unreal/ControleComCommonUI.h#controle-common
#pragma once
#include "CoreMinimal.h"
#include "ControleDoJogador.h"
#include "ControleComCommonUI.generated.h"

/** Com Common UI, quem troca a entrada é a tela ativa: aqui só se abre, se pausa e se limpa. TelaDePausa precisa ser filha de TelaComFoco. */
UCLASS()
class AControleComCommonUI : public AControleDoJogador
{
    GENERATED_BODY()
public:
    virtual void AbrirMenu() override;
    virtual void FecharMenu() override;

private:
    void AoDesativarTela();
};
```

```cpp demo/unreal/ControleComCommonUI.cpp#controle-common-corpo
#include "ControleComCommonUI.h"
#include "TelaComFoco.h"

void AControleComCommonUI::AbrirMenu()
{
    if (Tela || !TelaDePausa) { return; }
    UTelaComFoco* Nova = CreateWidget<UTelaComFoco>(this, TelaDePausa);
    if (!Nova) { return; } // TelaDePausa não é filha de TelaComFoco
    Tela = Nova;
    Nova->OnDeactivated().AddUObject(this, &AControleComCommonUI::AoDesativarTela);
    SetPause(true);
    Nova->AddToPlayerScreen();
    Nova->ActivateWidget();
}

void AControleComCommonUI::FecharMenu()
{
    if (UTelaComFoco* Aberta = Cast<UTelaComFoco>(Tela)) { Aberta->DeactivateWidget(); }
}

// Pelo botão Continuar ou pelo de voltar, que o Common UI trata sozinho: os dois acabam aqui.
void AControleComCommonUI::AoDesativarTela()
{
    UUserWidget* Fechada = Tela;
    Tela = nullptr;
    SetPause(false);
    if (Fechada) { Fechada->RemoveFromParent(); }
}
```

- *Project Settings → Engine → General Settings → Game Viewport Client Class*: `CommonGameViewportClient`. Sem isso, nada chega às telas.
- **O botão de voltar é seu para configurar.** No modo `Menu` a entrada vai só para a interface: `IA_Voltar` não dispara. Crie uma *Data Table* de linhas `CommonInputActionDataBase` com confirmar e voltar (Esc e o botão B); um Blueprint filho de `CommonUIInputData` com essas linhas em *Default Click Action* e *Default Back Action*; e escolha-o em *Project Settings → Game → Common Input Settings → Input Data*.
- Na tela de pausa, ligue *Is Back Handler*, em *Class Defaults*. De fábrica, nenhuma tela trata o voltar. Ligado, ela se desativa sozinha, e `AoDesativarTela` tira a pausa.
- Mantenha uma camada de HUD sempre ativa, com `bMenu` desligado. Quando a última tela fecha, o *Common UI* fica com a configuração dela: sem a camada de baixo, o jogo termina em modo de menu, sem controle.
- **Não misture** com `SetInputMode` nem `SetShowMouseCursor`: os dois brigam com a tela ativa.
- As telas podem usar *Input Actions* do Enhanced Input no lugar da *Data Table* de confirmar e voltar. A [página do assunto](https://dev.epicgames.com/documentation/en-us/unreal-engine/using-commonui-with-enhnaced-input-in-unreal-engine) ainda diz Experimental, e as [notas da 5.9](https://dev.epicgames.com/documentation/en-us/unreal-engine/unreal-engine-5-9-release-notes) dizem Beta (abertas em 30/12/2026). A *Data Table* é o caminho estável.

Os passos são do [guia rápido](https://dev.epicgames.com/documentation/en-us/unreal-engine/common-ui-quickstart-guide-for-unreal-engine), e o que a tela faz ao receber o voltar, da [referência](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Plugins/CommonUI/UCommonActivatableWidget) (abertos em 30/12/2026). O nome *Is Back Handler* é conhecimento da área.

## 6. Dois jogadores na mesma tela

```cpp demo/unreal/ModoDeJogo.h#modo
#pragma once
#include "CoreMinimal.h"
#include "GameFramework/GameModeBase.h"
#include "ModoDeJogo.generated.h"

UCLASS()
class AModoDeJogo : public AGameModeBase
{
    GENERATED_BODY()
public:
    AModoDeJogo();

protected:
    virtual void BeginPlay() override;

    UPROPERTY(EditDefaultsOnly, Category = "Jogadores") int32 JogadoresNaTela = 1; // 2 divide a tela
};
```

```cpp demo/unreal/ModoDeJogo.cpp#modo-corpo
#include "ModoDeJogo.h"
#include "ControleDoJogador.h"
#include "Engine/GameInstance.h"
#include "Kismet/GameplayStatics.h"
#include "PersonagemEmRede.h"

AModoDeJogo::AModoDeJogo()
{
    DefaultPawnClass = APersonagemEmRede::StaticClass();
    PlayerControllerClass = AControleDoJogador::StaticClass();
}

void AModoDeJogo::BeginPlay()
{
    Super::BeginPlay();
    // O jogador local sobrevive à troca de fase: conte os que já existem, senão cada fase cria mais um. Servidor dedicado não tem nenhum.
    for (int32 i = FMath::Max(1, GetGameInstance()->GetNumLocalPlayers()); i < JogadoresNaTela; i++) { UGameplayStatics::CreatePlayer(this); }
}
```

Ponha `JogadoresNaTela` em 2. Cada um ganha `APlayerController`, personagem, contextos e arquivo de teclas próprios, sem mais código. Em *Project Settings → Maps & Modes → Local Multiplayer*:

- *Use Splitscreen* divide a tela, e *Two Player Splitscreen Layout* escolhe em pé ou deitado. Com a câmera de todos em uma imagem só (jogo de luta, plataforma cooperativo), desligue.
- *Skip Assigning Gamepad to Player 1*: ligado, o teclado é do primeiro, e o primeiro controle vai para o segundo.

Menu de um jogador: `AddToPlayerScreen`, e não `AddToViewport`, que cobre os dois. Para o segundo entrar no meio, chame `UGameplayStatics::CreatePlayer(this)` quando quiser, e `RemovePlayer` para sair. Dois jogadores locais e rede ao mesmo tempo é outro caso: teste cedo.

## Conferir no editor

- Console: `showdebug enhancedinput` lista os contextos e o valor de cada ação.
- *Play* com 2 jogadores, *Net Mode* em *Play As Client* e *Network Emulation* ligada, com 100 ms. No console do cliente, `p.NetShowCorrections 1`: vermelho é onde o cliente estava, e verde, onde o servidor o pôs. Pule 20 vezes logo depois de sair da borda: nenhuma marca.
- `p.NetForceClientServerMoveLossPercent 0.05` perde 5% dos passos: surgem correções, e nenhum pulo some ou dobra.
- `p.NetForceClientAdjustmentPercent 0.05` corrige à força 5% dos passos: o pulo continua inteiro, sem som repetido. É esse que prova a repetição.
- Abra o menu segurando W: o personagem para. Feche: ele só anda quando W for apertado de novo. No editor, Esc encerra o *Play*: use o Start do controle, ou *Standalone Game*.
- Só com o controle: abra o menu, mude de botão e volte pelo botão B. O jogo anda de novo, e o menu abre outra vez.
- Com dois jogadores, troque de fase (`open NomeDaFase`, no console): continuam duas telas.
- Dash no chão e no ar, com `p.NetShowCorrections 1`: a mesma distância, e nenhuma marca.

## Só na Unreal

- **Funciona em *Play As Listen Server* e falha no cliente.** Quem hospeda é servidor e jogador, e não há correção para ele. Teste como cliente.
- **Mudar `Velocity`, `MaxWalkSpeed` ou a posição fora do passo de movimento,** só no cliente, é correção na certa. `LaunchCharacter` chamado pelo cliente é o caso mais comum.
- **`UpdateFromCompressedFlags` escreve por cima do botão.** Ele roda também no cliente, na repetição. Quem guarda o aperto na mesma variável perde os toques que caem no quadro de uma correção.
- **Esquecer `CombineWith`:** a engine junta passos parecidos, devolve o corpo ao começo do passo velho e anda tudo de novo. Estado que não volta junto conta o tempo duas vezes. O `p.NetEnableMoveCombining 0` some com o sintoma, e serve só para achar a causa.
- **Python: `map_key` devolve uma cópia.** O modificador posto nela não chega ao asset, e W anda para o lado. O script monta a lista inteira e grava de uma vez.
- **O jogador local sobrevive à troca de fase,** e o *Game Mode* não. Quem chama `CreatePlayer` em todo `BeginPlay`, sem contar os que já existem, ganha uma tela a mais por fase.
- **`BeginPlay` do personagem é cedo para mexer na entrada** em cliente de rede: o controle ainda não chegou. `SetupInputComponent`, no controle, e `SetupPlayerInputComponent`, no personagem, só rodam na máquina certa e na hora certa.
- **Dois `IMC` com o mesmo Esc ativos** abrem e fecham o menu no mesmo aperto. `Trocar` deixa um só, e ignora as teclas que já estavam apertadas.

O que cada função do movimento faz foi conferido na referência da 5.9: [Character Movement Component](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/UCharacterMovementComponent), [saved move](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/FSavedMove_Character) e [comandos de console](https://dev.epicgames.com/documentation/en-us/unreal-engine/unreal-engine-console-variables-reference), abertos em 30/12/2026. A ordem exata dentro de `TickComponent` e o que acontece ao juntar passos são conhecimento da área: a referência não os descreve.
