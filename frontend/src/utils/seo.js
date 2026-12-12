export const origin = "https://dev-log-frontend-eob7.vercel.app";
export const publicPages = {
    "/": ["DevLog | 개발 기록과 프로젝트 포트폴리오", "오늘 배운 내용을 TIL로 기록하고, GitHub 프로젝트와 개발 경험을 연결해 포트폴리오를 만드세요."],
    "/posts": ["TIL · 개발 기록 | DevLog", "개발자들이 오늘 배운 내용, 오류 해결 과정과 기술별 학습 기록을 읽어보세요."],
    "/projectlist": ["개발 프로젝트 | DevLog", "프로젝트별 기술 스택과 개발 과정, GitHub 저장소와 관련된 TIL을 살펴보세요."],
    "/trends": ["기술 트렌드 | DevLog", "GitHub 인기 저장소와 개발자 커뮤니티의 최신 글을 주제별로 살펴보세요."],
};

export function pageMeta(pathname, item) {
    const path = pathname.replace(/\/+$/, "") || "/";
    const page = publicPages[path];
    const detail = /^\/(posts|project)\/\d+$/.test(path);
    const title = detail && item?.title ? item.title + " | DevLog" : (page || publicPages["/"])[0];
    const description = (detail && item?.description?.trim().slice(0,150)) || (page || publicPages["/"])[1];
    return { title, description, url: page || detail ? origin + path : null };
}

export function updateMeta(pathname, item) {
    const { title, description, url } = pageMeta(pathname, item);
    document.title = title;
    const set = (selector, value) => {
        const node = document.head.querySelector(selector);
        if (node) node.content = value;
    };
    set('meta[name="description"]', description);
    set('meta[property="og:description"]', description);
    set('meta[property="og:title"]', title);
    set('meta[property="og:url"]', url || origin + "/");
    set('meta[name="robots"]', url ? "index,follow" : "noindex,nofollow");
    const canonical = document.head.querySelector('link[rel="canonical"]');
    if (canonical) {
        if (url) canonical.href = url;
        else canonical.removeAttribute("href");
    }
}
