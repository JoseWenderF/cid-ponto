-- Dados de demonstração. Rode DEPOIS de criar as contas:
--   coordenacao@cid.demo, ana.monitora@cid.demo, bruno.monitor@cid.demo
do $$
declare
  coord uuid := (select id from auth.users where email = 'coordenacao@cid.demo');
  ana uuid := (select id from auth.users where email = 'ana.monitora@cid.demo');
  bruno uuid := (select id from auth.users where email = 'bruno.monitor@cid.demo');
  d date;
  i int := 0;
begin
  update public.profiles set role = 'coordenador', nome = 'Coordenação CID' where id = coord;
  update public.profiles set nome = 'Ana Beatriz Lima', matricula = '22110345', curso = 'Ciência da Computação' where id = ana;
  update public.profiles set nome = 'Bruno Henrique Souza', matricula = '23210987', curso = 'Sistemas de Informação' where id = bruno;

  delete from public.pontos where monitor_id in (ana, bruno);
  -- últimos 20 dias úteis: turnos de 4h (08h–12h para Ana, 13h–17h para Bruno), horário de Maceió
  for d in select g::date from generate_series(current_date - 27, current_date - 1, interval '1 day') g loop
    if extract(isodow from d) < 6 then
      i := i + 1;
      insert into public.pontos (monitor_id, entrada, saida, entrada_dist_m, saida_dist_m)
      values (ana, (d + time '08:02' + (i % 5) * interval '3 min') at time zone 'America/Maceio',
                   (d + time '12:01' + (i % 4) * interval '4 min') at time zone 'America/Maceio', 20 + i % 30, 15 + i % 25);
      if i % 3 <> 0 then
        insert into public.pontos (monitor_id, entrada, saida, entrada_dist_m, saida_dist_m)
        values (bruno, (d + time '13:05' + (i % 3) * interval '5 min') at time zone 'America/Maceio',
                       (d + time '17:00' + (i % 5) * interval '2 min') at time zone 'America/Maceio', 40 + i % 20, 35 + i % 30);
      end if;
    end if;
  end loop;
  -- ponto esquecido aberto (para testar "Fechar ponto")
  insert into public.pontos (monitor_id, entrada, entrada_dist_m)
  values (bruno, (current_date - 1 + time '18:10') at time zone 'America/Maceio', 52)
  on conflict do nothing;

  insert into public.relatorios (monitor_id, mes, texto, enviado_em)
  values (ana, to_char((now() at time zone 'America/Maceio') - interval '1 month', 'YYYY-MM'),
    E'Neste mês atendi 38 pessoas no laboratório, principalmente com cadastro no gov.br e uso do e-mail.\n\nConduzi duas oficinas de introdução ao computador para a comunidade (12 participantes) e ajudei na manutenção de 4 máquinas.\n\nDificuldade: a impressora da sala 2 continua sem toner.',
    now() - interval '10 days')
  on conflict (monitor_id, mes) do nothing;
end $$;
