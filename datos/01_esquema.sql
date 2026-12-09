-- =============================================================
-- Mesa de ayuda de TI · Logística Pacífico S.A.S. (empresa ficticia)
-- Esquema de base de datos (Supabase / PostgreSQL)
-- Ejecutar completo en Supabase > SQL Editor
-- =============================================================

drop view if exists v_resumen_tiempos, v_indicadores, v_carga_tecnicos cascade;
drop function if exists buscar_solucion(text) cascade;
drop table if exists bitacora_agente, historial, tickets, base_conocimiento, tecnicos cascade;
drop sequence if exists ticket_seq;

-- Técnicos del área de TI (3 técnicos)
create table tecnicos (
  id           serial primary key,
  nombre       text not null,
  correo       text not null,
  categorias   text[] not null,          -- categorías que atiende
  activo       boolean not null default true
);

-- Base de conocimiento (mínimo 10 soluciones)
create table base_conocimiento (
  id             serial primary key,
  titulo         text not null,
  categoria      text not null check (categoria in ('hardware','software','red','accesos','otro')),
  palabras_clave text not null,           -- separadas por espacio
  pasos          text not null,
  veces_usada    int  not null default 0
);

-- Tickets
create sequence ticket_seq start 1;

create table tickets (
  id                      serial primary key,
  radicado                text unique not null default ('TI-' || lpad(nextval('ticket_seq')::text, 4, '0')),
  fecha_creacion          timestamptz not null default now(),
  solicitante             text not null,
  correo                  text not null,
  area                    text not null,
  descripcion             text not null check (length(descripcion) >= 10),
  categoria               text check (categoria in ('hardware','software','red','accesos','otro')),
  prioridad               text check (prioridad in ('alta','media','baja')),
  estado                  text not null default 'abierto'
                          check (estado in ('abierto','en curso','escalado','resuelto','cerrado')),
  tecnico_id              int references tecnicos(id),
  solucion_id             int references base_conocimiento(id),
  resuelto_con_kb         boolean not null default false,
  escalado                boolean not null default false,
  motivo_escalamiento     text,
  fecha_limite            timestamptz,
  fecha_primera_respuesta timestamptz,
  fecha_cierre            timestamptz,
  canal                   text not null default 'formulario'
);

-- Historial de cambios de cada ticket
create table historial (
  id         serial primary key,
  ticket_id  int not null references tickets(id) on delete cascade,
  fecha      timestamptz not null default now(),
  estado     text not null,
  nota       text,
  autor      text not null
);

-- Bitácora de decisiones del agente de IA
create table bitacora_agente (
  id          serial primary key,
  fecha       timestamptz not null default now(),
  radicado    text not null,
  entrada     text not null,
  salida      jsonb not null,
  decision    text not null,
  modelo      text not null default 'gemini'
);

-- Fecha límite automática según la prioridad: alta 4 h, media 24 h, baja 72 h
create or replace function calcular_fecha_limite() returns trigger as $$
begin
  if new.prioridad is not null then
    new.fecha_limite := new.fecha_creacion + case new.prioridad
      when 'alta'  then interval '4 hours'
      when 'media' then interval '24 hours'
      else              interval '72 hours' end;
  end if;
  if new.estado in ('resuelto','cerrado') and new.fecha_cierre is null then
    new.fecha_cierre := now();
  end if;
  return new;
end; $$ language plpgsql;

create trigger trg_fecha_limite
before insert or update on tickets
for each row execute function calcular_fecha_limite();

-- Búsqueda en la base de conocimiento por palabras (devuelve las 3 mejores)
create or replace function buscar_solucion(texto text)
returns table (id int, titulo text, categoria text, pasos text, coincidencias int) as $$
  select b.id, b.titulo, b.categoria, b.pasos,
         (select count(*)::int
            from unnest(string_to_array(lower(b.palabras_clave), ' ')) p
           where lower(texto) like '%' || p || '%') as coincidencias
    from base_conocimiento b
   order by coincidencias desc, b.id
   limit 3;
$$ language sql stable;

-- Carga de trabajo de cada técnico (tickets abiertos o en curso)
create view v_carga_tecnicos as
select t.id, t.nombre, t.correo, t.categorias,
       count(k.id) filter (where k.estado in ('abierto','en curso','escalado')) as tickets_abiertos
  from tecnicos t
  left join tickets k on k.tecnico_id = t.id
 where t.activo
 group by t.id;

-- Tiempos por prioridad: dentro y fuera del tiempo
create view v_resumen_tiempos as
select prioridad,
       count(*) as total,
       count(*) filter (where coalesce(fecha_cierre, now()) <= fecha_limite) as dentro_del_tiempo,
       count(*) filter (where coalesce(fecha_cierre, now()) >  fecha_limite) as fuera_del_tiempo,
       count(*) filter (where estado not in ('resuelto','cerrado')
                          and fecha_limite between now() and now() + interval '2 hours') as por_vencer_2h
  from tickets
 where prioridad is not null
 group by prioridad;

-- Los 4 indicadores mínimos del caso
create view v_indicadores as
select
  round(extract(epoch from avg(fecha_primera_respuesta - fecha_creacion)) / 60)            as tiempo_promedio_primera_respuesta_min,
  round(100.0 * count(*) filter (where coalesce(fecha_cierre, now()) <= fecha_limite)
        / nullif(count(*) filter (where fecha_limite is not null), 0), 1)                    as porcentaje_atendidos_a_tiempo,
  round(100.0 * count(*) filter (where resuelto_con_kb) / nullif(count(*), 0), 1)          as porcentaje_resuelto_con_kb,
  (select json_object_agg(categoria, n) from
     (select categoria, count(*) n from tickets where categoria is not null group by categoria) c) as tickets_por_categoria
from tickets;

-- Seguridad: RLS activado y sin políticas => la clave pública (anon) no puede leer nada.
-- Solo el backend (n8n y el servidor MCP) usa la clave service_role desde variables de entorno.
alter table tecnicos          enable row level security;
alter table base_conocimiento enable row level security;
alter table tickets           enable row level security;
alter table historial         enable row level security;
alter table bitacora_agente   enable row level security;

-- Las vistas y la función no deben quedar abiertas a la clave pública
revoke all on v_carga_tecnicos, v_resumen_tiempos, v_indicadores from anon, authenticated;
revoke execute on function buscar_solucion(text) from anon, authenticated, public;
grant  execute on function buscar_solucion(text) to service_role;
