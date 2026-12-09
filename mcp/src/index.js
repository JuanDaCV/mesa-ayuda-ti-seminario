// Servidor MCP · Mesa de ayuda de TI · Logística Pacífico S.A.S. (ficticia)
// Expone a Claude Desktop herramientas para consultar y gestionar tickets.
// Transporte: stdio (local). Datos: Supabase (misma base que usa n8n).

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import dotenv from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";

// Ruta absoluta al .env (Claude Desktop arranca el proceso desde otra carpeta)
const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, "..", ".env"), quiet: true });

const { SUPABASE_URL, SUPABASE_SERVICE_KEY } = process.env;
if (!SUPABASE_URL || !SUPABASE_SERVICE_KEY) {
  console.error("Faltan SUPABASE_URL o SUPABASE_SERVICE_KEY en mcp/.env");
  process.exit(1);
}
const db = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY, { auth: { persistSession: false } });

// ---------- Validaciones comunes ----------
const Radicado = z.string().trim().toUpperCase()
  .regex(/^TI-\d{4}$/, "El radicado debe tener el formato TI-0001");
const Estado = z.enum(["abierto", "en curso", "escalado", "resuelto", "cerrado"]);
const Prioridad = z.enum(["alta", "media", "baja"]);
const Categoria = z.enum(["hardware", "software", "red", "accesos", "otro"]);

// Columnas que se exponen. NO se exponen correos de solicitantes ni de técnicos (permisos mínimos).
const COLUMNAS = "radicado, fecha_creacion, solicitante, area, descripcion, categoria, prioridad, estado, escalado, motivo_escalamiento, fecha_limite, fecha_cierre, resuelto_con_kb, tecnicos(nombre)";

const ok = (data) => ({ content: [{ type: "text", text: JSON.stringify(data, null, 2) }] });
const fallo = (msg) => ({ isError: true, content: [{ type: "text", text: `Error: ${msg}` }] });

function horasRestantes(t) {
  if (!t.fecha_limite || ["resuelto", "cerrado"].includes(t.estado)) return null;
  return Math.round(((new Date(t.fecha_limite) - Date.now()) / 36e5) * 10) / 10;
}
const formatear = (t) => ({
  ...t,
  tecnico: t.tecnicos?.nombre ?? "sin asignar",
  tecnicos: undefined,
  horas_restantes: horasRestantes(t),
});

const server = new McpServer({ name: "mesa-ayuda-ti", version: "1.0.0" });

// 1. crear_ticket (modifica datos)
server.tool(
  "crear_ticket",
  "Registra un ticket nuevo de soporte de TI y devuelve su radicado (TI-0001). Úsalo cuando un empleado reporta un problema desde el chat. La categoría y prioridad son opcionales; si no se envían, el ticket queda pendiente de clasificación.",
  {
    descripcion: z.string().trim().min(10, "Describe el problema con al menos 10 caracteres").max(1000),
    solicitante: z.string().trim().min(3).max(80),
    correo: z.string().trim().email("Correo inválido"),
    area: z.string().trim().min(2).max(50),
    categoria: Categoria.optional(),
    prioridad: Prioridad.optional(),
  },
  async (a) => {
    const { data, error } = await db.from("tickets")
      .insert({ ...a, canal: "claude-desktop" })
      .select("id, radicado, estado, prioridad, fecha_limite").single();
    if (error) return fallo(error.message);
    await db.from("historial").insert({ ticket_id: data.id, estado: "abierto", nota: "Creado desde Claude Desktop", autor: "claude-desktop" });
    return ok({ mensaje: "Ticket creado", ...data, id: undefined });
  }
);

// 2. consultar_ticket (consulta)
server.tool(
  "consultar_ticket",
  "Muestra el estado, el técnico asignado, la fecha límite y el historial de un ticket a partir de su radicado (por ejemplo TI-0004).",
  { radicado: Radicado },
  async ({ radicado }) => {
    const { data, error } = await db.from("tickets")
      .select(`id, ${COLUMNAS}, historial(fecha, estado, nota, autor)`)
      .eq("radicado", radicado).maybeSingle();
    if (error) return fallo(error.message);
    if (!data) return fallo(`No existe el ticket ${radicado}`);
    return ok({ ...formatear(data), id: undefined });
  }
);

