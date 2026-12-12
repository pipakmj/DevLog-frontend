// Build suggestions from the user's own writing and public change descriptions.
// Source links stay in the review dialog. Only selected field values go into the draft.
const stripMarkup = value => value
    .replace(/!\[[^\]]*]\([^)]*\)/g, "")
    .replace(/\[([^\]]+)]\([^)]*\)/g, "$1")
    .replace(/https?:\/\/\S+/gi, "")
    .replace(/<[^>]*>/g, "")
    .replace(/^(?:[>#\s]+|[-+*]\s+|\d+[.)]\s+)/, "")
    .replace(/\*\*|__|\x60/g, "")
    .replace(/\s+/g, " ").trim();

function lines(text = "") {
    const result = [];
    let fence = "";
    for (const line of (text || "").split(/\r?\n/)) {
        const mark = line.trimStart().match(/^(\x60{3,}|~{3,})/)?.[0];
        if (mark) {
            if (!fence) fence = mark;
            else if (mark.startsWith(fence)) fence = "";
            continue;
        }
        if (fence || /^\s{4}|^\t/.test(line)) continue;
        if (/(?:co-authored-by|signed-off-by|author|password|비밀번호|secret|api[_-]?key|token)\s*[:=]|[\w.+-]+@[\w.-]+\.[a-z]+/i.test(line)) continue;
        const value = stripMarkup(line);
        if (value) result.push(value);
    }
    return result;
}

const groups = [
    ["issue", /^(?:문제(?: 상황|점)?|증상|이슈|오류|problem|issue|error)$/i],
    ["resolution", /^(?:해결(?: 방법| 과정|책)?|조치|대응|solution|resolution)$/i],
    ["metrics", /^(?:성과(?:와 지표)?|개선 결과|측정 결과|지표|결과|impact|results?)$/i],
    ["roles", /^(?:담당 업무|담당 역할|내 역할|기여|my role)$/i],
    ["feature", /^(?:주요 기능|기능|구현 기능|features?)$/i],
    ["overview", /^(?:프로젝트 개요|개요|목표|요약|overview|summary)$/i],
];

function extractFields(entries) {
    const fields = {};
    for (let i = 0; i < entries.length; i++) {
        const [label, ...rest] = entries[i].split(/[:：]/);
        const field = groups.find(([, pattern]) => pattern.test(label.trim()))?.[0];
        if (!field || fields[field]) continue;
        const value = rest.join(":").trim() || entries[i + 1];
        if (value && !groups.some(([, pattern]) => pattern.test(value.split(/[:：]/)[0]))) fields[field] = value;
    }
    return fields;
}

function shorten(text, limit) {
    const chars = Array.from(text);
    if (chars.length <= limit) return text;
    return chars.slice(0, limit - 1).join("").trimEnd() + "…";
}

const normalize = text => (text || "").trim().replace(/\s+/g, " ").toLowerCase();
const implemented = /구현|추가|도입|개선|연동|최적화|지원|개발|^(?:add|implement|support|enable|improve)\b/i;

function fromCommit(message) {
    const [subject, ...body] = message.split(/\r?\n/);
    if (!subject || /^merge\b|^revert\b|^dependabot/i.test(subject)) return null;
    const conventional = subject.match(/^(?:\[([a-z]+)]\s*|([a-z]+)(?:\([^)]+\))?!?:\s*)(.+)$/i);
    const type = (conventional?.[1] || conventional?.[2] || "").toLowerCase();
    const title = lines(conventional?.[3] || subject)[0]?.replace(/\s*\(#\d+\)$/, "");
    if (!title) return null;
    const details = lines(body.join("\n"));
    if (["fix", "bugfix", "hotfix"].includes(type)) {
        const fields = extractFields(details);
        const resolution = fields.resolution || (fields.issue ? title : "");
        return resolution ? { field: "troubleshoots", issue: fields.issue || title, resolution } : null;
    }
    if (type ? !["feat", "feature", "perf"].includes(type) : !implemented.test(title)) return null;
    return { field: "features", title, description: details[0] || "" };
}

export function suggestFromRecords(records, form) {
    const items = [];
    const keys = new Set();
    const project = { label: "프로젝트 정보", href: "/project/" + records.projectId };
    const featureTitles = new Set(form.features.map(item => normalize(item.title)));
    const problems = new Set(form.troubleshoots.map(item => normalize(item.issue)));
    const technologies = new Set(form.techStack.map(normalize));

    function add(field, title, source, body = "") {
        const text = shorten(title || "", 250);
        const key = normalize(text);
        if (!key || keys.has(field + key)) return;
        if (field === "features" && featureTitles.has(key)) return;
        if (field === "troubleshoots" && (problems.has(key) || !body)) return;
        if (field === "techStack" && (technologies.has(key) || /^(til|회고|공부|일상|개발|기타|__proto__|constructor|prototype)$/i.test(key))) return;
        const single = ["overview", "roles", "metrics"].includes(field);
        if (single && (form[field]?.trim() || items.some(item => item.field === field))) return;
        const count = items.filter(item => item.field === field).length;
        if (count >= (field === "techStack" ? 10 : 6)) return;
        keys.add(field + key);
        items.push({ id: field + "-" + count, field, text, detail: shorten(body, 320), source });
    }

    const description = lines(records.description);
    const overview = description.find(line => !/^주요 기능$/.test(line));
    add("overview", overview, project);
    add("roles", lines(records.myRole).join("\n"), project);
    const topics = new Map();
    for (const post of records.posts) {
        const title = lines(post.title)[0] || "";
        const source = { label: "TIL · " + (title || "기록"), href: "/posts/" + post.id };
        const fields = extractFields(lines(post.excerpt));
        if (title && topics.size < 3 && !topics.has(normalize(title))) {
            topics.set(normalize(title), { label: shorten(title, 72), href: source.href });
        }
        add("overview", fields.overview, source);
        add("roles", fields.roles, source);
        add("metrics", fields.metrics, source);
        if (fields.resolution) add("troubleshoots", fields.issue || title, source, fields.resolution);
        if (fields.feature) add("features", fields.feature, source);
        else if (!fields.resolution && implemented.test(title)) add("features", title, source, fields.overview);
        for (const tag of post.tags || []) add("techStack", lines(tag)[0], source);
    }

    for (const commit of records.commits) {
        const found = fromCommit(commit.message);
        if (!found) continue;
        const source = { label: commit.repository + " · " + commit.sha.slice(0, 7), href: commit.href };
        if (found.field === "features") add(found.field, found.title, source, found.description);
        else add(found.field, found.issue, source, found.resolution);
    }
    if (topics.size) {
        const links = [...topics.values()];
        add("overview", "프로젝트에서 다룬 주제\n" + links.map(link => "• " + link.label).join("\n"), { links });
    }
    return items;
}
