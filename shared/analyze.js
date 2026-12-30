// Análise heurística de links: procura os sinais que costumam aparecer em golpes, sem abrir o
// link (nada é baixado, nada é enviado). Heurística: aponta o que é suspeito e explica por quê,
// mas não garante que um link sem sinais é seguro.
import { parse as parseDomain } from 'tldts';
import { BRANDS, FREE_HOSTS, SHORTENERS } from './brands.js';
import { toUnicode } from './punycode.js';

export const LEVELS = [
  { id: 'sem-sinais', label: 'Sem sinais de golpe', min: 0 },
  { id: 'atencao', label: 'Atenção', min: 20 },
  { id: 'suspeito', label: 'Suspeito', min: 45 },
  { id: 'muito-suspeito', label: 'Muito suspeito', min: 70 },
];

// Letras de outros alfabetos que parecem latinas (as mais usadas em domínios disfarçados)
const CONFUSABLES = {
  а: 'a', е: 'e', о: 'o', р: 'p', с: 'c', у: 'y', х: 'x', і: 'i', ј: 'j', ѕ: 's', ԁ: 'd', ɡ: 'g', һ: 'h', ӏ: 'l', ԛ: 'q', ԝ: 'w', ν: 'v', ο: 'o', α: 'a', ι: 'i', κ: 'k', τ: 't', ϲ: 'c', ɑ: 'a', ı: 'i', ʟ: 'l', ꞯ: 'q',
};
// Trocas comuns em domínios "quase iguais": 0→o, 1→l, rn→m, vv→w
const skeleton = (s) =>
  [...s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()]
    .map((c) => CONFUSABLES[c] ?? c)
    .join('')
    .replace(/0/g, 'o')
    .replace(/[1|]/g, 'l')
    .replace(/rn/g, 'm')
    .replace(/vv/g, 'w')
    .replace(/[^a-z0-9]/g, '');

/** Distância de Damerau-Levenshtein (troca de letras vizinhas conta 1). */
export function editDistance(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[a.length][b.length];
}

const scripts = (s) => {
  const set = new Set();
  for (const c of s) {
    if (/[a-z]/i.test(c) || /\p{Script=Latin}/u.test(c)) set.add('latino');
    else if (/\p{Script=Cyrillic}/u.test(c)) set.add('cirílico');
    else if (/\p{Script=Greek}/u.test(c)) set.add('grego');
    else if (/\p{L}/u.test(c)) set.add('outro');
  }
  return set;
};

const SUSPICIOUS_WORDS = ['login', 'signin', 'entrar', 'acesso', 'acessar', 'verificar', 'verificacao', 'validar', 'validacao', 'atualizar', 'atualizacao', 'seguranca', 'seguro', 'desbloqueio', 'desbloquear', 'bloqueio', 'premio', 'premiado', 'resgate', 'resgatar', 'pix', 'boleto', 'cadastro', 'recadastro', 'token', 'senha', 'conta', 'cartao', 'fatura', 'taxa', 'restituicao', 'indenizacao', 'encomenda', 'rastreio', 'suporte', 'app'];
const DANGEROUS_FILES = { apk: 'aplicativo Android fora da loja', exe: 'programa do Windows', scr: 'protetor de tela do Windows (é um programa)', msi: 'instalador do Windows', bat: 'script do Windows', cmd: 'script do Windows', vbs: 'script do Windows', ps1: 'script do PowerShell', jar: 'programa Java', js: 'script', hta: 'aplicativo HTML do Windows', iso: 'imagem de disco', lnk: 'atalho do Windows' };
const ARCHIVES = ['zip', 'rar', '7z'];

/** Tokens do domínio: "itau-desbloqueio2.com" → ["itau", "desbloqueio2", "itaudesbloqueio2"…] */
const tokensOf = (label) => label.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);

const brandOfDomain = (registrable) => BRANDS.find((b) => b.domains.some((d) => registrable === d || registrable.endsWith(`.${d}`)));

