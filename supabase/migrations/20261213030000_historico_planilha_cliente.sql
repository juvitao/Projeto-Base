-- Histórico de compras de antes do sistema (vindo das planilhas antigas).
-- Não é venda nem caixa: só serve para ela saber quanto cada cliente já comprou e pagou.
alter table public.vora_clients
  add column if not exists historico_comprado numeric(12,2) not null default 0,
  add column if not exists historico_pago numeric(12,2) not null default 0;

alter table public.vora_clients
  drop constraint if exists vora_clients_historico_nao_negativo;
alter table public.vora_clients
  add constraint vora_clients_historico_nao_negativo
  check (historico_comprado >= 0 and historico_pago >= 0);
