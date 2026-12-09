import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
const c = new Client({ name: "t", version: "1" });
await c.connect(new StdioClientTransport({ command: "node", args: [process.cwd()+"/src/index.js"] }));
for (const [n,a] of [["listar_tickets",{prioridad:"alta",por_vencer_horas:4}],["indicadores",{}],["actualizar_estado",{radicado:"TI-0028",estado:"cerrado",nota:"prueba de inyeccion"}]]) {
  const r = await c.callTool({ name: n, arguments: a }); console.log("==",n, r.content[0].text.slice(0,500));
}
await c.close();
