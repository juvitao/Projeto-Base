-- =====================================================================
-- VORA — MIGRAÇÃO DE SEGURANÇA (RLS, grants, RPCs)
-- Arquivo: 20261213010000_seguranca_rls.sql
--
-- O que faz:
--   1. Dono (user_id) em vora_clients, com backfill, e NOT NULL em vora_sales.
--   2. RLS + policies por dono em todas as tabelas vora_* em uso.
--   3. vora_profiles: usuária não troca o próprio papel, plano nem situação.
--   4. Checagem de admin por função segura: public.vora_is_admin().
--   5. Catálogo master_*: leitura para autenticada, escrita controlada.
--   6. Tabelas legadas (Lever) e vora_* sem uso: RLS sem policy = bloqueio total.
--   7. anon sem nenhum privilégio em public; authenticated sem TRUNCATE.
--   8. RPCs reescritas para usar auth.uid() e search_path fixo.
--
-- Idempotente enquanto a 20261213020000 NÃO tiver sido aplicada. Depois dela,
-- não rodar de novo: esta migração recriaria as RPCs antigas que a seguinte
-- removeu (a execução para sozinha no "alter function bulk_add_to_inventory(jsonb)",
-- que deixa de existir, e nada é aplicado). Roda em transação única.
-- Não cria tabela nem coluna de negócio nova (outra migração cuida disso).
--
-- PADRÃO PARA TABELAS NOVAS (quem criar tabela vora_* depois desta migração):
--   user_id uuid not null default auth.uid() references auth.users(id) on delete cascade
--   alter table ... enable row level security;
--   4 policies "to authenticated" com user_id = (select auth.uid())
--   Função nova: revogar EXECUTE de anon não é mais necessário (default já
--   revoga), mas SECURITY DEFINER exige search_path fixo e auth.uid().
--
-- ---------------------------------------------------------------------
-- ROLLBACK MANUAL (volta ao estado INSEGURO anterior; usar só em emergência)
-- ---------------------------------------------------------------------
--   begin;
--   -- 1) RPCs: reaplicar as definições antigas, nesta ordem:
--   --      supabase/migrations/20260301_sales_inventory_cascade.sql  (create_sale_with_receivables)
--   --      supabase/migrations/20260518_delete_sale_atomic.sql       (delete_sale_atomic)
--   --      supabase/migrations/20260228_fix_rpc_types.sql            (get_top_* / get_delinquent_clients)
--   --    bulk_add_to_inventory não teve o corpo alterado.
--   -- 2) Desligar o RLS que esta migração ligou:
--   alter table public.vora_clients     disable row level security;
--   alter table public.vora_sales       disable row level security;
--   alter table public.vora_sale_items  disable row level security;
--   alter table public.vora_payments    disable row level security;
--   alter table public.vora_plans       disable row level security;
--   alter table public.vora_profiles    disable row level security;
--   -- (repetir para as legadas se alguma tela antiga precisar voltar:
--   --  ad_accounts, agency_access_levels, agency_clients, agency_roles,
--   --  asset_folder_items, asset_folders, brands, campaigns, catalog_products,
--   --  demands, fb_connections, insights, member_access_levels,
--   --  shared_dashboards, workspace_members, workspaces, vora_brands,
--   --  vora_catalog_products, vora_products)
--   -- 3) Devolver grants:
--   grant select, insert, update, delete on all tables in schema public to authenticated;
--   grant usage, select on all sequences in schema public to authenticated;
--   grant execute on all functions in schema public to authenticated;
--   -- (anon: NÃO devolver. Se for inevitável: grant ... to anon nas tabelas necessárias.)
--   -- 4) Gatilho de proteção do perfil:
--   drop trigger if exists vora_profiles_protege_papel on public.vora_profiles;
--   drop function if exists public.vora_profiles_protege_papel();
--   -- 5) Colunas novas (só se nenhuma policy/código depender mais delas):
--   -- alter table public.vora_clients drop column user_id;
--   -- alter table public.master_brands drop column user_id;
--   -- alter table public.master_products drop column user_id;
--   -- alter table public.vora_sales alter column user_id drop not null;
--   -- alter table public.vora_sales drop constraint vora_sales_user_id_fkey,
--   --   add constraint vora_sales_user_id_fkey foreign key (user_id) references auth.users(id);
--   -- 6) As policies *_dono_* podem ficar: com RLS desligado elas não têm efeito.
--   commit;
-- =====================================================================

begin;

