# Titan MCP server

Exposes Titan's data and calculators over the [Model Context Protocol](https://modelcontextprotocol.io).

| Tool | What it does |
|---|---|
| `search_powders` | Scorecard search with vegan / certified / price filters |
| `check_certification` | Certification status + lot-verification link |
| `calculate_targets` | Calorie & protein targets + fat/lean projection |
| `protein_food_sources` | Whole foods ranked by protein per 100 kcal |
| `query_knowledge_base` | Cited passages from the RAG knowledge base |

Also: resource `titan://methodology/titan-score` and prompt `compare_powders`.

## Use it from Claude Desktop

```json
{
  "mcpServers": {
    "titan": {
      "command": "python",
      "args": ["-m", "titan_mcp.server"],
      "cwd": "/path/to/titan-platform/mcp_server"
    }
  }
}
```
Read-only by design; numbers come from deterministic code, not from the model.
