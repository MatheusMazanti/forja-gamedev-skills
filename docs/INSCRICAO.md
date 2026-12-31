# Inscrever a Forja no diretório de plugins do Claude

A inscrição é feita por uma pessoa, com login na conta dela. Este roteiro traz tudo pronto para colar. As regras foram lidas em 30/12/2026 em [Submit your plugin](https://claude.com/docs/plugins/submit) e [Pre-submission checklist](https://claude.com/docs/plugins/pre-submission-checklist).

## Antes

1. **O código precisa estar no ramo `main`** do GitHub, porque é dele que o diretório lê.
2. **A conta do Claude precisa ser paga** (Pro, Max, Ultra, Team ou Enterprise). Em Team e Enterprise, só o dono da organização inscreve.
3. **Conecte o GitHub** à conta do Claude. O portal confere se você pode escrever no repositório.

## A inscrição

Cada plugin é uma inscrição, e o limite é de **10 a cada 24 horas**, contando rascunhos. São 16: faça 10 em um dia e 6 no outro. O `forja-completa` fica de fora, porque ele só instala os outros a partir do nosso repositório.

Abra [claude.ai/directory/manage](https://claude.ai/directory/manage), escolha **Submit new** e depois **Plugin bundle**. Em cada uma:

| Passo | O que pôr |
|---|---|
| **Repository** | `MatheusMazanti/forja-gamedev-skills` |
| **Plugin path** | uma linha da lista abaixo |
| **Branch or tag** | deixe vazio: ele segue o `main` |
| **Validate** | clique e espere. Se reclamar de algo, copie a mensagem para o agente consertar |
| **Listing details** | só confira: nome, descrição, ícone e README vêm do repositório |
| **Data handling**: lê ou guarda dados pessoais? | não |
| **Data handling**: envia dados a outros serviços? | não |
| **Data handling**: por quanto tempo guarda? | não guarda nada |
| **Data handling**: é feito para menores de 18? | não |
| **Compliance** | o seu e-mail e os quatro avisos. Leia antes de marcar: quem aceita é você |
| **How new versions reach the directory** | **Scheduled check only** é o mais simples |

Ordem sugerida, da mais útil para quem chega:

```text
plugins/forja-nucleo
plugins/forja-gameplay
plugins/forja-engines
plugins/forja-design
plugins/forja-2d
plugins/forja-performance
plugins/forja-qualidade
plugins/forja-lancamento
plugins/forja-materiais
plugins/forja-iluminacao
```

No segundo dia:

```text
plugins/forja-efeitos
plugins/forja-geometria
plugins/forja-audio
plugins/forja-ferramentas
plugins/forja-unity
plugins/forja-unreal
```

## O que esperar

- **`forja-unity` e `forja-unreal` podem demorar.** Nome que lembra marca conhecida vai para revisão de uma pessoa. A descrição já diz que o projeto é independente. Se pedirem outro nome, avise o agente: ele muda antes de o plugin ir ao ar, porque depois o nome não muda mais.
- **`forja-audio` e `forja-performance` também,** porque trazem arquivos de teste em `.ogg` e `.ktx2`, que o validador não abre.
- **Os textos estão em português.** Não há regra de idioma nas páginas lidas. Cada README tem um resumo em inglês para quem revisa.
- **"Approved" ainda não é "publicado".** Na primeira versão, volte ao portal e clique em **Publish**.
- **Depois,** toda versão nova do `main` é conferida de novo, e a antiga fica no ar até lá.

## Conferir antes de enviar

```bash
for p in plugins/*/; do claude plugin validate --profile directory --strict "$p"; done
```

## Página do GitHub

No repositório, clique na engrenagem ao lado de **About** e cole.

Descrição:

```text
Skills que ensinam agentes de IA a criar jogos em Godot, Unity, Unreal, navegador e Roblox. Plugins para Claude Code, Cursor e Codex. Skills that teach AI agents to make games.
```

Tópicos:

```text
gamedev, game-development, agent-skills, claude-code, claude-code-plugin, ai-agents, godot, unity, unreal-engine, threejs, phaser, roblox, pixel-art, portuguese
```
