# Plano de correções do front — Vora (dezembro/2026)

Escopo: só o front (`src/`), mais os arquivos de raiz que o front arrasta (`vercel.json`, `package.json`, `api/`, `evolution-integration/`). Nada aqui foi aplicado: é plano. Linhas citadas são do código em 12/12/2026 (commit `66b0355`).

Limites deste plano, para ninguém ler além do que ele é:

- **O visual não foi auditado no navegador.** Os pontos visuais abaixo saem só da leitura do código. A rodada com o app aberto ainda precisa acontecer.
- **Os nomes de tabela, coluna e RPC da seção 0 são os das migrações**, já validadas em transação desfeita. O resto do plano usa esses nomes.
- Nenhuma tela nova foi testada, porque nenhuma existe ainda. Cada etapa da seção 4 traz a verificação que precisa passar antes da seguinte.

---

## 0. Contrato do banco (fechado pelas migrações, revisado em 12/12/2026)

Fonte: `supabase/migrations/20261213010000_seguranca_rls.sql` (M1) e `20261213020000_amarracoes_e_funcoes_novas.sql` (M2). As duas rodaram juntas, sem erro, dentro de uma transação desfeita no banco real, com um teste de fumaça (venda no fiado com entrada, recebimento parcial, adiamento, estorno, cancelamento, exclusão, importação, conta pessoal, segunda conta sem ver nada, anônimo barrado). **Nada está aplicado ainda.**

Regra geral: nenhuma RPC recebe `p_user_id`. O dono é sempre `auth.uid()` dentro da função. O front para de mandar `user.id` e para de filtrar por `.eq("user_id", ...)` como se isso fosse proteção.

### 0.1 Ordem de aplicação (a M2 quebra o front de hoje)

| Passo | O que | Efeito no front atual |
|---|---|---|
| 1 | Aplicar **M1** | Nenhuma quebra esperada: as RPCs antigas continuam com a mesma assinatura (o `p_user_id` é conferido contra o token), cliente novo nasce com dono pelo default, catálogo e estoque seguem como estão. Conferir no navegador: vender, excluir venda, cadastrar cliente, cadastrar produto. |
| 2 | Front dos blocos A, B e C | Roda só com a M1. |
| 3 | Aplicar **M2** no mesmo momento em que o front dos blocos D a H sobe | Com a M2 aplicada, o front de hoje **não vende, não exclui venda, não edita nem apaga estoque direto, não marca parcela como paga e não carrega os rankings do Dashboard**. Não aplicar a M2 antes de o front novo estar pronto para ir junto. |

A M1 falha de propósito (e não aplica nada) se existir cliente sem dona além dos 2 conhecidos. Cliente criado pelo teste que está rodando precisa ser apagado ou receber dona antes.

Depois da M2, não rodar a M1 de novo (ela recriaria as RPCs antigas; a execução para sozinha, sem aplicar nada).

### 0.2 Escrita: só por estas RPCs

| RPC | Parâmetros | Devolve | Quem consome |
|---|---|---|---|
| `vora_criar_venda` | `p_client_id`, `p_sale_date` (data com hora), `p_payment_method`, `p_discount`, `p_items` `[{inventory_id, name, quantity, unit_price, needs_ordering}]`, `p_installments` `[{due_date, amount}]`, `p_down_payment`, `p_down_payment_method`, `p_card_fee_percent`, `p_notes` | id da venda | `useSales` |
| `vora_cancelar_venda` | `p_sale_id`, `p_reason` (3+ letras), `p_devolver_dinheiro` (padrão sim) | nada | `useSales`, `SalesTable` |
| `vora_excluir_venda` | `p_sale_id` | nada | `useSales`, `SalesTable` |
| `vora_receber_parcela` | `p_receivable_id`, `p_amount`, `p_payment_method`, `p_paid_on`, `p_card_fee_percent`, `p_note` | id do recebimento | Cobranças |
| `vora_estornar_recebimento` | `p_payment_id` (id de `vora_receivable_payments`, não do lançamento) | nada | Cobranças |
| `vora_adiar_parcela` | `p_receivable_id`, `p_days` (1 a 365), `p_reason` (3+ letras) | nova data | Cobranças, cliente |
| `vora_entrada_estoque` | `p_master_product_id`, `p_quantity`, `p_unit_cost`, `p_sale_price`, `p_expires_on`, `p_min_quantity`, `p_registrar_despesa`, `p_payment_method`, `p_entry_date` | id do item de estoque | Estoque |
| `vora_ajustar_estoque` | `p_inventory_id`, `p_new_quantity`, `p_reason` | nada | Estoque |
| `bulk_add_to_inventory` | `p_items`, `p_registrar_despesa` (padrão não) | quantidade de linhas | CSV e entrada por foto |
| `vora_importar_clientes` | `p_clients` `[{name, phone, email, address, notes, birth_date}]` | `importados`, `ignorados` | `BulkClientImportDialog` |
| `vora_pagar_conta_pessoal` | `p_bill_id`, `p_paid_on` | id da conta do mês seguinte, se criou | Minhas contas |

Escrita direta que continua liberada (protegida por RLS): `vora_clients` (tudo; apagar só funciona sem venda e sem parcela), `vora_financial_entries` (só lançamento com `source = 'manual'`), `vora_personal_notes`, `vora_personal_bills`, `vora_profiles` (a própria linha, menos papel, plano e situação), `vora_sales.notes`, `vora_sale_items.needs_ordering`, `vora_inventory` (só `cost_price`, `sale_price`, `min_quantity`, `expires_on`, `archived_at`), `vora_receivables` avulsa (inserir com `client_id`, `client_name`, `products`, `amount_due`, `due_date`, `notes`; apagar só se nada foi recebido), `master_brands` e `master_products` (inserir e renomear os próprios).

Bloqueado direto: inserir, alterar ou apagar venda, item de venda, quantidade de estoque, valor pago, status e vencimento de parcela; apagar item de estoque (arquiva-se com `archived_at`).

### 0.3 Leitura

| Objeto | O que traz | Quem consome |
|---|---|---|
| `vora_sales_view` | venda com `sale_day` (dia em São Paulo), `status`, `cancelled_at`, `cancel_reason`, `notes`, `down_payment`, `cost_total`, `card_fees`, `profit`, `margin_percent`, `items_without_cost`, `received`, `open_balance`, `client_name`, `client_phone` | Vendas, cliente |
| `vora_receivables_view` | parcela com `balance`, `is_overdue`, `days_overdue`, `is_deferred`, `deferral_count`, `last_deferral_reason`, `original_due_date`, `installment_number`, `sale_display_id`, `client_phone`. Situação no front: `status = 'paid'` é paga; `'cancelled'` é cancelada; `'pending'` com `amount_paid > 0` é parcial; `is_overdue` é atrasada | Cobranças, Início, cliente |
| `vora_client_balances` | por cliente: `total_purchased`, `sales_count`, `last_sale_at`, `open_balance`, `overdue_balance`, `overdue_count`, `next_due_date`, `phone_normalized`. Serve também de ranking: melhores clientes (ordenar por `total_purchased`) e inadimplentes (`overdue_balance > 0`) | Clientes, Início |
| `vora_inventory_view` | estoque com nome, marca, `min_quantity`, `expires_on`, `is_low_stock`, `expiry_status` (`ok`, `vence_em_30_dias`, `vencido`), `archived_at`, valor parado | Estoque |
| `vora_cash_daily` | por dia: `entradas` (líquidas de taxa), `saidas`, `saldo`. A divisão por forma de pagamento do "Caixa do dia" sai de uma consulta a `vora_financial_entries` do dia, agrupada no front | Caixa |
| `vora_dashboard_resumo(p_de, p_ate)` | vendas, custo, taxas, lucro, margem, recebido, despesas, a receber, atrasado, estoque (valor, baixo, vencendo), caixa do dia, contas pessoais da semana e vencidas | Início |
| `vora_top_produtos(p_de, p_ate, p_limit)` | mais vendidos (só vendas ativas) | Início |
| `vora_inventory_movements`, `vora_receivable_payments`, `vora_receivable_deferrals` | históricos (só leitura) | histórico do produto, recebimentos e adiamentos da parcela |

### 0.4 Colunas novas que o front usa

