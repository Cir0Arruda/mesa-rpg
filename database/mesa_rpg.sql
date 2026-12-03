-- =====================================================================
-- Mesa de RPG: script completo para criar o banco em um servidor MySQL 8
-- Importe pelo MySQL Workbench (File > Run SQL Script) ou pelo comando:
--   mysql -h SERVIDOR -P 3306 -u USUARIO -p -e "source database/mesa_rpg.sql"
--
-- Se o servidor ja te deu um banco pronto (sem permissao de CREATE DATABASE),
-- apague as linhas CREATE DATABASE e USE, selecione o seu banco e rode o resto.
-- Depois, coloque o nome do banco em DB_NAME no arquivo .env.
-- =====================================================================

CREATE DATABASE IF NOT EXISTS mesa_rpg CHARACTER SET utf8mb4;
USE mesa_rpg;

CREATE TABLE IF NOT EXISTS usuarios (
  id INT AUTO_INCREMENT PRIMARY KEY,
  login VARCHAR(40) NOT NULL UNIQUE,
  nome VARCHAR(80) NOT NULL,
  senha_hash VARCHAR(100) NOT NULL,
  perfil ENUM('admin','mestre') NOT NULL DEFAULT 'mestre'
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS campanhas (
  id INT AUTO_INCREMENT PRIMARY KEY,
  usuario_id INT NOT NULL,
  nome VARCHAR(100) NOT NULL,
  descricao TEXT,
  status ENUM('ativa','pausada','encerrada') NOT NULL DEFAULT 'ativa',
  FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS jogadores (
  id INT AUTO_INCREMENT PRIMARY KEY,
  usuario_id INT NOT NULL,
  nome VARCHAR(80) NOT NULL,
  telefone VARCHAR(20),
  telegram_chat_id VARCHAR(20),
  ntfy_topico VARCHAR(40),
  aceita_mensagens BOOLEAN NOT NULL DEFAULT FALSE,
  cep CHAR(8),
  endereco VARCHAR(200),
  FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS campanha_jogadores (
  id INT AUTO_INCREMENT PRIMARY KEY,
  campanha_id INT NOT NULL,
  jogador_id INT NOT NULL,
  ativo BOOLEAN NOT NULL DEFAULT TRUE,
  UNIQUE (campanha_id, jogador_id),
  FOREIGN KEY (campanha_id) REFERENCES campanhas(id) ON DELETE CASCADE,
  FOREIGN KEY (jogador_id) REFERENCES jogadores(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS personagens (
  id INT AUTO_INCREMENT PRIMARY KEY,
  campanha_jogador_id INT NOT NULL UNIQUE,
  nome VARCHAR(80) NOT NULL,
  raca VARCHAR(40) NOT NULL,
  classe VARCHAR(40) NOT NULL,
  nivel INT NOT NULL DEFAULT 1,
  xp INT NOT NULL DEFAULT 0,
  forca INT NOT NULL DEFAULT 10,
  destreza INT NOT NULL DEFAULT 10,
  constituicao INT NOT NULL DEFAULT 10,
  inteligencia INT NOT NULL DEFAULT 10,
  sabedoria INT NOT NULL DEFAULT 10,
  carisma INT NOT NULL DEFAULT 10,
  pv_atual INT NOT NULL DEFAULT 10,
  pv_maximo INT NOT NULL DEFAULT 10,
  avatar_semente VARCHAR(60),
  FOREIGN KEY (campanha_jogador_id) REFERENCES campanha_jogadores(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS itens (
  id INT AUTO_INCREMENT PRIMARY KEY,
  personagem_id INT NOT NULL,
  nome VARCHAR(80) NOT NULL,
  quantidade INT NOT NULL DEFAULT 1,
  peso DECIMAL(7,2) NOT NULL DEFAULT 0,
  descricao TEXT,
  FOREIGN KEY (personagem_id) REFERENCES personagens(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS sessoes (
  id INT AUTO_INCREMENT PRIMARY KEY,
  campanha_id INT NOT NULL,
  titulo VARCHAR(100) NOT NULL,
  data_hora DATETIME NOT NULL,
  cep CHAR(8),
  local_endereco VARCHAR(200),
  resumo TEXT,
  xp_grupo INT NOT NULL DEFAULT 0,
  xp_distribuido BOOLEAN NOT NULL DEFAULT FALSE,
  status ENUM('agendada','realizada','cancelada') NOT NULL DEFAULT 'agendada',
  FOREIGN KEY (campanha_id) REFERENCES campanhas(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS criaturas (
  id INT AUTO_INCREMENT PRIMARY KEY,
  usuario_id INT NOT NULL,
  nome VARCHAR(80) NOT NULL,
  tipo ENUM('monstro','npc') NOT NULL DEFAULT 'monstro',
  classe_armadura INT NOT NULL DEFAULT 10,
  pontos_vida INT NOT NULL DEFAULT 1,
  forca INT NOT NULL DEFAULT 10,
  destreza INT NOT NULL DEFAULT 10,
  constituicao INT NOT NULL DEFAULT 10,
  inteligencia INT NOT NULL DEFAULT 10,
  sabedoria INT NOT NULL DEFAULT 10,
  carisma INT NOT NULL DEFAULT 10,
  desafio VARCHAR(10),
  acoes TEXT,
  FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS sessao_criaturas (
  id INT AUTO_INCREMENT PRIMARY KEY,
  sessao_id INT NOT NULL,
  criatura_id INT NOT NULL,
  quantidade INT NOT NULL DEFAULT 1,
  UNIQUE (sessao_id, criatura_id),
  FOREIGN KEY (sessao_id) REFERENCES sessoes(id) ON DELETE CASCADE,
  FOREIGN KEY (criatura_id) REFERENCES criaturas(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS lembretes (
  id INT AUTO_INCREMENT PRIMARY KEY,
  sessao_id INT NOT NULL,
  jogador_id INT NOT NULL,
  mensagem VARCHAR(500) NOT NULL,
  enviar_em DATETIME NOT NULL,
  status ENUM('pendente','enviado','falhou','cancelado') NOT NULL DEFAULT 'pendente',
  detalhe VARCHAR(200),
  UNIQUE (sessao_id, jogador_id),
  FOREIGN KEY (sessao_id) REFERENCES sessoes(id) ON DELETE CASCADE,
  FOREIGN KEY (jogador_id) REFERENCES jogadores(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ---------------------------------------------------------------------
-- OPCIONAL (precisa ser administrador do servidor): usuario do aplicativo
-- com o minimo de permissoes. Tire os "--", troque a senha e rode.
-- ---------------------------------------------------------------------
-- CREATE USER 'mesa_app'@'%' IDENTIFIED BY 'TROQUE-ESTA-SENHA';
-- GRANT SELECT, INSERT, UPDATE, DELETE ON mesa_rpg.* TO 'mesa_app'@'%';
