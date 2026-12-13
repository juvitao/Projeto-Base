# DESIGN-VORA: especificação visual fechada

Versão de 12/12/2026. Este documento é a única direção visual do Vora. Ele substitui a seção 2.11, a composição da página inicial da seção 3.2 e a verificação da etapa H2 de `docs/PLANO-CORRECOES-2026-12.md` naquilo que for visual. Em caso de conflito, este documento vence.

Pedido do dono, literal: "visual mais moderno", "o mais simplificado possível", "separa o que vai ser pessoal do que vai ser da empresa", "o mais mastigado possível", "tipo Nubank, bem simples e limpo". Ele achou o visual atual com muito branco e difícil de entender, e gostou do modo escuro.

Da referência entra só a estrutura (um número grande no topo, atalhos redondos com nome, listas de linha inteira clicável com seta, uma ação principal, frase curta). Nada da identidade dela: sem roxo, sem logotipo, sem nomes de produto, sem ilustração, sem texto copiado.

**Estado de verificação.** Os contrastes da seção 2 foram calculados pela fórmula WCAG sobre os valores HSL (script em node, 12/12/2026). Nenhuma tela foi montada nem aberta em navegador. Alturas e encaixe em 390 px são projeto e só valem depois de medidos na etapa H3.

## 0. Ajuste do dono em 13/12/2026 (vence o resto deste documento)

Ao ver o Início já montado, o dono disse: "foca bem também no UX e no layout de tudo. Não quero nada solto e flutuante demais. Tem que ser PC e mobile, porque a pessoa pode abrir pelo celular."

O que isso obriga, em todas as telas:

1. **Nada solto no fundo.** Número principal, fileira de atalhos, título de seção e texto de apoio ficam sempre dentro de um bloco com fundo e borda (card), nunca direto sobre o fundo da página. No Início, "Vendi hoje" e os atalhos formam um único card de topo.
2. **Grade alinhada.** No computador as colunas começam na mesma linha de topo e terminam alinhadas; blocos vizinhos têm a mesma altura quando ficam lado a lado. Nenhuma coluna termina com metade da tela vazia: se sobrar espaço, a coluna recebe conteúdo útil (últimas vendas, acabando no estoque) ou a página vira uma coluna só.
3. **Cabeçalho de página fixo e igual em todas as telas:** título da tela, frase curta e a ação principal à direita (embaixo, em largura total, no celular). Nada de saudação solta como "Oi" sem nome e sem função.
4. **Estado vazio compacto.** Lista vazia ocupa uma linha com ícone, frase e botão do próximo passo, não um bloco alto com ícone no meio.
5. **Computador e celular equivalentes.** Toda função existe nos dois. Cada tela é conferida em 1280x800 e em 390x844: sem rolagem horizontal, sem texto cortado, área de toque de 44 px, ação principal ao alcance do polegar.
6. **Ritmo único de espaçamento** entre blocos (um valor só por tela), para nada parecer flutuando.

### 0.1 Como a base aplica o ajuste (13/12/2026)

Onde este trecho diverge das seções 2.6, 3 e 4, vale este trecho.

- **Largura:** a casca (`DashboardLayout`) dá 1120 px a todas as telas. Não existe mais coluna de 640 nem de 720 px perdida no meio.
- **Moldura da tela:** `shared/Page` (cabeçalho em card com título, frase e ação principal) e `PageGrid` (duas colunas iguais no computador, cards da mesma linha com a mesma altura) e `PageSplit` (telas de lista: a lista em dois terços e os cards de apoio na coluna ao lado, alinhados no topo), os três em `shared/Page.tsx`. Espaço entre blocos: 16 px, sempre.
- **Ação principal no celular:** faixa fixa de largura total encostada em cima da barra inferior (não é botão flutuando). Por isso o círculo "Vender" da barra tem 48 px e sobe 12 px.
- **Cards:** `SectionCard` tem o título dentro do card. `HeroNumber` é o card de topo e recebe embaixo os atalhos (`QuickActions`) ou linhas de resumo (`ListRow`).
- **Linha:** `ListRow` sem `to` e sem `onClick` é linha parada, sem seta.
- **Vazio e erro:** `EmptyState` e `LoadError` ocupam uma linha (ícone, frase, próximo passo). `ListSkeleton` é a espera de lista.
- **Folha:** `shared/FormSheet` é o único componente de detalhe e formulário (440 px pela direita no computador, gaveta de baixo no celular, sobre `ui/sheet`). `ui/dialog` central fica só até cada tela migrar.
- **Vendas (grade de 1120 px):** card "Vendido este mês" com "Vendido hoje", card "Dinheiro das vendas do mês" (já entrou, falta receber) e um card só com a lista, separada por dia em faixas; pílulas "Feitas" e "Canceladas" só quando há cancelada. A venda abre em folha.
- **Nova venda (folha):** "Quem comprou", "O que levou" (a busca mostra preço e quantidade no estoque; item com menos, número, mais e valor de cada), "Como vai pagar" em botões, "Mais opções" fechado e um botão só, "Concluir venda de R$ X", com o motivo escrito em cima quando está desativado.
- **Clientes (`PageSplit`, 1120 px):** um card com busca, pílulas e lista; ao lado, um card "Importar clientes". Ficha, cadastro e importação em folha (`ClientDetailSheet`, `ClientFormDialog`, `BulkClientImportSheet`).
- **Cobranças (grade de 1120 px):** card "Tenho a receber" com os atalhos "Lançar fiado avulso" e "Lançar dívida antiga", ao lado do card "Quem está devendo" (a linha abre a ficha da cliente, onde ela cobra o total); embaixo, um card só com as pílulas e as parcelas. Folha da parcela com os três botões no rodapé ("Recebi", "Cobrar no WhatsApp", "Adiar"); "Recebi" e "Adiar" abrem em folha por cima (`ReceivePaymentSheet`, `PostponeSheet`). Fiado avulso e dívida antiga em folha (`ReceivableFormSheet`, `LegacyDebtSheet`).
- **Estoque (`PageSplit`, 1120 px):** um card com busca, pílulas e lista; ao lado, um card "Entrada em lote". Ficha, ajuste, edição e movimentações em folha (`StockItemSheet`, `StockAdjustSheet`, `StockEditSheet`, `StockHistorySheet`); as ações da ficha são linhas, e "Dar entrada" é o botão do rodapé.
- **Entrada em lote (grade de 1120 px):** card "Por foto" ao lado do card "Sem foto" (baixar modelo, enviar planilha, digitar). A conferência é uma tela com "Mesmo preço para todos", "Caixa" e um card com um bloco de campos por produto (sem tabela); o botão principal é "Adicionar N produtos" e a seta do cabeçalho volta para a escolha (`Page` aceita `onBack`).
- **Pílulas:** `FilterPills` quebra para a linha de baixo quando não cabe; não rola de lado.
- **Início:** cabeçalho "Início" com a data por extenso; cards Vendi hoje com atalhos, Cobrar hoje, Loja em resumo, Últimas vendas, Acabando no estoque e Pessoal.
- **Minhas contas (grade de 1120 px):** card "Falta pagar este mês" com o seletor de mês e os avisos (atrasadas, vencem em 7 dias) em linhas, ao lado do card "Contas do mês" em faixas (Atrasadas, Esta semana, Resto do mês); pílulas "A pagar" e "Pagas" só quando há paga. Conta em folha (`BillDetailSheet`, `BillFormSheet`): "Paguei" no rodapé, "Editar" e "Apagar esta conta" em texto.
- **Anotações (grade de 1120 px):** card "Novo lembrete" (campo, chave "É uma tarefa" que volta a desligada depois de guardar, botão "Guardar" dentro do card), e embaixo os cards "A fazer" (com "Feitas" recolhidas no fim) e "Anotações", sempre os dois. Edição em folha (`NoteEditSheet`).
- **Configurações (grade de 1120 px):** card "Minha loja" com três linhas que abrem folha (`SettingsSheet`: Meus dados, Meta do mês e comissão, Texto da cobrança), ao lado do card "Minha conta" (e-mail, Modo escuro, Sair). Cada folha salva sozinha.
- **Chave:** `shared/SwitchField` é a única chave com rótulo: a linha inteira é clicável, com 44 px ou mais.
- **Telas de fora (entrar, criar conta, endereço que não existe):** um card só de 400 px no centro, com a marca em cima (`auth/EntryCard`); entrar e criar conta usam o mesmo formulário (`auth/AuthForm`).

