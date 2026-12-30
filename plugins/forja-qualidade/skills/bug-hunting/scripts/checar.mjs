// Armadilha para NaN: para o jogo no quadro em que uma posição deixa de ser número, e a pilha diz quem chamou.
// Uso no jogo: import { checar } from './checar.mjs'   |   node checar.mjs --teste
// trecho: checar
const avisados = new Set();
// Chame depois de cada sistema que mexe no objeto: checar(nave.position, 'nave, depois da física')
export function checar(vetor, nome) {
  const ruim = ['x', 'y', 'z', 'w'].filter((k) => k in vetor && !Number.isFinite(vetor[k])); // em 2D não há z
  if (!ruim.length || avisados.has(nome)) return; // o NaN se espalha: só o primeiro aviso interessa
  avisados.add(nome);
  console.trace(`${nome}: ${ruim.map((k) => `${k} = ${vetor[k]}`).join(', ')}`);
  debugger; // com as ferramentas do navegador abertas, o jogo para nesta linha
}
// fim: checar

function testar() {
  const certo = (c, m) => { if (!c) throw new Error(`FALHOU: ${m}`); };
  const avisos = [], trace = console.trace;
  console.trace = (texto) => avisos.push({ texto, quadro });
  let quadro = 0;
  try {
    checar({ x: 1, y: 2 }, 'moeda 2D');
    certo(!avisos.length, 'objeto 2D, sem z, deu alarme falso');
    // A nave para no quadro 37, e a direção vira 0 / 0. Sem a armadilha, o defeito só aparece quando a câmera some, no quadro 60.
    const nave = { x: 0, y: 0, z: 0 }, camera = { x: 0, y: 0, z: 0 };
    let velocidade = 37, visto = null;
    for (quadro = 0; quadro < 120; quadro++) {
      const tamanho = Math.hypot(velocidade, 0);
      nave.x += (velocidade / tamanho) * 0.1;
      if (velocidade > 0) velocidade--;
      checar(nave, 'nave, depois do movimento');
      if (quadro >= 60) Object.assign(camera, nave);
      if (visto === null && Number.isNaN(camera.x)) visto = quadro;
    }
    certo(avisos.length > 0 && avisos[0].quadro === 37, `o NaN não foi pego no quadro em que nasceu: ${avisos[0]?.quadro}`);
    certo(visto === 60 && avisos[0].texto === 'nave, depois do movimento: x = NaN', `o aviso não disse o objeto e o eixo: ${avisos[0].texto}`);
    certo(avisos.length === 1, `o mesmo defeito encheu o console: ${avisos.length} avisos`);
    checar({ x: 1 / 0, y: 2 }, 'tiro 2D');
    certo(avisos[1]?.texto === 'tiro 2D: x = Infinity', 'infinito passou sem aviso');
    class Giro { get x() { return NaN; } get y() { return 0; } get z() { return 0; } get w() { return NaN; } } // o Quaternion do three.js guarda os números atrás de get
    checar(new Giro(), 'giro');
    certo(avisos[2]?.texto === 'giro: x = NaN, w = NaN', 'não leu um quaternion do three.js');
  } finally { console.trace = trace; }
  console.log('ok: NaN pego no quadro 37, 23 quadros antes de a câmera sumir');
}
const argv = globalThis.process?.argv ?? []; // no navegador não existe process, e sem este cuidado o jogo não abre
if (argv[1]?.endsWith('checar.mjs')) { // só quando este arquivo é o comando, e não quando o jogo o importa
  if (argv.includes('--teste')) testar(); else console.log('node checar.mjs --teste');
}
