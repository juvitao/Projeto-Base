-- Custo do produto vendido fora do estoque: digitado na venda ou preenchido depois.
-- Custo 0 continua significando "falta o custo" (vora_sales_view.items_without_cost).

CREATE OR REPLACE FUNCTION public.vora_criar_venda(p_client_id uuid, p_sale_date timestamp with time zone, p_payment_method text, p_discount numeric, p_items jsonb, p_installments jsonb DEFAULT '[]'::jsonb, p_down_payment numeric DEFAULT 0, p_down_payment_method text DEFAULT NULL::text, p_card_fee_percent numeric DEFAULT 0, p_notes text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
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
    v_custo := coalesce(nullif(v_item->>'cost_price', '')::numeric, 0);
    if v_custo < 0 then
      raise exception 'Custo inválido no item %.', v_nome;
    end if;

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
$function$
;

create or replace function public.vora_definir_custo_item(p_item_id uuid, p_cost numeric)
returns void
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'Sessão expirada. Entre de novo.' using errcode = '28000';
  end if;
  if p_cost is null or p_cost <= 0 or p_cost > 1000000 then
    raise exception 'Informe quanto você pagou em cada.';
  end if;
  update public.vora_sale_items
     set cost_price = round(p_cost, 2)
   where id = p_item_id and user_id = v_uid;
  if not found then
    raise exception 'Item da venda não encontrado.';
  end if;
end;
$function$;

revoke all on function public.vora_definir_custo_item(uuid, numeric) from public, anon;
grant execute on function public.vora_definir_custo_item(uuid, numeric) to authenticated;