---

## 1. Princípios

1. **Uma pergunta por tela.** Cada tela abre com no máximo um número grande que responde a pergunta dela. O resto é lista.
2. **Uma ação principal por tela.** Um único botão cheio na cor de acento na área de conteúdo. Todo o resto é secundário, texto ou linha de lista.
3. **Lista, não grade.** Linha inteira clicável, com seta no fim. Não existe tabela, aba nem grade de cards de número em nenhum tamanho de tela.
4. **Fala de gente, um vocabulário só.** Vendido, Recebido, A receber, Gastos, Lucro. Frase normal, sem caixa alta, sem travessão, sem termo contábil.
5. **Loja e pessoal nunca dividem tela.** Dinheiro pessoal aparece fora de Minhas contas em um único lugar: uma linha no Início, depois de um divisor.
6. **Cor tem só dois trabalhos.** Verde-petróleo diz "toque aqui" e "resolvido". Vermelho e âmbar dizem "atenção", sempre com ícone e palavra. Valor em dinheiro é sempre na cor do texto.
7. **O celular é o desenho de origem.** O computador mostra o mesmo conteúdo, os mesmos textos e a mesma ordem. Nenhuma função existe só em um dos dois.

---

## 2. Tokens

### 2.1 Variáveis CSS (substituem o bloco `:root` e `.dark` de `src/index.css`)

```css
@layer base {
  :root {
    --background: 240 5% 96%;
    --foreground: 240 6% 10%;

    --card: 0 0% 100%;
    --card-foreground: 240 6% 10%;
    --popover: 0 0% 100%;
    --popover-foreground: 240 6% 10%;

    --primary: 174 72% 24%;
    --primary-foreground: 0 0% 100%;
    --primary-soft: 174 40% 92%;
    --primary-soft-foreground: 174 72% 20%;

    --secondary: 240 5% 92%;
    --secondary-foreground: 240 6% 10%;
    --muted: 240 5% 92%;
    --muted-foreground: 240 4% 40%;
    --accent: 240 5% 92%;
    --accent-foreground: 240 6% 10%;

    --border: 240 6% 84%;
    --input: 240 4% 56%;
    --ring: 174 72% 24%;

    --destructive: 0 65% 40%;
    --destructive-foreground: 0 0% 100%;
    --destructive-text: 0 65% 40%;
    --destructive-soft: 0 75% 95%;

    --warning: 32 80% 28%;
    --warning-soft: 40 85% 90%;

    --radius: 0.75rem;

    --shadow-float: 0 8px 24px -8px hsl(240 6% 10% / 0.18);
    --shadow-sheet: 0 -8px 32px -8px hsl(240 6% 10% / 0.24);

    --sidebar-background: 0 0% 100%;
    --sidebar-foreground: 240 6% 10%;
    --sidebar-primary: 174 72% 24%;
    --sidebar-primary-foreground: 0 0% 100%;
    --sidebar-accent: 174 40% 92%;
    --sidebar-accent-foreground: 174 72% 20%;
    --sidebar-border: 240 6% 84%;
    --sidebar-ring: 174 72% 24%;
  }

  .dark {
    --background: 240 6% 7%;
    --foreground: 240 5% 96%;

    --card: 240 5% 11%;
    --card-foreground: 240 5% 96%;
    --popover: 240 5% 14%;
    --popover-foreground: 240 5% 96%;

    --primary: 172 55% 48%;
    --primary-foreground: 240 6% 7%;
    --primary-soft: 174 40% 15%;
    --primary-soft-foreground: 172 55% 64%;

    --secondary: 240 5% 18%;
    --secondary-foreground: 240 5% 96%;
    --muted: 240 5% 18%;
    --muted-foreground: 240 5% 66%;
    --accent: 240 5% 18%;
    --accent-foreground: 240 5% 96%;

    --border: 240 5% 22%;
    --input: 240 4% 46%;
    --ring: 172 55% 48%;

    --destructive: 0 60% 45%;
    --destructive-foreground: 0 0% 100%;
    --destructive-text: 0 80% 74%;
    --destructive-soft: 0 45% 17%;

    --warning: 38 80% 62%;
    --warning-soft: 36 50% 15%;

    --shadow-float: 0 8px 24px -8px hsl(240 10% 2% / 0.5);
    --shadow-sheet: 0 -8px 32px -8px hsl(240 10% 2% / 0.5);

    --sidebar-background: 240 5% 11%;
    --sidebar-foreground: 240 5% 96%;
    --sidebar-primary: 172 55% 48%;
    --sidebar-primary-foreground: 240 6% 7%;
    --sidebar-accent: 174 40% 15%;
    --sidebar-accent-foreground: 172 55% 64%;
    --sidebar-border: 240 5% 22%;
    --sidebar-ring: 172 55% 48%;
  }
}
```

Regras de uso:

- **Uma cor de acento:** o verde-petróleo que já era o `--primary` do Vora (`174 100% 22%`), com saturação reduzida para 72%. O lilás (`--accent: 262 52% 65%`) sai do sistema. `--accent` continua existindo só porque o shadcn o usa como fundo de hover, e agora é neutro.
- **Apagar** de `src/index.css`: `--success`, `--success-foreground`, `--success-light`, `--cost`, `--cost-foreground`, `--cost-light`, `--warning-foreground`, `--warning-light`, `--shadow-card`. Não existe verde de "sucesso" separado: "Pago" usa `primary-soft`.
- `--destructive` é fundo de botão sólido (texto branco). Texto vermelho usa `--destructive-text`. No claro os dois são iguais; no escuro não.
- `--border` é decorativa e vai sempre em opacidade cheia (hoje está a 40%). `--input` é a borda de campo e passa de 3:1.
- No escuro, card e fundo quase não diferem. Todo card leva borda de 1 px, sem exceção.
- Nenhum preto puro, nenhum `#000`, nenhum `bg-black`. Overlay de folha: `bg-zinc-950/60`.

Contrastes calculados (mínimo exigido: 4,5:1 para texto, 3:1 para borda de campo):

