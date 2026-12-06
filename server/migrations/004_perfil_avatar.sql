-- G-TECH: adiciona foto de perfil persistente.
-- Execute uma única vez no banco g_tech_suporte pelo phpMyAdmin.
ALTER TABLE usuarios
  ADD COLUMN avatar_url MEDIUMTEXT NULL AFTER telefone;
