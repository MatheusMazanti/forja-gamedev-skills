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

> Prepare **[jogo]** para o **[itch.io]**: build com caminhos relativos, tela de carregamento com progresso, som só depois do primeiro toque, pausa ao perder o foco e tela cheia. Primeira ação com no máximo **[10 MB]** baixados; o resto carrega durante o menu. Rode `scripts/conferir_build.py dist --itch`, corrija e me entregue o zip. Não publique: eu faço o upload.

## Como fazer

1. **Caminhos relativos.** No Vite, `base: './'`. Em portal, o jogo roda dentro de uma subpasta.
2. **Confira o build:**

```bash
python3 scripts/conferir_build.py dist --itch
```

O script acusa `index.html` fora da raiz, caminho absoluto, arquivo que não existe, maiúscula trocada, limites do itch.io, dependência de outro site, `localhost` esquecido, mapa de código e chave secreta.

3. **Separe o carregamento.** O mínimo para o menu primeiro; o resto enquanto a pessoa lê.
4. **Comece com um toque.** Ele libera o som e a tela cheia, que o navegador bloqueia sem gesto.
5. **Teste em janela anônima, no celular e com rede lenta** (DevTools → Network → 3G).
6. **Faça o zip do conteúdo da pasta,** não da pasta.

## itch.io

Limites relatados por guias de 2026, que não confirmamos na página oficial: 1.000 arquivos, 500 MB extraídos, 200 MB por arquivo e caminho de até 240 caracteres. Se o envio for recusado, confira a documentação deles.

- `index.html` na raiz do zip.
- Build com threads (Godot ou Unity com `SharedArrayBuffer`) precisa da opção de suporte a `SharedArrayBuffer` nas configurações do projeto. Ela muda o domínio do jogo, e o que estava salvo no navegador se perde. No Godot, prefira exportar sem threads.
- Para enviar por comando: `butler push dist usuario/jogo:html5`.

## Site próprio

- Sirva `.wasm` como `application/wasm`, com brotli ou gzip.
- Cache longo para arquivos com hash no nome, e curto para o `index.html`.
- Threads exigem os cabeçalhos `Cross-Origin-Opener-Policy: same-origin` e `Cross-Origin-Embedder-Policy: require-corp`.

## Verifique

- O script passa sem ERRO.
- Primeira ação em menos de 10 segundos em rede 4G comum.
- Trocar de aba pausa jogo e som. Voltar funciona.
- Girar o celular não corta a tela. No iPhone, o som sai.
- O save sobrevive a fechar o navegador, ou o jogo avisa que não.

## Armadilhas

- **Página branca sem mensagem.** Capture `window.onerror` e mostre algo legível.
- **Teclas que rolam a página** dentro do quadro do portal.
- **Biblioteca carregada de CDN.** Inclua no build.
- **Chave de API no JavaScript** é pública. Ponha um servidor no meio.

## Skills vizinhas

`ci-builds` publica sozinho. `threejs-workflow` prepara o build. `game-telemetry` mostra quantos chegam a jogar.