| Par | Claro | Escuro |
|---|---|---|
| texto sobre fundo | 16,16 | 17,23 |
| texto sobre card | 17,72 | 15,73 |
| texto apagado sobre card | 6,05 | 6,97 |
| texto apagado sobre fundo | 5,52 | 7,63 |
| texto apagado sobre `muted` | 5,02 | 5,65 |
| texto do botão principal | 6,51 | 8,18 |
| acento como texto sobre card | 6,51 | 7,47 |
| acento como texto sobre fundo | 5,94 | 8,18 |
| `primary-soft-foreground` sobre `primary-soft` | 7,26 | 7,56 |
| `destructive-text` sobre `destructive-soft` | 6,09 | 6,37 |
| branco sobre `destructive` | 7,13 | 6,08 |
| `warning` sobre `warning-soft` | 6,15 | 7,31 |
| borda de campo sobre card | 3,41 | 3,55 |

### 2.2 O que muda em `tailwind.config.ts`

- `fontFamily.sans`: `['Geist', 'system-ui', 'sans-serif']`.
- `container`: `padding: { DEFAULT: '1rem', lg: '2rem' }` e tirar o `2xl: 1400px`. As larguras passam a ser `max-w-[640px]` e `max-w-[1040px]` (seção 2.6).
- `colors`: **remover** `success`, `cost` e a chave `warning.light`/`warning.foreground`. **Acrescentar:**

```ts
primary: {
  DEFAULT: "hsl(var(--primary))",
  foreground: "hsl(var(--primary-foreground))",
  soft: "hsl(var(--primary-soft))",
  "soft-foreground": "hsl(var(--primary-soft-foreground))",
},
destructive: {
  DEFAULT: "hsl(var(--destructive))",
  foreground: "hsl(var(--destructive-foreground))",
  text: "hsl(var(--destructive-text))",
  soft: "hsl(var(--destructive-soft))",
},
warning: {
  DEFAULT: "hsl(var(--warning))",
  soft: "hsl(var(--warning-soft))",
},
```

- `boxShadow`: `float: "var(--shadow-float)"`, `sheet: "var(--shadow-sheet)"`.
- `fontSize` (acrescentar):

```ts
hero: ["2.125rem", { lineHeight: "2.5rem", letterSpacing: "-0.03em", fontWeight: "600" }],   // 34/40
"hero-lg": ["2.5rem", { lineHeight: "2.75rem", letterSpacing: "-0.03em", fontWeight: "600" }], // 40/44
title: ["1.375rem", { lineHeight: "1.75rem", letterSpacing: "-0.02em", fontWeight: "600" }],  // 22/28
section: ["1.0625rem", { lineHeight: "1.5rem", letterSpacing: "-0.01em", fontWeight: "600" }], // 17/24
caption: ["0.8125rem", { lineHeight: "1.125rem" }],                                            // 13/18
```

- `keyframes`/`animation`: os `accordion-*` animam `height` (padrão do Radix) e ficam restritos ao componente `accordion`/`collapsible`. Trocar a duração para 0.2s. `fade-in-up` fica, com 0.24s e sem atraso. Nenhuma animação nova pode tocar `width`, `height`, `top` ou `left`.
- Depois de remover `success` e `cost`, rodar busca por `text-success`, `bg-success`, `text-cost`, `bg-cost`, `success-light`, `cost-light`, `warning-light`, `text-accent`, `bg-accent` usados como cor de destaque e trocar pelos pares deste documento. O build não acusa classe Tailwind inexistente, então a busca é obrigatória.

### 2.3 Fonte

- **Geist**, pesos 400, 500 e 600. Uma família só.
- Em `index.html:17`, trocar o link da Inter Tight por:

```html
<link href="https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600&display=swap" rel="stylesheet" />
```

- Em `src/index.css` (regra do `body`): `font-family: 'Geist', system-ui, sans-serif;`.
- Todo valor em dinheiro, data e quantidade usa a classe `tabular-nums` do Tailwind.
- Proibido: peso 700 ou maior, caixa alta (`uppercase`), `tracking-wide` e parentes, serifada, Inter, Roboto, Arial.
- No mesmo `index.html`, tirar `maximum-scale=1.0, user-scalable=no` da tag viewport. O zoom do iPhone em campo se resolve com fonte de 16 px no campo, não bloqueando o zoom de quem enxerga mal.

### 2.4 Escala tipográfica

| Nome | Tamanho/linha | Peso | Classe | Uso |
|---|---|---|---|---|
| hero | 34/40 celular, 40/44 a partir de `lg` | 600 | `text-hero lg:text-hero-lg tabular-nums` | número principal, um por tela |
| title | 22/28 | 600 | `text-title` | título da tela |
| section | 17/24 | 600 | `text-section` | título de seção e de folha |
| corpo | 16/24 | 500 no título da linha, 400 no resto | `text-base` | linha de lista, botão, campo |
| apoio | 14/20 | 400 ou 500 | `text-sm` | segunda linha, rótulo do número, rótulo de campo |
| caption | 13/18 | 500 | `text-caption font-medium` | etiqueta, nome do atalho, barra inferior |

- **13 px é o menor tamanho do sistema.** `text-xs`, `text-[10px]`, `text-[11px]` e parecidos ficam proibidos.
- Campo de formulário: sempre 16 px.
- Hierarquia por peso e por cor (`text-foreground` contra `text-muted-foreground`), não por tamanho.
- Valor longo no hero: se passar de 9 dígitos, cai para `text-[1.75rem]` (28 px) em vez de quebrar linha.

### 2.5 Raio, sombra e movimento

- `--radius: 0.75rem`. Campo: `rounded-lg` (12 px). Card de seção: `rounded-2xl` (16 px). Folha e gaveta: `rounded-t-3xl` (24 px, só em cima). Botão, etiqueta, pílula de filtro e círculo de atalho: `rounded-full`.
- Card e lista: sem sombra. Só o que flutua tem sombra: barra inferior, popover e select (`shadow-float`), folha e gaveta (`shadow-sheet`).
- Movimento: só `transform` e `opacity`. Toque e hover em 150 ms `ease-out`; folha e gaveta em 240 ms `cubic-bezier(0.32,0.72,0,1)`. Troca de cor de fundo em hover é permitida (`transition-colors`).
- Pressionar: `active:scale-[0.97]` em botão e atalho. Linha de lista troca só o fundo.
- Hover só com mouse: usar `hover:` dentro de `@media (hover: hover)` (ativar `future: { hoverOnlyWhenSupported: true }` no `tailwind.config.ts`).
- Foco de teclado em tudo que é clicável: `focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background`.
- Respeitar `prefers-reduced-motion`: `motion-reduce:transition-none motion-reduce:transform-none`.

### 2.6 Espaçamento e largura

- Base de 4 px.
- Margem lateral da página: 16 px no celular, 32 px a partir de `lg`. **Uma só.** Tirar o `p-4` duplicado (`DashboardLayout.tsx:53` mais o da página), que hoje soma 32 px de cada lado em 390 px.
- Entre seções: 24 px (`space-y-6`). Entre título de seção e card: 8 px.
- Linha de lista: mínimo 64 px, padding horizontal 16 px. Linha de resumo (só título e valor): mínimo 56 px.
- Botão: 48 px de altura. Campo: 48 px. **Alvo de toque mínimo: 44 x 44 px.**
- Barra inferior: 64 px mais `env(safe-area-inset-bottom)`. O conteúdo da página ganha `pb-24` abaixo de `lg`.
- Em `src/index.css`, tirar `padding-bottom: env(safe-area-inset-bottom)` do `html` (a barra inferior e o rodapé das folhas passam a cuidar disso). Os outros três lados ficam.
- Largura do conteúdo: `max-w-[640px] mx-auto` em todas as telas. Só o Início usa `max-w-[1040px]` em duas colunas a partir de `lg` (seção 4.1).
- Menu lateral do computador: 240 px fixos, a partir de `lg` (1024 px). Abaixo disso vale a barra inferior.