-- =====================================================================
-- 1. FUNÇÃO SEGURA DE ADMIN
-- =====================================================================
-- SECURITY DEFINER porque precisa ler vora_profiles sem depender da policy
-- da própria tabela (evita recursão de RLS). Não recebe parâmetro: a
-- identidade vem sempre do token (auth.uid()).
create or replace function public.vora_is_admin()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $function$
  select exists (
    select 1
    from public.vora_profiles p
    where p.user_id = auth.uid()
      and p.role = 'admin'
      and p.is_active is not false
  );
$function$;

comment on function public.vora_is_admin() is
  'Verdadeiro se a usuária logada tem perfil admin ativo. Única fonte de checagem de admin nas policies.';

-- =====================================================================
-- 2. DONO NAS TABELAS QUE NÃO TINHAM
-- =====================================================================

-- 2.1 vora_clients.user_id ------------------------------------------------
alter table public.vora_clients add column if not exists user_id uuid;

do $$
declare
  -- Revendedora dona dos dados atuais: é a única com estoque (8 itens) e com
  -- conexão de WhatsApp; os 2 clientes foram criados em 28/02 e 06/05/2026,
  -- antes de a outra conta existir (08/05/2026).
  v_dona constant uuid := '3f1af0e0-6a6b-4c1a-9fdd-47478edf4712';
  v_orfaos integer;
begin
  -- a) Cliente que já tem venda herda a dona da venda.
  update public.vora_clients c
     set user_id = s.user_id
    from (
      select distinct on (client_id) client_id, user_id
        from public.vora_sales
       where user_id is not null and client_id is not null
       order by client_id, created_at
    ) s
   where c.user_id is null
     and s.client_id = c.id;

  -- b) Os 2 clientes conhecidos vão para a revendedora.
  update public.vora_clients
     set user_id = v_dona
   where user_id is null
     and id in ('ce3e58b0-03fa-494c-a8ef-d3ff9b7cc03d',
                '717b76da-3021-48b4-bb18-1ccc01f17681')
     and exists (select 1 from auth.users u where u.id = v_dona);

  -- c) Sobrou cliente sem dona (ex.: criado durante teste)? Não adivinha.
  select count(*) into v_orfaos from public.vora_clients where user_id is null;
  if v_orfaos > 0 then
    raise exception
      'Migração interrompida: % cliente(s) sem dona em vora_clients. Atribua user_id manualmente ou apague os registros de teste e rode de novo.',
      v_orfaos;
  end if;
end $$;

alter table public.vora_clients alter column user_id set default auth.uid();
alter table public.vora_clients alter column user_id set not null;

do $$
begin
  if not exists (
    select 1 from pg_constraint
     where conname = 'vora_clients_user_id_fkey'
       and conrelid = 'public.vora_clients'::regclass
  ) then
    alter table public.vora_clients
      add constraint vora_clients_user_id_fkey
      foreign key (user_id) references auth.users(id) on delete cascade;
  end if;
end $$;

create index if not exists idx_vora_clients_user on public.vora_clients (user_id);

-- 2.2 vora_sales.user_id obrigatório ---------------------------------------
do $$
begin
  if exists (select 1 from public.vora_sales where user_id is null) then
    raise exception 'Migração interrompida: existe venda sem user_id em vora_sales. Corrija antes de rodar.';
  end if;
end $$;

alter table public.vora_sales alter column user_id set default auth.uid();
alter table public.vora_sales alter column user_id set not null;

-- A FK antiga não tinha regra de exclusão: apagar uma conta com venda falhava,
-- enquanto todas as outras tabelas da dona saem em cascata. Fica igual às demais.
alter table public.vora_sales drop constraint if exists vora_sales_user_id_fkey;
alter table public.vora_sales
  add constraint vora_sales_user_id_fkey
  foreign key (user_id) references auth.users(id) on delete cascade;

create index if not exists idx_vora_sales_user   on public.vora_sales (user_id);
create index if not exists idx_vora_sales_client on public.vora_sales (client_id);
create index if not exists idx_vora_sale_items_sale on public.vora_sale_items (sale_id);
create index if not exists idx_vora_receivables_sale on public.vora_receivables (sale_id);

-- 2.3 Catálogo: dona do item personalizado (NULL = catálogo comum) ----------
-- A coluna se chama user_id, como nas demais tabelas: a migração seguinte
-- (20261213020000) usa a mesma coluna para esconder o item particular das
-- outras contas. Conta apagada leva junto os itens particulares dela.
alter table public.master_brands   add column if not exists user_id uuid default auth.uid();
alter table public.master_products add column if not exists user_id uuid default auth.uid();

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'master_brands_user_id_fkey'
                   and conrelid = 'public.master_brands'::regclass) then
    alter table public.master_brands
      add constraint master_brands_user_id_fkey
      foreign key (user_id) references auth.users(id) on delete cascade;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'master_products_user_id_fkey'
                   and conrelid = 'public.master_products'::regclass) then
    alter table public.master_products
      add constraint master_products_user_id_fkey
      foreign key (user_id) references auth.users(id) on delete cascade;
  end if;

  -- Itens personalizados que já existem foram todos criados pela revendedora.
  if exists (select 1 from auth.users where id = '3f1af0e0-6a6b-4c1a-9fdd-47478edf4712') then
    update public.master_brands
       set user_id = '3f1af0e0-6a6b-4c1a-9fdd-47478edf4712'
     where is_custom is true and user_id is null;
    update public.master_products
       set user_id = '3f1af0e0-6a6b-4c1a-9fdd-47478edf4712'
     where is_custom is true and user_id is null;
  end if;
