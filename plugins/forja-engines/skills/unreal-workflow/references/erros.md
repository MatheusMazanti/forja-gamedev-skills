# Erros de compilação, de link e de abertura

O que cada mensagem quer dizer e o que mudar. A lista é prática da área, com textos conferidos no fórum da Epic quando há link; não executado aqui, confirme na sua versão. Antes de caçar à mão, rode `python3 <skill>/scripts/conferir_unreal.py projeto .`: ele acha as linhas marcadas com ●, e diz o arquivo e a linha.

**Leia o primeiro erro.** Os outros 200 costumam ser consequência. O Unreal Header Tool roda antes do compilador: se a mensagem fala de `.generated.h`, `UPROPERTY` ou `UFUNCTION`, nada do seu `.cpp` foi lido ainda.

## Unreal Header Tool

| Mensagem | Quer dizer | Conserto |
|---|---|---|
| `#include found after .generated.h file` ● | um include veio depois | o `.generated.h` é sempre o último |
| `Cannot open include file: 'X.generated.h'` ● | o arquivo mudou de nome, ou o cabeçalho não tem `UCLASS`, `USTRUCT` nem `UENUM` | o nome é o do próprio `.h`. Sem macro, tire o include |
| `Expected a GENERATED_BODY()` ● | falta a macro na classe | primeira linha dentro das chaves |
| `Unable to find 'class', 'delegate', 'enum', or 'struct' with name 'X'` | `X` está em uma `UPROPERTY` ou `UFUNCTION` e não tem macro, ou o cabeçalho dele não foi incluído | ponha `USTRUCT()` ou `UENUM()` em `X`, e o include antes do `.generated.h`. Ponteiro aceita só `class X;` |
| `conflicts with class name` ● | `FBau` e `UBau` têm o mesmo nome para a engine, que ignora a primeira letra | mude um dos dois |
| `Two headers with the same name` ● | dois `.h` iguais em pastas diferentes do módulo | mude um dos dois |
| `BlueprintReadWrite should not be used on private members` | variável do Blueprint em `private:` | passe para `protected:`, ou use `meta = (AllowPrivateAccess = "true")` |
| `Missing variable type`, `Unrecognized type 'std::...'` | a macro só entende tipos da engine | `TArray`, `TMap`, `FString`, `int32` |
| Erro sem sentido em classe que estava certa | um `#if` no meio da classe | dentro de `UCLASS`, só `WITH_EDITORONLY_DATA` e `WITH_EDITOR` |

## Compilador

| Mensagem | Quer dizer | Conserto |
|---|---|---|
| `C2027 use of undefined type 'UX'` | o tipo só foi anunciado com `class UX;` | inclua o cabeçalho dele no `.cpp` |
| `Cannot open include file: 'UMG.h'` ou outro da engine ● | falta o módulo no `Build.cs` | a página da API de cada classe diz o módulo e o include |
| `C4458`, `C4457 declaration hides...` | variável com o nome de um campo ou de um parâmetro. A engine trata como erro | troque o nome |
| `cannot convert from 'TObjectPtr<X>' to 'X *&'` | função que pede referência para ponteiro | passe uma variável local `X*` |
| `error C3861`, só fora do Windows | include que vinha de carona no cabeçalho pré-compilado | inclua o que você usa |

## Link

| Mensagem | Quer dizer | Conserto |
|---|---|---|
| `LNK2019` com `__declspec(dllimport)` ● | a função existe em outro módulo, e o seu não o declara | acrescente o módulo no `Build.cs`. É o caso de [`UUserWidget` sem `UMG`](https://forums.unrealengine.com/t/unresolved-external-symbol-when-using-uuserwidget/432830) |
| `LNK2019` com uma função sua | declarada no `.h` e não escrita no `.cpp`, ou escrita sem `UClasse::` | escreva o corpo |
| `LNK2019` só ao usar de outro módulo seu | a classe não é exportada | `class MEUJOGO_API UX` |
| `LNK2019` com `_Implementation` | RPC ou `BlueprintNativeEvent` sem o corpo | escreva `Funcao_Implementation` |
| `LNK2001 ... Z_Construct_UClass_X` | uma `UPROPERTY` usa um tipo de módulo não declarado | o mesmo do primeiro |

## Unreal Build Tool

| Mensagem | Quer dizer | Conserto |
|---|---|---|
| `Unable to build while Live Coding is active` | o editor está aberto | feche o editor, ou compile por ele com *Ctrl+Alt+F11* ([fórum](https://forums.unrealengine.com/t/how-to-build-c-with-unreal-editor-open/545436)) |
| `Could not find definition for module 'X'` ● | o nome no `Build.cs`, no `Target.cs` ou no `.uproject` não bate com nenhum `X.Build.cs` | confira letra por letra, e se o plugin que tem o módulo está ligado. O script compara o `.uproject` e o `Target.cs` com os `Build.cs` do projeto; dentro do `Build.cs`, só avisa quando o nome parece um módulo conhecido com a letra trocada ([fórum](https://forums.unrealengine.com/t/updating-project-to-ue5-from-ue4-26-fails-to-build-with-error-could-not-find-definition-for-module/766382)) |
| Mensagem de *toolchain* ou *SDK* | versão do compilador que a engine não aceita | a tabela do fim de [comandos.md](comandos.md) |

## Ao abrir o projeto

| Mensagem | Quer dizer | Conserto |
|---|---|---|
| `The following modules are missing or built with a different engine version` | o binário do projeto é de outra engine, ou não existe | compile pela linha de comando, onde o erro aparece. O *Yes* da janela esconde ([fórum](https://forums.unrealengine.com/t/the-following-modules-are-missing-or-built-with-a-different-engine-version/475289)) |
| `could not be compiled. Try rebuilding from source manually` | o mesmo, depois do *Yes* | idem |
| Blueprint com a classe mãe perdida | a classe C++ mudou de nome | Core Redirect: a `unreal-savegame` tem os exemplos |

## Quando nada disso explica

1. Feche o editor e apague `Intermediate/` e `Binaries/` do projeto, e dos plugins dele. Não apague `Saved/`, que guarda os saves e a configuração local.
2. Compile de novo pela linha de comando.
3. Ainda igual? Volte ao último commit que compilava e traga os arquivos de volta em partes.
