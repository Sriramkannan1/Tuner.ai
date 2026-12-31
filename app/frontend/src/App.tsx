import { useCallback, useEffect, useState } from 'react';
import { AppShell } from './components/AppShell';
import { StageBar } from './components/StageBar';
import { NewProjectModal } from './components/NewProjectModal';
import { HomeScreen } from './features/home/HomeScreen';
import { DocumentsScreen } from './features/documents/DocumentsScreen';
import { DatasetScreen } from './features/dataset/DatasetScreen';
import { ModelsScreen } from './features/models/ModelsScreen';
import { ReadinessScreen } from './features/readiness/ReadinessScreen';
import { TrainingScreen } from './features/training/TrainingScreen';
import { TestScreen } from './features/inference/TestScreen';
import { SettingsScreen } from './features/settings/SettingsScreen';
import { ChatWorkspaceScreen } from './features/chat/ChatWorkspaceScreen';
import { api } from './services/api';
import type {
  AppSettings,
  Dataset,
  DatasetRecord,
  DatasetStyle,
  ExportArtifact,
  ModelEntry,
  Project,
  ReadinessCheck,
  ScreenId,
  SourceDocument,
  SystemDiagnostics,
  TrainingRun,
} from './types/api';

export function App() {
  const [screen, setScreen] = useState<ScreenId>('home');
  const [searchQuery, setSearchQuery] = useState('');
  const [newProjectOpen, setNewProjectOpen] = useState(false);

  const [projects, setProjects] = useState<Project[]>([]);
  const [activeProject, setActiveProject] = useState<Project | null>(null);
  const [documents, setDocuments] = useState<SourceDocument[]>([]);
  const [dataset, setDataset] = useState<Dataset | null>(null);
  const [models, setModels] = useState<ModelEntry[]>([]);
  const [diagnostics, setDiagnostics] = useState<SystemDiagnostics | null>(null);
  const [readiness, setReadiness] = useState<ReadinessCheck | null>(null);
  const [runs, setRuns] = useState<TrainingRun[]>([]);
  const [exportsList, setExportsList] = useState<ExportArtifact[]>([]);
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [chatAdapterKey, setChatAdapterKey] = useState<string | null>(null);

  const loadGlobalData = useCallback(async () => {
    try {
      const [projList, modelList, diag, cfg] = await Promise.all([
        api.listProjects(),
        api.listModels(),
        api.getDiagnostics(),
        api.getSettings(),
      ]);
      setProjects(projList);
      setModels(modelList);
      setDiagnostics(diag);
      setSettings(cfg);
    } catch (err) {
      console.error('Failed to load initial data:', err);
    }
  }, []);

  const loadProjectData = useCallback(async (projectId: string) => {
    const [proj, docs, ds, runList, expList] = await Promise.all([
      api.getProject(projectId),
      api.listDocuments(projectId),
      api.getDataset(projectId),
      api.listRuns(projectId),
      api.listExports(projectId),
    ]);
    setActiveProject(proj);
    setDocuments(docs);
    setDataset(ds);
    setRuns(runList);
    setExportsList(expList);
  }, []);

  useEffect(() => {
    loadGlobalData();
  }, [loadGlobalData]);

  // Poll model download progress while any model is downloading
  useEffect(() => {
    const hasDownloading = models.some((m) => m.download_status === 'downloading');
    if (!hasDownloading) return;
    const t = setInterval(async () => {
      const updated = await api.listModels();
      setModels(updated);
    }, 1000);
    return () => clearInterval(t);
  }, [models]);

  // Subscribe to SSE for active training run
  const latestRun = runs[0] || null;
  useEffect(() => {
    if (
      !latestRun ||
      !['CREATED', 'VALIDATING', 'PREPARING', 'RUNNING', 'SAVING', 'CANCELLING'].includes(
        latestRun.status,
      )
    ) {
      return;
    }
    const es = new EventSource(api.runEventsUrl(latestRun.id));
    es.onmessage = (ev) => {
      try {
        const updated: TrainingRun = JSON.parse(ev.data);
        setRuns((prev) => [updated, ...prev.slice(1)]);
        if (['COMPLETED', 'CANCELLED', 'FAILED'].includes(updated.status)) {
          es.close();
          if (activeProject) {
            loadProjectData(activeProject.id);
            loadGlobalData();
          }
        }
      } catch {
        // ignore
      }
    };
    es.onerror = () => es.close();
    return () => es.close();
  }, [latestRun?.id, latestRun?.status, activeProject?.id]);

  const handleNavigate = (next: ScreenId) => {
    setScreen(next);
    if (activeProject && next !== 'home' && next !== 'settings' && next !== 'chat') {
      api.updateProject(activeProject.id, { active_stage: next }).catch(() => {});
    }
  };

  const handleCreateProject = async (name: string, description: string) => {
    const proj = await api.createProject(name, description);
    await loadGlobalData();
    await loadProjectData(proj.id);
    setScreen('documents');
  };

  const handleOpenProject = async (proj: Project) => {
    await loadProjectData(proj.id);
    if (proj.status === 'completed') {
      const runList = await api.listRuns(proj.id);
      const doneRun = runList.find((r) => r.status === 'COMPLETED');
      if (doneRun) {
        setChatAdapterKey(`run:${doneRun.id}`);
      }
      setScreen('chat');
      return;
    }
    const stage = (proj.active_stage as ScreenId) || 'documents';
    setScreen(stage === 'home' ? 'documents' : stage);
  };

  const handleDeleteProject = async (id: string) => {
    await api.deleteProject(id);
    if (activeProject?.id === id) {
      setActiveProject(null);
      setDocuments([]);
      setDataset(null);
      setRuns([]);
      setScreen('home');
    }
    await loadGlobalData();
  };

  const completedRun = runs.find((r) => r.status === 'COMPLETED') || null;

  return (
    <AppShell
      activeScreen={screen}
      onNavigate={handleNavigate}
      searchQuery={searchQuery}
      onSearchChange={setSearchQuery}
      onNewProject={() => setNewProjectOpen(true)}
      localOnlyMode={settings?.local_only_mode ?? true}
    >
      <StageBar
        activeScreen={screen}
        project={activeProject}
        readinessChecked={Boolean(readiness)}
        onNavigate={handleNavigate}
      />

      {screen === 'home' && (
        <HomeScreen
          projects={projects}
          models={models}
          diagnostics={diagnostics}
          searchQuery={searchQuery}
          onNewProject={() => setNewProjectOpen(true)}
          onOpenProject={handleOpenProject}
          onDeleteProject={handleDeleteProject}
          onNavigate={handleNavigate}
        />
      )}

      {screen === 'documents' && (
        <DocumentsScreen
          project={activeProject}
          documents={documents}
          onUpload={async (files) => {
            if (!activeProject) return;
            await api.uploadDocuments(activeProject.id, files);
            await loadProjectData(activeProject.id);
            await loadGlobalData();
          }}
          onReprocess={async (docId) => {
            if (!activeProject) return;
            await api.reprocessDocument(docId);
            await loadProjectData(activeProject.id);
          }}
          onDelete={async (docId) => {
            if (!activeProject) return;
            await api.deleteDocument(docId);
            await loadProjectData(activeProject.id);
            await loadGlobalData();
          }}
          onNextStage={() => handleNavigate('dataset')}
          onCreateProject={() => setNewProjectOpen(true)}
        />
      )}

      {screen === 'dataset' && (
        <DatasetScreen
          project={activeProject}
          dataset={dataset}
          onGenerate={async (style: DatasetStyle) => {
            if (!activeProject) return;
            const ds = await api.generateDataset(activeProject.id, style);
            setDataset(ds);
            await loadProjectData(activeProject.id);
          }}
          onPatchRecord={async (
            recordId: string,
            patch: { record_json?: Record<string, unknown>; review_status?: DatasetRecord['review_status'] },
          ) => {
            if (!activeProject) return;
            await api.patchRecord(recordId, patch);
            await loadProjectData(activeProject.id);
          }}
          onApproveDataset={async () => {
            if (!activeProject) return;
            const ds = await api.approveDataset(activeProject.id);
            setDataset(ds);
            await loadProjectData(activeProject.id);
          }}
          onNextStage={() => handleNavigate('models')}
        />
      )}

      {screen === 'models' && (
        <ModelsScreen
          project={activeProject}
          models={models}
          searchQuery={searchQuery}
          onDownloadModel={async (modelId) => {
            await api.downloadModel(modelId);
            setModels(await api.listModels());
          }}
          onSelectModel={async (modelId) => {
            if (!activeProject) return;
            const updated = await api.updateProject(activeProject.id, { selected_model_id: modelId });
            setActiveProject(updated);
          }}
          onNextStage={() => handleNavigate('readiness')}
        />
      )}

      {screen === 'readiness' && (
        <ReadinessScreen
          project={activeProject}
          diagnostics={diagnostics}
          readiness={readiness}
          onRefreshDiagnostics={async () => {
            setDiagnostics(await api.runDiagnostics());
          }}
          onCheckReadiness={async () => {
            if (!activeProject?.selected_model_id) return;
            const res = await api.checkReadiness(activeProject.id, activeProject.selected_model_id);
            setReadiness(res);
          }}
          onStartTraining={async (overrides) => {
            if (!activeProject?.selected_model_id) return;
            const run = await api.startRun({
              project_id: activeProject.id,
              model_id: activeProject.selected_model_id,
              ...overrides,
            });
            setRuns((prev) => [run, ...prev]);
            setScreen('train');
          }}
        />
      )}

      {screen === 'train' && (
        <TrainingScreen
          project={activeProject}
          activeRun={latestRun}
          readiness={readiness}
          onStartTraining={async () => {
            if (!activeProject?.selected_model_id) return;
            const run = await api.startRun({
              project_id: activeProject.id,
              model_id: activeProject.selected_model_id,
            });
            setRuns((prev) => [run, ...prev]);
          }}
          onCancelRun={async (runId) => {
            await api.cancelRun(runId);
          }}
          onNextStage={() => handleNavigate('test')}
        />
      )}

      {screen === 'test' && (
        <TestScreen
          project={activeProject}
          completedRun={completedRun}
          exportsList={exportsList}
          onCreateExport={async (fmt) => {
            if (!completedRun || !activeProject) return;
            await api.createExport(completedRun.id, fmt);
            await loadProjectData(activeProject.id);
          }}
          onRefineRun={async (runId) => {
            if (!activeProject?.selected_model_id) return;
            const run = await api.startRun({
              project_id: activeProject.id,
              model_id: activeProject.selected_model_id,
              epochs: 2,
              learning_rate: 1e-4,
              resume_from_run_id: runId,
            });
            setRuns((prev) => [run, ...prev]);
            setScreen('train');
          }}
        />
      )}

      {screen === 'settings' && (
        <SettingsScreen
          settings={settings}
          models={models}
          diagnostics={diagnostics}
          onUpdateSettings={async (patch) => {
            setSettings(await api.updateSettings(patch));
          }}
        />
      )}

      {screen === 'chat' && <ChatWorkspaceScreen initialAdapterKey={chatAdapterKey} />}

      <NewProjectModal
        open={newProjectOpen}
        onClose={() => setNewProjectOpen(false)}
        onCreate={handleCreateProject}
      />
    </AppShell>
  );
}

export default App;