---

## 3. Componentes

Todos compostos sobre o shadcn que já está em `src/components/ui`. Os novos moram em `src/components/shared/`. Já existem e são reaproveitados: `ConfirmDeleteDialog.tsx`, `LoadError.tsx`, `MoneyInput.tsx`. Componentes de biblioteca monolítica não entram.

### 3.1 HeroNumber (bloco do número principal)

Sem card, direto sobre o fundo, alinhado à esquerda. Um por tela.

```
[rótulo 14/500 apagado]        "Vendi hoje"
[valor hero, cor do texto]     R$ 120,00
[apoio 14/400 apagado]         "R$ 1.240,00 no mês"
[barra da meta, opcional]      ▬▬▬▬▬▬──── "62% da meta de R$ 2.000,00"
```

- Classes: bloco `space-y-1`; rótulo `text-sm font-medium text-muted-foreground`; valor `text-hero lg:text-hero-lg tabular-nums text-foreground`; apoio `text-sm text-muted-foreground`.
- Barra da meta: `ui/progress` com `h-1.5 rounded-full bg-muted` e preenchimento `bg-primary`; legenda em `text-caption text-muted-foreground`. Só aparece se houver meta cadastrada.
- O valor nunca é colorido.
- Carregando: `Skeleton` de `h-10 w-40`. Erro: `LoadError` com o texto "Não consegui carregar." e o botão de texto "Tentar de novo". Nunca mostrar R$ 0,00 no lugar de erro (plano, seção 2.8).

### 3.2 QuickActions (fileira de atalhos)

- De 2 a 4 itens em `grid grid-cols-4 gap-2`, sem rolagem lateral. No computador a fileira não estica: `max-w-[400px]`.
- Cada item é um `button` que ocupa a coluna inteira: `flex flex-col items-center gap-2 py-2 rounded-2xl active:scale-[0.97] transition-transform`.
- Círculo: `size-14 rounded-full bg-primary-soft text-primary-soft-foreground grid place-items-center` com ícone lucide de 24 px.
- Nome: `text-caption font-medium text-foreground text-center`, uma ou duas palavras, no máximo duas linhas.
- Hover: o círculo vira `bg-primary text-primary-foreground`.
- Nenhum atalho é cheio na cor de acento em repouso. O botão cheio da tela é outro (seção 3.6).

### 3.3 ListRow (linha de lista clicável)

O componente central. Substitui tabela e card de número.

```
(○ 40px)  Título 16/500                 R$ 85,00  ›
          Segunda linha 14/400 apagada  [etiqueta]
```

- É um `button` ou `Link` de largura total: `flex w-full items-center gap-3 px-4 min-h-16 text-left hover:bg-muted active:bg-border transition-colors`.
- Esquerda (opcional): `size-10 rounded-full bg-muted text-muted-foreground grid place-items-center`, com iniciais da cliente em `text-sm font-medium` ou ícone de 20 px.
- Meio: `min-w-0 flex-1`; título `text-base font-medium truncate`; segunda linha `text-sm text-muted-foreground truncate`.
- Direita: `text-base font-semibold tabular-nums` e, embaixo, a etiqueta de status. Por último `ChevronRight` de 20 px em `text-muted-foreground`.
- Divisor entre linhas: `border-t border-border` recuado 16 px à esquerda (68 px quando há círculo).
- **A linha tem um destino só.** Não existe lixeira, lápis nem botão solto dentro da linha. Ações ficam na folha que a linha abre.
- Variante `resumo`: só título, valor e seta, `min-h-14`.
- Variante `marcar` (Anotações): caixa de marcar de 44 x 44 px à esquerda, sem seta.

### 3.4 SectionCard (card de seção)

- Cabeçalho fora do card: `flex items-center justify-between mb-2`; título `text-section`; link opcional "Ver todas" em `text-sm font-medium text-primary min-h-11 px-2` (alvo de 44 px).
- Corpo: `bg-card border border-border rounded-2xl overflow-hidden`, sem padding vertical; as `ListRow` encostam nas bordas.
- No máximo 3 linhas no Início e 5 nas outras telas antes do "Ver todas". Telas de lista completa (Vendas, Clientes, Cobranças, Estoque) mostram tudo, com paginação por "Mostrar mais".
- É o único modelo de card do sistema.

### 3.5 StatusTag (etiqueta de status)

Pílula de 24 px sobre `ui/badge`: `inline-flex h-6 items-center gap-1 rounded-full px-2.5 text-caption font-medium`, com ícone lucide de 14 px antes do texto. A cor nunca vai sozinha.

| Estado | Texto exato | Fundo e texto | Ícone |
|---|---|---|---|
| em dia | "Em dia" | `bg-muted text-muted-foreground` | nenhum |
| atrasado | "Atrasado" | `bg-destructive-soft text-destructive-text` | `AlertCircle` |
| vence hoje | "Vence hoje" | `bg-warning-soft text-warning` | `Clock` |
| adiado | "Combinado até 20/12" | `bg-muted text-foreground` | `CalendarClock` |
| pago | "Pago" | `bg-primary-soft text-primary-soft-foreground` | `Check` |
| cancelada (só Vendas) | "Cancelada" | `bg-muted text-muted-foreground`, valor da linha riscado | nenhum |
| acabando (só Estoque) | "Acabando" | `bg-warning-soft text-warning` | `Clock` |
| zerado (só Estoque) | "Acabou" | `bg-destructive-soft text-destructive-text` | `AlertCircle` |
| vencendo (só Estoque) | "Vence 20/01" | `bg-warning-soft text-warning` | `Clock` |

Os dias de atraso vão na segunda linha da `ListRow` ("Venceu há 5 dias", "Venceu ontem"), não dentro da etiqueta. Não criar estado fora desta tabela.

### 3.6 Botões (sobre `ui/button`)

| Tipo | Classes | Regra |
|---|---|---|
| Principal | `h-12 rounded-full bg-primary text-primary-foreground px-6 text-base font-semibold hover:opacity-90 active:scale-[0.97] transition` | **um por tela ou por folha**; largura total no celular, largura do conteúdo (mínimo 160 px) no computador; texto é verbo mais objeto |
| Secundário | `h-12 rounded-full bg-muted text-foreground px-6 text-base font-medium hover:bg-border active:scale-[0.97]` | quantos forem precisos dentro de folha |
| Texto | `min-h-11 px-2 text-sm font-medium text-primary hover:opacity-80` | "Ver todas", "Cancelar", "Mais opções" |
| Texto de perigo | `min-h-11 px-2 text-sm font-medium text-destructive-text` | sempre abre `AlertDialog` |
| Perigo sólido | `h-12 rounded-full bg-destructive text-destructive-foreground` | só dentro do `AlertDialog` de confirmação |
| Ícone sozinho | `size-11 rounded-full grid place-items-center hover:bg-muted` | sempre com `aria-label`; só fechar (X), voltar e menos/mais |

