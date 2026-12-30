![Detector de links suspeitos](.github/banner.png)

# Detector de links suspeitos

[![Testes](https://github.com/CodeWhispering/suspicious-link-detector/actions/workflows/testes.yml/badge.svg)](https://github.com/CodeWhispering/suspicious-link-detector/actions/workflows/testes.yml)

Cole um link, ou a mensagem inteira que chegou por SMS, WhatsApp ou e-mail, e veja os sinais de golpe explicados em português. **O link nunca é aberto**: a análise é feita só sobre o texto do endereço, no próprio navegador, e nada é enviado a lugar nenhum.

![Mensagem de "encomenda retida": muito suspeito — o domínio usa o nome Correios, a mensagem pede taxa](screenshots/desktop.png)

## O que ele mostra

### A anatomia do link

O endereço aparece dividido em partes, com **o domínio que manda nele em destaque**. Quem não está acostumado lê o endereço da esquerda para a direita, mas quem manda é o final do nome:

| Endereço | Quem manda |
|---|---|
| `https://itau.com.br.desbloqueio-conta.xyz/pix` | `desbloqueio-conta.xyz` |
| `https://www.bradesco.com.br@login-bradesco.net/` | `login-bradesco.net` (o que vem antes do `@` aparece riscado: o navegador ignora) |
| `https://аррӏе.com` | `xn--80ak6aa92e.com`, com cada letra de outro alfabeto marcada em vermelho |

O domínio é calculado pela **Public Suffix List** (biblioteca `tldts`): `exemplo.com.br`, `exemplo.gov.br` e `exemplo.github.io` são separados do jeito certo.

### Os sinais

| Sinal | Peso |
|---|---|
| Link `javascript:`, `data:`, `vbscript:` ou `file:` | grave |
| `@` antes do endereço (o que vem antes é enfeite) | grave |
| **Letras de outro alfabeto** disfarçadas (homógrafo: `а` cirílico no lugar de `a`) | grave |
| **Imitação de marca**: o mesmo desenho do nome (`g00gle`, `arnazon`), uma ou duas letras trocadas (`nubamk`, `bradescco`), o nome dentro de outro domínio (`itau-desbloqueio.top`, `bb-seguranca.com`) ou no começo do endereço (`itau.com.br.golpe.xyz`) | grave |
| "Governo" fora do `.gov.br` (`gov-br.site`) | grave |
| Download de `.apk`, `.exe`, `.scr`, `.msi`, `.bat`, `.vbs`… | grave |
| Endereço numérico (IP), inclusive escrito como um número só (`http://3232235777`) | grave |
| Encurtador (bit.ly, encurtador.com.br…): o destino fica escondido | médio |
| Página em hospedagem gratuita (sites.google.com, github.io, vercel.app…). Grave se cita uma marca | médio |
| Redirecionamento para outro site dentro do link (`?url=https://…`), inclusive a partir de um site conhecido | médio |
| Porta incomum, caracteres codificados (`%xx`), sem HTTPS, muitos subdomínios ou hífens, palavras de isca (login, desbloqueio, pix, prêmio…) | leve |

**Marcas reconhecidas**: 27 das mais imitadas em golpes no Brasil, com os domínios oficiais de cada uma (`shared/brands.js`):

- bancos: Itaú, Bradesco, BB, Caixa, Santander, Nubank, Inter, C6, PicPay, Mercado Pago, Sicoob, Sicredi;
- Governo Federal, Correios e Serasa;
- lojas: Mercado Livre, Magalu, Americanas, Amazon, Shopee;
- Netflix, WhatsApp, Instagram, Facebook, Google, Microsoft e Apple.

O domínio oficial ganha o selo "oficial". Nomes curtos (bb, gov, inter) só contam como palavra inteira, para "internet" não virar Banco Inter.

### Mensagens inteiras

Na mensagem colada, o detector:

- **acha os links**, com ou sem `https://` (`itau-desbloqueio.xyz` também conta), sem confundir e-mail, número de versão ou valor em reais;
- **lê o texto**: pressa, ameaça de bloqueio, promessa de dinheiro, pedido de Pix ou taxa, **pedido de senha ou do código do SMS** (suspeito mesmo sem link) e "encomenda retida".

Os sinais do texto somam aos do link.

**Níveis**:

| Nível | Pontos |
|---|---|
| Sem sinais de golpe | 0 a 19 |
| Atenção | 20 a 44 |
| Suspeito | 45 a 69 |
| Muito suspeito | 70 a 100 |

Quando há sinais, o painel mostra o que fazer: não clicar, abrir o app oficial, trocar a senha se já tiver digitado.

## Limitações

**É heurística**: aponta sinais comuns e explica cada um, mas um link sem sinais não é garantia de segurança. Golpes novos usam domínios com nomes neutros.

Para não abrir nada, o detector **não**:

- segue encurtadores;
- consulta listas de bloqueio;
- verifica a idade do domínio.

## Como rodar

> **No Windows:** dois cliques em `iniciar.bat` instalam as dependências (só na primeira vez) e abrem o projeto.

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # site estático em dist/
```

### Linha de comando

```bash
npm run links -- "https://itau.com.br.desbloqueio-conta.xyz/pix"
npm run links -- --mensagem "Sua conta será bloqueada hoje. Atualize em bb-seguranca.com"
type links.txt | npm run links -- --json         # Windows (no Linux: cat), um link por linha
```

**Código de saída**: 0 nenhum suspeito, 1 algum "suspeito" ou "muito suspeito", 2 erro. Isso permite filtrar links num script, por exemplo os de uma caixa de e-mail exportada.

## Tecnologias

- **JavaScript puro**:
  - `shared/analyze.js`: os sinais, a pontuação e a análise da mensagem;
  - `shared/punycode.js`: decodificação RFC 3492, conferida contra o `node:url`;
  - `shared/brands.js`: marcas, encurtadores e hospedagens gratuitas.
- **tldts** (MIT): Public Suffix List.
- **Vite**, com as fontes PT Sans e PT Mono (Fontsource). O visual é escuro e monocromático, e a cor só aparece no veredito.
- **Testes**: Vitest + jsdom.

## Estrutura

```
suspicious-link-detector/
├── bin/links.js            # Linha de comando
├── shared/                 # analyze.js · brands.js · punycode.js
├── src/                    # Painel: main.js, style.css, dom.js
└── tests/
```

## Testes

```bash
npm test
```

21 testes:

- **Sites oficiais**: sem falso positivo em Itaú, gov.br e subdomínios, Microsoft, `internet.com.br`, GitHub.
- **Truques**:
  - `@`;
  - marca no começo do endereço;
  - homógrafo cirílico e acento;
  - nome quase igual (letra trocada, `rn`→`m`, `0`→`o`, troca de vizinhas);
  - marca no nome, gov falso;
  - IP decimal, porta, encurtador, `.apk` e `.zip`;
  - hospedagem gratuita;
  - `javascript:` e `data:`.
- **Punycode**: igual ao do Node.
- **Mensagens**:
  - extração de links sem pegar e-mail, versão e valor;
  - "encomenda retida" com taxa;
  - pedido de código sem link;
  - mensagem comum sem sinais.
- **Linha de comando**: argumentos, entrada padrão, JSON, mensagem, códigos de saída.
- **Painel** (jsdom):
  - veredito e sinais da mensagem;
  - anatomia com o domínio real;
  - `@` riscado;
  - **cada letra cirílica marcada com o código Unicode**;
  - site oficial;
  - texto sem link;
  - entrada inválida.

Também verificado no Chrome (desktop e mobile).

## Licença

MIT
