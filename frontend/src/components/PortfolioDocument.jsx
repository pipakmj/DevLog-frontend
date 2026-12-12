import { Link } from "react-router-dom";
import RepositoryLinks from "./RepositoryLinks";
import { displayImage } from "../utils/images";
import { portfolioTemplate } from "../utils/portfolioTemplates";
import { repositories } from "../utils/repositories";
import "../styles/PortfolioShared.css";

function Stack({ values }) {
    return <ul className="case-stack">{values.map(value => <li key={value}>{value}</li>)}</ul>;
}

function Illustration({ item, label }) {
    return (
        <figure className="case-figure">
            <img loading="lazy" decoding="async" src={displayImage(item.imageUrl)} alt={label} />
            <figcaption><strong>{label}</strong>{item.description && <p>{item.description}</p>}</figcaption>
        </figure>
    );
}

// The builder renders this same document with the current form values. No share link or view request is needed.
export default function PortfolioDocument({ portfolio, preview = false }) {
    const { projectName, projectPeriod, teamSize, primaryRole, techStack, overview, roles, metrics, updatedAt } = portfolio;
    const template = portfolioTemplate(portfolio.templateId);
    const basic = template.id === "BASIC";
    const technical = template.id === "TECHNICAL";
    const tech = Array.isArray(techStack) ? techStack.filter(Boolean) :
        Object.keys(techStack || {}).filter(key => techStack[key]);
    const meta = [
        [basic ? "PERIOD" : "프로젝트 기간", projectPeriod],
        [basic ? "TEAM" : "개발 인원", teamSize],
        [basic ? "ROLE" : "담당 역할", primaryRole],
    ].filter(([, value]) => String(value ?? "").trim());
    const features = (portfolio.features ?? []).filter(item => item?.title || item?.description);
    const issues = (portfolio.troubleshoots ?? []).filter(item => item?.issue || item?.resolution);
    const { architecture, erd, ui } = portfolio.images ?? {};
    const screens = (ui ?? []).filter(item => item?.imageUrl);
    const blocks = {
        overview: overview?.trim() && ["프로젝트 개요", "Overview", <p>{overview}</p>],
        roles: roles?.trim() && ["담당 업무와 기여", "Responsibilities", <p>{roles}</p>],
        metrics: metrics?.trim() && ["성과와 지표", "Key Outcomes & Impact", <p>{metrics}</p>],
        features: features.length > 0 && ["주요 기능", "Key Features",
            <div className="case-feature-list">
                {features.map((item, index) => (
                    <div key={index}>
                        {item.title && <h3>{item.title}</h3>}
                        {item.description && <p>{item.description}</p>}
                    </div>
                ))}
            </div>],
        issues: issues.length > 0 && ["문제 해결", "Troubleshooting",
            <div className="case-issue-list">
                {issues.map((item, index) => (
                    <div className="case-issue" key={index}>
                        {item.issue && <div><h3>문제</h3><p>{item.issue}</p></div>}
                        {item.resolution && <div><h3>해결</h3><p>{item.resolution}</p></div>}
                    </div>
                ))}
            </div>],
        design: (architecture?.imageUrl || erd?.imageUrl) && ["기술 설계", "Technical Design",
            <>
                {architecture?.imageUrl && <Illustration item={architecture} label="시스템 아키텍처" />}
                {erd?.imageUrl && <Illustration item={erd} label="데이터 모델" />}
            </>],
        ui: screens.length > 0 && ["서비스 화면", "User Interface",
            screens.map((item, index) => <Illustration item={item} key={index} label={"서비스 화면 " + (index + 1)} />)],
        stack: tech.length > 0 && ["기술 스택", "Tech Stack", <Stack values={tech} />],
        links: repositories(portfolio).length > 0 && ["저장소", "GitHub", <RepositoryLinks project={portfolio} />],
    };
    const visibleSections = template.sections.filter(key => blocks[key]);

    return (
        <article className="portfolio-shared-page" data-template={template.id} lang="ko">
            <div className="shared-container">
                <header className="shared-main-header">
                    <p className="case-kicker">{template.heading}</p>
                    <h1 className="shared-title">{projectName || "제목 없는 프로젝트"}</h1>
                    {basic && <RepositoryLinks project={portfolio} />}
                    {meta.length > 0 && <dl className="shared-meta-grid">
                        {meta.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
                    </dl>}
                    {technical && <>
                        {tech.length > 0 && <div className="case-tools"><h2>기술 스택</h2><Stack values={tech} /></div>}
                        <RepositoryLinks project={portfolio} />
                    </>}
                </header>
                <div className="case-layout">
                    <div className="case-sections">
                        {visibleSections.map((key, index) => {
                            const [title, english, content] = blocks[key];
                            return (
                                <section key={key} className={"case-section case-" + key}>
                                    <h2>
                                        {technical && <span aria-hidden="true">{String(index + 1).padStart(2, "0")}</span>}
                                        {basic ? english : title}
                                    </h2>
                                    <div className="case-content">{content}</div>
                                </section>
                            );
                        })}
                        {preview && !visibleSections.length && <p className="case-empty">작성한 항목이 여기에 표시됩니다.</p>}
                    </div>
                    {basic && tech.length > 0 && (
                        <aside className="case-aside">
                            <h2>Tech Stack</h2>
                            <Stack values={tech} />
                        </aside>
                    )}
                </div>
                <footer className="case-footer">
                    <span>DevLog {updatedAt && <time dateTime={updatedAt}>{new Date(updatedAt).toLocaleDateString("ko-KR")}</time>}</span>
                    {!preview && <Link to="/">포트폴리오 생성하기</Link>}
                </footer>
            </div>
        </article>
    );
}