- `vora_clients`: `user_id`, `phone_normalized` (gerada; o link é `https://wa.me/55` + `phone_normalized`), `archived_at`, `birth_date`. **Arquivar é gravar `archived_at`**; a coluna `status` é derivada por gatilho e um update direto nela é desfeito.
- `vora_sales`: `status` (`active`, `cancelled`), `cancelled_at`, `cancel_reason`, `notes`, `down_payment`, `down_payment_method`.
- `vora_sale_items`: `inventory_id`, `cost_price` gravado na venda.
- `vora_receivables`: `client_id`, `original_due_date`, `installment_number`; status `pending`, `paid`, `cancelled` (não existe mais `overdue` gravado).
- `vora_financial_entries`: `sale_id`, `source` (`manual`, `venda`, `entrada_fiado`, `recebimento`, `reposicao`, `estorno`). Lançamento com `source` diferente de `manual` não é editável nem apagável pelo front. Não existem `receivable_id` nem `stock_movement_id`.
- `vora_inventory`: `min_quantity`, `expires_on` (data; `expiration_date` em texto é legado), `archived_at`.
- `vora_personal_notes`: `kind` (`nota`, `afazer`), `content` (até 5.000), `due_on`, `done_at` (preenchido = feito). Não tem `client_id`: anotação de cliente fica em `vora_clients.notes`.
- `vora_personal_bills`: `description`, `category`, `amount`, `due_date`, `paid_at`, `recurrence` (`nenhuma`, `mensal`), `recurrence_day`, `series_id`, `notes`.
- `vora_profiles`: `business_name`, `phone`, `default_commission`, `monthly_goal`, `charge_message_template`. Toda conta passa a ter perfil (criado por gatilho no cadastro; as contas existentes ganham na M2).
- `master_brands` e `master_products`: `user_id` (vazio = catálogo comum; preenchido = particular da dona, invisível para as outras).

### 0.5 Decisões que o banco fechou

- **Adiar** é por número de dias, contados de hoje (ou do vencimento vigente, se ainda não venceu). O diálogo pode oferecer data livre, mas envia a diferença em dias.
- **Cancelar venda com dinheiro já recebido**: a venda fica no histórico, o estoque volta, as parcelas em aberto são canceladas e o que já entrou sai do caixa de hoje como "Devolução" (ou fica, se a revendedora marcar que não devolveu). Recebimento de venda cancelada não pode mais ser estornado.
- **Excluir venda** apaga tudo dela (itens, parcelas, recebimentos, lançamentos) e devolve o estoque. É para venda lançada por engano.
- **Entrada em lote** (CSV e foto) grava movimentação sempre; a despesa só entra se a tela mandar `p_registrar_despesa = true`.
- **`sale_date` continua data com hora.** O dia certo vem de `sale_day` na view.
- **Importação**: telefone igual (depois de limpar) é a mesma pessoa e não entra de novo; não atualiza cadastro existente. Linha sem telefone entra uma vez por nome.
- **Conta mensal**: a do mês seguinte nasce quando a atual é marcada como paga pela RPC. Conta não paga não gera a seguinte.

Depois de cada migração: regenerar `src/integrations/supabase/types.ts`. Hoje ele declara FK que não existe (`types.ts:509`) e RPC que não existe (`types.ts:764`), e é por isso que o código está cheio de `as any`.

---

## 1. Inventário de remoção: WhatsApp/Evolution e legado do Lever

### 1.1 WhatsApp e Evolution

| # | O que sai | Onde | Quem importa (prova) |
|---|---|---|---|
| W1 | Rota `/whatsapp` | `src/App.tsx:19` (import) e `:150-159` (rota) | só o `App.tsx` |
| W2 | Item de menu WHATSAPP | `src/components/AppSidebar.tsx:108` (e o ícone `MessageCircle` no import do lucide, se ficar sem uso) | — |
| W3 | Tela | `src/pages/Whatsapp.tsx` (523 linhas) | só `App.tsx:19` |
| W4 | Hook | `src/hooks/useWhatsApp.ts` (323 linhas) | só `Whatsapp.tsx:19` |
| W5 | Cliente Evolution | `src/evolution-integration/client.ts`, `types.ts`, `useEvolutionConfig.ts` | `Whatsapp.tsx:20`, `InstanceStatus.tsx:6`, `SendMessageTest.tsx:7` |
| W6 | Componentes órfãos | `src/components/evolution/InstanceStatus.tsx`, `SendMessageTest.tsx` | ninguém (grep só acha os próprios arquivos) |
| W7 | Contexto de workspace | `src/contexts/DashboardContext.tsx` | só `useWhatsApp.ts:3`. O `DashboardProvider` nem está montado no `App.tsx` |
| W8 | Env do front | `VITE_EVOLUTION_API_URL`, `VITE_EVOLUTION_API_KEY` lidas em `useWhatsApp.ts:5-6` e `useEvolutionConfig.ts:5-6`. O `.env` local não tem essas chaves; elas estão nas variáveis da Vercel | — |
| W9 | Cron | `vercel.json`, bloco `crons` (`/api/cron/daily-receivables`) | — |
| W10 | Endpoint do cron | `api/cron/daily-receivables.ts` e a pasta `api/` inteira (é o único arquivo) | chamado só pelo cron |
| W11 | Env da Vercel do cron | `CRON_SECRET`, `SUPABASE_FUNCTIONS_URL` | só `api/cron/daily-receivables.ts:19,35` |
| W12 | Edge functions no repositório | `supabase/functions/notify-new-sale`, `send-daily-receivables`, `whatsapp-webhook`, `_shared/whatsapp.ts` | nenhuma chamada em `src/`; a única referência externa é o cron (W10). Nenhuma das três está publicada |
| W13 | Secrets do Supabase | `EVOLUTION_API_URL`, `EVOLUTION_API_KEY`, `CRON_SECRET` | só as funções de W12 |
| W14 | Pasta de raiz | `evolution-integration/` (README, `api/notify-lead.js`, 6 edge functions de lead, 3 telas, 1 migração, 1 script) | nada em `src/` importa de lá. É fluxo de lead de agência |
| W15 | Tabela | `whatsapp_connections` (migração `20260518_whatsapp_connections.sql`) | lida só por `Whatsapp.tsx`, `useWhatsApp.ts` e pelas funções de W12 |
| W16 | Rótulo solto | `src/pages/admin/AdminPlans.tsx:23` (`whatsapp: "WhatsApp"` na lista de recursos de plano) | — |

O que fica de WhatsApp: só o botão "Cobrar no WhatsApp" (seção 2.1), que é um link `wa.me` e não usa chave, servidor nem tabela.

**Fora do código, e não dá para pular:** a chave da Evolution já foi publicada no JS do site. Tirar do código não desfaz isso. Ela precisa ser **trocada no servidor da Evolution** (ou a instância apagada), senão continua valendo para quem já copiou.

### 1.2 Legado do Lever e sobras de template

| # | O que sai | Onde | Prova |
|---|---|---|---|
| L1 | Componentes de agência | `src/components/clients/EditClientModal.tsx`, `InlineEditing.tsx`, `ProductSelector.tsx` | nenhum import em `src/`. Gravam em `agency_clients`, `client_tasks` (não existe) e no bucket `client-logos` |
| L2 | i18n inteiro | `src/i18n.ts`, `src/locales/pt/translation.json`, `src/locales/en/translation.json` (3.300 linhas), `import './i18n'` em `src/main.tsx:4`, campos `transKey` em `AppSidebar.tsx:91,96,103-109` | nenhum `useTranslation` nem `t(` no projeto. Só é inicializado, com `debug: true` enchendo o console |
| L3 | Hooks sem uso | `src/hooks/useAdmin.ts`, `src/hooks/usePlanLimits.ts` | ninguém importa |
| L4 | Utilitário sem uso | `src/lib/dateUtils.ts` | ninguém importa. **Não apagar:** é exatamente o que falta para o bug de fuso (seção 2.9). Passa a ser usado |
| L5 | Arquivos soltos | `src/App.css`; `src/assets/*` (7 arquivos); `public/placeholder.svg` | nenhuma referência |
| L6 | Componentes shadcn sem uso | `accordion`, `alert`, `aspect-ratio`, `breadcrumb`, `carousel`, `chart`, `context-menu`, `date-range-picker`, `drawer`, `hover-card`, `input-otp`, `menubar`, `navigation-menu`, `pagination`, `progress`, `radio-group`, `resizable`, `slider`, `switch`, `toggle-group` em `src/components/ui/` | nenhum import. Conferir de novo no fim: as telas novas vão usar `switch`, `alert`, `progress` e talvez `drawer` |
| L7 | Rewrites da Shopify | `vercel.json`, as duas primeiras entradas de `rewrites` | apontam para funções que não existem |
| L8 | Raiz | `task.md`, `walkthrough.md`, `gen-apple-secret.cjs`, `deploy-functions.sh` (aponta para outro projeto: `riqisavigjeptqewzpxl`), `bun.lockb` (o projeto usa npm), `.cursorrules` (conferir conteúdo antes) | — |
| L9 | Documentação de outro produto | `docs/` inteiro menos este plano: `META_ADS_RULES.md`, `README.md` e 8 pastas da Marketing API da Meta (cerca de 270 arquivos) | nada referencia |
| L10 | Script | `package.json:12` (`deploy:brain`, função `lads-brain` que não existe) | — |
| L11 | Capacitor | `capacitor.config.ts` (appId `com.leverads.optimizer`, nome "Leverads"), `assets/icon-only.png`, `assets/splash.png`, `DeepLinkHandler` em `src/App.tsx:8,38-65,72,193` | config é do Lever. **Confirmar com o dono** se existe plano de app iOS do Vora antes de tirar |
| L12 | Painel admin | `src/pages/admin/*`, `src/components/admin/*`, rota `App.tsx:24-28,173-185` | chama `admin_get_seller_stats`, que não existe no banco: a tela já está quebrada. **Confirmar com o dono** se o Vora vai ter mais de uma revendedora. Default seguro: não mexer agora, só não listar no menu |
| L13 | Lovable | `vite.config.ts:4,12` (`componentTagger`), `index.html:23,27` (imagem de compartilhamento da Lovable), `package.json` name `vite_react_shadcn_ts`, `README.md` ("Novo Projeto") | — |

