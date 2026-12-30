# Jogo de navegador (three.js, Phaser) no celular

**Prova:** geramos os projetos de Android e iOS em 30/12/2026, com o Capacitor 9.2.1 no Node 24 e com o 8.7.2 no Node 22, os quatro pacotes na mesma versão. A compilação e o envio não foram executados aqui; confirme na sua versão.

## Três caminhos

| Caminho | Entra em loja? | Quando |
|---|---|---|
| **PWA**: site instalável, com manifesto e service worker | não, ou só no Google Play, por Bubblewrap | testar vontade de jogar antes de gastar com loja |
| **Capacitor**: o jogo dentro de um app nativo | nas duas | jogo web que precisa de loja, compra ou aviso |
| **Refazer em Godot ou Unity** | nas duas | quando o WebView não aguenta o quadro no aparelho alvo |

Meça antes de escolher: abra o jogo no Chrome de um Android de entrada e no Safari de um iPhone. O WebView não será mais rápido que isso.

## Capacitor

O 9.2.1, atual, exige Node 24. **No Node 22, sem dizer a versão, o npm mistura:** instalou a CLI 8.7.2 com o resto em 9.2.1, sem erro, e o projeto nasce com o modelo antigo. Diga a mesma versão nos quatro: `9.2.1` com Node 24, `8.7.2` com Node 22.

```bash
npm install @capacitor/core@9.2.1 @capacitor/cli@9.2.1 @capacitor/android@9.2.1 @capacitor/ios@9.2.1
npm ls --depth 0    # os quatro com o mesmo número
npx cap init "Meu Jogo" br.estudio.jogo --web-dir dist
npm run build && npx cap add android && npx cap add ios
npx cap sync        # depois de cada build do jogo
npx cap open android
```

O que o projeto gerado traz, e o que falta:

| Item | 8.7.2 | 9.2.1 | Falta você |
|---|---|---|---|
| Alvo e mínimo do Android | 36 e 24 | 37 e 26 | nada, por enquanto |
| Mínimo do iOS | 15.0 | 16.0 | conferir quem fica de fora |
| Assinatura de release | não vem | não vem | *Build > Generate Signed App Bundle* no Android Studio |
| `PrivacyInfo.xcprivacy` | **não vem** | **não vem** | criar no Xcode; o plugin de preferências pede motivo de `UserDefaults` ([documentação](https://github.com/ionic-team/capacitor-docs/blob/main/docs/main/ios/privacy-manifest.md), aberta em 30/12/2026) |
| Orientação | em pé e deitado | em pé e deitado | travar a do jogo no `Info.plist` e no `AndroidManifest.xml` |

1. **Caminhos relativos e nada de CDN.** O jogo abre sem internet: rode antes o `conferir_build.py` de `web-publish`.
2. **Save em plugin nativo.** O sistema pode apagar o `localStorage` do WebView quando falta espaço. Use o plugin de preferências ou de arquivos para o progresso.
3. **Pausa de verdade.** Ligue a pausa do som e do laço ao evento `pause` do plugin App, e não só ao `visibilitychange`.
4. **Botão voltar do Android.** Trate `backButton`: abre a pausa. Sem isso, ele fecha o jogo no meio da fase.
5. **Pareça um app.** Site embrulhado é recusado na App Store por falta de conteúdo próprio (4.2). Funcione sem internet, use tela cheia, área segura e vibração, e tire link para fora e barra de navegador.
6. **Compra de conteúdo digital** passa pela compra da loja, e não pelo pagamento do site. Na App Store do Brasil dá para oferecer [outro pagamento ao lado da compra da Apple](https://developer.apple.com/support/app-distribution-in-brazil/) (aberta em 30/12/2026), com comissão e barreira para menor de 18. Os plugins e a ordem da entrega estão em `monetization-iap`.

No CSS, a área segura vem de `env(safe-area-inset-top)` e irmãs, e só com `viewport-fit=cover` na meta tag.

## PWA e Google Play

O [Bubblewrap](https://github.com/GoogleChromeLabs/bubblewrap/blob/main/packages/cli/README.md) (aberto em 30/12/2026) cria um app que abre o seu site em tela cheia: `bubblewrap init --manifest <link do manifest.json>` e `bubblewrap build`. Ele gera APK e AAB assinados. O arquivo de *Digital Asset Links* precisa estar no site, com a impressão digital **da chave do app** que está no Play Console, e não a da sua chave de envio. Errou, aparece a barra do navegador.

O Godot exporta PWA pela opção *Progressive Web App > Enable*, que também resolve os cabeçalhos de threads em hospedagem que não deixa configurar.

## Conferir

1. `python3 scripts/conferir_pacote.py` no AAB e no IPA. No Android, sem biblioteca nativa, ele só avisa.
2. Modo avião, app fechado, abrir: o jogo carrega.
3. Girar, bloquear a tela, voltar: som e laço continuam certos.
