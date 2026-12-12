import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import { AuthContext } from "../src/context/AuthContext";
import api from "../src/api/axiosInstance";
import { clearSession } from "../src/api/session";
import Signin from "../src/pages/Signin";
import Signup from "../src/pages/Signup";
import PostWrite from "../src/pages/PostWrite";
import ProjectDetail from "../src/pages/ProjectDetail";
import ProjectForm from "../src/pages/ProjectForm";
import ProjectList from "../src/pages/ProjectList";
import PortfolioBuilder from "../src/pages/PortfolioBuilder";
import PortfolioShared from "../src/pages/PortfolioShared";
import TechTrends from "../src/pages/TechTrends";
import { getBookmarks } from "../src/api/bookmarkApi";
import { fetchGitHubTrending } from "../src/api/trendApi";

vi.mock("../src/api/bookmarkApi", () => ({ getBookmarks: vi.fn() }));
vi.mock("../src/api/trendApi", () => ({ fetchGitHubTrending: vi.fn() }));
vi.mock("@uiw/react-md-editor", () => ({
  default: ({ value, onChange }) => (
    <textarea aria-label="본문" value={value} onChange={(e) => onChange(e.target.value)} />
  ),
  commands: { image: {}, getCommands: () => [] },
}));

const originalAdapter = api.defaults.adapter;
const reply = (data) => async (config) => ({ config, status: 200, headers: {}, data: { data } });
const reject = (status, message) => async (config) => {
  throw Object.assign(new Error(message), { config, response: { status, data: { message } } });
};
const login = vi.fn();
const button = (name) => screen.getByRole("button", { name });
const change = (input, value) => fireEvent.change(input, { target: { value } });
const fill = (placeholder, value) => change(screen.getByPlaceholderText(placeholder), value);
const click = (name) => fireEvent.click(button(name));

// jsdom does not implement native dialog methods. Chrome exercises focus, dismissal and the top layer.
const needsDialogStub = !HTMLDialogElement.prototype.showModal;
beforeAll(() => {
  if (!needsDialogStub) return;
  HTMLDialogElement.prototype.showModal = function () { this.setAttribute("open", ""); };
  HTMLDialogElement.prototype.close = function () { this.removeAttribute("open"); };
});
afterAll(() => {
  if (!needsDialogStub) return;
  delete HTMLDialogElement.prototype.showModal;
  delete HTMLDialogElement.prototype.close;
});

let adapter;
beforeEach(() => {
  clearSession();
  vi.clearAllMocks();
  vi.stubGlobal("alert", vi.fn());
  vi.stubGlobal("scrollTo", vi.fn());
  // Exercise the actual Axios interceptors and request encoding without any network calls.
  adapter = vi.fn(async () => {
    throw new Error("Unexpected request");
  });
  api.defaults.adapter = adapter;
});

const savedPortfolio = {
  id: 17, projectName: "Atlas", overview: "Original", roles: "Owner", techStack: ["Java"],
  features: [{ title: "Login", description: "" }], metrics: "Complete",
  troubleshoots: [{ issue: "Issue", resolution: "Fixed" }], images: { ui: [] },
};

function loadBuilder(draft) {
  adapter
    .mockImplementationOnce(reply({ content: [{ projectId: 8, projectName: "Atlas" }] }))
    .mockImplementationOnce(reply({ exists: true, portfolio: savedPortfolio, draft }));
  show(<PortfolioBuilder />);
}

it("guides edits to a missing description, recalculates immediately and never calls AI", async () => {
  loadBuilder();
  await screen.findByDisplayValue("Original");
  const meter = screen.getByRole("progressbar", { name: "작성 완성도" });
  expect(meter.value).toBe(90);
  click(/다음은 주요 기능/);
  const description = screen.getByLabelText("기능 1 설명");
  expect(document.activeElement).toBe(description);
  click("항목별 가이드");
  const guide = screen.getByRole("dialog", { name: "항목별 작성 가이드" });
  fireEvent.click(within(guide).getByRole("button", { name: /주요 기능.*10 \/ 20점/ }));
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(document.activeElement).toBe(description);
  change(description, "이메일로 로그인");
  expect(meter.value).toBe(100);
  expect(screen.getByText(/모든 항목을 채웠습니다/)).toBeTruthy();
  change(screen.getByDisplayValue("Complete"), "  ");
  expect(meter.value).toBe(80);
  click(/다음은 성과 및 지표/);
  expect(document.activeElement.id).toBe("portfolio-metrics");
  expect(adapter).toHaveBeenCalledTimes(2);
});

