// A skill unreal-savegame inteira funciona, e não só a conta dela? Precisa do clang++.
// O cpp.mjs prova que o código compila e que a lógica pura está certa. Aqui, o Partida.cpp, o IdDeSave.cpp e o BauQueLembra.cpp publicados rodam
// no motor de mentira de bancada/cpp/simular/: disco, threads, troca de fase, World Partition. Depois, cada estrago abaixo tem de reprovar no caso certo.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { join } from 'node:path';
import { BANCADA, RAIZ, rodar, pastaTemporaria, apagarPasta } from '../comum.mjs';

const PUBLICADO = join(RAIZ, 'plugins/forja-unreal/skills/unreal-savegame/demo/unreal');
const SAVE_SYSTEM = join(RAIZ, 'plugins/forja-gameplay/skills/save-system/demo/unreal');
const MODOS = { 'no editor': [], empacotado: ['-DJOGO_EMPACOTADO'], 'no editor, com a save-system': ['-I', SAVE_SYSTEM], 'empacotado, com a save-system': ['-DJOGO_EMPACOTADO', '-I', SAVE_SYSTEM] };

/** O pedaço do UHT que o motor de mentira usa: Super, StaticClass e a lista dos campos com SaveGame. As regras do UHT, quem confere é o cpp.mjs. */
function gerar(arquivo, texto) {
  const id = `SIM_${arquivo.replace(/\W/g, '_')}`, linhas = ['#pragma once', '#undef CURRENT_FILE_ID', `#define CURRENT_FILE_ID ${id}`];
  const partes = texto.split('GENERATED_BODY()');
  for (let i = 0; i + 1 < partes.length; i++) {
    const [, classe, mae] = /(?:class|struct)\s+(\w+)(?:\s*:\s*public\s+(\w+))?\s*\{\s*$/.exec(partes[i]), linha = partes.slice(0, i + 1).join('').split('\n').length;
    const campos = [...partes[i + 1].matchAll(/UPROPERTY\((?:[^()]*,\s*)?SaveGame\b[^()]*\)\s*\w+\s+(\w+)/g)].map((m) => `&${classe}::${m[1]}`);
    const corpo = !mae ? '' : `using Super = ${mae}; friend struct FEngine; static UClass* StaticClass() { static UClass Classe; return &Classe; } static auto Forja_CamposDoSave() { return std::tuple{${campos.join(', ')}}; } private:`;
    linhas.push(`#define ${id}_${linha}_GENERATED_BODY public: ${corpo}`);
  }
  return `${linhas.join('\n')}\n`;
}

/** Compila o código da skill, com os estragos pedidos, e joga todos os casos. Devolve { status, texto }. */
async function simular(t, modo, estragos = []) {
  const obra = pastaTemporaria('forja-save-'), codigo = join(obra, 'codigo'), gerado = join(obra, 'gerado'), exe = join(obra, 'simulacao');
  t.after(() => apagarPasta(obra));
  cpSync(PUBLICADO, codigo, { recursive: true });
  for (const [arquivo, de, para] of estragos) {
    const texto = readFileSync(join(codigo, arquivo), 'utf8');
    assert.equal(texto.split(de).length, 2, `o trecho aparece uma vez em ${arquivo}: ${de}`);
    writeFileSync(join(codigo, arquivo), texto.replace(de, () => para));
  }
  mkdirSync(gerado);
  for (const h of readdirSync(codigo).filter((f) => f.endsWith('.h'))) writeFileSync(join(gerado, h.replace(/\.h$/, '.generated.h')), gerar(h, readFileSync(join(codigo, h), 'utf8')));
  const c = await rodar(process.env.CLANG ?? 'clang++', ['-std=c++20', ...(estragos.length ? ['-w'] : ['-Wall', '-Wextra', '-Werror', '-Wno-unused-parameter', '-Wno-undefined-inline']), '-isystem', join(BANCADA, 'cpp', 'Assinaturas'), '-I', codigo, '-I', gerado, ...MODOS[modo],
    // A engine de mentira só tem corpo para o que o save usa. O resto fica sem endereço, e chamar derruba a simulação.
    '-no-pie', '-Wl,--unresolved-symbols=ignore-all', '-Wl,--no-warnings', join(BANCADA, 'cpp', 'simular', 'SaveDaUnreal.cpp'), '-o', exe], 300000);
  assert.equal(c.status, 0, `não compila:\n${c.texto.split('\n').filter((l) => /error|note/.test(l)).slice(0, 12).join('\n') || c.texto.slice(-2000)}`);
  return rodar(exe, [], 120000);
}

// O que acontece com o jogador, o modo, o caso que tem de reprovar e o estrago: [arquivo, de, para].
const ESTRAGOS = [
  ['o menu não mostra o save novo', 'no editor', 'salvar e sair com um checkpoint em curso', ['Partida.cpp', 'AnotarNaLista(Nome); Fila.Pedir(EPassoDoDisco::Lista); }', 'AnotarNaLista(Nome); }']],
  ['as moedas de depois vão com o baú de antes', 'no editor', 'o baú aberto enquanto o save espera a vez: as moedas e a tampa vão juntas', ['Partida.cpp', 'NaEspera = Fila.Ocupada() ? DuplicateObject<UPartidaSalva>(Atual, this) : Atual.Get();', 'NaEspera = Atual;']],
  ['o save guarda o lugar de quando a vez chegou, e no menu não há corpo', 'no editor', 'salvar e ir para o menu antes de o disco terminar', ['Partida.cpp', '        return;\n    }\n    Fotografar();\n', '        return;\n    }\n    if (!Fila.Ocupada()) { Fotografar(); }\n']],
  ['o autosave traz de volta o slot apagado', 'no editor', 'o autosave não traz de volta o slot apagado', ['Partida.cpp', '{ Slot = FString(); }', '{ }']],
  ['o save que não coube no disco entra na lista', 'no editor', 'disco cheio: avisa, e não põe na lista um save que não existe', ['Partida.cpp', 'if (bDeuCerto && Fila.Agora', 'if (Fila.Agora']],
  ['a partida fechada continua ouvindo a engine', 'no editor', 'depois de fechar o jogo, nenhum evento da engine chama a partida', ['Partida.cpp', 'GEngine->OnTravelFailure().RemoveAll(this);', '']],
  ['a porta entre duas fases leva ao lugar do save', 'no editor', 'atravessar a porta para outra fase e voltar', ['Partida.cpp', '    bChegando = false;\n    Anterior = nullptr;', '    Anterior = nullptr;']],
  ['a fase que não abriu troca a partida assim mesmo', 'no editor', 'a fase nova não abre: a partida de antes continua', ['Partida.cpp', '    Atual = Anterior;\n    Slot = SlotAnterior;\n', '']],
  ['depois de duas trocas seguidas, a fase que não abre deixa a partida errada', 'no editor', 'trocar de partida duas vezes seguidas, e a segunda não abre: volta a que se jogava', ['Partida.cpp', 'if (!TrocandoDePartida()) { Anterior = Atual; SlotAnterior = Slot; }', 'Anterior = Atual; SlotAnterior = Slot;']],
  ['o autosave no meio da troca vai para o slot errado', 'no editor', 'carregar com gravação em curso: abre depois dela, e nada passa de uma partida para a outra', ['Partida.cpp', 'TrocandoDePartida() || Fila.VaiTrocar())\n    {', 'TrocandoDePartida())\n    {']],
  ['a fase velha grava na partida nova', 'no editor', 'carregar com gravação em curso: abre depois dela, e nada passa de uma partida para a outra', ['Partida.cpp', 'if (Quem.GetWorld() == MundoVelho.Get()) { return; }', '']],
  ['o save de um jogo mais novo abre', 'no editor', 'o save de versão mais nova é recusado, e o que não existe também', ['Partida.cpp', 'bMaisNova || (Nova && Nova->Versao > FVersaoDaPartida::Atual)', 'bMaisNova']],
  ['as moedas do save velho não são convertidas', 'no editor', 'o save da versão 1 é convertido uma vez só', ['Partida.cpp', '    Nova->Progresso.Converter(Nova->Versao);\n', '']],
  ['o baú do save velho não é convertido', 'no editor', 'o save da versão 1 é convertido uma vez só', ['IdDeSave.cpp', 'Ar.SetCustomVersion(FVersaoDaPartida::GUID, Foto.Versao, TEXT("Partida"));', '']],
  ['o jogador volta no meio da queda', 'no editor', 'gravou no meio da queda: volta ao último chão', ['Partida.cpp', '!Pernas || !Pernas->IsFalling()', 'true']],
  ['os itens largados dobram a cada volta', 'no editor', 'três itens largados: voltam três, e não seis', ['Partida.cpp', 'Recriados.Add(Ator, Id);', '']],
  ['o baú esvaziado volta cheio', 'no editor', 'o baú aberto continua aberto quando a célula dele sai e volta, e depois de fechar o jogo', ['IdDeSave.cpp', 'Ar.ArNoDelta = true;', '']],
  ['o campo do baú perdeu a marca SaveGame', 'no editor', 'o baú aberto continua aberto quando a célula dele sai e volta, e depois de fechar o jogo', ['BauQueLembra.h', 'UPROPERTY(SaveGame) bool bAberto', 'UPROPERTY() bool bAberto']],
  ['o baú some quando a célula dele sai da memória', 'no editor', 'o baú aberto continua aberto quando a célula dele sai e volta, e depois de fechar o jogo', ['IdDeSave.cpp', 'Motivo == EEndPlayReason::Destroyed', 'true']],
  ['abrir um baú abre o da outra cópia da sala', 'no editor', 'a mesma sala duas vezes, cada uma em um nível', ['IdDeSave.cpp', 'Sala ? IdNaSala(Id, Sala->LevelTransform) : Id', 'Id']],
  ['o lugar da sala entra no próprio Id, e sai dele quando a sala volta', 'empacotado', 'a mesma sala duas vezes, cada uma em um nível', ['IdDeSave.cpp', 'IdAqui = Sala ? IdNaSala(Id, Sala->LevelTransform) : Id;', 'Id = Sala ? IdNaSala(Id, Sala->LevelTransform) : Id; IdAqui = Id;']],
  ['o jogo empacotado sai sem identificador', 'no editor', 'salvar a fase e cozinhar copiam o GUID do editor para o componente', ['IdDeSave.cpp', 'if (GetOwner() && !IsTemplate()) { Id = GuidDoEditor(*GetOwner()); }', '']],
  ['o jogador cai pelo chão ao carregar', 'no editor', 'mundo aberto: o corpo espera o chão', ['Partida.cpp', 'if (!TemChao(*Mundo, Volta.Lugar.GetLocation())) { Segurar(true); }', '']],
  ['o item é criado onde não há chão, e cai', 'no editor', 'mundo aberto: o item largado espera o chão', ['Partida.cpp', 'if (!TemChao(*Mundo, Salvo.Lugar.GetLocation())) { continue; }', '']],
  ['o item volta enterrado', 'no editor', 'mundo aberto: o item sai com o chão e volta com ele, no último lugar firme', ['Partida.cpp', 'if (Quem.NasceuNoJogo() && !TemChao(*GetWorld(), Foto.Lugar.GetLocation()))', 'if (false)']],
  ['o save leva o item no meio da queda', 'no editor', 'mundo aberto: gravou com o item já caindo, antes de a partida conferir o chão', ['Partida.cpp', 'Par.Key, FotoDe(*Quem)', 'Par.Key, Quem->Fotografar()']],
  ['o item que ficou sem chão some do save', 'no editor', 'mundo aberto: o item sai com o chão e volta com ele, no último lugar firme', ['Partida.cpp', 'Vivos.Remove(Quem->GetId()); // antes de destruir', '// antes de destruir']],
  ['ao ir para o fundo, duas gravações ao mesmo tempo', 'no editor, com a save-system', 'o celular manda o jogo para o fundo com uma gravação em curso', ['Partida.cpp', 'if (Tarefa.IsValid()) { Tarefa.Wait(); } // duas', '// duas']],
  ['o pedido que esperava volta por cima do que o celular gravou', 'no editor, com a save-system', 'o celular manda o jogo para o fundo com um pedido na espera', ['Partida.cpp', '    NaEspera = DuplicateObject<UPartidaSalva>(Atual, this); // se há', '    // se há']],
  ['ao ir para o fundo no meio da troca, a fase velha vai para o slot novo', 'no editor, com a save-system', 'o celular manda o jogo para o fundo no meio da troca de partida', ['Partida.cpp', 'if (Slot.IsEmpty() || TrocandoDePartida() || Fila.VaiTrocar()) { return; }', 'if (Slot.IsEmpty()) { return; }']],
  ['ninguém guarda a gravação em curso', 'no editor, com a save-system', 'o celular manda o jogo para o fundo com uma gravação em curso', ['Partida.cpp', 'Tarefa = UE::Tasks::Launch', 'UE::Tasks::Launch']],
  ['fechar o jogo corta a gravação', 'no editor, com a save-system', 'fechar o jogo no meio da gravação espera ela terminar', ['Partida.cpp', '    if (Tarefa.IsValid()) { Tarefa.Wait(); }\n#endif', '#endif']],
];

const AO_MESMO_TEMPO = { concurrency: Math.max(2, availableParallelism() - 1) };
describe('a partida da Unreal roda no motor de mentira', AO_MESMO_TEMPO, () => {
  for (const modo of Object.keys(MODOS)) test(modo, async (t) => {
    const r = await simular(t, modo);
    assert.match(r.texto, /^\d+ casos, 0 com falha$/m, `${r.texto}\n(se parou no meio de um caso, falta o corpo de uma função em bancada/cpp/simular/Motor.h)`);
    assert.equal(r.status, 0);
  });
});
describe('cada estrago reprova no caso certo', AO_MESMO_TEMPO, () => {
  for (const [nome, modo, caso, estrago] of ESTRAGOS) test(nome, async (t) => {
    const r = await simular(t, modo, [estrago]);
    assert.ok(r.texto.includes(`FALHOU ${caso}\n`), `o estrago passou em "${caso}":\n${r.texto}`);
  });
});