end $$;

-- =====================================================================
-- 3. LIMPEZA DAS POLICIES ANTIGAS (substituídas pelas desta migração)
-- =====================================================================
do $$
declare
  r record;
begin
  for r in
    select tablename, policyname
      from pg_policies
     where schemaname = 'public'
       and (tablename, policyname) in (
         ('vora_financial_entries', 'Users can view own entries'),
         ('vora_financial_entries', 'Users can insert own entries'),
         ('vora_financial_entries', 'Users can update own entries'),
         ('vora_financial_entries', 'Users can delete own entries'),
         ('vora_inventory',         'Users can view own inventory'),
         ('vora_inventory',         'Users can insert own inventory'),
         ('vora_inventory',         'Users can update own inventory'),
         ('vora_inventory',         'Users can delete own inventory'),
         ('vora_receivables',       'Users can view own receivables'),
         ('vora_receivables',       'Users can insert own receivables'),
         ('vora_receivables',       'Users can update own receivables'),
         ('vora_receivables',       'Users can delete own receivables'),
         ('whatsapp_connections',   'Admin reads all connections'),
         ('whatsapp_connections',   'Users manage own connection'),
         ('master_brands',          'Authenticated users can insert brands'),
         ('master_brands',          'Authenticated users can read brands'),
         ('master_products',        'Authenticated users can insert products'),
         ('master_products',        'Authenticated users can read products')
       )
  loop
    execute format('drop policy %I on public.%I', r.policyname, r.tablename);
  end loop;
end $$;

-- =====================================================================
-- 4. RLS POR DONO — tabelas com coluna user_id
-- =====================================================================
-- whatsapp_connections entra na lista só enquanto existir (a integração
-- será removida); se a tabela já tiver sido apagada, o laço pula.
do $$
declare
  t text;
  tabelas constant text[] := array[
    'vora_clients',
    'vora_sales',
    'vora_inventory',
    'vora_financial_entries',
    'vora_receivables',
    'whatsapp_connections'
  ];
begin
  foreach t in array tabelas loop
    if to_regclass('public.' || t) is null then
      continue;
    end if;

    execute format('alter table public.%I enable row level security', t);

    execute format('drop policy if exists %I on public.%I', t || '_dono_select', t);
    execute format('drop policy if exists %I on public.%I', t || '_dono_insert', t);
    execute format('drop policy if exists %I on public.%I', t || '_dono_update', t);
    execute format('drop policy if exists %I on public.%I', t || '_dono_delete', t);

    execute format(
      'create policy %I on public.%I for select to authenticated using (user_id = (select auth.uid()))',
      t || '_dono_select', t);
    execute format(
      'create policy %I on public.%I for insert to authenticated with check (user_id = (select auth.uid()))',
      t || '_dono_insert', t);
    execute format(
      'create policy %I on public.%I for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))',
      t || '_dono_update', t);
    execute format(
      'create policy %I on public.%I for delete to authenticated using (user_id = (select auth.uid()))',
      t || '_dono_delete', t);
  end loop;
end $$;

-- 4.1 Travas de vínculo entre donas (policies RESTRITIVAS: somam às de cima)
-- Venda só pode apontar para cliente da mesma dona.
drop policy if exists vora_sales_cliente_da_dona on public.vora_sales;
create policy vora_sales_cliente_da_dona on public.vora_sales
  as restrictive for all to authenticated
  using (true)
  with check (
    vora_sales.client_id is null
    or exists (
      select 1 from public.vora_clients c
       where c.id = vora_sales.client_id
         and c.user_id = (select auth.uid())
    )
  );

-- Parcela só pode apontar para venda da mesma dona.
drop policy if exists vora_receivables_venda_da_dona on public.vora_receivables;
create policy vora_receivables_venda_da_dona on public.vora_receivables
  as restrictive for all to authenticated
  using (true)
  with check (
    vora_receivables.sale_id is null
    or exists (
      select 1 from public.vora_sales s
       where s.id = vora_receivables.sale_id
         and s.user_id = (select auth.uid())
    )
  );