it("uses restored draft rows for navigation and keeps guide state out of the autosave payload", async () => {
  loadBuilder({ version: "v1", content: { ...savedPortfolio, features: [], troubleshoots: [{ issue:"", resolution:"수정" }] } });
  adapter.mockImplementationOnce(reply("v2"));
  await screen.findByDisplayValue("수정");
  const meter = screen.getByRole("progressbar", { name: "작성 완성도" });
  expect(meter.value).toBe(70);
  click(/다음은 주요 기능/);
  expect(document.activeElement).toBe(button("+ 주요 기능 추가"));
  click("+ 주요 기능 추가");
  click(/다음은 주요 기능/);
  expect(document.activeElement).toBe(screen.getByLabelText("기능 1 이름"));
  fill("기능명", "저장");
  expect(meter.value).toBe(80);
  click("항목별 가이드");
  click(/문제 해결.*10 \/ 20점/);
  expect(document.activeElement).toBe(screen.getByLabelText("문제 1"));
  change(document.activeElement, "화면 깨짐");
  expect(meter.value).toBe(90);
  click("임시저장");
  await waitFor(() => expect(adapter).toHaveBeenCalledTimes(3));
  const payload = JSON.parse(request(2, "put", "/api/projects/8/portfolio/draft").data);
  expect(payload).toMatchObject({ draftVersion:"v1", troubleshoots: [{ issue:"화면 깨짐", resolution:"수정" }] });
  expect(payload).not.toHaveProperty("score");
  expect(JSON.stringify(payload)).not.toMatch(/completion|guideOpen|portfolio-description/);
});

it("does not display completion for an account without projects", async () => {
  adapter.mockImplementationOnce(reply({ content: [] }));
  show(<PortfolioBuilder />);
  await waitFor(() => expect(adapter).toHaveBeenCalledTimes(1));
  expect(screen.queryByRole("progressbar")).toBeNull();
  expect(screen.queryByRole("button", { name: /가이드/ })).toBeNull();
});

const historyItems = [
  { id: "current", kind: "CURRENT", content: { ...savedPortfolio, projectId: 8 } },
  { id: "previous", kind: "SAVED", archivedAt: "2026-12-12T15:00:00Z",
    content: { ...savedPortfolio, projectId: 8, portfolioTitle: "First", templateId: "CAREER", overview: "Earlier text", status: "DRAFT" } },
];
const openHistory = async () => {
  click("버전 기록");
  const dialog = await screen.findByRole("dialog", { name: "버전 기록" });
  await within(dialog).findByRole("button", { name: /이전 저장본/ });
  return dialog;
};

it("previews version differences and cancels without publishing, drafting or tracking a view", async () => {
  loadBuilder();
  adapter.mockImplementationOnce(reply(historyItems));
  await screen.findByDisplayValue("Original");
  expect(adapter).toHaveBeenCalledTimes(2);
  const dialog = await openHistory();
  request(2, "get", "/api/portfolios/17/versions");
  expect(button("비공개 초안으로 복원").disabled).toBe(true);
  click(/이전 저장본/);
  expect(within(dialog).getByText(/다른 항목 · 제목, 템플릿, 개요/)).toBeTruthy();
  expect(within(dialog).getByRole("article").dataset.template).toBe("CAREER");
  click("비공개 초안으로 복원");
  click("취소");
  click("버전 기록 닫기");
  expect(screen.getByDisplayValue("Original")).toBeTruthy();
  expect(adapter).toHaveBeenCalledTimes(3);
});

it("flushes pending edits before restoring and uses the new revision for future private saves", async () => {
  loadBuilder();
  adapter.mockImplementationOnce(reply(historyItems)).mockImplementationOnce(reply("v1"))
    .mockImplementationOnce(reply({ version:"v2", content:historyItems[1].content }))
    .mockImplementationOnce(reply("v3"));
  change(await screen.findByDisplayValue("Original"), "Private work");
  await openHistory();
  click(/이전 저장본/);
  click("비공개 초안으로 복원");
  click("복원 확정");
  await screen.findByDisplayValue("Earlier text");
  expect(screen.getByRole("radio", { name:"취업용" }).checked).toBe(true);
  expect(screen.getByLabelText("포트폴리오 제목").value).toBe("First");
  expect(JSON.parse(request(3, "put", "/api/projects/8/portfolio/draft").data).overview).toBe("Private work");
  expect(JSON.parse(request(4, "post", "/api/portfolios/17/versions/previous/restore").data)).toEqual({ draftVersion:"v1" });
  change(screen.getByDisplayValue("Earlier text"), "Reviewed");
  click("임시저장");
  await waitFor(() => expect(adapter).toHaveBeenCalledTimes(6));
  expect(JSON.parse(request(5, "put", "/api/projects/8/portfolio/draft").data))
    .toMatchObject({ overview:"Reviewed", status:"DRAFT", draftVersion:"v2" });
});

