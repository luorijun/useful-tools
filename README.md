# Useful Tools

面向程序调用与日常使用的无状态开发工具服务，构建于 Cloudflare Workers、Hono 与 Vite。

## 架构概览

- [src/main.ts](./src/main.ts)：Workers 入口与工具装配（调用 `createApp()` 并逐一 `app.register(...)`）
- `src/tools/*`：1 文件 1 工具，只依赖 `@/app` 中的 `define` 与 `ToolInputError`
- `src/app/*`：应用框架层，封装路由、HTTP 参数解析与执行、文档生成（Markdown / OpenAPI）、`hono/jsx` 服务端页面与客户端脚本

## 路径约定

- `/<id>`：工具执行端点，支持 `GET`（query）与 `POST`（`application/json`、`application/x-www-form-urlencoded`、`text/plain`）
- `/<id>/help`：单工具 Markdown 文档
- `/<id>/page`：交互式 Web 页面
- `/llms.txt` · `/llms-full.txt` · `/openapi.json`：服务发现与 OpenAPI 3.1.0 描述
- `/`：首页与工具目录

## 常用命令

```bash
bun run dev        # 启动本地开发服务
bun run lint       # Biome 格式与静态检查
bun run typecheck  # TypeScript 类型检查
bun test           # 运行测试
bun run build      # 构建 Workers 与静态资源产物
```

## 部署

`wrangler.jsonc` 将 Workers 主入口指向 [src/main.ts](./src/main.ts)，由 `@cloudflare/vite-plugin` 在 `vite build` 时生成客户端静态资源与部署配置。
