import { describe, expect, it } from 'vitest';
import { domainToUnicode } from 'node:url';
import { Readable } from 'node:stream';
import { analyzeMessage, analyzeUrl, editDistance, extractLinks, toUrl } from '../shared/analyze.js';
import { toUnicode } from '../shared/punycode.js';
import { main } from '../bin/links.js';

const ids = (r) => r.signals.map((s) => s.id);

describe('sites oficiais', () => {
  it('não acusa os domínios verdadeiros (inclusive subdomínios e gov.br)', () => {
    for (const u of ['https://www.itau.com.br/', 'https://www.gov.br/receitafederal/pt-br', 'https://detran.sp.gov.br/', 'https://login.microsoftonline.com/', 'https://banco.bradesco.com.br', 'nubank.com.br', 'https://www.caixa.gov.br/']) {
      const r = analyzeUrl(u);
      expect(r.level, u).toBe('sem-sinais');
      expect(r.official, u).not.toBeNull();
    }
    // palavras comuns que contêm o nome de uma marca curta não são marca
    expect(analyzeUrl('https://internet.com.br').signals).toEqual([]);
    expect(analyzeUrl('https://github.com/CodeWhispering').level).toBe('sem-sinais');
  });

  it('domínio oficial com redirecionamento para fora ou arquivo perigoso ainda pede atenção', () => {
    expect(analyzeUrl('https://www.google.com/url?q=https://golpe-exemplo.xyz/pix')).toMatchObject({ level: 'atencao', signals: expect.arrayContaining([expect.objectContaining({ id: 'redirecionamento' })]) });
  });
});

describe('truques no endereço', () => {
  it('o "@": o que vem antes é ignorado', () => {
    const r = analyzeUrl('https://www.bradesco.com.br@login-bradesco.net/acesso');
    expect(r.parts).toMatchObject({ userinfo: 'www.bradesco.com.br', domain: 'login-bradesco.net' });
    expect(ids(r)).toEqual(expect.arrayContaining(['arroba', 'marca-no-nome']));
    expect(r.level).toBe('muito-suspeito');
  });

  it('marca no começo do endereço, mas o domínio é outro', () => {
    const r = analyzeUrl('https://itau.com.br.desbloqueio-conta.xyz/pix/validar');
    expect(r.parts).toMatchObject({ subdomain: 'itau.com.br', domain: 'desbloqueio-conta.xyz' });
    expect(r.signals[0]).toMatchObject({ id: 'marca-no-subdominio', title: 'Itaú aparece no começo, mas o site é outro' });
    expect(r.level).toBe('muito-suspeito');
  });

  it('letras de outro alfabeto (homógrafo) e acento', () => {
    const cyr = analyzeUrl('https://xn--80ak6aa92e.com/id/login');
    expect(cyr.parts.host).toBe('аррӏе.com');
    expect(ids(cyr)).toEqual(expect.arrayContaining(['homografo', 'marca-imitada']));
    expect(cyr.signals.find((s) => s.id === 'homografo').detail).toMatch(/alfabeto cirílico/);
    const accent = analyzeUrl('https://itaú.com.br/');
    expect(accent.parts.asciiHost).toMatch(/^xn--/);
    expect(accent.signals[0]).toMatchObject({ id: 'marca-imitada' });
    // domínio com acento que não imita ninguém: só um aviso leve
    expect(analyzeUrl('https://xn--mnchen-3ya.de/').signals.map((s) => s.id)).toEqual(['idn']);
  });

  it('nome quase igual (uma letra trocada, rn no lugar de m, 0 no lugar de o)', () => {
    expect(analyzeUrl('https://nubamk.com.br').signals[0]).toMatchObject({ id: 'marca-parecida' });
    expect(analyzeUrl('https://bradescco.com.br').signals[0]).toMatchObject({ id: 'marca-parecida' });
    expect(analyzeUrl('https://arnazon.com.br').signals[0].id).toMatch(/^marca-(imitada|parecida)$/);
    expect(analyzeUrl('https://g00gle.com').signals[0].id).toBe('marca-imitada');
    expect(editDistance('itua', 'itau')).toBe(1); // troca de vizinhas conta 1
  });

  it('marca no nome, gov falso, IP, porta, sem HTTPS, encurtador, arquivo', () => {
    expect(analyzeUrl('http://itau-desbloqueio.top/pix')).toMatchObject({ level: 'muito-suspeito' });
    expect(ids(analyzeUrl('https://bb-seguranca.com/'))).toContain('marca-no-nome');
    expect(analyzeUrl('https://gov-br.site/restituicao').level).toBe('suspeito');
    expect(ids(analyzeUrl('http://3232235777/login'))).toEqual(expect.arrayContaining(['ip', 'http']));
    expect(ids(analyzeUrl('https://203.0.113.10:8443/'))).toEqual(expect.arrayContaining(['ip', 'porta']));
    expect(analyzeUrl('https://bit.ly/3abc')).toMatchObject({ level: 'atencao', signals: [expect.objectContaining({ id: 'encurtador' })] });
    expect(analyzeUrl('https://exemplo.com.br/files/app.apk').signals[0]).toMatchObject({ id: 'arquivo', title: 'Baixa um arquivo .apk' });
    expect(analyzeUrl('https://exemplo.com.br/nota.zip').signals[0].id).toBe('compactado');
  });

  it('hospedagem gratuita: a dona do domínio não é quem publica', () => {
    const r = analyzeUrl('https://sites.google.com/view/caixa-tem');
    expect(r.official).toBeNull();
    expect(ids(r)).toEqual(expect.arrayContaining(['marca-no-caminho', 'hospedagem-gratis']));
    expect(analyzeUrl('https://nullvulp.github.io/portfolio').signals.map((s) => [s.id, s.weight])).toEqual([['hospedagem-gratis', 8]]);
  });

  it('esquemas perigosos e entradas que não são link', () => {
    expect(analyzeUrl('javascript:alert(1)')).toMatchObject({ level: 'muito-suspeito', signals: [expect.objectContaining({ id: 'esquema' })] });
    expect(analyzeUrl('data:text/html,<h1>oi</h1>').score).toBe(90);
    expect(analyzeUrl('ftp://arquivos.exemplo.com').error).toMatch(/Não parece/);
    expect(toUrl('  <https://exemplo.com.br>, ')?.href).toBe('https://exemplo.com.br/');
  });

  it('punycode igual ao do Node', () => {
    for (const d of ['xn--80ak6aa92e.com', 'xn--mnchen-3ya.de', 'xn--ita-3na.com.br', 'www.exemplo.com.br']) expect(toUnicode(d)).toBe(domainToUnicode(d));
  });
});

