# RotinaLab

App pessoal de rotina saudável (app web instalável no iPhone).

- Nenhum dado pessoal fica neste repositório: tudo é cadastrado dentro do app e fica no banco de dados, protegido por login.
- A chave do Supabase em `config.js` é a chave **pública** (anon), feita pra ficar no navegador. O banco só libera os dados para a conta dona (regras em `supabase/setup.sql`).
- O nome do app fica em `config.js` (e no `manifest.webmanifest`).
