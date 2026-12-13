-- =====================================================================================
-- VORA - Amarracoes do modelo de dados e funcoes novas
-- Roda DEPOIS de 20261213010000_seguranca_rls.sql (precisa de vora_clients.user_id).
-- Idempotente: pode rodar mais de uma vez sem efeito colateral.
--
-- O QUE FAZ
--   1. Clientes: arquivar (archived_at), telefone normalizado unico por dono, FK sem cascade.
--   2. Produtos: catalogo (master_*) passa a ter dono; estoque ganha minimo, validade como
--      data e arquivamento; toda mudanca de quantidade passa por movimentacao (baixa unica).
--   3. Vendas: notas, entrada (sinal) do fiado, cancelamento, custo gravado no item,
--      inventory_id no item, sale_id no lancamento financeiro.
--   4. Fiado: client_id na parcela, recebimento parcial (tabela propria) que vira receita,
--      adiamento com data original preservada e historico; "atrasado" deixa de ser status
--      gravado e passa a ser calculado pela data vigente.
--   5. Pessoal: bloco de notas/afazeres e contas pessoais (fora do caixa do negocio).
--   6. Leitura: views security_invoker e vora_dashboard_resumo (fuso America/Sao_Paulo).
--
-- DECISAO SOBRE AS TABELAS DE PRODUTO (nada e dropado aqui)
--   FICAM: vora_inventory (estoque, custo e preco por dona) + master_products/master_brands
--          (nome, marca e categoria). Sao as unicas lidas pelo codigo (useInventory,
--          useDashboardData, bulk_add_to_inventory). Nao foram fundidas numa tabela so porque
--          o front inteiro ja navega marca -> produto -> estoque; fundir seria refatoracao sem
--          ganho. O defeito real era o catalogo "global" gravavel por qualquer usuaria: os 15
--          produtos existentes sao todos is_custom. Correcao: master_*.user_id (coluna criada
--          na 20261213010000; NULL = catalogo comum, preenchido = produto particular da dona)
--          passa a esconder o item particular das outras contas.
--   MORTAS (marcadas com COMMENT, dropar em migracao de limpeza depois do deploy do front):
--          vora_products (0 linhas, sem uso), vora_catalog_products e vora_brands (seed antigo,
--          sem uso), catalog_products e brands (0 linhas, so a RPC morta get_top_products lia),
--          vora_payments (0 linhas, sem uso; substituida por vora_receivable_payments),
--          whatsapp_connections (integracao removida). As duas ficam sem policy e sem grant.
--   COLUNAS LEGADAS: vora_inventory.expiration_date (texto MM/AAAA; vale expires_on),
--          vora_clients.status (derivada de archived_at por trigger, so para o front antigo).
--
-- CONTRATO NOVO PARA O FRONT (escrita direta bloqueada por grant; usar as RPCs)
--   vora_criar_venda, vora_cancelar_venda, vora_excluir_venda, vora_receber_parcela,
--   vora_estornar_recebimento, vora_adiar_parcela, vora_entrada_estoque, vora_ajustar_estoque,
--   bulk_add_to_inventory(p_items, p_registrar_despesa), vora_importar_clientes,
--   vora_pagar_conta_pessoal, vora_dashboard_resumo, vora_top_produtos.
--   Removidas: create_sale_with_receivables, delete_sale_atomic, get_top_products,
--   get_top_clients, get_delinquent_clients (todas recebiam p_user_id do cliente).
--   Substitutas dos rankings: vora_top_produtos (mais vendidos) e a view vora_client_balances
--   (melhores clientes = order by total_purchased; inadimplentes = overdue_balance > 0).
--
-- ATENCAO: ESTA MIGRACAO QUEBRA O FRONT ANTIGO. Depois dela, o codigo de hoje nao vende
--   (create_sale_with_receivables some), nao exclui venda, nao mexe em estoque direto, nao marca
--   parcela como paga e nao carrega os rankings do Dashboard. Aplicar junto com o front novo.
--
-- =====================================================================================
-- ROLLBACK MANUAL (rodar nesta ordem; perde os dados das tabelas novas)
-- -------------------------------------------------------------------------------------
--   begin;
--   drop function if exists public.vora_dashboard_resumo(date, date);
--   drop function if exists public.vora_top_produtos(date, date, integer);
--   drop trigger if exists vora_criar_perfil on auth.users;
--   drop function if exists public.vora_criar_perfil();
--   alter table public.vora_profiles drop column if exists default_commission,
--     drop column if exists monthly_goal, drop column if exists charge_message_template;
--   drop view if exists public.vora_cash_daily, public.vora_client_balances,
--     public.vora_inventory_view, public.vora_receivables_view, public.vora_sales_view;
--   drop function if exists public.vora_pagar_conta_pessoal(uuid, date);
--   drop function if exists public.vora_importar_clientes(jsonb);
--   drop function if exists public.vora_excluir_venda(uuid);
--   drop function if exists public.vora_cancelar_venda(uuid, text, boolean);
--   drop function if exists public.vora_adiar_parcela(uuid, integer, text);
--   drop function if exists public.vora_estornar_recebimento(uuid);
--   drop function if exists public.vora_receber_parcela(uuid, numeric, text, date, numeric, text);
--   drop function if exists public.vora_criar_venda(uuid, timestamptz, text, numeric, jsonb, jsonb, numeric, text, numeric, text);
--   drop function if exists public.bulk_add_to_inventory(jsonb, boolean);
--   drop function if exists public.vora_ajustar_estoque(uuid, integer, text);
--   drop function if exists public.vora_entrada_estoque(uuid, integer, numeric, numeric, date, integer, boolean, text, date);
--   drop table if exists public.vora_personal_bills, public.vora_personal_notes,
--     public.vora_receivable_deferrals, public.vora_receivable_payments,
--     public.vora_inventory_movements;
--   -- policies restritivas
--   drop policy if exists vora_fin_so_manual_insert on public.vora_financial_entries;
--   drop policy if exists vora_fin_so_manual_update on public.vora_financial_entries;
--   drop policy if exists vora_fin_so_manual_delete on public.vora_financial_entries;
--   drop policy if exists vora_rec_avulsa_insert on public.vora_receivables;
--   drop policy if exists vora_rec_avulsa_update on public.vora_receivables;
--   drop policy if exists vora_rec_avulsa_delete on public.vora_receivables;
--   drop policy if exists master_products_dono_select on public.master_products;
--   drop policy if exists master_products_dono_insert on public.master_products;
--   drop policy if exists master_brands_dono_select on public.master_brands;
--   drop policy if exists master_brands_dono_insert on public.master_brands;
--   drop policy if exists master_brands_dono_update on public.master_brands;
--   drop policy if exists master_products_dono_update on public.master_products;
--   -- grants de escrita direta de volta para o front antigo
--   grant insert, update, delete on public.vora_inventory, public.vora_sales,
--     public.vora_sale_items, public.vora_receivables to authenticated;
--   -- gatilhos
--   drop trigger if exists vora_clients_sync_status on public.vora_clients;
--   drop trigger if exists vora_receivables_data_original on public.vora_receivables;
--   drop function if exists public.vora_clients_sync_status();
--   drop function if exists public.vora_receivables_data_original();
--   drop function if exists public.vora_bills_dia_recorrencia();   -- depois do drop das tabelas novas
--   -- colunas (a coluna gerada sai antes da funcao que ela usa)
--   drop index if exists public.vora_clients_dono_telefone_key;
--   alter table public.vora_clients drop column if exists phone_normalized, drop column if exists archived_at,
--     drop column if exists birth_date;
--   alter table public.vora_receivables drop constraint if exists vora_receivables_pago_ate_o_devido,
--     drop constraint if exists vora_receivables_status_check,
--     drop column if exists client_id, drop column if exists original_due_date,
--     drop column if exists installment_number;
--   alter table public.vora_receivables add constraint vora_receivables_status_check
--     check (status in ('pending','paid','overdue'));   -- antes: apagar linhas 'cancelled'
--   alter table public.vora_financial_entries drop column if exists sale_id, drop column if exists source,
--     alter column entry_date set default current_date;
--   alter table public.vora_sale_items drop column if exists inventory_id;
--   alter table public.vora_sales drop constraint if exists vora_sales_status_check,
--     drop column if exists notes, drop column if exists status, drop column if exists cancelled_at,
--     drop column if exists cancel_reason, drop column if exists down_payment,
--     drop column if exists down_payment_method;
--   alter table public.vora_inventory drop column if exists min_quantity,
--     drop column if exists expires_on, drop column if exists archived_at;
--   drop index if exists public.master_brands_dono_nome_key;
--   alter table public.master_brands add constraint master_brands_name_key unique (name);
--   -- (master_*.user_id pertence a 20261213010000: nao sai aqui)
--   -- vora_payments e whatsapp_connections: as policies antigas voltam reaplicando a secao 4 e 5.2
--   -- da 20261213010000 e devolvendo "grant select, insert, update, delete ... to authenticated".
--   -- FKs de volta ao cascade antigo
--   alter table public.vora_sales drop constraint vora_sales_client_id_fkey,
--     add constraint vora_sales_client_id_fkey foreign key (client_id) references public.vora_clients(id) on delete cascade;
--   alter table public.vora_receivables drop constraint vora_receivables_sale_id_fkey,
--     add constraint vora_receivables_sale_id_fkey foreign key (sale_id) references public.vora_sales(id) on delete cascade;
--   drop function if exists public.vora_parse_validade(text);
--   drop function if exists public.vora_normalizar_telefone(text);
--   drop function if exists public.vora_hoje();
--   commit;
--   -- As RPCs antigas (create_sale_with_receivables, delete_sale_atomic, get_top_*,
--   -- get_delinquent_clients, bulk_add_to_inventory(jsonb)) voltam reaplicando as migracoes
--   -- 20260228_bi_widgets, 20260301_sales_inventory_cascade, 20260518_delete_sale_atomic e
--   -- 20260519_bulk_inventory, e em seguida a parte de funcoes da 20261213010000.
-- =====================================================================================

begin;

-- -------------------------------------------------------------------------------------
-- 0. Pre-condicoes
-- -------------------------------------------------------------------------------------
do $$
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'vora_clients' and column_name = 'user_id'
  ) then
    raise exception 'vora_clients.user_id nao existe: rode 20261213010000_seguranca_rls.sql antes desta migracao.';
  end if;
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'master_products' and column_name = 'user_id'
  ) then
    raise exception 'master_products.user_id nao existe: rode 20261213010000_seguranca_rls.sql antes desta migracao.';
  end if;
end $$;

-- -------------------------------------------------------------------------------------
-- 1. Funcoes utilitarias
-- -------------------------------------------------------------------------------------

-- "Hoje" no fuso da revendedora. O banco roda em UTC: sem isso, venda feita as 22h cai no dia seguinte.
create or replace function public.vora_hoje()
returns date
language sql
stable
set search_path = ''
as $$
  select (now() at time zone 'America/Sao_Paulo')::date;
$$;

