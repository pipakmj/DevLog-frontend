import { createPortal } from "react-dom";
import PortfolioCompletion from "../components/PortfolioCompletion";
import { portfolioCompletion } from "../utils/portfolioCompletion";
import PortfolioHistory from "../components/PortfolioHistory";
import PortfolioRecordDraft from "../components/PortfolioRecordDraft";
import PortfolioTemplatePicker from "../components/PortfolioTemplatePicker";
import { portfolioTemplate } from "../utils/portfolioTemplates";
import PortfolioViews from "../components/PortfolioViews";
import { usePortfolioDraft } from "../hooks/usePortfolioDraft";
import RepositoryLinks from "../components/RepositoryLinks";
import { displayImage } from '../utils/images';
import React, { useEffect, useMemo, useState } from 'react';
import {
    createPortfolio,
    createPortfolioPreview,
    createPortfolioShareLink,
    getPortfolioAiFeedback,
    getPortfolioBuilderProjects,
    getProjectPortfolio,
    restorePortfolioVersion,
    updatePortfolio
} from '../api/portfolioApi';
import { uploadImage } from '../utils/uploadImage';
import '../styles/PortfolioBuilder.css';

const DEFAULT_TECH_STACK = [];

const createImageItem = (src = null, description = '') => ({ src, description });

const normalizeImageItem = (item) => createImageItem(item?.imageUrl || item?.src || null, item?.description || '');

const normalizeTechName = (tech = '') => tech.trim().replace(/\s+/g, ' ');

const normalizeTechStack = (techStack = []) => {
    const selectedTechs = Array.isArray(techStack)
        ? techStack
        : Object.entries(techStack || {})
            .filter(([, isSelected]) => isSelected)
            .map(([tech]) => tech);
    const techNames = Array.from(new Set([...DEFAULT_TECH_STACK, ...selectedTechs]));

    return techNames.reduce((acc, tech) => {
        acc[tech] = selectedTechs.includes(tech);
        return acc;
    }, {});
};

const getResponseData = (response) => response?.data?.data ?? response?.data;

const formatAiUsageNotice = (usageLimit = {}, fallback = 'AI 진단 및 보완이 완료되었습니다.') => {
    const remainingUsage = usageLimit.remaining ?? usageLimit.remainingUsage;
    const dailyLimit = usageLimit.dailyLimit;
    const resetAt = usageLimit.resetAt;
    const usageText = remainingUsage !== undefined && dailyLimit !== undefined
        ? `오늘 남은 AI 개선 사용량: ${remainingUsage}/${dailyLimit}회`
        : remainingUsage !== undefined
            ? `오늘 남은 AI 개선 사용량: ${remainingUsage}회`
            : fallback;

    if (!resetAt) return usageText;

    const resetDate = new Date(resetAt);
    return Number.isNaN(resetDate.getTime())
        ? usageText
        : `${usageText} \n (초기화: ${resetDate.toLocaleString('ko-KR')})`;
};

