-- Pôr mais produto numa venda já lançada. Numa transação só: itens, baixa de estoque, total da venda
-- e o dinheiro do acréscimo (entra no caixa se pago agora, ou vira uma parcela nova se ficar fiado).

create or replace function public.vora_adicionar_itens_venda(
  p_sale_id uuid,
  p_items jsonb,
  p_payment_method text,
  p_due_date date default null
)
returns void
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_uid uuid := auth.uid();
  v_sale public.vora_sales%rowtype;
  v_client_name text;
  v_fiado boolean := p_payment_method = 'fiado';
  v_item jsonb;
  v_nome text;
  v_qtd integer;
  v_preco numeric;
  v_inventory_id uuid;
  v_master_id uuid;
  v_estoque integer;
  v_custo numeric;
  v_acrescimo numeric := 0;
  v_resumo text := '';
  v_num integer;
begin
  if v_uid is null then
    raise exception 'Sessão expirada. Entre de novo.' using errcode = '28000';
  end if;
  if coalesce(p_payment_method, '') not in ('dinheiro', 'pix', 'debito', 'credito', 'fiado') then
    raise exception 'Escolha como ela vai pagar o que foi acrescentado.';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Escolha pelo menos um produto.';
  end if;

  select * into v_sale from public.vora_sales where id = p_sale_id and user_id = v_uid for update;
  if not found then
    raise exception 'Venda não encontrada.';
  end if;
  if v_sale.status <> 'active' then
    raise exception 'Venda cancelada não pode receber produto.';
  end if;
  if v_sale.client_id is not null then
    select name into v_client_name from public.vora_clients where id = v_sale.client_id and user_id = v_uid;
  end if;
  if v_fiado then
    if v_sale.client_id is null then
      raise exception 'Venda sem cliente não pode ficar fiado.';
    end if;
    if p_due_date is null or p_due_date < public.vora_hoje() or p_due_date > public.vora_hoje() + 365 then
      raise exception 'Escolha quando ela vai pagar o acréscimo, de hoje até um ano.';
    end if;
  end if;

  for v_item in
    select e.value from jsonb_array_elements(p_items) e order by e.value->>'inventory_id' nulls last
  loop
    v_nome := btrim(coalesce(v_item->>'name', ''));
    v_qtd := (v_item->>'quantity')::integer;
    v_preco := (v_item->>'unit_price')::numeric;
    v_inventory_id := nullif(v_item->>'inventory_id', '')::uuid;
    v_master_id := null;
    v_custo := coalesce(nullif(v_item->>'cost_price', '')::numeric, 0);

    if v_nome = '' then raise exception 'Item sem nome.'; end if;
    if v_qtd is null or v_qtd <= 0 then raise exception 'Quantidade inválida no item %.', v_nome; end if;
    if v_preco is null or v_preco <= 0 then raise exception 'Preço inválido no item %.', v_nome; end if;
    if v_custo < 0 then raise exception 'Custo inválido no item %.', v_nome; end if;

    if v_inventory_id is not null then
      select quantity, cost_price, master_product_id into v_estoque, v_custo, v_master_id
        from public.vora_inventory
       where id = v_inventory_id and user_id = v_uid
         for update;
      if not found then raise exception 'Item de estoque não encontrado: %.', v_nome; end if;
      if v_estoque < v_qtd then
        raise exception 'Estoque insuficiente para % (disponível: %).', v_nome, v_estoque;
      end if;
      update public.vora_inventory set quantity = quantity - v_qtd, updated_at = now() where id = v_inventory_id;
      insert into public.vora_inventory_movements (user_id, inventory_id, kind, quantity_delta, unit_cost, sale_id, reason)
      values (v_uid, v_inventory_id, 'saida_venda', -v_qtd, v_custo, p_sale_id, 'Venda #' || v_sale.display_id || ' (acréscimo)');
    end if;

    insert into public.vora_sale_items
      (user_id, sale_id, product_id, inventory_id, name, quantity, unit_price, cost_price, needs_ordering)
    values
      (v_uid, p_sale_id, v_master_id, v_inventory_id, v_nome, v_qtd, v_preco, v_custo, v_inventory_id is null);

    v_acrescimo := v_acrescimo + round(v_qtd * v_preco, 2);
    v_resumo := v_resumo || case when v_resumo = '' then '' else ', ' end || v_nome;
  end loop;

  if v_fiado then
    select coalesce(max(installment_number), 0) + 1 into v_num from public.vora_receivables where sale_id = p_sale_id;
    insert into public.vora_receivables
      (user_id, sale_id, client_id, client_name, products, amount_due, due_date, original_due_date, installment_number, status, notes)
    values
      (v_uid, p_sale_id, v_sale.client_id, v_client_name, v_resumo, v_acrescimo, p_due_date, p_due_date, v_num, 'pending',
       'Acréscimo na venda #' || v_sale.display_id);
    update public.vora_sales
       set total_amount = total_amount + v_acrescimo,
           paid = false,
           installments = (select count(*) from public.vora_receivables where sale_id = p_sale_id and status <> 'cancelled')
     where id = p_sale_id;
  else
    insert into public.vora_financial_entries
      (user_id, type, category, description, amount, payment_method, card_fee_percent, net_amount, entry_date, sale_id, source)
    values
      (v_uid, 'income', 'venda_produto', 'Acréscimo na venda #' || v_sale.display_id || ' - ' || coalesce(v_client_name, 'Avulso'),
       v_acrescimo, p_payment_method, 0, v_acrescimo, public.vora_hoje(), p_sale_id, 'venda');
    update public.vora_sales set total_amount = total_amount + v_acrescimo where id = p_sale_id;
  end if;
end;
$function$;

revoke all on function public.vora_adicionar_itens_venda(uuid, jsonb, text, date) from public, anon;
grant execute on function public.vora_adicionar_itens_venda(uuid, jsonb, text, date) to authenticated;
