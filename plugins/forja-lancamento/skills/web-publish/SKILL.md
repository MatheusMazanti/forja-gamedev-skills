---
name: web-publish
description: Publica jogo no navegador, em itch.io ou site próprio, com build que abre rápido, caminhos certos, compressão, tela de carregamento e verificação automática. Use quando a página fica branca depois do upload, o jogo só funciona local, demora a abrir, ou quando pedirem "publicar no itch", "subir o jogo", "hospedar" ou "deploy".
metadata:
  forja-origem: complementar
  forja-verificacao: script, conhecimento
---

# Web publish

No navegador, o concorrente é o botão de fechar a aba. Cada segundo antes da primeira ação perde gente. E o defeito clássico é a tela branca: funciona no seu computador e falha no servidor por causa de uma barra ou de uma letra maiúscula.

## Quando usar

- O jogo roda no navegador e precisa de um link.

**Não é esta skill:** diminuir cada tipo de arquivo (`texture-compression`, `mesh-quantization`, `tree-shaking`); loja paga (`steam-release`).

## Peça assim

> Prepare **[jogo]** para o **[itch.io]**: build com caminhos relativos, tela de carregamento com progresso, som só depois do primeiro toque, pausa ao perder o foco e tela cheia. Primeira ação com no máximo **[10 MB]** baixados; o resto carrega durante o menu. Rode `scripts/conferir_build.py dist --itch` e `scripts/abrir_no_quadro.mjs dist`, corrija e me entregue o zip. Não publique: eu faço o upload.

## Como fazer

1. **Caminhos relativos.** Em portal, o jogo roda dentro de uma subpasta, e `/modelos/heroi.glb` vira erro 404. No Vite, `base: './'` conserta HTML, CSS e `import`, mas não muda texto dentro do código. Ali, some a base (não executado aqui, porque `import.meta.env` só existe dentro do Vite; o que testamos é que o script do passo 2 aceita esta forma e reprova a da primeira linha):

```js
// no lugar de loader.load('/modelos/heroi.glb', aoCarregar):
loader.load(import.meta.env.BASE_URL + 'modelos/heroi.glb', aoCarregar);
```

2. **Confira o build:**

```bash
python3 scripts/conferir_build.py dist --itch
```

O script lê HTML, CSS e JavaScript, mesmo minificado. Sai com erro por `index.html` fora da raiz, caminho absoluto, maiúscula trocada, limite do itch.io e chave secreta. Avisa sobre dependência de outro site, `localhost` esquecido e mapa de código. Arquivo que falta é erro no HTML e no CSS, e aviso no JavaScript, porque bibliotecas trazem nomes de exemplo; confira cada aviso. Se um caminho estiver certo por outro motivo, use `--ignorar "/caminho/*"`.

No JavaScript, a barra no começo é erro quando o resto é um arquivo do build, com qualquer extensão, ou uma pasta passada a `setPath`, `setDecoderPath` ou `setBaseURL`. Pasta escrita em outro lugar, como `loader: { path: '/modelos' }`, sai como aviso.

O que ele não vê ali: caminho montado na hora, como `` `modelos/${nome}.glb` ``; nome sozinho em uma lista; e caminho sem a barra que tenha espaço, parêntese ou extensão menos comum, como `.txt` e `.vrm`. O passo 3 abre o build de verdade e pega esses. Para procurar à mão, `python3 -m http.server` na pasta acima do build, e a aba de rede em `http://localhost:8000/dist/`. O `vite preview` não serve: para o arquivo que falta, ele responde 200 com o `index.html` no lugar.

3. **Abra no quadro de um portal.** O jogo roda dentro de um `<iframe>` de outro site, e dois casos congelam jogo que funciona sozinho: o quadro que nasce com largura e altura zero e só depois ganha tamanho, e o que proíbe controle e armazenamento.

```bash
node scripts/abrir_no_quadro.mjs dist
```