const PortfolioBuilder = () => {
    const sidebarRef = React.useRef(null);
    const [projects, setProjects] = useState([]);
    const [selectedProjectId, setSelectedProjectId] = useState('');
    const linkedProject = projects.find(project => String(project.projectId) === selectedProjectId);
    const [portfolioId, setPortfolioId] = useState(null);
    const [portfolioTitle, setPortfolioTitle] = useState('');
    const [templateId, setTemplateId] = useState('BASIC');
    const [loadedId, setLoadedId] = useState('');
    const projectName = portfolioTitle.trim() || linkedProject?.projectName || '';
    const [overview, setOverview] = useState('');
    const [roles, setRoles] = useState('');
    const [techStack, setTechStack] = useState(normalizeTechStack());
    const [newTechName, setNewTechName] = useState('');
    const [metrics, setMetrics] = useState('');
    const [features, setFeatures] = useState([]);
    const [troubleshoots, setTroubleshoots] = useState([]);
    const [architectureImg, setArchitectureImg] = useState(createImageItem());
    const [erdImg, setErdImg] = useState(createImageItem());
    const [uiImgs, setUiImgs] = useState([]);
    const [suggestions, setSuggestions] = useState([]);
    const [guideOpen, setGuideOpen] = useState(false);
    const [aiScore, setAiScore] = useState(null);
    const [aiUsageNotice, setAiUsageNotice] = useState('');
    const [isGenerating, setIsGenerating] = useState(false);
    const [preview, setPreview] = useState(null);
    useEffect(() => {
        if (!preview) return;
        const escape = event => { if (event.key === "Escape") setPreview(null); };
        window.addEventListener("keydown", escape);
        return () => {
            URL.revokeObjectURL(preview.url);
            window.removeEventListener("keydown", escape);
        };
    }, [preview]);
    const [isLoading, setIsLoading] = useState(true);
    const [isSaving, setIsSaving] = useState(false);
    const [isUploading, setIsUploading] = useState(false);
    const [isDownloading, setIsDownloading] = useState(false);
    const [shareModal, setShareModal] = useState({ isOpen: false, url: '', copied: false });

    // 요약 정보 상태 (직접 수정 가능)
    const [projectPeriod, setProjectPeriod] = useState('');
    const [teamSize, setTeamSize] = useState('');
    const [primaryRole, setPrimaryRole] = useState('');

    useEffect(() => {
        const fetchProjects = async () => {
            try {
                const response = await getPortfolioBuilderProjects();
                const data = getResponseData(response);
                const content = data?.content || [];

                setProjects(content);
                if (content.length > 0) {
                    setSelectedProjectId(String(content[0].projectId));
                }
            } catch (error) {
                const message = error.response?.data?.message || '포트폴리오 빌더용 프로젝트 목록을 불러오지 못했습니다.';
                alert(message);
            } finally {
                setIsLoading(false);
            }
        };

        fetchProjects();
    }, []);

    const selectedTechs = useMemo(
        () => Object.entries(techStack).filter(([, isChecked]) => isChecked).map(([tech]) => tech),
        [techStack]
    );

    const buildPortfolioPayload = (status = 'DRAFT') => ({
        projectId: Number(selectedProjectId),
        portfolioTitle,
        templateId,
        overview,
        roles,
        projectPeriod,
        teamSize,
        primaryRole,
        techStack: selectedTechs,
        features: features.filter((f) => f.title.trim() || f.description.trim()),
        troubleshoots: troubleshoots.filter((t) => t.issue.trim() || t.resolution.trim()),
        metrics,
        images: {
            architecture: {
                imageUrl: architectureImg.src,
                description: architectureImg.description
            },
            erd: {
                imageUrl: erdImg.src,
                description: erdImg.description
            },
            ui: uiImgs.map((img) => ({
                imageUrl: img.src,
                description: img.description
            }))
        },
        status
    });

    const draftPayload = buildPortfolioPayload();
    const { begin, flush, published, notice } = usePortfolioDraft(loadedId, JSON.stringify(draftPayload));

    const applyPortfolio = React.useCallback((portfolio, selectedProject, fallbackTemplate) => {
        setAiScore(null);
        setAiUsageNotice('');
        setNewTechName('');

        setPortfolioTitle(portfolio?.portfolioTitle ?? '');
        setTemplateId(portfolioTemplate(portfolio?.templateId ?? fallbackTemplate).id);
        setOverview(portfolio?.overview || '');
        setRoles(portfolio?.roles || '');
        setTechStack(normalizeTechStack(portfolio?.techStack || selectedProject?.techStack || []));
        setMetrics(portfolio?.metrics || '');
        setFeatures(portfolio?.features || []);
        setTroubleshoots(portfolio?.troubleshoots || []);
        setArchitectureImg(normalizeImageItem(portfolio?.images?.architecture));
        setErdImg(normalizeImageItem(portfolio?.images?.erd));
        setUiImgs((portfolio?.images?.ui || []).map(normalizeImageItem));

        // 요약 정보 세팅 (저장된 정보 우선, 없으면 프로젝트 기본 정보 사용)
        setProjectPeriod(portfolio?.projectPeriod ?? (selectedProject?.startDate || selectedProject?.endDate
            ? `${selectedProject?.startDate || ''} - ${selectedProject?.endDate || ''}`
            : ''));
        setTeamSize(portfolio?.teamSize ?? selectedProject?.teamSize ?? selectedProject?.developerCount ?? '');
        setPrimaryRole(portfolio?.primaryRole ?? selectedProject?.myRole ?? '');

        setSuggestions([]);
    }, []);

    const restoreVersion = async id => {
        // Finish any queued private save before the server snapshots this draft.
        const expected = await flush();
        const response = await restorePortfolioVersion(portfolioId, id, expected);
        const draft = getResponseData(response);
        if (!draft?.version || String(draft.content?.projectId) !== loadedId) {
            throw new Error("Unexpected portfolio revision");
        }
        applyPortfolio(begin(loadedId, draft), linkedProject);
    };

    useEffect(() => {
        if (!selectedProjectId) return;

        let active = true;
        const fetchPortfolio = async () => {
            setIsLoading(true);
            try {
                const selectedProject = projects.find((p) => String(p.projectId) === String(selectedProjectId));
                const response = await getProjectPortfolio(selectedProjectId);
                if (!active) return;
                const data = getResponseData(response);
                const saved = data?.portfolio || data;
                const exists = data?.exists ?? Boolean(saved?.id);
                const draft = begin(selectedProjectId, data?.draft);
                const portfolio = draft || saved;
                setLoadedId(selectedProjectId);
                setPortfolioId(exists ? saved?.id || null : null);
                applyPortfolio(portfolio, selectedProject, saved?.templateId);
            } catch (error) {
                if (!active) return;
                setLoadedId('');
                const message = error.response?.data?.message || '선택한 프로젝트의 포트폴리오 정보를 불러오지 못했습니다.';
                alert(message);
            } finally {
                if (active) setIsLoading(false);
            }
        };

        fetchPortfolio();
        return () => { active = false; };
    }, [projects, selectedProjectId, begin, applyPortfolio]);

    const switchProject = async id => {
        setIsSaving(true);
        try {
            if (loadedId) await flush();
            setLoadedId('');
            setPortfolioId(null);
            setSelectedProjectId(id);
        } catch (error) {
            alert(error.response?.data?.message || '임시저장 후 다시 전환해 주세요.');
        } finally {
            setIsSaving(false);
        }
    };

    const completion = portfolioCompletion({ ...draftPayload, features, troubleshoots });
    const isReadyForPreview = completion.readyForPreview;
    const isDisabled = !loadedId || loadedId !== selectedProjectId || isLoading || isSaving || isUploading || isGenerating || isDownloading;

    const toggleTech = (tech) => setTechStack((prev) => ({ ...prev, [tech]: !prev[tech] }));

    const handleAddCustomTech = () => {
        const techName = normalizeTechName(newTechName);
        if (!techName) return;
        setTechStack((prev) => {
            const existingTech = Object.keys(prev).find((t) => t.toLowerCase() === techName.toLowerCase());
            if (existingTech) return { ...prev, [existingTech]: true };
            return { ...prev, [techName]: true };
        });
        setNewTechName('');
    };

    const handleTechInputKeyDown = (e) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            handleAddCustomTech();
        }
    };

    const handleAddFeature = () => setFeatures((prev) => [...prev, { title: '', description: '' }]);
    const handleRemoveFeature = (idx) => setFeatures((prev) => prev.filter((_, i) => i !== idx));
    const handleUpdateFeature = (idx, field, value) => {
        setFeatures((prev) => prev.map((item, i) => (i === idx ? { ...item, [field]: value } : item)));
    };

    const handleAddTroubleshoot = () => setTroubleshoots((prev) => [...prev, { issue: '', resolution: '' }]);
    const handleRemoveTroubleshoot = (idx) => setTroubleshoots((prev) => prev.filter((_, i) => i !== idx));
    const handleUpdateTroubleshoot = (idx, field, value) => {
        setTroubleshoots((prev) => prev.map((item, i) => (i === idx ? { ...item, [field]: value } : item)));
    };

    const handleSingleImageUpload = (setter) => async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        setIsUploading(true);
        try {
            const imageUrl = await uploadImage(file);
            setter((prev) => ({ ...prev, src: imageUrl }));
        } catch {
            alert('이미지 업로드에 실패했습니다.');
        } finally {
            setIsUploading(false);
            e.target.value = null;
        }
    };

    const handleMultipleImageUpload = async (e) => {
        const files = Array.from(e.target.files || []);
        if (files.length === 0) return;
        setIsUploading(true);
        try {
            const imageUrls = await Promise.all(files.map((file) => uploadImage(file)));
            setUiImgs((prev) => [...prev, ...imageUrls.map((url) => createImageItem(url))]);
        } catch {
            alert('이미지 업로드에 실패했습니다.');
        } finally {
            setIsUploading(false);
            e.target.value = null;
        }
    };

    const handleUpdateUiImageDescription = (idx, description) => {
        setUiImgs((prev) => prev.map((item, i) => (i === idx ? { ...item, description } : item)));
    };

    const persistPortfolio = async (status) => {
        if (!selectedProjectId) {
            alert('프로젝트를 먼저 선택해주세요.');
            return null;
        }
        if (status === 'COMPLETED' && !isReadyForPreview) {
            alert('완료 저장을 위해 필수 항목을 모두 입력해주세요.');
            return null;
        }
        setIsSaving(true);
        try {
            const draftVersion = await flush();
            if (status === 'DRAFT') {
                alert('임시저장되었습니다. 공유 중인 내용은 유지됩니다.');
                return portfolioId;
            }
            const payload = { ...buildPortfolioPayload(status), draftVersion };
            const response = portfolioId
                ? await updatePortfolio(portfolioId, payload)
                : await createPortfolio(payload);
            const data = getResponseData(response);
            const savedPortfolioId = data?.portfolioId || data?.id || portfolioId;
            setPortfolioId(savedPortfolioId);
            published(data.draftVersion);
            alert('포트폴리오가 저장되었습니다.');
            return savedPortfolioId;
        } catch (error) {
            alert(error.response?.data?.message || '포트폴리오 저장에 실패했습니다.');
            return null;
        } finally {
            setIsSaving(false);
        }
    };

    const applyRecords = items => {
        const values = field => items.filter(item => item.field === field);
        const fill = (field, setValue) => {
            const [item] = values(field);
            if (item) setValue(previous => previous.trim() ? previous : item.text);
        };
        fill("overview", setOverview);
        fill("roles", setRoles);
        fill("metrics", setMetrics);
        const tech = values("techStack").map(item => [item.text, true]);
        if (tech.length) setTechStack(previous => ({ ...previous, ...Object.fromEntries(tech) }));
        const additions = values("features").map(item => ({ title: item.text, description: item.detail }));
        if (additions.length) setFeatures(previous => [...previous, ...additions]);
        const fixes = values("troubleshoots").map(item => ({ issue: item.text, resolution: item.detail }));
        if (fixes.length) setTroubleshoots(previous => [...previous, ...fixes]);
        setSuggestions([]);
        setAiScore(null);
    };

    const handleGenerateAIDraft = async () => {
        setIsGenerating(true);
        setAiUsageNotice('');
        try {
            const response = await getPortfolioAiFeedback(buildPortfolioPayload('DRAFT'));
            const data = getResponseData(response);

            // 스코어 및 제안 업데이트
            if (data?.score !== undefined) setAiScore(data.score);
            const autoCompletedFields = data?.autoCompletedFields || {};
            if (autoCompletedFields.metrics && !metrics.trim()) setMetrics(autoCompletedFields.metrics);
            if (Array.isArray(autoCompletedFields.troubleshoots) && autoCompletedFields.troubleshoots.length > 0) {
                setTroubleshoots((prev) => (prev.length > 0 ? prev : autoCompletedFields.troubleshoots));
            }
            if (Array.isArray(data?.suggestions)) setSuggestions(data.suggestions);

            setAiUsageNotice(formatAiUsageNotice(data?.usageLimit ?? data));
        } catch (error) {
            const errorData = getResponseData(error.response);
            if (errorData?.usageLimit) {
                setAiUsageNotice(formatAiUsageNotice(errorData.usageLimit, error.response?.data?.message || 'AI 피드백을 불러오지 못했습니다.'));
                
            } else { 
                setAiUsageNotice(error.response?.data?.message || 'AI 피드백을 불러오지 못했습니다.')
            }
            setTimeout(() => {
                setAiUsageNotice('');
            }, 5000);
        } finally {
            setIsGenerating(false);
            // AI 알림 및 사이드바 상단 이동
            if (sidebarRef.current) {
                sidebarRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }
        }
    };

    const handleShare = async () => {
        const savedPortfolioId = await persistPortfolio('COMPLETED');
        if (!savedPortfolioId) return;
        setIsSaving(true);
        try {
            const response = await createPortfolioShareLink(savedPortfolioId, true);
            const data = getResponseData(response);
            const shareUrl = data?.shareUrl;
            if (shareUrl) {
                // 시스템 전체 URL을 고려하여 절대 경로로 처리 (필요시 window.location.origin 사용)
                const fullUrl = shareUrl.startsWith('http') ? shareUrl : `${window.location.origin}${shareUrl}`;
                setShareModal({ isOpen: true, url: fullUrl, copied: false });
            }
        } catch (error) {
            alert(error.response?.data?.message || '공유 링크 생성에 실패했습니다.');
        } finally {
            setIsSaving(false);
        }
    };

    const copyShareUrl = async () => {
        try {
            await navigator.clipboard.writeText(shareModal.url);
            setShareModal(prev => ({ ...prev, copied: true }));
            setTimeout(() => setShareModal(prev => ({ ...prev, copied: false })), 2000);
        } catch {
            alert('클립보드 복사에 실패했습니다.');
        }
    };

    const handlePreviewRequest = async () => {
        if (!isReadyForPreview && !window.confirm('아직 비어 있는 항목이 있습니다. 현재 내용으로 PDF를 만들까요?')) return;
        setIsDownloading(true);
        try {
            const { data } = await createPortfolioPreview(buildPortfolioPayload());
            const name = projectName.replace(/[<>:"/\\|?*]/g, '_') || 'portfolio';
            const suffix = templateId === 'BASIC' ? '' : '-' + portfolioTemplate(templateId).label;
            setPreview({ url: URL.createObjectURL(data), filename: name + '-portfolio' + suffix + '.pdf' });
        } catch {
            alert('PDF를 만들지 못했습니다. 잠시 후 다시 시도해 주세요.');
        } finally {
            setIsDownloading(false);
        }
    };

    const renderSingleImageUploadArea = (label, imageItem, setImageItem, descriptionPlaceholder) => (
        <div className="form-group image-upload-group">
            <label className="section-label">
                {label} <span className="optional-mark">(선택)</span>
            </label>
            <div className={`upload-area ${imageItem.src ? 'has-image' : ''}`}>
                {imageItem.src ? (
                    <div className="image-preview">
                        <img loading="lazy" decoding="async" src={displayImage(imageItem.src)} alt={label} />
                        <button className="btn-remove-image" type="button" onClick={() => setImageItem((prev) => ({ ...prev, src: null }))} disabled={isDisabled}>
                            &times;
                        </button>
                    </div>
                ) : (
                    <label className="upload-placeholder">
                        <span className="upload-icon">+</span>
                        <span className="upload-text">{isUploading ? '업로드 중...' : '클릭하여 업로드'}</span>
                        <input type="file" accept="image/*" onChange={handleSingleImageUpload(setImageItem)} disabled={isDisabled} style={{ display: 'none' }} />
                    </label>
                )}
            </div>
            <textarea
                className="form-textarea image-description-input"
                rows={3}
                value={imageItem.description}
                onChange={(e) => setImageItem((prev) => ({ ...prev, description: e.target.value }))}
                placeholder={descriptionPlaceholder}
            />
        </div>
    );

    return (
        <div className='portfolio-builder-page'>
            <div className="portfolio-builder-wrapper">
                <div className="portfolio-builder-container">
                    <main className="portfolio-main glass-panel">
                        <header className="portfolio-header">
                            <h2>
                                포트폴리오 빌더 <span className="badge-beta">Beta</span>
                            </h2>
                            <p className="header-subtitle">등록된 프로젝트 내용을 보완하고 AI 진단을 거쳐 완성형 PDF를 만들어보세요.</p>
                        </header>

                        <section className="portfolio-form">
                            <div className="form-group">
                                <label className="section-label">1. 프로젝트 선택</label>
                                <div className="select-wrapper">
                                    <select value={selectedProjectId} onChange={(e) => switchProject(e.target.value)} className="project-select" disabled={isLoading || isSaving || isGenerating || isUploading || isDownloading || projects.length === 0}>
                                        {projects.length === 0 ? (
                                            <option value="">등록된 프로젝트가 없습니다.</option>
                                        ) : (
                                            projects.map((p) => (
                                                <option key={p.projectId} value={p.projectId}>
                                                    {p.projectName}
                                                </option>
                                            ))
                                        )}
                                    </select>
                                </div>
                            </div>

                            <RepositoryLinks project={linkedProject} />
                            <fieldset className="portfolio-editor-fields" disabled={isDisabled} hidden={!loadedId}>
                            <button type="button" className="completion-mobile" aria-haspopup="dialog"
                                onClick={() => setGuideOpen(true)}>
                                <strong>작성 완성도 {completion.score}점</strong>
                                <span>가이드 <span aria-hidden="true">›</span></span>
                            </button>
                            <div className="form-group">
                                <label htmlFor="portfolio-title" className="section-label">포트폴리오 제목</label>
                                <input className="form-input-text" id="portfolio-title" maxLength={120}
                                    value={portfolioTitle} onChange={event => setPortfolioTitle(event.target.value)}
                                    placeholder={linkedProject?.projectName || '포트폴리오 제목을 입력하세요'} />
                                <small className="draft-hint">비워 두면 프로젝트명을 사용합니다. {portfolioTitle.length}/120</small>
                            </div>
                            {portfolioId && loadedId && (
                                <PortfolioHistory key={portfolioId} portfolioId={portfolioId} project={linkedProject}
                                    current={draftPayload} onRestore={restoreVersion} />
                            )}
                            <PortfolioRecordDraft key={loadedId} form={draftPayload} onApply={applyRecords} />
                            <PortfolioTemplatePicker
                                onChange={setTemplateId}
                                portfolio={{
                                    ...draftPayload, projectName,
                                    githubUrls: linkedProject?.githubUrls,
                                    githubUrl: linkedProject?.githubUrl
                                }}
                            />
                            <div className="form-divider" />
                            <div className="form-group meta-summary-section">
                                <label className="section-label">포트폴리오 요약 정보</label>
                                <div className="meta-input-grid">
                                    <div className="meta-input-item">
                                        <span className="tiny-label">프로젝트 기간</span>
                                        <input
                                            type="text"
                                            className="form-input-text"
                                            value={projectPeriod}
                                            onChange={(e) => setProjectPeriod(e.target.value)}
                                            placeholder="예: 2026.01 - 2026.06"
                                        />
                                    </div>
                                    <div className="meta-input-item">
                                        <span className="tiny-label">개발 인원</span>
                                        <input
                                            type="text"
                                            className="form-input-text"
                                            value={teamSize}
                                            onChange={(e) => setTeamSize(e.target.value)}
                                            placeholder="예: 3명 (프론트 1, 백엔드 2)"
                                        />
                                    </div>
                                    <div className="meta-input-item">
                                        <span className="tiny-label">대표 역할</span>
                                        <input
                                            type="text"
                                            className="form-input-text"
                                            value={primaryRole}
                                            onChange={(e) => setPrimaryRole(e.target.value)}
                                            placeholder="예: Lead Backend Developer"
                                        />
                                    </div>
                                </div>
                                <p className="meta-help-text">PDF 첫 페이지에 표시됩니다.</p>
                            </div>

                            <div className="form-divider" />

                            <div className="form-group">
                                <label htmlFor="portfolio-overview" className="section-label">
                                    프로젝트 개요 <span className="required-mark">*</span>
                                </label>
                                <textarea id="portfolio-overview" value={overview} onChange={(e) => setOverview(e.target.value)} rows={5} className="form-textarea"
                                    placeholder="프로젝트의 목적, 대상 사용자, 핵심 가치를 작성하세요." />
                            </div>

                            <div className="form-group">
                                <label htmlFor="portfolio-roles" className="section-label">
                                    담당 역할 <span className="required-mark">*</span>
                                </label>
                                <textarea id="portfolio-roles" value={roles} onChange={(e) => setRoles(e.target.value)} rows={3} className="form-textarea"
                                    placeholder="예: 기획 100%, 프론트엔드 100%" />
                            </div>

                            <div className="form-group">
                                <label htmlFor="portfolio-tech" className="section-label">
                                    기술 스택 <span className="required-mark">*</span>
                                </label>
                                <div className="tech-checkboxes">
                                    {Object.entries(techStack).map(([tech, isChecked]) => (
                                        <label key={tech} className={`tech-label ${isChecked ? 'active' : ''}`}>
                                            <input type="checkbox" checked={isChecked} onChange={() => toggleTech(tech)} />
                                            <span className="tech-name">{tech}</span>
                                        </label>
                                    ))}
                                </div>
                                <div className="tech-add-row">
                                    <input
                                        type="text"
                                        id="portfolio-tech" className="form-input-text tech-add-input"
                                        value={newTechName}
                                        onChange={(e) => setNewTechName(e.target.value)}
                                        onKeyDown={handleTechInputKeyDown}
                                        placeholder="포트폴리오에 추가할 기술을 입력하세요. 예: Next.js"
                                        disabled={isDisabled}
                                    />
                                    <button className="btn-add-tech" type="button" onClick={handleAddCustomTech} disabled={isDisabled || !normalizeTechName(newTechName)}>
                                        추가
                                    </button>
                                </div>
                            </div>

                            <div className="form-divider" />

                            <div className="form-group">
                                <label className="section-label">
                                    주요 기능 <span className="required-mark">*</span>
                                </label>
                                <div className="dynamic-list-container">
                                    {features.map((feature, idx) => (
                                        <div key={idx} className="dynamic-item-card">
                                            <button className="btn-remove-dynamic" type="button" onClick={() => handleRemoveFeature(idx)} disabled={isDisabled}>
                                                삭제
                                            </button>
                                            <input id={`portfolio-title-${idx}`} aria-label={`기능 ${idx + 1} 이름`}
                                                className="form-input-text" placeholder="기능명" value={feature.title}
                                                onChange={(e) => handleUpdateFeature(idx, 'title', e.target.value)} />
                                            <textarea id={`portfolio-description-${idx}`} aria-label={`기능 ${idx + 1} 설명`}
                                                className="form-textarea" rows={2} placeholder="상세 설명" value={feature.description}
                                                onChange={(e) => handleUpdateFeature(idx, 'description', e.target.value)} />
                                        </div>
                                    ))}
                                    <button className="btn-add-dynamic" type="button" id="portfolio-add-features" onClick={handleAddFeature} disabled={isDisabled}>
                                        + 주요 기능 추가
                                    </button>
                                </div>
                            </div>

                            <div className="form-group" style={{ marginTop: '32px' }}>
                                <label className="section-label">
                                    트러블슈팅 / 문제 해결 <span className="required-mark">*</span>
                                </label>
                                <div className="dynamic-list-container">
                                    {troubleshoots.map((item, idx) => (
                                        <div key={idx} className="dynamic-item-card troubleshoot-card">
                                            <button className="btn-remove-dynamic" type="button" onClick={() => handleRemoveTroubleshoot(idx)} disabled={isDisabled}>
                                                삭제
                                            </button>
                                            <textarea id={`portfolio-issue-${idx}`} aria-label={`문제 ${idx + 1}`}
                                                className="form-textarea issue-area" rows={2} placeholder="발생한 문제" value={item.issue}
                                                onChange={(e) => handleUpdateTroubleshoot(idx, 'issue', e.target.value)} />
                                            <textarea id={`portfolio-resolution-${idx}`} aria-label={`문제 ${idx + 1} 해결 방법과 결과`}
                                                className="form-textarea resolution-area" rows={3} placeholder="해결 방법과 결과" value={item.resolution}
                                                onChange={(e) => handleUpdateTroubleshoot(idx, 'resolution', e.target.value)} />
                                        </div>
                                    ))}
                                    <button className="btn-add-dynamic" type="button" id="portfolio-add-troubleshoots" onClick={handleAddTroubleshoot} disabled={isDisabled}>
                                        + 트러블슈팅 추가
                                    </button>
                                </div>
                            </div>

                            <div className="form-group" style={{ marginTop: '32px' }}>
                                <label htmlFor="portfolio-metrics" className="section-label">
                                    성과 및 지표 <span className="required-mark">*</span>
                                </label>
                                <textarea id="portfolio-metrics" value={metrics} onChange={(e) => setMetrics(e.target.value)} rows={3} className="form-textarea"
                                    placeholder="성능 개선 수치, 사용자 피드백, 배운 점 등을 작성하세요." />
                            </div>

                            <div className="form-divider" />

                            <div className="visuals-section">
                                <h3 className="sub-heading">
                                    시각 자료 첨부 <span className="optional-mark">(모두 선택 항목)</span>
                                </h3>
                                <div className="visuals-grid">
                                    {renderSingleImageUploadArea('시스템 아키텍처', architectureImg, setArchitectureImg, '시스템 구성, 서버/클라이언트/API/DB 흐름, 외부 연동 구조를 설명하세요.')}
                                    {renderSingleImageUploadArea('데이터베이스 ERD', erdImg, setErdImg, '주요 테이블 관계, 핵심 엔티티, 설계 의도를 설명하세요.')}
                                </div>

                                <div className="form-group image-upload-group full-width-group" style={{ marginTop: '24px' }}>
                                    <label className="section-label">
                                        주요 UI 화면 <span className="optional-mark">(다중 첨부 가능)</span>
                                    </label>
                                    <div className="multiple-upload-grid">
                                        {uiImgs.map((imageItem, idx) => (
                                            <div key={idx} className="ui-image-editor">
                                                <div className="upload-area has-image">
                                                    <div className="image-preview">
                                                        <img loading="lazy" decoding="async" src={displayImage(imageItem.src)} alt={`UI screen ${idx + 1}`} />
                                                        <button className="btn-remove-image" type="button" onClick={() => setUiImgs((prev) => prev.filter((_, i) => i !== idx))} disabled={isDisabled}>
                                                            &times;
                                                        </button>
                                                    </div>
                                                </div>
                                                <textarea
                                                    className="form-textarea image-description-input"
                                                    rows={3}
                                                    value={imageItem.description}
                                                    onChange={(e) => handleUpdateUiImageDescription(idx, e.target.value)}
                                                    placeholder={`UI 화면 ${idx + 1}의 목적, 사용자 행동, 핵심 기능을 설명하세요.`}
                                                />
                                            </div>
                                        ))}
                                        <label className="upload-area upload-placeholder">
                                            <span className="upload-icon">+</span>
                                            <span className="upload-text">{isUploading ? '업로드 중...' : '이미지 추가'}</span>
                                            <input type="file" accept="image/*" multiple onChange={handleMultipleImageUpload} disabled={isDisabled} style={{ display: 'none' }} />
                                        </label>
                                    </div>
                                </div>
                            </div>

                            <div className="portfolio-actions">
                                <button className={`btn-primary btn-ai-draft ${isGenerating ? 'loading' : ''}`} type="button" onClick={handleGenerateAIDraft} disabled={isDisabled || !selectedProjectId}>
                                    {isGenerating ? <span className="loader-text">AI 피드백 및 보완 중...</span> : <span>2. AI 피드백 및 내용 진단</span>}
                                </button>
                            </div>
                            </fieldset>
                        </section>
                    </main>

                    <aside className="portfolio-sidebar" ref={sidebarRef}>
                        <div className="ai-feedback-panel glass-panel">
                            {aiScore !== null && (
                                <div className="ai-score-container">
                                    <div className="ai-score-circle">
                                        <svg viewBox="0 0 36 36" className="circular-chart">
                                            <path className="circle-bg"
                                                d="M18 2.0845
                                                a 15.9155 15.9155 0 0 1 0 31.831
                                                a 15.9155 15.9155 0 0 1 0 -31.831"
                                            />
                                            <path className={`circle ${aiScore > 70 ? 'high' : 'medium'}`}
                                                strokeDasharray={`${aiScore}, 100`}
                                                d="M18 2.0845
                                                a 15.9155 15.9155 0 0 1 0 31.831
                                                a 15.9155 15.9155 0 0 1 0 -31.831"
                                            />
                                            <text x="18" y="20.35" className="percentage">{aiScore}%</text>
                                        </svg>
                                    </div>
                                    <div className="ai-score-label">최근 AI 진단 점수</div>
                                </div>
                            )}

                            {aiUsageNotice && (
                                <div className="ai-success-toast" >
                                    {aiUsageNotice}
                                </div>
                            )}
                            {loadedId && loadedId === selectedProjectId && (
                                <PortfolioCompletion report={completion} disabled={isDisabled}
                                    open={guideOpen} setOpen={setGuideOpen} />
                            )}

                            <div className="feedback-header" style={{ marginTop: '22px' }}>
                                <div className="ai-icon">AI</div>
                                <h3>AI 개선 제안</h3>
                            </div>
                            <div className="feedback-list">
                                {suggestions.map((suggestion, idx) => (
                                    <div key={idx} className="suggestion-box">
                                        <span className="suggestion-text">{suggestion}</span>
                                    </div>
                                ))}
                                {suggestions.length === 0 && <p style={{ color: '#64748b', fontSize: '0.9rem' }}>조회된 개선 제안이 없습니다.</p>}
                            </div>

                            {portfolioId && loadedId && <PortfolioViews key={portfolioId} id={portfolioId} />}
                            <div className="sidebar-actions-sticky">
                                <p role="status" className="draft-notice">{loadedId && notice}</p>
                                <small className="draft-hint">저장하기 또는 공유하기를 누르면 공유본에 반영됩니다.</small>
                                <div className="sidebar-action-grid">
                                    <button className="btn-sidebar btn-temp-save" type="button" onClick={() => persistPortfolio('DRAFT')} disabled={isDisabled || !selectedProjectId}>
                                        {isSaving ? '저장 중...' : '임시저장'}
                                    </button>
                                    <button className="btn-sidebar btn-save" type="button" onClick={() => persistPortfolio('COMPLETED')} disabled={isDisabled || !selectedProjectId}>
                                        저장하기
                                    </button>
                                    <button className="btn-sidebar btn-share" type="button" onClick={handleShare} disabled={isDisabled || !selectedProjectId}>
                                        공유하기
                                    </button>
                                </div>
                                <button className={`btn-accent btn-preview-large ${!isReadyForPreview ? 'btn-warn' : ''}`} type="button" onClick={handlePreviewRequest} disabled={isDisabled || !selectedProjectId}>
                                    {isDownloading ? 'PDF 생성 중…' : 'PDF 미리보기 및 다운로드'}
                                </button>
                            </div>
                        </div>
                    </aside>

                    {preview && createPortal(
                        <div className="preview-modal-overlay fadeIn">
                            <div className="preview-modal scaleUp" role="dialog" aria-modal="true" aria-label="PDF 미리보기">
                                <header className="preview-modal-header">
                                    <h3>PDF 미리보기 · {portfolioTemplate(templateId).label}</h3>
                                    <button className="btn-close" aria-label="닫기" onClick={() => setPreview(null)}>&times;</button>
                                </header>
                                <iframe title="포트폴리오 PDF" src={preview.url} className="portfolio-pdf-frame" />
                                <footer className="preview-modal-footer">
                                    <p className="footer-memo">현재 편집본입니다. 공유본은 그대로 유지됩니다.</p>
                                    <a className="btn-pdf-download" download={preview.filename} href={preview.url}>PDF 다운로드</a>
                                </footer>
                            </div>
                        </div>, document.body
                    )}

                    {shareModal.isOpen && createPortal(
                        <div className="preview-modal-overlay fadeIn" onClick={() => setShareModal(prev => ({ ...prev, isOpen: false }))}>
                            <div className="share-modal-card scaleUp" onClick={e => e.stopPropagation()}>
                                <div className="share-modal-header">
                                    <h3>🎉 공유 링크가 생성되었습니다!</h3>
                                    <button className="btn-close" onClick={() => setShareModal(prev => ({ ...prev, isOpen: false }))}>&times;</button>
                                </div>
                                <div className="share-modal-body">
                                    <p>나의 포트폴리오를 동료나 채용 담당자에게 공유해 보세요.</p>
                                    <div className="share-url-box">
                                        <input type="text" readOnly value={shareModal.url} className="share-url-input" />
                                        <button className={`btn-copy ${shareModal.copied ? 'success' : ''}`} onClick={copyShareUrl}>
                                            {shareModal.copied ? '복사 완료!' : '복사하기'}
                                        </button>
                                    </div>
                                    <div className="share-modal-actions">
                                        <a href={shareModal.url} target="_blank" rel="noopener noreferrer" className="btn-preview-link">
                                            새 탭에서 확인하기
                                        </a>
                                    </div>
                                </div>
                            </div>
                        </div>, document.body
                    )}
                </div>
            </div>
        </div>
    );
};

export default PortfolioBuilder;