-- =====================================================================
-- 5. RLS NAS TABELAS FILHAS (sem user_id: herdam a dona do pai)
-- =====================================================================

-- 5.1 Itens da venda: dona = dona da venda ---------------------------------
alter table public.vora_sale_items enable row level security;

drop policy if exists vora_sale_items_dono on public.vora_sale_items;
create policy vora_sale_items_dono on public.vora_sale_items
  for all to authenticated
  using (
    exists (
      select 1 from public.vora_sales s
       where s.id = vora_sale_items.sale_id
         and s.user_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1 from public.vora_sales s
       where s.id = vora_sale_items.sale_id
         and s.user_id = (select auth.uid())
    )
  );

-- 5.2 Pagamentos: dona = dona da venda ou da cliente ------------------------
alter table public.vora_payments enable row level security;

drop policy if exists vora_payments_dono on public.vora_payments;
create policy vora_payments_dono on public.vora_payments
  for all to authenticated
  using (
    exists (
      select 1 from public.vora_sales s
       where s.id = vora_payments.sale_id
         and s.user_id = (select auth.uid())
    )
    or exists (
      select 1 from public.vora_clients c
       where c.id = vora_payments.client_id
         and c.user_id = (select auth.uid())
    )
  )
  with check (
    (vora_payments.sale_id is not null or vora_payments.client_id is not null)
    and (
      vora_payments.sale_id is null
      or exists (
        select 1 from public.vora_sales s
         where s.id = vora_payments.sale_id
           and s.user_id = (select auth.uid())
      )
    )
    and (
      vora_payments.client_id is null
      or exists (
        select 1 from public.vora_clients c
         where c.id = vora_payments.client_id
           and c.user_id = (select auth.uid())
      )
    )
  );

-- =====================================================================
-- 6. PERFIS E PLANOS
-- =====================================================================

-- 6.1 vora_plans: todas leem, só admin escreve -------------------------------
alter table public.vora_plans enable row level security;

drop policy if exists vora_plans_leitura     on public.vora_plans;
drop policy if exists vora_plans_admin_insert on public.vora_plans;
drop policy if exists vora_plans_admin_update on public.vora_plans;
drop policy if exists vora_plans_admin_delete on public.vora_plans;

create policy vora_plans_leitura on public.vora_plans
  for select to authenticated using (true);
create policy vora_plans_admin_insert on public.vora_plans
  for insert to authenticated with check ((select public.vora_is_admin()));
create policy vora_plans_admin_update on public.vora_plans
  for update to authenticated
  using ((select public.vora_is_admin())) with check ((select public.vora_is_admin()));
create policy vora_plans_admin_delete on public.vora_plans
  for delete to authenticated using ((select public.vora_is_admin()));

-- 6.2 vora_profiles: cada uma vê e edita o seu; admin vê e edita todos -------
alter table public.vora_profiles enable row level security;

drop policy if exists vora_profiles_select       on public.vora_profiles;
drop policy if exists vora_profiles_update       on public.vora_profiles;
drop policy if exists vora_profiles_admin_insert on public.vora_profiles;
drop policy if exists vora_profiles_admin_delete on public.vora_profiles;

create policy vora_profiles_select on public.vora_profiles
  for select to authenticated
  using (user_id = (select auth.uid()) or (select public.vora_is_admin()));

create policy vora_profiles_update on public.vora_profiles
  for update to authenticated
  using (user_id = (select auth.uid()) or (select public.vora_is_admin()))
  with check (user_id = (select auth.uid()) or (select public.vora_is_admin()));

-- Perfil nasce pelo servidor (service_role / SQL) ou por admin. Usuária comum
-- não cria perfil: se pudesse, criaria um com role = 'admin'.
create policy vora_profiles_admin_insert on public.vora_profiles
  for insert to authenticated with check ((select public.vora_is_admin()));

create policy vora_profiles_admin_delete on public.vora_profiles
  for delete to authenticated using ((select public.vora_is_admin()));

-- 6.3 Trava de promoção: papel, plano, situação e vínculo só mudam por admin --
-- A policy de UPDATE deixa a usuária editar a própria linha (nome do negócio,
-- telefone). Este gatilho impede que, nessa edição, ela mexa nos campos de
-- acesso. auth.uid() nulo = chamada sem token de usuária (service_role, SQL
-- do painel, migração): liberado.
create or replace function public.vora_profiles_protege_papel()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $function$
begin
  if auth.uid() is null or public.vora_is_admin() then
    return new;
  end if;

  if tg_op = 'INSERT' then
    raise exception 'Sem permissão para criar perfil.' using errcode = '42501';
  end if;

  if new.role      is distinct from old.role
     or new.plan_id   is distinct from old.plan_id
     or new.is_active is distinct from old.is_active
     or new.user_id   is distinct from old.user_id
     or new.id        is distinct from old.id then
    raise exception 'Sem permissão para alterar papel, plano ou situação do perfil.'
      using errcode = '42501';
  end if;

  return new;
