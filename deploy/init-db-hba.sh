#!/bin/sh
set -eu

# The official entrypoint only runs this during initialization. PostgreSQL
# loads this file at normal startup after the temporary bootstrap server exits.
sh /myway-install-db-hba.sh "$PGDATA/pg_hba.conf" < /myway-pg_hba.conf
