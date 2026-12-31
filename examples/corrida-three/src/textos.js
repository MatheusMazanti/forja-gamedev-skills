export const IDIOMAS = ['pt', 'en'];
const T = {
  pt: {
    lema: 'Depois da chuva, cada poça da serra guarda um pedaço do céu.', regra: 'Derrape nela, junte a luz e saia voando. Bateu, apagou.',
    correr: 'Correr', continuar: 'Continuar', recomecar: 'Recomeçar', denovo: 'Correr de novo', inicio: 'Voltar ao início', pausa: 'Pausa', pausar: 'Pausar',
    imagem: 'Imagem', auto: 'automática', baixa: 'leve', media: 'média', alta: 'alta', som: 'Som', musica: 'Música', calmo: 'Menos movimento', sim: 'sim', nao: 'não',
    idioma: 'English',
    teclas: 'Setas ou WASD para dirigir. Espaço derrapa. Esc pausa. R chama o guincho.', dedos: 'Polegar esquerdo vira. Polegar direito derrapa. O carro acelera sozinho.',
    controle: 'Analógico vira, RT acelera, LT freia, A derrapa. Start pausa.',
    volta: 'Volta', melhor: 'Melhor', recorde: 'melhor volta!', valendo: 'Valendo!', frear: 'freio', derrapar: 'derrapar', voce: 'Você', kmh: 'km/h',
    espaco: 'Espaço', dica: 'Segure {botao} e vire: a derrapagem junta luz', dica2: 'Na poça junta quatro vezes mais. Endireite para soltar!', perdeu: 'A luz apagou', reboque: 'Guincho!',
    contramao: 'Contramão',
    fim1: 'Primeiro lugar!', fim2: 'Segundo lugar', fim3: 'Terceiro lugar', fim4: 'Quarto lugar', ord: 'º',
    semWebgl: 'Este navegador não abriu o WebGL 2, que o jogo usa para desenhar.',
  },
  en: {
    lema: 'After the rain, every puddle on the hill keeps a piece of the sky.', regra: 'Drift through it, gather the light and fly. Crash, and it goes out.',
    correr: 'Race', continuar: 'Resume', recomecar: 'Restart', denovo: 'Race again', inicio: 'Back to title', pausa: 'Paused', pausar: 'Pause',
    imagem: 'Graphics', auto: 'automatic', baixa: 'light', media: 'medium', alta: 'high', som: 'Sound', musica: 'Music', calmo: 'Less motion', sim: 'on', nao: 'off',
    idioma: 'Português',
    teclas: 'Arrows or WASD to drive. Space drifts. Esc pauses. R calls the tow truck.', dedos: 'Left thumb steers. Right thumb drifts. The car drives itself forward.',
    controle: 'Stick steers, RT gas, LT brake, A drifts. Start pauses.',
    volta: 'Lap', melhor: 'Best', recorde: 'best lap!', valendo: 'Go!', frear: 'brake', derrapar: 'drift', voce: 'You', kmh: 'km/h',
    espaco: 'Space', dica: 'Hold {botao} and turn: drifting gathers light', dica2: 'Puddles give four times more. Straighten up to release it!', perdeu: 'The light went out',
    reboque: 'Tow truck!', contramao: 'Wrong way',
    fim1: 'First place!', fim2: 'Second place', fim3: 'Third place', fim4: 'Fourth place', ord: '',
    semWebgl: 'This browser could not open WebGL 2, which the game needs to draw.',
  },
};
export const TEXTOS = T;
export const escolherIdioma = (lista = []) => (lista.find((l) => /^(pt|en)/i.test(l)) ?? 'en').slice(0, 2).toLowerCase();
/** 0:46,50 em português e 0:46.50 em inglês. */
export function tempoEscrito(s, idioma = 'pt') {
  const c = Math.round(s * 100), dois = (v) => String(v).padStart(2, '0'); return `${Math.floor(c / 6000)}:${dois(Math.floor(c / 100) % 60)}${idioma === 'pt' ? ',' : '.'}${dois(c % 100)}`;
}
