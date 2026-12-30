// Todo texto que a pessoa lê. Para outro idioma, copie um bloco e traduza: o teste confere se falta alguma chave.
export const TEXTOS = {
  'pt-BR': {
    nome: 'Português', lema: 'Cada pulo vira a noite.', jogar: 'Jogar', continuar: 'Continuar', recomecar: 'Recomeçar', de_novo: 'Jogar de novo',
    pausa: 'Pausa', musica: 'Música', efeitos: 'Sons', suave: 'Menos clarões', idioma: 'Language: English',
    chegou: 'Em casa!', tempo: 'Tempo', melhor: 'Melhor tempo', recorde: 'Novo recorde!', moedas: 'Moedas', sustos: 'Sustos', seu_melhor: 'Seu melhor tempo: {tempo}',
  },
  en: {
    nome: 'English', lema: 'Every jump flips the night.', jogar: 'Play', continuar: 'Resume', recomecar: 'Restart', de_novo: 'Play again',
    pausa: 'Paused', musica: 'Music', efeitos: 'Sounds', suave: 'Fewer flashes', idioma: 'Idioma: Português',
    chegou: 'Home!', tempo: 'Time', melhor: 'Best time', recorde: 'New record!', moedas: 'Coins', sustos: 'Tumbles', seu_melhor: 'Your best time: {tempo}',
  },
};
export const IDIOMAS = Object.keys(TEXTOS);
/** O primeiro idioma do navegador que o jogo fala; se não fala nenhum, inglês. */
export const escolherIdioma = (preferidos) => preferidos.map((p) => IDIOMAS.find((i) => i.split('-')[0] === p.split('-')[0])).find(Boolean) ?? 'en';

let atual = 'pt-BR', virgula = ',';
export const t = (chave, valores = {}) => TEXTOS[atual][chave].replace(/\{(\w+)\}/g, (_, nome) => valores[nome]);
/** Troca o idioma e refaz a página: todo elemento com data-t="chave" recebe o texto novo. */
export function falar(idioma) {
  atual = idioma; virgula = (1.5).toLocaleString(idioma)[1];
  document.documentElement.lang = idioma;
  for (const el of document.querySelectorAll('[data-t]')) el.textContent = t(el.dataset.t);
}
/** 83.456 vira 1:23,4 em português e 1:23.4 em inglês. */
export function relogio(segundos) {
  const decimos = Math.floor(segundos * 10);
  return `${Math.floor(decimos / 600)}:${String(Math.floor(decimos / 10) % 60).padStart(2, '0')}${virgula}${decimos % 10}`;
}
