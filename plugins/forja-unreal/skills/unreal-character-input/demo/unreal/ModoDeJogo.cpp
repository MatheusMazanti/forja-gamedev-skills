// trecho: modo-corpo
#include "ModoDeJogo.h"
#include "ControleDoJogador.h"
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
    for (int32 i = 1; i < JogadoresNaTela; i++) { UGameplayStatics::CreatePlayer(this); } // cada um ganha o próprio controle, personagem e pedaço da tela
}
// fim: modo-corpo
