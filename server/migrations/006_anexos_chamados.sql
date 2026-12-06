-- G-TECH: arquivos anexados durante a abertura de chamados.
CREATE TABLE IF NOT EXISTS anexos_chamados (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  chamado_id BIGINT UNSIGNED NOT NULL,
  autor_id BIGINT UNSIGNED NOT NULL,
  nome VARCHAR(180) NOT NULL,
  tipo VARCHAR(80) NOT NULL,
  tamanho INT UNSIGNED NOT NULL,
  dados MEDIUMBLOB NOT NULL,
  criado_em TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_anexos_chamado FOREIGN KEY (chamado_id) REFERENCES chamados(id) ON DELETE CASCADE,
  CONSTRAINT fk_anexos_autor FOREIGN KEY (autor_id) REFERENCES usuarios(id),
  INDEX idx_anexos_chamado (chamado_id, id)
) ENGINE=InnoDB;
