// trecho: modo-corpo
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
// fim: modo-corpo
