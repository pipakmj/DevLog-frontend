import { vi, it, beforeEach, afterEach, expect } from "vitest";
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter, Routes, Route, RouterProvider } from "react-router-dom";
import { getRepoCommits } from "../src/api/githubApi";
import LoadingSpinner from "../src/components/LoadingSpinner";
import api from "../src/api/axiosInstance";
import { AuthContext } from "../src/context/AuthContext";
import PostDetail from "../src/pages/PostDetail";
import PostList from "../src/pages/PostList";
import PostWrite from "../src/pages/PostWrite";
import ProjectDetail from "../src/pages/ProjectDetail";
import {
  getLikeStatus,
  updatePostViewCount,
  getPostDetail,
  getAllPosts,
  updatePost,
} from "../src/api/postApi";
import { getDetailProject, deleteProject } from "../src/api/projectApi";

vi.mock("../src/api/postApi", () => ({
  getPostDetail: vi.fn(),
  getAllPosts: vi.fn(),
  updatePost: vi.fn(),
  updatePostViewCount: vi.fn(),
  getLikeStatus: vi.fn(),
}));
vi.mock("../src/api/projectApi", () => ({
  getProjectsToPost: async () => ({ data: { data: [{ id: 6, title: "Other" }] } }),
  getDetailProject: vi.fn(),
  deleteProject: vi.fn(),
}));
vi.mock("../src/api/githubApi", () => ({
  getRepoCommits: vi.fn(),
  parseGithubUrl: () => ({ owner: "test", repo: "fixture" }),
}));
vi.mock("../src/utils/uploadImage", () => ({}));
vi.mock("../src/context/AuthContext", async () => ({
  AuthContext: (await import("react")).createContext({
    isLoggedIn: true,
    user: { userId: 1, nickname: "User" },
  }),
}));
vi.mock("../src/api/commentApi", () => ({ getComments: async () => ({ data: { data: [] } }) }));
vi.mock("@uiw/react-md-editor", () => ({
  default: Object.assign(() => null, { Markdown: () => null }),
  commands: { image: {}, getCommands: () => [] },
}));

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const post = {
  id: 42,
  title: "TIL",
  content: "Text",
  projectId: null,
  projectName: null,
  tags: ["java", "sql"],
  author: "User",
  views: 1,
};
let root;
beforeEach(() => {
  vi.clearAllMocks();
  getLikeStatus.mockResolvedValue({ data: { data: { isLiked: true, likeCount: 1 } } });
  updatePostViewCount.mockResolvedValue({ data: { data: null } });
  getDetailProject.mockResolvedValue({ data: { data: { id: 3, title: "Sample", userId: 1 } } });
  window.alert = vi.fn();
  window.scrollTo = vi.fn();
  document.body.innerHTML = '<div id="test"></div>';
  root = createRoot(document.querySelector("#test"));
  getPostDetail.mockResolvedValue({ data: { data: post } });
  getAllPosts.mockResolvedValue({
    data: { data: { content: [post], pageNumber: 0, totalPages: 1, last: true } },
  });
});
afterEach(async () => {
  await act(async () => root.unmount());
});
async function mount(element, path = "/", entry = "/") {
  await act(async () =>
    root.render(
      <MemoryRouter initialEntries={[entry]}>
        <Routes>
          <Route path={path} element={element} />
          <Route path="*" element={<div>Saved</div>} />
        </Routes>
      </MemoryRouter>,
    ),
  );
}
const q = (sel) => document.querySelector(sel);
it("shows detached detail with no dangling link", async () => {
  await mount(<PostDetail />, "/posts/:postId", "/posts/42");
  expect(q(".post-category").textContent).toContain("연결된 프로젝트 없음");
  expect(q(".post-category a")).toBeNull();
});
it("keeps real project link", async () => {
  getPostDetail.mockResolvedValue({ data: { data: { ...post, projectId: 6, projectName: "Other" } } });
  await mount(<PostDetail />, "/posts/:postId", "/posts/42");
  expect(q(".project-link").getAttribute("href")).toBe("/project/6");
});
it("keeps detached list item and tags", async () => {
  await mount(<PostList />);
  expect(q(".post-project").textContent).toContain("연결된 프로젝트 없음");
  expect(q(".post-tags").textContent).toContain("#java");
  expect(q(".post-title").getAttribute("href")).toBe("/posts/42");
});
it("allows saving detached without assigning a new project", async () => {
  await mount(<PostWrite />, "/edit/:postId", "/edit/42");
  expect(q("select").value).toBe("");
  expect(q("form").checkValidity()).toBe(true);
  await act(async () => q(".save-btn").click());
  expect(updatePost).toHaveBeenCalledWith("42", {
    title: "TIL",
    content: "Text",
    projectId: null,
    tags: "java,sql",
  });
});
it("can link detached post to another project", async () => {
  await mount(<PostWrite />, "/edit/:postId", "/edit/42");
  await act(async () => {
    q("select").value = "6";
    q("select").dispatchEvent(new Event("change", { bubbles: true }));
  });
  await act(async () => q(".save-btn").click());
  expect(updatePost).toHaveBeenCalledWith("42", expect.objectContaining({ projectId: "6" }));
});
it("requires selection on new post", async () => {
  await mount(<PostWrite />);
  expect(q("select").checkValidity()).toBe(false);
});
it("requires selection on already linked post", async () => {
  getPostDetail.mockResolvedValue({ data: { data: { ...post, projectId: 6, projectName: "Other" } } });
  await mount(<PostWrite />, "/edit/:postId", "/edit/42");
  expect(q("select").value).toBe("6");
  expect(q("select").required).toBe(true);
});
it("warns before project deletion and respects cancellation", async () => {
  window.confirm = vi.fn().mockReturnValueOnce(false).mockReturnValueOnce(true);
  await mount(<ProjectDetail />, "/project/:projectId", "/project/3");
  await act(async () => q(".link-btn.delete").click());
  expect(window.confirm.mock.calls[0][0]).toMatch(
    /TIL.*댓글.*좋아요.*태그.*유지.*\s+.*포트폴리오.*삭제/,
  );
  expect(deleteProject).not.toHaveBeenCalled();
  await act(async () => q(".link-btn.delete").click());
  expect(deleteProject).toHaveBeenCalledExactlyOnceWith("3");
});
const pending = () => {
  let resolve, reject;
  const promise = new Promise((a, b) => {
    resolve = a;
    reject = b;
  });
  return { promise, resolve, reject };
};
it("renders real markdown while likes and views still pending", async () => {
  const views = pending(),
    likes = pending();
  updatePostViewCount.mockReturnValueOnce(views.promise);
  getLikeStatus.mockReturnValueOnce(likes.promise);
  getPostDetail.mockResolvedValue({ data: { data: { ...post, content: "**Text**" } } });
  await mount(<PostDetail />, "/posts/:postId", "/posts/42");
  await act(async () => {
    await vi.dynamicImportSettled();
  });
  expect(q(".post-content strong")?.textContent).toBe("Text");
  expect(q(".like-btn").disabled).toBe(true);
  await act(async () => {
    views.resolve({ data: { data: 3 } });
    likes.resolve({ data: { data: { likeCount: 4, isLiked: true } } });
  });
  expect(q(".post-views").textContent).toContain("3");
  expect(q(".like-btn").disabled).toBe(false);
  expect(q(".like-btn .count").textContent).toBe("4");
});
it("preserves body after secondary requests fail", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  try {
    updatePostViewCount.mockRejectedValueOnce(new Error("view failure"));
    getLikeStatus.mockRejectedValueOnce(new Error("like failure"));
    await mount(<PostDetail />, "/posts/:postId", "/posts/42");
    await act(async () => {
      await vi.dynamicImportSettled();
    });
    expect(q(".post-content").textContent).toContain("Text");
    expect(q(".like-btn").disabled).toBe(false);
  } finally {
    log.mockRestore();
  }
});
it("shows the project and loads GitHub timeline independently", async () => {
  const commits = pending();
  getDetailProject.mockResolvedValueOnce({
    data: { data: { id: 3, title: "Loaded", userId: 1, githubUrl: "https://github.com/test/fixture" } },
  });
  getRepoCommits.mockReturnValueOnce(commits.promise);
  await mount(<ProjectDetail />, "/project/:projectId", "/project/3");
  expect(q("h1").textContent).toContain("Loaded");
  expect(q(".activity-section [role=status]").textContent).toContain("커밋");
  expect(q(".load-more-item")).toBeNull();
  await act(async () =>
    commits.resolve([
      {
        sha: "1234567890",
        commit: { message: "ready", author: { name: "author", date: "2026-12-12" } },
      },
    ]),
  );
  expect(q(".commit-msg").textContent).toBe("ready");
  expect(q(".activity-section [role=status]")).toBeNull();
});
it("handles cold, active and idle timeouts without extra requests", async () => {
  vi.useFakeTimers();
  try {
    let calls = [];
    const adapter = async (config) => {
      calls.push(config.timeout);
      return { data: {}, status: 200, headers: {}, config };
    };
    await api.get("/initial", { adapter });
    await api.get("/warm", { adapter });
    vi.advanceTimersByTime(15 * 60 * 1000);
    await api.post("/auth/signin", {}, { adapter });
    await api.get("/explicit", { timeout: 60000, adapter });
    expect(calls).toEqual([90000, 10000, 90000, 60000]);
  } finally {
    vi.useRealTimers();
  }
});
it("adds a loading explanation only if the wait is long", async () => {
  vi.useFakeTimers();
  try {
    await mount(<LoadingSpinner message="Waiting" />);
    expect(q("[role=status]").textContent).toBe("Waiting");
    await act(async () => vi.advanceTimersByTime(5001));
    expect(q("[role=status]").textContent).toContain("1분");
  } finally {
    vi.useRealTimers();
  }
});

