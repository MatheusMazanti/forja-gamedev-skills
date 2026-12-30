---
name: object-pooling
description: Reaproveita balas, faíscas, inimigos e textos de dano em vez de criar e destruir, eliminando engasgos de coleta de lixo e de instanciação. Use quando o jogo engasga ao atirar ou explodir, em bullet hell e survivors-like, ou quando pedirem "object pool", "piscina de objetos" ou "garbage collector".
metadata:
  forja-origem: reel
  forja-fontes: lag
  forja-verificacao: script, godot, unity
---

# Object pooling

Criar um inimigo no meio da ação aloca memória, monta componentes e, mais tarde, cobra a limpeza. A piscina faz isso no carregamento: guarda objetos prontos, empresta e recebe de volta. O ganho é um quadro estável, não uma média maior.

## Quando usar

- Coisas que nascem e morrem às dezenas por segundo.
- `performance-triage` mostrou engasgos regulares, ou no instante do disparo.

**Não é esta skill:** partículas só visuais (`particles`, que nem cria objetos); lentidão constante (`draw-call-batching`).

## Peça assim

> Crie uma piscina para **[faíscas]** com **[300]** objetos, criados no carregamento. Função de limpeza que zera todo o estado: posição, velocidade, vida, alvo, cor, temporizadores e sinais. Devolver duas vezes não pode guardar o mesmo objeto em dobro. Registre o pico de uso e quantas vezes a piscina faltou. Mostre os engasgos antes e depois, no mesmo teste.

## Como fazer

1. **Engasga em todo tiro, ou só no primeiro?** Só no primeiro, costuma ser o shader, compilado na hora em que o efeito aparece na tela. A piscina não resolve, porque guarda os objetos sem desenhar: atrás da tela de carregamento, desenhe um de cada efeito diante da câmera por um quadro. Em todo tiro, siga os passos.
2. **Meça o pico.** Tamanho = nascimentos por segundo × vida em segundos, mais 20%. Dez por quadro a 60 FPS, vivendo 0,5 s, são 300 vivos, ou 360 com a folga.
3. **Crie tudo no carregamento**, atrás da tela de abertura.
4. **Escreva a limpeza primeiro.** Quase todo defeito de piscina é estado antigo: inimigo que nasce com a vida ou o alvo do anterior.
5. **Desative de verdade:** fora da física, do desenho e da atualização.
6. **Decida a falta** antes que ela aconteça, com a tabela abaixo.
7. **Confirme o ganho.** Em objeto pequeno, a linguagem já é rápida. Multiplique os nascimentos por quadro pelo custo de cada um antes de escrever a piscina.

## Código

O código fica em um arquivo por engine. Abra só o do seu projeto:

| Sua engine | Abra | Prova |
|---|---|---|
| Godot | [references/godot.md](references/godot.md) | executado |
| JavaScript, com qualquer biblioteca | [references/web.md](references/web.md) | executado |
| Unity | [references/unity.md](references/unity.md) | compila e a lógica foi testada; não rodou no editor |
| Unreal | sem arquivo: atores são caros, então prefira componentes instanciados ou Niagara; se precisar de ator, desligue colisão, tick e visibilidade | não executado aqui; confirme na sua versão |

Em qualquer uma, são quatro operações:

```text
criar tudo   no carregamento, já desligado
pegar        se não há livre, aplica a política da falta; põe no lugar, zera o estado e liga
devolver     se já está guardado, ignora ou reclama; senão, desliga e guarda
contar       em uso, pico e faltas
```

| Quando falta | O que acontece | Bom para |
|---|---|---|
| Crescer | cria na hora e registra | inimigo, item, tudo que muda o jogo; e o ajuste do tamanho |
| Reciclar o mais antigo | tira de cena o que saiu há mais tempo | faísca, marca de tiro, cápsula de bala: ninguém nota |
| Recusar | não nasce | efeito ao longe, número de dano repetido |

O ganho de cada quadro é `nascimentos no quadro × (custo de criar e destruir − custo de pegar e devolver)`. No Godot 4.8 medimos 90 µs contra 12 µs para um inimigo de 10 nós: com 5 por quadro, a piscina economiza 0,4 ms e raramente vale o trabalho; com 200 no mesmo quadro, são 10 ms só para nascer, contra menos de 2, e o engasgo some.

## Verifique

- Jogue 5 minutos com a política de crescer: o contador de faltas fica em zero, o de criados não sobe, e o pico diz o tamanho certo.
- Mate um inimigo congelado, envenenado e com alvo. O próximo que nascer precisa vir limpo.
- O p99 do tempo de quadro caiu, medido com `quadros.py` de `performance-triage`.

No repositório da Forja (a pasta `bancada/` não vem com o plugin): `node bancada/godot.mjs object-pooling`, `node bancada/scripts.mjs object-pooling` e `node bancada/csharp.mjs object-pooling`.

## Armadilhas

- **Usar depois de devolver:** a bala ainda guarda o inimigo que já virou outro. Compare um número de geração, ou limpe as referências.
- **Sinal ou listener conectado de novo a cada empréstimo:** o dano dobra a cada reuso.
- **Trilha e partícula presas ao objeto** riscam a tela ao reaparecer em outro lugar. Reinicie-as depois de mudar de lugar.
- **Temporizador fora do objeto:** quem marca "devolver daqui a 2 s" na arma devolve a vida seguinte da bala. Conte o tempo no próprio objeto.
- **Filho de quem morre:** a flecha cravada no inimigo é destruída com ele, e a piscina perde uma.
- **Piscina para tudo** ocupa memória sem motivo.

## Skills vizinhas

`performance-triage` diz se o engasgo é este. `particles` evita objetos. `game-architecture` define quem é dono da piscina.
