import { vi, it, expect, afterEach } from "vitest";
afterEach(() => {
  vi.useRealTimers();
});
async function mockCall(method, url, code, failures = 1, warm = false) {
  vi.resetModules();
  const api = (await import("../src/api/axiosInstance")).default;
  let count = 0;
  if (warm)
    await api.get("/warm", {
      adapter: async (config) => ({ status: 200, data: {}, config, headers: {} }),
    });
  vi.useFakeTimers();
  const adapter = async (config) => {
    count++;
    if (count <= failures) throw { config, response: { status: code } };
    return { status: 200, data: { ok: true }, config, headers: {} };
  };
  const result = api.request({ method, url, adapter }).then(
    () => true,
    () => false,
  );
  await vi.advanceTimersByTimeAsync(2200);
  return [await result, count];
}
it("recovers once from initial posts list HTTP 500", async () => {
  expect(await mockCall("get", "/api/posts?page=0&size=10", 500)).toEqual([true, 2]);
});
it("stops after one retry on persistent error", async () => {
  expect(await mockCall("get", "/api/project/all?page=0&size=9", 503, 3)).toEqual([false, 2]);
});
it("does not retry a warm public read", async () => {
  expect(await mockCall("get", "/api/posts", 500, 1, true)).toEqual([false, 1]);
});
it("does not retry a client error", async () => {
  expect(await mockCall("get", "/api/posts", 400)).toEqual([false, 1]);
});
it("does not retry a write", async () => {
  expect(await mockCall("post", "/api/posts", 500)).toEqual([false, 1]);
});
it("does not retry a sign-in", async () => {
  expect(await mockCall("post", "/auth/signin", 503)).toEqual([false, 1]);
});
it("does not retry protected or detail reads", async () => {
  expect(await mockCall("get", "/api/posts/42", 500)).toEqual([false, 1]);
});
