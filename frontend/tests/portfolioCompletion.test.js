import { describe, expect, it } from "vitest";
import { portfolioCompletion } from "../src/utils/portfolioCompletion";

const feature = { title: "공유", description: "링크로 공개" };
const issue = { issue: "지연", resolution: "이미지 압축" };
const complete = {
    overview: "서비스", roles: "서버 개발", techStack: ["Java"],
    features: [feature], troubleshoots: [issue], metrics: "팀원들이 공유하기 편해졌다고 평가했습니다.",
};

describe("portfolio completion", () => {
    it("gives no credit for whitespace or optional metadata", () => {
        const report = portfolioCompletion({
            overview: " \n", roles: "　", metrics: "\t", portfolioTitle: "Title",
            techStack: ["  "], features: [{ title:"", description:"  " }], troubleshoots: [{}],
        });
        expect(report).toMatchObject({ score: 0, completed: 0, readyForPreview: false, next: { key: "overview" } });
        expect(report.sections.map(item => item.max)).toEqual([15, 15, 10, 20, 20, 20]);
    });

    it("accepts qualitative outcomes and ignores blank extra editor rows", () => {
        const report = portfolioCompletion({ ...complete, features: [{}, feature, feature], troubleshoots: [issue, {}] });
        expect(report).toMatchObject({ score: 100, completed: 6, readyForPreview: true });
        expect(report.next).toBeUndefined();
        expect(report.sections[3].target).toBe("portfolio-title-1");
    });

    it("scores started rows only once and keeps PDF confirmation independent of the extra guidance", () => {
        const report = portfolioCompletion({ ...complete, features: [feature, {}, { title: "댓글" }],
            troubleshoots: [{ issue: "오류" }, { issue: "지연" }] });
        expect(report).toMatchObject({ score: 80, completed: 4, readyForPreview: true,
            next: { points: 10, target: "portfolio-description-2" } });
        expect(report.sections[4].target).toBe("portfolio-resolution-0");
    });

    it("requires paired content on the same row and keeps original indexes", () => {
        const report = portfolioCompletion({ ...complete, features: [{ description: "A" }, { title: "B" }],
            troubleshoots: [{}, { resolution: "C" }] });
        expect(report).toMatchObject({ score: 80, readyForPreview: false, next: { target: "portfolio-title-0" } });
        expect(report.sections[4].target).toBe("portfolio-issue-1");
    });

    it("targets add controls before rows exist, then the first empty row", () => {
        const report = portfolioCompletion({ ...complete, features: [], troubleshoots: [] });
        expect(report.next.target).toBe("portfolio-add-features");
        expect(report.sections[4].target).toBe("portfolio-add-troubleshoots");
        expect(portfolioCompletion({ ...complete, troubleshoots: [{}] }).next.target).toBe("portfolio-issue-0");
    });
});
