---
name: mobile-release
description: Leva o jogo pronto ao Google Play e à App Store, com conta, teste fechado, assinatura, privacidade, calendário e um script que reprova o pacote errado antes do envio. Use quando a loja recusar o app, ou quando pedirem "publicar no Android", "lançar no iPhone", "TestFlight", "AAB" ou "12 testadores".
metadata:
  forja-origem: complementar
  forja-verificacao: script, fonte, conhecimento
---

# Mobile release

Exportar o jogo para celular leva uma tarde. Publicar pela primeira vez leva perto de dois meses, porque conta, teste obrigatório e revisão têm relógio próprio. Quem começa a papelada com o jogo pela metade não perde a data.

Lemos as páginas da Apple e do developer.android.com citadas aqui; a data está em cada seção. As da ajuda do Play Console (support.google.com) não abriram na rede em que esta skill foi escrita: **(busca)** marca o que veio só do resultado da busca, em 30/12/2026. Abra o link antes de decidir. O resto é prática da área.

## Quando usar

- O jogo roda no celular e vai para uma loja, mesmo só para teste.
- A loja recusou o arquivo ou o app.

**Não é esta skill:** faixa etária, menores e loot box (`age-rating-compliance`); textos, capturas e trailer (`store-page-trailer`); jogo lento ou quente (`performance-triage`); montar o build automático (`ci-builds`).

## Peça assim

> Prepare **[jogo, Godot 4.8]** para o Google Play e a App Store, com lançamento em **[data]**. Monte o calendário de trás para a frente a partir da tabela da skill, com responsável por linha. Exporte em release com o pacote **[br.estudio.jogo]**, rode `scripts/conferir_pacote.py` no AAB e no IPA e corrija até dar 0 erro. Liste cada SDK, o que ele coleta e a permissão que pede, e preencha com isso os formulários de privacidade das duas lojas. Não crie conta, não envie nada e não escreva senha em arquivo: isso é comigo. Marque o que não conseguiu confirmar na página oficial.

## Calendário da primeira publicação

Ponto de partida, para uma pessoa com conta pessoal nova. O caminho crítico é o teste fechado do Google.

| Semana | Google Play | App Store |
|---|---|---|
| 1 | abrir a conta, verificar identidade e aparelho; nome do pacote; chave de envio | entrar no programa pago; registrar o identificador |
| 2 | build mínimo no teste interno; script sem erro; mandar o teste fechado para revisão; chamar 20 testadores | mesmo build no TestFlight interno |
| 3 e 4 | **teste fechado: 14 dias seguidos com 12 inscritos**; uma ou duas correções no caminho | TestFlight externo, que também passa por revisão |
| 5 | pedir acesso à produção (até 7 dias, às vezes mais); ficha, privacidade, classificação | ficha, rótulos de privacidade, classificação |
| 6 | corrigir o que o teste mostrou | enviar para revisão; reserve tempo para **uma recusa** |
| 7 | abrir em um ou dois países | aprovar e segurar o lançamento manual |
| 8 | folga, e depois todos os países | lançar junto |

Com conta que já publicou, corte as semanas 1, 3 e 4.

## O que cada loja exige hoje

Links de developer.android.com e developer.apple.com: página aberta em 30/12/2026. O resto está marcado.

