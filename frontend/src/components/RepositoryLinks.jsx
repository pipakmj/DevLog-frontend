import { repositories } from "../utils/repositories";
import "../styles/Repositories.css";

export default function RepositoryLinks({ project }) {
    const urls = repositories(project);
    if (!urls.length) return null;
    return (
        <div className="repository-links" role="group" aria-label="GitHub 저장소">
            {urls.map(url => (
                <a key={url} href={url} target="_blank" rel="noopener noreferrer" title={url}>
                    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor"
                        strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <circle cx="6" cy="5" r="2.5" /><circle cx="6" cy="19" r="2.5" />
                        <circle cx="18" cy="5" r="2.5" /><path d="M6 8v8m12-8c0 6-12 3-12 8" />
                    </svg>
                    {url.slice("https://github.com/".length)}
                </a>
            ))}
        </div>
    );
}