end;
$function$;

drop trigger if exists vora_profiles_protege_papel on public.vora_profiles;
create trigger vora_profiles_protege_papel
  before insert or update on public.vora_profiles
  for each row execute function public.vora_profiles_protege_papel();

-- =====================================================================
-- 7. CATÁLOGO master_* — leitura para autenticada, escrita controlada
-- =====================================================================
-- O catálogo é compartilhado (nome de marca e de produto não é dado sensível).
-- Usuária comum só INSERE item personalizado em seu nome. Alterar e apagar é
-- só admin: apagar marca derruba em cascata produtos usados por outras donas.
do $$
declare
  t text;
begin
  foreach t in array array['master_brands', 'master_products'] loop
    execute format('alter table public.%I enable row level security', t);

    execute format('drop policy if exists %I on public.%I', t || '_leitura', t);
    execute format('drop policy if exists %I on public.%I', t || '_insert_personalizado', t);
    execute format('drop policy if exists %I on public.%I', t || '_admin_update', t);
    execute format('drop policy if exists %I on public.%I', t || '_admin_delete', t);

    execute format(
      'create policy %I on public.%I for select to authenticated using (true)',
      t || '_leitura', t);
    execute format(
      'create policy %I on public.%I for insert to authenticated with check ('
      || '(select public.vora_is_admin()) or (is_custom is true and user_id = (select auth.uid())))',
      t || '_insert_personalizado', t);
    execute format(
      'create policy %I on public.%I for update to authenticated '
      || 'using ((select public.vora_is_admin())) with check ((select public.vora_is_admin()))',
      t || '_admin_update', t);
    execute format(
      'create policy %I on public.%I for delete to authenticated using ((select public.vora_is_admin()))',
      t || '_admin_delete', t);
  end loop;
end $$;

-- =====================================================================
-- 8. BLOQUEIO TOTAL — legado do Lever e vora_* sem uso no código
-- =====================================================================
-- RLS ligado e NENHUMA policy: anon e authenticated não leem nem escrevem.
-- service_role (edge functions) continua passando. Nada é apagado aqui.
do $$
declare
  t text;
  r record;
  bloqueadas constant text[] := array[
    -- legado Lever
    'ad_accounts', 'agency_access_levels', 'agency_clients', 'agency_roles',
    'asset_folder_items', 'asset_folders', 'brands', 'campaigns',
    'catalog_products', 'demands', 'fb_connections', 'insights',
    'member_access_levels', 'shared_dashboards', 'workspace_members', 'workspaces',
    -- vora_* antigas, sem dono e sem uso em src/
    'vora_brands', 'vora_catalog_products', 'vora_products'
  ];
begin
  foreach t in array bloqueadas loop
    if to_regclass('public.' || t) is null then
      continue;
    end if;

    execute format('alter table public.%I enable row level security', t);

    for r in select policyname from pg_policies where schemaname = 'public' and tablename = t loop
      execute format('drop policy %I on public.%I', r.policyname, t);
    end loop;

    execute format('revoke all on table public.%I from anon, authenticated', t);
  end loop;
end $$;

-- =====================================================================
-- 9. RPCs — identidade sempre por auth.uid(), search_path fixo
-- =====================================================================
-- As assinaturas foram mantidas (p_user_id continua existindo) para o app
-- atual não quebrar no momento da aplicação. O valor recebido NÃO é usado
-- como identidade: nas funções de escrita ele é só conferido contra o token
-- e, se divergir, a chamada é recusada; nas de leitura é ignorado.
-- Quando o front parar de enviar p_user_id, a migração de negócio pode
-- recriar as funções sem esse parâmetro.