// 3. listar_tickets (consulta)
server.tool(
  "listar_tickets",
  "Lista tickets filtrados por estado, prioridad o categoría. Con por_vencer_horas devuelve solo los tickets abiertos cuya fecha límite vence dentro de esas horas (incluye los ya vencidos). Úsalo para preguntas como '¿qué tickets de alta prioridad están por vencer?'.",
  {
    estado: Estado.optional(),
    prioridad: Prioridad.optional(),
    categoria: Categoria.optional(),
    por_vencer_horas: z.number().min(0).max(168).optional(),
    limite: z.number().int().min(1).max(50).default(20),
  },
  async ({ estado, prioridad, categoria, por_vencer_horas, limite }) => {
    let q = db.from("tickets").select(COLUMNAS).order("fecha_limite", { ascending: true }).limit(limite);
    if (estado) q = q.eq("estado", estado);
    if (prioridad) q = q.eq("prioridad", prioridad);
    if (categoria) q = q.eq("categoria", categoria);
    if (por_vencer_horas !== undefined) {
      q = q.not("estado", "in", '("resuelto","cerrado")')
           .lte("fecha_limite", new Date(Date.now() + por_vencer_horas * 36e5).toISOString());
    }
    const { data, error } = await q;
    if (error) return fallo(error.message);
    return ok({ total: data.length, tickets: data.map(formatear) });
  }
);

// 4. actualizar_estado (modifica datos)
server.tool(
  "actualizar_estado",
  "Cambia el estado de un ticket y deja una nota en su historial. Regla de seguridad: un ticket de prioridad ALTA solo se puede pasar a 'resuelto' o 'cerrado' si se indica el nombre del técnico que lo confirma (campo tecnico_confirma); la IA no puede cerrarlo por su cuenta.",
  {
    radicado: Radicado,
    estado: Estado,
    nota: z.string().trim().min(5, "La nota debe explicar el cambio").max(500),
    tecnico_confirma: z.string().trim().optional(),
  },
  async ({ radicado, estado, nota, tecnico_confirma }) => {
    const { data: t, error } = await db.from("tickets").select("id, prioridad, estado, fecha_primera_respuesta").eq("radicado", radicado).maybeSingle();
    if (error) return fallo(error.message);
    if (!t) return fallo(`No existe el ticket ${radicado}`);
    if (t.estado === "cerrado") return fallo(`El ticket ${radicado} ya está cerrado`);

    let autor = "claude-desktop";
    if (t.prioridad === "alta" && ["resuelto", "cerrado"].includes(estado)) {
      if (!tecnico_confirma) return fallo("Regla de seguridad: un ticket de prioridad alta solo lo cierra un técnico. Indica el nombre del técnico en tecnico_confirma.");
      const { data: tec } = await db.from("tecnicos").select("nombre").ilike("nombre", tecnico_confirma).maybeSingle();
      if (!tec) return fallo(`"${tecnico_confirma}" no es un técnico registrado. No se cerró el ticket.`);
      autor = tec.nombre;
    }
    const cambios = { estado };
    if (!t.fecha_primera_respuesta) cambios.fecha_primera_respuesta = new Date().toISOString();
    const { error: e2 } = await db.from("tickets").update(cambios).eq("id", t.id);
    if (e2) return fallo(e2.message);
    await db.from("historial").insert({ ticket_id: t.id, estado, nota, autor });
    return ok({ mensaje: `Ticket ${radicado} pasó de '${t.estado}' a '${estado}'`, autor });
  }
);

// 5. buscar_solucion (consulta)
server.tool(
  "buscar_solucion",
  "Busca en la base de conocimiento de TI soluciones para un problema descrito en palabras normales y devuelve las 3 más parecidas con sus pasos.",
  { texto: z.string().trim().min(3).max(300) },
  async ({ texto }) => {
    const { data, error } = await db.rpc("buscar_solucion", { texto });
    if (error) return fallo(error.message);
    const utiles = data.filter((s) => s.coincidencias > 0);
    return ok(utiles.length ? utiles : { mensaje: "No hay una solución conocida; se recomienda crear un ticket." });
  }
);

// 6. resumen_tiempos (consulta)
server.tool(
  "resumen_tiempos",
  "Muestra, por prioridad, cuántos tickets están dentro y fuera del tiempo de atención (alta 4 h, media 24 h, baja 72 h) y cuántos vencen en las próximas 2 horas.",
  {},
  async () => {
    const { data, error } = await db.from("v_resumen_tiempos").select("*");
    if (error) return fallo(error.message);
    return ok(data);
  }
);

// 7. indicadores (consulta)
server.tool(
  "indicadores",
  "Devuelve los indicadores de la mesa de ayuda: tiempo promedio de primera respuesta (minutos), porcentaje atendido a tiempo, tickets por categoría y porcentaje resuelto con la base de conocimiento.",
  {},
  async () => {
    const { data, error } = await db.from("v_indicadores").select("*").single();
    if (error) return fallo(error.message);
    return ok(data);
  }
);

await server.connect(new StdioServerTransport());
console.error("Servidor MCP mesa-ayuda-ti listo (stdio)");
