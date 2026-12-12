// This measures field coverage. Keep it local and separate from AI feedback and publication.
const filled = value => Boolean(value?.trim());

function simple(key, label, max, present, hint, review) {
    return {
        key, label, max, points: present ? max : 0, target: "portfolio-" + key,
        hint: present ? review : hint, hasRequired: present,
    };
}

function paired(rows, { key, label, first, second, start, missingFirst, missingSecond, review }) {
    // Keep editor indexes, including empty rows that are omitted from the saved payload.
    const started = rows.findIndex(row => filled(row[first]) || filled(row[second]));
    const partial = rows.findIndex(row => filled(row[first]) !== filled(row[second]));
    let points = 20;
    let hint = review;
    let target = "portfolio-" + first + "-" + started;
    if (started === -1) {
        points = 0;
        hint = start;
        target = rows.length ? "portfolio-" + first + "-0" : "portfolio-add-" + key;
    } else if (partial !== -1) {
        points = 10;
        const needsFirst = !filled(rows[partial][first]);
        hint = (partial + 1) + "번째 " + (needsFirst ? missingFirst : missingSecond);
        target = "portfolio-" + (needsFirst ? first : second) + "-" + partial;
    }
    return { key, label, max: 20, points, hint, target, hasRequired: rows.some(row => filled(row[first])) };
}

export function portfolioCompletion({ overview, roles, techStack = [], features = [], troubleshoots = [], metrics }) {
    const sections = [
        simple("overview", "프로젝트 개요", 15, filled(overview),
            "누구의 어떤 불편을 해결하는 서비스인지 한 문장으로 써 보세요.",
            "처음 읽는 사람도 대상과 목적을 이해할 수 있는지 확인하세요."),
        simple("roles", "담당 역할", 15, filled(roles),
            "팀에서 직접 맡은 일과 내린 결정을 적어 보세요.",
            "팀 전체의 작업과 본인의 기여가 구분되는지 확인하세요."),
        simple("tech", "기술 스택", 10, techStack.some(filled),
            "직접 사용한 언어나 도구를 하나 이상 선택하거나 추가하세요.",
            "담당 기능에서 실제로 사용한 기술만 남겨 보세요."),
        paired(features, {
            key: "features", label: "주요 기능", first: "title", second: "description",
            start: "대표 기능의 이름과 사용자가 할 수 있는 일을 적어 보세요.",
            missingFirst: "기능을 한눈에 알아볼 수 있는 이름을 적어 보세요.",
            missingSecond: "기능을 쓰면 사용자가 무엇을 할 수 있는지 설명하세요.",
            review: "가장 중요한 기능과 사용자에게 주는 이점이 먼저 보이나요?",
        }),
        paired(troubleshoots, {
            key: "troubleshoots", label: "문제 해결", first: "issue", second: "resolution",
            start: "개발 중 겪은 문제와 해결 과정을 한 쌍으로 기록하세요.",
            missingFirst: "사례에서 어떤 문제가 발생했는지 적어 보세요.",
            missingSecond: "문제의 원인과 해결 후 달라진 점을 적어 보세요.",
            review: "해결 방법을 선택한 이유와 확인한 결과를 함께 보여 주세요.",
        }),
        simple("metrics", "성과 및 지표", 20, filled(metrics),
            "확인한 변화나 사용자 피드백, 배운 점을 한 가지 적어 보세요.",
            "결과를 확인한 방법이나 구체적인 피드백을 덧붙여 보세요."),
    ];
    const incomplete = sections.filter(item => item.points < item.max);
    return {
        sections,
        score: sections.reduce((sum, item) => sum + item.points, 0),
        completed: sections.length - incomplete.length,
        next: incomplete[0],
        // Extra detail earns points without changing the original PDF confirmation criteria.
        readyForPreview: sections.every(item => item.hasRequired),
    };
}