### 1.3 Dependências do `package.json`

Sem nenhum import em `src/`, `api/` ou configs (grep feito):

`@dnd-kit/core`, `@dnd-kit/sortable`, `@dnd-kit/utilities`, `@heroicons/react`, `canvas-confetti`, `@types/canvas-confetti`, `html2canvas`, `jspdf`, `jsonwebtoken`, `react-markdown`, `uuid`.

Saem junto com o item que as usa:

| Dependência | Sai com |
|---|---|
| `i18next`, `react-i18next`, `i18next-browser-languagedetector` | L2 |
| `embla-carousel-react`, `input-otp`, `react-resizable-panels`, `vaul` e os `@radix-ui/*` de cada componente removido | L6 (um por um, conforme o componente sai) |
| `@capacitor/app`, `@capacitor/cli`, `@capacitor/core`, `@capacitor/ios` | L11, se confirmado |
| `lovable-tagger` | L13 |

Ficam: `papaparse` (CSV do estoque), `recharts` (gráfico do Dashboard; o wrapper `ui/chart.tsx` não é usado e sai em L6), `cmdk`, `date-fns`, `react-day-picker`, `zod`, `react-hook-form`, `@hookform/resolvers`, `@tanstack/react-query` (passa a ser usado de verdade, seção 2.10).

### 1.4 Ordem segura de remoção

Segue [[Conceitos/Limpeza Segura de Codigo]]: sai primeiro quem importa, depois quem é importado, e a cada passo `npx tsc --noEmit -p tsconfig.app.json` e `npm run build` têm de passar.

1. `App.tsx`: tirar import e rota do WhatsApp (W1). `AppSidebar.tsx`: tirar o item (W2). Conferir no navegador: `/whatsapp` cai no "não encontrado", o menu não mostra o item.
2. Apagar `pages/Whatsapp.tsx` (W3).
3. Apagar `hooks/useWhatsApp.ts` (W4) e `components/evolution/` (W6).
4. Apagar `src/evolution-integration/` (W5) e `contexts/DashboardContext.tsx` (W7).
5. Verificar: `grep -ri "evolution\|whatsapp" src` só pode devolver o helper novo do `wa.me` e o rótulo W16. Build. Abrir o `dist/assets/*.js` e buscar `evo.jotabot` e `EVOLUTION`: tem de dar zero.
6. `vercel.json`: tirar `crons` (W9) e os dois rewrites da Shopify (L7). Apagar `api/` (W10).
7. Apagar `supabase/functions/notify-new-sale`, `send-daily-receivables`, `whatsapp-webhook`, `_shared/whatsapp.ts` (W12) e a pasta `evolution-integration/` da raiz (W14).
8. Fora do código, depois do deploy: apagar as variáveis W8 e W11 na Vercel, os secrets W13 no Supabase, **trocar a chave da Evolution**. A tabela W15 sai pelo plano do banco, por último, quando nada mais a lê.
9. Legado sem dependência cruzada, em commits separados: L1, L3, L5, L8, L9, L10, L13.
10. i18n (L2): tirar `transKey` do `AppSidebar`, tirar o import do `main.tsx`, apagar `i18n.ts` e `locales/`, desinstalar as 3 dependências.
11. Dependências soltas (1.3): `npm uninstall` de uma vez, build.
12. L6 por último, depois que as telas novas existirem, para não apagar componente que vai ser usado.
13. L11 e L12 só com a resposta do dono.

---

## 2. Correções e funções novas, arquivo por arquivo

### 2.1 Botão "Cobrar no WhatsApp" (decisão 1)

- **Criar `src/lib/whatsapp.ts`**: uma função que monta o link e outra que monta a mensagem.
  - Telefone: tira tudo que não é dígito, tira zero à esquerda, coloca `55` na frente quando tem 10 ou 11 dígitos, aceita quando já vem com `55` e 12 ou 13 dígitos. Fora disso, devolve "sem telefone válido" e o botão aparece desabilitado com o motivo escrito (não some, para ela saber que falta arrumar o cadastro).
  - Link: `https://wa.me/55<telefone>?text=<mensagem com encodeURIComponent>`, aberto em aba nova com `noopener`. Funciona no PC (WhatsApp Web ou aplicativo) e no celular.
  - Mensagem da parcela: primeiro nome, valor do saldo da parcela, data de vencimento, e o texto muda entre "vence dia" e "venceu dia". Mensagem do cliente: primeiro nome e o total em aberto, com o total vencido quando houver.
  - O texto base vem de `vora_profiles.charge_message_template` (editável em Configurações), com um padrão no código.
- **Criar `src/components/shared/WhatsAppChargeButton.tsx`**: recebe telefone, nome, valor, vencimento.
- **Usar em**: linha da parcela na tela de Cobranças (hoje `ReceivablesTable.tsx:152-170`), parcela dentro do detalhe do cliente (`ClientDetailModal.tsx`, bloco de parcelas perto da linha 342), cabeçalho do detalhe do cliente (`ClientDetailModal.tsx:211`, ao lado do telefone), card "quem cobrar hoje" do Dashboard.
- **Depende de**: `vora_receivables.client_id` (para achar o telefone da parcela) e `phone_normalized`.
- **Teste no navegador**: cliente "Maria Teste" com telefone `(31) 98888-7777` e parcela de R$ 50,00 vencida. Clicar no botão. A aba aberta tem de ser `wa.me/5531988887777` e o texto tem de trazer "Maria" e "R$ 50,00" com acento e cifrão certos. Repetir com telefone vazio: botão desabilitado com aviso. Repetir no celular.

### 2.2 Bloco de notas pessoal (decisão 2)

- **Criar** `src/pages/Notes.tsx`, `src/hooks/useNotes.ts`, `src/components/notes/NoteItem.tsx`, `src/lib/schemas/note.ts` (Zod: texto obrigatório, até 5.000 caracteres (limite do banco), data opcional).
- **O que tem**: campo de escrever rápido no topo ("Anotar" ou "Afazer"), lista de afazeres abertos com caixa de marcar, anotações livres, e "Feitos" recolhido embaixo. Marcar como feito grava `done_at`; desmarcar limpa o campo.
- **Alterar**: `App.tsx` (rota `/notes`), `AppSidebar.tsx` (item "Anotações").
- **Depende de**: `vora_personal_notes`.
- **Teste**: criar um afazer, marcar feito, recarregar a página (continua feito), desmarcar. Criar com texto vazio: não salva e mostra o motivo. Entrar com a segunda conta de teste: a nota não aparece.

### 2.3 Anotações no cliente e na venda (decisão 3)

- **Cliente**: já existe em `ClientDetailModal.tsx:156-171`, gravando `vora_clients.notes` com `as any` (`:162`). Fica, sem o `as any` depois de regenerar os types, e o aviso de erro de carregamento passa a aparecer (hoje o `catch` de `:146-148` engole).
- **Venda**:
  - `SaleFormSheet.tsx`: campo "Observação" no bloco de pagamento (perto de `:436`), enviado no payload (`:199-216`).
  - `useSales.ts:16-36` (tipo do payload) e `:99-110` (chamada da RPC): incluir `p_notes`.
  - `SalesTable.tsx`: na linha expandida da venda (`SaleRow`, `:51`), mostrar a observação e permitir editar depois (update direto em `vora_sales.notes`, protegido por RLS).
  - `ClientDetailModal.tsx`: mostrar a observação em cada venda do histórico.
