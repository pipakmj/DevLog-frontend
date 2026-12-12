import RepositoryLinks from "../components/RepositoryLinks";
import { repositories } from "../utils/repositories";
import { updateMeta } from '../utils/seo';
import { useContext, useEffect, useState } from 'react'
import { useNavigate, useParams, Link } from 'react-router-dom'
import { deleteProject, getDetailProject } from '../api/projectApi';
import { getRepoCommits, parseGithubUrl } from '../api/githubApi';
import { AuthContext } from "../context/AuthContext"
import LoadingSpinner from '../components/LoadingSpinner';
import '../styles/ProjectDetail.css';

function ProjectDetail() {
    const { projectId } = useParams();
    return <ProjectContent key={projectId} projectId={projectId} />;
}

function ProjectContent({ projectId }) {
    const [project, setProject] = useState(null);
    useEffect(() => {
        if (project) updateMeta(window.location.pathname, project);
    }, [project]);
    const [selection, setSelection] = useState("");
    const urls = repositories(project);
    const activeRepo = selection || urls[0];
    const [isLoading, setIsLoading] = useState(true);
    const { isLoggedIn, user } = useContext(AuthContext);

    const navigate = useNavigate();

    useEffect(() => {
        let active = true;
        const fetchDetailData = async () => {
            try {
                const res = await getDetailProject(projectId);
                if (!active) return;
                const currentData = res.data.data;
                setProject(currentData);
                setIsLoading(false);
            } catch (error) {
                if (active) setIsLoading(false);
                console.error("데이터로딩 실패:", error);
            }
        };
        fetchDetailData();
        return () => { active = false; };
    }, [projectId]);

    const handleDelete = async () => {
        const message = [
            "이 프로젝트를 삭제할까요?",
            "TIL은 프로젝트 연결만 해제되고 댓글, 좋아요, 태그와 함께 유지됩니다.",
            "이 프로젝트에 연결된 포트폴리오가 있다면 함께 삭제됩니다.",
        ].join("\n\n");
        if (window.confirm(message)) {
            try {
                await deleteProject(projectId);
                alert("프로젝트가 삭제되었습니다.");
                navigate("/projectlist");
            } catch (error) {
                console.error("삭제 실패:", error);
                alert("삭제 중 오류가 발생했습니다.");
            }
        }
    };

    if (isLoading) return <LoadingSpinner message="프로젝트 상세 정보를 불러오는 중..." />;
    if (!project) return <div>프로젝트를 찾을 수 없습니다.</div>;

    return (
        <div className="detail-container">

            <header className="detail-header">
                <span className="status-badge">Live</span>
                <h1>{project.title}</h1>
                <div className="detail-links">
                    <RepositoryLinks project={project} />
                    {project.demoUrl && <a href={project.demoUrl} target="_blank" rel="noreferrer" className="link-btn demo">Visit Live Site</a>}
                </div>
            </header>

            <section className="description-section">
                <div className="section-title">
                    <h3>About Project</h3>
                    <div className="title-underline"></div>
                </div>
                <p className="project-text">{project.description}</p>
            </section>

            {project.myRole && (
                <section className="myrole-section">
                    <div className="section-title">
                        <h3>My Role</h3>
                        <div className="title-underline"></div>
                    </div>
                    <p className="project-text">{project.myRole}</p>
                </section>
            )}

            <section className="activity-section">
                <div className="section-title">
                    <h3>GitHub Development Journey</h3>
                    <p>프로젝트의 발자취를 따라가보세요.</p>
                </div>

                {urls.length > 1 && (
                    <label className="timeline-repo">
                        커밋을 볼 저장소
                        <select value={activeRepo} onChange={e => setSelection(e.target.value)}>
                            {urls.map(url => <option key={url} value={url}>{url.slice("https://github.com/".length)}</option>)}
                        </select>
                    </label>
                )}
                {activeRepo ? <CommitTimeline key={activeRepo} url={activeRepo} /> : <p>연결된 GitHub 저장소가 없습니다.</p>}
            </section>
            {isLoggedIn && user?.userId === project?.userId && (<div className="admin-actions">
                <Link to={`/project/edit/${project.id}`} className="link-btn edit">Edit</Link>
                <button onClick={handleDelete} className="link-btn delete">Delete</button>
            </div>)}

        </div>
    )
}

function CommitTimeline({ url }) {
    const [commits, setCommits] = useState([]);
    const [page, setPage] = useState(1);
    const [hasMore, setHasMore] = useState(false);
    const [isCommitsLoading, setIsCommitsLoading] = useState(true);

    useEffect(() => {
        let active = true;
        const parsed = parseGithubUrl(url);
        if (!parsed) return;
        getRepoCommits(parsed.owner, parsed.repo, page).then(data => {
            if (!active) return;
            setCommits(previous => [...previous, ...data]);
            setHasMore(data.length === 10);
            setIsCommitsLoading(false);
        });
        return () => { active = false; };
    }, [url, page]);

    const loadMoreCommits = () => {
        if (isCommitsLoading) return;
        setIsCommitsLoading(true);
        setPage(previous => previous + 1);
    };

    if (!isCommitsLoading && !commits.length) return <p>표시할 공개 커밋이 없습니다.</p>;
    return (
        <div className="horizontal-timeline-container">
            {isCommitsLoading && commits.length === 0 && <p role="status">커밋 기록을 불러오는 중입니다...</p>}
            <div className="timeline-items">
                <div className="timeline-line"></div>
                {commits.map((commit) => (
                    <div key={commit.sha} className="timeline-item">
                        <div className="timeline-node">
                            <div className="node-dot"></div>
                            <span className="node-date">
                                {new Date(commit.commit.author.date).toLocaleDateString()}
                            </span>
                        </div>
                        <div className="timeline-card">
                            <div className="commit-hash">#{commit.sha.substring(0, 7)}</div>
                            <p className="commit-msg">{commit.commit.message}</p>
                            <span className="commit-author">@{commit.commit.author.name}</span>
                        </div>
                    </div>
                ))}
                {hasMore && (
                    <div className="timeline-item load-more-item" onClick={loadMoreCommits}>
                        <div className="timeline-node">
                            <div className="node-dot plus">+</div>
                        </div>
                        <div className="timeline-card load-more-card">
                            <p>{isCommitsLoading ? "..." : "과거 커밋 더 보기"}</p>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}

export default ProjectDetail
