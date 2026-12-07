-- Clientes que pausaram o serviço por decisão própria.
-- service_status: 'Ativo' (padrão) ou 'Pausado'. Clientes pausados:
--   * saem da varredura diária da Alien Max (sem alertas de "anúncios parados" / "limite de gasto");
--   * recebem, toda segunda, um e-mail de follow-up (no lugar do lembrete de anúncios parados),
--     um por endereço de e-mail (clientes com o mesmo e-mail recebem um só).
-- Nada é apagado: para voltar, basta marcar o cliente como 'Ativo'.

alter table public.companies add column if not exists service_status text not null default 'Ativo';
alter table public.companies add column if not exists paused_at date;
alter table public.companies add column if not exists pause_note text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'companies_service_status_check') then
    alter table public.companies
      add constraint companies_service_status_check check (service_status in ('Ativo', 'Pausado'));
  end if;
end $$;

-- Clientes que avisaram a pausa em dez/2026.
update public.companies
   set service_status = 'Pausado', paused_at = coalesce(paused_at, current_date), updated_at = now()
 where coalesce(trade_name, name) ilike any (array[
   '%Andrade Monteiro%',
   '%Bambu Dourado%',
   '%Henrique Food%',
   '%Rede OLT%'
 ]);

-- As ações pendentes da Alien Max desses clientes saem da Central do Dia (ficam no histórico).
update public.alien_max_insights
   set status = 'EXPIRED', updated_at = now()
 where status = 'PENDING'
   and company_id in (select id from public.companies where service_status = 'Pausado');

-- Conferência: deve listar os 4 clientes.
select coalesce(trade_name, name) as cliente, email, service_status, paused_at
  from public.companies
 where service_status = 'Pausado'
 order by 1;
