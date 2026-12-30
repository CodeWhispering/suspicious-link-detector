#!/usr/bin/env node
/**
 * Detector de links suspeitos na linha de comando. Não abre o link: só analisa o texto.
 *
 *   npm run links -- "https://itau.com.br.acesso-seguro.xyz/login"
 *   npm run links -- --mensagem "Sua conta foi bloqueada, acesse bb-seguranca.com"
 *   cat links.txt | npm run links -- --json        (um link por linha)
 *
 * Código de saída: 0 nenhum suspeito · 1 algum "suspeito" ou "muito suspeito" · 2 erro.
 */
import { realpathSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { pathToFileURL } from 'node:url';
import { analyzeMessage, analyzeUrl } from '../shared/analyze.js';

const color = process.stdout.isTTY && !process.env.NO_COLOR;
const paint = (code) => (s) => (color ? `\x1b[${code}m${s}\x1b[0m` : String(s));
const dim = paint(2);
const bold = paint(1);
const LEVEL = { 'sem-sinais': paint(32), atencao: paint(33), suspeito: paint(31), 'muito-suspeito': paint('1;31') };
const SEV = { alto: paint(31)('●'), medio: paint(33)('●'), baixo: dim('●'), bom: paint(32)('✓') };

export const USAGE = `Uso:
  detector-links <link>...              analisa cada link
  detector-links --mensagem "<texto>"   acha e analisa os links de uma mensagem (SMS, WhatsApp, e-mail)
  ... | detector-links                  um link por linha da entrada padrão

Opções:
  --json        resultado em JSON
  -h, --ajuda   esta ajuda

O link nunca é aberto: a análise é só sobre o endereço.`;

function printLink(r, log) {
  log(`${LEVEL[r.level](bold(`${r.levelLabel} (${r.score})`))}  ${r.input}`);
  if (r.parts) log(dim(`  site de verdade: ${r.parts.domain}${r.parts.domain !== r.parts.host ? `  (endereço completo: ${r.parts.host})` : ''}`));
  for (const s of r.signals) log(`  ${SEV[s.severity]} ${s.title}${dim(` — ${s.detail}`)}`);
}

export async function main(argv = process.argv.slice(2), io = {}) {
  const log = io.log ?? console.log;
  const stdin = io.stdin ?? process.stdin;
  let json = false;
  let message = null;
  const links = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--json') json = true;
    else if (a === '--mensagem') {
      if (argv[i + 1] === undefined) {
        log('--mensagem precisa do texto');
        return 2;
      }
      message = argv[++i];
    } else if (a === '-h' || a === '--ajuda' || a === '--help') {
      log(USAGE);
      return 0;
    } else if (a.startsWith('--')) {
      log(`opção desconhecida: ${a}`);
      return 2;
    } else links.push(a);
  }
  if (message === null && !links.length) {
    if (stdin.isTTY) {
      log(USAGE);
      return 2;
    }
    for await (const line of createInterface({ input: stdin, crlfDelay: Infinity })) if (line.trim()) links.push(line.trim());
  }
  if (message !== null) {
    const r = analyzeMessage(message);
    if (json) log(JSON.stringify(r, null, 2));
    else {
      log(`${LEVEL[r.level](bold(`Mensagem: ${r.levelLabel} (${r.score})`))}`);
      for (const c of r.cues) log(`  ${SEV[c.severity]} ${c.title}${dim(` — ${c.detail}`)}`);
      if (!r.links.length) log(dim('  Nenhum link encontrado na mensagem.'));
      for (const l of r.links) {
        log('');
        printLink(l, log);
      }
    }
    return r.score >= 45 ? 1 : 0;
  }
  const results = links.map(analyzeUrl);
  if (json) log(JSON.stringify(results, null, 2));
  else
    results.forEach((r, i) => {
      if (i) log('');
      if (r.error) log(`${paint(33)('?')} ${r.input} — ${r.error}`);
      else printLink(r, log);
    });
  if (results.length && results.every((r) => r.error)) return 2;
  return results.some((r) => r.score >= 45) ? 1 : 0;
}

const isMain = (() => {
  try {
    return import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href;
  } catch {
    return false;
  }
})();
if (isMain) main().then((code) => (process.exitCode = code));