it("retains editor input on a restore conflict and rejects versions of another project", async () => {
  loadBuilder();
  adapter.mockImplementationOnce(reply([{ id:"wrong", content:{projectId:9, overview:"Other project"} }]))
    .mockImplementationOnce(reply(historyItems)).mockImplementationOnce(reject(409, "다른 창에서 저장했습니다."));
  await screen.findByDisplayValue("Original");
  click("버전 기록");
  await screen.findByText("버전 기록을 불러오지 못했습니다.");
  expect(screen.queryByText("Other project")).toBeNull();
  click("다시 시도");
  await screen.findByRole("button", { name: /이전 저장본/ });
  click(/이전 저장본/);
  click("비공개 초안으로 복원");
  click("복원 확정");
  await screen.findByText("다른 창에서 저장했습니다.");
  click("버전 기록 닫기");
  expect(screen.getByDisplayValue("Original")).toBeTruthy();
  expect(adapter).toHaveBeenCalledTimes(5);
});

it("autosaves the latest title privately and publishes only on explicit save", async () => {
  loadBuilder({ version: "v1", content: { ...savedPortfolio, portfolioTitle: "My draft" } });
  adapter.mockImplementationOnce(reply("v2")).mockImplementationOnce(reply({ portfolioId: 17, draftVersion: "v3" }));
  const input = await screen.findByDisplayValue("My draft");
  change(input, "Intermediate");
  change(input, "Release");
  await screen.findByText("비공개 임시저장 완료", {}, { timeout: 3000 });
  expect(JSON.parse(request(2, "put", "/api/projects/8/portfolio/draft").data))
    .toMatchObject({ portfolioTitle: "Release", status: "DRAFT", draftVersion: "v1" });
  expect(adapter).toHaveBeenCalledTimes(3);
  click("저장하기");
  await waitFor(() => expect(adapter).toHaveBeenCalledTimes(4));
  expect(JSON.parse(request(3, "patch", "/api/portfolios/17").data))
    .toMatchObject({ portfolioTitle: "Release", status: "COMPLETED", draftVersion: "v2" });
});

it("requests public commits only on demand and applies just the reviewed fields to a private draft", async () => {
  const fetchCommits = vi.fn(async () => ({
    ok: true, json: async () => [
      { sha: "f".repeat(40), commit: { message: "feat: 주간 보고서 생성", author: { email: "unused@example.test" } } },
      { sha: "e".repeat(40), commit: { message: "feat: 잘못된 병합" }, parents: [{}, {}] },
    ],
  }));
  vi.stubGlobal("fetch", fetchCommits);
  loadBuilder();
  adapter.mockImplementationOnce(reply({
    projectId: 8, description: "Overwritten", myRole: "No",
    githubUrls: ["https://github.com/team/front", "https://github.com/team/api", "https://invalid.example/test/repo"],
    posts: [{ id: 1, title: "캐시", excerpt: "문제: 중복 호출\n해결: 캐시 사용", tags: ["Redis"] }],
  })).mockImplementationOnce(reply("v1"));
  await screen.findByDisplayValue("Original");
  expect(fetchCommits).not.toHaveBeenCalled();
  click("기록으로 초안 만들기");
  await screen.findByText("주간 보고서 생성");
  request(2, "get", "/api/portfolio-builder/projects/8/records");
  expect(fetchCommits).toHaveBeenCalledTimes(2);
  expect(fetchCommits.mock.calls[0][0]).toBe("https://api.github.com/repos/team/front/commits?per_page=20");
  expect(fetchCommits.mock.calls[0][1].credentials).toBe("omit");
  expect(fetchCommits.mock.calls[0][1].headers).toBeUndefined();
  expect(screen.queryByText("잘못된 병합")).toBeNull();
  expect(screen.getByRole("checkbox", { name: "Redis" }).checked).toBe(false);
  expect(screen.getAllByRole("link", { name: "TIL · 캐시" })[0].getAttribute("href")).toBe("/posts/1");
  fireEvent.click(screen.getByRole("checkbox", { name: /중복 호출/ }));
  click("1개 반영하기");
  expect(screen.getByDisplayValue("Original")).toBeTruthy();
  expect(screen.getByDisplayValue("주간 보고서 생성")).toBeTruthy();
  click("임시저장");
  await waitFor(() => expect(adapter).toHaveBeenCalledTimes(4));
  const draft = JSON.parse(request(3, "put", "/api/projects/8/portfolio/draft").data);
  expect(draft).toMatchObject({ status: "DRAFT", roles: "Owner", overview: "Original",
    metrics: "Complete", techStack: ["Java"], troubleshoots: savedPortfolio.troubleshoots });
  expect(draft.features.map(item => item.title)).toEqual(["Login", "주간 보고서 생성"]);
  expect(JSON.stringify(draft)).not.toMatch(/unused|github\.com|중복 호출|캐시 사용/);
});