-- 9.1 Registrar venda -------------------------------------------------------
create or replace function public.create_sale_with_receivables(
  p_user_id uuid,
  p_client_id uuid,
  p_sale_date text,
  p_payment_method text,
  p_discount numeric,
  p_total_amount numeric,
  p_installments integer,
  p_first_installment_date text,
  p_items jsonb,
  p_receivables jsonb
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
declare
  v_uid          uuid := auth.uid();
  v_sale_id      uuid;
  v_display_id   integer;
  v_item         jsonb;
  v_recv         jsonb;
  v_client_name  text;
  v_products     text[] := '{}';
  v_inventory_id uuid;
  v_item_name    text;
  v_sold_qty     integer;
  v_unit_price   numeric;
  v_stock_qty    integer;
  v_cost_price   numeric;
begin
  if v_uid is null then
    raise exception 'Sessão expirada. Entre de novo para registrar a venda.' using errcode = '42501';
  end if;
  if p_user_id is not null and p_user_id <> v_uid then
    raise exception 'Sem permissão para registrar venda em nome de outra conta.' using errcode = '42501';
  end if;

  -- Validação de entrada
  if nullif(btrim(p_payment_method), '') is null then
    raise exception 'Forma de pagamento obrigatória.';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'A venda precisa de pelo menos um item.';
  end if;
  if coalesce(p_discount, 0) < 0 then
    raise exception 'Desconto inválido.';
  end if;
  if p_total_amount is null or p_total_amount < 0 then
    raise exception 'Total da venda inválido.';
  end if;
  if coalesce(p_installments, 1) < 1 then
    raise exception 'Número de parcelas inválido.';
  end if;

  -- A cliente precisa ser da própria conta
  if p_client_id is not null then
    select c.name into v_client_name
      from vora_clients c
     where c.id = p_client_id
       and c.user_id = v_uid;
    if not found then
      raise exception 'Cliente não encontrada.';
    end if;
  end if;

  insert into vora_sales (
    user_id, client_id, sale_date, payment_method, discount, total_amount,
    installments, first_installment_date, paid
  )
  values (
    v_uid, p_client_id, p_sale_date::timestamptz, p_payment_method,
    coalesce(p_discount, 0), p_total_amount, coalesce(p_installments, 1),
    nullif(p_first_installment_date, '')::timestamptz,
    p_payment_method <> 'fiado'
  )
  returning id, display_id into v_sale_id, v_display_id;

  -- 1. Itens e baixa de estoque
  for v_item in select * from jsonb_array_elements(p_items) loop
    v_item_name    := nullif(btrim(v_item->>'name'), '');
    v_sold_qty     := (v_item->>'quantity')::integer;
    v_unit_price   := (v_item->>'unit_price')::numeric;
    v_inventory_id := nullif(v_item->>'inventory_id', '')::uuid;
    v_cost_price   := 0;

    if v_item_name is null then
      raise exception 'Item sem nome na venda.';
    end if;
    if v_sold_qty is null or v_sold_qty <= 0 then
      raise exception 'Quantidade inválida para o item: %', v_item_name;
    end if;
    if v_unit_price is null or v_unit_price < 0 then
      raise exception 'Preço inválido para o item: %', v_item_name;
    end if;

    if v_inventory_id is not null then
      -- Só o estoque da própria conta; trava a linha contra venda simultânea
      select i.quantity, i.cost_price
        into v_stock_qty, v_cost_price
        from vora_inventory i
       where i.id = v_inventory_id
         and i.user_id = v_uid
         for update;

      if not found then
        raise exception 'Item de estoque não encontrado: %', v_item_name;
      end if;
      if v_stock_qty < v_sold_qty then
        raise exception 'Estoque insuficiente para o item: % (disponível: %)', v_item_name, v_stock_qty;
      end if;

      update vora_inventory
         set quantity = quantity - v_sold_qty,
             updated_at = now()
       where id = v_inventory_id
         and user_id = v_uid;
    end if;

    insert into vora_sale_items (sale_id, product_id, name, quantity, unit_price, cost_price, needs_ordering)
    values (
      v_sale_id,
      nullif(v_item->>'product_id', '')::uuid,
      v_item_name, v_sold_qty, v_unit_price, coalesce(v_cost_price, 0),
      coalesce((v_item->>'needs_ordering')::boolean, false)
    );

    v_products := array_append(v_products, v_item_name);
  end loop;

  -- 2. Parcelas do fiado
  if p_payment_method = 'fiado' and jsonb_typeof(p_receivables) = 'array' then
    for v_recv in select * from jsonb_array_elements(p_receivables) loop
      insert into vora_receivables (user_id, sale_id, client_name, products, amount_due, due_date, status)
      values (
        v_uid, v_sale_id, coalesce(v_client_name, 'Cliente'),
        array_to_string(v_products, ', '),
        (v_recv->>'amount_due')::numeric, (v_recv->>'due_date')::date, 'pending'
      );
    end loop;
  end if;

  -- 3. Receita no caixa (venda à vista)
  if p_payment_method <> 'fiado' and p_total_amount > 0 then
    insert into vora_financial_entries (user_id, type, category, description, amount, payment_method, entry_date)
    values (
      v_uid, 'income', 'venda_produto',
      'Venda #' || v_display_id::text || ' - ' || coalesce(v_client_name, 'Avulso'),
      p_total_amount, p_payment_method, p_sale_date::date
    );
  end if;

  return v_sale_id;
end;
$function$;

-- 9.2 Excluir venda ---------------------------------------------------------
create or replace function public.delete_sale_atomic(p_sale_id uuid, p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
declare
  v_uid        uuid := auth.uid();
  v_display_id integer;
  v_item       record;
begin
  if v_uid is null then
    raise exception 'Sessão expirada. Entre de novo para excluir a venda.' using errcode = '42501';
  end if;
  if p_user_id is not null and p_user_id <> v_uid then
    raise exception 'Sem permissão para excluir venda de outra conta.' using errcode = '42501';
  end if;

  -- Mesma mensagem para "não existe" e "é de outra conta": não revela a existência.
  select s.display_id into v_display_id
    from vora_sales s
   where s.id = p_sale_id
     and s.user_id = v_uid
     for update;
  if not found then
    raise exception 'SALE_NOT_FOUND: Venda não encontrada.';
  end if;

  -- 1. Devolve ao estoque os itens vinculados
  for v_item in
    select si.product_id, si.quantity as sold_qty
      from vora_sale_items si
     where si.sale_id = p_sale_id
       and si.product_id is not null
  loop
    update vora_inventory
       set quantity = quantity + v_item.sold_qty,
           updated_at = now()
     where user_id = v_uid
       and master_product_id = v_item.product_id;
  end loop;

  -- 2. Remove a receita automática da venda (antes de apagar a venda: a
  --    versão anterior buscava o número depois do delete e nunca achava)
  delete from vora_financial_entries
   where user_id = v_uid
     and category = 'venda_produto'
     and description like 'Venda #' || v_display_id::text || ' - %';

  -- 3. Parcelas, itens e a venda
  delete from vora_receivables where sale_id = p_sale_id and user_id = v_uid;
  delete from vora_sale_items  where sale_id = p_sale_id;
  delete from vora_sales       where id = p_sale_id and user_id = v_uid;
end;
$function$;

-- 9.3 Importação em lote do estoque -----------------------------------------
-- O corpo já usa auth.uid() e não recebe user_id; só fixa o search_path com
-- pg_temp por último. Os inserts em master_* feitos por ela gravam user_id
-- pelo default da coluna (auth.uid() da chamadora).
alter function public.bulk_add_to_inventory(jsonb) set search_path = public, pg_temp;

-- 9.4 Relatórios do Dashboard ------------------------------------------------
-- Passam a SECURITY INVOKER: quem isola é o RLS, e o filtro é o token.
-- p_user_id é ignorado (mantido só pela assinatura). p_limit limitado a 100.
create or replace function public.get_top_products(p_user_id uuid, p_limit integer default 10)
returns table(product_name text, brand_name text, total_qty bigint, total_revenue numeric)
language sql
stable
security invoker
set search_path = public, pg_temp
as $function$
  -- Antes juntava com catalog_products/brands (tabelas do Lever, agora
  -- bloqueadas); o produto da venda aponta para master_products.
  select
    coalesce(mp.name, si.name)              as product_name,
    coalesce(mb.name, 'Sem marca')          as brand_name,
    sum(si.quantity)::bigint                as total_qty,
    sum(si.quantity * si.unit_price)        as total_revenue
  from vora_sale_items si
  join vora_sales s            on s.id = si.sale_id
  left join master_products mp on mp.id = si.product_id
  left join master_brands mb   on mb.id = mp.brand_id
  where s.user_id = auth.uid()
  group by coalesce(mp.name, si.name), coalesce(mb.name, 'Sem marca')
  order by total_qty desc
  limit least(greatest(coalesce(p_limit, 10), 1), 100);
$function$;

create or replace function public.get_top_clients(p_user_id uuid, p_limit integer default 10)
returns table(client_id uuid, client_name text, client_phone text, total_paid numeric, on_time_payments bigint, total_purchases bigint)
language sql
stable
security invoker
set search_path = public, pg_temp
as $function$
  select
    c.id   as client_id,
    c.name as client_name,
    c.phone as client_phone,
    coalesce(sum(s.total_amount), 0) as total_paid,
    coalesce(
      (select count(*)
         from vora_receivables r2
        where r2.sale_id in (
                select s2.id from vora_sales s2
                 where s2.client_id = c.id and s2.user_id = auth.uid())
          and r2.status = 'paid'
          and (r2.payment_date is null or r2.payment_date <= r2.due_date)
      ), 0
    ) as on_time_payments,
    count(s.id) as total_purchases
  from vora_clients c
  join vora_sales s on s.client_id = c.id and s.user_id = auth.uid()
  where c.user_id = auth.uid()
  group by c.id, c.name, c.phone
  order by total_paid desc
  limit least(greatest(coalesce(p_limit, 10), 1), 100);
$function$;

create or replace function public.get_delinquent_clients(p_user_id uuid, p_limit integer default 10)
returns table(client_id uuid, client_name text, client_phone text, overdue_amount numeric, overdue_count bigint)
language sql
stable
security invoker
set search_path = public, pg_temp
as $function$
  select
    c.id   as client_id,
    c.name as client_name,
    c.phone as client_phone,
    coalesce(sum(r.amount_due - coalesce(r.amount_paid, 0)), 0) as overdue_amount,
    count(r.id) as overdue_count
  from vora_receivables r
  join vora_sales s   on s.id = r.sale_id and s.user_id = auth.uid()
  join vora_clients c on c.id = s.client_id and c.user_id = auth.uid()
  where r.user_id = auth.uid()
    and (
      (r.status <> 'paid' and r.due_date < current_date)
      or (r.status = 'paid' and r.payment_date is not null and r.payment_date > r.due_date)
    )
  group by c.id, c.name, c.phone
  having coalesce(sum(r.amount_due - coalesce(r.amount_paid, 0)), 0) > 0
  order by overdue_amount desc
  limit least(greatest(coalesce(p_limit, 10), 1), 100);
$function$;

-- 9.5 Gatilho de updated_at: só fixa o search_path ---------------------------
alter function public.update_updated_at_column() set search_path = public, pg_temp;

-- 9.6 Função legada do Lever: recebia p_owner_id do cliente e é SECURITY
--     DEFINER. Fica sem search_path solto e sem EXECUTE para ninguém do app
--     (o revoke geral está na seção 10). Não é apagada agora.
do $$
begin
  if to_regprocedure('public.create_workspace_for_user(text,uuid,text,integer,integer)') is not null then
    alter function public.create_workspace_for_user(text, uuid, text, integer, integer)
      set search_path = public, pg_temp;
  end if;
end $$;

-- =====================================================================
-- 10. GRANTS — anon sem nada; authenticated só o necessário
-- =====================================================================

-- 10.1 anon: nenhum privilégio em tabela, sequência ou função de public ------
revoke all on all tables    in schema public from anon;
revoke all on all sequences in schema public from anon;

-- 10.2 authenticated: sem TRUNCATE (ignora RLS), REFERENCES e TRIGGER --------
revoke truncate, references, trigger on all tables in schema public from authenticated;

-- 10.3 Funções: tira o EXECUTE implícito de PUBLIC e o de anon em todas as
--      funções próprias do schema (não mexe em função de extensão). O grant
--      de authenticated em função criada por outra migração é preservado.
do $$
declare
  f record;
begin
  for f in
    select p.oid::regprocedure as assinatura
      from pg_proc p
     where p.pronamespace = 'public'::regnamespace
       and not exists (
         select 1 from pg_depend d
          where d.objid = p.oid and d.deptype = 'e'
       )
  loop
    execute format('revoke all on function %s from public, anon', f.assinatura);
  end loop;

  -- Funções que o app não chama direto: gatilhos e o legado do Lever.
  revoke all on function public.update_updated_at_column()     from authenticated;
  revoke all on function public.vora_profiles_protege_papel()  from authenticated;
  if to_regprocedure('public.create_workspace_for_user(text,uuid,text,integer,integer)') is not null then
    revoke all on function public.create_workspace_for_user(text, uuid, text, integer, integer) from authenticated;
  end if;
end $$;

grant execute on function public.vora_is_admin() to authenticated;
grant execute on function public.create_sale_with_receivables(uuid, uuid, text, text, numeric, numeric, integer, text, jsonb, jsonb) to authenticated;
grant execute on function public.delete_sale_atomic(uuid, uuid) to authenticated;
grant execute on function public.bulk_add_to_inventory(jsonb) to authenticated;
grant execute on function public.get_top_products(uuid, integer) to authenticated;
grant execute on function public.get_top_clients(uuid, integer) to authenticated;
grant execute on function public.get_delinquent_clients(uuid, integer) to authenticated;

-- 10.4 Padrão para o que for criado daqui em diante (pelo papel postgres) ----
alter default privileges for role postgres in schema public revoke all on tables    from anon;
alter default privileges for role postgres in schema public revoke all on sequences from anon;
alter default privileges for role postgres in schema public revoke all on functions from anon;
alter default privileges for role postgres in schema public
  revoke truncate, references, trigger on tables from authenticated;
-- EXECUTE implícito de PUBLIC é um default global do Postgres: só sai sem
-- "in schema". Vale para funções novas criadas pelo papel postgres.
alter default privileges for role postgres revoke execute on functions from public;

-- Avisa o PostgREST para recarregar o schema (coluna nova, grants, funções)
notify pgrst, 'reload schema';

commit;
