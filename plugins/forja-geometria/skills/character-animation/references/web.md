# Character animation no navegador (three.js)

**Prova:** as contas de `scripts/ik.mjs` foram executadas no Node, com esta ligação e um boneco de mentira. A cena com o `AnimationMixer`, não executada aqui; confirme na sua versão.

[scripts/ik.mjs](../scripts/ik.mjs) traz três funções: `doisOssos` (IK em um plano, com pontos `[x, y]`, que para um pouco antes da perna reta), `passada` e `suavizar` (mistura que não depende do FPS). Para chamá-las no jogo:

```js scripts/ik.mjs#uso
function atualizar(boneco, dt) { // uma vez por quadro
  const p = doisOssos(boneco.quadril, boneco.peNoChao, 0.45, 0.42, 1); // comprimento da coxa e da canela, em metros
  boneco.coxa.rotation.z = p.angulos[0];                  // 0 aponta para +x, o lado para onde o osso foi desenhado
  boneco.canela.rotation.z = p.angulos[1] - p.angulos[0]; // a canela é filha da coxa: gira só a diferença
  boneco.acao.setEffectiveTimeScale(passada(boneco.velocidade, 1.5)); // AnimationAction do three.js, clipe feito a 1,5 m/s
  boneco.mistura = suavizar(boneco.mistura, boneco.alvo, 0.08, dt);   // em 0,08 s, metade do caminho
}
```

## Transições

Não executado aqui; confirme na sua versão. `AnimationMixer`, `acao.crossFadeTo(outra, 0.12)`, e `mixer.update(dt)` todo quadro, antes de `atualizar`: o IK vem depois do clipe, senão o clipe apaga o giro.

## Só no navegador

- **Osso exportado com outro repouso.** `rotation.z = p.angulos[0]` supõe um osso desenhado para +x. Em modelo de GLTF, guarde a rotação de repouso e some o ângulo a ela.
- **Aba em segundo plano** devolve um `dt` de segundos na volta. Limite a 0,1 s antes de chamar `mixer.update`.
