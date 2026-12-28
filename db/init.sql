-- Esquema local de RDS (PostgreSQL). El backend también ejecuta
-- db.create_all() y siembra los grupos si la tabla está vacía.
-- Este script sirve para inicializar el contenedor rds-local o una instancia RDS real.

CREATE TABLE IF NOT EXISTS grupos (
    id      VARCHAR(64) PRIMARY KEY,
    nombre  VARCHAR(100) NOT NULL UNIQUE,
    color   VARCHAR(7)   NOT NULL,
    orden   INTEGER      NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS cortes (
    id          SERIAL PRIMARY KEY,
    creado_en   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    total_votos INTEGER     NOT NULL
);

CREATE TABLE IF NOT EXISTS votos (
    id        SERIAL PRIMARY KEY,
    corte_id  INTEGER NOT NULL REFERENCES cortes(id) ON DELETE CASCADE,
    grupo_id  VARCHAR(64) NOT NULL REFERENCES grupos(id),
    cantidad  INTEGER NOT NULL,
    CONSTRAINT ck_votos_cantidad_positiva CHECK (cantidad > 0)
);

CREATE INDEX IF NOT EXISTS ix_votos_corte_id ON votos (corte_id);
CREATE INDEX IF NOT EXISTS ix_votos_grupo_id ON votos (grupo_id);

-- 8 grupos de alumnos con nombre y color asignados.
INSERT INTO grupos (id, nombre, color, orden) VALUES
    ('aguilas-doradas',  'Águilas Doradas',  '#F59E0B', 0),
    ('jaguares-azules',  'Jaguares Azules',  '#2563EB', 1),
    ('lobos-plateados',  'Lobos Plateados',  '#64748B', 2),
    ('halcones-rojos',   'Halcones Rojos',   '#DC2626', 3),
    ('panteras-negras',  'Panteras Negras',  '#1E293B', 4),
    ('tigres-esmeralda', 'Tigres Esmeralda', '#059669', 5),
    ('condores-violeta', 'Cóndores Violeta', '#7C3AED', 6),
    ('delfines-turquesa','Delfines Turquesa','#0891B2', 7)
ON CONFLICT (id) DO NOTHING;
