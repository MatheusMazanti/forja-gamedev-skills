# forja-unity

Só o que é exclusivo da Unity: testes e builds no CI, Addressables com tamanho do build e multiplayer com Netcode.

*In English:* Unity projects: tests and builds on CI, Addressables and build size, and Netcode for GameObjects. Independent project, not affiliated with Unity Technologies. The skills are written in Brazilian Portuguese; Claude reads them and answers in your language.

## Peça assim

- "Os testes passam no editor e falham no servidor. Por quê?"
- "Meu build de celular ficou com 400 MB. Como diminuo?"
- "O objeto de rede aparece no host e não aparece no cliente."

O agente escolhe a skill pela descrição. Não precisa decorar nome nenhum.

## Skills

| Skill | O que faz |
|---|---|
| [`unity-addressables-build-size`](skills/unity-addressables-build-size/SKILL.md) | Emagrece o build da Unity medindo antes de cortar, e usa Addressables para carregar e soltar conteúdo sem deixar memória presa. |
| [`unity-netcode`](skills/unity-netcode/SKILL.md) | Monta multiplayer na Unity com Netcode for GameObjects, com servidor que manda, previsão no cliente, RPC e NetworkVariable no lugar certo e partida por código. |
| [`unity-tests-ci`](skills/unity-tests-ci/SKILL.md) | Escreve testes de Edit Mode e Play Mode na Unity e monta o CI no GitHub Actions, com GameCI ou Unity CLI, licença em segredo, cache e build para web e Windows. |

## O que este plugin roda

São textos, exemplos de código e scripts que funcionam no seu computador, chamados pelo agente ou por você. Não há hook, servidor MCP nem telemetria, e nenhum script envia dados para fora.

## Instalar

```text
/plugin marketplace add MatheusMazanti/forja-gamedev-skills
/plugin install forja-unity@forja
```

Parte da [Forja](https://github.com/MatheusMazanti/forja-gamedev-skills), biblioteca de criação de jogos. Licença MIT. Achou um erro? [Abra uma issue](https://github.com/MatheusMazanti/forja-gamedev-skills/issues).
