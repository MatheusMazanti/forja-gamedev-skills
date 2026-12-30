---
name: unity-addressables-build-size
description: Emagrece o build da Unity medindo antes de cortar, e usa Addressables para carregar e soltar conteúdo sem deixar memória presa. Use quando o APK está enorme, o jogo demora a baixar, a memória só sobe a cada fase, "soltei e não liberou", ou quando pedirem "Addressables", "AssetBundle", "DLC", "Resources" ou "diminuir o build".
metadata:
  forja-origem: complementar
  forja-verificacao: unity, fonte
---

# Unity: tamanho do build e Addressables

São dois problemas com a mesma cara. O build grande afasta quem ia baixar. A memória que não volta fecha o jogo no celular, depois de algumas fases. Addressables resolve o segundo e divide o primeiro: ele decide quando cada coisa chega e sai, mas uma textura de 21 MB continua com 21 MB.

O código compila e a lógica foi testada; no editor, não foi executado aqui; confirme na sua versão. Menus, opções e números de comportamento foram lidos nas páginas do fim: a Unity 6.3 LTS com o Addressables 2.10, e o que muda na 6.7, a LTS atual, com o 4.2. O que é prática da área está dito.

## Quando usar

- O arquivo passou do limite da loja, ou do que alguém baixa na rua.
- A memória sobe a cada fase e não desce no menu.
- Conteúdo que chega depois da instalação: fase nova, evento, DLC.

**Não é esta skill:** escolher formato de textura (`texture-compression`); JavaScript de jogo web sem Unity (`tree-shaking`); o jogo está lento e ninguém sabe por quê (`performance-triage`).

## Peça assim

> O build de **[Android]** está com **[380 MB]** e precisa caber em **[200 MB]**. Não corte nada ainda. Rode o relatório de peso, liste as categorias e os 20 maiores arquivos, e proponha cortes do maior ganho para o menor, com a estimativa de cada um. Aplique um por vez, com build e relatório antes e depois. Depois, passe as fases para Addressables: cada fase em um grupo, carga e soltura contadas, e a memória do menu igual antes e depois de jogar **[5]** fases.

## Como fazer

1. **Meça um build de lançamento,** com *Development Build* desligado. Anote três números: o arquivo que a pessoa baixa, a soma por categoria e a memória no menu.
2. **Veja quem pesa.** Cada relatório mostra uma parte:

| Onde | O que mostra |
|---|---|
| *Tools → Peso do último build*, o script desta skill | o que as cenas usam e a pasta *Resources*, por categoria e por arquivo, com a diferença para a vez anterior. E a saída inteira, com código, motor e *StreamingAssets* |
| *Console → ⋮ → Open Editor Log*, logo depois do build | a mesma lista, sem instalar nada. Serve no CI |
| *Window → Asset Management → Addressables → Addressables Report* | cada bundle, o que foi junto sem você pedir e o que está repetido. Antes, ligue *Debug Build Layout* em *Preferences → Addressables* |
| Janela *Build Analysis*, na Unity 6.7 | o Player e os *content directories*, com o histórico dos builds |

3. **Corte na ordem da tabela abaixo.** Um corte por vez, com o relatório antes e depois.
4. **Decida se precisa de Addressables.** Jogo pequeno, com tudo na memória, fica melhor com referência direta. Vale a pena se as fases não cabem juntas na memória, ou se há conteúdo para baixar depois.
5. **Escolha o formato e agrupe pelo que entra e sai junto,** e não pelo tipo. Fase 1 em um grupo; o que várias fases usam, em outro. A tabela dos formatos está logo abaixo.
6. **Troque `GameObject` por `AssetReferenceGameObject`** nos campos do Inspector. A referência direta arrasta o prefab inteiro para dentro da cena.
7. **Solte tudo o que pegou,** uma vez para cada carga, e espere uns 10 s antes de fechar. Fechar e reabrir o mesmo bundle na troca de fase é o que faz engasgar.
8. **Cace o que ficou repetido** e só então pense em conteúdo remoto.
9. **Meça de novo** os três números do passo 1.

## Qual formato de grupo

| | *Content Packing & Loading* (AssetBundles) | *Content Directory* |
|---|---|---|
| Existe em | todas as versões | Unity 6.6 ou mais nova, Addressables 4 ou mais novo |
| Conteúdo remoto | sim | ainda não |
| Sai da memória | o bundle inteiro, quando o último asset dele é solto | cada asset, assim que é solto |
| Arquivo usado em dois grupos | copiado para cada bundle | guardado uma vez só |

Na 6.7, a Unity recomenda *Content Directory* para projeto novo com conteúdo local. Evite misturar: o que os dois lados usam entra duas vezes. A exceção é o conteúdo remoto, que ainda pede bundle.

