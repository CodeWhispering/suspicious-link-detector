// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';

const $ = (s, root = document) => root.querySelector(s);
const $$ = (s, root = document) => [...root.querySelectorAll(s)];
function text(el) {
  const node = typeof el === 'string' ? $(el) : el;
  if (!node) return undefined;
  const parts = [];
  const w = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
  while (w.nextNode()) parts.push(w.currentNode.nodeValue);
  return parts.join('').replace(/\s+/g, ' ').trim();
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function type(value) {
  $('#text').value = value;
  $('#text').dispatchEvent(new Event('input', { bubbles: true }));
  await wait(160); // o painel espera a digitação parar
}

beforeAll(async () => {
  document.documentElement.innerHTML = readFileSync(path.resolve(__dirname, '../index.html'), 'utf8').replace(/<script[\s\S]*?<\/script>/g, '');
  await import('../src/main.js');
});

describe('painel', () => {
  it('começa sem resultado', () => {
    expect($('#verdict').hidden).toBe(true);
    expect($('#advice').hidden).toBe(true);
  });

  it('mensagem: veredito, sinais do texto e o link destrinchado', () => {
    $('[data-example="mensagem"]').click();
    expect($('#verdict').dataset.level).toBe('muito-suspeito');
    expect(text('#v-level')).toBe('Muito suspeito');
    expect(text('#v-summary')).toBe('1 link na mensagem, 1 suspeito; o texto tem 2 sinais de golpe.');
    expect($$('#v-cues .signal__title').map(text)).toEqual(['Pede pagamento', 'Encomenda retida']);
    const card = $('.link');
    expect(card.dataset.level).toBe('suspeito');
    expect(text($('.seg--domain', card))).toBe('correios-entrega.online');
    expect(text($('.anatomy__owner', card))).toBe('Quem manda neste endereço: correios-entrega.online');
    expect($('#advice').hidden).toBe(false);
  });

  it('link com @: a parte ignorada aparece riscada', () => {
    $('[data-example="arroba"]').click();
    expect(text('.seg--userinfo')).toBe('www.bradesco.com.br@');
    expect(text('.seg--domain')).toBe('login-bradesco.net');
    expect(text('#v-summary')).toBe('O endereço tem sinais fortes de golpe. Não abra.');
  });

  it('homógrafo: as letras de outro alfabeto ficam marcadas', () => {
    $('[data-example="homografo"]').click();
    expect($$('.seg--domain mark').map((m) => [m.textContent, m.title])).toEqual([
      ['а', 'U+0430'],
      ['р', 'U+0440'],
      ['р', 'U+0440'],
      ['ӏ', 'U+04CF'],
      ['е', 'U+0435'],
    ]);
    expect(text('.anatomy__note')).toBe('Por dentro, o endereço é xn--80ak6aa92e.com');
  });

  it('site oficial e texto digitado', async () => {
    $('[data-example="oficial"]').click();
    expect($('#verdict').dataset.level).toBe('sem-sinais');
    expect(text('#v-summary')).toBe('O domínio é o oficial de Governo Federal.');
    expect(text('.tag--ok')).toBe('oficial · Governo Federal');
    expect($('#advice').hidden).toBe(true);
    await type('bit.ly/promo-natal');
    expect($('#verdict').dataset.level).toBe('atencao');
    await type('olá, tudo bem?');
    expect(text('#v-summary')).toBe('Nenhum link na mensagem.');
    await type('ftp://arquivos.exemplo.com');
    expect(text('#v-level')).toBe('Não reconhecido');
    await type('');
    expect($('#verdict').hidden).toBe(true);
  });
});
