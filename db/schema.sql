-- Netflis · Script de creación de la base de datos (PostgreSQL 14 o superior)
--
-- Local:     createdb netflis
--            psql -d netflis -f db/schema.sql
--            psql -d netflis -f db/datos.sql
-- Supabase:  la base ya existe; se pegan los dos archivos en el SQL Editor, en ese orden.
--
-- AVISO: el script borra las tablas si ya existen, para poder volver a crearlas desde cero.
-- No lo corras sobre una base con datos que quieras conservar.

BEGIN;

SET client_min_messages = warning;   -- oculta los avisos de «no existe, se omite» al borrar

-- Buscar sin acentos: «pelicula» encuentra «Película» (lo mismo que hacía normalizar() en el frontend)
CREATE EXTENSION IF NOT EXISTS unaccent;

DROP TABLE IF EXISTS favoritos, compras, planes, titulo_generos, titulos, generos, sesiones, usuarios CASCADE;

-- ── Cuentas ──────────────────────────────────────────────────────────────

CREATE TABLE usuarios (
    id            integer      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    nombre        varchar(80)  NOT NULL CHECK (length(trim(nombre)) > 0),
    email         varchar(254) NOT NULL,
    password_hash text         NOT NULL,              -- scrypt con sal; nunca la contraseña en claro
    creado_en     timestamptz  NOT NULL DEFAULT now()
);

-- Un correo por cuenta, sin importar mayúsculas
CREATE UNIQUE INDEX usuarios_email_unico ON usuarios (lower(email));

-- Sesión iniciada. El token va en una cookie httpOnly; aquí solo se guarda su SHA-256
CREATE TABLE sesiones (
    token_hash char(64)    PRIMARY KEY,
    usuario_id integer     NOT NULL REFERENCES usuarios (id) ON DELETE CASCADE,
    creada_en  timestamptz NOT NULL DEFAULT now(),
    expira_en  timestamptz NOT NULL
);

CREATE INDEX sesiones_usuario ON sesiones (usuario_id);

-- ── Planes ───────────────────────────────────────────────────────────────

-- Plata, Oro y Diamante. Cada nivel incluye los títulos de los niveles de abajo
CREATE TABLE planes (
    id             smallint     GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    clave          varchar(20)  NOT NULL UNIQUE,                  -- 'plata', 'oro', 'diamante'
    nombre         varchar(40)  NOT NULL,
    nivel          smallint     NOT NULL UNIQUE CHECK (nivel > 0), -- 1 Plata, 2 Oro, 3 Diamante
    precio_mensual   numeric(8,2) NOT NULL CHECK (precio_mensual > 0),
    precio_semestral numeric(8,2) NOT NULL CHECK (precio_semestral > 0),   -- 6 meses
    precio_anual     numeric(8,2) NOT NULL CHECK (precio_anual > 0)
);

-- ── Catálogo ─────────────────────────────────────────────────────────────

CREATE TABLE generos (
    id     smallint    GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    nombre varchar(40) NOT NULL UNIQUE
);

CREATE TABLE titulos (
    id             varchar(60)  PRIMARY KEY CHECK (id ~ '^[a-z0-9-]+$'),
    tipo           varchar(6)   NOT NULL CHECK (tipo IN ('movie', 'series')),
    titulo         varchar(120) NOT NULL,
    anio           smallint     NOT NULL CHECK (anio BETWEEN 1888 AND 2100),
    duracion_min   smallint     CHECK (duracion_min > 0),
    temporadas     smallint     CHECK (temporadas > 0),
    sinopsis       text         NOT NULL,
    imagen         varchar(200) NOT NULL,                                -- miniatura del tráiler en YouTube
    trailer        varchar(11)  CHECK (trailer ~ '^[A-Za-z0-9_-]{11}$'),  -- id del video de YouTube
    calificacion   numeric(3,1) NOT NULL CHECK (calificacion BETWEEN 0 AND 10),
    vistas         integer      NOT NULL DEFAULT 0 CHECK (vistas >= 0),   -- suma 1 cada vez que alguien le da «Ver ahora»
    estreno        boolean      NOT NULL DEFAULT false,                  -- los estrenos solo vienen en Diamante
    plan_minimo_id smallint     NOT NULL REFERENCES planes (id) ON DELETE RESTRICT,   -- plan más barato que lo incluye
    precio_compra  numeric(8,2) NOT NULL CHECK (precio_compra > 0),
    precio_renta   numeric(8,2) NOT NULL CHECK (precio_renta > 0),
    -- Una película tiene duración y una serie tiene temporadas, nunca las dos
    CHECK (
        (tipo = 'movie'  AND duracion_min IS NOT NULL AND temporadas IS NULL) OR
        (tipo = 'series' AND temporadas IS NOT NULL AND duracion_min IS NULL)
    ),
    CHECK (precio_renta < precio_compra)
);

