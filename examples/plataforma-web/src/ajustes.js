// Números de design. Mude aqui, rode `node testar.mjs` e veja se a fase ainda fecha.
// Medidas em unidades do mundo: a tela mostra 300 unidades no lado menor (camera.js).

export const BLOCO = 24;        // lado de uma letra do mapa
export const PASSO = 1 / 60;    // segundos de cada passo da simulação

export const CAO = {
  velocidade: 180, ateMaxima: 0.09, ateParar: 0.07, paraVirar: 0.08,
  altura: 80, ateTopo: 0.36, queda: 0.28, alturaMinima: 26,   // o pulo é pedido em altura e tempo; a gravidade sai da conta
  borda: 0.10, memoria: 0.12, quedaMaxima: 620,
  largura: 22, corpo: 20,       // caixa de colisão: um pouco menor que o desenho
};

export const INIMIGOS = {
  caracol: { largura: 22, altura: 16, velocidade: 26 },
  besouro: { largura: 26, altura: 18, balanco: 5 },
};
export const TONTO = 2.2;       // s até o inimigo pisado voltar
export const SUMIDO = 0.55;     // s entre o susto e a volta ao poste: errar tem de custar pouco
export const FOLGA_DO_PISAO = 9; // unidades abaixo do topo do inimigo em que ainda vale como pisada