-- Telefone so com digitos, sem o 55 e sem zero a esquerda. Base da unicidade na importacao
-- e do link wa.me (o front monta https://wa.me/55<phone_normalized>).
create or replace function public.vora_normalizar_telefone(p_telefone text)
returns text
language sql
immutable
set search_path = ''
as $$
  select nullif(
    case
      when length(d) in (12, 13) and left(d, 2) = '55' then substr(d, 3)
      else d
    end, '')
  from (select ltrim(regexp_replace(coalesce(p_telefone, ''), '\D', '', 'g'), '0') as d) t;
$$;

-- Converte a validade legada em texto (MM/AAAA, DD/MM/AAAA ou AAAA-MM-DD) para data.
-- MM/AAAA vira o ultimo dia do mes. Texto invalido vira NULL.
create or replace function public.vora_parse_validade(p_texto text)
returns date
language plpgsql
immutable
set search_path = ''
as $$
declare
  v text := btrim(coalesce(p_texto, ''));
  m text[];
begin
  if v = '' then
    return null;
  end if;
  m := regexp_match(v, '^(\d{1,2})/(\d{4})$');
  if m is not null then
    return (make_date(m[2]::int, m[1]::int, 1) + interval '1 month' - interval '1 day')::date;
  end if;
  m := regexp_match(v, '^(\d{1,2})/(\d{1,2})/(\d{4})$');
  if m is not null then
    return make_date(m[3]::int, m[2]::int, m[1]::int);
  end if;
  if v ~ '^\d{4}-\d{2}-\d{2}$' then
    return v::date;
  end if;
  return null;
exception when others then
  return null;
end;
$$;

revoke all on function public.vora_hoje() from public, anon;
revoke all on function public.vora_normalizar_telefone(text) from public, anon;
revoke all on function public.vora_parse_validade(text) from public, anon;
grant execute on function public.vora_hoje() to authenticated;
grant execute on function public.vora_normalizar_telefone(text) to authenticated;
grant execute on function public.vora_parse_validade(text) to authenticated;

-- -------------------------------------------------------------------------------------
-- 2. Clientes: arquivar, telefone normalizado, FK sem cascade destrutivo
-- -------------------------------------------------------------------------------------
alter table public.vora_clients add column if not exists archived_at timestamptz;
alter table public.vora_clients add column if not exists birth_date date;

update public.vora_clients
   set archived_at = coalesce(updated_at, now())
 where status = 'archived' and archived_at is null;

alter table public.vora_clients
  add column if not exists phone_normalized text
  generated always as (public.vora_normalizar_telefone(phone)) stored;

do $$
begin
  if exists (
    select 1 from public.vora_clients
    where phone_normalized is not null
    group by user_id, phone_normalized having count(*) > 1
  ) then
    raise exception 'Ha clientes duplicados pelo mesmo telefone na mesma conta. Unifique antes de aplicar a migracao.';
  end if;
end $$;

create unique index if not exists vora_clients_dono_telefone_key
  on public.vora_clients (user_id, phone_normalized)
  where phone_normalized is not null;

-- status continua existindo so para o front antigo; a verdade e archived_at.
create or replace function public.vora_clients_sync_status()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.status := case when new.archived_at is null then 'active' else 'archived' end;
  return new;
end;
$$;
revoke all on function public.vora_clients_sync_status() from public, anon, authenticated;

drop trigger if exists vora_clients_sync_status on public.vora_clients;
create trigger vora_clients_sync_status
  before insert or update on public.vora_clients
  for each row execute function public.vora_clients_sync_status();

comment on column public.vora_clients.status is 'LEGADO: derivada de archived_at por trigger. Remover quando o front parar de ler.';
comment on column public.vora_clients.archived_at is 'Cliente arquivado (some das listas, historico preservado). NULL = ativo.';

-- Apagar cliente nao pode mais levar junto vendas e fiado: com historico, so arquiva.
alter table public.vora_sales drop constraint if exists vora_sales_client_id_fkey;
alter table public.vora_sales
  add constraint vora_sales_client_id_fkey
  foreign key (client_id) references public.vora_clients(id) on delete no action;

-- -------------------------------------------------------------------------------------
-- 3. Catalogo com dono e estoque (minimo, validade, arquivamento)
-- -------------------------------------------------------------------------------------
-- master_*.user_id (com default auth.uid(), FK e backfill dos itens particulares) ja foi criada
-- pela migracao de seguranca. Aqui entram a unicidade por dona e o isolamento de leitura.

-- Nome de marca unico por dona (antes era global: a marca de uma bloqueava a de outra).
alter table public.master_brands drop constraint if exists master_brands_name_key;
create unique index if not exists master_brands_dono_nome_key
  on public.master_brands (coalesce(user_id, '00000000-0000-0000-0000-000000000000'::uuid), name);
create index if not exists master_products_brand_idx on public.master_products (brand_id);

-- Restritivas: somam (AND) com as policies permissivas da migracao de seguranca.
drop policy if exists master_brands_dono_select on public.master_brands;
create policy master_brands_dono_select on public.master_brands
  as restrictive for select to authenticated
  using (user_id is null or user_id = (select auth.uid()));
-- Item do catalogo comum (user_id NULL) so nasce pela mao de admin.
drop policy if exists master_brands_dono_insert on public.master_brands;
create policy master_brands_dono_insert on public.master_brands
  as restrictive for insert to authenticated
  with check (user_id = (select auth.uid()) or (user_id is null and (select public.vora_is_admin())));
-- A dona corrige o nome da propria marca (a migracao de seguranca so liberava admin).
drop policy if exists master_brands_dono_update on public.master_brands;
create policy master_brands_dono_update on public.master_brands
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists master_products_dono_select on public.master_products;
create policy master_products_dono_select on public.master_products
  as restrictive for select to authenticated
  using (user_id is null or user_id = (select auth.uid()));
drop policy if exists master_products_dono_insert on public.master_products;
create policy master_products_dono_insert on public.master_products
  as restrictive for insert to authenticated
  with check (user_id = (select auth.uid()) or (user_id is null and (select public.vora_is_admin())));
drop policy if exists master_products_dono_update on public.master_products;
create policy master_products_dono_update on public.master_products
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

alter table public.vora_inventory
  add column if not exists min_quantity integer not null default 0,
  add column if not exists expires_on date,
  add column if not exists archived_at timestamptz;

alter table public.vora_inventory drop constraint if exists vora_inventory_min_quantity_check;
alter table public.vora_inventory add constraint vora_inventory_min_quantity_check check (min_quantity >= 0);

update public.vora_inventory
   set expires_on = public.vora_parse_validade(expiration_date)
 where expires_on is null and expiration_date is not null;

comment on column public.vora_inventory.expiration_date is 'LEGADO (texto MM/AAAA). Vale expires_on. Remover na migracao de limpeza.';
comment on column public.vora_inventory.expires_on is 'Validade do lote atual como data.';
comment on column public.vora_inventory.min_quantity is 'Estoque minimo: abaixo ou igual a isso, aparece como estoque baixo. 0 = sem aviso.';
comment on column public.vora_inventory.quantity is 'Saldo. So muda pelas RPCs de estoque e venda, sempre com linha em vora_inventory_movements.';

alter table public.vora_inventory drop constraint if exists vora_inventory_master_product_id_fkey;
alter table public.vora_inventory
  add constraint vora_inventory_master_product_id_fkey
  foreign key (master_product_id) references public.master_products(id) on delete no action;

-- -------------------------------------------------------------------------------------
-- 4. Vendas, itens e lancamentos financeiros
-- -------------------------------------------------------------------------------------
alter table public.vora_sales
  add column if not exists notes text,
  add column if not exists status text not null default 'active',
  add column if not exists cancelled_at timestamptz,
  add column if not exists cancel_reason text,
  add column if not exists down_payment numeric not null default 0,
  add column if not exists down_payment_method text;

alter table public.vora_sales drop constraint if exists vora_sales_status_check;
alter table public.vora_sales add constraint vora_sales_status_check
  check (status in ('active', 'cancelled'));
alter table public.vora_sales drop constraint if exists vora_sales_down_payment_check;
alter table public.vora_sales add constraint vora_sales_down_payment_check check (down_payment >= 0);

comment on column public.vora_sales.down_payment is 'Entrada (sinal) paga no ato de uma venda fiada. Ja esta no caixa como entrada_fiado.';
comment on column public.vora_sales.status is 'active ou cancelled. Venda cancelada fica no historico e sai de todos os totais.';

alter table public.vora_sale_items
  add column if not exists inventory_id uuid,
  add column if not exists user_id uuid references auth.users(id) on delete cascade;

update public.vora_sale_items si
   set user_id = s.user_id
  from public.vora_sales s
 where s.id = si.sale_id and si.user_id is null;

-- product_id do item antigo guardava o master_product_id: liga ao estoque da mesma dona.
update public.vora_sale_items si
   set inventory_id = i.id
  from public.vora_sales s, public.vora_inventory i
 where s.id = si.sale_id and i.user_id = s.user_id and i.master_product_id = si.product_id
   and si.inventory_id is null and si.product_id is not null;

alter table public.vora_sale_items drop constraint if exists vora_sale_items_inventory_id_fkey;
alter table public.vora_sale_items
  add constraint vora_sale_items_inventory_id_fkey
  foreign key (inventory_id) references public.vora_inventory(id) on delete no action;

comment on column public.vora_sale_items.cost_price is 'Custo unitario no momento da venda (copiado do estoque). Base do lucro por venda.';
comment on column public.vora_sale_items.inventory_id is 'Item de estoque baixado. NULL = item avulso/encomenda, sem baixa.';

create index if not exists vora_sale_items_sale_idx on public.vora_sale_items (sale_id);
create index if not exists vora_sale_items_inventory_idx on public.vora_sale_items (inventory_id);
create index if not exists vora_sales_dono_data_idx on public.vora_sales (user_id, sale_date);
create index if not exists vora_sales_client_idx on public.vora_sales (client_id);

alter table public.vora_financial_entries
  add column if not exists sale_id uuid,
  add column if not exists source text not null default 'manual';

alter table public.vora_financial_entries alter column entry_date set default public.vora_hoje();

alter table public.vora_financial_entries drop constraint if exists vora_financial_entries_sale_id_fkey;
alter table public.vora_financial_entries
  add constraint vora_financial_entries_sale_id_fkey
  foreign key (sale_id) references public.vora_sales(id) on delete no action;

alter table public.vora_financial_entries drop constraint if exists vora_financial_entries_source_check;
alter table public.vora_financial_entries add constraint vora_financial_entries_source_check
  check (source in ('manual', 'venda', 'entrada_fiado', 'recebimento', 'reposicao', 'estorno'));

-- Lancamentos automaticos antigos so tinham o numero da venda na descricao.
update public.vora_financial_entries e
   set sale_id = s.id, source = 'venda'
  from public.vora_sales s
 where e.sale_id is null and e.source = 'manual' and e.user_id = s.user_id
   and e.category = 'venda_produto'
   and e.description like 'Venda #' || s.display_id::text || ' - %';

comment on column public.vora_financial_entries.source is 'Origem: manual (digitado) ou gerado por venda, entrada_fiado, recebimento, reposicao, estorno. So o manual e editavel pelo front.';

create index if not exists vora_fin_dono_data_idx on public.vora_financial_entries (user_id, entry_date);
create index if not exists vora_fin_sale_idx on public.vora_financial_entries (sale_id);

drop policy if exists vora_fin_so_manual_insert on public.vora_financial_entries;
create policy vora_fin_so_manual_insert on public.vora_financial_entries
  as restrictive for insert to authenticated
  with check (source = 'manual' and sale_id is null);
drop policy if exists vora_fin_so_manual_update on public.vora_financial_entries;
create policy vora_fin_so_manual_update on public.vora_financial_entries
  as restrictive for update to authenticated
  using (source = 'manual') with check (source = 'manual' and sale_id is null);
drop policy if exists vora_fin_so_manual_delete on public.vora_financial_entries;
create policy vora_fin_so_manual_delete on public.vora_financial_entries
  as restrictive for delete to authenticated
  using (source = 'manual');

-- -------------------------------------------------------------------------------------
-- 5. Fiado: cliente por id, data original, status sem "overdue"
-- -------------------------------------------------------------------------------------
alter table public.vora_receivables
  add column if not exists client_id uuid,
  add column if not exists original_due_date date,
  add column if not exists installment_number integer;

alter table public.vora_receivables drop constraint if exists vora_receivables_client_id_fkey;
alter table public.vora_receivables
  add constraint vora_receivables_client_id_fkey
  foreign key (client_id) references public.vora_clients(id) on delete no action;

alter table public.vora_receivables drop constraint if exists vora_receivables_sale_id_fkey;
alter table public.vora_receivables
  add constraint vora_receivables_sale_id_fkey
  foreign key (sale_id) references public.vora_sales(id) on delete no action;

-- Parcela de venda herda o cliente da venda; divida avulsa casa pelo nome quando ha um unico cliente com aquele nome.
update public.vora_receivables r
   set client_id = s.client_id
  from public.vora_sales s
 where s.id = r.sale_id and r.client_id is null and s.client_id is not null;

update public.vora_receivables r
   set client_id = c.id
  from (select user_id, lower(btrim(name)) as nome, min(id::text)::uuid as id
          from public.vora_clients group by user_id, lower(btrim(name)) having count(*) = 1) c
 where r.client_id is null and r.user_id = c.user_id and lower(btrim(r.client_name)) = c.nome;

update public.vora_receivables set original_due_date = due_date where original_due_date is null;
alter table public.vora_receivables alter column original_due_date set not null;

update public.vora_receivables set amount_paid = 0 where amount_paid is null;
alter table public.vora_receivables alter column amount_paid set not null;

-- "Atrasado" nao e mais gravado: e pending com due_date < hoje (ver vora_receivables_view).
alter table public.vora_receivables drop constraint if exists vora_receivables_status_check;
update public.vora_receivables set status = 'pending' where status = 'overdue';
alter table public.vora_receivables add constraint vora_receivables_status_check
  check (status in ('pending', 'paid', 'cancelled'));

alter table public.vora_receivables drop constraint if exists vora_receivables_pago_ate_o_devido;
alter table public.vora_receivables add constraint vora_receivables_pago_ate_o_devido
  check (amount_paid >= 0 and amount_paid <= amount_due);

comment on column public.vora_receivables.due_date is 'Vencimento VIGENTE (muda quando a cobranca e adiada). E a data usada para dizer se esta atrasado.';
comment on column public.vora_receivables.original_due_date is 'Vencimento combinado na origem. Nunca muda.';
comment on column public.vora_receivables.installment_number is 'Numero da parcela dentro da venda (1, 2, 3...), por ordem de vencimento. NULL = divida avulsa.';
comment on column public.vora_receivables.client_name is 'Nome do cliente no momento do lancamento (retrato). O vinculo real e client_id.';

create or replace function public.vora_receivables_data_original()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.original_due_date := coalesce(new.original_due_date, new.due_date);
  return new;
end;
$$;
revoke all on function public.vora_receivables_data_original() from public, anon, authenticated;

drop trigger if exists vora_receivables_data_original on public.vora_receivables;
create trigger vora_receivables_data_original
  before insert on public.vora_receivables
  for each row execute function public.vora_receivables_data_original();

create index if not exists vora_receivables_dono_status_venc_idx on public.vora_receivables (user_id, status, due_date);
create index if not exists vora_receivables_client_idx on public.vora_receivables (client_id);
create index if not exists vora_receivables_sale_idx on public.vora_receivables (sale_id);

-- Divida avulsa (importacao de fiado antigo) continua entrando direto pelo front, mas so
-- para cliente da propria dona, sem venda, e so pode ser apagada se nada foi recebido.
drop policy if exists vora_rec_avulsa_insert on public.vora_receivables;
create policy vora_rec_avulsa_insert on public.vora_receivables
  as restrictive for insert to authenticated
  with check (
    sale_id is null
    and (client_id is null or exists (
      select 1 from public.vora_clients c where c.id = vora_receivables.client_id and c.user_id = (select auth.uid())))
  );
drop policy if exists vora_rec_avulsa_update on public.vora_receivables;
create policy vora_rec_avulsa_update on public.vora_receivables
  as restrictive for update to authenticated
  using (true)
  with check (
    client_id is null or exists (
      select 1 from public.vora_clients c where c.id = vora_receivables.client_id and c.user_id = (select auth.uid()))
  );
drop policy if exists vora_rec_avulsa_delete on public.vora_receivables;
create policy vora_rec_avulsa_delete on public.vora_receivables
  as restrictive for delete to authenticated
  using (sale_id is null and amount_paid = 0);

-- -------------------------------------------------------------------------------------
-- 6. Tabelas novas (todas com RLS por dono e sem grant para anon)
-- -------------------------------------------------------------------------------------

-- 6.1 Movimentacoes de estoque: unica trilha de mudanca de quantidade.
create table if not exists public.vora_inventory_movements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  inventory_id uuid not null references public.vora_inventory(id) on delete no action,
  kind text not null check (kind in ('entrada', 'saida_venda', 'estorno_venda', 'ajuste')),
  quantity_delta integer not null check (quantity_delta <> 0),
  unit_cost numeric not null default 0 check (unit_cost >= 0),
  sale_id uuid references public.vora_sales(id) on delete no action,
  financial_entry_id uuid references public.vora_financial_entries(id) on delete set null,
  reason text,
  created_at timestamptz not null default now()
);
comment on table public.vora_inventory_movements is 'Historico de estoque. entrada = reposicao (pode gerar despesa), saida_venda, estorno_venda, ajuste (perda, contagem, uso proprio). Escrita so pelas RPCs.';
create index if not exists vora_inv_mov_item_idx on public.vora_inventory_movements (inventory_id, created_at desc);
create index if not exists vora_inv_mov_dono_idx on public.vora_inventory_movements (user_id, created_at desc);
create index if not exists vora_inv_mov_sale_idx on public.vora_inventory_movements (sale_id);

