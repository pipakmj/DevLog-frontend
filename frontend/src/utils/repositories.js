const repoPattern = /^https:\/\/github\.com\/([a-z0-9][a-z0-9-]{0,38})\/([a-z0-9_.-]{1,104})\/?$/i;

export function canonicalRepository(value) {
    const match = typeof value === "string" && value.trim().match(repoPattern);
    if (!match) return null;
    const repo = match[2].replace(/\.git$/i, "");
    if (!repo || repo === "." || repo === ".." || repo.length > 100) return null;
    return "https://github.com/" + match[1] + "/" + repo;
}

export function repositories(project) {
    const entries = project?.githubUrls ?? [project?.githubUrl];
    return entries.map(canonicalRepository).filter(Boolean);
}

export function validateRepositories(values) {
    const urls = values.filter(value => value.trim()).map(canonicalRepository);
    if (urls.includes(null)) throw new Error("저장소 주소는 https://github.com/소유자/저장소 형식으로 입력해주세요.");
    if (new Set(urls.map(url => url.toLowerCase())).size !== urls.length) {
        throw new Error("같은 저장소가 두 번 입력되었습니다.");
    }
    return urls;
}
