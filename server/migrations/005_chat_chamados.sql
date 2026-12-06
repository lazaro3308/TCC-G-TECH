-- G-TECH: mensagens e anexos do bate-papo vinculados aos chamados.
-- A API também cria esta tabela automaticamente ao iniciar, caso esteja ausente.
CREATE TABLE IF NOT EXISTS mensagens_chamados (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  chamado_id BIGINT UNSIGNED NOT NULL,
  autor_id BIGINT UNSIGNED NOT NULL,
  mensagem VARCHAR(2000) NULL,
  imagem_data MEDIUMTEXT NULL,
  imagem_tipo VARCHAR(40) NULL,
  criado_em TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_mensagens_chamado FOREIGN KEY (chamado_id) REFERENCES chamados(id) ON DELETE CASCADE,
  CONSTRAINT fk_mensagens_autor FOREIGN KEY (autor_id) REFERENCES usuarios(id),
  INDEX idx_mensagens_chamado_data (chamado_id, criado_em, id)
) ENGINE=InnoDB;
