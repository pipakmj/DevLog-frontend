import { repositories, validateRepositories } from "../utils/repositories";
import { DEFAULT_THUMBNAIL } from '../utils/images';
import React, { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { createProject, updateProject, getDetailProject, gitHubAnalyze } from '../api/projectApi';
import LoadingSpinner from '../components/LoadingSpinner';
import '../styles/ProjectForm.css';
import ImageUploader from '../components/ImageUploader';

function ProjectForm() {
    const { projectId } = useParams();
    const navigate = useNavigate();
    const isEditMode = !!projectId;

    const [formData, setFormData] = useState({
        title: "",
        description: "",
        demoUrl: "",
        techStack: "",
        thumbnail: "",
        myRole: ""
    });

    const [isLoading, setIsLoading] = useState(isEditMode);
    const [isSaving, setIsSaving] = useState(false);
    const [repoInputs, setRepoInputs] = useState([""]);
    const [repoError, setRepoError] = useState("");
    const [analyzing, setAnalyzing] = useState(null);

    const changeRepos = (next) => {
        setRepoInputs(next.length ? next : [""]);
        setRepoError("");
    };

    useEffect(() => {
        if (isEditMode) {
            const fetchDetail = async () => {
                setIsLoading(true);
                try {
                    const res = await getDetailProject(projectId);
                    const target = res.data.data;
                    if (target) {
                        const links = repositories(target);
                        setRepoInputs(links.length ? links : [target.githubUrl || ""]);
                        setFormData({
                            title: target.title || "",
                            description: target.description || "",
                            demoUrl: target.demoUrl || "",
                            techStack: target.techStack || "",
                            thumbnail: target.thumbnail || "",
                            myRole: target.myRole || ""
                        });
                    }
                } catch (error) {
                    console.error("데이터 로딩 실패:", error);
                } finally {
                    setIsLoading(false);
                }
            };
            fetchDetail();
        }
    }, [projectId, isEditMode]);

    const handleChange = (e) => {
        const { name, value } = e.target;
        setFormData(prev => ({ ...prev, [name]: value }));
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (isSaving || analyzing !== null) return;
        let githubUrls;
        try {
            githubUrls = validateRepositories(repoInputs);
        } catch (error) {
            setRepoError(error.message);
            return;
        }
        setIsSaving(true);
        try {
            const submitData = { ...formData, githubUrls, githubUrl: githubUrls[0] || "" };
            if (!submitData.thumbnail) {
                submitData.thumbnail = DEFAULT_THUMBNAIL;
            }

            if (isEditMode) {
                await updateProject(projectId, submitData);
                alert("수정 되었습니다.");
            } else {
                await createProject(submitData);
                alert("등록 되었습니다.");
            }
            navigate("/projectlist");
        } catch (error) {
            alert(error.response?.data?.message || "프로젝트를 저장할 수 없습니다. 다시 시도해주세요.");
        } finally {
            setIsSaving(false);
        }
    };

    const repoCount = repoInputs.filter(url => url.trim()).length;
    const handleAnalyze = async (index) => {
        let urls;
        try {
            urls = validateRepositories(index === "all" ? repoInputs : [repoInputs[index]]);
            if (!urls.length || urls.length > 5) throw new Error("한 번에 최대 5개까지 분석할 수 있습니다.");
        } catch (error) {
            setRepoError(error.message);
            return;
        }
        if ((formData.description || formData.techStack) &&
            !window.confirm("분석 결과로 현재 설명과 기술 스택을 교체할까요?")) return;
        setRepoError("");
        setAnalyzing(index);
        try {
            const res = await gitHubAnalyze(index === "all" ? { gitUrls: urls } : { gitUrl: urls[0] });
            const remaining = res.headers['x-ratelimit-remaining'];
            const aiData = res.data.data;
            if (aiData) {
                setFormData(prev => ({
                    ...prev,
                    techStack: aiData.techStack.join(", "),
                    description: `${aiData.description}\n\n### 주요 기능\n${aiData.features.map(f => `- ${f}`).join("\n")}`
                }));
                alert(`AI 분석 데이터가 입력되었습니다! 내용을 검토하고 수정해 주세요. (남은 횟수 ${remaining})`);
            }
        } catch (error) {
            alert(error.response?.data?.message || "공개 저장소를 분석하지 못했습니다. 잠시 뒤 다시 시도해 주세요.");
        } finally {
            setAnalyzing(null);
        }
    };

    if (isLoading) {
        return <LoadingSpinner message='프로젝트 정보를 불러오는 중입니다...' />
    }

    return (
        <div className="form-container">
            <h2>{isEditMode ? "프로젝트 수정" : "새 프로젝트 등록"}</h2>
            <form onSubmit={handleSubmit} className="project-form">
                <fieldset className="repository-fields" disabled={isSaving || analyzing !== null}>
                    <legend>GitHub 저장소</legend>
                    <p className="help">첫 번째 주소가 대표 저장소입니다. 연결한 주소는 프로젝트와 공개 포트폴리오에 표시됩니다.</p>
                    <p className="help">AI 분석을 누르면 공개 저장소의 README 일부와 최근 커밋 메시지가 Gemini로 전달됩니다. 통합 분석은 최대 5개, 요청 1회로 계산됩니다.</p>
                    {repoCount > 1 && <button type="button" className="repo-add" disabled={repoCount > 5}
                        onClick={() => handleAnalyze("all")}>
                        {analyzing === "all" ? "통합 분석 중…" : "저장소 " + repoCount + "개 통합 AI 분석"}
                    </button>}
                    {repoInputs.map((value, index) => (
                        <div className="repo-row input-group" key={index}>
                            <input aria-label={`GitHub 저장소 ${index + 1}`} inputMode="url" autoCapitalize="none"
                                spellCheck={false} placeholder="https://github.com/owner/repository"
                                value={value} onChange={event => changeRepos(repoInputs.map((url, i) =>
                                    i === index ? event.target.value : url))} />
                            <div className="repo-actions">
                                <span>{index === 0 ? "대표" : `저장소 ${index + 1}`}</span>
                                {index > 0 && <button type="button" disabled={!value.trim()}
                                    onClick={() => changeRepos([value, ...repoInputs.filter((_, i) => i !== index)])}>대표로</button>}
                                <button type="button" disabled={!value.trim()} onClick={() => handleAnalyze(index)}>
                                    {analyzing === index ? "분석 중…" : "AI 분석"}
                                </button>
                                <button type="button" aria-label={`저장소 ${index + 1} 삭제`}
                                    onClick={() => changeRepos(repoInputs.filter((_, i) => i !== index))}>삭제</button>
                            </div>
                        </div>
                    ))}
                    <button type="button" className="repo-add" onClick={() => changeRepos([...repoInputs, ""])}>+ 저장소 추가</button>
                    {repoError && <p className="error" role="alert">{repoError}</p>}
                </fieldset>
                <div className="input-group">
                    <label>프로젝트 제목</label>
                    <input name="title" value={formData.title} onChange={handleChange} placeholder="제목을 입력하세요" required />
                </div>
                <div className="input-group">
                    <label>상세 설명</label>
                    <textarea name="description" disabled={analyzing !== null} value={formData.description} onChange={handleChange} placeholder="프로젝트에 대해 설명해주세요" required rows="5" />
                </div>
                <div className="input-group">
                    <label>담당 역할</label>
                    <textarea
                        name="myRole"
                        value={formData.myRole}
                        onChange={handleChange}
                        placeholder="예: 백엔드 API 설계 및 JWT 인증 구현, CI/CD 파이프라인 구축"
                        rows="3"
                    />
                </div>
                <div className="input-group">
                    <label>배포 주소</label>
                    <input name="demoUrl" value={formData.demoUrl} onChange={handleChange} placeholder="https://..." />
                </div>
                <div className="input-group">
                    <label>기술 스택</label>
                    <input name="techStack" disabled={analyzing !== null} value={formData.techStack} onChange={handleChange} placeholder="React, Spring, MySQL 등 (쉼표 구분)" />
                </div>
                <div className="input-group">
                    <ImageUploader
                        imageUrl={formData.thumbnail}
                        onImageUpload={(url) => setFormData({ ...formData, thumbnail: url})}
                    />
                </div>

                <div className="form-buttons">
                    <button type="submit" className="submit-btn" disabled={isSaving || analyzing !== null}>{isEditMode ? "수정 완료" : "프로젝트 생성"}</button>
                    <button type="button" onClick={() => navigate(-1)} className="cancel-btn">취소</button>
                </div>
            </form>
        </div>
    );
}

export default ProjectForm;
