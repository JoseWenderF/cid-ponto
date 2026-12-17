# CID · Ponto e Relatórios

App web (React + TypeScript + Vite) para os monitores do Centro de Inclusão Digital da UFAL baterem o ponto
com verificação de localização e entregarem o relatório mensal. A coordenação acompanha horas, relatórios e
pode fechar pontos esquecidos e ajustar as horas pagas.

## Como rodar
1. Crie um projeto no [Supabase](https://supabase.com) e rode `supabase/schema.sql` no SQL Editor.
2. Copie `.env.example` para `.env` e preencha a URL e a chave anon do projeto.
3. `npm install` e `npm run dev`.

Para tornar alguém coordenador: `update profiles set role = 'coordenador' where email = '...';`

## Deploy
Importe o repositório na Vercel e defina `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY`.