- **Depende de**: `vora_sales.notes`, `vora_criar_venda` com `p_notes`.
- **Teste**: vender com observação "entregar sábado", abrir a venda na lista e no cliente, editar o texto, recarregar.

### 2.4 Adiar cobrança (decisão 4)

- **Criar** `src/components/receivables/PostponeDialog.tsx`: atalhos "+7 dias", "+15 dias", "+30 dias" e data livre, sempre convertidos em número de dias (a RPC recebe dias, de 1 a 365, contados de hoje); motivo obrigatório (Zod: 3 a 200 caracteres). Mostra "vencimento original: dd/mm" sempre.
- **Criar** `src/hooks/usePostponements.ts` (histórico por parcela).
- **Alterar**:
  - Tabela de parcelas (hoje `ReceivablesTable.tsx:152-170`): ação "Adiar" ao lado de "Receber". Parcela adiada ganha a marca "Combinado até dd/mm" e o motivo ao passar o mouse ou tocar.
  - `ClientDetailModal.tsx`: nas parcelas, mostrar "adiada N vez(es)" e o histórico (de quando para quando, motivo, dia em que combinou).
  - Dashboard e Cobranças: a lista de atrasados usa a `is_overdue` da view. Parcela adiada some dos atrasados e volta sozinha quando a nova data passar.
- **Depende de**: `vora_adiar_parcela`, `vora_receivable_deferrals`, `original_due_date`, `vora_receivables_view`.
- **Teste**: parcela vencida ontem aparece em "Atrasados". Adiar 7 dias com motivo "recebe dia 20". Ela sai de "Atrasados" na hora, aparece em "A vencer" com a marca, o detalhe mostra a data original e o motivo. Tentar adiar sem motivo: bloqueia. Adiar de novo: o histórico tem duas linhas e a data original continua a primeira.

### 2.5 Financeiro pessoal (decisão 5)

- **Criar** `src/pages/PersonalBills.tsx`, `src/hooks/usePersonalBills.ts`, `src/components/personal/BillFormDialog.tsx`, `src/components/personal/BillsList.tsx`, `src/lib/schemas/personalBill.ts` (Zod: descrição, valor maior que zero, vencimento, categoria, recorrência nenhuma ou mensal).
- **O que tem**: três blocos, "Vencidas", "Vencem nos próximos 7 dias", "Resto do mês"; total a pagar no mês e total pago; botão "Paguei" (com data); conta mensal marcada como paga gera a do mês seguinte (a RPC faz isso; o front só recarrega). Filtro por mês.
- **Separação do negócio**: o hook não toca em `vora_financial_entries`. Nada daqui entra em lucro, caixa ou resultado. O título da tela diz "Minhas contas (pessoal)".
- **Resumo junto**: um card no Dashboard, "Contas pessoais da semana", com quantidade e total, e link para a tela. Visualmente separado dos números do negócio.
- **Alterar**: `App.tsx` (rota `/personal`), `AppSidebar.tsx` (item "Minhas contas"), `Financial.tsx:78` (tirar "Controle seu fluxo de caixa pessoal"; o caixa é do negócio).
- **Depende de**: `vora_personal_bills`, `vora_pagar_conta_pessoal`.
- **Teste**: cadastrar "Luz" R$ 180,00 mensal, vencendo em 3 dias. Aparece em "próximos 7 dias" e no card do Dashboard. Clicar "Paguei": some da lista de abertas e nasce "Luz" no mês seguinte, mesmo dia. Conferir que Lucro e Caixa do Dashboard não mudaram um centavo.

### 2.6 Correções da auditoria (decisão 6)

#### a) RLS em tudo: o que muda no front

O banco passa a barrar; o front precisa parar de depender do que estava aberto.

- `Clients.tsx:59-62`, `QuickClientDialog.tsx:32-36`, `BulkClientImportDialog.tsx:74-77`: inserem cliente sem dono. Com `user_id default auth.uid()` no banco continuam funcionando, mas passam todos pelo mesmo hook novo `src/hooks/useClients.ts` (hoje a lista é feita na mão dentro da página, `Clients.tsx:42-56`).
- `useDashboardData.ts:83`: já filtra `vora_clients` por `user_id`, coluna que hoje não existe. Essa consulta falha agora e o erro é engolido (total de clientes zerado). Some com o `vora_dashboard_resumo`.
- `useSales.ts:100` e `:127`, `Dashboard.tsx:62-64`: param de mandar `p_user_id`.
- `AuthContext.tsx:122-126`: `signOut` limpa perfil e plano, mas não limpa cache. Passa a limpar o cache do react-query (`queryClient.clear()`) e as chaves `vora_settings_*` do `localStorage`. O `queryClient` de `App.tsx:30` precisa ficar acessível ao contexto.
- **Teste (o que prova isolamento)**: duas contas, A e B. A cadastra cliente, venda, parcela, nota e conta pessoal. Entrar com B: todas as telas vazias. Sair de B e entrar em A na mesma aba: nenhum dado de B piscando na tela. Sem login, chamar a API REST com a chave pública para `vora_clients`: lista vazia ou 401.

#### b) Fiado ligado ao cliente por `client_id`

- **Criar `src/components/shared/ClientPicker.tsx`**: o seletor de cliente com busca que hoje está embutido em `SaleFormSheet.tsx:71-75,113-121,245-300`. Extrair de lá, porque passa a ser usado em três lugares.
- `ReceivableFormDialog.tsx:36,44,65`: troca o campo de texto `client_name` pelo `ClientPicker`. Envia `client_id` (o nome continua sendo gravado pelo banco para exibição, se o plano do banco mantiver a coluna).
- `LegacyDebtImportDialog.tsx:98-108`: mesmo seletor; grava `client_id` em cada parcela. Aproveitar para corrigir `:70` e `:76` (data em UTC) e a soma de 30 dias de `:75` (ver 2.9).
- `ClientDetailModal.tsx:127-145`: busca parcelas por `client_id`, e não mais por `.in("sale_id", ...)`. Com isso fiado avulso e dívida antiga aparecem no cliente. O número da parcela vem do banco (`installment_number`), não do índice (`:137`).
- `Dashboard.tsx:323-341`: rankings por `client_id`.
- **Teste**: criar fiado avulso para a Maria (sem venda). Abrir a Maria: a parcela está lá, o "Pendente" do topo bate. Renomear a Maria: a parcela continua nela.

#### c) Parcela recebida vira receita, com pagamento parcial

- `useReceivables.ts:102-122` (`markAsPaid`): sai o update direto, entra `vora_receber_parcela`. Também saem `:28-45` (o navegador gravando `overdue` no banco) e o `as any` de `:43` e `:114`.
- **Criar `src/components/receivables/ReceivePaymentDialog.tsx`** no lugar do diálogo de data de `ReceivablesTable.tsx:53-69,198-225`: valor recebido (já vem preenchido com o saldo; pode ser menor), data, forma de pagamento. Zod: valor maior que zero e menor ou igual ao saldo.
- Tabela de parcelas: coluna "Valor" passa a mostrar saldo e, quando parcial, "recebido R$ 30,00 de R$ 50,00". Situação "Parcial".
- `ReceivablesTable.tsx:71-73`: o filtro passa a usar `is_overdue` da view.
- `Sales.tsx:30-41` e `SalesTable.tsx:71-72`: "Pago/Pendente" passa a refletir o `paid` que o banco atualiza quando a última parcela quita.
- `financial-utils.ts`: `RECEIVABLE_STATUSES` (`:66-70`) ganha "Parcial"; `INCOME_CATEGORIES` (`:47-52`) ganha "Recebimento de fiado" e "Entrada de fiado" para o rótulo aparecer certo em `EntriesTable`.
- `EntriesTable.tsx:101`: lançamento que veio de venda, parcela, reposição ou estorno (`source` diferente de `manual`) não pode ser apagado nem editado por aqui (o banco recusa). Mostra de onde veio e manda desfazer na origem.
- **Depende de**: `vora_receber_parcela`, `vora_estornar_recebimento` (recebe o id de `vora_receivable_payments`), `vora_financial_entries.source`.
- **Teste**: parcela de R$ 50,00. Receber R$ 30,00 em Pix hoje. A parcela fica "Parcial, falta R$ 20,00"; em Caixa aparece receita de R$ 30,00 "Recebimento de fiado"; o "Recebido" do Dashboard sobe R$ 30,00 e o "A receber" cai R$ 30,00. Receber os R$ 20,00: parcela "Paga", venda "Paga". Estornar o segundo recebimento: volta para "Parcial" e a receita de R$ 20,00 some.

#### d) Entrada do fiado registrada

