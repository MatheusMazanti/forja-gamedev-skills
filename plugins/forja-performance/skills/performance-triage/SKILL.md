---
name: performance-triage
description: Descobre por que o jogo está lento antes de otimizar, separando CPU, GPU, memória e build, e aponta a técnica certa. Use sempre primeiro quando disserem "tá travando", "lag", "FPS baixo", "engasga", "esquenta o celular", "demora para carregar", "build enorme" ou "ajustar a qualidade sozinho".
metadata:
  forja-origem: complementar
  forja-verificacao: script, godot, unity
---

# Performance triage

"Corrija o lag" não diz nada para uma IA nem para uma pessoa, e aplicar doze técnicas às cegas também não resolve. Cada uma ataca um gargalo específico, e só o gargalo atual muda o FPS. Dez minutos de medição economizam dias.

## Quando usar

- Antes de qualquer otimização, sem exceção.
- Depois de cada otimização, para achar o próximo gargalo.

**Não é esta skill:** o problema já foi medido e tem nome (vá direto à técnica na tabela abaixo); build ou memória demais em projeto Unity (`unity-addressables-build-size`).

## Peça assim

> O jogo roda a **[25 FPS]** em **[aparelho]** na cena **[X]**. Não otimize ainda. Grave **[30 s]** de tempos de quadro, rode `scripts/quadros.py`, faça os testes de CPU contra GPU e me diga: qual é o gargalo, quantos milissegundos faltam cortar, qual técnica ataca isso e quanto espera ganhar. Uma mudança por vez, com medida antes e depois.

## Como fazer

1. **Pergunte o que é "travar":** lento o tempo todo, engasga, piora com o tempo ou fecha sozinho. Cada um se mede de um jeito, e jogo que fecha sozinho costuma ser memória ou erro, não FPS. Depois **fixe o cenário:** mesmo aparelho, build de lançamento, mesma cena, mesmo caminho de câmera. Medir no editor engana.
2. **Trabalhe em milissegundos.** 60 FPS são 16,7 ms por quadro; 30 FPS são 33,3 ms. Ir de 60 para 50 FPS custa 3,3 ms; de 20 para 15 custa 16,7 ms.
3. **Olhe o p99, não a média.** Média de 60 FPS com engasgos parece pior que 40 constantes.
4. **Rode o script** nos tempos gravados. Ele separa cinco casos: lento o tempo todo (mediana acima do orçamento), lento em parte do tempo (p95), picos (p99), engasgos e piora gradual.
5. **Descubra quem segura o quadro** com testes que levam segundos:

| Teste | Se o tempo cair muito | Gargalo |
|---|---|---|
| Renderizar com metade da resolução | sim | GPU, pixels |
| Mesma resolução, esconder metade dos objetos | sim | CPU (chamadas) ou vértices |
| Trocar todos os materiais por cor lisa | sim | shader ou textura |
| Desligar sombras | sim | segunda passada da cena |
| Desligar pós-processamento | sim | passes de tela |
| Pausar a lógica, manter o desenho | sim | CPU, código do jogo |
| Nenhum muda | | espera por VSync, rede ou disco |

6. **Aplique uma técnica**, meça de novo e registre.

## Qual técnica usar

| Sintoma medido | Skill |
|---|---|
| Chamadas de desenho demais (mais de 1 a 2 mil no PC, 100 a 300 em celular) | `draw-call-batching`, `procedural-instancing` |
| Desenha o que está fora da tela | `frustum-culling` |
| Desenha o que está atrás de parede | `occlusion-culling` |
| Triângulos menores que pixels ao longe | `level-of-detail`, `billboard-impostors` |
| Muitas luzes dinâmicas em cenário fixo | `light-baking` |
| Engasgo toda vez que cria objetos | `object-pooling` |
| Engasgo só na primeira vez que um efeito aparece | shader compilado na hora: desenhe um de cada efeito atrás da tela de carregamento (veja `object-pooling`) |
| Memória de vídeo estourada | `texture-compression` |
| Malhas pesadas no download | `mesh-quantization` |
| JavaScript grande | `tree-shaking` |
| Muitas imagens únicas | `trim-sheets` |
| Áudio ou mapa pesados | `audio-synthesis`, `procedural-generation` |

Os limites de chamadas são pontos de partida; dependem do aparelho e do custo de cada uma.

## Qualidade automática

Otimizar serve ao aparelho que você tem na mão. Para os outros, principalmente em jogo aberto por link, o jogo mede o próprio tempo de quadro e troca o nível da imagem. Adivinhar pelo nome da placa erra; medir, não.

