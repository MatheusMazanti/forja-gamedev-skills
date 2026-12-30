# Soft shadows no three.js

**Prova:** executado no three.js 0.188, na demo (`demo/demo.js`): sombra na pista, borda macia, comprimento da sombra, listras no terreno e tremor da borda com o jogador a 5 e a 20 m/s.

## Ligar a sombra (testado na demo)

```js demo/demo.js#sombra
renderer.shadowMap.enabled = true;
sol.castShadow = true;
for (const o of objetos) o.traverse((m) => { m.castShadow = m.receiveShadow = true; }); // em cada malha: marcar só o grupo não vale
chao.receiveShadow = true;     // sem estas duas linhas não aparece sombra nenhuma, e sem aviso
sol.shadow.mapSize.set(2048, 2048);
Object.assign(sol.shadow.camera, { left: -18, right: 18, top: 18, bottom: -18, near: 1, far: 60 });
sol.shadow.radius = 4;         // em texels de 1,8 cm: a borda medida tem 10 cm
sol.shadow.normalBias = 0.08;  // em metros: perto de (radius + 1) × texel
scene.add(sol.target);         // sem isto, mover o alvo não tem efeito
const paraOSol = sol.position.clone().normalize();
acompanhar(THREE, sol, jogador.position, paraOSol); // repita a cada quadro
```

`sol` é a `DirectionalLight`, com `position` na direção do sol. `objetos` é a lista do que faz sombra, `chao` só recebe, e `jogador` é quem a câmera de sombra segue.

- O tipo padrão, `PCFShadowMap`, já tem borda suave. O `PCFSoftShadowMap` de tutoriais antigos saiu: a 0.188 avisa no console e usa o PCF.
- A câmera de sombra é lida quando o mapa nasce, no primeiro quadro com sombra. Se mudar `left`, `right`, `top` ou `bottom` depois disso, chame `sol.shadow.camera.updateProjectionMatrix()`, ou o enquadramento antigo continua.

## Acompanhar o jogador (testado na demo)

Para a borda não tremer, arredonde a posição nos eixos da câmera de sombra e chame a função a cada quadro:

```js demo/demo.js#acompanhar
/** Leva a câmera de sombra até o jogador em passos inteiros de texel, medidos nos eixos dela. paraOSol é unitário. */
export function acompanhar(THREE, sol, jogador, paraOSol, distancia = 30) {
  const { camera: cam, mapSize } = sol.shadow, largo = (cam.right - cam.left) / mapSize.width, alto = (cam.top - cam.bottom) / mapSize.height;
  const direita = new THREE.Vector3(0, 1, 0).cross(paraOSol).normalize(), cima = paraOSol.clone().cross(direita);
  const alvo = new THREE.Vector3(); // a grade de texels fica presa ao mundo, e a borda da sombra não muda de texel
  for (const [eixo, texel] of [[direita, largo], [cima, alto], [paraOSol, largo]]) alvo.addScaledVector(eixo, Math.round(jogador.dot(eixo) / texel) * texel);
  sol.target.position.copy(alvo);
  sol.position.copy(alvo).addScaledVector(paraOSol, distancia);
}
```

Arredondar nos eixos X e Z do mundo não resolve, porque o texel da sombra está inclinado com o sol. Medido na demo, com a câmera do jogo parada: nos eixos do mundo a borda desvia até 0,5 texel e 1.055 pixels piscam por quadro; nos eixos da luz o desvio é 0,00 a 5 e a 20 m/s, e só mudam 55 pixels, todos na beira do mapa. Com o sol exatamente a pino a conta falha: incline-o 1°.

A cobertura pode ser mais larga que alta, para gastar melhor o mapa. O texel deixa de ser quadrado, e por isso a função mede um passo para cada eixo. Com um passo só, uma cobertura de 36 × 28 m desviaria 0,43 texel, e 436 pixels piscariam por quadro.

A `distancia` precisa pôr a câmera de sombra atrás dos objetos altos do lado do sol, com `far` no dobro dela. Curta demais, o `near` corta a copa de uma árvore, e a sombra dela pisca no meio da pista enquanto o jogador anda. Na demo, com pinheiros de até 11 m, 20 m é pouco e 30 m basta.

## Só no three.js

- **Mundo aberto:** prefira `SunLight` (`three/addons/lights/SunLight.js`), que já traz cascatas; ela não serve para cena pequena.
- **Sombra cortada em linha reta:** veja o que a câmera de sombra enxerga com `THREE.CameraHelper(sol.shadow.camera)`.
- **Listras só no terreno, na folha ou no tecido:** com material de um lado só, o three.js desenha no mapa as faces de trás, e objeto fechado não ganha listra. Com `DoubleSide`, ganha. Na demo, um terreno assim ficou 92% listrado com `normalBias` de 3 cm e limpo com 8 cm.
- **`far` curto demais:** a sombra do que está mais longe do sol some. Na demo, com 25 m, sumiu quase toda. O excesso não custa: `near` em 0,01 e `far` em 5000 deram as mesmas medidas que 1 e 60.
- **Folha ou cerca com transparência:** `alphaTest` no material.