## O que tirar primeiro

| Ordem | Suspeito | O que fazer |
|---|---|---|
| 1 | Pastas `Resources` e `StreamingAssets` | entram inteiras no build, usadas ou não. Tire o que ninguém carrega, inclusive a `Resources` de pacotes e exemplos. A Unity copia `StreamingAssets` sem converter nada: vídeo e banco de som precisam chegar lá já comprimidos |
| 2 | Texturas | baixe o *Max Size* por plataforma e comprima (`texture-compression`). Trocar PSD por PNG não muda nada: a Unity converte tudo |
| 3 | Áudio | música em *Vorbis*, efeito curto em *ADPCM* (3,5 vezes menor que *PCM*), *Force To Mono* no que toca em 3D |
| 4 | Fontes | um atlas só com as letras que o jogo usa. 512×512 basta para o ASCII; alfabeto grande vai para uma fonte reserva |
| 5 | Malhas e animação | *Mesh Compression* e compressão dos clipes |
| 6 | Shader variants | procure `Compiling shader` no Editor.log e compare *Full variant space* com o que sobrou. Corte em *Graphics → Shader Build Settings* |
| 7 | Código | *Managed Stripping Level* em *Medium*, com o jogo testado inteiro depois. O *Low* está marcado para sair da Unity |
| 8 | Compressão do Player | *LZ4HC* no perfil de lançamento, em *File → Build Profiles* |

O manual diz que texturas, sons e animações costumam ser a maior parte, e código, cenas e shaders, a menor. A ordem exata é prática da área: o relatório do seu projeto manda mais. O item 8 é um clique, porque PC, Mac, Linux e iOS vêm **sem** compressão nenhuma. No Android, o padrão já é ZIP, um pouco menor que LZ4HC e mais lento de abrir.

## Quando a memória não volta

| O que você vê no Profiler, no módulo *Addressable Assets* | Causa | Correção |
|---|---|---|
| *Handles* cresce a cada fase | faltou soltar | uma soltura para cada carga; veja quem segura com `AcervoDePrefabs.EmUso()` |
| *Released*, e a memória não desce | outro asset do mesmo bundle ainda está em uso | separe em grupos o que sai em horas diferentes |
| Bundle aberto que ninguém pediu | um asset do seu bundle aponta para ele, mesmo que você não use esse asset | junte os dois ou corte a referência |
| O mesmo arquivo em dois bundles | asset comum que não é Addressable é copiado para cada um | torne-o Addressable, em um grupo próprio |
| O mesmo arquivo na cena e no bundle | cena da *Scene List* com referência direta | `AssetReference`, ou a cena também vira Addressable. Com Netcode for GameObjects, só a primeira: a fase precisa ficar na *Scene List* |