it("keeps TIL suggestions when GitHub is unavailable and cancels without saving", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => ({ ok: false, status: 403 })));
  loadBuilder();
  adapter.mockImplementationOnce(reply({ projectId: 8, githubUrls: ["https://github.com/team/web"],
    posts: [{ id: 2, title: "태그별 조회 구현", excerpt: "", tags: [] }] }));
  await screen.findByDisplayValue("Original");
  click("기록으로 초안 만들기");
  await screen.findByText(/저장소는 읽지 못했습니다/);
  expect(screen.getByRole("checkbox", { name: "태그별 조회 구현" })).toBeTruthy();
  click("초안 검토 닫기");
  expect(screen.queryByDisplayValue("태그별 조회 구현")).toBeNull();
  expect(adapter).toHaveBeenCalledTimes(3);
});

it("rejects mismatched project data and permits retry without stale suggestions", async () => {
  loadBuilder();
  adapter.mockImplementationOnce(reply({ projectId: 9, posts: [], myRole: "Other" }))
    .mockImplementationOnce(reply({ projectId: 8, posts: [] }));
  await screen.findByDisplayValue("Original");
  click("기록으로 초안 만들기");
  await screen.findByText(/프로젝트 기록을 불러오지 못했습니다/);
  click("다시 시도");
  await screen.findByText(/추가할 내용이 없습니다/);
  expect(screen.queryByText("Other")).toBeNull();
  expect(button("0개 반영하기").disabled).toBe(true);
  expect(adapter).toHaveBeenCalledTimes(4);
});

it("starts with basic and carries template-only edits through draft and publish", async () => {
  loadBuilder();
  adapter.mockImplementationOnce(reply("v1")).mockImplementationOnce(reply({ portfolioId: 17, draftVersion: "v2" }));
  await screen.findByDisplayValue("Original");
  expect(screen.getByRole("radio", { name: "기본형" }).checked).toBe(true);
  fireEvent.click(screen.getByRole("radio", { name: "취업용" }));
  await screen.findByText("비공개 임시저장 완료", {}, { timeout: 3000 });
  expect(JSON.parse(request(2, "put", "/api/projects/8/portfolio/draft").data))
    .toMatchObject({ status: "DRAFT", templateId: "CAREER", overview: "Original" });
  expect(adapter).toHaveBeenCalledTimes(3);
  click("저장하기");
  await waitFor(() => expect(adapter).toHaveBeenCalledTimes(4));
  expect(JSON.parse(request(3, "patch", "/api/portfolios/17").data))
    .toMatchObject({ status: "COMPLETED", templateId: "CAREER", draftVersion: "v1" });
});

it("previews the private choice locally and changes layout without recording a view", async () => {
  loadBuilder({ version: "v1", content: { ...savedPortfolio, templateId: "TECHNICAL" } });
  await screen.findByDisplayValue("Original");
  expect(screen.getByRole("radio", { name: "기술 중심형" }).checked).toBe(true);
  click("공유 화면 미리보기");
  const dialog = within(await screen.findByRole("dialog"));
  expect(dialog.getByRole("article").dataset.template).toBe("TECHNICAL");
  expect(dialog.getByText("Original")).toBeTruthy();
  change(dialog.getByLabelText("미리보기 템플릿"), "CAREER");
  expect(dialog.getByRole("article").dataset.template).toBe("CAREER");
  click("닫기");
  expect(screen.getByRole("radio", { name: "취업용" }).checked).toBe(true);
  expect(adapter).toHaveBeenCalledTimes(2);
});

it("blocks publication on draft conflict without discarding the edit", async () => {
  loadBuilder();
  adapter.mockImplementationOnce(reject(409, "다른 창의 수정 내용이 있습니다."));
  await screen.findByDisplayValue("Original");
  change(screen.getByLabelText("포트폴리오 제목"), "Unsaved");
  click("공유하기");
  await screen.findByText("다른 창의 수정 내용이 있습니다.");
  expect(screen.getByDisplayValue("Unsaved")).toBeTruthy();
  expect(adapter).toHaveBeenCalledTimes(3);
});

it("gives visitors a next step when a shared link is no longer available", async () => {
  adapter.mockImplementationOnce(reject(404, "포트폴리오를 찾을 수 없습니다."));
  show(<PortfolioShared />, "/portfolio/share/expired", "/portfolio/share/:shareToken", false);
  await screen.findByText(/작성자에게 최신 링크를 요청해 주세요/);
  expect(screen.queryByRole("article")).toBeNull();
  expect(screen.getByRole("link", { name: /홈으로/ }).getAttribute("href")).toBe("/");
  expect(adapter).toHaveBeenCalledTimes(1);
});

const shareRoute = "/api/portfolios/17/share";
const linkState = token => ({ portfolioId: 17, isPublic: Boolean(token), shareToken: token,
  shareUrl: token ? "/portfolio/share/" + token : null });