-- Saldo que ja existia vira movimento inicial, para o historico fechar com a quantidade.
insert into public.vora_inventory_movements (user_id, inventory_id, kind, quantity_delta, unit_cost, reason)
select i.user_id, i.id, 'ajuste', i.quantity, i.cost_price, 'Saldo inicial'
  from public.vora_inventory i
 where i.quantity > 0
   and not exists (select 1 from public.vora_inventory_movements m where m.inventory_id = i.id);

-- 6.2 Recebimentos de parcela (pagamento parcial). Cada linha tem a sua receita no caixa.
create table if not exists public.vora_receivable_payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  receivable_id uuid not null references public.vora_receivables(id) on delete no action,
  financial_entry_id uuid not null references public.vora_financial_entries(id) on delete no action,
  amount numeric not null check (amount > 0),
  payment_method text not null,
  paid_on date not null,
  note text,
  created_at timestamptz not null default now()
);
comment on table public.vora_receivable_payments is 'Cada recebimento (total ou parcial) de uma parcela de fiado. Escrita so por vora_receber_parcela / vora_estornar_recebimento.';
create index if not exists vora_rec_pay_parcela_idx on public.vora_receivable_payments (receivable_id);
create index if not exists vora_rec_pay_dono_idx on public.vora_receivable_payments (user_id, paid_on);
create unique index if not exists vora_rec_pay_lancamento_key on public.vora_receivable_payments (financial_entry_id);

-- 6.3 Adiamentos de cobranca: o combinado fica guardado.
create table if not exists public.vora_receivable_deferrals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  receivable_id uuid not null references public.vora_receivables(id) on delete cascade,
  previous_due_date date not null,
  new_due_date date not null,
  days integer not null check (days between 1 and 365),
  reason text not null check (length(btrim(reason)) >= 3),
  created_at timestamptz not null default now(),
  check (new_due_date > previous_due_date)
);
comment on table public.vora_receivable_deferrals is 'Historico de adiamentos de uma parcela (de que data para que data, e por que). Escrita so por vora_adiar_parcela.';
create index if not exists vora_rec_def_parcela_idx on public.vora_receivable_deferrals (receivable_id, created_at desc);

-- 6.4 Bloco de notas e afazeres da revendedora.
create table if not exists public.vora_personal_notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  kind text not null default 'nota' check (kind in ('nota', 'afazer')),
  content text not null check (length(btrim(content)) between 1 and 5000),
  due_on date,
  done_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.vora_personal_notes is 'Bloco de notas pessoal: anotacao livre (nota) ou afazer. done_at preenchido = feito.';
create index if not exists vora_notes_dono_idx on public.vora_personal_notes (user_id, done_at, created_at desc);

-- 6.5 Contas pessoais. NAO entram em vora_financial_entries: nao mexem no lucro do negocio.
create table if not exists public.vora_personal_bills (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  series_id uuid not null default gen_random_uuid(),
  description text not null check (length(btrim(description)) between 1 and 200),
  category text not null default 'outros' check (category in (
    'moradia', 'luz', 'agua', 'internet_celular', 'cartao', 'boleto', 'transporte',
    'saude', 'educacao', 'mercado', 'outros')),
  amount numeric not null check (amount > 0),
  due_date date not null,
  paid_at date,
  recurrence text not null default 'nenhuma' check (recurrence in ('nenhuma', 'mensal')),
  recurrence_day smallint check (recurrence_day between 1 and 31),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (recurrence = 'nenhuma' or recurrence_day is not null)
);
comment on table public.vora_personal_bills is 'Contas pessoais da revendedora (luz, boleto, cartao). Separadas do caixa do negocio. Conta mensal: ao pagar, vora_pagar_conta_pessoal cria a do mes seguinte na mesma series_id.';
comment on column public.vora_personal_bills.recurrence_day is 'Dia do vencimento da conta mensal. Guardado para dia 31 nao virar 28 para sempre depois de fevereiro.';
create index if not exists vora_bills_dono_venc_idx on public.vora_personal_bills (user_id, paid_at, due_date);
create unique index if not exists vora_bills_serie_venc_key on public.vora_personal_bills (series_id, due_date);

-- Conta mensal sem dia informado assume o dia do proprio vencimento.
create or replace function public.vora_bills_dia_recorrencia()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.recurrence = 'mensal' and new.recurrence_day is null then
    new.recurrence_day := extract(day from new.due_date)::smallint;
  end if;
  return new;
