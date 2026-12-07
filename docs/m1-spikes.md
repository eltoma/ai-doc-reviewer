# M1 spike results

| Spike | Result | Evidence |
|---|---|---|
| S1 markdown line numbers | pass | `tests/md/line-numbers.test.ts`；段落、列表、表格、fence、hr、数学块均带 `data-line` / `data-line-end` |
| S2 PlantUML `data-source-line` | pass | Chromium + Vite；`!pragma svginteractive true` 后 SVG 含 `data-source-line`；`tests/e2e/spike-plantuml.spec.ts` |
| S3 Graphviz id injection | pass | `@viz-js/viz` 保留 node/edge 的 `id` 属性（Node 脚本验证） |
| S4 Mermaid flowchart mapping | pass | 节点与边可从 SVG id 映射回源码行；`tests/e2e/spike-mermaid.spec.ts`、`tests/md/mermaid-map.test.ts` |

## Notes

- PlantUML 的 TeaVM 产物在 Node 下需要 canvas；改在 Chromium 中验证，与应用实际运行环境一致。
- Graphviz 的 `id` 注入器与 Mermaid 的源码映射器将在 M8 接入渲染管线。
- 生产构建必须保持 `build.minify: false`，M8 用真实 PlantUML chunk 再验一次。