- Enviando: o texto vira "Salvando..." com spinner e o botão trava (evita toque duplo).
- Desativado: `opacity-50`, com o motivo escrito em `text-caption` embaixo.
- Onde fica o botão principal da tela: no celular, fixo acima da barra inferior (`fixed inset-x-4 bottom-[calc(64px+env(safe-area-inset-bottom)+12px)]`, com `shadow-float`); no computador, no cabeçalho da tela, à direita do título. Enquanto ele estiver fixo, a lista ganha `pb-40`.
- Excluir e cancelar nunca acontecem em 1 clique: sempre `ConfirmDeleteDialog` com a consequência escrita.

### 3.7 EmptyState (estado vazio)

- Dentro do `SectionCard`, centralizado: `flex flex-col items-center text-center px-6 py-8 gap-2`.
- Círculo `size-14 rounded-full bg-muted` com ícone de 24 px apagado; título `text-section`; uma frase `text-sm text-muted-foreground` de até 2 linhas; o botão principal da tela (quando houver).
- Altura pelo conteúdo. Tela vazia não mostra gráfico vazio nem grade de zeros. Sem ilustração.
- Proibido "Nenhum registro encontrado". Os textos exatos estão na seção 4.

### 3.8 FormSheet (formulário e detalhe em folha)

- Celular (abaixo de `lg`): `ui/drawer` subindo de baixo, `max-h-[92dvh] rounded-t-3xl`, com alça de 36 x 4 px.
- Computador: `ui/sheet` pela direita, `w-[440px]`.
- Um único componente escolhe entre os dois por um hook de largura. Mesmo conteúdo, mesma ordem.
- Cabeçalho fixo: título `text-section` e botão X de 44 px.
- Corpo rolável: `px-4 lg:px-5 space-y-4`, um campo por linha.
- Campo: rótulo em cima `text-sm font-medium`; `Input` com `h-12 rounded-lg border-input text-base`; ajuda em `text-caption text-muted-foreground`; erro em `text-caption text-destructive-text` embaixo do campo, em frase ("Digite o valor da venda").
- Teclado certo: telefone `type="tel"`; dinheiro pelo `MoneyInput` com `inputMode="decimal"` e "R$" fixo; quantidade `inputMode="numeric"`; data com `input type="date"` nativo.
- Só o obrigatório fica à vista. O opcional fica atrás do botão de texto "Mais opções", fechado. Passos nunca ficam escondidos: todos os campos obrigatórios aparecem de uma vez.
- Rodapé fixo com `border-t`, `pb-[max(16px,env(safe-area-inset-bottom))]` e um único botão principal de largura total.
- Fechar com dado digitado pergunta "Sair sem salvar?" com os botões "Sair" e "Continuar aqui".

### 3.9 FilterPills (filtro em pílulas)

- Substitui abas e selects de filtro. `flex gap-2 overflow-x-auto` (rolagem só dentro da fileira, nunca da página), no máximo 4 pílulas.
- Pílula: `h-11 rounded-full px-4 text-sm font-medium whitespace-nowrap`. Selecionada: `bg-foreground text-background`. Não selecionada: `bg-card border border-border text-foreground hover:bg-muted`.
- Contagem dentro do texto, sem parênteses: "Atrasadas 3".
- Seletor de mês (Vendas, Loja, Minhas contas): mesma pílula com setas de 44 px dos lados: `‹ Dezembro ›`. Ano só aparece se for diferente do atual.

### 3.10 BottomNav (barra inferior, abaixo de 1024 px)

- `fixed inset-x-0 bottom-0 h-[calc(64px+env(safe-area-inset-bottom))] pb-[env(safe-area-inset-bottom)] bg-card border-t border-border shadow-float grid grid-cols-5`.
- Cinco posições, sempre com nome: **Início, Clientes, Vender (centro), Cobranças, Mais.**
- Item: ícone de 24 px mais nome em `text-caption font-medium`. Ativo: `text-primary`. Inativo: `text-muted-foreground`.
- Centro: círculo `size-14 rounded-full bg-primary text-primary-foreground` com `Plus`, subido 12 px (`-translate-y-3`), nome "Vender" embaixo. Abre a folha Nova venda de qualquer tela. É a ação principal do sistema.
- Cobranças mostra um selo `bg-destructive text-destructive-foreground` com a quantidade de atrasadas.
- "Mais" abre uma gaveta com `ListRow`: Vendas, Estoque, Loja, divisor com o rótulo "Pessoal", Minhas contas, Anotações, divisor, Configurações, Sair. A gaveta fecha ao tocar em um item. Se houver conta pessoal vencida, "Mais" ganha um ponto vermelho de 8 px.
- A gaveta lateral atual (só ícones, não fecha depois do toque) e o botão de menu do topo deixam de existir no celular.

### 3.11 AppSidebar (menu lateral, a partir de 1024 px)

- `w-60` fixo, sempre aberto, sempre com nome. Acaba o expandir no hover, que hoje empurra a página de x=64 para x=256.
- `bg-sidebar border-r border-sidebar-border`.
- Topo: `VoraLogo` (sem mudança) e, embaixo, o botão principal "Nova venda" de largura total.
- Itens: `h-11 rounded-lg px-3 gap-3 text-[15px] font-medium`, ícone de 20 px. Ativo: `bg-primary-soft text-primary-soft-foreground`. Hover: `bg-muted`.
- Grupo sem rótulo: Início, Vendas, Clientes, Cobranças (com contador de atrasadas), Estoque, Loja.
- Divisor mais rótulo "Pessoal" em `text-caption text-muted-foreground`: Minhas contas, Anotações.
- Rodapé, tudo em 14 px: Configurações, nome real do perfil (hoje é fixo "Usuário Vora" com telefone falso), chave "Modo escuro", "Sair".
- O ícone de Loja e o de Minhas contas são diferentes (`Store` e `Wallet`), para as duas nunca se confundirem.

### 3.12 PageHeader (topo da tela)

- `h-14 flex items-center justify-between`. Esquerda: título `text-title` (com seta de voltar de 44 px em subtela). Direita no computador: o botão principal da tela.
- Sem subtítulo decorativo, sem migalha de pão, sem filtro de período.

---

## 4. Telas

Textos entre aspas são os exatos de tela. Os valores são só exemplo. Em toda tela: carregando usa `Skeleton` no formato do conteúdo; erro usa `LoadError`.

### 4.1 Início (`/`)

Pergunta: "como está meu dia e o que eu faço agora". Ação principal: Vender (centro da barra no celular, "Nova venda" no menu do computador).

De cima para baixo:

1. Título: "Oi, {primeiro nome}".
2. HeroNumber: "Vendi hoje" / R$ 120,00 / "R$ 1.240,00 no mês" / barra "62% da meta de R$ 2.000,00" (só com meta).
3. QuickActions: "Receber" (abre Cobranças), "Novo cliente", "Entrada" (entrada de produto), "Anotar" (nova anotação).
4. Seção "Cobrar hoje", com "Ver todas". Primeira linha do card, sem seta: "R$ 340,00 atrasado, de 3 clientes". Depois até 3 `ListRow`: iniciais / nome / "Venceu há 5 dias" ou "Vence hoje" / valor / etiqueta. A linha abre a folha da parcela (4.6). Vazio: "Ninguém para cobrar hoje".
5. Seção "Loja", linhas de resumo: "A receber" R$ 980,00 (leva a Cobranças); "Lucro do mês" R$ 610,00 (leva a Loja); "Estoque" / "4 acabando, 2 vencendo" (leva a Estoque já filtrado; a linha só aparece se houver).
6. Divisor e seção "Pessoal", uma linha só: "Minhas contas" / "2 vencem esta semana" / R$ 310,00. Com conta vencida, etiqueta "Atrasado". Vazio: "Nenhuma conta esta semana".

