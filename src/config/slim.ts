import type { AppId } from "@/lib/api/types";
import type { FeatureId } from "./features";

/**
 * EYY 精简 fork 的删留名单（唯一来源，见 SLIM-PLAN.md）。
 * 后端对应：`src-tauri/src/scope.rs` 的 `SLIM_DISABLED_FEATURES` / `SLIM_APP_IDS`，
 * 两边改动必须同步。
 */

/** 只保留的应用：Claude Code + Codex */
export const SLIM_APP_IDS: readonly AppId[] = ["claude", "codex"];

export function isSlimApp(app: AppId): boolean {
  return SLIM_APP_IDS.includes(app);
}

/**
 * 硬关的功能：MCP、Skills、提示词、会话、本地路由（连带聚合与故障转移）。
 * 不看用户设置，入口不出现、后端不读写。
 */
export const SLIM_DISABLED_FEATURES: readonly FeatureId[] = [
  "mcp",
  "skills",
  "prompts",
  "sessions",
  "routing",
  "stack",
];

export function isSlimDisabledFeature(feature: FeatureId): boolean {
  return SLIM_DISABLED_FEATURES.includes(feature);
}
