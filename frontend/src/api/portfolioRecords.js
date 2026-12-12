import axiosInstance from "./axiosInstance";
import { repositories } from "../utils/repositories";

async function readCommits(url, signal) {
    const repository = url.slice("https://github.com/".length);
    // Never use the authenticated DevLog client for GitHub.
    const response = await fetch("https://api.github.com/repos/" + repository + "/commits?per_page=20", {
        signal, credentials: "omit", referrerPolicy: "no-referrer", redirect: "error",
    });
    if (response.status === 409) return []; // Empty repository
    if (!response.ok) throw new Error("Repository unavailable");
    const data = await response.json();
    return data.slice(0, 20).flatMap(({ sha, commit, parents }) => {
        if (!/^[a-f0-9]{40}$/i.test(sha) || parents?.length > 1 || !commit?.message) return [];
        return [{
            sha, repository, message: commit.message.slice(0, 1200),
            href: url + "/commit/" + sha,
        }];
    });
}

export async function loadPortfolioRecords(projectId, signal) {
    const response = await axiosInstance.get("/api/portfolio-builder/projects/" + projectId + "/records", { signal });
    const records = response.data.data;
    if (String(records.projectId) !== String(projectId) || !Array.isArray(records.posts)) {
        throw new Error("Unexpected project records");
    }

    const links = repositories(records);
    const urls = links.slice(0, 5);
    const controller = new AbortController();
    const abort = () => controller.abort();
    if (signal.aborted) abort();
    signal.addEventListener("abort", abort, { once: true });
    const timeout = setTimeout(abort, 9000);
    try {
        const responses = await Promise.allSettled(urls.map(url => readCommits(url, controller.signal)));
        const failed = urls.filter((_, i) => responses[i].status === "rejected")
            .map(url => url.slice("https://github.com/".length));
        // Interleave repositories so a busy first repository cannot crowd out the others.
        const commits = [];
        const seen = new Set();
        for (let i = 0; i < 20; i++) {
            for (const { value } of responses) {
                const commit = value?.[i];
                if (commit && !seen.has(commit.sha)) {
                    seen.add(commit.sha);
                    commits.push(commit);
                }
            }
        }
        return { ...records, commits, failed, skipped: links.length - urls.length };
    } finally {
        clearTimeout(timeout);
        signal.removeEventListener("abort", abort);
    }
}
