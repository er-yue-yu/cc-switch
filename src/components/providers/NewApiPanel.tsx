import { useCallback, useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { toast } from "@/lib/toast";
import type { Provider } from "@/types";
import type { AppId } from "@/lib/api";
import { providersApi } from "@/lib/api/providers";
import { generateThirdPartyAuth, generateThirdPartyConfig } from "@/config/codexProviderPresets";
import {
  NEWAPI_BASE,
  NEWAPI_PROVIDER_NAME,
  formatBalance,
  newApiEnsureToken,
  newApiLogin,
  newApiModels,
  newApiSelf,
  ratioLabel,
  type NewApiModel,
  type NewApiSelf,
  type NewApiSession,
} from "@/lib/newapi/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

/**
 * EYY 中转登录面板：登录 new-api 账号（与控制台共用数据），显示余额与
 * 模型倍率，点模型自动建令牌、写入供应商并切换为当前。
 * 未登录不影响其他供应商。
 */
export function NewApiPanel({
  appId,
  providers,
}: {
  appId: AppId;
  providers: Record<string, Provider>;
}) {
  const [session, setSession] = useState<NewApiSession | null>(null);
  const [self, setSelf] = useState<NewApiSelf | null>(null);
  const [models, setModels] = useState<NewApiModel[]>([]);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [currentModel, setCurrentModel] = useState<string>("");

  const refresh = useCallback(async (s: NewApiSession) => {
    const me = await newApiSelf(s);
    setSelf(me);
    setModels(await newApiModels(s, me.group));
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const raw = await invoke<string | null>("newapi_session_load");
        if (!raw) return;
        const s = JSON.parse(raw) as NewApiSession;
        setSession(s);
        await refresh(s);
      } catch {
        /* 会话过期：保持未登录态，提示在登录时给出 */
      }
    })();
  }, [refresh]);

  if (appId !== "claude" && appId !== "codex") return null;

  const doLogin = async () => {
    setBusy(true);
    try {
      const s = await newApiLogin(username.trim(), password);
      setPassword("");
      setSession(s);
      await invoke("newapi_session_save", {
        sessionJson: JSON.stringify(s),
      }).catch(() => undefined);
      await refresh(s);
      toast.success(`已登录 EYY 中转：${s.username}`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "登录失败");
    } finally {
      setBusy(false);
    }
  };

  const doLogout = async () => {
    await invoke("newapi_session_clear").catch(() => undefined);
    setSession(null);
    setSelf(null);
    setModels([]);
  };

  const pickModel = async (m: NewApiModel) => {
    if (!session) return;
    setBusy(true);
    try {
      const key = await newApiEnsureToken(session);
      const existing = Object.values(providers).find(
        (p) => p.name === NEWAPI_PROVIDER_NAME,
      );
      const provider: Provider =
        appId === "codex"
          ? {
              id: existing?.id ?? "eyy-newapi",
              name: NEWAPI_PROVIDER_NAME,
              websiteUrl: NEWAPI_BASE,
              category: "third_party",
              settingsConfig: {
                auth: generateThirdPartyAuth(key),
                config: generateThirdPartyConfig(
                  NEWAPI_PROVIDER_NAME,
                  `${NEWAPI_BASE}/v1`,
                  m.name,
                ),
              },
            }
          : {
              id: existing?.id ?? "eyy-newapi",
              name: NEWAPI_PROVIDER_NAME,
              websiteUrl: NEWAPI_BASE,
              category: "third_party",
              settingsConfig: {
                env: {
                  ANTHROPIC_BASE_URL: NEWAPI_BASE,
                  ANTHROPIC_AUTH_TOKEN: key,
                  ANTHROPIC_MODEL: m.name,
                },
              },
            };
      if (existing) await providersApi.update(provider, appId, existing.id);
      else await providersApi.add(provider, appId);
      await providersApi.switch(provider.id, appId);
      setCurrentModel(m.name);
      toast.success(`已切换到 ${NEWAPI_PROVIDER_NAME} · ${m.name}`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "配置失败");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-panel border border-border bg-card px-4 py-3 space-y-3">
      <div className="flex items-center gap-3 flex-wrap">
        <span className="font-medium">{NEWAPI_PROVIDER_NAME}</span>
        {session && self ? (
          <>
            <span className="text-body text-fg-2">
              {self.username} · 余额 {formatBalance(self.balanceUsd)}
              {self.group ? ` · ${self.group}` : ""}
            </span>
            <Button
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={() => refresh(session).catch((e) => toast.error(String(e?.message ?? e)))}
            >
              刷新余额
            </Button>
            <Button size="sm" variant="ghost" onClick={doLogout}>
              退出登录
            </Button>
          </>
        ) : (
          <>
            <Input
              className="w-36"
              placeholder="new-api 用户名"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
            />
            <Input
              className="w-36"
              type="password"
              placeholder="密码"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && doLogin()}
            />
            <Button size="sm" disabled={busy || !username || !password} onClick={doLogin}>
              登录
            </Button>
            <span className="text-body text-fg-2">
              登录后自动配置，余额与控制台共用
            </span>
          </>
        )}
      </div>
      {session && models.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {models.map((m) => (
            <Button
              key={m.name}
              size="sm"
              variant={currentModel === m.name ? "default" : "outline"}
              disabled={busy}
              onClick={() => pickModel(m)}
              title={`可用分组：${m.groups.join("、")}`}
            >
              {m.name} · {ratioLabel(m)}
            </Button>
          ))}
        </div>
      )}
    </div>
  );
}
