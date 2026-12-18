-- Edição completa de uma venda já lançada.
-- Muda itens (quantidade, preço, custo, remover, adicionar), forma de pagamento, desconto.
-- Dinheiro já recebido é preservado. O saldo restante vira parcelas novas ou entrada no caixa.

create or replace function public.vora_editar_venda(
  p_sale_id uuid,
  p_items jsonb,
  p_payment_method text,
  p_discount numeric default 0,
  p_installments jsonb default null,
  p_down_payment numeric default 0,
  p_down_payment_method text default null,
  p_notes text default null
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
  v_fiado boolean := (p_payment_method = 'fiado');
  v_item jsonb;
  v_old record;
  v_nome text;
  v_qtd integer;
  v_preco numeric;
  v_inventory_id uuid;
  v_master_id uuid;
  v_estoque integer;
  v_custo numeric;
  v_subtotal numeric;
  v_total numeric;
  v_discount numeric := round(coalesce(p_discount, 0), 2);
  v_down numeric := round(coalesce(p_down_payment, 0), 2);
  v_resumo text := '';
  v_ja_recebido numeric;
  v_saldo numeric;
  v_soma_parcelas numeric;
  v_qtd_parcelas integer := 0;
  v_parcela_invalida boolean;
  v_parcela jsonb;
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

  -- 1. Travar a venda
  select * into v_sale from public.vora_sales where id = p_sale_id and user_id = v_uid for update;
  if not found then
    raise exception 'Venda não encontrada.';
  end if;
  if v_sale.status <> 'active' then
    raise exception 'Venda cancelada não pode ser editada.';
  end if;

  if v_sale.client_id is not null then
    select name into v_client_name from public.vora_clients where id = v_sale.client_id and user_id = v_uid;
  end if;
  if v_fiado and v_sale.client_id is null then
    raise exception 'Venda sem cliente não pode ficar fiado.';
  end if;

  -- 2. Devolver estoque de TODOS os itens antigos
  for v_old in
    select si.inventory_id, si.quantity, si.cost_price
      from public.vora_sale_items si
     where si.sale_id = p_sale_id and si.inventory_id is not null
     order by si.inventory_id
  loop
    update public.vora_inventory set quantity = quantity + v_old.quantity, updated_at = now()
     where id = v_old.inventory_id;
    insert into public.vora_inventory_movements (user_id, inventory_id, kind, quantity_delta, unit_cost, sale_id, reason)
    values (v_uid, v_old.inventory_id, 'estorno_edicao', v_old.quantity, v_old.cost_price, p_sale_id,
            'Edição da venda #' || v_sale.display_id);
  end loop;

  -- 3. Apagar itens antigos
  delete from public.vora_sale_items where sale_id = p_sale_id;

  -- 4. Inserir novos itens e baixar estoque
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
    if v_preco is null or v_preco < 0 then raise exception 'Preço inválido no item %.', v_nome; end if;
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
      values (v_uid, v_inventory_id, 'saida_venda', -v_qtd, v_custo, p_sale_id, 'Edição da venda #' || v_sale.display_id);
    end if;

    insert into public.vora_sale_items
      (user_id, sale_id, product_id, inventory_id, name, quantity, unit_price, cost_price, needs_ordering)
    values
      (v_uid, p_sale_id, v_master_id, v_inventory_id, v_nome, v_qtd, v_preco, v_custo, v_inventory_id is null);

    v_resumo := v_resumo || case when v_resumo = '' then '' else ', ' end || v_nome;
  end loop;

  -- 5. Calcular novo total
  select round(sum((e.value->>'quantity')::integer * (e.value->>'unit_price')::numeric), 2)
    into v_subtotal
    from jsonb_array_elements(p_items) e;
  if v_subtotal is null or v_subtotal <= 0 then
    raise exception 'O total da venda deve ser maior que zero.';
  end if;
  if v_discount < 0 or v_discount > v_subtotal then
    raise exception 'Desconto inválido.';
  end if;
  v_total := v_subtotal - v_discount;
  if v_total <= 0 then
    raise exception 'O total da venda deve ser maior que zero.';
  end if;

  -- 6. Quanto já entrou no caixa desta venda (tudo que foi recebido de verdade)
  select coalesce(sum(e.amount), 0) into v_ja_recebido
    from public.vora_financial_entries e
   where e.sale_id = p_sale_id and e.type = 'income';

  v_saldo := v_total - v_ja_recebido;

  -- 7. Cancelar todas as parcelas pendentes (pagas ficam intactas)
  update public.vora_receivables
     set status = 'cancelled', updated_at = now()
   where sale_id = p_sale_id and status = 'pending';

  -- 8. Remover lançamentos de receita que NÃO vieram de recebimento de parcela
  --    (ou seja, o lançamento direto da venda à vista e a entrada do fiado)
  --    Recebimentos de parcela ficam porque são dinheiro real que entrou.
  delete from public.vora_financial_entries
   where sale_id = p_sale_id and type = 'income'
     and source in ('venda', 'entrada_fiado');

  -- Recalcular o que já entrou (agora só recebimentos de parcela)
  select coalesce(sum(e.amount), 0) into v_ja_recebido
    from public.vora_financial_entries e
   where e.sale_id = p_sale_id and e.type = 'income';

  v_saldo := v_total - v_ja_recebido;

  -- 9. Montar o novo lado financeiro
  if v_fiado then
    -- Entrada (se houver)
    if v_down > 0 then
      if v_down >= v_total then
        raise exception 'A entrada deve ser menor que o total da venda.';
      end if;
      if coalesce(btrim(p_down_payment_method), '') = '' or p_down_payment_method = 'fiado' then
        raise exception 'Informe como a entrada foi paga.';
      end if;
      insert into public.vora_financial_entries
        (user_id, type, category, description, amount, payment_method, net_amount, entry_date, sale_id, source)
      values
        (v_uid, 'income', 'entrada_fiado', 'Entrada da venda #' || v_sale.display_id || ' - ' || v_client_name,
         v_down, p_down_payment_method, v_down, public.vora_hoje(), p_sale_id, 'entrada_fiado');
      v_saldo := v_saldo - v_down;
    end if;

    -- Parcelas para o saldo restante
    if v_saldo > 0 then
      if p_installments is null or jsonb_typeof(p_installments) <> 'array' or jsonb_array_length(p_installments) = 0 then
        raise exception 'Informe as parcelas para o valor restante.';
      end if;

      select round(sum((e.value->>'amount')::numeric), 2), count(*),
             bool_or(coalesce((e.value->>'amount')::numeric, 0) <= 0 or (e.value->>'due_date') is null)
        into v_soma_parcelas, v_qtd_parcelas, v_parcela_invalida
        from jsonb_array_elements(p_installments) e;

      if v_parcela_invalida then
        raise exception 'Toda parcela precisa de vencimento e de valor maior que zero.';
      end if;
      if abs(v_soma_parcelas - v_saldo) > 0.02 then
        raise exception 'A soma das parcelas (%) não fecha com o saldo (%).', v_soma_parcelas, v_saldo;
      end if;

      for v_parcela in
        select e.value from jsonb_array_elements(p_installments) e order by (e.value->>'due_date')::date
      loop
        v_num := v_num + 1;
        insert into public.vora_receivables
          (user_id, sale_id, client_id, client_name, products, amount_due, due_date, original_due_date,
           installment_number, status)
        values
          (v_uid, p_sale_id, v_sale.client_id, v_client_name, v_resumo,
           round((v_parcela->>'amount')::numeric, 2), (v_parcela->>'due_date')::date,
           (v_parcela->>'due_date')::date, v_num, 'pending');
      end loop;
    end if;

    update public.vora_sales
       set total_amount = v_total,
           payment_method = p_payment_method,
           discount = v_discount,
           installments = v_qtd_parcelas,
           down_payment = v_down,
           down_payment_method = case when v_down > 0 then p_down_payment_method end,
           paid = (v_saldo <= 0),
           notes = nullif(btrim(coalesce(p_notes, '')), ''),
           first_installment_date = (select min(due_date) from public.vora_receivables where sale_id = p_sale_id and status = 'pending')
     where id = p_sale_id;

  else
    -- Venda à vista: se tem saldo, registrar como receita
    if v_saldo > 0 then
      insert into public.vora_financial_entries
        (user_id, type, category, description, amount, payment_method, net_amount, entry_date, sale_id, source)
      values
        (v_uid, 'income', 'venda_produto', 'Venda #' || v_sale.display_id || ' - ' || coalesce(v_client_name, 'Avulso'),
         v_saldo, p_payment_method, v_saldo, public.vora_hoje(), p_sale_id, 'venda');
    end if;

    -- Se sobrou crédito (já recebeu mais do que o novo total), devolver
    if v_saldo < 0 then
      insert into public.vora_financial_entries
        (user_id, type, category, description, amount, net_amount, entry_date, sale_id, source)
      values
        (v_uid, 'expense', 'estorno_venda', 'Crédito por edição da venda #' || v_sale.display_id,
         abs(v_saldo), abs(v_saldo), public.vora_hoje(), p_sale_id, 'estorno');
    end if;

    update public.vora_sales
       set total_amount = v_total,
           payment_method = p_payment_method,
           discount = v_discount,
           installments = 1,
           down_payment = 0,
           down_payment_method = null,
           paid = true,
           notes = nullif(btrim(coalesce(p_notes, '')), ''),
           first_installment_date = null
     where id = p_sale_id;
  end if;
end;
$function$;

revoke all on function public.vora_editar_venda(uuid, jsonb, text, numeric, jsonb, numeric, text, text) from public, anon;
grant execute on function public.vora_editar_venda(uuid, jsonb, text, numeric, jsonb, numeric, text, text) to authenticated;
