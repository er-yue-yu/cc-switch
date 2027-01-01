/**
 * EYY new-api 联动客户端（纯函数，fetch 可注入便于单测）。
 * 接口以 new-api v1.0.0 为准：
 * - POST /api/user/login {username,password} -> {success,data:{id,username,access_token?,refresh_token?}}
 *   v1 登录同时下发 refresh cookie；桌面端读不到 Set-Cookie，优先用返回体里的
 *   access_token（字段名做容错），没有则回退 credentials:include 的 cookie 会话。
 * - GET /api/user/self -> data.quota（500000 quota = $1）、data.group
 * - GET /api/pricing -> data[] {model_name,model_ratio,completion_ratio,enable_groups}
 *   + group_ratio {分组:倍率}（公开接口，已实测 api.eryueyu.xyz）
 * - GET /api/token/?p=1&size=100 列令牌；POST /api/token/ 建令牌；
 *   POST /api/token/:id/key 取完整 key（v1 列表只给掩码时用，容错处理）
 */
export const NEWAPI_BASE = "https://api.eryueyu.xyz";
export const NEWAPI_PROVIDER_NAME = "EYY 中转";
export const NEWAPI_TOKEN_NAME = "cc-switch-eyy";
export const QUOTA_PER_USD = 500000;

export interface NewApiSession {
  userId: number;
  username: string;
  accessToken?: string;
  refreshToken?: string;
}

export interface NewApiSelf {
  id: number;
  username: string;
  quota: number;
  usedQuota: number;
  group: string;
  balanceUsd: number;
}

export interface NewApiModel {
  name: string;
  modelRatio: number;
  completionRatio: number;
  groups: string[];
  /** 对当前用户分组生效的倍率（无分组信息时取可用分组最小值） */
  ratio: number;
}

type FetchFn = typeof fetch;

async function apiJson(
  fetchFn: FetchFn,
  path: string,
  init: RequestInit = {},
  session?: NewApiSession,
): Promise<any> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(init.headers as Record<string, string> | undefined),
  };
  if (session?.accessToken) {
    headers.Authorization = `Bearer ${session.accessToken}`;
  }
  if (session?.userId) headers["New-Api-User"] = String(session.userId);
  const res = await fetchFn(`${NEWAPI_BASE}${path}`, {
    ...init,
    headers,
    credentials: "include",
  });
  if (res.status === 401 || res.status === 403) {
    throw new Error("登录已过期，请重新登录");
  }
  const body = await res.json().catch(() => null);
  if (!res.ok || body?.success === false) {
    throw new Error(body?.message || `请求失败（${res.status}）`);
  }
  return body;
}

export async function newApiLogin(
  username: string,
  password: string,
  fetchFn: FetchFn = fetch,
): Promise<NewApiSession> {
  const body = await apiJson(fetchFn, "/api/user/login", {
    method: "POST",
    body: JSON.stringify({ username, password }),
  });
  const d = body?.data ?? {};
  if (!d.id && !d.username) throw new Error(body?.message || "登录失败");
  return {
    userId: Number(d.id ?? 0),
    username: String(d.username ?? username),
    accessToken: d.access_token ?? d.accessToken ?? d.token ?? undefined,
    refreshToken: d.refresh_token ?? d.refreshToken ?? undefined,
  };
}

export async function newApiSelf(
  session: NewApiSession,
  fetchFn: FetchFn = fetch,
): Promise<NewApiSelf> {
  const body = await apiJson(fetchFn, "/api/user/self", {}, session);
  const d = body?.data ?? {};
  const quota = Number(d.quota ?? 0);
  return {
    id: Number(d.id ?? session.userId),
    username: String(d.username ?? session.username),
    quota,
    usedQuota: Number(d.used_quota ?? 0),
    group: String(d.group ?? ""),
    balanceUsd: quota / QUOTA_PER_USD,
  };
}

export function parsePricing(
  body: any,
  userGroup?: string,
): NewApiModel[] {
  const groupRatio: Record<string, number> = body?.group_ratio ?? {};
  const rows: any[] = Array.isArray(body?.data) ? body.data : [];
  return rows
    .filter((r) => r?.model_name)
    .map((r) => {
      const groups: string[] = Array.isArray(r.enable_groups)
        ? r.enable_groups
        : [];
      let ratio: number;
      if (userGroup && groupRatio[userGroup] != null && groups.includes(userGroup)) {
        ratio = Number(groupRatio[userGroup]);
      } else {
        const vals = groups
          .map((g) => groupRatio[g])
          .filter((v) => v != null)
          .map(Number);
        ratio = vals.length ? Math.min(...vals) : 1;
      }
      return {
        name: String(r.model_name),
        modelRatio: Number(r.model_ratio ?? 0),
        completionRatio: Number(r.completion_ratio ?? 1),
        groups,
        ratio,
      };
    });
}

export async function newApiModels(
  session?: NewApiSession,
  userGroup?: string,
  fetchFn: FetchFn = fetch,
): Promise<NewApiModel[]> {
  const body = await apiJson(fetchFn, "/api/pricing", {}, session);
  return parsePricing(body, userGroup);
}

/** 建/复用专用 API 令牌，返回完整 sk- key。 */
export async function newApiEnsureToken(
  session: NewApiSession,
  fetchFn: FetchFn = fetch,
): Promise<string> {
  const list = await apiJson(
    fetchFn,
    "/api/token/?p=1&size=100",
    {},
    session,
  );
  const items: any[] =
    list?.data?.items ?? list?.data ?? [];
  const existing = items.find((t) => t?.name === NEWAPI_TOKEN_NAME);
  if (existing) {
    const key = await resolveTokenKey(session, existing, fetchFn);
    if (key) return key;
  }
  await apiJson(
    fetchFn,
    "/api/token/",
    {
      method: "POST",
      body: JSON.stringify({
        name: NEWAPI_TOKEN_NAME,
        unlimited_quota: true,
        expired_time: -1,
        model_limits_enabled: false,
      }),
    },
    session,
  );
  const list2 = await apiJson(
    fetchFn,
    "/api/token/?p=1&size=100",
    {},
    session,
  );
  const created = (list2?.data?.items ?? list2?.data ?? []).find(
    (t: any) => t?.name === NEWAPI_TOKEN_NAME,
  );
  const key = created
    ? await resolveTokenKey(session, created, fetchFn)
    : null;
  if (!key) throw new Error("令牌已创建但取不到完整 Key，请到控制台复制");
  return key;
}

async function resolveTokenKey(
  session: NewApiSession,
  token: any,
  fetchFn: FetchFn,
): Promise<string | null> {
  const raw = String(token?.key ?? "");
  if (raw && !raw.includes("*")) return raw.startsWith("sk-") ? raw : `sk-${raw}`;
  if (token?.id) {
    try {
      const body = await apiJson(
        fetchFn,
        `/api/token/${token.id}/key`,
        { method: "POST" },
        session,
      );
      const k = String(body?.data?.key ?? body?.data ?? "");
      if (k) return k.startsWith("sk-") ? k : `sk-${k}`;
    } catch {
      /* 旧版无此接口 */
    }
  }
  return null;
}

export function formatBalance(usd: number): string {
  return `$${usd.toFixed(2)}`;
}

export function ratioLabel(m: NewApiModel): string {
  return `${m.ratio}x`;
}
