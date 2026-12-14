-- Código das planilhas de origem da cliente (antes ficava como [planilha:ID] dentro da anotação).
-- Serve só para a importação não duplicar cliente; a Renata não vê.
alter table public.vora_clients add column if not exists planilha_ids text[] not null default '{}';
