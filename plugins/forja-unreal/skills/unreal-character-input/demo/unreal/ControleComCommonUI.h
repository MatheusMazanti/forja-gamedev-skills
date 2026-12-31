// trecho: controle-common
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
// fim: controle-common
