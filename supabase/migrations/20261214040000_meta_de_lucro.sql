-- Meta de lucro do mês (separada da meta de vendas). O Início divide o que falta pelos dias úteis (segunda a sexta).
alter table public.vora_profiles
  add column if not exists monthly_profit_goal numeric(12,2);
alter table public.vora_profiles drop constraint if exists vora_profiles_meta_lucro_valida;
alter table public.vora_profiles add constraint vora_profiles_meta_lucro_valida
  check (monthly_profit_goal is null or (monthly_profit_goal >= 0 and monthly_profit_goal <= 9999999.99));
