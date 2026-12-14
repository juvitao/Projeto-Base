-- Reparcelamento: o saldo de uma cobrança em aberto vira N parcelas mensais.
-- As parcelas novas ficam ligadas por renegotiation_id. Reagendar uma delas empurra
-- as seguintes do mesmo grupo pelo mesmo número de dias, para nunca cobrar a 2ª antes da 1ª.

alter table public.vora_receivables
  add column if not exists renegotiation_id uuid;

create index if not exists vora_receivables_renegociacao_idx
  on public.vora_receivables (renegotiation_id) where renegotiation_id is not null;

create or replace function public.vora_reparcelar(
  p_receivable_ids uuid[],
  p_parcelas integer,
  p_primeiro_vencimento date,
  p_reason text
)
returns uuid
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_uid uuid := auth.uid();
  v_rec record;
  v_saldo numeric := 0;
  v_cada numeric;
  v_grupo uuid := gen_random_uuid();
  v_motivo text := btrim(coalesce(p_reason, ''));
  v_client uuid;
  v_client_name text;
  v_produtos text;
  v_vendas uuid[];
  v_qtd integer := 0;
  v_sem_venda integer := 0;
  i integer;
begin
  if v_uid is null then
    raise exception 'Sessão expirada. Entre de novo.' using errcode = '28000';
  end if;
  if p_parcelas is null or p_parcelas < 1 or p_parcelas > 24 then
    raise exception 'Reparcele entre 1 e 24 vezes.';
  end if;
  if p_primeiro_vencimento is null
     or p_primeiro_vencimento < public.vora_hoje()
     or p_primeiro_vencimento > public.vora_hoje() + 365 then
    raise exception 'Escolha a data da primeira parcela, de hoje até um ano.';
  end if;
  if length(v_motivo) < 3 then
    raise exception 'Escreva o que vocês combinaram.';
  end if;
  if p_receivable_ids is null or cardinality(p_receivable_ids) = 0 then
    raise exception 'Escolha o que vai ser reparcelado.';
  end if;

  -- Trava e confere todas: da mesma dona, em aberto e da mesma cliente.
  for v_rec in
    select * from public.vora_receivables
     where id = any(p_receivable_ids) and user_id = v_uid
     order by due_date
       for update
  loop
    if v_rec.status <> 'pending' then
      raise exception 'Só dá para reparcelar cobrança em aberto.';
    end if;
    if v_qtd = 0 then
      v_client := v_rec.client_id; v_client_name := v_rec.client_name;
    elsif v_rec.client_id is distinct from v_client then
      raise exception 'Só dá para juntar cobranças da mesma cliente.';
    end if;
    v_qtd := v_qtd + 1;
    v_saldo := v_saldo + (v_rec.amount_due - v_rec.amount_paid);
    v_produtos := concat_ws(', ', v_produtos, nullif(v_rec.products, ''));
    if v_rec.sale_id is null then
      v_sem_venda := v_sem_venda + 1;
    elsif not (v_rec.sale_id = any(coalesce(v_vendas, '{}'))) then
      v_vendas := array_append(v_vendas, v_rec.sale_id);
    end if;

    -- A cobrança antiga fecha: o que já foi pago fica como pago; o resto vai para as parcelas novas.
    if v_rec.amount_paid > 0 then
      update public.vora_receivables
         set amount_due = amount_paid, status = 'paid',
             notes = concat_ws(' ', notes, '[Saldo reparcelado]'), updated_at = now()
       where id = v_rec.id;
    else
      update public.vora_receivables
         set status = 'cancelled', notes = concat_ws(' ', notes, '[Reparcelada]'), updated_at = now()
       where id = v_rec.id;
    end if;
  end loop;

  if v_qtd <> cardinality(p_receivable_ids) then
    raise exception 'Cobrança não encontrada.';
  end if;
  v_saldo := round(v_saldo, 2);
  if v_saldo <= 0 then
    raise exception 'Essas cobranças não têm saldo.';
  end if;
  v_cada := trunc(v_saldo / p_parcelas, 2);
  if v_cada <= 0 then
    raise exception 'Valor pequeno demais para tantas parcelas.';
  end if;

  for i in 1..p_parcelas loop
    insert into public.vora_receivables
      (user_id, client_id, client_name, products, sale_id, amount_due, due_date, status,
       installment_number, renegotiation_id, notes)
    values
      (v_uid, v_client, v_client_name, left(v_produtos, 2000),
       -- Fica ligada à venda só quando tudo veio de uma venda só.
       case when cardinality(coalesce(v_vendas, '{}')) = 1 and v_sem_venda = 0 then v_vendas[1] end,
       case when i = p_parcelas then v_saldo - v_cada * (p_parcelas - 1) else v_cada end,
       (p_primeiro_vencimento + make_interval(months => i - 1))::date,
       'pending', i, v_grupo,
       'Reparcelamento ' || i || '/' || p_parcelas || ': ' || v_motivo);
  end loop;

  return v_grupo;
end;
$function$;

drop function if exists public.vora_reparcelar(uuid, integer, date, text);
revoke all on function public.vora_reparcelar(uuid[], integer, date, text) from public, anon;
grant execute on function public.vora_reparcelar(uuid[], integer, date, text) to authenticated;

-- Reagendar: igual a antes, e agora empurra as parcelas seguintes do mesmo reparcelamento.
create or replace function public.vora_adiar_parcela(p_receivable_id uuid, p_days integer, p_reason text)
returns date
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_uid uuid := auth.uid();
  v_rec public.vora_receivables%rowtype;
  v_nova date;
  v_delta integer;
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
  v_delta := v_nova - v_rec.due_date;

  insert into public.vora_receivable_deferrals (user_id, receivable_id, previous_due_date, new_due_date, days, reason)
  values (v_uid, v_rec.id, v_rec.due_date, v_nova, p_days, btrim(p_reason));

  update public.vora_receivables set due_date = v_nova, updated_at = now() where id = v_rec.id;

  if v_rec.renegotiation_id is not null and v_delta > 0 then
    insert into public.vora_receivable_deferrals (user_id, receivable_id, previous_due_date, new_due_date, days, reason)
    select v_uid, r.id, r.due_date, r.due_date + v_delta, least(v_delta, 365),
           'Andou junto com a parcela ' || v_rec.installment_number || ': ' || btrim(p_reason)
      from public.vora_receivables r
     where r.renegotiation_id = v_rec.renegotiation_id and r.user_id = v_uid
       and r.status = 'pending' and r.installment_number > v_rec.installment_number;

    update public.vora_receivables r
       set due_date = r.due_date + v_delta, updated_at = now()
     where r.renegotiation_id = v_rec.renegotiation_id and r.user_id = v_uid
       and r.status = 'pending' and r.installment_number > v_rec.installment_number;
  end if;

  return v_nova;
end;
$function$;
