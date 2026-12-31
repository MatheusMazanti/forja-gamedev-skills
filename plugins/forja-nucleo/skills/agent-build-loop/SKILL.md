---
name: agent-build-loop
description: Define o ciclo do agente ao construir jogo, com passo pequeno, execução real, captura de tela, leitura de erros e só então a próxima mudança. Use em qualquer tarefa de implementação de jogo, quando o agente diz que terminou sem ter rodado, quebra o que funcionava, ou anda em círculos corrigindo o mesmo erro.
metadata:
  forja-origem: complementar
  forja-verificacao: conhecimento
---

# Agent build loop

Código de jogo que compila não quer dizer jogo que funciona. O personagem pode estar embaixo do chão, a câmera virada para o vazio e o console sem um erro. O agente precisa de olhos: rodar, capturar, ler e só então dizer que está pronto.

## Quando usar

- Toda vez que for implementar ou alterar algo que aparece ou se mexe.
- Uma correção trouxe outro defeito, pela segunda vez.

**Não é esta skill:** montar os testes automáticos (`automated-playtest`); encontrar a causa de um erro difícil (`bug-hunting`).

## Peça assim

> Implemente **[pulo duplo]** em passos que eu possa conferir. A cada passo: mude o mínimo, rode o jogo de verdade, capture a tela em **[3]** momentos, leia o console e me diga o que você viu na imagem, não o que esperava ver. Faça commit quando funcionar. Se a mesma correção falhar 2 vezes, pare, liste hipóteses e teste a mais provável com um log.

## Como fazer

1. **Escreva o resultado visível** antes do código: "ao apertar pulo no ar, sobe mais 2 m, uma vez por salto".
2. **Leia o que existe.** Procure quem já trata entrada, tempo e estado. Metade dos defeitos vem de um segundo sistema fazendo a mesma coisa.
3. **Mude pouco.** Uma ideia por vez, em até uns 100 linhas.
4. **Rode de verdade,** com o comando do projeto.
5. **Olhe.** Captura do antes, durante e depois da ação. Descreva a imagem.
6. **Leia o console inteiro.** Aviso ignorado hoje é defeito amanhã.
7. **Confira o vizinho.** O que mais usa o que você mudou?
8. **Commit** com o jogo funcionando. É o ponto de retorno.

## Como ver o jogo

| Projeto | Comando |
|---|---|
| Web (three.js, Phaser) | Chromium sem janela com Playwright: `page.screenshot()` depois de avançar N quadros |
| Godot, lógica | `godot --headless --fixed-fps 60 --script teste.gd` |
| Godot, imagem | rodar com janela (ou Xvfb) e salvar `get_viewport().get_texture().get_image()` |
| Unity (não executado aqui; confirme na sua versão) | `-batchmode -runTests` para lógica; captura em Play Mode com `ScreenCapture` |

Exponha um gancho de teste no jogo: avançar quadros, ler o estado, ir a um ponto. Ele precisa existir no build de teste e sumir do build publicado. Com Vite:

```js bancada
if (import.meta.env.MODE !== 'production') window.__jogo = {
  avancar: (n) => { for (let i = 0; i < n; i++) atualizar(1 / 60); desenhar(); },
  estado: () => ({ pos: jogador.pos.toArray(), noChao: jogador.noChao, vida: jogador.vida }),
};
```

| Comando | Para quê | `window.__jogo` |
|---|---|---|
| `npx vite` | desenvolver | existe |
| `npx vite build --mode teste` | testar o código minificado, com `automated-playtest` | existe |
| `npx vite build` | publicar | não existe: a condição vira `false` e o trecho sai do arquivo |

Conferido no Vite 8.4.6, abrindo os dois builds no Chromium. Não troque a condição por `import.meta.env.DEV`: ela é falsa em todo build, e o teste do pacote final fica sem gancho.

## Regras que evitam estrago

- **Duas falhas iguais:** pare de tentar e meça. Um log no ponto certo vale mais que a terceira tentativa.
- **Não apague o que não entende.** Pergunte ou procure no histórico.
- **Não simule sucesso.** Dado falso para "ver funcionando" precisa estar escrito no relatório.
- **Diga o que não testou.** "Não testei com controle" é informação útil.

## Verifique

- O relatório descreve o que aparece na captura.
- O jogo abre a partir do último commit.
- O que funcionava antes continua: rode a cena anterior também.

## Armadilhas

- **Tela preta "sem erros":** câmera dentro de um objeto, sem luz, ou o laço não começou. Pinte o fundo de rosa e adicione um cubo na origem.
- **Teste em aba escondida:** o navegador congela `requestAnimationFrame`. Avance os quadros por código.
- **Arquivo de cena editado à mão** com identificador repetido abre vazio. Valide abrindo na engine.

## Skills vizinhas

`automated-playtest` transforma a conferência em teste. `visual-regression` compara capturas. `project-memory` guarda comandos e decisões.
