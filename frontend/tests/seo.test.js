import { expect, it } from "vitest";
import { origin, pageMeta, publicPages, updateMeta } from "../src/utils/seo";

it("publishes distinct titles and stable canonical paths for public lists", () => {
    const titles = Object.keys(publicPages).map(path => pageMeta(path).title);
    expect(new Set(titles).size).toBe(titles.length);
    expect(pageMeta("/posts/").url).toBe(origin + "/posts");
    expect(pageMeta("/project/27", {title:"Atlas"}).title).toBe("Atlas | DevLog");
});

it("keeps private routes and share tokens out of metadata", () => {
    document.head.innerHTML = '<link rel="canonical"><meta name="robots"><meta property="og:url">';
    for (const path of ["/signin","/mypage","/project/edit/8","/posts/write","/portfolio/share/token"]) {
        updateMeta(path);
        expect(document.head.innerHTML).not.toContain(path);
        expect(document.head.querySelector('[name="robots"]').content).toBe("noindex,nofollow");
    }
    updateMeta("/posts/12",{title:"TIL"});
    expect(document.title).toBe("TIL | DevLog");
    expect(document.head.querySelector('[rel="canonical"]').href).toBe(origin + "/posts/12");
});