/** Marcas citadas num texto (subdomínio, caminho): palavra inteira, ou dentro de outra se a chave for longa. */
function brandsMentioned(text) {
  const plain = skeleton(text);
  const words = new Set(text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').split(/[^a-z0-9]+/).filter(Boolean));
  return BRANDS.filter((b) => b.keys.some((k) => words.has(k) || (k.length >= 6 && plain.includes(k))));
}

/** Normaliza o que a pessoa colou para virar URL (sem esquema: assume https). */
export function toUrl(input) {
  let raw = String(input ?? '').trim().replace(/^[<("'[]+|[>)"'\].,;!?]+$/g, '');
  if (!raw) return null;
  if (/^(www\.)/i.test(raw) || !/^[a-z][a-z0-9+.-]*:/i.test(raw)) raw = `https://${raw}`;
  try {
    return new URL(raw);
  } catch {
    return null;
  }
}

/** IPv4 escrito em decimal, hexadecimal ou octal ("http://3232235777") também é IP. */
const looksLikeNumericHost = (host) => /^(0x[0-9a-f]+|\d+)(\.(0x[0-9a-f]+|\d+)){0,3}$/i.test(host);

/**
 * Analisa um link. Devolve { url, parts, signals[], score, level, official }.
 * Cada sinal: { id, weight, severity: 'alto'|'medio'|'baixo'|'bom', title, detail }.
 */
export function analyzeUrl(input) {
  const raw = String(input ?? '').trim();
  const signals = [];
  const add = (id, weight, title, detail) => signals.push({ id, weight, severity: weight >= 30 ? 'alto' : weight >= 12 ? 'medio' : weight > 0 ? 'baixo' : 'bom', title, detail });

  if (/^\s*(javascript|data|vbscript|file):/i.test(raw)) {
    const scheme = raw.trim().split(':')[0].toLowerCase();
    add('esquema', 90, `Link "${scheme}:"`, scheme === 'file' ? 'Abre um arquivo do próprio computador (ou de uma pasta de rede), não um site.' : 'Não é um site: executa código ou carrega conteúdo embutido direto no navegador. Nenhuma empresa manda link assim.');
    return finish({ input: raw, url: null, parts: null, signals, official: null });
  }
  const url = toUrl(raw);
  if (!url || !/^https?:$/.test(url.protocol) || !url.hostname) return { input: raw, error: 'Não parece um link de site.', signals: [], score: 0, level: null };

  const host = url.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  const unicodeHost = toUnicode(host);
  const d = parseDomain(host, { allowPrivateDomains: true });
  const registrable = d.isIp ? host : (d.domain ?? host);
  const icannDomain = parseDomain(host).domain ?? registrable;
  const subdomain = d.isIp ? '' : (d.subdomain ?? '');
  // numa hospedagem gratuita (sites.google.com, *.github.io…) quem publica não é a dona do domínio
  const onFreeHost = FREE_HOSTS.some((x) => host === x || host.endsWith(`.${x}`));
  const officialBrand = d.isIp || onFreeHost ? null : brandOfDomain(icannDomain);
  const parts = {
    scheme: url.protocol.replace(':', ''),
    userinfo: url.username ? decodeURIComponent(`${url.username}${url.password ? `:${url.password}` : ''}`) : null,
    subdomain: subdomain ? toUnicode(subdomain) : '',
    domain: toUnicode(registrable),
    port: url.port || null,
    path: decodeSafe(url.pathname),
    query: decodeSafe(url.search),
    host: unicodeHost,
    asciiHost: host,
  };

  // 1) o "@": tudo antes dele é ignorado pelo navegador
  if (url.username || /^https?:\/\/[^/?#]*@/i.test(raw.startsWith('http') ? raw : `https://${raw}`)) {
    add('arroba', 45, 'Tem "@" antes do endereço', `O navegador ignora tudo o que vem antes do @. "${parts.userinfo}" é só enfeite — o site de verdade é ${unicodeHost}.`);
  }
  // 2) IP no lugar do nome
  if (d.isIp || looksLikeNumericHost(host)) add('ip', 40, 'Endereço numérico (IP) no lugar do nome', 'Empresas sérias usam um nome de domínio. Um IP (às vezes escrito como um número só) esconde quem é o dono.');
  // 3) sem HTTPS
  if (url.protocol === 'http:') add('http', 8, 'Sem HTTPS', 'A conexão não é criptografada. Em página que pede senha ou cartão, isso é motivo para desconfiar.');
  // 4) porta estranha
  if (url.port && !['80', '443'].includes(url.port)) add('porta', 15, `Porta incomum (${url.port})`, 'Sites públicos quase nunca usam outra porta. É comum em painéis caseiros e servidores improvisados.');

  // 5) domínio internacional e letras de outros alfabetos
  if (unicodeHost !== host) {
    const sc = scripts(unicodeHost.replace(/\.[^.]+$/, ''));
    if (sc.size > 1 || [...unicodeHost].some((c) => CONFUSABLES[c])) add('homografo', 55, 'Letras de outro alfabeto disfarçadas', `O endereço aparece como "${unicodeHost}", mas tem letras do alfabeto ${[...sc].filter((s) => s !== 'latino').join(' e ') || 'de outra língua'} que se parecem com as nossas. Por dentro ele é "${host}".`);
    else add('idn', 6, 'Domínio com acento ou caractere especial', `Por dentro o endereço é "${host}". Pode ser legítimo, mas confira com cuidado.`);
  }

  // 6) marcas: oficial, imitação no nome, citação no subdomínio ou no caminho
  const label = d.domainWithoutSuffix ?? registrable;
  const labelSkeleton = skeleton(toUnicode(label));
  if (officialBrand) {
    add('oficial', 0, `Domínio oficial de ${officialBrand.name}`, `${icannDomain} pertence a ${officialBrand.name}.`);
  } else if (!d.isIp) {
    // na hospedagem gratuita o domínio é da própria plataforma: o que importa é o que vem antes/depois
    const hostOwner = onFreeHost ? brandOfDomain(icannDomain) : null;
    for (const b of onFreeHost ? [] : BRANDS) {
      const officialLabels = b.domains.map((x) => x.split('.')[0]);
      // imitação do próprio nome: "itaú", "lta u", "bradescco", "nubamk"
      const near = officialLabels.find((o) => o.length >= 4 && labelSkeleton !== o && (skeleton(o) === labelSkeleton || editDistance(labelSkeleton, o) <= (o.length >= 8 ? 2 : 1)));
      const sameSkeleton = officialLabels.find((o) => skeleton(o) === labelSkeleton);
      if (sameSkeleton && label !== sameSkeleton) {
        add('marca-imitada', 60, `Imita o domínio de ${b.name}`, `"${toUnicode(registrable)}"${toUnicode(registrable) !== registrable ? ` (por dentro, "${registrable}")` : ''} foi escrito para parecer ${b.domains[0]}, mas é outro domínio.`);
        break;
      }
      if (near) {
        add('marca-parecida', 55, `Nome quase igual ao de ${b.name}`, `"${toUnicode(registrable)}" difere de ${b.domains.find((x) => x.startsWith(near))} por uma ou duas letras — truque comum para enganar a leitura rápida.`);
        break;
      }
      const tokens = tokensOf(label);
      const hit = b.keys.find((k) => tokens.includes(k) || (k.length >= 6 && label.toLowerCase().replace(/[^a-z0-9]/g, '').includes(k)));
      if (hit) {
        add('marca-no-nome', 50, `Usa o nome ${b.name} num domínio que não é da marca`, `"${toUnicode(registrable)}" tem "${hit}" no nome, mas os domínios oficiais são ${b.domains.join(', ')}.`);
        break;
      }
    }
    const notOwner = (list) => list.filter((b) => b !== hostOwner);
    const inSub = notOwner(brandsMentioned(subdomain));
    if (inSub.length && !signals.some((s) => s.id.startsWith('marca'))) {
      add('marca-no-subdominio', 55, `${inSub[0].name} aparece no começo, mas o site é outro`, `Lido de trás para frente, quem manda no endereço é "${toUnicode(registrable)}". O "${toUnicode(subdomain)}" na frente foi escolhido pelo dono desse domínio para parecer ${inSub[0].domains[0]}.`);
    }
    const inPath = notOwner(brandsMentioned(`${url.pathname} ${url.search}`));
    if (inPath.length && !signals.some((s) => s.id.startsWith('marca'))) add('marca-no-caminho', 25, `Cita ${inPath[0].name} no caminho`, `O nome aparece depois da barra, mas o site é "${toUnicode(registrable)}", que não pertence a ${inPath[0].name}.`);
    // "gov" fora do gov.br
    if (/(^|[^a-z])gov([^a-z]|$)|govbr/.test(host) && !host.endsWith('.gov.br') && host !== 'gov.br' && !signals.some((s) => s.id.startsWith('marca'))) {
      add('gov-falso', 55, 'Parece governo, mas não é gov.br', 'Os sites do governo brasileiro terminam em .gov.br. Qualquer outro final (gov-br.com, govbr.site) é de outra pessoa.');
    }
  }

  // 7) encurtador e hospedagem gratuita
  const isShortener = SHORTENERS.some((s) => host === s || host.endsWith(`.${s}`));
  if (isShortener) add('encurtador', 20, 'Link encurtado', `${host} esconde o destino real até alguém abrir. Golpes usam muito; se a mensagem é de uma empresa, prefira o site ou o app oficial.`);
  const freeHost = FREE_HOSTS.find((s) => host === s || host.endsWith(`.${s}`));
  const brandSignal = signals.some((s) => s.id.startsWith('marca') || s.id === 'gov-falso');
  if (freeHost) add('hospedagem-gratis', brandSignal ? 25 : 8, 'Página em hospedagem gratuita', `${freeHost} permite que qualquer pessoa crie uma página em minutos.${brandSignal ? ' Banco e governo não usam isso.' : ''}`);

  // 8) palavras de isca e estrutura do endereço
  if (!officialBrand) {
    const words = new Set(`${host} ${url.pathname}`.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').split(/[^a-z0-9]+/).filter(Boolean));
    const bait = SUSPICIOUS_WORDS.filter((w) => words.has(w));
    if (bait.length) add('isca', Math.min(6 * bait.length, 18), 'Palavras de isca', `"${bait.slice(0, 4).join('", "')}" — termos comuns em páginas falsas de login, desbloqueio ou prêmio.`);
    const hyphens = (toUnicode(label).match(/-/g) ?? []).length; // "xn--" não conta
    if (hyphens >= 2) add('hifens', 8, 'Domínio com muitos hífens', `"${registrable}" emenda várias palavras, típico de domínio registrado às pressas para um golpe.`);
  }
  const levels = subdomain ? subdomain.split('.').length : 0;
  if (levels >= 3 && !officialBrand) add('subdominios', 10, 'Muitos subdomínios', `${levels} níveis antes do domínio: endereços longos escondem o domínio real no meio.`);
  if (raw.length > 150) add('longo', 5, 'Endereço muito longo', `${raw.length} caracteres: costuma ser para o domínio real sumir da tela do celular.`);
  if (/%[0-9a-f]{2}/i.test(url.hostname) || /%25[0-9a-f]{2}/i.test(raw)) add('codificado', 15, 'Caracteres codificados', 'O endereço tem trechos em %xx (às vezes codificados duas vezes), usados para esconder o destino de filtros.');

  // 9) redirecionamento para outro site dentro do próprio link
  for (const [k, v] of url.searchParams) {
    const target = /^(https?:)?\/\//i.test(v) ? toUrl(v.startsWith('//') ? `https:${v}` : v) : null;
    if (target && parseDomain(target.hostname).domain !== icannDomain) {
      add('redirecionamento', officialBrand ? 30 : 15, 'Leva para outro site', `O parâmetro "${k}" manda para ${target.hostname}. Mesmo começando num site conhecido, o destino final é outro.`);
      break;
    }
  }

  // 10) arquivo para baixar
  const ext = /\.([a-z0-9]{2,4})$/i.exec(url.pathname)?.[1]?.toLowerCase();
  if (ext && DANGEROUS_FILES[ext]) add('arquivo', 45, `Baixa um arquivo .${ext}`, `É um ${DANGEROUS_FILES[ext]}. Só instale programas das lojas oficiais ou do site do fabricante.`);
  else if (ext && ARCHIVES.includes(ext)) add('compactado', 15, `Baixa um arquivo .${ext}`, 'Arquivos compactados escondem o que há dentro; golpes usam para mandar programas.');

  return finish({ input: raw, url: url.href, parts, signals, official: officialBrand?.name ?? null });
}

function decodeSafe(s) {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}

function finish(r) {
  let score = Math.min(100, r.signals.reduce((s, x) => s + x.weight, 0));
  // domínio oficial sem nenhum sinal forte: sem pontos (o @, o redirecionamento e o arquivo continuam contando)
  if (r.official && !r.signals.some((s) => s.severity === 'alto')) score = Math.min(score, 15);
  const level = [...LEVELS].reverse().find((l) => score >= l.min);
  r.signals.sort((a, b) => b.weight - a.weight);
  return { ...r, score, level: level.id, levelLabel: level.label };
}

// ───────────────────────────────────────────── mensagens inteiras
const MESSAGE_CUES = [
  { id: 'urgencia', weight: 12, title: 'Pressa', test: /\b(urgente|imediatamente|agora mesmo|hoje ainda|em at[eé] \d+ ?(h|horas|min|dias)|[uú]ltimo aviso|prazo final|expira(m|r)? (hoje|em))\b/i, detail: 'Golpes criam pressa para a pessoa não parar para pensar.' },
  { id: 'ameaca', weight: 15, title: 'Ameaça de bloqueio ou multa', test: /\b(bloquead[ao]|suspens[ao]|cancelad[ao]|desativad[ao]|negativad[ao]|protesto|multa|pend[eê]ncia|irregular)/i, detail: 'Avisos de conta bloqueada ou dívida são a isca mais comum.' },
  { id: 'dinheiro', weight: 12, title: 'Promessa de dinheiro ou prêmio', test: /\b(pr[eê]mio|sorteado|ganhou|restitui[çc][aã]o|reembolso|indeniza[çc][aã]o|valores? a receber|dinheiro esquecido|cashback)\b/i, detail: 'Dinheiro "a receber" é a isca de muitos golpes, inclusive os que imitam o governo.' },
  { id: 'pagamento', weight: 10, title: 'Pede pagamento', test: /\b(pix|boleto|taxa|tarifa|pagamento pendente|libera[çc][aã]o)\b/i, detail: 'Cobrança de "taxa" para liberar encomenda, prêmio ou empréstimo é golpe clássico.' },
  { id: 'credenciais', weight: 20, title: 'Pede senha ou código', test: /\b(senha|c[oó]digo de (seguran[çc]a|verifica[çc][aã]o|acesso)|token|cvv|c[oó]digo que (voc[eê] )?recebeu)\b/i, detail: 'Nenhuma empresa pede senha ou o código que chegou por SMS. Quem pede é golpista.' },
  { id: 'encomenda', weight: 10, title: 'Encomenda retida', test: /\b(encomenda|pacote|objeto|entrega)\b[^.!?]{0,25}?\b(retid[ao]|aguardando|parad[ao]|n[aã]o entregue|tributad[ao])/i, detail: 'Mensagens de "encomenda retida" com link de pagamento imitam os Correios e transportadoras.' },
];

/** Encontra os links num texto (com ou sem https://; "itau-desbloqueio.com" também conta). */
export function extractLinks(text) {
  const found = [];
  const seen = new Set();
  const re = /\b((?:https?:\/\/|www\.)[^\s<>"']+|[a-z0-9][a-z0-9-]*(?:\.[a-z0-9-]+)+\.?(?:\/[^\s<>"']*)?)/gi;
  let m;
  while ((m = re.exec(String(text ?? '')))) {
    let link = m[1].replace(/[.,;:!?)\]}'"]+$/, '');
    // e-mail não é link
    const before = text[m.index - 1];
    if (before === '@') continue;
    if (!/^(https?:\/\/|www\.)/i.test(link)) {
      // sem esquema: só aceita se o final for um domínio de verdade (com.br, xyz…), não "v1.2" ou "R$ 10.00"
      const host = link.split('/')[0];
      const p = parseDomain(host);
      if (!p.domain || !p.isIcann || /^\d+(\.\d+)*$/.test(host)) continue;
    }
    if (!seen.has(link)) {
      seen.add(link);
      found.push(link);
    }
  }
  return found;
}

/** Analisa uma mensagem colada: os links e os sinais do texto. */
export function analyzeMessage(text) {
  const links = extractLinks(text).map(analyzeUrl).filter((r) => !r.error);
  const cues = MESSAGE_CUES.filter((c) => c.test.test(text)).map(({ id, weight, title, detail }) => ({ id, weight, title, detail, severity: weight >= 20 ? 'alto' : 'medio' }));
  const linkScore = Math.max(0, ...links.map((l) => l.score));
  const cueScore = Math.min(40, cues.reduce((s, c) => s + c.weight, 0));
  // sinais do texto só pesam junto com um link (ou um pedido de senha/código)
  let score = links.length ? Math.min(100, linkScore + (linkScore >= 20 ? cueScore : Math.round(cueScore / 2))) : cues.some((c) => c.id === 'credenciais') ? Math.min(100, cueScore + 25) : Math.round(cueScore / 2);
  if (links.length && links.every((l) => l.official) && linkScore < 20) score = Math.min(score, 30);
  const level = [...LEVELS].reverse().find((l) => score >= l.min);
  return { links, cues, score, level: level.id, levelLabel: level.label };
}