it("reads the latest link on demand and never publishes the restored draft on copy or cancel", async () => {
  const copy = vi.fn().mockResolvedValue(undefined);
  vi.stubGlobal("navigator", { clipboard: { writeText: copy } });
  loadBuilder({ version: "v4", content: { ...savedPortfolio, overview: "Private text" } });
  adapter.mockImplementationOnce(reply(linkState("pf_original")));
  await screen.findByDisplayValue("Private text");
  expect(adapter).toHaveBeenCalledTimes(2);
  click(/공유 링크 관리$/);
  const address = await screen.findByLabelText("공유 주소");
  expect(address.value).toBe(window.location.origin + "/portfolio/share/pf_original");
  request(2, "get", shareRoute);
  click("링크 복사");
  await screen.findByText("링크를 복사했습니다.");
  expect(copy).toHaveBeenCalledWith(address.value);
  click("공유 중단");
  expect(document.activeElement).toBe(button("취소"));
  click("취소");
  click("공유 링크 관리 닫기");
  expect(screen.getByDisplayValue("Private text")).toBeTruthy();
  expect(adapter).toHaveBeenCalledTimes(3);
});

it("rotates, deactivates and re-enables only the saved portfolio after separate confirmations", async () => {
  loadBuilder({ version: "v5", content: { ...savedPortfolio, portfolioTitle: "Private edit" } });
  for (const token of ["pf_one", "pf_two", null, "pf_three"]) {
    adapter.mockImplementationOnce(reply(linkState(token)));
  }
  await screen.findByDisplayValue("Private edit");
  click(/공유 링크 관리$/);
  await screen.findByLabelText("공유 주소");
  click("링크 재발급");
  expect(adapter).toHaveBeenCalledTimes(3);
  click("링크 재발급 확인");
  await screen.findByDisplayValue(/pf_two$/);
  expect(JSON.parse(request(3, "post", shareRoute).data)).toEqual({
    isPublic: true, regenerate: true, expectedShareToken: "pf_one",
  });
  click("공유 중단");
  click("공유 중단 확인");
  await screen.findByText(/기존 링크는 사용할 수 없습니다/);
  expect(screen.queryByLabelText("공유 주소")).toBeNull();
  expect(JSON.parse(request(4, "post", shareRoute).data)).toEqual({
    isPublic: false, regenerate: false, expectedShareToken: "pf_two",
  });
  click("저장본 공유 시작");
  click("저장본 공유 시작 확인");
  await screen.findByDisplayValue(/pf_three$/);
  expect(JSON.parse(request(5, "post", shareRoute).data)).toEqual({
    isPublic: true, regenerate: false, expectedShareToken: "",
  });
  click("공유 링크 관리 닫기");
  expect(screen.getByDisplayValue("Private edit")).toBeTruthy();
  expect(adapter).toHaveBeenCalledTimes(6);
});

it("hides stale URLs and refreshes after a conflict without retrying a write", async () => {
  loadBuilder();
  adapter.mockImplementationOnce(reply(linkState("pf_old")))
    .mockImplementationOnce(reject(409, "공유 상태가 변경됐습니다."))
    .mockImplementationOnce(reply(linkState("pf_new")));
  await screen.findByDisplayValue("Original");
  click(/공유 링크 관리$/);
  await screen.findByDisplayValue(/pf_old$/);
  click("공유 중단");
  click("공유 중단 확인");
  await screen.findByText("공유 상태가 변경됐습니다.");
  expect(screen.queryByLabelText("공유 주소")).toBeNull();
  expect(screen.queryByRole("button", { name: "링크 복사" })).toBeNull();
  click("최신 상태 확인");
  await screen.findByDisplayValue(/pf_new$/);
  request(4, "get", shareRoute);
  expect(adapter).toHaveBeenCalledTimes(5);
});

it("does not present a different portfolio's link after an unexpected response", async () => {
  loadBuilder();
  adapter.mockImplementationOnce(reply({ ...linkState("wrong"), portfolioId: 32 }));
  await screen.findByDisplayValue("Original");
  click(/공유 링크 관리$/);
  await screen.findByRole("alert");
  expect(screen.queryByLabelText("공유 주소")).toBeNull();
  click("공유 링크 관리 닫기");
  adapter.mockImplementationOnce(reply(linkState(null)));
  click("공유하기");
  await screen.findByText("저장본 공유 시작");
  request(3, "get", shareRoute);
  expect(adapter).toHaveBeenCalledTimes(4);
});

it("displays private daily counts with dates on request", async () => {
  loadBuilder();
  adapter.mockImplementationOnce(reply({ total: 12, today: 3, days: [{ date: "2026-12-13", views: 3 }] }));
  await screen.findByDisplayValue("Original");
  click("공유 조회 통계 보기");
  await screen.findByText("2026-12-13");
  expect(screen.getByText("12")).toBeTruthy();
  request(2, "get", "/api/portfolios/17/views");
});

