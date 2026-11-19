-- Eliminar trigger problemoso que escribía columnas inexistentes en rooster_interno
drop trigger if exists trigger_sync_eod_to_rooster on public.eod_minute_residencial;
drop function if exists public.sync_eod_to_rooster();
