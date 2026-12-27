---
name: level-design
description: Projeta fases com medidas tiradas do personagem, ensino sem texto, ritmo de tensão e descanso e caminho legível, com um script que calcula vãos e alturas possíveis. Use quando a fase é confusa, monótona, injusta, tem pulo impossível, ou quando pedirem "level design", "layout", "blockout", "mapa" ou "ritmo".
metadata:
  forja-origem: complementar
  forja-verificacao: script
---

# Level design

Fase é uma sequência de perguntas ao jogador, da mais fácil à mais difícil, feitas com espaço. Começa em caixas cinza e em medidas: sem saber quanto o personagem pula, todo vão é um chute.

## Quando usar

- O movimento está fechado e é hora de criar lugares.
- As pessoas se perdem, se entediam ou acham injusto.

**Não é esta skill:** fases por semente (`procedural-generation`); força dos inimigos (`difficulty-balance`); mapa aberto e vegetação (`terrain3d`).

## Peça assim

> Crie o blockout de **[fase 2]** para **[plataforma 2D]** com os números do meu controlador. Rode `scripts/alcance.py` e use 50% do alcance para ensinar, 70% no normal e 90% só em caminho opcional. Tema: **[plataforma que cai]**. Quatro tempos: apresenta em segurança, desenvolve, vira do avesso, conclui. Entregue o mapa em texto e uma linha por sala dizendo o que ela pergunta.

## Como fazer

1. **Tire as medidas.** O script transforma velocidade e pulo em vãos:

```bash
python3 scripts/alcance.py --velocidade 220 --altura 72 --subida 0.36 --queda 0.28 --bloco 16
```

Com esses números, o limite no mesmo nível é de 8,8 blocos. Vão de ensino: 4,4. Normal: 6,2. Difícil: 7,9.

2. **Uma ideia por fase,** em quatro tempos: apresentar sem risco, desenvolver, surpreender, concluir.
3. **Ensine pelo espaço.** O primeiro contato acontece onde errar não mata, e com a resposta à vista.
4. **Mostre o destino cedo.** Torre, luz, porta: o jogador precisa saber para onde vai antes de saber como.
5. **Alterne tensão e descanso.** Depois de um pico, 10 a 20 segundos sem ameaça.
6. **Guie sem seta:** luz, contraste, moeda, linha do chão, inimigo olhando para lá.
7. **Dê volta ao caminho.** Atalho que se abre para um lugar conhecido é melhor que corredor longo.
8. **Jogue em cinza até funcionar.** Só então arte.

## Folha da fase

```markdown
Ideia: plataforma que cai. Duração: 90 s. Checkpoints: 2.
| Sala | Pergunta ao jogador | Risco | Emoção |
|---|---|---|---|
| 1 | percebe que ela treme? | nenhum, chão embaixo | curiosidade |
| 2 | atravessa sem parar? | volta 5 s | ritmo |
| 3 | usa a queda para descer? | volta 10 s | surpresa |
| 4 | combina com inimigo? | checkpoint | domínio |
```

## Medidas em 3D

Personagem de 1,8 m: porta de 1,2 × 2,2 m, corredor de 2 a 3 m, cobertura baixa de 1,0 m e alta de 2 m, degrau de 20 cm. Em terceira pessoa, aumente de 20 a 30% por causa da câmera.

## Verifique

- Alguém completa sem você falar.
- Marque onde a pessoa para por mais de 5 s. Era para parar ali?
- Todo vão fica abaixo do limite do script; os obrigatórios, abaixo de 75%.
- Uma captura da entrada de cada sala mostra a saída ou o objetivo.

## Armadilhas

- **Perigo fora da tela:** pulo para o desconhecido é adivinhação.
- **Checkpoint antes de diálogo ou caminhada longa** repetidos a cada morte.
- **Espaço enorme e vazio.** Reduza até sentir que faltou, e volte um pouco.
- **Você conhece a fase.** Sua opinião sobre a dificuldade não vale mais.

## Skills vizinhas

`character-controller` fornece os números. `onboarding-tutorial` cuida dos primeiros minutos. `human-playtest` mostra onde travam.
