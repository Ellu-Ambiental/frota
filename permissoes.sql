-- Libera as tabelas da frota para usuários logados (corrige "permission denied for table frota_veiculos")
grant usage on schema public to authenticated;
grant select, insert, update, delete on public.frota_veiculos  to authenticated;
grant select, insert                 on public.frota_vistorias to authenticated;
