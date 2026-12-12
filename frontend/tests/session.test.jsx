import { it, beforeEach, afterEach, expect, vi } from "vitest";
import React, { act, useContext, useImperativeHandle } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import axios from "axios";
import api from "../src/api/axiosInstance";
import { signUpSendCode, findPassword, signIn, signOut } from "../src/api/authApi";
import { AuthContext, AuthProvider } from "../src/context/AuthContext";
import {
  getAccessToken,
  getResetToken,
  setResetToken,
  clearSession,
  startSession,
  renewSession,
  SESSION_MARKER,
} from "../src/api/session";
import Signin from "../src/pages/Signin";
import ResetPassword from "../src/pages/ResetPassword";

const ok = (config, data = {}) => ({
  status: 200,
  statusText: "OK",
  data: { data },
  headers: {},
  config,
});
const rejected = (config, status) => Promise.reject({ config, response: { status } });
const pending = () => {
  let resolve;
  const promise = new Promise((r) => {
    resolve = r;
  });
  return { resolve, promise };
};
let root, refresh;
const auth = React.createRef();
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
function Probe() {
  const session = useContext(AuthContext);
  useImperativeHandle(auth, () => session, [session]);
  return <span>{session.user?.nickname ?? "visitor"}</span>;
}
async function mount(content = <Probe />) {
  await act(async () =>
    root.render(
      <MemoryRouter>
        <AuthProvider>{content}</AuthProvider>
      </MemoryRouter>,
    ),
  );
}
beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  clearSession();
  window.alert = vi.fn();
  window.scrollTo = vi.fn();
  document.body.innerHTML = '<div id="root"></div>';
  root = createRoot(document.querySelector("#root"));
  refresh = vi
    .spyOn(axios, "post")
    .mockResolvedValue({ data: { data: { access_token: "renewed-example" } } });
  api.defaults.adapter = vi.fn(async (c) => ok(c, { id: 2, nickname: "Reader" }));
});
afterEach(async () => {
  await act(async () => root.unmount());
  vi.restoreAllMocks();
  clearSession();
});
it("login and reset credentials stay in memory", () => {
  startSession("access-example");
  setResetToken("reset-example");
  expect(getAccessToken()).toBe("access-example");
  expect(getResetToken()).toBe("reset-example");
  expect(Object.keys(localStorage)).toEqual([SESSION_MARKER]);
  expect(localStorage.getItem(SESSION_MARKER)).toBe("1");
  expect(sessionStorage.length).toBe(0);
  clearSession();
  expect(getAccessToken()).toBeNull();
  expect(getResetToken()).toBeNull();
  expect(localStorage.length).toBe(0);
});
it("silent visitor needs no session request", async () => {
  await mount();
  expect(auth.current.isLoggedIn).toBe(false);
  expect(refresh).not.toHaveBeenCalled();
  expect(api.defaults.adapter).not.toHaveBeenCalled();
});
it("reload restores account via credentialed cookie only", async () => {
  localStorage.setItem(SESSION_MARKER, "1");
  await mount();
  expect(auth.current.user).toEqual({ userId: 2, nickname: "Reader" });
  expect(refresh).toHaveBeenCalledExactlyOnceWith(
    "/auth/refresh",
    {},
    expect.objectContaining({ withCredentials: true }),
  );
  expect(api.defaults.adapter.mock.calls[0][0].headers.Authorization).toBe("Bearer renewed-example");
});
it("concurrent requests share renewal, and a later login survives a stale response", async () => {
  localStorage.setItem(SESSION_MARKER, "1");
  const d = pending();
  refresh.mockReturnValueOnce(d.promise);
  const requests = Promise.all([api.get("/api/user/me"), api.get("/api/project/mine")]);
  await vi.waitFor(() => expect(refresh).toHaveBeenCalledTimes(1));
  d.resolve({ data: { data: { access_token: "fresh" } } });
  await requests;
  expect(refresh).toHaveBeenCalledTimes(1);
  expect(api.defaults.adapter.mock.calls.map(([c]) => c.headers.Authorization)).toEqual([
    "Bearer fresh",
    "Bearer fresh",
  ]);
  const stale = pending();
  refresh.mockReturnValueOnce(stale.promise);
  const old = renewSession(10000);
  startSession("later");
  stale.resolve({ data: { data: { access_token: "old" } } });
  await expect(old).rejects.toThrow("Session changed");
  expect(getAccessToken()).toBe("later");
});
it("after simultaneous 401s only one renewal and one retry per request", async () => {
  startSession("previous");
  api.defaults.adapter = vi.fn(async (c) =>
    c.headers.Authorization === "Bearer previous" ? rejected(c, 401) : ok(c),
  );
  await Promise.all([api.get("/api/user/me"), api.get("/api/project/mine")]);
  expect(refresh).toHaveBeenCalledTimes(1);
  expect(api.defaults.adapter).toHaveBeenCalledTimes(4);
});
it("an expired session ends without a recursive logout call", async () => {
  startSession("previous");
  refresh.mockRejectedValueOnce({ response: { status: 401 } });
  api.defaults.adapter = vi.fn((c) => rejected(c, 401));
  await mount();
  expect(refresh).toHaveBeenCalledTimes(1);
  expect(api.defaults.adapter).toHaveBeenCalledTimes(1);
  expect(getAccessToken()).toBeNull();
  expect(auth.current.isLoggedIn).toBe(false);
  expect(auth.current.isLoading).toBe(false);
});
it("successful login keeps an accurate user ID through profile edits", async () => {
  await mount();
  await act(async () => auth.current.login({ id: 7, nickname: "Writer", accessToken: "test-token" }));
  await act(async () => auth.current.login({ nickname: "New name" }));
  expect(auth.current.user).toEqual({ userId: 7, nickname: "New name" });
  await signOut();
  expect(api.defaults.adapter.mock.calls[0][0].headers.Authorization).toBe("Bearer test-token");
});
it("public reads and view requests omit the bearer but private APIs receive it", async () => {
  startSession("signed-in");
  for (const path of [
    "/api/posts?page=0",
    "/api/posts/3",
    "/api/posts/3/comments",
    "/api/project/all?page=0",
    "/api/project/2",
    "/api/portfolios/share/sample",
  ]) {
    const r = await api.get(path);
    expect(r.config.headers.Authorization).toBeUndefined();
  }
  expect((await api.patch("/api/posts/3/views")).config.headers.Authorization).toBeUndefined();
  for (const path of ["/api/project/mine", "/api/user/me", "/api/posts/3/like/status"]) {
    const r = await api.get(path);
    expect(r.config.headers.Authorization).toBe("Bearer signed-in");
  }
});
it("authentication errors never trigger a session refresh", async () => {
  startSession("old-test");
  api.defaults.adapter = vi.fn((c) => rejected(c, 401));
  await expect(signIn({})).rejects.toBeDefined();
  expect(refresh).not.toHaveBeenCalled();
  expect(api.defaults.adapter.mock.calls[0][0].headers.Authorization).toBeUndefined();
});
it("verification email stays in form body including plus sign", async () => {
  const email = "person+label@example.test";
  for (const fn of [signUpSendCode, findPassword]) {
    const res = await fn(email);
    expect(res.config.url).not.toContain("?");
    expect(new URLSearchParams(res.config.data).get("email")).toBe(email);
    expect(res.config.headers.getContentType()).toContain("application/x-www-form-urlencoded");
  }
});
it("reset page directs user to verification after a reload", async () => {
  await mount(<ResetPassword />);
  expect(document.querySelector("a")?.getAttribute("href")).toBe("/forgot-password");
});
it("sign-in form never logs the sign-in response", async () => {
  const log = vi.spyOn(console, "log").mockImplementation(() => {});
  api.defaults.adapter = vi.fn(async (c) =>
    ok(c, { id: 7, nickname: "Reader", accessToken: "local-test-value" }),
  );
  await mount(
    <>
      <Probe />
      <Signin />
    </>,
  );
  await act(async () =>
    document
      .querySelector("form")
      .dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })),
  );
  expect(auth.current.user?.userId).toBe(7);
  expect(getAccessToken()).toBe("local-test-value");
  expect(log).not.toHaveBeenCalled();
  expect(localStorage.getItem("accessToken")).toBeNull();
});
it("legacy storage migrates to a non-sensitive marker", async () => {
  for (const key of ["accessToken", "resetToken", "token", "nickname"])
    localStorage.setItem(key, "legacy");
  vi.resetModules();
  await import("../src/api/session");
  expect(Object.keys(localStorage)).toEqual([SESSION_MARKER]);
});

it("trims the deployment URL for both sign-in and session renewal", async () => {
  const baseURL = "https://api.example.test";
  vi.stubEnv("VITE_API_BASE_URL", ` ${baseURL}\n`);
  vi.resetModules();
  try {
    const { default: client } = await import("../src/api/axiosInstance");
    const { signIn } = await import("../src/api/authApi");
    const { renewSession } = await import("../src/api/session");
    client.defaults.adapter = async (config) => ok(config);
    const { config } = await signIn({});
    await renewSession(10000);
    expect(config.baseURL).toBe(baseURL);
    expect(refresh).toHaveBeenCalledExactlyOnceWith("/auth/refresh", {}, expect.objectContaining({ baseURL }));
  } finally {
    vi.unstubAllEnvs();
    vi.resetModules();
  }
});