- `SaleFormSheet.tsx:90,142-143,162`: a entrada já é calculada, mas o payload de `:199-216` não a envia. Passa a enviar `down_payment` e a forma de pagamento da entrada (campo novo, só aparece quando a entrada é maior que zero; perto de `:470-476`).
- `useSales.ts:16-36,99-110`: campos novos no tipo e na chamada.
- Validação: entrada menor que o total (Zod no front, regra de novo na RPC).
- **Teste**: venda de R$ 100,00 no fiado, entrada de R$ 40,00 em dinheiro, 2 parcelas. Resultado esperado: receita de R$ 40,00 no caixa de hoje ("Entrada de fiado"), duas parcelas de R$ 30,00, "A receber" R$ 60,00.

#### e) Cancelar ou excluir venda estorna estoque e caixa

- `useSales.ts:121-136`: `deleteSale` chama a RPC nova sem `p_user_id`; entra `cancelSale(id, motivo)`.
- `SalesTable.tsx:76`: hoje a lixeira apaga na hora, **sem perguntar**. Vira um menu com "Cancelar venda" (pede motivo, mantém o histórico) como ação normal e "Excluir de vez" como ação secundária, ambas com confirmação em `AlertDialog` dizendo o que vai acontecer: "volta N itens para o estoque, remove R$ X do caixa, cancela N parcelas".
- `SalesTable.tsx`: venda cancelada fica riscada, com selo "Cancelada" e o motivo. Filtro "mostrar canceladas".
- Tudo que soma venda ignora as canceladas (o `vora_dashboard_resumo` e a view de lucro resolvem no banco; `Sales.tsx:25-42` filtra no front).
- Se a venda já tem dinheiro recebido, o cancelamento pergunta "devolveu o dinheiro?" e manda `p_devolver_dinheiro`: sim lança a devolução como saída de hoje; não mantém o dinheiro no caixa. As parcelas em aberto são canceladas nos dois casos.
- **Teste**: anotar estoque do produto (10) e receitas do dia. Vender 2 em Pix. Estoque 8, receita sobe. Cancelar a venda: estoque 10, entra no caixa de hoje uma saída "Devolução" do mesmo valor (a receita original fica, o saldo fecha em zero), a venda fica na lista como cancelada. Na exclusão a receita some de vez. Repetir com exclusão. Repetir com venda no fiado: as parcelas somem de Cobranças.

#### f) Baixa de estoque única (bug localizado)

- `SaleFormSheet.tsx:218-225`: apagar o bloco que chama `deductStock` depois da venda. A RPC já baixou.
- `SaleFormSheet.tsx:80`: tirar `deductStock` do destructuring.
- `useInventory.ts:207-224` e o retorno em `:226`: apagar `deductStock`. Ele ainda gravava um saldo lido antes da venda e escondia negativo com `Math.max(0, ...)`.
- Depois da venda, o estoque recarrega por invalidação do cache (2.10).
- **Teste**: estoque 10, vender 3, estoque tem de ser 7 (hoje vira 4). Conferir no banco por SQL de leitura.

#### g) Lucro e margem por venda

- `useSales.ts:49-53`: passa a ler a view de lucro junto com a venda.
- `SalesTable.tsx:133-144`: colunas "Lucro" e "Margem" (escondidas no celular; aparecem na linha expandida). Item sem custo cadastrado mostra "custo não informado" em vez de fingir 100% de margem.
- `Sales.tsx:25-42`: os quatro cards de contagem viram "Vendido no mês", "Lucro no mês", "Margem média", "No fiado".
- Dashboard: card "Lucro" (seção 3).
- **Depende de**: `vora_sales_view`.
- **Teste**: produto com custo R$ 20,00 vendido por R$ 50,00, quantidade 2, desconto de R$ 10,00. Lucro esperado R$ 50,00, margem 55,6%. Venda de item digitado à mão (sem estoque): aparece "custo não informado".

#### h) Editar cliente

- **Criar `src/components/clients/ClientFormDialog.tsx`** e `src/lib/schemas/client.ts` (Zod: nome com 2 ou mais caracteres; telefone com 10 ou 11 dígitos depois de limpar, ou vazio; e-mail válido ou vazio; endereço; aniversário).
- O mesmo formulário serve para criar e editar: substitui o formulário embutido em `Clients.tsx:99-160` e o `QuickClientDialog.tsx` (que vira o mesmo componente em modo curto).
- `ClientDetailModal.tsx:217-236`: entra o botão "Editar" ao lado do nome.
- Telefone duplicado: o banco recusa pelo índice único; o front traduz para "Já existe cliente com esse telefone: Fulana" e oferece abrir o cadastro dela.
- `Clients.tsx:79`: `client.phone.includes(...)` quebra a tela se algum telefone vier nulo. Tratar.
- **Teste**: editar nome, telefone, e-mail e endereço; recarregar; conferir na lista, no detalhe e numa venda antiga dela. Tentar salvar telefone de outra cliente: mensagem clara.

#### i) Arquivar em vez de apagar

- `ClientDetailModal.tsx:217-236`: sai a lixeira com `window.confirm` (`:222`), o `delete()` (`:224`) e o `window.location.reload()` (`:228`). Entra "Arquivar cliente" com `AlertDialog`: update de `archived_at` para agora (reativar grava nulo). Não gravar `status`: ele é derivado por gatilho. Depois, fecha e recarrega a lista por invalidação de cache.
- `Clients.tsx:47`: a lista já filtra `active` (passa a filtrar `archived_at` nulo). Entra o filtro "Arquivados" e a ação "Reativar".
- `useClientSearch.ts:29-39`: a busca da venda hoje **não filtra por status** e traria arquivados. Filtrar `active`.
- Cliente com parcela em aberto pode ser arquivado? Proposta: pode, com aviso "ela ainda deve R$ X; as parcelas continuam em Cobranças". **Confirmar com o dono.**
- **Teste**: arquivar cliente com venda. Some da lista e da busca da venda; as vendas e parcelas dela continuam nas telas; aparece em "Arquivados"; reativar traz de volta.

#### j) Importação sem duplicar

- `BulkClientImportDialog.tsx:27-51`: o parser só lê nome e telefone de texto colado. Passa a aceitar arquivo CSV (o `papaparse` já está no projeto, usado em `CsvImportStep.tsx:64`) e texto colado, com colunas nome, telefone, e-mail, endereço, aniversário. Reconhece cabeçalho.
- Validação linha a linha com o mesmo schema Zod do cliente; prévia em tabela com o motivo de cada linha recusada.
- `BulkClientImportDialog.tsx:69-77`: sai o `insert` direto, entra `vora_importar_clientes`. O resultado mostrado é o que o banco devolver: "X novas, Z ignoradas" (o banco devolve só as duas contagens; não atualiza cadastro existente). O motivo de cada linha recusada aparece na prévia, calculado no front antes de enviar.
- Linha sem telefone: importa (só nome) uma vez por nome; se já existe cliente sem telefone com o mesmo nome, é ignorada. A prévia avisa quantas são.
- **Teste**: planilha de 5 clientes, uma com telefone `31 98888-7777` e outra com `(31)988887777`. Primeira importação: 4 novas, 1 duplicada dentro do próprio arquivo. Importar o mesmo arquivo de novo: 0 novas. Conferir a contagem de clientes por SQL de leitura.

#### k) Reposição de estoque como despesa

- **Criar `src/components/stock/StockEntryDialog.tsx`** ("Entrada de mercadoria"): produto, quantidade, custo unitário, preço de venda, validade, estoque mínimo, data, e "lançar no caixa" com forma de pagamento (o banco não guarda fornecedor neste ciclo). Zod: quantidade e custo maiores que zero.
- `useInventory.ts:152-180` (`addToInventory`): hoje soma a quantidade e **sobrescreve** custo e preço. Sai. Entra `registerStockEntry` chamando a RPC, que calcula custo médio, grava a movimentação e lança a despesa "Compra de Produtos" ligada à movimentação.
- `useInventory.ts:182-194` (`updateInventory`) e `Stock.tsx:54-62`: mudar quantidade na mão passa por `vora_ajustar_estoque` com motivo (ajuste, perda, vencido, uso próprio). Preço de venda continua editável direto.
- `AddToInventoryDialog.tsx:133-139`: cadastrar produto novo com quantidade inicial usa a mesma RPC de entrada.
- `Stock.tsx:238`: a lixeira apaga na hora, sem perguntar. O banco não deixa mais apagar item de estoque: a ação vira "Arquivar" (`archived_at`), com confirmação, e a lista esconde os arquivados. Uma nova entrada do mesmo produto reativa o item.
- **Criar `src/components/stock/StockHistorySheet.tsx`**: histórico do produto (entrada, venda, cancelamento, ajuste).
- `useBulkInventory.ts:48-51` e a entrada por foto: a RPC em lote também precisa gravar movimentação. A despesa em lote fica como pergunta na tela de revisão ("lançar essa compra no caixa?"), enviada em `p_registrar_despesa`.
- **Teste**: produto com 5 unidades a custo R$ 10,00. Entrada de 5 a R$ 20,00, paga em Pix. Estoque 10, custo médio R$ 15,00, despesa de R$ 100,00 no caixa de hoje, histórico com a entrada. Ajustar para 9 com motivo "quebrou": histórico registra, caixa não muda.