1. **Faça de 2 a 4 níveis em uma tabela só.** Cada um muda, nesta ordem de ganho: densidade de pixels, passes de tela, mapa de sombra e quantidade de enfeite. O herói, o perigo e a cor da cena ficam iguais em todos.
2. **Comece no meio;** no celular, no mais leve. Guarde o nível achado, e a próxima visita já começa nele.
3. **Desça rápido.** A cada 1,5 s, se um quarto dos quadros passou de 1,25 vez o orçamento (20,8 ms a 60 FPS), desce um nível. A mediana não serve: com 30% dos quadros atrasados, ela ainda diz 16,7 ms.
4. **Suba com cuidado.** Só depois de três medidas seguidas com 9 em cada 10 quadros até 1,11 vez o orçamento (18,5 ms). Com VSync a folga não aparece, então subir é uma tentativa.
5. **Não oscile.** O nível que engasgou não volta nesta sessão. É essa linha que impede o vaivém.
6. **Meça só com a partida andando.** Recomece a medida na volta da pausa e pule os quadros logo depois da troca, que compilam shader.
7. **A escolha da pessoa vence.** Ponha nas opções "auto" e os níveis pelo nome.

Os limites são pontos de partida. Medido em `scripts/qualidade.mjs`, com aparelhos simulados: o forte sobe aos 4,6 s, o fraco vai do nível 2 ao 0 em 3,4 s, e o que fica entre dois níveis faz duas trocas e para, em 10 minutos. O código está em `web.md` e `godot.md`, na tabela abaixo.

## Código

Cada engine tem o jeito dela de gravar os tempos de quadro. O arquivo é o mesmo: um tempo em ms por linha, ou uma planilha com ele na primeira coluna numérica. Abra só o da sua:

| Sua engine | Abra | Prova |
|---|---|---|
| Navegador, com three.js: gravador e qualidade automática | [references/web.md](references/web.md) | executado |
| Unity: gravador que roda no celular, teste das metades automático e o que olhar no Profiler | [references/unity.md](references/unity.md) | compila e a lógica foi testada; não rodou no editor |
| Godot: contadores, tempo de quadro e qualidade automática | [references/godot.md](references/godot.md) | executado |
| Unreal | sem arquivo: `stat unit` mostra Game, Draw e GPU; o maior é o gargalo. Detalhe com Unreal Insights | não executado aqui; confirme na sua versão |

### Ler o arquivo com `quadros.py` (testado em `scripts/quadros.py --teste`)

```bash
python3 scripts/quadros.py tempos.csv --alvo 60
```

Com VSync, os tempos vêm em múltiplos do intervalo do monitor (16,7 ms a 60 Hz): o quadro perdido aparece, a folga não. O script aceita 0,5 ms acima do orçamento, para não chamar de lento um jogo cravado em 60 FPS. Se a mediana e a média estão as duas coladas no orçamento, ele aceita 21% do orçamento, no máximo 3,5 ms, porque é a oscilação normal do VSync: um quadro atrasado é seguido de um adiantado (em 895 quadros do Chromium a 60 Hz, o p99 ficou 2,4 ms acima). Isso dá 3,5 ms a 60 FPS e 1,75 ms a 120; acima de 60 Hz, a fatia é ponto de partida. Com a mediana colada, o script avisa que não dá para ver a folga: meça-a no profiler da engine.

## Verifique

- O relatório diz gargalo, número antes, número depois e aparelho.
- O ganho aparece no p99, não só na média.
- A imagem não piorou: compare capturas (`visual-regression`).
- Com qualidade automática, trave o jogo de propósito por 3 s: a imagem desce. Tire a trava e jogue 1 minuto: ela não fica trocando.

No repositório da Forja (a pasta `bancada/` não vem com o plugin): `node bancada/scripts.mjs performance-triage`, `node bancada/godot.mjs performance-triage` e `node bancada/csharp.mjs performance-triage`.

## Armadilhas

- **Otimizar o que é fácil** em vez do que é o gargalo. Cortar triângulos não ajuda quando o limite são os pixels.
- **Medir com ferramentas abertas ou em máquina de desenvolvimento.** O jogador não tem essa placa.
- **Celular esquenta** e reduz a frequência depois de alguns minutos. Meça 10 minutos, não 10 segundos.
- **Limite de quadros com cara de lentidão.** Tempo cravado em 33,3 ms o jogo inteiro pode ser só o limite de FPS, e aí nenhuma otimização muda nada. Confira o limite antes de cortar: a Unity começa em 30 no celular (não executado aqui; confirme na sua versão).
- **Trocar de nível deixa sobra na placa.** O nível novo aparece mais rápido que o antigo some: confira a memória de vídeo depois de 4 trocas (`threejs-workflow` diz o que cada `dispose()` esquece).
- **Copiar números de vídeo.** "16 para 60 FPS" vale para aquela cena e aquele aparelho.

## Skills vizinhas

Todas as de `forja-performance` partem daqui. `threejs-workflow` traz um jogo pronto com os três níveis e a troca automática ligados. `automated-playtest` repete o caminho de medição a cada versão.