end;
$$;
revoke all on function public.vora_bills_dia_recorrencia() from public, anon, authenticated;

drop trigger if exists vora_personal_bills_dia_recorrencia on public.vora_personal_bills;
create trigger vora_personal_bills_dia_recorrencia
  before insert or update on public.vora_personal_bills
  for each row execute function public.vora_bills_dia_recorrencia();

drop trigger if exists vora_personal_notes_updated_at on public.vora_personal_notes;
create trigger vora_personal_notes_updated_at
  before update on public.vora_personal_notes
  for each row execute function public.update_updated_at_column();
drop trigger if exists vora_personal_bills_updated_at on public.vora_personal_bills;
create trigger vora_personal_bills_updated_at
  before update on public.vora_personal_bills
  for each row execute function public.update_updated_at_column();

-- 6.6 Perfil da revendedora: configuracoes que hoje vivem no localStorage e criacao automatica.
--     vora_profiles estava vazia e nada criava a linha: sem ela nao ha onde gravar configuracao.
alter table public.vora_profiles
  add column if not exists default_commission numeric check (default_commission between 0 and 100),
  add column if not exists monthly_goal numeric check (monthly_goal >= 0),
  add column if not exists charge_message_template text check (length(charge_message_template) <= 1000);

comment on column public.vora_profiles.default_commission is 'Comissao padrao (%) sugerida ao cadastrar produto.';
comment on column public.vora_profiles.monthly_goal is 'Meta de vendas do mes, em reais.';
comment on column public.vora_profiles.charge_message_template is 'Texto base do botao "Cobrar no WhatsApp". NULL = usa o padrao do front.';

-- Toda conta nova nasce com perfil de revendedora. Papel, plano e situacao continuam
-- protegidos pelo gatilho vora_profiles_protege_papel da migracao de seguranca.
create or replace function public.vora_criar_perfil()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.vora_profiles (user_id, role, is_active)
  values (new.id, 'seller', true)
  on conflict (user_id) do nothing;
  return new;
end;
$$;
revoke all on function public.vora_criar_perfil() from public, anon, authenticated;

drop trigger if exists vora_criar_perfil on auth.users;
create trigger vora_criar_perfil
  after insert on auth.users
  for each row execute function public.vora_criar_perfil();

insert into public.vora_profiles (user_id, role, is_active)
select u.id, 'seller', true from auth.users u
on conflict (user_id) do nothing;

-- 6.7 RLS e grants das tabelas novas
alter table public.vora_inventory_movements  enable row level security;
alter table public.vora_receivable_payments  enable row level security;
alter table public.vora_receivable_deferrals enable row level security;
alter table public.vora_personal_notes       enable row level security;
alter table public.vora_personal_bills       enable row level security;

revoke all on public.vora_inventory_movements, public.vora_receivable_payments,
  public.vora_receivable_deferrals, public.vora_personal_notes, public.vora_personal_bills
  from public, anon, authenticated;

-- Trilhas geradas por RPC: a dona so le.
grant select on public.vora_inventory_movements, public.vora_receivable_payments,
  public.vora_receivable_deferrals to authenticated;
grant select, insert, update, delete on public.vora_personal_notes, public.vora_personal_bills to authenticated;

drop policy if exists vora_inv_mov_select_dono on public.vora_inventory_movements;
create policy vora_inv_mov_select_dono on public.vora_inventory_movements
  for select to authenticated using (user_id = (select auth.uid()));

drop policy if exists vora_rec_pay_select_dono on public.vora_receivable_payments;
create policy vora_rec_pay_select_dono on public.vora_receivable_payments
  for select to authenticated using (user_id = (select auth.uid()));

drop policy if exists vora_rec_def_select_dono on public.vora_receivable_deferrals;
create policy vora_rec_def_select_dono on public.vora_receivable_deferrals
  for select to authenticated using (user_id = (select auth.uid()));

drop policy if exists vora_notes_select_dono on public.vora_personal_notes;
create policy vora_notes_select_dono on public.vora_personal_notes
  for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists vora_notes_insert_dono on public.vora_personal_notes;
create policy vora_notes_insert_dono on public.vora_personal_notes
  for insert to authenticated with check (user_id = (select auth.uid()));
drop policy if exists vora_notes_update_dono on public.vora_personal_notes;
create policy vora_notes_update_dono on public.vora_personal_notes
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists vora_notes_delete_dono on public.vora_personal_notes;
create policy vora_notes_delete_dono on public.vora_personal_notes
  for delete to authenticated using (user_id = (select auth.uid()));

drop policy if exists vora_bills_select_dono on public.vora_personal_bills;
create policy vora_bills_select_dono on public.vora_personal_bills
  for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists vora_bills_insert_dono on public.vora_personal_bills;
create policy vora_bills_insert_dono on public.vora_personal_bills
  for insert to authenticated with check (user_id = (select auth.uid()));
drop policy if exists vora_bills_update_dono on public.vora_personal_bills;
create policy vora_bills_update_dono on public.vora_personal_bills
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists vora_bills_delete_dono on public.vora_personal_bills;
create policy vora_bills_delete_dono on public.vora_personal_bills
  for delete to authenticated using (user_id = (select auth.uid()));

-- -------------------------------------------------------------------------------------
-- 7. Escrita direta bloqueada onde a regra e critica (o front usa as RPCs)
-- -------------------------------------------------------------------------------------
-- Estoque: quantidade so muda por RPC; item nao e apagado, e arquivado.
revoke insert, update, delete on public.vora_inventory from authenticated;
grant update (cost_price, sale_price, min_quantity, expires_on, archived_at, updated_at)
  on public.vora_inventory to authenticated;

-- Venda e itens: so por RPC. Direto, apenas a anotacao da venda e o "precisa encomendar".
revoke insert, update, delete on public.vora_sales from authenticated;
grant update (notes) on public.vora_sales to authenticated;
revoke insert, update, delete on public.vora_sale_items from authenticated;
grant update (needs_ordering) on public.vora_sale_items to authenticated;

-- Fiado: valor pago, status e vencimento so por RPC. Divida avulsa entra com status e pago no default.
revoke insert, update, delete on public.vora_receivables from authenticated;
grant insert (user_id, client_id, client_name, products, amount_due, due_date, notes)
  on public.vora_receivables to authenticated;
grant update (client_id, client_name, products, notes, updated_at) on public.vora_receivables to authenticated;
grant delete on public.vora_receivables to authenticated;

-- Tabelas sem uso no front novo: sem policy e sem grant (mesmo tratamento do legado na migracao
-- de seguranca). vora_payments foi substituida por vora_receivable_payments; whatsapp_connections
-- e da integracao removida. O drop fica para a migracao de limpeza.
do $$
declare
  t text;
  r record;
begin
  foreach t in array array['vora_payments', 'whatsapp_connections'] loop
    if to_regclass('public.' || t) is null then
      continue;
    end if;
    execute format('alter table public.%I enable row level security', t);
    for r in select policyname from pg_policies where schemaname = 'public' and tablename = t loop
      execute format('drop policy %I on public.%I', r.policyname, t);
    end loop;
    execute format('revoke all on table public.%I from public, anon, authenticated', t);
  end loop;
end $$;

-- -------------------------------------------------------------------------------------
-- 8. RPCs antigas saem (todas recebiam p_user_id do cliente); as novas entram abaixo
-- -------------------------------------------------------------------------------------
do $$
declare
  f record;
begin
  for f in
    select p.oid::regprocedure as assinatura
      from pg_proc p
     where p.pronamespace = 'public'::regnamespace
       and (p.proname in ('create_sale_with_receivables', 'delete_sale_atomic',
                          'get_top_clients', 'get_top_products', 'get_delinquent_clients')
            or (p.proname = 'bulk_add_to_inventory' and p.pronargs = 1))
  loop
    execute 'drop function ' || f.assinatura;
  end loop;
end $$;

