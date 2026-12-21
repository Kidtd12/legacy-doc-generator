-- Automated Legacy Code Documentation Generator
-- Normalized Relational Database Schema (MySQL 8.0+ / InnoDB / utf8mb4)
-- Direct SQL via mysql2/promise (no ORM).

CREATE DATABASE IF NOT EXISTS `legacy_doc_generator`
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE `legacy_doc_generator`;

-- 1. users
CREATE TABLE IF NOT EXISTS users (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  email VARCHAR(255) NOT NULL,
  password_hash VARCHAR(255) NOT NULL, -- format: scrypt$<salt_hex>$<hash_hex>
  role ENUM('user', 'admin') NOT NULL DEFAULT 'user',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  last_login_at DATETIME NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_users_email (email),
  KEY idx_users_role_active (role, is_active)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. sessions (DB-backed opaque tokens; stores SHA-256 hash only)
CREATE TABLE IF NOT EXISTS sessions (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED NOT NULL,
  token_hash CHAR(64) NOT NULL,
  expires_at DATETIME NOT NULL,
  ip_address VARCHAR(45) NULL,
  user_agent VARCHAR(255) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_sessions_token_hash (token_hash),
  KEY idx_sessions_user_id (user_id),
  KEY idx_sessions_expires_at (expires_at),
  CONSTRAINT fk_sessions_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. projects
CREATE TABLE IF NOT EXISTS projects (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  public_id CHAR(36) NOT NULL,
  user_id BIGINT UNSIGNED NOT NULL,
  name VARCHAR(150) NOT NULL,
  description TEXT NULL,
  primary_language VARCHAR(40) NOT NULL DEFAULT 'typescript',
  project_type VARCHAR(40) NOT NULL DEFAULT 'web_app',
  tech_stack VARCHAR(255) NULL,
  version_label VARCHAR(64) NULL,
  status ENUM('empty', 'uploaded', 'analyzing', 'documented', 'error') NOT NULL DEFAULT 'empty',
  last_analyzed_at DATETIME NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_projects_public_id (public_id),
  KEY idx_projects_user_updated (user_id, updated_at),
  CONSTRAINT fk_projects_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. source_files (metadata only; keeps list queries fast)
CREATE TABLE IF NOT EXISTS source_files (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  project_id BIGINT UNSIGNED NOT NULL,
  relative_path VARCHAR(512) NOT NULL,
  filename VARCHAR(255) NOT NULL,
  extension VARCHAR(16) NOT NULL,
  language VARCHAR(32) NOT NULL,
  mime_type VARCHAR(128) NULL,
  size_bytes INT UNSIGNED NOT NULL,
  line_count INT UNSIGNED NOT NULL DEFAULT 0,
  sha256_hash CHAR(64) NOT NULL,
  parse_status ENUM('pending', 'parsed', 'unsupported', 'error') NOT NULL DEFAULT 'pending',
  parse_error TEXT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_source_files_project_path (project_id, relative_path),
  KEY idx_source_files_project_lang (project_id, language),
  CONSTRAINT fk_source_files_project FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5. source_file_contents (isolated 1:1 raw UTF-8 source text; never stored in public/)
CREATE TABLE IF NOT EXISTS source_file_contents (
  source_file_id BIGINT UNSIGNED PRIMARY KEY,
  content LONGTEXT NOT NULL,
  CONSTRAINT fk_file_contents_file FOREIGN KEY (source_file_id) REFERENCES source_files(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 6. analysis_sessions
CREATE TABLE IF NOT EXISTS analysis_sessions (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  public_id CHAR(36) NOT NULL,
  project_id BIGINT UNSIGNED NOT NULL,
  triggered_by BIGINT UNSIGNED NOT NULL,
  status ENUM('queued', 'running', 'completed', 'partial', 'failed') NOT NULL DEFAULT 'queued',
  progress_percent TINYINT UNSIGNED NOT NULL DEFAULT 0,
  total_files INT UNSIGNED NOT NULL DEFAULT 0,
  analyzed_files INT UNSIGNED NOT NULL DEFAULT 0,
  failed_files INT UNSIGNED NOT NULL DEFAULT 0,
  error_summary TEXT NULL,
  errors_json JSON NULL,
  metrics_json JSON NULL,
  started_at DATETIME NULL,
  completed_at DATETIME NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_analysis_public_id (public_id),
  KEY idx_analysis_project_created (project_id, created_at),
  CONSTRAINT fk_analysis_project FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
  CONSTRAINT fk_analysis_user FOREIGN KEY (triggered_by) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 7. code_components (classes, interfaces, functions, methods, constructors)
CREATE TABLE IF NOT EXISTS code_components (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  project_id BIGINT UNSIGNED NOT NULL,
  analysis_session_id BIGINT UNSIGNED NOT NULL,
  source_file_id BIGINT UNSIGNED NOT NULL,
  parent_component_id BIGINT UNSIGNED NULL,
  nesting_path_json JSON NULL,
  component_type ENUM('class', 'interface', 'type_alias', 'enum', 'namespace', 'property', 'function', 'method', 'constructor', 'arrow_function', 'function_expression') NOT NULL,
  name VARCHAR(255) NOT NULL,
  signature TEXT NULL,
  visibility ENUM('public', 'protected', 'private', 'internal') NOT NULL DEFAULT 'public',
  is_exported BOOLEAN NOT NULL DEFAULT FALSE,
  is_async BOOLEAN NOT NULL DEFAULT FALSE,
  is_generator BOOLEAN NOT NULL DEFAULT FALSE,
  is_static BOOLEAN NOT NULL DEFAULT FALSE,
  is_abstract BOOLEAN NOT NULL DEFAULT FALSE,
  parameters_json JSON NULL,
  return_type VARCHAR(512) NULL,
  extends_name VARCHAR(255) NULL,
  implements_json JSON NULL,
  existing_docblock TEXT NULL,
  summary TEXT NULL,
  complexity_score SMALLINT UNSIGNED NOT NULL DEFAULT 1,
  start_line INT UNSIGNED NOT NULL DEFAULT 1,
  start_column INT UNSIGNED NOT NULL DEFAULT 1,
  end_line INT UNSIGNED NOT NULL DEFAULT 1,
  end_column INT UNSIGNED NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_components_session_type (analysis_session_id, component_type),
  KEY idx_components_file (source_file_id),
  KEY idx_components_parent (parent_component_id),
  KEY idx_components_project_name (project_id, name),
  CONSTRAINT fk_components_project FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
  CONSTRAINT fk_components_session FOREIGN KEY (analysis_session_id) REFERENCES analysis_sessions(id) ON DELETE CASCADE,
  CONSTRAINT fk_components_file FOREIGN KEY (source_file_id) REFERENCES source_files(id) ON DELETE CASCADE,
  CONSTRAINT fk_components_parent FOREIGN KEY (parent_component_id) REFERENCES code_components(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 8. component_relationships (extends, implements, calls, instantiates, references)
CREATE TABLE IF NOT EXISTS component_relationships (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  project_id BIGINT UNSIGNED NOT NULL,
  analysis_session_id BIGINT UNSIGNED NOT NULL,
  source_component_id BIGINT UNSIGNED NULL,
  source_name VARCHAR(255) NULL,
  source_kind VARCHAR(32) NULL,
  target_component_id BIGINT UNSIGNED NULL,
  target_name VARCHAR(255) NOT NULL,
  relationship_type ENUM('extends', 'implements', 'calls', 'imports', 'uses', 'contains', 'instantiates', 'references') NOT NULL,
  is_resolved BOOLEAN NOT NULL DEFAULT TRUE,
  line_number INT UNSIGNED NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_rel_session_type (analysis_session_id, relationship_type),
  KEY idx_rel_source (source_component_id),
  KEY idx_rel_target (target_component_id),
  CONSTRAINT fk_rel_project FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
  CONSTRAINT fk_rel_session FOREIGN KEY (analysis_session_id) REFERENCES analysis_sessions(id) ON DELETE CASCADE,
  CONSTRAINT fk_rel_source FOREIGN KEY (source_component_id) REFERENCES code_components(id) ON DELETE CASCADE,
  CONSTRAINT fk_rel_target FOREIGN KEY (target_component_id) REFERENCES code_components(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 9. api_endpoints
CREATE TABLE IF NOT EXISTS api_endpoints (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  project_id BIGINT UNSIGNED NOT NULL,
  analysis_session_id BIGINT UNSIGNED NOT NULL,
  source_file_id BIGINT UNSIGNED NOT NULL,
  handler_component_id BIGINT UNSIGNED NULL,
  handler_name VARCHAR(255) NULL,
  framework ENUM('nextjs_app_router', 'express', 'generic') NOT NULL DEFAULT 'generic',
  http_method ENUM('GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS', 'ALL') NOT NULL,
  route_path VARCHAR(512) NOT NULL,
  is_dynamic BOOLEAN NOT NULL DEFAULT FALSE,
  params_json JSON NULL,
  middlewares_json JSON NULL,
  summary TEXT NULL,
  start_line INT UNSIGNED NOT NULL DEFAULT 1,
  end_line INT UNSIGNED NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_api_session_method (analysis_session_id, http_method),
  KEY idx_api_file (source_file_id),
  CONSTRAINT fk_api_project FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
  CONSTRAINT fk_api_session FOREIGN KEY (analysis_session_id) REFERENCES analysis_sessions(id) ON DELETE CASCADE,
  CONSTRAINT fk_api_file FOREIGN KEY (source_file_id) REFERENCES source_files(id) ON DELETE CASCADE,
  CONSTRAINT fk_api_handler FOREIGN KEY (handler_component_id) REFERENCES code_components(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 10. dependencies (file-level imports, requires, re-exports, dynamic imports)
CREATE TABLE IF NOT EXISTS dependencies (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  project_id BIGINT UNSIGNED NOT NULL,
  analysis_session_id BIGINT UNSIGNED NOT NULL,
  source_file_id BIGINT UNSIGNED NOT NULL,
  target_file_id BIGINT UNSIGNED NULL,
  source_specifier VARCHAR(512) NOT NULL,
  resolved_type ENUM('internal', 'external', 'builtin', 'unresolved') NOT NULL DEFAULT 'external',
  dependency_kind ENUM('import', 'require', 'export_from', 'dynamic_import') NOT NULL DEFAULT 'import',
  imported_symbols_json JSON NULL,
  is_type_only BOOLEAN NOT NULL DEFAULT FALSE,
  line_number INT UNSIGNED NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_deps_session_type (analysis_session_id, resolved_type),
  KEY idx_deps_source_file (source_file_id),
  KEY idx_deps_target_file (target_file_id),
  CONSTRAINT fk_deps_project FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
  CONSTRAINT fk_deps_session FOREIGN KEY (analysis_session_id) REFERENCES analysis_sessions(id) ON DELETE CASCADE,
  CONSTRAINT fk_deps_source FOREIGN KEY (source_file_id) REFERENCES source_files(id) ON DELETE CASCADE,
  CONSTRAINT fk_deps_target FOREIGN KEY (target_file_id) REFERENCES source_files(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 11. generated_docs
CREATE TABLE IF NOT EXISTS generated_docs (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  project_id BIGINT UNSIGNED NOT NULL,
  analysis_session_id BIGINT UNSIGNED NOT NULL,
  generation_run_id CHAR(36) NULL,
  source_file_id BIGINT UNSIGNED NULL,
  component_id BIGINT UNSIGNED NULL,
  scope_type ENUM('project_overview', 'architecture', 'file', 'class', 'interface', 'function', 'api_reference', 'dependency_report', 'relationships', 'structure_summary') NOT NULL,
  title VARCHAR(255) NOT NULL,
  slug VARCHAR(255) NOT NULL,
  markdown_content LONGTEXT NOT NULL,
  status ENUM('pending', 'generating', 'completed', 'partial', 'failed') NOT NULL DEFAULT 'completed',
  metadata_json JSON NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_docs_session_scope (analysis_session_id, scope_type),
  KEY idx_docs_project_slug (project_id, slug),
  KEY idx_docs_file (source_file_id),
  CONSTRAINT fk_docs_project FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
  CONSTRAINT fk_docs_session FOREIGN KEY (analysis_session_id) REFERENCES analysis_sessions(id) ON DELETE CASCADE,
  CONSTRAINT fk_docs_file FOREIGN KEY (source_file_id) REFERENCES source_files(id) ON DELETE SET NULL,
  CONSTRAINT fk_docs_component FOREIGN KEY (component_id) REFERENCES code_components(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 12. generated_diagrams
CREATE TABLE IF NOT EXISTS generated_diagrams (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  project_id BIGINT UNSIGNED NOT NULL,
  analysis_session_id BIGINT UNSIGNED NOT NULL,
  generation_run_id CHAR(36) NULL,
  source_file_id BIGINT UNSIGNED NULL,
  component_id BIGINT UNSIGNED NULL,
  diagram_type ENUM('class_diagram', 'dependency_graph', 'function_relationship', 'flowchart', 'architecture', 'api_relationship') NOT NULL,
  title VARCHAR(255) NOT NULL,
  mermaid_code LONGTEXT NOT NULL,
  description TEXT NULL,
  status ENUM('pending', 'generating', 'completed', 'partial', 'failed') NOT NULL DEFAULT 'completed',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_diagrams_session_type (analysis_session_id, diagram_type),
  KEY idx_diagrams_file (source_file_id),
  CONSTRAINT fk_diagrams_project FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
  CONSTRAINT fk_diagrams_session FOREIGN KEY (analysis_session_id) REFERENCES analysis_sessions(id) ON DELETE CASCADE,
  CONSTRAINT fk_diagrams_file FOREIGN KEY (source_file_id) REFERENCES source_files(id) ON DELETE SET NULL,
  CONSTRAINT fk_diagrams_component FOREIGN KEY (component_id) REFERENCES code_components(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 12b. documentation_runs (tracks generation runs & preserves version history)
CREATE TABLE IF NOT EXISTS documentation_runs (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  public_id CHAR(36) NOT NULL,
  project_id BIGINT UNSIGNED NOT NULL,
  analysis_session_id BIGINT UNSIGNED NOT NULL,
  triggered_by BIGINT UNSIGNED NOT NULL,
  status ENUM('pending', 'generating', 'completed', 'partial', 'failed') NOT NULL DEFAULT 'pending',
  selected_sections_json JSON NULL,
  doc_count INT UNSIGNED NOT NULL DEFAULT 0,
  diagram_count INT UNSIGNED NOT NULL DEFAULT 0,
  error_summary TEXT NULL,
  errors_json JSON NULL,
  warnings_json JSON NULL,
  completed_at DATETIME NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_doc_runs_public_id (public_id),
  KEY idx_doc_runs_project_created (project_id, created_at),
  KEY idx_doc_runs_analysis (analysis_session_id),
  CONSTRAINT fk_doc_runs_project FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
  CONSTRAINT fk_doc_runs_analysis FOREIGN KEY (analysis_session_id) REFERENCES analysis_sessions(id) ON DELETE CASCADE,
  CONSTRAINT fk_doc_runs_user FOREIGN KEY (triggered_by) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 13. activity_logs (powers dashboard recent activity feed)
CREATE TABLE IF NOT EXISTS activity_logs (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED NOT NULL,
  project_id BIGINT UNSIGNED NULL,
  action VARCHAR(64) NOT NULL,
  description VARCHAR(255) NOT NULL,
  metadata_json JSON NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_activity_user_created (user_id, created_at),
  KEY idx_activity_project (project_id),
  CONSTRAINT fk_activity_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_activity_project FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 14. documentation_exports (export history & metadata)
CREATE TABLE IF NOT EXISTS documentation_exports (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  public_id CHAR(36) NOT NULL,
  project_id BIGINT UNSIGNED NOT NULL,
  documentation_run_db_id BIGINT UNSIGNED NULL,
  documentation_run_public_id CHAR(36) NOT NULL,
  user_id BIGINT UNSIGNED NOT NULL,
  export_format ENUM('markdown', 'pdf', 'zip') NOT NULL,
  selected_sections_json JSON NULL,
  include_diagrams BOOLEAN NOT NULL DEFAULT TRUE,
  status ENUM('pending', 'generating', 'completed', 'failed') NOT NULL DEFAULT 'pending',
  filename VARCHAR(255) NOT NULL,
  mime_type VARCHAR(128) NOT NULL,
  size_bytes INT UNSIGNED NOT NULL DEFAULT 0,
  sha256_hash CHAR(64) NULL,
  error_message TEXT NULL,
  warnings_json JSON NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  completed_at DATETIME NULL,
  UNIQUE KEY uq_exports_public_id (public_id),
  KEY idx_exports_project_created (project_id, created_at),
  KEY idx_exports_user_created (user_id, created_at),
  KEY idx_exports_doc_run (documentation_run_db_id),
  CONSTRAINT fk_exports_project FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
  CONSTRAINT fk_exports_doc_run FOREIGN KEY (documentation_run_db_id) REFERENCES documentation_runs(id) ON DELETE SET NULL,
  CONSTRAINT fk_exports_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 15. documentation_export_files (isolated 1:1 binary export artifact; never stored in public/)
CREATE TABLE IF NOT EXISTS documentation_export_files (
  export_id BIGINT UNSIGNED PRIMARY KEY,
  content LONGBLOB NOT NULL,
  CONSTRAINT fk_export_files_export FOREIGN KEY (export_id) REFERENCES documentation_exports(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 16. admin_audit_logs (tracks sensitive administrative actions)
CREATE TABLE IF NOT EXISTS admin_audit_logs (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  admin_user_id BIGINT UNSIGNED NULL,
  admin_email VARCHAR(255) NOT NULL,
  action VARCHAR(80) NOT NULL,
  target_type VARCHAR(40) NOT NULL,
  target_id VARCHAR(64) NULL,
  target_label VARCHAR(255) NULL,
  metadata_json JSON NULL,
  ip_address VARCHAR(45) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_admin_audit_created (created_at),
  KEY idx_admin_audit_admin (admin_user_id),
  KEY idx_admin_audit_action (action),
  KEY idx_admin_audit_target (target_type, target_id),
  CONSTRAINT fk_admin_audit_user FOREIGN KEY (admin_user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
