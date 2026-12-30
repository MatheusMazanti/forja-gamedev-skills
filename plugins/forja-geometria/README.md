# forja-geometria

Modelos e mundo: malha de destaque, instancing, geração procedural, animação, Blender por script e pipeline de assets 3D.

*In English:* 3D geometry: hero meshes, instancing, procedural generation, 3D asset pipeline, scripted Blender and character animation. The skills are written in Brazilian Portuguese; Claude reads them and answers in your language.

## Peça assim

- "O modelo que a IA gerou veio torto e com 800 mil triângulos. Arruma?"
- "Quero uma arquibancada cheia de gente sem travar."
- "A animação de correr muda para parado de um jeito muito seco."

O agente escolhe a skill pela descrição. Não precisa decorar nome nenhum.

## Skills

| Skill | O que faz |
|---|---|
| [`asset-pipeline-3d`](skills/asset-pipeline-3d/SKILL.md) | Leva modelos 3D do Blender, de loja ou de gerador de IA até a engine com escala, eixo, pivô, nomes e peso certos, e traz um script que reprova GLB com defeito. |
| [`blender-automation`](skills/blender-automation/SKILL.md) | Roda o Blender por script, sem abrir a janela, para exportar uma pasta de .blend com LOD, renderizar ícones com fundo transparente e relatar defeitos de modelo. |
| [`character-animation`](skills/character-animation/SKILL.md) | Faz personagens se moverem com peso, com máquina de estados, transições, pés que não patinam, IK em rampa e animação procedural quando não há clipes. |
| [`high-poly-hero`](skills/high-poly-hero/SKILL.md) | Gasta polígonos onde o olho está, na silhueta, nos chanfros e no recorte de peças do objeto principal, com orçamento por tamanho na tela. |
| [`procedural-generation`](skills/procedural-generation/SKILL.md) | Gera mapas, cidades, masmorras e fases a partir de uma semente, com regras, validação automática de que dá para jogar e o mesmo resultado em qualquer máquina. |
| [`procedural-instancing`](skills/procedural-instancing/SKILL.md) | Povoa ruas, florestas e fachadas com milhares de peças variadas em poucas chamadas de desenho, usando InstancedMesh ou MultiMesh e regras de distribuição. |

## O que este plugin roda

São textos, exemplos de código e scripts que funcionam no seu computador, chamados pelo agente ou por você. Não há hook, servidor MCP nem telemetria, e nenhum script envia dados para fora.

## Instalar

```text
/plugin marketplace add MatheusMazanti/forja-gamedev-skills
/plugin install forja-geometria@forja
```

Parte da [Forja](https://github.com/MatheusMazanti/forja-gamedev-skills), biblioteca de criação de jogos. Licença MIT. Achou um erro? [Abra uma issue](https://github.com/MatheusMazanti/forja-gamedev-skills/issues).