Conta nova, sem nenhum dado: no lugar dos itens 4 a 6, um EmptyState "Comece cadastrando sua primeira cliente" / "Depois é só registrar a venda." / botão "Novo cliente".

Computador: `max-w-[1040px]`, grade de duas colunas (`lg:grid-cols-[1fr_400px] gap-6`). Esquerda: itens 1 a 4. Direita: itens 5 e 6.

**Removido da tela atual:** o título "Diagnóstico Geral"; o filtro de período; os 21 cards; "Receitas", "Receita Total", "Resultado", "Ticket Médio", "Lucro Real", "Lucro Previsto", "Despesas Totais"; o gráfico "Movimentação diária" de 377 px; "Top 10 Produtos"; "Melhores Clientes"; "Clientes Inadimplentes" como card (vira "Cobrar hoje"); "Vendas Recentes" (fica em Vendas); emojis como ícone. Em relação ao plano 3.2: "Recebido" vai para Loja; gráfico, mais vendidos e melhores clientes vão para Loja, atrás de "Ver mais"; aniversariantes viram filtro em Clientes. Os componentes `StatCard`, `LowStockCard` e `PersonalBillsCard` previstos no plano não são criados; `ChargeTodayList` é um `SectionCard` com `ListRow`.

### 4.2 Vendas (`/sales`)

Pergunta: "o que eu vendi". Ação principal: "Nova venda".

1. Título "Vendas".
2. HeroNumber: "Vendido este mês" / R$ 1.860,00 / "14 vendas".
3. Seletor de mês `‹ Dezembro ›` e busca "Buscar por cliente".
4. Lista agrupada por dia, com o dia em `text-sm text-muted-foreground` ("Hoje", "Ontem", "10 de dezembro"). Linha: nome da cliente (ou "Venda avulsa") / "2 produtos, Pix" ou "Fiado em 3 vezes" / valor / etiqueta "Pago", "Em dia", "Atrasado" ou "Cancelada".
5. A linha abre a folha da venda: produtos, forma de pagamento, parcelas, "Lucro desta venda: R$ 32,00", anotação e, no fim, o texto de perigo "Cancelar venda". Confirmação: "Cancelar esta venda?" / "O estoque volta e as parcelas somem." / botões "Cancelar venda" e "Voltar".

Vazio: "Nenhuma venda ainda" / "Registre a primeira e ela aparece aqui." / "Nova venda".

**Removido:** os 4 cards de contagem ("Total de Vendas", "Vendas Pagas", "Vendas no Fiado", "Pendentes"); a tabela de 8 colunas com rolagem lateral; a coluna "#" (o número da venda fica só na folha); a linha expansível; a lixeira de 1 clique; os filtros múltiplos.

### 4.3 Nova venda (folha)

Título "Nova venda". Tudo na mesma rolagem, com três títulos de seção:

1. "Quem comprou": busca "Nome da cliente". No fim da lista, a linha "Cadastrar {nome digitado}" e a opção "Venda sem cliente".
2. "O que levou": busca "Nome do produto". Cada produto vira uma linha com menos, quantidade e mais (botões de 44 px) e o preço. Botão de texto "Dar desconto".
3. "Como vai pagar": quatro opções em grade de 2 colunas, cada uma com 48 px de altura: "Dinheiro", "Pix", "Cartão", "Fiado". Selecionada: `bg-primary-soft text-primary-soft-foreground border-primary`.
   - Só em "Fiado": "Entrada (opcional)", "Em quantas vezes" (menos, número, mais) e "Primeiro vencimento" (data). Embaixo, a prévia: "3 parcelas de R$ 40,00, todo dia 12". Botão de texto "Mudar datas".
4. "Mais opções" (fechado): "Data da venda" (padrão hoje) e "Anotação".

Rodapé fixo: botão principal "Concluir venda de R$ 85,00". Sem cliente em venda no fiado, o botão fica desativado com o motivo "Fiado precisa de uma cliente".

Depois de salvar: aviso "Venda registrada" e a folha fecha.

**Removido:** rótulos numerados em caixa alta; comissão por item; cronograma de parcelas editável linha a linha na frente; alvos de toque menores que 44 px.

### 4.4 Clientes (`/clients`)

Pergunta: "quem são minhas clientes". Ação principal: "Novo cliente".

1. Título "Clientes". Sem número grande (a pergunta "quem me deve" é de Cobranças).
2. Busca "Buscar por nome ou telefone".
3. Pílulas: "Todas", "Devendo", "Aniversário este mês" (só se alguma cliente tiver data de nascimento).
4. Lista: iniciais / nome / "Deve R$ 120,00" ou "Em dia" / etiqueta "Atrasado" só quando houver / seta.

Folha "Novo cliente": "Nome", "Telefone (WhatsApp)". Em "Mais opções": "Aniversário", "Endereço", "Anotação". Botão "Salvar cliente".

Vazio: "Nenhuma cliente ainda" / "Cadastre a primeira para vender no fiado e cobrar depois." / "Novo cliente".

**Removido:** os cards de contagem do topo; títulos em caixa alta; o diálogo central (vira folha); campos obrigatórios além de nome e telefone.

### 4.5 Ficha da cliente (folha)

Pergunta: "quanto ela me deve e o que já comprou". Ação principal: "Receber" se deve, "Nova venda" se está em dia.

1. Nome em `text-title`, telefone embaixo.
2. HeroNumber: "Deve" / R$ 120,00 / "R$ 40,00 atrasado". Sem dívida: o texto "Está em dia", sem número.
3. QuickActions: "Receber", "Cobrar" (abre o WhatsApp com o texto pronto), "Vender", "Anotar".
4. Seção "Parcelas em aberto": "Parcela 2 de 3" / "Vence 12/01" ou "Venceu há 5 dias" / valor / etiqueta. Parcela adiada mostra "Adiada 2 vezes" na segunda linha.
5. Seção "Compras": data / "3 produtos" / valor. 5 linhas e "Ver todas".
6. Seção "Anotações".
7. No fim, em texto: "Editar dados" e "Arquivar cliente".

**Removido:** as abas dentro do modal; as estatísticas (total gasto, ticket médio); a data crua (a auditoria viu "13T00:00:00+00:00/12/2026").

### 4.6 Cobranças (`/receivables`)

Pergunta: "quem me deve". Sem botão de criar na tela (o fiado nasce na venda). A ação principal mora na folha da parcela.