#### l) Caixa do dia

- `Financial.tsx`: o título vira "Caixa" (`:77`), sai o subtítulo de `:78`. A primeira aba vira "Hoje": entradas por forma de pagamento (dinheiro, Pix, débito, crédito), saídas, saldo do dia, e a lista do que entrou e saiu, com seletor de data para ver outro dia. As abas "Receitas" e "Despesas" continuam. A aba "Recebíveis" (`:96-99,174-194`) sai daqui e vira a tela Cobranças.
- **Criar** `src/components/financial/DailyCashPanel.tsx` e `src/hooks/useDailyCash.ts`.
- **Bug existente**: `Financial.tsx:26-29` cria o hook de lançamentos três vezes e o de recebíveis duas (uma delas dentro de `useFinancialKPIs.ts:17-18`), cada uma com estado próprio. Lançar uma receita atualiza a tabela mas **não** os cards do topo, até recarregar. Resolve com cache compartilhado (2.10).
- `EntryFormDialog.tsx:47,66`: data padrão em UTC (2.9).
- **Depende de**: view `vora_cash_daily` (totais do dia) e consulta a `vora_financial_entries` do dia para a divisão por forma de pagamento.
- **Teste**: venda em Pix de R$ 80,00, venda em dinheiro de R$ 50,00, despesa de R$ 30,00, parcela recebida de R$ 20,00 em dinheiro. Caixa de hoje: Pix R$ 80,00, dinheiro R$ 70,00, saídas R$ 30,00, saldo R$ 120,00. Lançar uma receita manual: os cards mudam sem recarregar.

#### m) Validade e estoque mínimo

- `AddToInventoryDialog.tsx:56,310-311`: campo de validade em texto "MM/AAAA" vira seletor de mês e ano; o banco guarda `date`.
- `CsvImportStep.tsx:15,35,104`: o CSV continua aceitando `validade_mm_aaaa`; converte para data antes de enviar. `BulkInventoryReview.tsx:268-273`: mesmo tratamento.
- `Stock.tsx:227-229`: mostra "vence em N dias" ou "vencido", com cor.
- `Stock.tsx:248` e `useDashboardData.ts:146`: o limite fixo de 3 unidades vira `min_quantity` de cada item (padrão definido no banco), editável no diálogo de edição (`Stock.tsx:54-62,303-304`).
- Filtros na tela de Estoque: "Acabando", "Zerados", "Vencendo em 30 dias".
- Como hoje há uma linha por produto, a validade é a do último lote que entrou. Lote por validade fica fora deste ciclo; está escrito aqui para ninguém achar que foi resolvido.
- **Teste**: item com mínimo 5 e quantidade 4 aparece em "Acabando" e no Dashboard. Item com validade para daqui a 20 dias aparece em "Vencendo". Importar CSV com `03/2027`: grava e mostra certo.

#### n) Dashboard com números certos

Reescrita descrita na seção 3. Bugs localizados que somem com ela:

| Bug | Onde | Correção |
|---|---|---|
| Embed de `master_brands` com coluna `color` que não existe e sem FK entre estoque e produto: valor de estoque e margem não carregam | `useDashboardData.ts:84` | sai a consulta; os números vêm do `vora_dashboard_resumo`. A FK entra pelo banco e o `useInventory.ts:98-140` pode virar uma consulta só com embed |
| `e.date` em vez de `e.entry_date`: receitas e despesas do gráfico sempre zero | `useDashboardData.ts:173-174` | idem; e tipar com o `Row` do `types.ts` em vez de `any[]` (`:71-75`) |
| `sale_date` (data com hora) comparado com data pura: "vendas hoje" e gráfico sempre zero | `useDashboardData.ts:110,172` | idem |
| "Hoje" calculado em UTC: depois das 21h vira amanhã | `useDashboardData.ts:103,106,111,169`; `Dashboard.tsx:77,86,91` | 2.9 |
| Erros engolidos: falha vira R$ 0,00 | `useDashboardData.ts:88-95` (`?? []` sem olhar `error`, `catch` vazio); `Dashboard.tsx:66-68` | 2.8 |
| `vora_clients` filtrado por coluna que não existe | `useDashboardData.ts:83` | idem |
| Ticket médio de todas as vendas da história ao lado de cards do período | `useDashboardData.ts:113`, `Dashboard.tsx:194` | calculado no período |
| "Receitas" soma bruto e "Resultado" soma líquido | `useDashboardData.ts:152-155` | um critério só, escrito no card |
| "Lucro" é receita menos despesa, sem custo da mercadoria | `useDashboardData.ts:155`, `Dashboard.tsx:107,270` | lucro bruto das vendas (item g) |
| Vencidos dependem de alguém abrir a tela de recebíveis | `useDashboardData.ts:157-158` | `is_overdue` calculada no banco |
| Data da venda recente impressa crua (data com hora e fuso) | `Dashboard.tsx:251` | formatar com `formatDateBR` |

### 2.7 Acentos quebrados

- As mensagens "disponÃ­vel" e "nÃ£o encontrada" estão gravadas erradas **dentro das funções do banco**. O front só repassa (`useSales.ts:116,134`). A correção de verdade é recriar as funções em UTF-8 (plano do banco).
- No front: **criar `src/lib/errors.ts`** que traduz os erros conhecidos do banco para frase de gente ("Não tem estoque suficiente de X: só restam N"), usando código de erro e não o texto. Todos os `toast` de erro passam por ele, para a revendedora nunca ver mensagem técnica do Postgres.
- Conferir que todos os arquivos de `src/` estão salvos em UTF-8 (os comentários de `useBulkInventory.ts` estão sem acento de propósito; alinhar).
- `index.html:2`: `lang="en"` vira `pt-BR` (o navegador para de oferecer tradução e a hifenização acerta).
- **Teste**: tentar vender 5 de um item com 2. A mensagem tem de sair com acento certo e sem jargão.

### 2.8 Erros engolidos virando R$ 0,00

Regra: toda leitura que falha mostra erro na tela, com botão "Tentar de novo". Zero só aparece quando o banco respondeu zero.

| Onde | O que acontece hoje |
|---|---|
| `useDashboardData.ts:88-95` | cinco consultas, nenhum `error` conferido, `catch` vazio |
| `Dashboard.tsx:61-68` | três RPCs, `?? []` sem olhar erro |
| `ClientDetailModal.tsx:96-148` | nenhuma consulta confere `error`; `catch` com "silent" |
| `useSales.ts:65-68` | itens das vendas sem conferir `error` |
| `useInventory.ts:21,49-53,63,119-129` | marcas, produtos e catálogo sem conferir `error` |
| `useClientSearch.ts:45,61` | `catch` devolve lista vazia: "nenhum cliente" quando na verdade falhou |
| `useInventory.ts:221-223` | erro só no `console` (some com o item f) |

- **Criar `src/components/shared/LoadError.tsx`** (mensagem e "Tentar de novo") e usar nos pontos acima.
- **Teste**: no DevTools, bloquear as chamadas para `*.supabase.co/rest/*` e abrir Dashboard, Clientes, Vendas, Estoque, Caixa. Cada tela tem de mostrar aviso de erro. Nenhuma pode mostrar R$ 0,00 ou "nenhum registro".

### 2.9 Data com fuso

- `src/lib/dateUtils.ts` já tem `getTodayStringInBrazil()` e não é usado por ninguém. Passa a ser a única fonte de "hoje". Acrescentar ali: somar meses a uma data pura mantendo o dia, e converter data com hora para o dia em São Paulo. Tirar os `console.warn` de `:31` e `:58`.
- Trocar todo `new Date().toISOString().split("T")[0]` (18 ocorrências): `EntryFormDialog.tsx:47,66`; `LegacyDebtImportDialog.tsx:70,76`; `ReceivablesTable.tsx:55,59`; `SaleFormSheet.tsx:85,103,156`; `useDashboardData.ts:103,106,111,169`; `useReceivables.ts:29,103`; `Dashboard.tsx:77,86,91`.
- `SaleFormSheet.tsx:150-157` e `LegacyDebtImportDialog.tsx:75`: as parcelas somam 30 dias corridos. Parcela "todo dia 10" vira dia 9, depois dia 8. Trocar por "mesmo dia do mês seguinte". **Confirmar com o dono** qual é o costume dela (30 dias ou mesmo dia).
- `ClientDetailModal.tsx:187-191`: o `formatDate` local quebra a string no hífen. Com `sale_date` vindo com hora e fuso, a saída provável é algo como "12T15:00:00+00:00/12/2026". **Não vi isso na tela** (não há venda no banco); conferir no navegador. De todo modo, apagar essa função e usar `formatDateBR` de `financial-utils.ts:103-111`, que já trata os dois formatos.
- Em produção isso depende também do tipo de `vora_sales.sale_date` (hoje data com hora). Se o banco mudar para data pura, o front simplifica.
- **Teste**: mudar o relógio do computador para 22h30 e registrar uma venda. Ela tem de aparecer em "vendido hoje", com a data de hoje na lista, e o caixa do dia tem de ser o de hoje. Repetir a consulta às 00h10.

