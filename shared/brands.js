// Marcas muito imitadas em golpes no Brasil e os domínios oficiais de cada uma.
// Lista do projeto, só com domínios que as próprias empresas e órgãos usam; serve para
// reconhecer imitações ("itau-desbloqueio.com") e também o endereço verdadeiro.
// `keys` são as formas do nome que aparecem nos golpes. Chaves curtas (bb, gov, inter) só contam
// como palavra inteira ("bb-seguro"), nunca dentro de outra ("internet").

export const BRANDS = [
  { name: 'Itaú', keys: ['itau', 'itauunibanco', 'personnalite'], domains: ['itau.com.br', 'itau.com', 'itaupersonnalite.com.br'] },
  { name: 'Bradesco', keys: ['bradesco', 'bradescard'], domains: ['bradesco.com.br', 'bradescard.com.br', 'bradescoseguros.com.br'] },
  { name: 'Banco do Brasil', keys: ['bancodobrasil', 'bb'], domains: ['bb.com.br'] },
  { name: 'Caixa', keys: ['caixa', 'caixatem', 'cef'], domains: ['caixa.gov.br'] },
  { name: 'Santander', keys: ['santander'], domains: ['santander.com.br', 'santander.com'] },
  { name: 'Nubank', keys: ['nubank', 'nuconta'], domains: ['nubank.com.br', 'nu.com.br'] },
  { name: 'Banco Inter', keys: ['bancointer', 'inter'], domains: ['bancointer.com.br', 'inter.co'] },
  { name: 'C6 Bank', keys: ['c6bank'], domains: ['c6bank.com.br'] },
  { name: 'PicPay', keys: ['picpay'], domains: ['picpay.com'] },
  { name: 'Mercado Pago', keys: ['mercadopago'], domains: ['mercadopago.com.br', 'mercadopago.com'] },
  { name: 'Mercado Livre', keys: ['mercadolivre', 'mercadolibre'], domains: ['mercadolivre.com.br', 'mercadolibre.com'] },
  { name: 'Sicoob', keys: ['sicoob'], domains: ['sicoob.com.br'] },
  { name: 'Sicredi', keys: ['sicredi'], domains: ['sicredi.com.br'] },
  { name: 'Governo Federal', keys: ['govbr', 'gov', 'receitafederal', 'receita', 'inss', 'detran', 'serpro'], domains: ['gov.br'] },
  { name: 'Correios', keys: ['correios', 'sedex'], domains: ['correios.com.br'] },
  { name: 'Serasa', keys: ['serasa', 'serasaexperian', 'limpanome'], domains: ['serasa.com.br', 'serasaexperian.com.br'] },
  { name: 'Magalu', keys: ['magalu', 'magazineluiza'], domains: ['magazineluiza.com.br', 'magalu.com', 'magalu.com.br'] },
  { name: 'Americanas', keys: ['americanas'], domains: ['americanas.com.br'] },
  { name: 'Amazon', keys: ['amazon'], domains: ['amazon.com.br', 'amazon.com'] },
  { name: 'Shopee', keys: ['shopee'], domains: ['shopee.com.br', 'shopee.com'] },
  { name: 'Netflix', keys: ['netflix'], domains: ['netflix.com'] },
  { name: 'WhatsApp', keys: ['whatsapp'], domains: ['whatsapp.com', 'whatsapp.net', 'wa.me'] },
  { name: 'Instagram', keys: ['instagram'], domains: ['instagram.com'] },
  { name: 'Facebook', keys: ['facebook'], domains: ['facebook.com', 'fb.com'] },
  { name: 'Google', keys: ['google', 'gmail'], domains: ['google.com', 'google.com.br', 'gmail.com', 'youtube.com', 'goo.gl'] },
  { name: 'Microsoft', keys: ['microsoft', 'outlook', 'office365', 'hotmail'], domains: ['microsoft.com', 'live.com', 'outlook.com', 'office.com', 'microsoftonline.com'] },
  { name: 'Apple', keys: ['apple', 'icloud', 'appleid'], domains: ['apple.com', 'icloud.com'] },
];

// Encurtadores: o destino real fica escondido até alguém abrir o link.
export const SHORTENERS = ['bit.ly', 'bitly.com', 'tinyurl.com', 'cutt.ly', 'is.gd', 'v.gd', 't.co', 'rebrand.ly', 'shorturl.at', 'tiny.cc', 'ow.ly', 'buff.ly', 'encurtador.com.br', 'l1nk.dev', 's.id', 'rb.gy', 'shre.ink', 't.ly', 'urlz.fr', 'abre.ai', 'abre.bio'];

// Hospedagens gratuitas e construtores de site: legítimos, mas qualquer um cria uma página.
export const FREE_HOSTS = ['web.app', 'firebaseapp.com', 'github.io', 'vercel.app', 'netlify.app', 'pages.dev', 'workers.dev', 'herokuapp.com', 'onrender.com', 'glitch.me', 'repl.co', 'weebly.com', 'wixsite.com', 'blogspot.com', '000webhostapp.com', 'square.site', 'webflow.io', 'carrd.co', 'godaddysites.com', 'sites.google.com', 'forms.gle', 'ngrok.io', 'ngrok-free.app', 'trycloudflare.com'];
