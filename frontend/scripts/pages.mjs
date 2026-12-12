import { readFile, writeFile } from 'node:fs/promises';
import { origin, publicPages } from '../src/utils/seo.js';

const template = await readFile('dist/index.html','utf8');
const urls = [];
for (const [path, [title, description]] of Object.entries(publicPages)) {
    const url = origin + path;
    const [homeTitle, homeDescription] = publicPages['/'];
    const html = template.replaceAll(homeTitle, title)
        .replaceAll(homeDescription, description)
        .replaceAll(origin + '/"', url + '"');
    if (!html.includes('<title>' + title + '</title>') || !html.includes('href="' + url + '"')) {
        throw new Error("Missing page metadata " + path);
    }
    if (path !== '/') await writeFile('dist' + path + '.html', html);
    urls.push('  <url><loc>' + url + '</loc></url>');
}
await writeFile('dist/sitemap.xml', [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...urls, '</urlset>', ''
].join('\n'));
await writeFile('dist/robots.txt', 'User-agent: *\nAllow: /\nSitemap: ' + origin + '/sitemap.xml\n');
