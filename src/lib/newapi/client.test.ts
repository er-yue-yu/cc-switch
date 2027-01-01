import { describe, expect, it, vi } from "vitest";
import {
  formatBalance,
  newApiEnsureToken,
  newApiLogin,
  newApiSelf,
  parsePricing,
  ratioLabel,
} from "./client";

const jsonRes = (body: any, status = 200) =>
  ({ ok: status < 300, status, json: async () => body }) as Response;

describe("newApiLogin", () => {
  it("解析 access_token 与用户", async () => {
    const f = vi.fn(async (..._a: any[]) =>
      jsonRes({
        success: true,
        data: { id: 7, username: "lanqi", access_token: "nap_x" },
      }),
    );
    const s = await newApiLogin("lanqi", "pw", f as any);
    expect(s).toMatchObject({ userId: 7, username: "lanqi", accessToken: "nap_x" });
    expect(f.mock.calls[0][0]).toContain("/api/user/login");
  });
  it("失败抛 message", async () => {
    const f = vi.fn(async (..._a: any[]) =>
      jsonRes({ success: false, message: "密码错误" }),
    );
    await expect(newApiLogin("a", "b", f as any)).rejects.toThrow("密码错误");
  });
});

describe("newApiSelf", () => {
  it("quota 换算余额并带 New-Api-User 头", async () => {
    const f = vi.fn(async (..._a: any[]) =>
      jsonRes({
        success: true,
        data: { id: 7, username: "lanqi", quota: 1500000, used_quota: 5, group: "GPT特惠" },
      }),
    );
    const self = await newApiSelf(
      { userId: 7, username: "lanqi", accessToken: "t" },
      f as any,
    );
    expect(self.balanceUsd).toBe(3);
    expect(formatBalance(self.balanceUsd)).toBe("$3.00");
    const headers = (f.mock.calls[0][1] as any).headers;
    expect(headers["New-Api-User"]).toBe("7");
    expect(headers.Authorization).toBe("Bearer t");
  });
  it("401 提示重新登录", async () => {
    const f = vi.fn(async (..._a: any[]) => jsonRes({}, 401));
    await expect(
      newApiSelf({ userId: 1, username: "a" }, f as any),
    ).rejects.toThrow("重新登录");
  });
});

describe("parsePricing", () => {
  const body = {
    success: true,
    group_ratio: { ALL: 0.3, "GPT特惠": 0.15 },
    data: [
      {
        model_name: "gpt-6.3-astra",
        model_ratio: 37.5,
        completion_ratio: 2,
        enable_groups: ["ALL", "GPT特惠"],
      },
    ],
  };
  it("按用户分组倍率", () => {
    const [m] = parsePricing(body, "GPT特惠");
    expect(m.ratio).toBe(0.15);
    expect(ratioLabel(m)).toBe("0.15x");
  });
  it("无分组取最小倍率", () => {
    expect(parsePricing(body)[0].ratio).toBe(0.15);
  });
});

describe("newApiEnsureToken", () => {
  it("复用同名令牌并补 sk- 前缀", async () => {
    const f = vi.fn(async (..._a: any[]) =>
      jsonRes({
        success: true,
        data: { items: [{ id: 1, name: "cc-switch-eyy", key: "abc" }] },
      }),
    );
    await expect(
      newApiEnsureToken({ userId: 1, username: "a" }, f as any),
    ).resolves.toBe("sk-abc");
    expect(f).toHaveBeenCalledTimes(1);
  });
  it("不存在则创建后取 key", async () => {
    const f = vi
      .fn()
      .mockResolvedValueOnce(jsonRes({ success: true, data: { items: [] } }))
      .mockResolvedValueOnce(jsonRes({ success: true, data: {} }))
      .mockResolvedValueOnce(
        jsonRes({
          success: true,
          data: { items: [{ id: 2, name: "cc-switch-eyy", key: "xyz" }] },
        }),
      );
    await expect(
      newApiEnsureToken({ userId: 1, username: "a" }, f as any),
    ).resolves.toBe("sk-xyz");
  });
});
