import { describe, expect, it } from "vitest";
import { suggestFromRecords } from "../src/utils/recordDraft";

const form = { overview:"", roles:"", metrics:"", techStack:[], features:[], troubleshoots:[] };
const base = { projectId:8, description:"", myRole:"", posts:[], commits:[] };
const til = {
    id:1, title:"목록 응답시간 개선", tags:["TIL", "Redis", "redis"],
    excerpt:"## 문제\n목록 로딩이 느렸습니다.\n## 해결 방법\n캐시를 적용했습니다.\n**측정 결과**: 130ms에서 70ms로 단축했습니다.",
};
const change = { sha:"a".repeat(40), repository:"demo/app", href:"https://github.com/demo/app/commit/"+"a".repeat(40) };
const suggest = (data, edits = {}) => suggestFromRecords({ ...base, ...data }, { ...form, ...edits });

describe("record-based suggestions", () => {
    it("pairs labeled issues and fixes in the same TIL, with an optional measured outcome", () => {
        const items = suggest({posts:[til]});
        expect(items.find(i => i.field === "troubleshoots")).toMatchObject({
            text:"목록 로딩이 느렸습니다.", detail:"캐시를 적용했습니다.", source:{href:"/posts/1"},
        });
        expect(items.find(i => i.field === "metrics").text).toBe("130ms에서 70ms로 단축했습니다.");
        expect(items.filter(i => i.field === "techStack").map(i => i.text)).toEqual(["Redis"]);
        expect(items.find(i => i.field === "roles")).toBeUndefined();
    });

    it("does not replace existing work, including case-insensitive duplicates", () => {
        const commits = [{...change, message:"feat(web): Search (#32)"}];
        expect(suggest({description:"intro", myRole:"author", posts:[til], commits}, {
            overview:"mine", roles:"my role", metrics:"mine", techStack:["REDIS"],
            features:[{title:"search"}], troubleshoots:[{issue:"목록 로딩이 느렸습니다."}],
        })).toEqual([]);
    });

    it("keeps meaningful changes with source links and skips unrelated history", () => {
        const commits = ["feat: 저장소 연결", "feat: 저장소 연결 (#100)", "perf(cache): 목록 개선\n\n중복 조회를 줄였습니다.",
            "fix: 타임아웃\n해결: 지수 백오프 적용", "chore: 패키지 추가", "test: 테스트 추가",
            "Merge pull request #31", "Revert feat: 로그인 추가", "fix: 오타"].map(message => ({...change,message}));
        const items = suggest({commits});
        expect(items.map(i => i.text)).toEqual(["저장소 연결", "목록 개선", "타임아웃"]);
        expect(items[1].detail).toBe("중복 조회를 줄였습니다.");
        expect(items[1].source.href).toBe(change.href);
        expect(items[2].detail).toBe("지수 백오프 적용");
    });

    it("does not copy fenced code, signatures, images or credentials into field values", () => {
        const items = suggest({
            description:"\x60\x60\x60js\nsecret code\n\x60\x60\x60\n![private](https://example.test/file)\n**학습 기록** 서비스",
            myRole:"API_KEY=private\n[서버 설계](https://example.test)",
            commits:[{...change,message:"feat: 검색\nCo-authored-by: test@example.test\npassword: private\n검색 필터 지원"}],
        });
        expect(items.map(i => i.text)).toEqual(["학습 기록 서비스", "서버 설계", "검색"]);
        expect(items[2].detail).toBe("검색 필터 지원");
    });

    it("links each topic to its newest matching TIL when several posts have the same title", () => {
        const [overview] = suggest({posts:["API 설계", "API 설계", "api 설계", "자동화", "테스트"].map(
            (title, index) => ({ id:10 - index, title, excerpt:"" })
        )});
        expect(overview.source.links.map(link => link.href)).toEqual(["/posts/10", "/posts/7", "/posts/6"]);
        expect(overview.text).toBe("프로젝트에서 다룬 주제\n• API 설계\n• 자동화\n• 테스트");
    });

    it("keeps short unmatched TILs as topics without claiming authorship or success", () => {
        const items = suggest({posts:[{id:1,title:"리액트 훅 정리",excerpt:"학습 내용"}]});
        expect(items).toHaveLength(1);
        expect(items[0].text).toContain("리액트 훅 정리");
        expect(items[0].source.links[0].href).toBe("/posts/1");
        expect(suggest({})).toEqual([]);
    });
});