-- 8.1 Entrada de estoque (reposicao). Custo medio ponderado; opcionalmente vira despesa.
create or replace function public.vora_entrada_estoque(
  p_master_product_id uuid,
  p_quantity integer,
  p_unit_cost numeric,
  p_sale_price numeric,
  p_expires_on date default null,
  p_min_quantity integer default null,
  p_registrar_despesa boolean default true,
  p_payment_method text default null,
  p_entry_date date default null
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_nome text;
  v_inventory_id uuid;
  v_entry_id uuid;
  v_total numeric;
begin
  if v_uid is null then
    raise exception 'Sessão expirada. Entre de novo.' using errcode = '28000';
  end if;
  if p_quantity is null or p_quantity <= 0 then
    raise exception 'Quantidade de entrada deve ser maior que zero.';
  end if;
  if p_unit_cost is null or p_unit_cost < 0 then
    raise exception 'Custo inválido.';
  end if;
  if p_sale_price is null or p_sale_price <= 0 then
    raise exception 'Preço de venda deve ser maior que zero.';
  end if;
  if p_min_quantity is not null and p_min_quantity < 0 then
    raise exception 'Estoque mínimo inválido.';
  end if;

  select mp.name into v_nome
    from public.master_products mp
   where mp.id = p_master_product_id and (mp.user_id is null or mp.user_id = v_uid);
  if v_nome is null then
    raise exception 'Produto não encontrado.';
  end if;

  insert into public.vora_inventory as i
    (user_id, master_product_id, quantity, cost_price, sale_price, expires_on, min_quantity)
  values
    (v_uid, p_master_product_id, p_quantity, round(p_unit_cost, 2), p_sale_price, p_expires_on, coalesce(p_min_quantity, 0))
  on conflict (user_id, master_product_id) do update set
    cost_price = round((i.quantity * i.cost_price + excluded.quantity * excluded.cost_price)
                       / (i.quantity + excluded.quantity), 2),
    quantity = i.quantity + excluded.quantity,
    sale_price = excluded.sale_price,
    expires_on = coalesce(excluded.expires_on, i.expires_on),
    min_quantity = coalesce(p_min_quantity, i.min_quantity),
    archived_at = null,
    updated_at = now()
  returning i.id into v_inventory_id;

  v_total := round(p_quantity * p_unit_cost, 2);
  if p_registrar_despesa and v_total > 0 then
    insert into public.vora_financial_entries
      (user_id, type, category, description, amount, net_amount, payment_method, entry_date, source)
    values
      (v_uid, 'expense', 'compra_produtos', 'Reposição: ' || v_nome || ' (' || p_quantity || ' un.)',
       v_total, v_total, p_payment_method, coalesce(p_entry_date, public.vora_hoje()), 'reposicao')
    returning id into v_entry_id;
  end if;

  insert into public.vora_inventory_movements
    (user_id, inventory_id, kind, quantity_delta, unit_cost, financial_entry_id, reason)
  values
    (v_uid, v_inventory_id, 'entrada', p_quantity, round(p_unit_cost, 2), v_entry_id, 'Reposição');

  return v_inventory_id;
end;
$$;

-- 8.2 Ajuste de estoque (contagem, perda, vencido, uso proprio). Nao mexe no caixa.
create or replace function public.vora_ajustar_estoque(
  p_inventory_id uuid,
  p_new_quantity integer,
  p_reason text
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_atual integer;
  v_custo numeric;
begin
  if v_uid is null then
    raise exception 'Sessão expirada. Entre de novo.' using errcode = '28000';
  end if;
  if p_new_quantity is null or p_new_quantity < 0 then
    raise exception 'Quantidade inválida.';
  end if;
  if length(btrim(coalesce(p_reason, ''))) < 3 then
    raise exception 'Informe o motivo do ajuste.';
  end if;

  select quantity, cost_price into v_atual, v_custo
    from public.vora_inventory
   where id = p_inventory_id and user_id = v_uid
     for update;
  if not found then
    raise exception 'Item de estoque não encontrado.';
  end if;
  if v_atual = p_new_quantity then
    return;
  end if;

  update public.vora_inventory set quantity = p_new_quantity, updated_at = now() where id = p_inventory_id;
  insert into public.vora_inventory_movements (user_id, inventory_id, kind, quantity_delta, unit_cost, reason)
  values (v_uid, p_inventory_id, 'ajuste', p_new_quantity - v_atual, v_custo, btrim(p_reason));
end;
$$;

-- 8.3 Entrada em lote (planilha). Marca e produto novos nascem particulares da dona.
create or replace function public.bulk_add_to_inventory(
  p_items jsonb,
  p_registrar_despesa boolean default false
)
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_item jsonb;
  v_brand_id uuid;
  v_product_id uuid;
  v_brand_name text;
  v_product_name text;
  v_count integer := 0;
begin
  if v_uid is null then
    raise exception 'Sessão expirada. Entre de novo.' using errcode = '28000';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Lista de itens vazia.';
  end if;
  if jsonb_array_length(p_items) > 500 then
    raise exception 'Importe no máximo 500 itens por vez.';
  end if;

  for v_item in select e.value from jsonb_array_elements(p_items) e loop
    v_product_id := nullif(v_item->>'master_product_id', '')::uuid;

    if v_product_id is null then
      v_brand_id := nullif(v_item->>'brand_id', '')::uuid;
      if v_brand_id is not null then
        perform 1 from public.master_brands b
         where b.id = v_brand_id and (b.user_id is null or b.user_id = v_uid);
        if not found then
          raise exception 'Marca não encontrada na linha %.', v_count + 1;
        end if;
      else
        v_brand_name := btrim(coalesce(v_item->>'brand_name', ''));
        if v_brand_name = '' then
          raise exception 'Marca obrigatória na linha %.', v_count + 1;
        end if;
        select b.id into v_brand_id
          from public.master_brands b
         where lower(b.name) = lower(v_brand_name) and (b.user_id is null or b.user_id = v_uid)
         order by b.user_id nulls last
         limit 1;
        if v_brand_id is null then
          insert into public.master_brands (name, is_custom, user_id)
          values (v_brand_name, true, v_uid)
          returning id into v_brand_id;
        end if;
      end if;

      v_product_name := btrim(coalesce(v_item->>'product_name', ''));
      if v_product_name = '' then
        raise exception 'Nome do produto obrigatório na linha %.', v_count + 1;
      end if;
      select p.id into v_product_id
        from public.master_products p
       where p.brand_id = v_brand_id and lower(p.name) = lower(v_product_name)
         and (p.user_id is null or p.user_id = v_uid)
       order by p.user_id nulls last
       limit 1;
      if v_product_id is null then
        insert into public.master_products (brand_id, name, category, suggested_price, is_custom, user_id)
        values (v_brand_id, v_product_name, nullif(btrim(coalesce(v_item->>'category', '')), ''),
                nullif(v_item->>'sale_price', '')::numeric, true, v_uid)
        returning id into v_product_id;
      end if;
    end if;

    perform public.vora_entrada_estoque(
      v_product_id,
      nullif(v_item->>'quantity', '')::integer,
      coalesce(nullif(v_item->>'cost_price', '')::numeric, 0),
      nullif(v_item->>'sale_price', '')::numeric,
      public.vora_parse_validade(v_item->>'expiration_date'),
      nullif(v_item->>'min_quantity', '')::integer,
      p_registrar_despesa,
      null,
      null
    );
    v_count := v_count + 1;
  end loop;

  return v_count;
end;
$$;

-- 8.4 Criar venda: total calculado no banco, baixa de estoque unica, custo gravado no item,
--     receita no caixa (a vista) ou entrada + parcelas (fiado). Tudo numa transacao.
--     p_items:        [{ "inventory_id": uuid|null, "name": text, "quantity": int, "unit_price": numeric, "needs_ordering": bool }]
--     p_installments: [{ "due_date": "AAAA-MM-DD", "amount": numeric }]  (so no fiado)
create or replace function public.vora_criar_venda(
  p_client_id uuid,
  p_sale_date timestamptz,
  p_payment_method text,
  p_discount numeric,
  p_items jsonb,
  p_installments jsonb default '[]'::jsonb,
  p_down_payment numeric default 0,
  p_down_payment_method text default null,
  p_card_fee_percent numeric default 0,
  p_notes text default null
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_sale_date timestamptz := coalesce(p_sale_date, now());
  v_dia date;
  v_discount numeric := round(coalesce(p_discount, 0), 2);
  v_down numeric := round(coalesce(p_down_payment, 0), 2);
  v_fee numeric := coalesce(p_card_fee_percent, 0);
  v_fiado boolean := (p_payment_method = 'fiado');
  v_subtotal numeric;
  v_total numeric;
  v_soma_parcelas numeric;
  v_qtd_parcelas integer := 0;
  v_primeira date;
  v_parcela_invalida boolean;
  v_client_name text;
  v_sale_id uuid;
  v_display_id integer;
  v_item jsonb;
  v_parcela jsonb;
  v_nome text;
  v_qtd integer;
  v_preco numeric;
  v_inventory_id uuid;
  v_master_id uuid;
  v_estoque integer;
  v_custo numeric;
  v_resumo text := '';
  v_num integer := 0;
begin
  if v_uid is null then
    raise exception 'Sessão expirada. Entre de novo.' using errcode = '28000';
  end if;
  if coalesce(btrim(p_payment_method), '') = '' then
    raise exception 'Informe a forma de pagamento.';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'A venda precisa de pelo menos um item.';
  end if;
  if v_fee < 0 or v_fee >= 100 then
    raise exception 'Taxa de cartão inválida.';
  end if;
  v_dia := (v_sale_date at time zone 'America/Sao_Paulo')::date;
  if v_dia > public.vora_hoje() then
    raise exception 'A data da venda não pode estar no futuro.';
  end if;

  if p_client_id is not null then
    select name into v_client_name
      from public.vora_clients
     where id = p_client_id and user_id = v_uid and archived_at is null;
    if v_client_name is null then
      raise exception 'Cliente não encontrado ou arquivado.';
    end if;
  elsif v_fiado then
    raise exception 'Venda fiada precisa de um cliente.';
  end if;

  select round(sum((e.value->>'quantity')::integer * (e.value->>'unit_price')::numeric), 2)
    into v_subtotal
    from jsonb_array_elements(p_items) e;
  if v_subtotal is null then
    raise exception 'Todo item precisa de quantidade e preço.';
  end if;
  if v_discount < 0 or v_discount > v_subtotal then
    raise exception 'Desconto inválido.';
  end if;
  v_total := v_subtotal - v_discount;
  if v_total <= 0 then
    raise exception 'O total da venda deve ser maior que zero.';
  end if;

  if v_fiado then
    if v_down < 0 or v_down >= v_total then
      raise exception 'A entrada deve ser menor que o total da venda.';
    end if;
    if v_down > 0 and (coalesce(btrim(p_down_payment_method), '') = '' or p_down_payment_method = 'fiado') then
      raise exception 'Informe como a entrada foi paga.';
    end if;
    if p_installments is null or jsonb_typeof(p_installments) <> 'array' or jsonb_array_length(p_installments) = 0 then
      raise exception 'Venda fiada precisa de pelo menos uma parcela.';
    end if;
    select round(sum((e.value->>'amount')::numeric), 2), count(*), min((e.value->>'due_date')::date),
           bool_or(coalesce((e.value->>'amount')::numeric, 0) <= 0 or (e.value->>'due_date') is null)
      into v_soma_parcelas, v_qtd_parcelas, v_primeira, v_parcela_invalida
      from jsonb_array_elements(p_installments) e;
    if v_parcela_invalida then
      raise exception 'Toda parcela precisa de vencimento e de valor maior que zero.';
    end if;
    if v_soma_parcelas <> v_total - v_down then
      raise exception 'A soma das parcelas (%) não fecha com o saldo da venda (%).', v_soma_parcelas, v_total - v_down;
    end if;
  elsif v_down <> 0 then
    raise exception 'Entrada só existe em venda fiada.';
  end if;

  insert into public.vora_sales
    (user_id, client_id, sale_date, payment_method, discount, total_amount, installments,
     first_installment_date, paid, notes, down_payment, down_payment_method)
  values
    (v_uid, p_client_id, v_sale_date, p_payment_method, v_discount, v_total,
     case when v_fiado then v_qtd_parcelas else 1 end,
     v_primeira, not v_fiado, nullif(btrim(coalesce(p_notes, '')), ''), v_down,
     case when v_down > 0 then p_down_payment_method end)
  returning id, display_id into v_sale_id, v_display_id;

  -- Ordem fixa de bloqueio do estoque para duas vendas simultaneas nao travarem uma a outra.
  for v_item in
    select e.value from jsonb_array_elements(p_items) e order by e.value->>'inventory_id' nulls last
  loop
    v_nome := btrim(coalesce(v_item->>'name', ''));
    v_qtd := (v_item->>'quantity')::integer;
    v_preco := (v_item->>'unit_price')::numeric;
    v_inventory_id := nullif(v_item->>'inventory_id', '')::uuid;
    v_master_id := null;
    v_custo := 0;

    if v_nome = '' then
      raise exception 'Item sem nome.';
    end if;
    if v_qtd is null or v_qtd <= 0 then
      raise exception 'Quantidade inválida no item %.', v_nome;
    end if;
    if v_preco is null or v_preco < 0 then
      raise exception 'Preço inválido no item %.', v_nome;
    end if;

    if v_inventory_id is not null then
      select quantity, cost_price, master_product_id into v_estoque, v_custo, v_master_id
        from public.vora_inventory
       where id = v_inventory_id and user_id = v_uid
         for update;
      if not found then
        raise exception 'Item de estoque não encontrado: %.', v_nome;
      end if;
      if v_estoque < v_qtd then
        raise exception 'Estoque insuficiente para % (disponível: %).', v_nome, v_estoque;
      end if;
      update public.vora_inventory set quantity = quantity - v_qtd, updated_at = now() where id = v_inventory_id;
      insert into public.vora_inventory_movements (user_id, inventory_id, kind, quantity_delta, unit_cost, sale_id, reason)
      values (v_uid, v_inventory_id, 'saida_venda', -v_qtd, v_custo, v_sale_id, 'Venda #' || v_display_id);
    end if;

    insert into public.vora_sale_items
      (user_id, sale_id, product_id, inventory_id, name, quantity, unit_price, cost_price, needs_ordering)
    values
      (v_uid, v_sale_id, v_master_id, v_inventory_id, v_nome, v_qtd, v_preco, v_custo,
       coalesce((v_item->>'needs_ordering')::boolean, false));

    v_resumo := v_resumo || case when v_resumo = '' then '' else ', ' end || v_nome;
  end loop;

  if v_fiado then
    for v_parcela in
      select e.value from jsonb_array_elements(p_installments) e order by (e.value->>'due_date')::date
    loop
      v_num := v_num + 1;
      insert into public.vora_receivables
        (user_id, sale_id, client_id, client_name, products, amount_due, due_date, original_due_date,
         installment_number, status)
      values
        (v_uid, v_sale_id, p_client_id, v_client_name, v_resumo,
         round((v_parcela->>'amount')::numeric, 2), (v_parcela->>'due_date')::date,
         (v_parcela->>'due_date')::date, v_num, 'pending');
    end loop;

    if v_down > 0 then
      insert into public.vora_financial_entries
        (user_id, type, category, description, amount, payment_method, card_fee_percent, net_amount, entry_date, sale_id, source)
      values
        (v_uid, 'income', 'entrada_fiado', 'Entrada da venda #' || v_display_id || ' - ' || v_client_name,
         v_down, p_down_payment_method, v_fee, round(v_down * (1 - v_fee / 100), 2), v_dia, v_sale_id, 'entrada_fiado');
    end if;
  else
    insert into public.vora_financial_entries
      (user_id, type, category, description, amount, payment_method, card_fee_percent, net_amount, entry_date, sale_id, source)
    values
      (v_uid, 'income', 'venda_produto', 'Venda #' || v_display_id || ' - ' || coalesce(v_client_name, 'Avulso'),
       v_total, p_payment_method, v_fee, round(v_total * (1 - v_fee / 100), 2), v_dia, v_sale_id, 'venda');
  end if;

  return v_sale_id;
end;
$$;

-- 8.5 Receber parcela (total ou parcial): recebimento + receita no caixa + saldo, atomico.
create or replace function public.vora_receber_parcela(
  p_receivable_id uuid,
  p_amount numeric,
  p_payment_method text,
  p_paid_on date default null,
  p_card_fee_percent numeric default 0,
  p_note text default null
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_rec public.vora_receivables%rowtype;
  v_valor numeric := round(coalesce(p_amount, 0), 2);
  v_fee numeric := coalesce(p_card_fee_percent, 0);
  v_dia date := coalesce(p_paid_on, public.vora_hoje());
  v_display_id integer;
  v_entry_id uuid;
  v_payment_id uuid;
  v_quitou boolean;
begin
  if v_uid is null then
    raise exception 'Sessão expirada. Entre de novo.' using errcode = '28000';
  end if;
  if coalesce(btrim(p_payment_method), '') = '' or p_payment_method = 'fiado' then
    raise exception 'Informe como o pagamento foi recebido.';
  end if;
  if v_fee < 0 or v_fee >= 100 then
    raise exception 'Taxa de cartão inválida.';
  end if;
  if v_dia > public.vora_hoje() then
    raise exception 'A data do recebimento não pode estar no futuro.';
  end if;

  select * into v_rec
    from public.vora_receivables
   where id = p_receivable_id and user_id = v_uid
     for update;
  if not found then
    raise exception 'Parcela não encontrada.';
  end if;
  if v_rec.status <> 'pending' then
    raise exception 'Esta parcela já está quitada ou cancelada.';
  end if;
  if v_valor <= 0 or v_valor > v_rec.amount_due - v_rec.amount_paid then
    raise exception 'Valor inválido. Falta receber % nesta parcela.', v_rec.amount_due - v_rec.amount_paid;
  end if;

  select display_id into v_display_id from public.vora_sales where id = v_rec.sale_id;

  insert into public.vora_financial_entries
    (user_id, type, category, description, amount, payment_method, card_fee_percent, net_amount, entry_date, sale_id, source)
  values
    (v_uid, 'income', 'recebimento_fiado',
     'Recebimento de fiado - ' || v_rec.client_name || coalesce(' (venda #' || v_display_id || ')', ''),
     v_valor, p_payment_method, v_fee, round(v_valor * (1 - v_fee / 100), 2), v_dia, v_rec.sale_id, 'recebimento')
  returning id into v_entry_id;

  insert into public.vora_receivable_payments
    (user_id, receivable_id, financial_entry_id, amount, payment_method, paid_on, note)
  values
    (v_uid, v_rec.id, v_entry_id, v_valor, p_payment_method, v_dia, nullif(btrim(coalesce(p_note, '')), ''))
  returning id into v_payment_id;

  v_quitou := (v_rec.amount_paid + v_valor = v_rec.amount_due);
  update public.vora_receivables
     set amount_paid = amount_paid + v_valor,
         status = case when v_quitou then 'paid' else 'pending' end,
         payment_date = case when v_quitou then v_dia else null end,
         updated_at = now()
   where id = v_rec.id;

  if v_quitou and v_rec.sale_id is not null then
    update public.vora_sales s
       set paid = true
     where s.id = v_rec.sale_id
       and not exists (select 1 from public.vora_receivables r where r.sale_id = s.id and r.status = 'pending');
  end if;

  return v_payment_id;
end;
$$;

-- 8.6 Desfazer um recebimento lancado errado: tira a receita do caixa e reabre o saldo.
create or replace function public.vora_estornar_recebimento(p_payment_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_pay public.vora_receivable_payments%rowtype;
  v_rec public.vora_receivables%rowtype;
begin
  if v_uid is null then
    raise exception 'Sessão expirada. Entre de novo.' using errcode = '28000';
  end if;

  -- Trava o recebimento: dois estornos simultaneos do mesmo lancamento abateriam o valor duas vezes.
  select * into v_pay from public.vora_receivable_payments
   where id = p_payment_id and user_id = v_uid
     for update;
  if not found then
    raise exception 'Recebimento não encontrado.';
  end if;
  select * into v_rec from public.vora_receivables where id = v_pay.receivable_id for update;
  -- Parcela ja quitada de venda cancelada continua 'paid', mas o dinheiro dela ja saiu na devolucao.
  if v_rec.status = 'cancelled' or exists (
       select 1 from public.vora_sales s where s.id = v_rec.sale_id and s.status = 'cancelled') then
    raise exception 'A venda desta parcela foi cancelada; o recebimento já foi estornado no cancelamento.';
  end if;

  delete from public.vora_receivable_payments where id = v_pay.id;
  delete from public.vora_financial_entries where id = v_pay.financial_entry_id;

  update public.vora_receivables
     set amount_paid = amount_paid - v_pay.amount, status = 'pending', payment_date = null, updated_at = now()
   where id = v_rec.id;
  if v_rec.sale_id is not null then
    update public.vora_sales set paid = false where id = v_rec.sale_id;
  end if;
end;
$$;

-- 8.7 Adiar cobranca: N dias a partir de hoje (ou do vencimento vigente, se ainda nao venceu).
--     Contar a partir de hoje e o que faz a parcela atrasada sair da lista de atrasados.
create or replace function public.vora_adiar_parcela(
  p_receivable_id uuid,
  p_days integer,
  p_reason text
)
returns date
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_rec public.vora_receivables%rowtype;
  v_nova date;
begin
  if v_uid is null then
    raise exception 'Sessão expirada. Entre de novo.' using errcode = '28000';
  end if;
  if p_days is null or p_days < 1 or p_days > 365 then
    raise exception 'Adie entre 1 e 365 dias.';
  end if;
  if length(btrim(coalesce(p_reason, ''))) < 3 then
    raise exception 'Escreva o motivo do adiamento (o que foi combinado).';
  end if;

  select * into v_rec
    from public.vora_receivables
   where id = p_receivable_id and user_id = v_uid
     for update;
  if not found then
    raise exception 'Parcela não encontrada.';
  end if;
  if v_rec.status <> 'pending' then
    raise exception 'Só dá para adiar parcela em aberto.';
  end if;

  v_nova := greatest(v_rec.due_date, public.vora_hoje()) + p_days;

  insert into public.vora_receivable_deferrals (user_id, receivable_id, previous_due_date, new_due_date, days, reason)
  values (v_uid, v_rec.id, v_rec.due_date, v_nova, p_days, btrim(p_reason));

  update public.vora_receivables set due_date = v_nova, updated_at = now() where id = v_rec.id;
  return v_nova;
end;
$$;

-- 8.8 Cancelar venda: fica no historico, devolve o estoque, cancela parcelas em aberto e,
--     se p_devolver_dinheiro, lanca a devolucao do que ja tinha sido recebido como saida de hoje.
create or replace function public.vora_cancelar_venda(
  p_sale_id uuid,
  p_reason text,
  p_devolver_dinheiro boolean default true
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_sale public.vora_sales%rowtype;
  v_item record;
  v_recebido numeric;
begin
  if v_uid is null then
    raise exception 'Sessão expirada. Entre de novo.' using errcode = '28000';
  end if;
  if length(btrim(coalesce(p_reason, ''))) < 3 then
    raise exception 'Informe o motivo do cancelamento.';
  end if;

  select * into v_sale from public.vora_sales where id = p_sale_id and user_id = v_uid for update;
  if not found then
    raise exception 'Venda não encontrada.';
  end if;
  if v_sale.status = 'cancelled' then
    raise exception 'Esta venda já está cancelada.';
  end if;

  for v_item in
    select si.inventory_id, si.quantity, si.cost_price
      from public.vora_sale_items si
     where si.sale_id = p_sale_id and si.inventory_id is not null
     order by si.inventory_id
  loop
    update public.vora_inventory set quantity = quantity + v_item.quantity, updated_at = now()
     where id = v_item.inventory_id;
    insert into public.vora_inventory_movements (user_id, inventory_id, kind, quantity_delta, unit_cost, sale_id, reason)
    values (v_uid, v_item.inventory_id, 'estorno_venda', v_item.quantity, v_item.cost_price, p_sale_id,
            'Cancelamento da venda #' || v_sale.display_id);
  end loop;

  update public.vora_receivables set status = 'cancelled', updated_at = now()
   where sale_id = p_sale_id and status = 'pending';

  select coalesce(sum(amount), 0) into v_recebido
    from public.vora_financial_entries
   where sale_id = p_sale_id and type = 'income';

  if p_devolver_dinheiro and v_recebido > 0 then
    insert into public.vora_financial_entries
      (user_id, type, category, description, amount, net_amount, entry_date, sale_id, source)
    values
      (v_uid, 'expense', 'estorno_venda', 'Devolução da venda #' || v_sale.display_id || ' (cancelada)',
       v_recebido, v_recebido, public.vora_hoje(), p_sale_id, 'estorno');
  end if;

  update public.vora_sales
     set status = 'cancelled', cancelled_at = now(), cancel_reason = btrim(p_reason)
   where id = p_sale_id;
end;
$$;

-- 8.9 Excluir venda lancada por engano: some tudo (itens, parcelas, recebimentos, lancamentos)
--     e o estoque volta. Para venda real que foi desfeita, usar vora_cancelar_venda.
create or replace function public.vora_excluir_venda(p_sale_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_sale public.vora_sales%rowtype;
  v_item record;
begin
  if v_uid is null then
    raise exception 'Sessão expirada. Entre de novo.' using errcode = '28000';
  end if;

  select * into v_sale from public.vora_sales where id = p_sale_id and user_id = v_uid for update;
  if not found then
    raise exception 'Venda não encontrada.';
  end if;

  -- Venda cancelada ja devolveu o estoque no cancelamento.
  if v_sale.status = 'active' then
    for v_item in
      select si.inventory_id, si.quantity
        from public.vora_sale_items si
       where si.sale_id = p_sale_id and si.inventory_id is not null
       order by si.inventory_id
    loop
      update public.vora_inventory set quantity = quantity + v_item.quantity, updated_at = now()
       where id = v_item.inventory_id;
    end loop;
  end if;

  delete from public.vora_inventory_movements where sale_id = p_sale_id;
  delete from public.vora_receivable_payments
   where receivable_id in (select id from public.vora_receivables where sale_id = p_sale_id);
  delete from public.vora_receivables where sale_id = p_sale_id;
  delete from public.vora_financial_entries where sale_id = p_sale_id;
  delete from public.vora_sale_items where sale_id = p_sale_id;
  delete from public.vora_sales where id = p_sale_id;
end;
$$;

-- 8.10 Importar clientes sem duplicar (mesmo telefone normalizado = mesma pessoa).
--      Linha sem telefone nao tem chave unica: entra uma vez por nome, e so se ainda nao existe
--      cliente sem telefone com o mesmo nome (senao, reimportar a planilha duplicaria todas).
--      p_clients: [{ "name": text, "phone": text, "email": text?, "address": text?, "notes": text?,
--                    "birth_date": "AAAA-MM-DD"? }]
--      Roda com a permissao da propria usuaria (RLS vale).
create or replace function public.vora_importar_clientes(p_clients jsonb)
returns table (importados integer, ignorados integer)
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_total integer;
  v_novos integer;
begin
  if v_uid is null then
    raise exception 'Sessão expirada. Entre de novo.' using errcode = '28000';
  end if;
  if p_clients is null or jsonb_typeof(p_clients) <> 'array' or jsonb_array_length(p_clients) = 0 then
    raise exception 'Lista de clientes vazia.';
  end if;
  v_total := jsonb_array_length(p_clients);
  if v_total > 1000 then
    raise exception 'Importe no máximo 1000 clientes por vez.';
  end if;

  with linhas as (
    select e.ordinality as ordem,
           btrim(e.value->>'name') as nome,
           coalesce(btrim(e.value->>'phone'), '') as telefone,
           public.vora_normalizar_telefone(e.value->>'phone') as telefone_normalizado,
           nullif(btrim(coalesce(e.value->>'email', '')), '') as email,
           nullif(btrim(coalesce(e.value->>'address', '')), '') as endereco,
           nullif(btrim(coalesce(e.value->>'notes', '')), '') as anotacao,
           nullif(btrim(coalesce(e.value->>'birth_date', '')), '')::date as aniversario
      from jsonb_array_elements(p_clients) with ordinality e
     where length(btrim(coalesce(e.value->>'name', ''))) >= 2
  ),
  validas as (
    select l.* from linhas l where l.telefone_normalizado is not null
    union all
    select s.*
      from (select distinct on (lower(l.nome)) l.*
              from linhas l
             where l.telefone_normalizado is null
             order by lower(l.nome), l.ordem) s
     where not exists (
       select 1 from public.vora_clients c
        where c.user_id = v_uid and c.phone_normalized is null and lower(btrim(c.name)) = lower(s.nome))
  ),
  novos as (
    insert into public.vora_clients (user_id, name, phone, email, address, notes, birth_date)
    select v_uid, v.nome, v.telefone, v.email, v.endereco, v.anotacao, v.aniversario
      from validas v
     order by v.ordem
    on conflict (user_id, phone_normalized) where phone_normalized is not null do nothing
    returning 1
  )
  select count(*) into v_novos from novos;

  return query select v_novos, v_total - v_novos;
end;
$$;

-- 8.11 Pagar conta pessoal. Conta mensal ja deixa a do mes seguinte criada.
--      Roda com a permissao da propria usuaria (RLS vale). Devolve o id da proxima conta, se criou.
create or replace function public.vora_pagar_conta_pessoal(
  p_bill_id uuid,
  p_paid_on date default null
)
returns uuid
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_bill public.vora_personal_bills%rowtype;
  v_mes date;
  v_proximo date;
  v_next_id uuid;
begin
  if v_uid is null then
    raise exception 'Sessão expirada. Entre de novo.' using errcode = '28000';
  end if;

  select * into v_bill from public.vora_personal_bills where id = p_bill_id and user_id = v_uid for update;
  if not found then
    raise exception 'Conta não encontrada.';
  end if;
  if v_bill.paid_at is not null then
    raise exception 'Esta conta já está paga.';
  end if;

  update public.vora_personal_bills set paid_at = coalesce(p_paid_on, public.vora_hoje()) where id = v_bill.id;

  if v_bill.recurrence = 'mensal' then
    v_mes := (date_trunc('month', v_bill.due_date) + interval '1 month')::date;
    v_proximo := v_mes + least(v_bill.recurrence_day, extract(day from (v_mes + interval '1 month' - interval '1 day'))::int) - 1;
    insert into public.vora_personal_bills
      (user_id, series_id, description, category, amount, due_date, recurrence, recurrence_day, notes)
    values
      (v_uid, v_bill.series_id, v_bill.description, v_bill.category, v_bill.amount, v_proximo,
       'mensal', v_bill.recurrence_day, v_bill.notes)
    on conflict (series_id, due_date) do nothing
    returning id into v_next_id;
  end if;

  return v_next_id;
end;
$$;

-- -------------------------------------------------------------------------------------
-- 9. Leitura: views security_invoker (a RLS de quem consulta vale) e resumo do Dashboard
-- -------------------------------------------------------------------------------------

-- Venda com custo, taxa de cartao, lucro, margem, recebido e saldo em aberto.
-- items_without_cost > 0 = lucro superestimado: o front mostra "custo nao informado".
create or replace view public.vora_sales_view
with (security_invoker = true) as
select
  s.id,
  s.user_id,
  s.display_id,
  s.client_id,
  c.name as client_name,
  c.phone_normalized as client_phone,
  s.sale_date,
  (s.sale_date at time zone 'America/Sao_Paulo')::date as sale_day,
  s.payment_method,
  s.status,
  s.cancelled_at,
  s.cancel_reason,
  s.notes,
  s.installments,
  s.discount,
  s.down_payment,
  s.total_amount,
  coalesce(it.cost_total, 0) as cost_total,
  coalesce(it.items_without_cost, 0) as items_without_cost,
  coalesce(fe.card_fees, 0) as card_fees,
  s.total_amount - coalesce(it.cost_total, 0) - coalesce(fe.card_fees, 0) as profit,
  case when s.total_amount > 0
       then round((s.total_amount - coalesce(it.cost_total, 0) - coalesce(fe.card_fees, 0)) / s.total_amount * 100, 1)
  end as margin_percent,
  coalesce(fe.received, 0) as received,
  coalesce(rc.open_balance, 0) as open_balance
from public.vora_sales s
left join public.vora_clients c on c.id = s.client_id
left join lateral (
  select sum(si.quantity * coalesce(si.cost_price, 0)) as cost_total,
         (count(*) filter (where coalesce(si.cost_price, 0) = 0))::integer as items_without_cost
    from public.vora_sale_items si where si.sale_id = s.id
) it on true
left join lateral (
  select sum(e.amount) filter (where e.type = 'income') as received,
         sum(e.amount - coalesce(e.net_amount, e.amount)) filter (where e.type = 'income') as card_fees
    from public.vora_financial_entries e where e.sale_id = s.id
) fe on true
left join lateral (
  select sum(r.amount_due - r.amount_paid) as open_balance
    from public.vora_receivables r where r.sale_id = s.id and r.status = 'pending'
) rc on true;

-- Parcela com saldo, atraso calculado pela data vigente e dados do adiamento.
create or replace view public.vora_receivables_view
with (security_invoker = true) as
select
  r.id,
  r.user_id,
  r.sale_id,
  s.display_id as sale_display_id,
  r.installment_number,
  r.client_id,
  coalesce(c.name, r.client_name) as client_name,
  c.phone_normalized as client_phone,
  r.products,
  r.amount_due,
  r.amount_paid,
  r.amount_due - r.amount_paid as balance,
  r.due_date,
  r.original_due_date,
  r.status,
  r.payment_date,
  r.notes,
  r.created_at,
  (r.status = 'pending' and r.due_date < public.vora_hoje()) as is_overdue,
  case when r.status = 'pending' and r.due_date < public.vora_hoje()
       then public.vora_hoje() - r.due_date else 0 end as days_overdue,
  (r.due_date <> r.original_due_date) as is_deferred,
  d.deferral_count,
  d.last_reason as last_deferral_reason
from public.vora_receivables r
left join public.vora_clients c on c.id = r.client_id
left join public.vora_sales s on s.id = r.sale_id
left join lateral (
  select count(*)::integer as deferral_count,
         (array_agg(x.reason order by x.created_at desc))[1] as last_reason
    from public.vora_receivable_deferrals x where x.receivable_id = r.id
) d on true;

-- Estoque com nome, marca, valor parado e alertas de minimo e validade.
create or replace view public.vora_inventory_view
with (security_invoker = true) as
select
  i.id,
  i.user_id,
  i.master_product_id,
  mp.name as product_name,
  mp.category,
  mb.id as brand_id,
  mb.name as brand_name,
  i.quantity,
  i.min_quantity,
  i.cost_price,
  i.sale_price,
  i.expires_on,
  i.archived_at,
  i.updated_at,
  i.quantity * i.cost_price as stock_cost_value,
  i.quantity * i.sale_price as stock_sale_value,
  case when i.sale_price > 0 then round((i.sale_price - i.cost_price) / i.sale_price * 100, 1) end as margin_percent,
  (i.min_quantity > 0 and i.quantity <= i.min_quantity) as is_low_stock,
  case
    when i.expires_on is null or i.quantity = 0 then 'ok'
    when i.expires_on < public.vora_hoje() then 'vencido'
    when i.expires_on <= public.vora_hoje() + 30 then 'vence_em_30_dias'
    else 'ok'
  end as expiry_status
from public.vora_inventory i
join public.master_products mp on mp.id = i.master_product_id
left join public.master_brands mb on mb.id = mp.brand_id;

-- Cliente com total comprado e quanto deve (base do botao "Cobrar no WhatsApp" do cliente).
create or replace view public.vora_client_balances
with (security_invoker = true) as
select
  c.id as client_id,
  c.user_id,
  c.name,
  c.phone_normalized,
  c.archived_at,
  coalesce(v.total_purchased, 0) as total_purchased,
  coalesce(v.sales_count, 0) as sales_count,
  v.last_sale_at,
  coalesce(r.open_balance, 0) as open_balance,
  coalesce(r.overdue_balance, 0) as overdue_balance,
  coalesce(r.overdue_count, 0) as overdue_count,
  r.next_due_date
from public.vora_clients c
left join lateral (
  select sum(s.total_amount) as total_purchased, count(*)::integer as sales_count, max(s.sale_date) as last_sale_at
    from public.vora_sales s where s.client_id = c.id and s.status = 'active'
) v on true
left join lateral (
  select sum(x.amount_due - x.amount_paid) as open_balance,
         sum(x.amount_due - x.amount_paid) filter (where x.due_date < public.vora_hoje()) as overdue_balance,
         (count(*) filter (where x.due_date < public.vora_hoje()))::integer as overdue_count,
         min(x.due_date) as next_due_date
    from public.vora_receivables x where x.client_id = c.id and x.status = 'pending'
) r on true;

-- Caixa do negocio por dia (entradas liquidas de taxa, saidas e saldo).
create or replace view public.vora_cash_daily
with (security_invoker = true) as
select
  e.user_id,
  e.entry_date,
  coalesce(sum(coalesce(e.net_amount, e.amount)) filter (where e.type = 'income'), 0) as entradas,
  coalesce(sum(e.amount) filter (where e.type = 'expense'), 0) as saidas,
  coalesce(sum(coalesce(e.net_amount, e.amount)) filter (where e.type = 'income'), 0)
    - coalesce(sum(e.amount) filter (where e.type = 'expense'), 0) as saldo
from public.vora_financial_entries e
group by e.user_id, e.entry_date;

revoke all on public.vora_sales_view, public.vora_receivables_view, public.vora_inventory_view,
  public.vora_client_balances, public.vora_cash_daily from public, anon, authenticated;
grant select on public.vora_sales_view, public.vora_receivables_view, public.vora_inventory_view,
  public.vora_client_balances, public.vora_cash_daily to authenticated;

-- Resumo do Dashboard para um periodo (padrao: mes corrente). Roda com a RLS da usuaria.
--   vendas / lucro: vendas ATIVAS feitas no periodo (lucro = total - custo - taxa de cartao).
--   recebido: dinheiro de venda que entrou no periodo (a vista, entrada e parcelas), liquido de taxa.
--   a_receber / atrasado / estoque / caixa do dia / contas pessoais: posicao de hoje, independem do periodo.
create or replace function public.vora_dashboard_resumo(
  p_de date default null,
  p_ate date default null
)
returns table (
  periodo_de date,
  periodo_ate date,
  vendas_total numeric,
  vendas_qtd integer,
  custo_vendido numeric,
  taxas_cartao numeric,
  lucro numeric,
  margem_percent numeric,
  recebido numeric,
  despesas numeric,
  a_receber numeric,
  atrasado numeric,
  atrasado_qtd integer,
  estoque_valor_custo numeric,
  estoque_valor_venda numeric,
  estoque_baixo_qtd integer,
  estoque_vencendo_qtd integer,
  caixa_dia_entradas numeric,
  caixa_dia_saidas numeric,
  caixa_dia_saldo numeric,
  contas_pessoais_semana_qtd integer,
  contas_pessoais_semana_total numeric,
  contas_pessoais_vencidas_qtd integer
)
language sql
stable
security invoker
set search_path = public, pg_temp
as $$
  with p as (
    select coalesce(p_de, date_trunc('month', public.vora_hoje())::date) as de,
           coalesce(p_ate, public.vora_hoje()) as ate,
           public.vora_hoje() as hoje,
           (select auth.uid()) as uid
  ),
  v as (
    select coalesce(sum(sv.total_amount), 0) as total, count(*)::integer as qtd,
           coalesce(sum(sv.cost_total), 0) as custo, coalesce(sum(sv.card_fees), 0) as taxas
      from public.vora_sales_view sv, p
     where sv.user_id = p.uid and sv.status = 'active' and sv.sale_day between p.de and p.ate
  ),
  f as (
    select coalesce(sum(coalesce(e.net_amount, e.amount)) filter (
             where e.type = 'income' and e.source in ('venda', 'entrada_fiado', 'recebimento')
               and e.entry_date between p.de and p.ate), 0) as recebido,
           coalesce(sum(e.amount) filter (
             where e.type = 'expense' and e.entry_date between p.de and p.ate), 0) as despesas,
           coalesce(sum(coalesce(e.net_amount, e.amount)) filter (
             where e.type = 'income' and e.entry_date = p.hoje), 0) as dia_entradas,
           coalesce(sum(e.amount) filter (
             where e.type = 'expense' and e.entry_date = p.hoje), 0) as dia_saidas
      from public.vora_financial_entries e, p
     where e.user_id = p.uid
  ),
  r as (
    select coalesce(sum(x.amount_due - x.amount_paid), 0) as aberto,
           coalesce(sum(x.amount_due - x.amount_paid) filter (where x.due_date < p.hoje), 0) as atrasado,
           (count(*) filter (where x.due_date < p.hoje))::integer as atrasado_qtd
      from public.vora_receivables x, p
     where x.user_id = p.uid and x.status = 'pending'
  ),
  est as (
    select coalesce(sum(i.quantity * i.cost_price), 0) as custo,
           coalesce(sum(i.quantity * i.sale_price), 0) as venda,
           (count(*) filter (where i.min_quantity > 0 and i.quantity <= i.min_quantity))::integer as baixo,
           (count(*) filter (where i.quantity > 0 and i.expires_on <= p.hoje + 30))::integer as vencendo
      from public.vora_inventory i, p
     where i.user_id = p.uid and i.archived_at is null
  ),
  b as (
    select (count(*) filter (where pb.due_date between p.hoje and p.hoje + 7))::integer as semana_qtd,
           coalesce(sum(pb.amount) filter (where pb.due_date between p.hoje and p.hoje + 7), 0) as semana_total,
           (count(*) filter (where pb.due_date < p.hoje))::integer as vencidas
      from public.vora_personal_bills pb, p
     where pb.user_id = p.uid and pb.paid_at is null
  )
  select p.de, p.ate,
         v.total, v.qtd, v.custo, v.taxas, v.total - v.custo - v.taxas,
         case when v.total > 0 then round((v.total - v.custo - v.taxas) / v.total * 100, 1) end,
         f.recebido, f.despesas,
         r.aberto, r.atrasado, r.atrasado_qtd,
         est.custo, est.venda, est.baixo, est.vencendo,
         f.dia_entradas, f.dia_saidas, f.dia_entradas - f.dia_saidas,
         b.semana_qtd, b.semana_total, b.vencidas
    from p, v, f, r, est, b;
$$;

-- Mais vendidos no periodo (padrao: desde sempre ate hoje). So vendas ativas. Roda com a RLS da usuaria.
create or replace function public.vora_top_produtos(
  p_de date default null,
  p_ate date default null,
  p_limit integer default 10
)
returns table (product_name text, brand_name text, total_qty bigint, total_revenue numeric)
language sql
stable
security invoker
set search_path = public, pg_temp
as $$
  select coalesce(mp.name, si.name),
         coalesce(mb.name, 'Sem marca'),
         sum(si.quantity)::bigint,
         sum(si.quantity * si.unit_price)
    from public.vora_sale_items si
    join public.vora_sales s on s.id = si.sale_id
    left join public.master_products mp on mp.id = si.product_id
    left join public.master_brands mb on mb.id = mp.brand_id
   where s.user_id = (select auth.uid())
     and s.status = 'active'
     and (p_de is null or (s.sale_date at time zone 'America/Sao_Paulo')::date >= p_de)
     and (s.sale_date at time zone 'America/Sao_Paulo')::date <= coalesce(p_ate, public.vora_hoje())
   group by 1, 2
   order by 3 desc, 4 desc
   limit least(greatest(coalesce(p_limit, 10), 1), 100);
$$;

-- -------------------------------------------------------------------------------------
-- 10. Permissoes das RPCs: so usuaria autenticada
-- -------------------------------------------------------------------------------------
revoke all on function public.vora_entrada_estoque(uuid, integer, numeric, numeric, date, integer, boolean, text, date) from public, anon;
revoke all on function public.vora_ajustar_estoque(uuid, integer, text) from public, anon;
revoke all on function public.bulk_add_to_inventory(jsonb, boolean) from public, anon;
revoke all on function public.vora_criar_venda(uuid, timestamptz, text, numeric, jsonb, jsonb, numeric, text, numeric, text) from public, anon;
revoke all on function public.vora_receber_parcela(uuid, numeric, text, date, numeric, text) from public, anon;
revoke all on function public.vora_estornar_recebimento(uuid) from public, anon;
revoke all on function public.vora_adiar_parcela(uuid, integer, text) from public, anon;
revoke all on function public.vora_cancelar_venda(uuid, text, boolean) from public, anon;
revoke all on function public.vora_excluir_venda(uuid) from public, anon;
revoke all on function public.vora_importar_clientes(jsonb) from public, anon;
revoke all on function public.vora_pagar_conta_pessoal(uuid, date) from public, anon;
revoke all on function public.vora_dashboard_resumo(date, date) from public, anon;
revoke all on function public.vora_top_produtos(date, date, integer) from public, anon;

grant execute on function public.vora_entrada_estoque(uuid, integer, numeric, numeric, date, integer, boolean, text, date) to authenticated;
grant execute on function public.vora_ajustar_estoque(uuid, integer, text) to authenticated;
grant execute on function public.bulk_add_to_inventory(jsonb, boolean) to authenticated;
grant execute on function public.vora_criar_venda(uuid, timestamptz, text, numeric, jsonb, jsonb, numeric, text, numeric, text) to authenticated;
grant execute on function public.vora_receber_parcela(uuid, numeric, text, date, numeric, text) to authenticated;
grant execute on function public.vora_estornar_recebimento(uuid) to authenticated;
grant execute on function public.vora_adiar_parcela(uuid, integer, text) to authenticated;
grant execute on function public.vora_cancelar_venda(uuid, text, boolean) to authenticated;
grant execute on function public.vora_excluir_venda(uuid) to authenticated;
grant execute on function public.vora_importar_clientes(jsonb) to authenticated;
grant execute on function public.vora_pagar_conta_pessoal(uuid, date) to authenticated;
grant execute on function public.vora_dashboard_resumo(date, date) to authenticated;
grant execute on function public.vora_top_produtos(date, date, integer) to authenticated;

-- -------------------------------------------------------------------------------------
-- 11. O que fica morto (nao dropado aqui; sai na migracao de limpeza depois do front novo)
-- -------------------------------------------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array['vora_products', 'vora_catalog_products', 'vora_brands',
                           'catalog_products', 'brands', 'vora_payments', 'whatsapp_connections']
  loop
    if to_regclass('public.' || t) is not null then
      execute format(
        'comment on table public.%I is %L', t,
        'MORTA desde 20261213020000: sem uso no front novo. Produto vive em master_products + vora_inventory; recebimento vive em vora_receivable_payments; a integracao de WhatsApp foi removida. Dropar na migracao de limpeza.');
    end if;
  end loop;
end $$;

commit;
