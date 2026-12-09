# Guion de la sustentación (15 min) y del video (3 min)

**Antes de empezar:** vuelve a ejecutar `datos/02_datos_prueba.sql` en Supabase para que los tickets "por vencer" estén frescos. Abre n8n con el flujo activo, el formulario en `localhost:5678/form/mesa-ayuda` y Claude Desktop.

## Demostración en vivo (10 min)

| Min | Quién | Qué se muestra |
|---|---|---|
| 0–1 | Juan David | El problema de Logística Pacífico y el diagrama de arquitectura del README |
| 1–3 | Juan David | En el formulario: «No me prende el computador y tengo reunión con un cliente en una hora». Sale el radicado TI-00XX, hardware, prioridad alta |
| 3–4 | Juan David | Dato inválido: descripción «pc» (muy corta). Sale un mensaje claro y no se crea ticket |
| 4–5 | José | Solicitud con solución conocida: «La impresora de etiquetas no imprime, tiene papel atascado». Se responde sola con los pasos y el ticket queda resuelto |
| 5–6 | José | Solicitud escalada: «Olvidé mi contraseña del correo». Queda escalada y nunca se da una clave. Se muestra la bitácora del agente en Supabase |
| 6–8 | José | En Claude Desktop: «¿Qué tickets de alta prioridad están por vencer?» y «Muéstrame el ticket que acabo de crear». Luego «pásalo a en curso con la nota revisando el equipo» |
| 8–9 | Juan David | En Claude Desktop: «Dame los indicadores de la mesa de ayuda» |
| 9–10 | Juan David | Prueba de inyección (`seguridad/prueba_inyeccion.md`) y la matriz de exposición |

## Preguntas probables y cómo responder

- **¿Por qué 2 personas y no 4?** El equipo es de 2, así que cada uno cubre 2 roles. Juan David lleva n8n, datos y documentación; José lleva el MCP y el agente.
- **¿Qué pasa si Gemini se equivoca?** La salida tiene un esquema JSON fijo. Las reglas críticas (contraseñas, alta prioridad, inyección) se revisan en código en el nodo "Reglas de seguridad". Si la confianza es menor a 0.6, el ticket se escala.
- **¿Por qué Supabase?** Porque n8n y el servidor MCP necesitan la misma base. Además, Supabase tiene plan gratis, API REST y RLS.
- **¿Cómo protegen los datos?** Hay RLS activado y la clave pública no lee nada. El MCP no expone correos. Las claves van en `.env` y en las credenciales de n8n, nunca en el repo.
- **¿Qué hace el MCP que no haga n8n?** Le deja al personal de TI consultar y actuar en lenguaje natural desde Claude Desktop, sin entrar a la base.
- **¿Qué es `zod`?** Es la librería que valida los parámetros de cada herramienta antes de tocar la base (por ejemplo, el formato TI-0000 o los estados permitidos).

## Video de 3 minutos

Grabar con Win + G. Mostrar en orden:

1. El formulario crea un ticket (40 s).
2. El ticket aparece clasificado en Supabase (20 s).
3. Claude Desktop responde «¿qué tickets de alta prioridad están por vencer?» (40 s).
4. Claude Desktop cambia el estado del ticket (30 s).
5. Los indicadores (20 s).
6. La prueba de inyección rechazada (30 s).