describe('mensagens', () => {
  it('acha os links (com e sem https, sem confundir e-mail, versão ou valor)', () => {
    const text = 'Acesse https://a.exemplo.com.br/x?y=1, www.b.com.br ou itau-desbloqueio.xyz. Contato: suporte@empresa.com.br. Versão 2.4.1, valor 10.00 e R$ 9,90.';
    expect(extractLinks(text)).toEqual(['https://a.exemplo.com.br/x?y=1', 'www.b.com.br', 'itau-desbloqueio.xyz']);
  });

  it('encomenda retida com taxa: os sinais do texto somam aos do link', () => {
    const r = analyzeMessage('CORREIOS: Sua encomenda está retida por falta de pagamento da taxa. Regularize hoje: https://correios-entrega.online/rastreio');
    expect(r.cues.map((c) => c.id)).toEqual(['pagamento', 'encomenda']);
    expect(r.links[0]).toMatchObject({ level: 'suspeito', signals: expect.arrayContaining([expect.objectContaining({ id: 'marca-no-nome' })]) });
    expect(r.level).toBe('muito-suspeito');
  });

  it('pedido de senha ou código, mesmo sem link', () => {
    const r = analyzeMessage('Olá, sou do banco. Me passe o código que você recebeu por SMS para cancelar a compra.');
    expect(r.links).toEqual([]);
    expect(r.cues[0].id).toBe('credenciais');
    expect(r.level).toBe('suspeito');
  });

  it('mensagem comum com link oficial fica sem sinais', () => {
    expect(analyzeMessage('Sua fatura de dezembro está disponível no app ou em https://www.nubank.com.br').level).toBe('sem-sinais');
    expect(analyzeMessage('Bom dia! Reunião às 10h.').score).toBe(0);
  });
});

describe('linha de comando', () => {
  const run = async (argv, input) => {
    const out = [];
    const code = await main(argv, { log: (s) => out.push(s), stdin: Object.assign(Readable.from(input ? [input] : []), { isTTY: !input }) });
    return { code, out: out.join('\n') };
  };

  it('links nos argumentos e na entrada padrão, com código de saída', async () => {
    const bad = await run(['https://itau.com.br.desbloqueio-conta.xyz/pix']);
    expect(bad.code).toBe(1);
    expect(bad.out).toMatch(/^Muito suspeito \(\d+\) {2}https:\/\/itau/);
    expect(bad.out).toMatch(/site de verdade: desbloqueio-conta\.xyz/);
    expect((await run(['https://www.itau.com.br'])).code).toBe(0);
    const json = await run(['--json'], 'https://www.gov.br\nhttps://bit.ly/x\n');
    expect(JSON.parse(json.out).map((r) => r.level)).toEqual(['sem-sinais', 'atencao']);
    expect(json.code).toBe(0);
  });

  it('mensagem, erros e ajuda', async () => {
    const m = await run(['--mensagem', 'Sua conta será bloqueada hoje. Atualize em bb-seguranca.com']);
    expect(m.code).toBe(1);
    expect(m.out).toMatch(/^Mensagem: Muito suspeito/);
    expect(m.out).toMatch(/Ameaça de bloqueio ou multa/);
    expect((await run(['--mensagem'])).code).toBe(2);
    expect((await run(['ftp://x.com'])).code).toBe(2);
    expect((await run(['-h'])).out).toMatch(/^Uso:/);
    expect((await run([])).code).toBe(2);
  });
});