| | Google Play | App Store |
|---|---|---|
| Conta | [US$ 25](https://developer.android.com/developer-verification/guides/faq), [uma vez](https://support.google.com/googleplay/android-developer/answer/6112435), com documento e [aparelho Android físico](https://support.google.com/googleplay/android-developer/answer/13628312) (busca) | [US$ 99 por ano](https://developer.apple.com/help/account/membership/program-enrollment/); empresa precisa de número D-U-N-S e site próprio |
| Teste | conta pessoal criada depois de 13/11/2023: [12 inscritos por 14 dias seguidos](https://support.google.com/googleplay/android-developer/answer/14151465) (busca) | [TestFlight](https://developer.apple.com/help/app-store-connect/test-a-beta-version/testflight-overview/): 100 internos, 10.000 externos, cada build vale 90 dias |
| Versão do sistema | [API 36](https://developer.android.com/google/play/requirements/target-sdk) para app novo e atualização, desde 31/08/2026. A extensão, pedida no Play Console, acabou em 01/11/2026 | [Xcode 26 e SDK do iOS 26](https://developer.apple.com/news/upcoming-requirements/) desde 28/04/2026; mínimo iOS 13 desde 09/09/2026. Em [abril de 2027](https://developer.apple.com/app-store/submitting/): SDK 27 e mínimo iOS 15 |
| Arquivo | [AAB](https://developer.android.com/guide/app-bundle) em app novo, com [64 bits](https://developer.android.com/google/play/requirements/64-bit) ao lado de cada arquitetura de 32 | IPA, compilado e assinado em um Mac (prática da área) |
| Memória | [páginas de 16 KB](https://developer.android.com/guide/practices/page-sizes) em todo app que mira API 35 ou mais. Atualização sem suporte para de entrar em 01/02/2027 | – |
| Tamanho | módulo base de até [500 MB comprimidos](https://developer.android.com/guide/app-bundle/faq), e [4 GB](https://developer.android.com/studio/publish/upload-bundle) com os outros módulos e os asset packs instalados junto. [Outra página](https://developer.android.com/topic/performance/reduce-apk-size) da Google ainda diz 200 MB: entre os dois, confira no Play Console | [4 GB descomprimido](https://developer.apple.com/help/app-store-connect/reference/app-uploads/maximum-build-file-sizes/), com até 500 MB de código no executável |
| Uso de memória | [limites por faixa de RAM](https://developer.android.com/google/play/vitals), com efeito na visibilidade a partir de 15/02/2027, no Android 13 ou mais novo. Jogo em primeiro plano: 2,25 GB no aparelho de 4 GB e 3,5 GB no de 8 GB, no percentil 90 de cada dia, em janela de 7 dias. Efeito também na publicação (busca) | – |

## Como fazer

1. **Abra as duas contas hoje,** com o jogo pela metade. Verificação de identidade que emperra não tem atalho. Pessoa física ou empresa muda a regra de teste, o nome que aparece na loja e o imposto: decida com um contador.
2. **Escolha o nome do pacote uma vez.** `br.estudio.jogo` nas duas lojas. Depois do primeiro envio ele não muda, e trocar é publicar outro jogo.
3. **Crie a chave de envio e guarde duas cópias** fora do computador, com a senha em um gerenciador. No Google há duas chaves: a de envio, sua, e a do app, que fica com o Google no Play App Signing.

| Perdeu | O que acontece (páginas abertas em 30/12/2026) |
|---|---|
| a chave de envio, com Play App Signing | [peça a troca no Play Console](https://developer.android.com/studio/publish/app-signing). A chave do app não muda, e as atualizações continuam. Só o [dono da conta](https://support.google.com/googleplay/android-developer/answer/9842756) pede (busca) |
| a chave do app, sem Play App Signing | [acabaram as atualizações](https://developer.android.com/studio/publish/app-signing). Vale para app anterior a agosto de 2021 e para APK fora da loja: o app novo no Google Play já nasce com o Play App Signing |
| o certificado da Apple | revogue e crie outro. O app na loja [continua no ar](https://developer.apple.com/help/account/certificates/certificates-overview) enquanto a anuidade estiver paga |

4. **Exporte em release e rode o script** antes de cada envio. A recusa do arquivo aparece aqui em segundos, e não depois do envio.
5. **Suba um build mínimo já na semana 2.** O primeiro envio é o que descobre pacote errado, chave de depuração e formulário esquecido.
6. **Preencha privacidade a partir da lista de SDKs,** nunca de memória. Conta o que anúncio, analytics e login enviam, mesmo sem você usar. O formulário do Google, os rótulos da Apple e a sua política precisam dizer a mesma coisa.
7. **Teste no aparelho de quem compra.** Um Android de entrada com 4 GB, um iPhone antigo que ainda recebe o iOS mínimo e uma tela com recorte. Toque e botão na tela: `input-handling`. Área segura: `hud-ux`.
8. **Meça bateria e calor em 20 minutos,** não em 1. Trave em 30 ou 60 quadros, baixe a resolução antes dos efeitos e pare de desenhar com o app em segundo plano. Comece por `performance-triage`.
9. **Lance pequeno.** O lançamento gradual das duas lojas vale para atualização, e o da Apple é fixo: [7 dias, de 1% a 100%](https://developer.apple.com/help/app-store-connect/update-your-app/release-a-version-update-in-phases/) (aberta em 30/12/2026). Na estreia, abra em um ou dois países, espere dois dias sem falha nova e abra o resto. Nas atualizações do Google, use 5%, 20%, 50% e 100%, com um dia em cada. São pontos de partida.

Detalhe de cada loja: [references/google-play.md](references/google-play.md) (trilhas, formulários, imagens, chave, fora da loja) e [references/app-store.md](references/app-store.md) (certificado, privacidade, rastreio, capturas, recusas e como responder). Abra só a que for usar.

## Exportar

| Sua engine | Abra | Prova |
|---|---|---|
| Godot 4.8 | [references/godot.md](references/godot.md) | APK e projeto do Xcode exportados de verdade; AAB, assinatura e IPA não |
| Unity 6.3 ou mais nova | [references/unity.md](references/unity.md) | menus lidos na documentação; não executado aqui |
| Navegador (three.js, Phaser) | [references/web.md](references/web.md) | projeto do Capacitor gerado; não compilado aqui |

## Script

```bash
python3 scripts/conferir_pacote.py jogo.aab
python3 scripts/conferir_pacote.py jogo.ipa
```

| Reprova | Por quê |
|---|---|
| `.so` sem par de 64 bits, no diretório errado, ou só para emulador | a loja recusa se falta a arquitetura inteira; se falta uma biblioteca, o jogo fecha ao carregá-la |
| segmento LOAD com menos de 16 KB, área RELRO que termina no meio da página, ou biblioteca fora do limite dentro do APK | não abre, ou fecha, em aparelho de página de 16 KB |
| `BundleConfig.pb` que pede 4 KB | o AAB passa na conferência das bibliotecas, e os APKs que a loja gera saem errados |
| `debuggable`, `testOnly`, chave de depuração, sem assinatura | build errado |
| alvo abaixo da API 36 | a loja recusa |
| pacote `com.example`, `com.DefaultCompany` ou de modelo pronto, nas duas lojas | é o padrão da engine, e não muda depois |
| módulo base do AAB acima de 500 MB | a loja recusa. Entre 200 e 500 MB ele só avisa |
| IPA com SDK antigo, sem `PrivacyInfo.xcprivacy`, com SDK da lista da Apple sem o dele, com perfil de desenvolvimento, ou que rastreia sem texto | recusa no envio ou na revisão |

Também avisa sobre a regra da Apple de abril de 2027, bundle que não diz o alinhamento, permissão que pede declaração, texto de permissão vazio e outro SDK sem manifesto de privacidade. O download é estimativa para um aparelho arm64.

O autoteste fabrica cada caso. Conferimos também com arquivos de verdade: o APK oficial do Godot 4.8, e AABs montados com o [bundletool 1.18.3](https://github.com/google/bundletool/releases/tag/1.18.3) da Google, executado em 30/12/2026. Com `PAGE_ALIGNMENT_4K` no bundle, os APKs gerados saíram fora do limite de 16 KB; com 16K ou sem o campo, dentro. Mesmo assim, use o Android Gradle Plugin 8.5.1 ou mais novo: a [página da Google](https://developer.android.com/guide/practices/page-sizes) (aberta em 30/12/2026) diz que o bundle feito com o 8.3 ao 8.5 não instala nesse aparelho.

**O que ele não vê:** se a assinatura é válida (`apksigner verify`, `jarsigner -verify`), se a chave é a que a loja conhece e o que o jogo faz com os dados.

## Verifique

- `python3 scripts/conferir_pacote.py <arquivo>` termina com 0 erro no arquivo exato que vai para a loja, e não em outro build.
- Instale pela loja, na trilha de teste, em um aparelho que nunca teve o jogo. Instalar pelo cabo não prova nada sobre a entrega.
- Jogue 20 minutos fora da tomada: sem engasgo novo no fim, e o aparelho continua confortável na mão.
- Meça a memória no aparelho de 4 GB, na fase mais pesada: em `adb shell`, `grep -E 'RssAnon|VmSwap' /proc/$(pidof br.estudio.jogo)/status`. A soma fica abaixo de 2,25 GB, com folga. Depois do teste fechado, confira o mesmo número no Android vitals, no Play Console.
- Receba uma ligação, bloqueie a tela, gire o aparelho e volte: o jogo pausa, o som para e o progresso está lá.
- Desligue a internet e abra de novo. Depois negue todas as permissões: o jogo ainda abre.
- Compare a lista de SDKs com os dois formulários de privacidade, linha por linha.
- Perca a chave de propósito: restaure a cópia em outro computador e assine um build com ela.

No repositório da Forja (a pasta `bancada/` não vem com o plugin): `node bancada/scripts.mjs mobile-release`.

## Armadilhas

- **Deixar o teste fechado para o fim.** São 14 dias seguidos, e quem sai e volta recomeça a própria contagem (busca). Chame 20 para ter 12, e peça que joguem: falta de uso também leva a mais teste.
- **Testador preso no teste interno.** Quem está no interno [não recebe o fechado](https://support.google.com/googleplay/android-developer/answer/9845334), mesmo listado nele (busca). A pessoa sai do interno pelo link e só depois aceita o outro. Confira o número de inscritos no Play Console no primeiro dia.
- **Plugin de anúncio sem 64 bits ou com página de 4 KB.** A engine está certa, e a biblioteca de terceiro derruba o envio ou fecha o jogo no aparelho. O script diz qual é.
- **Código de versão repetido.** Todo envio pede número maior, inclusive o que foi recusado.
- **Botão de comprar por fora da loja.** Cada país tem a sua regra. Na App Store do Brasil, [desde o iOS 26.5](https://developer.apple.com/support/app-distribution-in-brazil/) (aberta em 30/12/2026), dá para oferecer outro pagamento, com quatro condições: a compra da Apple aparece ao lado, a comissão continua (21%, ou 10% no programa de pequenas empresas; quando o pagamento é o da Apple, some 5%), o menor de 18 passa por barreira do responsável, e para ele não pode haver oferta de compra em site. No Google Play, leia a página atual antes de desenhar a tela.
- **Atualizar o SDK de anúncio e esquecer os formulários.** A coleta mudou, e a declaração virou falsa.
- **Trocar o jogo depois da aprovação,** com conteúdo escondido ou ligado pelo servidor. Leva à remoção e pode custar a conta ([2.5.19](https://developer.apple.com/app-store/review/guidelines/) da Apple, aberta em 30/12/2026).
- **Prometer a data antes da aprovação.** Anuncie depois que a loja aceitar o build.

## Skills vizinhas

`age-rating-compliance` prepara o questionário de idade. `store-page-trailer` faz a ficha. `ci-builds` repete o build e roda este script. `game-telemetry` diz o que coletar. `monetization-iap` cuida da compra, da assinatura e do anúncio. `texture-compression` e `unity-addressables-build-size` cortam o tamanho. `web-publish` serve para testar antes, sem loja.