1. Título "Cobranças".
2. HeroNumber: "Tenho a receber" / R$ 980,00 / "R$ 340,00 atrasado, de 3 clientes" (a frase some sem atraso). O valor soma as adiadas.
3. Pílulas: "Atrasadas 3", "Vencem logo 5", "Combinadas 2", "Todas". Abre em "Atrasadas"; se estiver vazia, em "Vencem logo".
4. Lista: iniciais / nome / "Parcela 2 de 3, venceu há 5 dias" ou "Vence 12/01" / valor / etiqueta.
5. A linha abre a folha da parcela: valor e vencimento em destaque; botão principal "Recebi"; secundários "Cobrar no WhatsApp" e "Adiar"; em texto, "Ver cliente".
6. Folha "Recebi": "Quanto ela pagou" (preenchido com o valor, editável para pagamento parcial), "Como" ("Dinheiro", "Pix", "Cartão"), botão "Confirmar recebimento".
7. Folha "Adiar": "Vencimento original: 05/12"; pílulas "7 dias", "15 dias", "30 dias", "Outra data"; campo obrigatório "O que vocês combinaram"; botão "Adiar para 19/12".
8. No fim da tela, em texto: "Lançar dívida antiga" (abre a folha `LegacyDebtSheet`).

Vazio da pílula "Atrasadas": "Ninguém atrasado". Vazio geral: "Ninguém te deve nada" / "Vendas no fiado aparecem aqui."

**Removido:** a palavra "Recebíveis"; a aba dentro do Financeiro; a tabela com ações em ícone; os cards de total por faixa; o cadastro manual de recebível na frente.

### 4.7 Estoque (`/stock`)

Pergunta: "o que eu tenho para vender". Ação principal: "Entrada de produto".

1. Título "Estoque". Sem número grande.
2. Busca "Buscar produto ou marca".
3. Pílulas: "Todos", "Acabando 4", "Vencendo 2", "Zerados 1".
4. Lista: produto / marca / "8 unidades" à direita e o preço de venda embaixo / etiqueta "Acabando", "Acabou" ou "Vence 20/01".
5. A linha abre a folha do produto: quantidade, "Você paga R$ 10,00", "Você vende por R$ 25,00", "Ganha R$ 15,00 por unidade", validade, "Avisar quando tiver menos de 2". Botão principal "Dar entrada". Em texto: "Ajustar quantidade", "Ver movimentações" e o texto de perigo "Apagar produto" (com confirmação).

Folha "Entrada de produto", com todos os campos à vista: "Marca", "Produto", "Quantidade", "Quanto você pagou em cada", "Por quanto vai vender", "Validade (opcional)". Embaixo, em caption: "Seu lucro por unidade: R$ 15,00". No topo da folha, o botão de texto "Entrar por foto da nota" (leva a `/stock/entrada-foto`). Botão principal "Adicionar ao estoque".

Vazio: "Seu estoque está vazio" / "Registre o que você comprou para vender." / "Entrada de produto".

**Removido:** o subtítulo "Catálogo de marcas • Estoque pessoal"; os dois nomes para a mesma ação ("ENTRADA EM MASSA" e o outro botão); os cards de valor total do estoque; o campo "Comissão (%)" como entrada principal (o custo passa a ser digitado em reais; depende das colunas do Bloco F); a lixeira direto na linha; o formulário que mostrava só "Marca" e escondia o resto.

### 4.8 Loja (`/financial`)

Só dinheiro da loja. Pergunta: "a loja deu dinheiro". Ação principal: "Anotar gasto".

1. Título "Loja" e o seletor `‹ Dezembro ›`.
2. HeroNumber: "Lucro do mês" / R$ 610,00 / "O que você vendeu menos o custo dos produtos". Se houver venda sem custo, uma linha clicável logo abaixo, com etiqueta de aviso: "3 vendas sem custo informado. O lucro pode estar maior do que é."
3. Seção "Este mês", linhas de resumo com seta, cada uma abrindo a lista do que compõe o número: "Vendido" R$ 1.860,00; "Recebido" R$ 1.240,00 (segunda linha "Dinheiro que já entrou"); "A receber" R$ 980,00 (leva a Cobranças); "Gastos" R$ 320,00.
4. Seção "Caixa de hoje", três linhas sem seta: "Entrou" R$ 180,00; "Saiu" R$ 40,00; "Ficou" R$ 140,00.
5. Botão de texto "Ver mais": abre uma subtela com o gráfico do mês (só quando houver dado), "Mais vendidos" e "Melhores clientes", cada um como `SectionCard`.
6. Rodapé da tela em caption: "Suas contas pessoais ficam em Minhas contas."

Folha "Anotar gasto": "Com o que foi", "Valor", "Quando" (padrão hoje). Botão "Salvar gasto". Dentro da lista de "Gastos" há o botão de texto "Anotar entrada" para dinheiro que não veio de venda.

Vazio: "Ainda sem movimento este mês" / "Quando você vender ou anotar um gasto, o resumo aparece aqui."

Regra de texto do lucro: a frase de apoio descreve exatamente o que o banco calcula. O plano (3.2) define lucro bruto, então o padrão é "O que você vendeu menos o custo dos produtos". Se `vora_dashboard_resumo` já descontar os gastos, a frase vira "O que sobrou depois do custo dos produtos e dos gastos". Conferir a RPC antes de escrever; não inventar a conta na tela.

**Removido:** o nome "Financeiro" e "Caixa" como nome de menu; as abas "Visão Geral", "Receitas", "Despesas" e "Recebíveis"; "Sem taxas aplicadas", "Total de saídas", "Receita líquida − despesas", "Ticket Médio"; o texto "Controle seu fluxo de caixa pessoal"; o gráfico na frente; os cards do painel; qualquer conta pessoal.

### 4.9 Minhas contas (`/personal`)

Só dinheiro pessoal. Pergunta: "o que eu tenho que pagar". Ação principal: "Nova conta".

1. Título "Minhas contas" e, embaixo, em caption: "Pessoal. Não entra no dinheiro da loja."
2. Seletor `‹ Dezembro ›`.
3. HeroNumber: "Falta pagar este mês" / R$ 740,00 / "Você já pagou R$ 410,00".
4. Seções, só as que têm item: "Atrasadas", "Esta semana", "Resto do mês". Linha: "Luz" / "Vence dia 15, todo mês" ou "Venceu há 2 dias" / R$ 180,00 / etiqueta.
5. A linha abre a folha da conta: botão principal "Paguei", com "Pagou quando" (padrão hoje); em texto, "Editar" e "Apagar" (com confirmação).
6. No fim, botão de texto "Ver contas pagas".

Folha "Nova conta": "O que é" (ajuda: "Luz, cartão, aluguel"), "Valor", "Vence em", chave "Repete todo mês". Em "Mais opções": "Categoria". Botão "Salvar conta".

Vazio: "Nenhuma conta este mês" / "Anote boleto, luz e cartão para ver o que vence." / "Nova conta".

**Removido:** tela nova, nasce sem gráfico, sem saldo e sem categoria obrigatória. Nenhum número da loja aparece aqui.

### 4.10 Anotações (`/notes`)

Pergunta: "o que eu não posso esquecer". Ação principal: "Guardar".

1. Título "Anotações".
2. Campo sempre aberto no topo: "Escreva um lembrete" e o botão "Guardar". Chave "É uma tarefa".
3. Seção "A fazer": linhas com caixa de marcar de 44 px.
4. Seção "Anotações": primeira linha do texto e a data.
5. Seção recolhida "Feitas".
6. Tocar na linha abre a folha para editar; "Apagar" com confirmação.

