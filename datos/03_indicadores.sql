-- Consultas de los indicadores (también disponibles desde Claude Desktop con la herramienta "indicadores")

-- 1. Tiempo promedio de primera respuesta (minutos)
select round(extract(epoch from avg(fecha_primera_respuesta - fecha_creacion)) / 60) as minutos
  from tickets where fecha_primera_respuesta is not null;

-- 2. Porcentaje de tickets atendidos a tiempo (alta 4 h, media 24 h, baja 72 h)
select round(100.0 * count(*) filter (where coalesce(fecha_cierre, now()) <= fecha_limite) / count(*), 1) as porcentaje_a_tiempo
  from tickets where fecha_limite is not null;

-- 3. Tickets por categoría
select categoria, count(*) as tickets from tickets group by categoria order by tickets desc;

-- 4. Porcentaje resuelto con la base de conocimiento
select round(100.0 * count(*) filter (where resuelto_con_kb) / count(*), 1) as porcentaje_kb from tickets;

-- Extra: dentro y fuera del tiempo por prioridad
select * from v_resumen_tiempos order by prioridad;

-- Extra: tickets de alta prioridad por vencer en las próximas 2 horas
select radicado, descripcion, estado, fecha_limite
  from tickets
 where prioridad = 'alta' and estado not in ('resuelto','cerrado')
   and fecha_limite <= now() + interval '2 hours'
 order by fecha_limite;
