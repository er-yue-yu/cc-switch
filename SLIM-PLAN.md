# EYY 精简 Fork 计划（分支 slim-eyy）

目标：以用户 new-api 中转为主、默认置顶的专用客户端；其他供应商预设保留精简版。
后续阶段：new-api 登录 / 余额 / 模型倍率标注（本阶段不做）、我们的供应商置顶默认（本阶段不做）。

## 用户确认的删留

- 删：2 MCP、3 Skills、4 提示词、5 会话阅读、6 云同步、7 本地路由代理+协议转换、
  8 多供应商聚合、9 故障转移、13 多语言（只留 zh）
- 1 工具只留 Codex + Claude Code
- 留：10 本地用量、11 预设精简、12 deeplink、14 主题、15 导入导出、16 托盘、17 自动更新
- 未点名：插件页、授权中心保留（官方卡/额度依赖）

## 结构摸底（上游 v4.0.67）

- 前端 React：`src/App.tsx`（视图路由）、`src/components/{mcp,skills,prompts,sessions,proxy,usage,...}`、
  `src/config/*ProviderPresets.ts`（每工具一份预设）、`src/i18n/locales/*.json`（9 语言）、
  `src/lib/api/*.ts`（Tauri invoke 封装）
- 后端 Rust：`src-tauri/src/` 每工具一个 `*_config.rs`（20 个 AppType）、`proxy/`（本地路由+故障转移）、
  `mcp/`、`session_manager/`、`services/`、`commands/`（invoke 入口）、`database/`
- 关键发现：上游自带功能开关机制——`scope::Feature`（后端）+ `src/config/features.ts`（前端），
  关掉的功能入口消失且后端不读写文件；应用启用名单 `managedApps` 同理（`scope::app_enabled`）。
  这是本 fork 的精简切入点：先硬关，再逐步物理删除，任何一步都可回退。

## 第一阶段（本分支已做）

1. 新增 `src/config/slim.ts`：精简名单唯一来源（应用、功能）。
2. 功能硬关（前后端一致）：mcp / skills / prompts / sessions / routing / stack
   （stack=聚合，routing 关则故障转移随之失效）。
   前端 `features.ts:isFeatureSwitchedOn`、后端 `scope.rs:Feature::switched_on`。
   设置页功能开关列表不再显示已删功能（`FeatureToggles.tsx` 过滤）。
3. 应用只留 claude + codex：前端 `appConfig.tsx:isAppManaged/resolveVisibleApps`、
   后端 `scope.rs:app_enabled/enabled_apps`（测试注入名单不受影响）。
4. i18n 只留 zh：删 8 个语言包，`languages.ts` 只留 zh，`i18n/index.ts` 只加载 zh；
   后端语言表与 tray 映射同步，`tests/config/languages.json` 同步。
5. 云同步入口删除：设置页移除 WebdavSyncSection 并删组件文件（后端 sync 命令与
   settings 字段暂留，避免数据库/设置兼容问题，第二阶段物理删）。

## 第二阶段（待做，按风险从低到高）

1. 预设精简（11）：claude/codex 预设各约 150 条，保留常用（官方、DeepSeek、GLM、Kimi、
   通义、硅基流动、OpenRouter、PackyCode 等）+ 我们的 new-api 置顶默认（与登录功能一起做）。
   注意预设被 presetFamilies/presetSortOrder/测试引用，删条目要同步。
2. 物理删前端页面：components/{mcp,skills,prompts,sessions,proxy,hermes,openclaw,workspace}、
   lib/api/{mcp,skills,prompts,sessions,proxy,failover,hermes,openclaw,...}、App.tsx 对应视图。
   前置：确认 usage 页不依赖 sessions 组件（用量导入读会话日志，后端保留）。
3. 物理删后端模块：proxy/、mcp/、session_manager/、其他工具 *_config.rs 与 AppType 变体。
   风险最高：AppType 枚举被 database/services/commands/tray 全面 match，
   删变体要改全部 match 臂 + 数据库迁移兼容（老库里有其他应用的供应商行）。
   建议在专用客户端定型、确认不回滚上游后再做。
4. 云同步后端：services/sync、commands 里的 webdav/s3 命令、settings 字段。
5. 依赖瘦身：删页面后用 knip 找无用依赖（codemirror markdown 等可能只剩 prompts 用）。

## 风险与顺序原则

- 每步保持 `pnpm typecheck` 可过；后端 `cargo check` 需 Rust 工具链（本机暂无，CI/服务器验证）。
- 硬关阶段不删数据：老用户库里的 MCP/Skills/其他应用供应商原样保留，只是不可见不读写。
- 与上游同步：硬关改动集中在 slim.ts + 4 个小文件，rebase 冲突面小；物理删除后冲突面变大，
  同步上游前先评估。
