# Slots em cada plataforma

Abra antes de publicar em loja ou console. Nada desta página foi executado aqui; confirme na sua versão. As regras de certificação ficam atrás do contrato de cada fabricante e não estão aqui: peça o documento no portal de desenvolvedor antes de desenhar a tela de save.

## O que a engine diz

`USaveGame` e os slots são os mesmos em toda parte. O que muda está em [`ISaveGameSystem`](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/ISaveGameSystem), aberta em 30/12/2026:

| Pergunta | O que fazer |
|---|---|
| `GetSaveGameNames` lista os slots? | não em todas. Tenha a sua lista |
| `PlatformHasNativeUI` | alguns consoles têm tela própria de save |
| `DoesSaveSystemSupportMultipleUsers` | onde não há mais de um usuário, grave só o do jogador principal |
| `DoesSaveGameExistWithResult` | separa *não existe*, *corrompido* e *erro*. `DoesSaveGameExist` só responde sim ou não |
| Duas gravações assíncronas | rodam uma por vez, sem ordem garantida |

- **O número do usuário** (`UserIndex`) é ignorado em algumas plataformas e obrigatório em outras. O código usa 0. Em console, troque pelo do jogador que apertou o botão no começo: `ULocalPlayer::GetPlatformUserIndex`.
- **A pasta `Saved/SaveGames` só existe em desenvolvimento e no PC.** A [página de save](https://dev.epicgames.com/documentation/en-us/unreal-engine/saving-and-loading-your-game-in-unreal-engine), aberta em 30/12/2026, avisa que em console o arquivo tem outra forma. Não leia o `.sav` com `FFileHelper`.
- **Grave assíncrono.** A mesma página cita a gravação síncrona como possível problema de certificação.

## Celular

O sistema pode encerrar o jogo que está no fundo, sem aviso. O momento de gravar é `FCoreDelegates::ApplicationWillEnterBackgroundDelegate`, de forma síncrona: a assíncrona pode não terminar. O código desta skill faz isso quando o `ArquivoDoSave.h` da `save-system` está na pasta.

## Steam

Não executado aqui; confirme na sua versão. Não precisa de código: o *Auto-Cloud* copia a pasta antes de abrir e depois de fechar ([Steam Cloud](https://partner.steamgames.com/doc/features/cloud), aberta em 30/12/2026). No Steamworks:

1. Defina a cota em bytes e o número de arquivos. Com o `ArquivoDoSave.h` da `save-system`, são dois arquivos por slot e dois da lista.
2. Crie um *Root Path* com *Cross-Platform*, padrão `*.sav`. Escolher um sistema prende os arquivos a ele.
3. Para macOS e Linux, acrescente um *Root Override*.

| Sistema | Raiz | Subpasta, no jogo empacotado em *Shipping* |
|---|---|---|
| Windows | `WinAppDataLocal` | `<Projeto>/Saved/SaveGames` |
| macOS | `MacAppSupport` | `Epic/<Projeto>/Saved/SaveGames` |
| Linux | `LinuxHome` | `.config/Epic/<Projeto>/Saved/SaveGames` |

As raízes são da página da Steam. As subpastas são conhecimento da área: empacote, grave uma vez em cada sistema e procure o `.sav` antes de publicar a configuração. Em *Development*, o arquivo fica dentro da pasta do próprio jogo, e o teste engana.

- **Ajuste de vídeo não vai para a nuvem.** Ele é da máquina. A Unreal já guarda em `GameUserSettings.ini`, fora da pasta de saves.
- **Duas contas no mesmo computador** usam a mesma pasta, e a Steam pede um caminho único por usuário. O mais simples é pôr o Steam ID no começo do nome do slot e mostrar no menu só os slots de quem entrou.
