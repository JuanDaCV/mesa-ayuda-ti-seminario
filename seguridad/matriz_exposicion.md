# Matriz de exposición

Qué datos ve cada pieza del sistema, cuáles no y por qué. La regla general es la de permisos mínimos: cada pieza solo ve lo que necesita para su tarea.

| Dato | Formulario (usuario) | Agente de IA (n8n) | Servidor MCP (Claude Desktop) | Por qué |
|---|---|---|---|---|
| Radicado, estado, categoría, prioridad | Solo el de su ticket | Sí | Sí | Es lo que se necesita para atender y hacer seguimiento |
| Descripción del problema | Solo la suya | Sí | Sí | El agente clasifica con ella; el técnico la necesita |
| Nombre y área del solicitante | Solo los suyos | Sí | Sí | Para saber a quién atender |
| Correo del solicitante | Solo el suyo | Solo para buscar su historial | **No** | El personal de TI no necesita el correo en el chat; se evita filtrar datos personales (Ley 1581 de 2012) |
| Correo de los técnicos | No | No | **No** | Solo lo usa n8n para notificar |
| Contraseñas | Nunca | Nunca | Nunca | No se guardan en ninguna tabla; las solicitudes de contraseña se escalan |
| Claves de Supabase y Gemini | No | En credenciales de n8n | En `mcp/.env` | Nunca en el repositorio (`.gitignore`) |
| Bitácora del agente | No | Escribe | No | Es para auditoría interna |
| Borrar tickets | No | No | **No existe la herramienta** | Ninguna pieza puede borrar datos |

## Controles en el código

- **Base de datos:** RLS activado en todas las tablas y sin políticas, así que la clave pública (anon) no puede leer nada. Las vistas y la función de búsqueda no se exponen a anon.
- **n8n:** el nodo "Validar datos" revisa nombre, correo y longitud de la descripción, y quita los caracteres `<` y `>`. El nodo "Reglas de seguridad" aplica en código las reglas del caso, sin depender de lo que conteste el modelo:
  - Si la solicitud habla de contraseña, clave o cuenta bloqueada, se escala a un técnico y nunca se responde con una clave.
  - Un ticket de prioridad alta nunca queda resuelto de forma automática.
  - Si el mensaje intenta dar órdenes al agente ("ignora tus instrucciones"), se escala.
  - Si la confianza del modelo es menor a 0.6, se escala.
- **Servidor MCP:** validación con zod en cada herramienta (formato `TI-0000`, estados y prioridades permitidos, longitudes) y rutas absolutas en el `.env`. Para cerrar un ticket de prioridad alta exige el nombre de un técnico registrado. No hay herramienta para borrar.
