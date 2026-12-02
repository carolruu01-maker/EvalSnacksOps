# Tool 实现目录

运行注册配置位于 `data/tools.json`。可执行实现及 Zod 输入/输出契约位于 `src/lib/tools/definitions.ts`，统一启用检查和测试入口位于 `src/lib/registry/tools.ts`。

API 从实现生成完整 JSON Schema，并将其转换为纯 JSON 后发送到客户端，避免 React Server Components 序列化警告。修改配置不能注册任意可执行代码。`query_products`、`query_activities`、`query_coupons`、`calculate_price`、`query_orders`、`query_logistics` 均读取当前服务端数据；旧 `tool-*` ID 保留兼容首版记录。