CREATE INDEX titulos_plan_minimo ON titulos (plan_minimo_id);

-- Un título tiene varios géneros; «orden» 1 es el principal (el que se ve en la tarjeta)
CREATE TABLE titulo_generos (
    titulo_id varchar(60) NOT NULL REFERENCES titulos (id) ON DELETE CASCADE,
    genero_id smallint    NOT NULL REFERENCES generos (id) ON DELETE RESTRICT,
    orden     smallint    NOT NULL CHECK (orden >= 1),
    PRIMARY KEY (titulo_id, genero_id),
    UNIQUE (titulo_id, orden)
);

CREATE INDEX titulo_generos_genero ON titulo_generos (genero_id);

-- ── Compras simuladas (historial) ────────────────────────────────────────

-- Cada fila es una compra de un título, una renta o una membresía mensual o anual.
-- Vigencia:
--   renta:     al rentar, vigente_desde = NULL y vigente_hasta = el límite para empezar a verla (30 días);
--              al darle «Ver ahora», vigente_desde = ese momento y vigente_hasta = vigente_desde + 48 horas.
--   membresía: vigente_desde = cuando empieza (ahora, o cuando termine la membresía anterior si cambia de plan)
--              y vigente_hasta = vigente_desde + 30 o 365 días.
CREATE TABLE compras (
    id            integer      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    usuario_id    integer      NOT NULL REFERENCES usuarios (id) ON DELETE CASCADE,
    tipo          varchar(10)  NOT NULL CHECK (tipo IN ('compra', 'renta', 'membresia')),
    titulo_id     varchar(60)  REFERENCES titulos (id) ON DELETE RESTRICT,
    plan_id       smallint     REFERENCES planes (id) ON DELETE RESTRICT,
    periodo       varchar(9)   CHECK (periodo IN ('mensual', 'semestral', 'anual')),
    monto         numeric(8,2) NOT NULL CHECK (monto >= 0),   -- el precio de ese momento, aunque después cambie
    comprada_en   timestamptz  NOT NULL DEFAULT now(),
    vigente_desde timestamptz,
    vigente_hasta timestamptz,
    cancelada_en  timestamptz,                -- plan cancelado: desde ese momento deja de contar
    CHECK (
        (tipo = 'compra'    AND titulo_id IS NOT NULL AND plan_id IS NULL AND periodo IS NULL AND vigente_desde IS NULL AND vigente_hasta IS NULL) OR
        (tipo = 'renta'     AND titulo_id IS NOT NULL AND plan_id IS NULL AND periodo IS NULL AND vigente_hasta IS NOT NULL) OR
        (tipo = 'membresia' AND titulo_id IS NULL AND plan_id IS NOT NULL AND periodo IS NOT NULL AND vigente_desde IS NOT NULL AND vigente_hasta IS NOT NULL)
    ),
    CHECK (vigente_desde IS NULL OR vigente_hasta > vigente_desde),
    CONSTRAINT compras_cancelada_check CHECK (cancelada_en IS NULL OR tipo = 'membresia')
);

CREATE INDEX compras_usuario ON compras (usuario_id, comprada_en DESC);

-- No se puede comprar dos veces el mismo título
CREATE UNIQUE INDEX compras_titulo_unico ON compras (usuario_id, titulo_id) WHERE tipo = 'compra';

-- ── Mi lista ─────────────────────────────────────────────────────────────

CREATE TABLE favoritos (
    usuario_id  integer     NOT NULL REFERENCES usuarios (id) ON DELETE CASCADE,
    titulo_id   varchar(60) NOT NULL REFERENCES titulos (id) ON DELETE CASCADE,
    agregado_en timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (usuario_id, titulo_id)
);

COMMIT;