it("previews current edits without publishing or creating a share link", async () => {
  const revokeObjectURL = vi.fn();
  vi.stubGlobal("URL", class extends URL {
    static createObjectURL = () => "blob:preview";
    static revokeObjectURL = revokeObjectURL;
  });
  loadBuilder();
  adapter.mockImplementationOnce(reply({}));
  await screen.findByDisplayValue("Original");
  change(screen.getByLabelText("포트폴리오 제목"), "Preview");
  fireEvent.click(screen.getByRole("radio", { name: "기술 중심형" }));
  click("PDF 미리보기 및 다운로드");
  const link = await screen.findByText("PDF 다운로드");
  expect(link.getAttribute("download")).toBe("Preview-portfolio-기술 중심형.pdf");
  expect(JSON.parse(request(2, "post", "/api/portfolios/preview").data))
    .toMatchObject({ portfolioTitle: "Preview", templateId: "TECHNICAL" });
  click("닫기");
  expect(revokeObjectURL).toHaveBeenCalledWith("blob:preview");
  expect(adapter).toHaveBeenCalledTimes(3);
});

it("sends multiple public repositories as one analysis", async () => {
  adapter.mockImplementationOnce(reply({ description: "App", features: ["Search"], techStack: ["Java", "React"] }));
  show(<ProjectForm />);
  change(screen.getByLabelText("GitHub 저장소 1"), webRepo);
  click("+ 저장소 추가");
  change(screen.getByLabelText("GitHub 저장소 2"), apiRepo + ".git");
  click("저장소 2개 통합 AI 분석");
  await screen.findByDisplayValue("Java, React");
  expect(JSON.parse(request(0, "post", "/api/github/analyze").data)).toEqual({ gitUrls: [webRepo, apiRepo] });
  expect(adapter).toHaveBeenCalledTimes(1);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  api.defaults.adapter = originalAdapter;
  clearSession();
});

function show(element, entry = "/", path = "/", isLoggedIn = true) {
  render(
    <MemoryRouter initialEntries={[entry]}>
      <AuthContext.Provider value={{ isLoggedIn, login }}>
        <Routes>
          <Route path={path} element={element} />
          <Route path="/signin" element={<span>Sign in page</span>} />
          <Route path="/project/add" element={<span>Return to project</span>} />
          <Route path="/posts" element={<span>All posts</span>} />
          <Route path="/projectlist" element={<span>All projects</span>} />
        </Routes>
      </AuthContext.Provider>
    </MemoryRouter>,
  );
}

function request(index, method, url) {
  const config = adapter.mock.calls[index][0];
  expect(config).toMatchObject({ method, url });
  return config;
}

const email = "author+ci@example.test";
const password = "Example1234";

it("keeps failed sign-ins on the form, then returns the user to the protected page", async () => {
  const session = { id: 7, nickname: "Reader", accessToken: "example" };
  adapter.mockImplementationOnce(reject(401, "로그인 실패")).mockImplementationOnce(reply(session));
  show(<Signin />, { pathname: "/", state: { from: "/project/add" } }, "/", false);
  fill("name@example.com", email);
  fill("••••••••", password);
  click("로그인");
  await screen.findByText("로그인 실패");
  expect(login).not.toHaveBeenCalled();
  click("로그인");
  await screen.findByText("Return to project");
  expect(JSON.parse(request(1, "post", "/auth/signin").data)).toEqual({ email, password });
  expect(login).toHaveBeenCalledExactlyOnceWith(session);
});

it("requires a valid code, matching passwords and consent before creating an account", async () => {
  adapter
    .mockImplementationOnce(reply(true))
    .mockImplementationOnce(reply(false))
    .mockImplementationOnce(reply(true))
    .mockImplementationOnce(reply({}));
  show(<Signup />, "/", "/", false);
  const submit = button("계정 만들러 가기");
  fill("name@example.com", email);
  fill("멋진 닉네임", "Reader");
  fill("영문, 숫자 포함 8자 이상", password);
  fill("••••••••", password);
  fireEvent.click(screen.getByRole("checkbox"));
  expect(submit.disabled).toBe(true);
  click("코드 전송");
  const input = await screen.findByPlaceholderText("6자리 인증번호 입력");
  expect(new URLSearchParams(request(0, "post", "/auth/signup/send-code").data).get("email")).toBe(
    email,
  );
  change(input, "123456");
  click("확인");
  await screen.findByText("잘못된 인증 코드입니다.");
  expect(submit.disabled).toBe(true);
  change(input, "654321");
  click("확인");
  await screen.findByText(/이메일 인증이 완료/);
  expect(JSON.parse(request(2, "post", "/auth/signup/verify-code").data)).toEqual({
    email,
    code: "654321",
  });
  expect(screen.getByPlaceholderText("name@example.com").disabled).toBe(true);
  fill("••••••••", "different");
  expect(submit.disabled).toBe(true);
  fill("••••••••", password);
  fireEvent.click(screen.getByRole("checkbox"));
  expect(submit.disabled).toBe(true);
  fireEvent.click(screen.getByRole("checkbox"));
  fireEvent.click(submit);
  await screen.findByText("Sign in page");
  expect(JSON.parse(request(3, "post", "/auth/signup").data)).toMatchObject({
    email,
    password,
    nickname: "Reader",
  });
  expect(adapter).toHaveBeenCalledTimes(4);
});

