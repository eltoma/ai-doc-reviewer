# 技术栈与参考实现同构：React + TypeScript + Vite + markdown-it + Vitest/Playwright，服务端零依赖

前端使用 React + TypeScript + Vite，Markdown 用 markdown-it，代码高亮 Shiki、公式 KaTeX，测试用 Vitest 与 Playwright；服务端只用 Node http + fs/promises，不引入 Web 框架。理由是难点在渲染与锚点集成，同构栈可直接借鉴已验证的行号注入、渲染器覆写与 TeaVM 构建约束；服务端接口很少，零依赖降低供应链面。

**Consequences**: Vite 8 下用 `build.minify: false` 保护 TeaVM 产物，并保留回归测试；crypto 需保留 js-sha256 降级路径。
