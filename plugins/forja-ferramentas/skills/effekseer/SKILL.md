---
name: effekseer
description: Usa o editor livre Effekseer para explosões, magias, golpes e rastros em camadas, tocando o efeito em Godot, Unity, Unreal ou web. Use quando a explosão pede várias camadas sincronizadas, há um artista de VFX na equipe, ou quando pedirem "Effekseer", "efeito de magia", "slash" ou "VFX pronto".
metadata:
  forja-origem: reel
  forja-fontes: cinco-ferramentas
  forja-verificacao: fonte
---

# Effekseer

Effekseer é um editor de efeitos visuais de código aberto (MIT), com programa próprio e plugins para as engines. O efeito é desenhado fora do jogo, com linha do tempo e curvas, e tocado com uma linha de código. O editor é visual: um agente de IA integra e dispara os efeitos bem, mas não os desenha tão bem quanto uma pessoa olhando a tela.

## Quando usar

- Efeito com muitas camadas: clarão, anel, faísca, fumaça, distorção.
- O mesmo efeito precisa funcionar em mais de uma engine.
- Alguém da equipe vai desenhar, ou você vai partir dos exemplos que acompanham a ferramenta.

**Não é esta skill:** poeira, chuva, faísca simples (`particles`: o sistema nativo basta e não traz dependência); sentir o impacto (`game-feel`: som, pausa e tremor contam mais que o efeito).

## Peça assim

> Integre o Effekseer em **[projeto Godot 4]**: instale o plugin, importe **[explosao.efkefc]** e crie uma função `tocar_efeito(nome, posicao, escala)` que reaproveita emissores. Pré-carregue os efeitos no início da fase. Dispare em **[morte de inimigo]**. Limite de **[12]** efeitos simultâneos. Teste no renderizador que o jogo usa.

## Como fazer

1. **Decida se precisa.** Uma dependência nativa pesa em exportação e atualização. Para três efeitos simples, fique no sistema da engine.
2. **Instale o plugin.** No Godot, copie `addons/effekseer` da release de `EffekseerForGodot4` (1.80.7 em 27/12/2026) e ative em *Plugins*. O arquivo de extensão declara Godot 4.2 ou mais novo e traz binários para Windows, Linux, macOS, iOS, Android e web.
3. **Comece por um exemplo** e altere cor, escala e tempo.
4. **Componha pelo tempo:** clarão em 0 a 50 ms, forma principal até 200 ms, restos até 1 s. O jogador lê o clarão; o resto é acabamento.
5. **Pré-carregue.** O primeiro uso carrega texturas e trava um quadro.
6. **Reaproveite emissores** e limite os simultâneos.

## Código

### Godot 4 (conferido à mão, não executado na bancada)

Executado em 30/12/2026 no Godot 4.8, em Linux, com o plugin 1.80.7 compilado do código de [EffekseerForGodot4](https://github.com/effekseer/EffekseerForGodot4). A Forja não traz o plugin, então nenhum teste daqui repete isto sozinho: refaça a conferência quando mudar de versão.

```gdscript
var emissor := EffekseerEmitter3D.new()
emissor.effect = load("res://efeitos/explosao.efkefc")
emissor.autoplay = false      # vem ligado: junto com play(), o efeito toca duas vezes, uma por cima da outra
add_child(emissor)
emissor.play()                # para repetir, chame de novo no mesmo emissor
emissor.finished.connect(func(): print("terminou"))
# outros métodos: stop(), stop_root(), is_playing(), set_dynamic_input(i, valor), send_trigger(i)
```

`set_dynamic_input` recebe valores do jogo, como carga do golpe. `send_trigger` avança o efeito, por exemplo do carregamento para o disparo. Existe também `EffekseerEmitter2D`.

O que esse código fez com o efeito `ToonHit`, da demo do plugin, em Forward+, Mobile e Compatibility:

| Medida | Resultado |
|---|---|
| Aparece na tela | sim, nos três: de 15% a 17% dos pontos de uma tela de 640×360 mudam no pico |
| Chamadas de desenho | 6 com `autoplay` desligado; 12 com ele ligado e `play()` |
| Duração até `finished` | 1,9 s, um sinal por disparo |
| Repetir no mesmo emissor | funciona |

O pacote pronto da página de releases não foi testado, nem as outras plataformas. Em máquina sem editor aberto, como o CI, rode antes `godot --headless --path . --import`: sem a importação, o `.efkefc` não carrega.

### Outras engines (não executado aqui; confirme na sua versão)

Há plugins oficiais para Unity, Unreal e WebGL na organização do projeto. Confira a versão da engine suportada antes de adotar.

## Verifique

- Dispare 12 efeitos juntos e meça o quadro. Olhe a sobreposição de transparência.
- O primeiro disparo da fase não engasga.
- Exporte cedo para cada plataforma. Plugin nativo falha na exportação, não no editor.
- O efeito é lido em 0,2 s, com o jogo em movimento.

## Armadilhas

- **Efeito dobrado ou forte demais:** `autoplay` ligado e `play()` no mesmo emissor. São duas cópias, com o dobro de chamadas de desenho.
- **Efeito fora de escala:** o editor usa a própria unidade. Ajuste `scale` no emissor e padronize.
- **Tone mapping e bloom do jogo** mudam as cores do editor. Ajuste dentro da engine.
- **Pacotes de efeito baixados** têm licença própria, separada da licença MIT da ferramenta. Veja `asset-licensing`.

## Skills vizinhas

`particles` é a alternativa nativa. `game-feel` coordena o disparo com som e câmera. `object-pooling` guarda os emissores.
