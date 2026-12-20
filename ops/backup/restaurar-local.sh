#!/usr/bin/env bash
# Teste de restauração à mão, no seu computador (precisa de Docker e do age).
#
#   ops/backup/restaurar-local.sh jt-2026-12-21-0300.dump.age chave-backup.txt
#
# Sobe um Postgres 18 vazio na porta 5434, restaura o backup, roda verificar.sql
# e apaga tudo no fim (os dados são reais). Para manter o banco aberto e olhar
# com calma, rode com MANTER=1 e apague depois com: docker rm -f jt-restauro
set -euo pipefail

arquivo=${1:?"Uso: $0 <backup .dump.age ou .dump> [chave privada do age]"}
chave=${2:-}
pasta=$(cd "$(dirname "$0")" && pwd)
nome=jt-restauro
porta=5434
url="postgresql://postgres:teste@localhost:$porta/postgres"
tmp=$(mktemp -d)
chmod 700 "$tmp"

limpar() {
  rm -rf "$tmp"
  if [ "${MANTER:-0}" != 1 ]; then docker rm -f "$nome" >/dev/null 2>&1 || true; fi
}
trap limpar EXIT

if [[ "$arquivo" == *.age ]]; then
  [ -n "$chave" ] || { echo "Informe o arquivo da chave privada do age."; exit 1; }
  command -v age >/dev/null || { echo "Instale o age (macOS: brew install age)."; exit 1; }
  echo "1/4 Descriptografando…"
  age -d -i "$chave" -o "$tmp/backup.dump" "$arquivo"
else
  cp "$arquivo" "$tmp/backup.dump"
fi

echo "2/4 Subindo um Postgres 18 vazio na porta $porta…"
docker rm -f "$nome" >/dev/null 2>&1 || true
docker run -d --name "$nome" -e POSTGRES_PASSWORD=teste -p "$porta:5432" postgres:18 >/dev/null
# Espera pela porta TCP: o Postgres provisório da inicialização só ouve o socket local.
until docker exec "$nome" pg_isready -h 127.0.0.1 -U postgres >/dev/null 2>&1; do sleep 1; done

echo "3/4 Restaurando…"
inicio=$(date +%s)
docker cp "$tmp/backup.dump" "$nome:/tmp/backup.dump"
# O dump do Neon traz "SET (pg_attver=...)" nas colunas, uma opção interna que só o
# Neon entende. Essas linhas não têm dados e são tiradas antes de restaurar.
docker exec "$nome" bash -o pipefail -c \
  "pg_restore --no-owner --no-privileges -f - /tmp/backup.dump \
   | sed -E '/SET \(pg_attver=[0-9]+\);\$/d' \
   | psql -U postgres -d postgres -q -v ON_ERROR_STOP=1 --single-transaction >/dev/null"
docker exec "$nome" rm /tmp/backup.dump
segundos=$(( $(date +%s) - inicio ))

echo "4/4 Conferindo…"
echo
docker exec -i "$nome" psql -U postgres -d postgres -v ON_ERROR_STOP=1 < "$pasta/verificar.sql"
echo
echo "Restauração OK em ${segundos}s. Anote em docs/restauracoes.md: data, quem fez, arquivo e tempo."
if [ "${MANTER:-0}" = 1 ]; then echo "Banco mantido em $url (apague com: docker rm -f $nome)"; fi