it("loads public account pages and requires sign-in before opening protected forms", async () => {
  window.history.replaceState({}, "", "/terms");
  const { router } = await import("../src/router/router");
  const current = async (path) => {
    await act(async () => {
      await router.navigate(path);
      await vi.dynamicImportSettled();
    });
    await act(async () => {
      await vi.dynamicImportSettled();
    });
  };
  try {
    await act(async () =>
      root.render(
        <AuthContext.Provider value={{ isLoggedIn: false, isLoading: false }}>
          <RouterProvider router={router} />
        </AuthContext.Provider>,
      ),
    );
    await act(async () => {
      await vi.dynamicImportSettled();
    });
    expect(q(".terms-header h1").textContent).toContain("약관");
    for (const path of ["/signup", "/forgot-password", "/signin"]) {
      await current(path);
      expect(q(".auth-card")).not.toBeNull();
      expect(router.state.location.pathname).toBe(path);
    }
    for (const path of [
      "/mypage",
      "/project/add",
      "/project/edit/3",
      "/portfolio/builder",
      "/posts/write",
      "/posts/edit/42",
    ]) {
      await current(path);
      expect(router.state.location.pathname).toBe("/signin");
      expect(q(".auth-card")).not.toBeNull();
    }
    await current("/posts");
    expect(q(".post-title").textContent).toBe("TIL");
  } finally {
    router.dispose();
  }
});
