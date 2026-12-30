import '@fontsource/pt-sans/400.css';
import '@fontsource/pt-sans/700.css';
import '@fontsource/pt-mono/400.css';
import './style.css';
import { $, $$, h, fill } from './dom.js';
import { analyzeMessage, analyzeUrl } from '../shared/analyze.js';

// Exemplos com domínios inventados para a demonstração (não abra: são só texto)
const EXAMPLES = {
  mensagem: 'CORREIOS: Sua encomenda está retida por falta de pagamento da taxa de importação. Regularize hoje para não ser devolvida: https://correios-entrega.online/rastreio?cod=BR10293',
  arroba: 'https://www.bradesco.com.br@login-bradesco.net/acesso',
  subdominio: 'https://itau.com.br.desbloqueio-conta.xyz/pix/validar',
  homografo: 'https://xn--80ak6aa92e.com/id/login',
  oficial: 'https://www.gov.br/receitafederal/pt-br',
};

const SEVERITY_LABEL = { alto: 'Grave', medio: 'Médio', baixo: 'Leve', bom: 'Bom sinal' };

function anatomy(r) {
  const p = r.parts;
  if (!p) return null;
  // caracteres fora do ASCII aparecem marcados: é assim que se vê o "а" cirílico no meio de "apple"
  const marked = (text) => [...text].map((c) => (/[^\x00-\x7f]/.test(c) ? h('mark', { title: `U+${c.codePointAt(0).toString(16).toUpperCase().padStart(4, '0')}` }, c) : c));
  const seg = (cls, text, note) => (text ? h('span', { class: `seg seg--${cls}`, title: note ?? '' }, ...(cls === 'domain' || cls === 'sub' ? marked(text) : [text])) : null);
  return h(
    'div',
    { class: 'anatomy' },
    h('p', { class: 'anatomy__url' },
      seg('scheme', `${p.scheme}://`),
      p.userinfo ? seg('userinfo', `${p.userinfo}@`, 'Ignorado pelo navegador') : null,
      p.subdomain ? seg('sub', `${p.subdomain}.`, 'Escolhido pelo dono do domínio') : null,
      seg('domain', p.domain, 'Quem manda no endereço'),
      p.port ? seg('port', `:${p.port}`) : null,
      p.path && p.path !== '/' ? seg('path', p.path) : null,
      p.query ? seg('path', p.query) : null,
    ),
    h('p', { class: 'anatomy__owner' }, 'Quem manda neste endereço: ', h('strong', {}, p.domain), r.official ? h('span', { class: 'tag tag--ok' }, `oficial · ${r.official}`) : null),
    p.host !== p.asciiHost ? h('p', { class: 'anatomy__note' }, 'Por dentro, o endereço é ', h('code', {}, p.asciiHost)) : null,
  );
}

function signalList(signals) {
  return h(
    'ul',
    { class: 'signals' },
    signals.map((s) => h('li', { class: 'signal', dataset: { severity: s.severity } }, h('span', { class: 'signal__sev' }, SEVERITY_LABEL[s.severity]), h('div', {}, h('p', { class: 'signal__title' }, s.title), h('p', { class: 'signal__detail' }, s.detail)))),
  );
}

function linkCard(r) {
  return h(
    'article',
    { class: 'link', dataset: { level: r.level } },
    h('header', { class: 'link__head' }, h('span', { class: 'badge' }, r.levelLabel), h('span', { class: 'link__score' }, `${r.score}/100`), h('code', { class: 'link__input' }, r.input)),
    anatomy(r),
    r.signals.length ? signalList(r.signals) : h('p', { class: 'link__clean' }, 'Nenhum sinal encontrado no endereço.'),
  );
}

function render() {
  const text = $('#text').value;
  const verdict = $('#verdict');
  if (!text.trim()) {
    verdict.hidden = true;
    $('#advice').hidden = true;
    fill($('#links'));
    return;
  }
  // um link só (sem espaços) é analisado direto; texto com espaços é tratado como mensagem
  const single = !/\s/.test(text.trim()) && /^[a-z][a-z0-9+.-]*:|\./i.test(text.trim());
  const result = single ? (() => { const r = analyzeUrl(text); return { links: r.error ? [] : [r], cues: [], score: r.score ?? 0, level: r.level, levelLabel: r.levelLabel, error: r.error }; })() : analyzeMessage(text);
  verdict.hidden = false;
  if (result.error) {
    verdict.dataset.level = 'erro';
    $('#v-level').textContent = 'Não reconhecido';
    $('#v-score').textContent = '';
    $('#v-meter').style.width = '0%';
    $('#v-summary').textContent = `${result.error} Cole o endereço completo ou a mensagem inteira.`;
    fill($('#v-cues'));
    fill($('#links'));
    $('#advice').hidden = true;
    return;
  }
  verdict.dataset.level = result.level;
  $('#v-level').textContent = result.levelLabel;
  $('#v-score').textContent = `${result.score}/100`;
  $('#v-meter').style.width = `${result.score}%`;
  const n = result.links.length;
  const bad = result.links.filter((l) => l.score >= 45).length;
  $('#v-summary').textContent = single
    ? result.links[0]?.official && result.score < 20
      ? `O domínio é o oficial de ${result.links[0].official}.`
      : result.score >= 45
        ? 'O endereço tem sinais fortes de golpe. Não abra.'
        : result.score >= 20
          ? 'Há sinais que pedem cuidado.'
          : 'Nenhum sinal de golpe no endereço.'
    : n
      ? `${n} link${n === 1 ? '' : 's'} na mensagem${bad ? `, ${bad} suspeito${bad === 1 ? '' : 's'}` : ''}${result.cues.length ? `; o texto tem ${result.cues.length} ${result.cues.length === 1 ? 'sinal' : 'sinais'} de golpe` : ''}.`
      : `Nenhum link na mensagem${result.cues.length ? `, mas o texto tem ${result.cues.length} ${result.cues.length === 1 ? 'sinal' : 'sinais'} de golpe` : ''}.`;
  fill($('#v-cues'), result.cues.map((c) => h('li', { class: 'signal', dataset: { severity: c.severity } }, h('span', { class: 'signal__sev' }, SEVERITY_LABEL[c.severity]), h('div', {}, h('p', { class: 'signal__title' }, c.title), h('p', { class: 'signal__detail' }, c.detail)))));
  fill($('#links'), result.links.map(linkCard));
  $('#advice').hidden = result.score < 20;
}

let timer;
$('#text').addEventListener('input', () => {
  clearTimeout(timer);
  timer = setTimeout(render, 120);
});
for (const b of $$('[data-example]')) {
  b.addEventListener('click', () => {
    $('#text').value = EXAMPLES[b.dataset.example];
    render();
  });
}
render();