Precisa do Chrome. O script abre o build em um quadro comum e no do pior portal, aperta o primeiro botão dos dois (ou o canvas, se não há botão) e compara: erro só no portal, laço que parou, imagem que sumiu e arquivo que falta. Leva uns 10 segundos em jogo 2D que passa, de 30 a 90 em 3D ou quando falta algo, e no máximo 4 minutos. Em jogo 3D pesado, que ali desenha sem placa de vídeo, passe `--espera 15`. `AVISO` é o que o script não conseguiu conferir: veja à mão. Para ver à mão o tamanho zero e o controle proibido, com o `http.server` do passo 2, abra um arquivo `.html` com esta linha e aumente o quadro no DevTools:

```html
<iframe allow="gamepad 'none'" width="0" height="0" src="http://localhost:8000/dist/"></iframe>
```

4. **Separe o carregamento.** O mínimo para o menu primeiro; o resto enquanto a pessoa lê.
5. **Comece com um toque.** Ele libera o som e a tela cheia, que o navegador bloqueia sem gesto.
6. **Teste em janela anônima, no celular e com rede lenta** (DevTools → Network → 3G).
7. **Faça o zip do conteúdo da pasta,** não da pasta.

## itch.io

Limites relatados por guias de 2026, que não confirmamos na página oficial: 1.000 arquivos, 500 MB extraídos, 200 MB por arquivo e caminho de até 240 caracteres. Se o envio for recusado, confira a documentação deles.

- `index.html` na raiz do zip.
- Build com threads (`SharedArrayBuffer`, no Godot ou na Unity; não executado aqui, confirme na sua versão) precisa da opção de suporte a `SharedArrayBuffer` nas configurações do projeto. Ela muda o domínio do jogo, e o que estava salvo no navegador se perde. No Godot, prefira exportar sem threads.
- Para enviar por comando: `butler push dist usuario/jogo:html5`.

## Site próprio

- Sirva `.wasm` como `application/wasm`, com brotli ou gzip.
- Cache longo para arquivos com hash no nome, e curto para o `index.html`.
- Threads exigem os cabeçalhos `Cross-Origin-Opener-Policy: same-origin` e `Cross-Origin-Embedder-Policy: require-corp`.

## Verifique

- Os dois scripts passam sem ERRO. Ponha uma `/` no começo de um caminho de modelo e refaça o build: os dois reprovam.
- Primeira ação em menos de 10 segundos em rede 4G comum.
- Trocar de aba pausa jogo e som. Voltar funciona.
- Girar o celular não corta a tela. No iPhone, o som sai.
- O save sobrevive a fechar o navegador, ou o jogo avisa que não.

## Armadilhas

- **Página branca sem mensagem.** Capture `window.onerror` e mostre algo legível.
- **Conta com o tamanho da tela feita uma vez só.** No quadro que nasce com zero, `escala = altura / 720` dá 0, a divisão por ela dá infinito, e a câmera vira `NaN` para sempre, sem erro no console. Acontece até com o tamanho escrito na página: com a máquina ocupada, 4 de 40 quadros de outro site nasceram com zero (medido no Chromium em 31/12/2026). Leia o tamanho a cada quadro ou em `ResizeObserver`, e use `Math.max(1, …)` antes de dividir. Um `while` que soma até encher a largura nunca acaba.
- **`navigator.getGamepads()` e `localStorage` lançam erro quando o portal os proíbe.** Dentro do laço, o erro para o jogo. Ponha os dois em `try`, até o nome `localStorage` sozinho, e siga sem controle e sem recorde.
- **Teclas que rolam a página** dentro do quadro do portal.
- **Biblioteca carregada de CDN.** Inclua no build.
- **Chave de API no JavaScript** é pública. Ponha um servidor no meio.

## Skills vizinhas

`ci-builds` publica sozinho. `threejs-workflow` prepara o build. `game-telemetry` mostra quantos chegam a jogar.
