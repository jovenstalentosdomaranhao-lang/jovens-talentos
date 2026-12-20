-- Confere um banco restaurado a partir do backup. Para no primeiro problema
-- (psql -v ON_ERROR_STOP=1) e, se estiver tudo certo, mostra um resumo.
\set QUIET on
\pset footer off

DO $$
DECLARE
  n int;
BEGIN
  SELECT count(*) INTO n FROM information_schema.tables
  WHERE table_schema = 'public' AND table_type = 'BASE TABLE' AND table_name IN (
    'user', 'session', 'account', 'verification',
    'nivel', 'disciplina', 'aluno', 'matricula_nivel', 'aula', 'presenca',
    'simulado', 'resultado', 'pontuacao_questao', 'historico');
  IF n <> 14 THEN RAISE EXCEPTION 'Esperava 14 tabelas, encontrei %', n; END IF;

  SELECT count(*) INTO n FROM information_schema.views
  WHERE table_schema = 'public' AND table_name IN ('v_frequencia_aluno', 'v_desempenho_aluno', 'v_alertas');
  IF n <> 3 THEN RAISE EXCEPTION 'Esperava 3 views, encontrei %', n; END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'matricula_sem_sobreposicao') THEN
    RAISE EXCEPTION 'A regra de níveis sobrepostos (btree_gist) não foi restaurada';
  END IF;

  IF (SELECT count(*) FROM nivel) <> 3 THEN RAISE EXCEPTION 'A tabela nivel não tem os 3 níveis'; END IF;
  IF (SELECT count(*) FROM disciplina) <> 4 THEN RAISE EXCEPTION 'A tabela disciplina não tem as 4 disciplinas'; END IF;
  -- Antes do primeiro cadastro o banco está vazio, e isso não é erro.
  IF NOT EXISTS (SELECT 1 FROM "user") THEN
    RAISE WARNING 'Banco ainda sem usuários: normal só antes de o site entrar em uso';
  ELSIF NOT EXISTS (SELECT 1 FROM "user" WHERE role = 'admin' AND NOT banned) THEN
    RAISE EXCEPTION 'Nenhum administrador ativo no backup';
  END IF;

  -- As views precisam rodar (dependem das funções e tipos restaurados).
  PERFORM count(*) FROM v_frequencia_aluno;
  PERFORM count(*) FROM v_desempenho_aluno;
  PERFORM count(*) FROM v_alertas;
END $$;

\echo 'Estrutura OK: 14 tabelas, 3 views e as regras do banco.'
\echo ''
SELECT tabela, linhas FROM (
  SELECT 1 AS o, 'usuários' AS tabela, count(*) AS linhas FROM "user"
  UNION ALL SELECT 2, 'alunos', count(*) FROM aluno
  UNION ALL SELECT 3, 'aulas', count(*) FROM aula
  UNION ALL SELECT 4, 'presenças', count(*) FROM presenca
  UNION ALL SELECT 5, 'simulados', count(*) FROM simulado
  UNION ALL SELECT 6, 'resultados', count(*) FROM resultado
  UNION ALL SELECT 7, 'histórico', count(*) FROM historico
) x ORDER BY o;

SELECT max(data)::text AS ultima_aula,
       (SELECT to_char(max(criado_em) AT TIME ZONE 'America/Fortaleza', 'DD/MM/YYYY HH24:MI') FROM historico) AS ultima_alteracao
FROM aula;