it("saves a new TIL with the selected project and deduplicated tags", async () => {
  adapter.mockImplementationOnce(reply([{ id: 8, title: "Atlas" }])).mockImplementationOnce(reply({}));
  show(<PostWrite />);
  await screen.findByRole("option", { name: "Atlas" });
  request(0, "get", "/api/project/mine/post");
  fill("제목을 입력하세요...", "TIL");
  change(screen.getByRole("combobox"), "8");
  change(screen.getByLabelText("본문"), "Notes");
  const tags = screen.getByPlaceholderText("태그 입력 후 Enter");
  for (const tag of ["react", "react", "js"]) {
    change(tags, tag);
    fireEvent.keyDown(tags, { key: "Enter" });
  }
  click("로그 기록하기");
  await screen.findByText("All posts");
  expect(JSON.parse(request(1, "post", "/api/posts").data)).toEqual({
    title: "TIL",
    content: "Notes",
    projectId: "8",
    tags: "react,js",
  });
});

it("creates a project and returns to the list", async () => {
  adapter.mockImplementationOnce(reply({}));
  show(<ProjectForm />);
  fill("제목을 입력하세요", "Atlas");
  fill("프로젝트에 대해 설명해주세요", "Project notes");
  click("프로젝트 생성");
  await screen.findByText("All projects");
  expect(JSON.parse(request(0, "post", "/api/project/create").data)).toMatchObject({
    title: "Atlas",
    description: "Project notes",
    thumbnail: expect.stringMatching(/^https:/),
  });
});

it("resets project list when switching between public and personal projects", async () => {
  const page = (title) => reply({ content: [{ id: 8, title }], hasNext: false });
  adapter.mockImplementationOnce(page("Public")).mockImplementationOnce(page("Mine"));
  show(<ProjectList />);
  await screen.findByRole("heading", { name: "Public" });
  click("My Projects");
  await screen.findByRole("heading", { name: "Mine" });
  expect(screen.queryByRole("heading", { name: "Public" })).toBeNull();
  request(0, "get", "/api/project/all?page=0&size=9");
  request(1, "get", "/api/project/mine?page=0&size=9");
  expect(adapter).toHaveBeenCalledTimes(2);
});

it("loads the saved portfolio for the selected project", async () => {
  adapter
    .mockImplementationOnce(reply({ content: [{ projectId: 8, projectName: "Atlas" }] }))
    .mockImplementationOnce(
      reply({ exists: true, portfolio: { id: 17, projectName: "Atlas", overview: "Saved overview" } }),
    );
  show(<PortfolioBuilder />);
  await screen.findByDisplayValue("Saved overview");
  request(0, "get", "/api/portfolio-builder/projects?page=0&size=20");
  request(1, "get", "/api/projects/8/portfolio");
  expect(screen.getByRole("option", { name: "Atlas" }).selected).toBe(true);
});

function openShared() {
  show(<PortfolioShared />, "/portfolio/share/sample", "/portfolio/share/:shareToken", false);
}
it("opens a public portfolio and shows only enabled technologies", async () => {
  adapter.mockImplementationOnce(
    reply({ projectName: "Atlas", overview: "Build story", techStack: { React: true, Vue: false } }),
  );
  openShared();
  await screen.findByRole("heading", { name: "Atlas" });
  expect(request(0, "get", "/api/portfolios/share/sample").headers.Authorization).toBeUndefined();
  expect(screen.getByText("Build story")).toBeTruthy();
  expect(screen.getByText("React")).toBeTruthy();
  expect(screen.queryByText("Vue")).toBeNull();
});
it.each([
  ["CAREER", "CAREER", ["성과와 지표", "담당 업무와 기여", "프로젝트 개요"]],
  ["TECHNICAL", "TECHNICAL", ["문제 해결", "주요 기능", "프로젝트 개요"]],
  ["unknown", "BASIC", ["Key Outcomes & Impact", "Overview", "Responsibilities"]],
])("uses the stored layout on a shared page for %s", async (templateId, expected, headings) => {
  adapter.mockImplementationOnce(reply({ ...savedPortfolio, templateId, images: null, githubUrls: ["https://github.com/demo/app"] }));
  openShared();
  const doc = await screen.findByRole("article");
  expect(doc.dataset.template).toBe(expected);
  const titles = Array.from(doc.querySelectorAll("section h2"), node => node.textContent.replace(/^\d+/, ""));
  expect(titles.slice(0, 3)).toEqual(headings);
  for (const value of ["Original", "Owner", "Complete", "Login", "Issue", "Fixed", "Java", "demo/app"]) {
    expect(screen.getByText(value)).toBeTruthy();
  }
  expect(screen.queryByText("1인 개발 (Solo)")).toBeNull();
  expect(screen.queryByText("핵심 개발자")).toBeNull();
  expect(adapter).toHaveBeenCalledTimes(1);
});