Esse módulo pede *Debug Build Layout* ligado e *Play Mode Script* em *Use Existing Build*, e **só mostra grupos de bundles**. Com *Content Directory*, ele fica [vazio mesmo com vazamento](https://docs.unity3d.com/Packages/com.unity.addressables@4.2/manual/ProfilerModule.html) (página aberta em 30/12/2026). Chame `AcervoDePrefabs.EmUso()` no menu, que vale para os dois formatos, e compare duas fotos do Memory Profiler, antes e depois da fase. Lista vazia, e o asset continua na memória? Procure uma referência direta a ele, como na última linha da tabela. A segunda, a terceira e a quarta linhas são problemas de bundle: *Content Directory* não os tem.

## Código

| Sua engine | Abra | Prova |
|---|---|---|
| Unity | [references/unity.md](references/unity.md) | compila e a lógica foi testada; não rodou no editor |

O arquivo traz o relatório de peso, o acervo que conta donos, um prefab sob demanda, a cena por endereço, o conteúdo remoto e o passo a passo dos grupos.

## Valores de partida

| Ajuste | Valor | Origem |
|---|---|---|
| Compressão do grupo local | LZ4, que é o padrão | documentação |
| Compressão do grupo remoto | LZMA; LZ4 na Web, que não aceita LZMA | documentação |
| Espera antes de fechar um bundle | 10 s | ponto de partida: cobre uma tela de carregamento |
| Tamanho do bundle remoto | 5 a 20 MB | ponto de partida: um download que cai recomeça do zero |
| Bundle, no máximo | 4 GB | documentação |

## Verifique

- Rode *Tools → Peso do último build* antes e depois de cada corte: da segunda vez em diante, ele lista o que mudou. Os assets são somados **antes** da compressão, então confira também o arquivo final.
- Volte ao menu depois de cada uma de 5 fases e anote a memória no Memory Profiler. Da segunda volta em diante, ela não cresce, e `EmUso()` devolve texto vazio.
- *Addressables Report → Potential Issues → Duplicated Assets* não lista nada grande.
- Jogue uma vez com *Use Existing Build* e uma no aparelho. O modo *Use Asset Database (fastest)* carrega direto do projeto e esconde grupo errado, bundle velho e soltura esquecida.
- Conteúdo remoto: abra em modo avião, e derrube a rede no meio do download. O jogo abre e deixa tentar de novo.

No repositório da Forja (a pasta `bancada/` não vem com o plugin): `node bancada/csharp.mjs unity-addressables-build-size`.

## Armadilhas

- **Medir o Development Build.** Ele leva símbolos e profiler, e na Web nem é comprimido.
- **`Resources.Load` guarda para sempre,** até `Resources.UnloadUnusedAssets` ou a troca de cena. Não misture com Addressables no mesmo asset: ele entra duas vezes.
- **Falha que fica guardada.** Sem internet, a carga termina como *Failed*. Quem reaproveita esse pedido falha de novo com a rede já de volta. O acervo desta skill abre outro.
- **`WaitForCompletion` trava o jogo:** na Web nunca termina, em conteúdo remoto para a tela, e com cena pode travar de vez.
- **`activateOnLoad: false`** segura a fila inteira: nenhum outro asset carrega até a cena ser ativada.
- **Editar o prefab carregado** no modo *Use Asset Database* grava no arquivo do projeto. Mexa na cópia que `Instantiate` devolve.
- **Tela rosa ou erro só no build:** o corte de shader ou de código tirou o que só o bundle usa. Faça o build dos Addressables antes do Player, ou junto, e ligue *Strict shader variant matching* para achar o que falta.

## Skills vizinhas

`performance-triage` vem antes. `texture-compression` e `mesh-quantization` emagrecem cada arquivo. `object-pooling` reaproveita as cópias. `ci-builds` guarda o relatório de cada versão. `game-telemetry` mede memória no aparelho das pessoas.

Fontes, abertas em 30/12/2026: manual da Unity 6.3 ([reduzir o tamanho](https://docs.unity.com/en-us/engine/6000.3/manual/building-and-publishing/reducing-filesize), [Build Profiles](https://docs.unity.com/en-us/engine/6000.3/manual/building-and-publishing/build-settings/build-profiles-reference), [Resources](https://docs.unity.com/en-us/engine/6000.3/manual/assets-and-media/assets-managing-runtime/assets-resources-system/loading-resourcesat-runtime), [áudio](https://docs.unity.com/en-us/engine/6000.3/manual/audio/reference/class-audio-clip), [shader variants](https://docs.unity.com/en-us/engine/6000.3/manual/materials-and-shaders/shaders/shader-troubleshooting/shader-reducing/shader-variants/shader-variant-stripping), [corte de código](https://docs.unity.com/en-us/engine/6000.3/manual/programming-environment/script-compilation/managed-code-stripping/configure), [compressão de bundle](https://docs.unity.com/en-us/engine/6000.3/manual/assets-and-media/assets-managing-runtime/assetbundles-section/creating/compression-format), [StreamingAssets](https://docs.unity.com/en-us/engine/6000.3/manual/building-and-publishing/streaming-assets), [build da Web](https://docs.unity.com/en-us/engine/6000.3/manual/platform-specific/webgl/building-distribution/deploying)), manual do Addressables 2.10.4 ([memória](https://docs.unity3d.com/Packages/com.unity.addressables@2.10/manual/memory-assets.html), [dependências](https://docs.unity3d.com/Packages/com.unity.addressables@2.10/manual/AssetDependencies.html), [empacotamento](https://docs.unity3d.com/Packages/com.unity.addressables@2.10/manual/PackingGroupsAsBundles.html), [relatório](https://docs.unity3d.com/Packages/com.unity.addressables@2.10/manual/addressables-report-window.html), [atualizar um build](https://docs.unity3d.com/Packages/com.unity.addressables@2.10/manual/builds-update-build.html), [carga síncrona](https://docs.unity3d.com/Packages/com.unity.addressables@2.10/manual/SynchronousAddressables.html)), do 4.2 ([formatos](https://docs.unity3d.com/Packages/com.unity.addressables@4.2/manual/content-build-systems.html)), [último relatório de build na 6.7](https://docs.unity.com/en-us/engine/6000.7/script-reference/unityeditor/build/reporting/buildreport/getlatestreport) e [atlas de fonte do TextMesh Pro](https://docs.unity3d.com/Packages/com.unity.ugui@2.0/manual/TextMeshPro/FontAssetsCreator.html).
