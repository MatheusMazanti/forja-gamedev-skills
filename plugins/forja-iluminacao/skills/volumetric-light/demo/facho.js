// Facho barato de farol, poste e holofote: um cone de malha que soma luz, sem passe de tela.

// trecho: facho
/** Cone aditivo que parte da origem e aponta para +Z, como o lookAt espera. Medidas em metros; angulo, em radianos, é metade da abertura.
 *  chao é a altura do piso no mundo, e perto, a distância da câmera em que o facho chega à força inteira. Não use escala no objeto. */
export function criarFacho(THREE, { comprimento = 14, angulo = 0.2, boca = 0.1, cor = 0xffe0b0, forca = 0.6, chao = 0, perto = 4 } = {}) {
  const abre = Math.tan(angulo), cone = new THREE.CylinderGeometry(boca + abre * comprimento, boca, comprimento, 32, 1, true);
  cone.translate(0, comprimento / 2, 0).rotateX(Math.PI / 2); // a boca fica na origem
  const material = new THREE.ShaderMaterial({
    uniforms: { cor: { value: new THREE.Color(cor).multiplyScalar(forca) }, comprimento: { value: comprimento }, abre: { value: abre }, chao: { value: chao }, perto: { value: perto } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    side: THREE.BackSide, // só a parede de trás: a luz não conta em dobro, e o facho continua lá com a câmera dentro dele
    vertexShader: /* glsl */`
      varying vec3 vLocal, vOlho; varying float vAlto;
      void main() {
        mat4 m = modelMatrix;
        #ifdef USE_INSTANCING
          m = modelMatrix * instanceMatrix; // um InstancedMesh com esta geometria e este material acende a rua em uma chamada
        #endif
        vec4 p = m * vec4(position, 1.); vAlto = p.y; vLocal = position; vOlho = (inverse(m) * vec4(cameraPosition, 1.)).xyz;
        gl_Position = projectionMatrix * viewMatrix * p;
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 cor; uniform float comprimento, abre, chao, perto; varying vec3 vLocal, vOlho; varying float vAlto;
      void main() {
        vec3 olho = vOlho - vLocal, normal = normalize(vec3(normalize(vLocal.xy), -abre)); // conta exata: a normal da malha deixaria riscos
        float longe = length(olho), frente = dot(normal, olho / longe), resta = 1. - vLocal.z / comprimento;
        float luz = frente * frente * resta * resta; // some no contorno e na ponta, sem linha
        luz *= smoothstep(0., perto, longe);         // some perto da câmera: sem isto, pisca quando ela atravessa o facho
        luz *= smoothstep(0., .5, vAlto - chao);     // some no meio metro acima do piso, em vez de riscar o asfalto
        gl_FragColor = vec4(cor * luz, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  return new THREE.Mesh(cone, material);
}
// fim: facho
