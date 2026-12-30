// O que fica de uma visita para a outra: melhor tempo e opções. Em quadro de outro site, o navegador pode proibir: o jogo segue sem guardar.
const CHAVE = 'vira-lua', VERSAO = 1;
const PADRAO = { versao: VERSAO, melhor: null, musica: true, efeitos: true, suave: false, idioma: null };

export function ler(padrao = {}) {
  const base = { ...PADRAO, ...padrao };
  try {
    const salvo = JSON.parse(localStorage.getItem(CHAVE)) ?? {};
    if (salvo.versao !== VERSAO) return base;
    for (const k of ['musica', 'efeitos', 'suave']) if (typeof salvo[k] === 'boolean') base[k] = salvo[k];
    if (salvo.melhor > 0 && Number.isFinite(salvo.melhor)) base.melhor = salvo.melhor;   // o arquivo pode ter sido mexido
    if (typeof salvo.idioma === 'string') base.idioma = salvo.idioma;
  } catch { /* sem armazenamento, ou texto estragado: vale o padrão */ }
  return base;
}
export function gravar(dados) { try { localStorage.setItem(CHAVE, JSON.stringify(dados)); } catch { /* idem */ } }
