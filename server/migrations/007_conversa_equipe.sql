-- Conversa independente entre clientes e a equipe técnica.
CREATE TABLE IF NOT EXISTS mensagens_equipe (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  cliente_id BIGINT UNSIGNED NOT NULL,
  autor_id BIGINT UNSIGNED NOT NULL,
  mensagem VARCHAR(2000) NULL,
  imagem_data MEDIUMTEXT NULL,
  imagem_tipo VARCHAR(40) NULL,
  criado_em TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_mensagens_equipe_cliente FOREIGN KEY (cliente_id) REFERENCES usuarios(id),
  CONSTRAINT fk_mensagens_equipe_autor FOREIGN KEY (autor_id) REFERENCES usuarios(id),
  INDEX idx_mensagens_equipe_cliente_data (cliente_id, criado_em, id)
) ENGINE=InnoDB;