it("shows a way home when the portfolio link has been revoked", async () => {
  adapter.mockImplementationOnce(reject(404, "공유 종료"));
  openShared();
  await screen.findByText("공유 종료");
  expect(screen.getByRole("link", { name: "홈으로 돌아가기" }).getAttribute("href")).toBe("/");
  expect(adapter).toHaveBeenCalledTimes(1);
});

it("changes trend filters without reloading the user's bookmarks", async () => {
  getBookmarks.mockResolvedValue([]);
  fetchGitHubTrending.mockResolvedValue([]);
  show(<TechTrends />);
  const option = await screen.findByRole("option", { name: "This Month" });
  change(option.parentElement, "month");
  await waitFor(() => expect(fetchGitHubTrending).toHaveBeenLastCalledWith("", "month"));
  expect(getBookmarks).toHaveBeenCalledTimes(1);
});

const webRepo = "https://github.com/team/web";
const apiRepo = "https://github.com/team/server";

it("allows switching the primary repository and rejects duplicate URLs before saving", async () => {
  adapter.mockImplementationOnce(reply({}));
  show(<ProjectForm />);
  fill("제목을 입력하세요", "Team");
  fill("프로젝트에 대해 설명해주세요", "Frontend and server");
  change(screen.getByLabelText("GitHub 저장소 1"), webRepo);
  click("+ 저장소 추가");
  change(screen.getByLabelText("GitHub 저장소 2"), webRepo + ".git");
  click("프로젝트 생성");
  expect(screen.getByRole("alert").textContent).toContain("두 번");
  expect(adapter).not.toHaveBeenCalled();
  change(screen.getByLabelText("GitHub 저장소 2"), apiRepo + "/");
  click("대표로");
  click("프로젝트 생성");
  await screen.findByText("All projects");
  expect(JSON.parse(request(0, "post", "/api/project/create").data)).toMatchObject({
    githubUrl: apiRepo,
    githubUrls: [apiRepo, webRepo],
  });
});

it("loads two saved links and removes only the selected entry", async () => {
  adapter
    .mockImplementationOnce(
      reply({ title: "Docs", description: "Notes", githubUrls: [apiRepo, webRepo] }),
    )
    .mockImplementationOnce(reply({}));
  show(<ProjectForm />, "/project/edit/7", "/project/edit/:projectId");
  await screen.findByDisplayValue(webRepo);
  click("저장소 1 삭제");
  expect(screen.getByLabelText("GitHub 저장소 1").value).toBe(webRepo);
  click("수정 완료");
  await screen.findByText("All projects");
  expect(JSON.parse(adapter.mock.calls[1][0].data)).toMatchObject({
    githubUrl: webRepo,
    githubUrls: [webRepo],
  });
});

it("switches timelines without mixing commit data from another repository", async () => {
  adapter.mockImplementationOnce(reply({ title: "Atlas", githubUrls: [apiRepo, webRepo] }));
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url) => {
      const message = url.includes("/team/web/") ? "Web change" : "API change";
      return {
        ok: true,
        json: async () => [
          { sha: "12345678", commit: { message, author: { name: "author", date: "2026-12-01" } } },
        ],
      };
    }),
  );
  show(<ProjectDetail />, "/project/7", "/project/:projectId");
  await screen.findByText("API change");
  change(screen.getByRole("combobox"), webRepo);
  await screen.findByText("Web change");
  expect(screen.queryByText("API change")).toBeNull();
  expect(screen.getByRole("link", { name: "team/server" }).href).toBe(apiRepo);
});

it("shows the project's validated links on a shared portfolio", async () => {
  adapter.mockImplementationOnce(
    reply({ projectName: "Atlas", githubUrls: [webRepo, apiRepo, "https://example.test/"] }),
  );
  openShared();
  await screen.findByRole("heading", { name: "Atlas" });
  const links = screen.getByRole("group", { name: "GitHub 저장소" }).querySelectorAll("a");
  expect([...links].map((link) => link.href)).toEqual([webRepo, apiRepo]);
});
