// trecho: impacto-corpo
#include "ImpactoNoMundo.h"
#include "AlvoDeImpacto.h"
#include "Camera/PlayerCameraManager.h"
#include "CoreGlobals.h"
#include "Engine/World.h"
#include "GameFramework/PlayerController.h"
#include "Kismet/GameplayStatics.h"
#include "TremorDaCamera.h"

void UImpactoNoMundo::Bater(int32 Nivel, AActor* Alvo)
{
    const FNivelDeImpacto N = FNivelDeImpacto::De(Nivel);
    if (UAlvoDeImpacto* Reage = Alvo ? Alvo->FindComponentByClass<UAlvoDeImpacto>() : nullptr) { Reage->Achatar(N.Chute); }
    if (N.Pausa > 0.f) { Tempo.Golpear(N.Pausa, GFrameCounter); Aplicar(0.f); }
    for (FConstPlayerControllerIterator It = GetWorld()->GetPlayerControllerIterator(); It; ++It) // na tela dividida, as duas tremem
    {
        APlayerCameraManager* Camera = It->Get()->PlayerCameraManager;
        if (!It->Get()->IsLocalController() || !Camera) { continue; }
        auto* Treme = Cast<UTremorDaCamera>(Camera->FindCameraModifierByClass(UTremorDaCamera::StaticClass()));
        if (!Treme) { Treme = Cast<UTremorDaCamera>(Camera->AddNewCameraModifier(UTremorDaCamera::StaticClass())); }
        Treme->Tremor.Forca = FMath::Clamp(ForcaDoTremor, 0.f, 1.f);
        Treme->Tremor.Bater(N.Trauma);
    }
    // Aqui entram o som (UGameplayStatics::PlaySoundAtLocation) e as partículas.
}

void UImpactoNoMundo::DefinirCameraLenta(float Escala) { Tempo.CameraLenta = Escala; Aplicar(0.f); }

void UImpactoNoMundo::Tick(float DeltaTime)
{
    Super::Tick(DeltaTime);
    Aplicar(FMath::Min(GetWorld()->DeltaRealTimeSeconds, 0.1f)); // DeltaTime vem com a escala: contar a pausa por ele a faria durar 20 vezes mais
}

void UImpactoNoMundo::Aplicar(float DtReal)
{
    const float Nova = Tempo.Passo(DtReal, GFrameCounter);
    if (Nova == Aplicada) { return; }
    Aplicada = Nova;
    UGameplayStatics::SetGlobalTimeDilation(this, Nova);
}
// fim: impacto-corpo
