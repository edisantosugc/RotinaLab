/* =========================================================================
   CONFIGURAÇÃO DO APP (o único lugar pra trocar nome e conexão)

   - nome: aparece no login, no título da aba e na figurinha. Pra trocar o
     nome do app, mude só aqui (e o "name" do manifest.webmanifest).
   - supabaseUrl / supabaseChave: endereço do projeto Supabase do app e a
     chave PÚBLICA ("anon" / "publishable"). Essa chave foi feita pra ficar
     no navegador: sozinha ela não lê nada, porque o banco só libera os dados
     pra conta logada (regras de proteção em supabase/setup.sql).
     NUNCA coloque aqui a chave "service_role" / "secret".
   ========================================================================= */
window.APP = {
  nome: "RotinaLab",
  frase: "sua rotina, um dia de cada vez",
  supabaseUrl: "https://xyfgqoyeqmrungupkbbh.supabase.co",
  supabaseChave: "sb_publishable_cyW5ywMFLo2Ai21Q5_NfCw_WJ5RzrES"  // chave pública (publishable)
};