### 2.10 Base técnica que várias correções pedem

- **Cache compartilhado (react-query)**. O `QueryClientProvider` já está montado (`App.tsx:30-36,70`) e nenhuma tela viva usa. Cada hook guarda estado próprio com `useState` e `useEffect`, e é por isso que vender não atualiza o estoque de outra tela e lançar receita não atualiza os cards (`Financial.tsx:26-29`). Migrar os hooks conforme forem tocados: `useSales`, `useInventory`, `useReceivables`, `useFinancialEntries`, `useClients` (novo), e os novos. Cada mutação invalida as chaves que afeta (vender invalida vendas, estoque, parcelas, caixa e resumo). `useFinancialKPIs.ts` deixa de instanciar hooks e some dentro do resumo.
- **Schemas Zod** em `src/lib/schemas/` (`client.ts`, `sale.ts`, `receivable.ts`, `entry.ts`, `stockEntry.ts`, `note.ts`, `personalBill.ts`). O tipo TypeScript de cada formulário é inferido do schema. Os formulários hoje usam `parseFloat(...) || 0` e `onSave: (data: any)` (`ReceivableFormDialog.tsx:29,67`, `EntryFormDialog.tsx:36,51`, `Financial.tsx:43,54,65`), o que deixa passar valor zero, negativo e vírgula brasileira virando número errado. O Zod no front é só conforto; a regra vale no banco.
- **Entrada de dinheiro**: `src/components/shared/MoneyInput.tsx`, que aceita "12,50" e devolve número. Hoje `parseFloat("12,50")` dá 12.
- **Confirmação**: toda ação que apaga usa `AlertDialog`. Hoje apagam sem perguntar: `SalesTable.tsx:76`, `ReceivablesTable.tsx:167`, `EntriesTable.tsx:101`, `Stock.tsx:238`.
- **Configurações**: `Settings.tsx:37,49-69` grava nome do negócio, comissão padrão e meta mensal no `localStorage`. Troca de aparelho e perde tudo. A comissão é lida em `AddToInventoryDialog.tsx:83-94` e `BulkInventoryReview.tsx:50` pegando a **primeira** chave `vora_settings_*` que achar no navegador, sem olhar de quem é: num computador com duas contas, uma usa a comissão da outra. A meta mensal não é lida por ninguém. Tudo passa a gravar em `vora_profiles` e a ser lido do perfil. A meta alimenta o card "vendeu no mês" da página inicial.

### 2.11 Visual, só pelo código (falta a rodada no navegador)

| Ponto | Onde | Proposta |
|---|---|---|
| Fonte Inter Tight | `index.html:17`, `tailwind.config.ts:17`, `index.css:153` | trocar por Outfit ou Geist |
| Duas cores de acento (verde `--primary` com saturação 100% e roxo `--accent`) | `index.css:20,31,81,91` | uma cor de acento, saturação abaixo de 80% |
| Preto puro | 5 ocorrências em `src/` fora de `components/ui` | trocar por off-black |
| Tudo em caixa alta, peso máximo e espaçamento largo (títulos, menu a 10px, rótulos) | `AppSidebar.tsx:271`, `Dashboard.tsx:125,186`, `Clients.tsx:89` e outros | hierarquia por peso e cor; menu em frase normal e tamanho legível (a usuária lê no celular) |
| "Diagnóstico Geral" como título da página inicial | `Dashboard.tsx:126` | "Início" ou "Bom dia, Fulana" |
| Dados falsos fixos no rodapé do menu ("Usuário Vora", "(11) 99999-0000") | `AppSidebar.tsx:328-329` | ler do perfil |
| Emoji como ícone | `Dashboard.tsx:290-291` | ícone do lucide |
| Cores fixas do gráfico | `Dashboard.tsx:229-230` | variáveis do tema |
| Menu só abre com o mouse em cima (`onMouseEnter`) | `AppSidebar.tsx:284-285` | conferir no celular e no toque |
| Imagem de compartilhamento da Lovable | `index.html:23,27` | imagem do Vora |

---

## 3. Navegação e Dashboard

### 3.1 Menu final

Hoje (`AppSidebar.tsx:102-110`): Dashboard, Clientes, Estoque, Financeiro, Vendas, WhatsApp, Configurações.

Proposto, na ordem do dia dela:

| # | Rótulo | Rota | O que é |
|---|---|---|---|
| 1 | Início | `/` | o resumo do dia (3.2) |
| 2 | Vendas | `/sales` | registrar e ver vendas, lucro por venda, cancelar |
| 3 | Clientes | `/clients` | cadastro, saldo de cada uma, histórico, anotações |
| 4 | Cobranças | `/receivables` | fiado: atrasados, a vencer, receber, adiar, cobrar no WhatsApp. Sai de dentro do Financeiro, porque é o que ela mais abre |
| 5 | Estoque | `/stock` | produtos, entrada de mercadoria, acabando, vencendo |
| 6 | Loja | `/financial` | dinheiro da loja: vendido, recebido, a receber, gastos, lucro e caixa do dia |
| 7 | Minhas contas | `/personal` | contas pessoais, separadas do negócio (com um divisor visual no menu) |
| 8 | Anotações | `/notes` | notas e afazeres |
| 9 | Configurações | `/settings` | perfil, meta, comissão padrão, texto da cobrança |

- Rota nova: `/receivables` (**criar `src/pages/Receivables.tsx`**; mover `ReceivablesTable`, `ReceivableFormDialog` e `LegacyDebtImportDialog` de `components/financial/` para `components/receivables/`).
- `/stock/entrada-foto` continua como está, acessada de dentro do Estoque.
- Botão "Nova venda" sempre à mão: no cabeçalho (`DashboardLayout.tsx:34-50`) e na página inicial.
- Rótulos em frase normal, sem caixa alta.

### 3.2 Página inicial, acima da dobra

Ordem pensada para a tela do celular: primeiro o que pede ação hoje, depois os números.

1. **Quem cobrar hoje.** Lista das parcelas atrasadas e das que vencem hoje: nome, valor, "venceu há N dias", com os botões "Cobrar no WhatsApp", "Receber" e "Adiar" na própria linha. Total atrasado em destaque. Parcelas adiadas não aparecem até a nova data.
2. **Vendeu hoje** e **vendeu no mês** (com a barra da meta mensal, se ela cadastrou meta).
3. **Recebido** no mês: dinheiro que entrou de verdade (vendas à vista, entradas e parcelas recebidas).
4. **A receber**: saldo de fiado em aberto, com quanto disso está atrasado.
5. **Lucro do mês**: lucro bruto das vendas (preço menos custo, menos desconto) e a margem. Se há venda sem custo cadastrado, aviso "N vendas sem custo informado".
6. **Acabando**: itens no mínimo ou abaixo, zerados e vencendo em 30 dias, com link para o Estoque já filtrado.
7. **Contas pessoais da semana**: quantidade e total, separado visualmente dos números do negócio, com link para Minhas contas.

Abaixo da dobra: gráfico do mês (vendas, entradas, saídas), últimas vendas, mais vendidos, melhores clientes, aniversariantes do mês (quando existir `birth_date`).

Arquivos:

- `src/hooks/useDashboardData.ts`: reescrever inteiro em cima do `vora_dashboard_resumo` (um resultado tipado, erro exposto, sem conta de data no navegador).
- `src/pages/Dashboard.tsx`: reescrever o layout. Sai o filtro de período do topo (`:73-108,131-181`); os cards são fixos em "hoje" e "mês" e o seletor de período desce para o gráfico.
- **Criar** `src/components/dashboard/ChargeTodayList.tsx`, `StatCard.tsx` (o `KPICard` hoje vive dentro de `Dashboard.tsx:349-364`), `LowStockCard.tsx`, `PersonalBillsCard.tsx`.
- `src/components/dashboard/RankingList.tsx`: fica.

