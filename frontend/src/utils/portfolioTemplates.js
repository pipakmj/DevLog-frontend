export const templates = [
    {
        id: "BASIC",
        label: "기본형",
        hint: "프로젝트 전반을 균형 있게",
        heading: "Portfolio case study",
        sections: ["metrics", "overview", "roles", "features", "design", "ui", "issues"],
    },
    {
        id: "CAREER",
        label: "취업용",
        hint: "성과와 담당 업무를 먼저",
        heading: "Project experience",
        sections: ["metrics", "roles", "overview", "features", "issues", "stack", "links", "design", "ui"],
    },
    {
        id: "TECHNICAL",
        label: "기술 중심형",
        hint: "기술 스택과 설계, 문제 해결 중심",
        heading: "Engineering notes",
        sections: ["design", "issues", "features", "overview", "roles", "metrics", "ui"],
    },
];

export function portfolioTemplate(id) {
    return templates.find(template => template.id === id) ?? templates[0];
}
