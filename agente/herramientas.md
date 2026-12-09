# Agente clasificador

- **Dónde vive:** nodo AI Agent de n8n, con el modelo Gemini 3.5 Flash Lite (temperatura 0.1).
- **Prompt del sistema:** `prompt_sistema.md`.
- **Salida:** JSON con esquema fijo, validado por el nodo "Esquema JSON fijo" (Structured Output Parser).

## Herramientas del agente (3)

| Herramienta | Qué hace | Fuente |
|---|---|---|
| `buscar_solucion` | Busca en la base de conocimiento (12 soluciones) y devuelve las 3 más parecidas | Función `buscar_solucion()` de Supabase |
| `historial_solicitante` | Últimos 5 tickets del mismo correo, para detectar problemas repetidos | Tabla `tickets` |
| `carga_tecnicos` | Técnicos con sus categorías y número de tickets abiertos, para asignar al de menor carga | Vista `v_carga_tecnicos` |

## Esquema de salida

```json
{
  "categoria": "hardware | software | red | accesos | otro",
  "prioridad": "alta | media | baja",
  "escalar": true,
  "motivo_escalamiento": "texto",
  "solucion_id": 2,
  "tecnico_id": 1,
  "respuesta_usuario": "texto para el empleado",
  "confianza": 0.9
}
```

## Escalamiento a una persona

El ticket se escala a un técnico en estos casos:

- es una solicitud de contraseña o de cuenta bloqueada;
- hay un intento de inyección de instrucciones;
- la confianza del modelo es menor a 0.6.

Estas reglas se aplican también en código, en el nodo "Reglas de seguridad".

## Bitácora

Cada decisión del agente queda en la tabla `bitacora_agente` con el radicado, el texto de entrada, el JSON que devolvió el modelo y la decisión final. Se consulta con:

```sql
select fecha, radicado, decision, salida from bitacora_agente order by id desc;
```
