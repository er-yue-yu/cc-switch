/**
 * EYY 精简版预设名单：我们的中转置顶，其余只留常用几家。
 * 不在名单内的预设在添加供应商列表中隐藏（数据保留，兼容上游同步）。
 */
export const EYY_PRESET_NAME = "EYY 中转";

export const SLIM_PRESET_KEEP: Record<"claude" | "codex", string[]> = {
  claude: [
    EYY_PRESET_NAME,
    "Claude Official",
    "Kimi",
    "Kimi For Coding",
    "PackyCode",
    "DeepSeek",
    "Zhipu GLM",
    "QwenCloud",
    "MiniMax",
    "SiliconFlow",
    "OpenRouter",
    "火山 Coding Plan",
  ],
  codex: [
    EYY_PRESET_NAME,
    "OpenAI Official",
    "GitHub Copilot",
    "Kimi",
    "Kimi For Coding",
    "PackyCode",
    "DeepSeek",
    "Zhipu GLM",
    "QwenCloud",
    "MiniMax",
    "SiliconFlow",
    "OpenRouter",
    "火山 Coding Plan",
  ],
};

export function isSlimPresetKept(
  app: "claude" | "codex",
  name: string,
): boolean {
  return SLIM_PRESET_KEEP[app].includes(name);
}
