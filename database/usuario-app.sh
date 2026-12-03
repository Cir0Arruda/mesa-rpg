#!/bin/bash
# Cria o usuario do aplicativo com o minimo de permissoes (sem alterar tabelas).
mysql -uroot -p"$MYSQL_ROOT_PASSWORD" <<SQL
CREATE USER IF NOT EXISTS '$APP_USER'@'%' IDENTIFIED BY '$APP_PASSWORD';
GRANT SELECT, INSERT, UPDATE, DELETE ON \`$MYSQL_DATABASE\`.* TO '$APP_USER'@'%';
FLUSH PRIVILEGES;
SQL