Teste: com os dados criados nos testes da seção 2, cada número da tela é conferido contra uma consulta SQL de leitura feita na mão. Só passa se bater centavo por centavo.

---

## 4. Ordem de execução

Cada etapa é pequena, tem verificação própria e pode ser desfeita sozinha (um commit por etapa). "Banco" indica que a etapa só começa depois da migração correspondente do plano do banco estar aplicada. Em toda etapa: `npx tsc --noEmit -p tsconfig.app.json`, `npm run build`, e o teste no navegador indicado.

**Antes de tudo**: esperar o teste que está rodando terminar. Criar a segunda conta de teste (para provar isolamento). Decidir com o dono os quatro pontos em aberto listados no fim.

### Bloco A: tirar o que sai (não depende do banco)

| Etapa | O que | Verificação |
|---|---|---|
| A1 | Remoção do WhatsApp no front (1.4, passos 1 a 5) | build; `/whatsapp` não existe; busca por `evo.jotabot` e `EVOLUTION` no `dist/` dá zero |
| A2 | `vercel.json`, `api/`, funções e pasta da Evolution (1.4, passos 6 e 7) | build; o deploy de prévia na Vercel não lista cron |
| A3 | Variáveis e secrets apagados; **chave da Evolution trocada** (1.4, passo 8) | conferir nos painéis; a chave antiga não autentica mais |
| A4 | Legado sem dependência: L1, L3, L5, L8, L9, L10, L13 | build; navegar por todas as telas |
| A5 | i18n e dependências soltas (1.4, passos 10 e 11) | build; console sem os logs do i18next; tamanho do bundle anotado antes e depois |

### Bloco B: consertos que não dependem de migração

| Etapa | O que | Verificação |
|---|---|---|
| B1 | Baixa de estoque única (2.6 f) | estoque 10, vende 3, fica 7 |
| B2 | Datas no fuso de São Paulo (2.9), menos a regra de parcela que espera o dono | teste das 22h30 |
| B3 | Erros visíveis (2.8) e `lib/errors.ts` (2.7) | teste com a rede bloqueada |
| B4 | Confirmação antes de apagar (2.10) | cada lixeira pergunta antes |
| B5 | `MoneyInput` e schemas Zod nos formulários que já existem | "12,50" grava 12,50; valor zero e negativo são recusados |

### Bloco C: segurança (Banco: M1 aplicada)

| Etapa | O que | Verificação |
|---|---|---|
| C1 | Regenerar `types.ts`. Com a M1 as RPCs antigas ainda exigem a assinatura com `p_user_id` (conferido contra o token): `useSales.ts:100,127` e `Dashboard.tsx:62-64` só deixam de mandar quando trocarem para as RPCs novas, no bloco E, junto com a M2 | vender e excluir venda continuam funcionando logado |
| C2 | `useClients` e os três pontos de criação de cliente passando por ele (2.6 a) | cliente novo nasce com dono |
| C3 | `signOut` limpando cache e `localStorage` | teste das duas contas na mesma aba |
| C4 | Prova de isolamento completa (2.6 a) | conta B não vê nada da conta A em nenhuma tela; chamada sem login devolve vazio ou 401 |

### Bloco D: clientes (Banco: M2 aplicada; a partir daqui o front antigo de vendas, estoque e cobranças para de funcionar até os blocos E e F subirem)

| Etapa | O que | Verificação |
|---|---|---|
| D1 | Migrar hooks tocados para o cache compartilhado (2.10), começando por clientes | criar cliente numa tela aparece na outra sem recarregar |
| D2 | Editar cliente (2.6 h) | teste de edição e de telefone repetido |
| D3 | Arquivar e reativar (2.6 i) | teste de arquivamento |
| D4 | Importação com dedup (2.6 j) | importar o mesmo arquivo duas vezes: a segunda dá zero novas |
| D5 | Lista com saldo, vencido e última compra; filtros "devendo" e "sem comprar há 60 dias" | números conferidos por SQL de leitura |

Aqui o sistema está pronto para receber as planilhas de clientes.

### Bloco E: dinheiro (Banco: `client_id` na parcela, RPCs de recebimento, venda e cancelamento, vínculos por id)

| Etapa | O que | Verificação |
|---|---|---|
| E1 | `ClientPicker` extraído; fiado com `client_id` (2.6 b) | fiado avulso aparece no cliente |
| E2 | Tela Cobranças e menu novo (3.1) | rota abre; Financeiro sem a aba |
| E3 | Receber parcela, total e parcial, com estorno (2.6 c) | teste dos R$ 30,00 de R$ 50,00 |
| E4 | Entrada do fiado (2.6 d) | teste dos R$ 40,00 de entrada |
| E5 | Cancelar e excluir venda com estorno (2.6 e) | estoque e caixa voltam ao que eram |
| E6 | Botão "Cobrar no WhatsApp" (2.1) | link e texto certos no PC e no celular |
| E7 | Adiar cobrança (2.4) | sai dos atrasados, guarda a data original |
| E8 | Observação na venda (2.3) | grava, edita, aparece no cliente |
| E9 | Lucro e margem por venda (2.6 g) | conta de R$ 50,00 e 55,6% |

### Bloco F: estoque e caixa (Banco: movimentações, entrada, ajuste, validade em data, mínimo, caixa do dia)

| Etapa | O que | Verificação |
|---|---|---|
| F1 | Entrada de mercadoria com despesa e custo médio (2.6 k) | teste do custo médio R$ 15,00 |
| F2 | Ajuste com motivo e histórico do produto | histórico mostra entrada, venda e ajuste |
| F3 | Validade em data e estoque mínimo, com filtros (2.6 m) | itens aparecem nos filtros certos |
| F4 | Caixa do dia (2.6 l) | teste do saldo R$ 120,00 |

### Bloco G: funções novas pessoais (Banco: `vora_personal_notes`, `vora_personal_bills`)

| Etapa | O que | Verificação |
|---|---|---|
| G1 | Anotações (2.2) | criar, marcar, recarregar, segunda conta não vê |
| G2 | Minhas contas (2.5) | conta mensal paga gera a seguinte; lucro do negócio não muda |
| G3 | Configurações em `vora_profiles` (2.10) | salvar num navegador, abrir em outro |

### Bloco H: página inicial e acabamento (Banco: `vora_dashboard_resumo`)

**OBRIGATÓRIO: o visual segue `docs/DESIGN-VORA.md`, que substitui qualquer direção visual anterior deste plano e do pedido. Em caso de conflito, DESIGN-VORA.md vence.**

| Etapa | O que | Verificação |
|---|---|---|
| H1 | `useDashboardData` reescrito | cada número bate com SQL de leitura |
| H2 | Layout novo da página inicial (3.2) | os 7 blocos aparecem sem rolar num celular de 390 px de largura (conferir; se não couber, o item 7 desce) |
| H3 | Rodada visual no navegador, com login, e os pontos de 2.11 | lista de achados com captura de tela, corrigida item a item, PC e celular |
| H4 | L6 (componentes shadcn sem uso), L11 e L12 conforme decisão | build; bundle medido |
| H5 | Teste de ponta a ponta com dados de mentira, depois limpeza desses dados | roteiro: cliente, entrada de mercadoria, venda à vista, venda no fiado com entrada, receber parcial, adiar, cobrar, cancelar venda, conta pessoal, nota. Todos os números da página inicial batem |

---

## Pontos que dependem do dono

1. **Painel admin (L12)**: o Vora vai ter mais de uma revendedora com alguém administrando? Se não, o painel sai (ele já está quebrado). Default: fica fora do menu, sem mexer.
2. **Capacitor (L11)**: existe plano de aplicativo iOS do Vora? A configuração atual é do Lever. Default: não mexer.
3. **Parcelas**: de 30 em 30 dias corridos (como está) ou no mesmo dia de cada mês? Default: mesmo dia do mês.
4. **Arquivar cliente que ainda deve**: permitir com aviso ou bloquear? Default: permitir com aviso; as parcelas continuam em Cobranças.

5. **Cadastro aberto**: com a M2 toda conta nova nasce com perfil ativo de revendedora. Se o cadastro público estiver ligado no Supabase, qualquer pessoa cria conta e usa o sistema (vazia, sem ver nada das outras). Default: desligar o cadastro público no painel do Supabase e criar contas à mão.
6. **Ninguém é admin no banco**: `vora_profiles` estava vazia; as contas existentes viram revendedoras. Catálogo comum e planos só são editáveis por admin. Default: fica assim até a decisão do item 1.

Pontos que o banco fechou (seção 0.5): cancelamento com dinheiro recebido, despesa na entrada em lote, `sale_date` com hora, adiamento em dias.