Vazio: "Nada anotado" / "Use para lembrar encomenda, recado de cliente, o que comprar."

**Removido:** tela nova, nasce sem pastas, cores, categorias nem fixar.

### 4.11 Configurações (`/settings`)

Lista de `ListRow` que abrem folhas: "Meus dados", "Meta do mês", "Texto da cobrança", "Modo escuro" (chave na própria linha), "Sair".

**Removido:** "Autenticado via Supabase"; textos de ajuda em 10 px; rótulos em caixa alta.

---

## 5. Regras do celular e do computador

1. Abaixo de 1024 px: barra inferior (3.10), sem menu lateral e sem botão de menu no topo. A partir de 1024 px: menu lateral fixo (3.11), sem barra inferior.
2. Mesmas telas, mesmos textos, mesma ordem, mesmas funções nos dois.
3. Detalhe e formulário: gaveta de baixo no celular, folha de 440 px pela direita no computador (3.8). Não existe diálogo central, com exceção do `AlertDialog` de confirmação.
4. Botão principal da tela: fixo acima da barra inferior no celular; no cabeçalho, à direita do título, no computador. No Início o botão principal é o "Vender" do centro da barra (celular) e o "Nova venda" do menu (computador).
5. Margem lateral única: 16 px no celular. Os cards usam 358 dos 390 px.
6. Nenhuma rolagem horizontal da página em 390 px. A única rolagem lateral permitida é dentro da fileira de pílulas.
7. Todo alvo de toque tem pelo menos 44 x 44 px. Toda linha de lista tem pelo menos 56 px.
8. Campo com fonte de 16 px e teclado certo (3.8).
9. Nada depende de passar o mouse. O que hoje aparece em hover (motivo do adiamento, nome do item de menu) abre com toque ou fica sempre visível.
10. Área segura: só a barra inferior, o botão fixo e o rodapé das folhas somam `env(safe-area-inset-bottom)`.
11. Tema: na primeira visita segue o do aparelho; depois vale a chave "Modo escuro". Claro e escuro usam o mesmo desenho; nenhum componente tem cor fixa fora dos tokens.
12. Tabela não existe em nenhum tamanho de tela.

---

## 6. Fora da primeira versão

Ficam de fora de propósito, para não complicar. Só entram com pedido do dono:

- Botão de olho para ocultar valores.
- "Desfazer" depois de salvar (exige operação inversa segura no banco).
- Painel de detalhe ao lado da lista no computador (o detalhe é sempre folha).
- Filtro por intervalo livre de datas (fica só o mês).
- Ticket médio, em qualquer tela.
- Ilustrações, gradientes, vidro fosco, animação decorativa.

---

## 7. Checklist de aceite

Medir em 390 x 844 e em 1280 x 800, no claro e no escuro, com login e com dados de teste.

**Estrutura**

- [ ] Início em 390 x 844: 1 número grande e no máximo 4 valores em dinheiro fora das linhas de "Cobrar hoje" acima da dobra.
- [ ] Cada tela tem no máximo 1 HeroNumber e no máximo 1 botão cheio na cor de acento na área de conteúdo.
- [ ] Nenhuma tela usa `table`, `Tabs` ou grade de cards de número.
- [ ] Nenhum valor de Minhas contas aparece em Loja, e nenhum valor da loja aparece em Minhas contas. No Início, o pessoal ocupa exatamente 1 linha.
- [ ] Toda linha de lista é clicável na largura inteira e não tem botão ou ícone de ação dentro dela.
- [ ] Excluir, apagar e cancelar sempre passam por confirmação com a consequência escrita.

**Texto**

- [ ] Nenhum texto renderizado abaixo de 13 px (medir `font-size` computado de todos os nós de texto).
- [ ] Nenhum `uppercase`, nenhum peso acima de 600, nenhum travessão em texto de tela.
- [ ] Não aparecem em nenhuma tela: "Diagnóstico Geral", "Resultado", "Recebíveis", "Ticket Médio", "Receita líquida", "Receita Total", "Sem taxas aplicadas", "Total de saídas", "Financeiro", "Autenticado via Supabase", "Nenhum registro encontrado".
- [ ] `font-family` computada do `body` começa com Geist. Busca por "Inter", "Roboto" e "Arial" no código volta vazia.
- [ ] Todo valor em dinheiro usa `tabular-nums` e a cor do texto (nunca verde, vermelho ou âmbar).

**Cor e contraste**

- [ ] Todo texto com contraste de pelo menos 4,5:1 e toda borda de campo com pelo menos 3:1, medidos no navegador, nos dois temas.
- [ ] Uma única cor de acento. Busca por `262 52% 65%`, `text-success`, `bg-success`, `text-cost`, `bg-cost` volta vazia.
- [ ] Nenhum `#000`, `#000000`, `bg-black` ou `text-black` no código.
- [ ] Saturação de todos os tokens abaixo de 80%, com exceção dos fundos suaves de aviso, que são claros demais para ler como cor forte (conferir visualmente).
- [ ] Toda etiqueta de status tem texto, e as de alerta têm ícone.
- [ ] No modo escuro, todo card tem borda visível e os itens do rodapé do menu passam de 4,5:1.

**Celular**

- [ ] Em 390 px, `document.documentElement.scrollWidth` é igual a `clientWidth` em todas as telas e com cada folha aberta.
- [ ] Todo elemento clicável mede pelo menos 44 x 44 px.
- [ ] Todo `input`, `select` e `textarea` tem `font-size` de 16 px.
- [ ] Telefone abre teclado numérico; dinheiro abre teclado decimal.
- [ ] Margem lateral do conteúdo é de 16 px, medida (não 32).
- [ ] A barra inferior mostra 5 itens com nome, a gaveta "Mais" fecha ao tocar em um item e a última linha de cada lista não fica atrás da barra nem do botão fixo.
- [ ] O rodapé da folha continua visível com o teclado aberto.

**Computador**

- [ ] O menu lateral tem 240 px fixos e a página não se desloca ao passar o mouse nele.
- [ ] O conteúdo não passa de 640 px de largura (1040 px no Início).
- [ ] As mesmas funções do celular existem, com os mesmos textos.

**Interação**

- [ ] Todo elemento clicável tem estado de hover, de toque e de foco visível.
- [ ] Nenhuma `transition` ou `animation` anima `width`, `height`, `top` ou `left`, com exceção do `accordion` do Radix.
- [ ] Com `prefers-reduced-motion`, nada se move.
- [ ] Erro de carga mostra "Não consegui carregar." com "Tentar de novo", nunca R$ 0,00.
- [ ] Estado vazio de cada tela mostra os textos da seção 4 e o botão principal. Nenhum gráfico aparece sem dado.

---

## 8. Ordem de aplicação

1. Só depois que os blocos funcionais A a G fecharem, para não brigar com quem está editando `src/`.
2. Primeira mudança, isolada: tokens e fonte (`src/index.css`, `tailwind.config.ts`, `index.html`) mais a busca das classes removidas (2.2).
3. Segunda: componentes de `src/components/shared/` (seção 3), `BottomNav` e `AppSidebar`.
4. Terceira: **só Início e Loja** no visual novo. Mostrar ao dono. Com o ok dele, aplicar nas outras telas.
5. Por último, o checklist da seção 7 na etapa H3, com captura de tela em 390 px e 1280 px, claro e escuro.
