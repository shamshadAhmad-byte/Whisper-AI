import React from 'react';
import { Download, Trash2, CheckCircle2, Cpu, HardDrive, Loader2 } from 'lucide-react';

export default function ModelManager({
  whisperStatus,
  selectedModelId,
  progressState,
  onSelectModel,
  onDownloadBinary,
  onDownloadModel,
  onDeleteModel
}) {
  const resources = whisperStatus?.resources;
  const models = whisperStatus?.models || [];
  const binaryInstalled = Boolean(whisperStatus?.binaryInstalled);
  const binaryDownloading =
    Boolean(whisperStatus?.binaryDownloading) ||
    (progressState?.target === 'binary' && progressState?.stage !== 'complete' && progressState?.stage !== 'error');

  return (
    <div className="card">
      <h3 className="card-title">
        <Cpu size={16} />
        Local AI Engine (whisper.cpp)
      </h3>
      <p className="card-desc">
        Runs completely offline on your Windows PC. Recordings never leave your machine in Local
        mode.
      </p>

      {resources && (
        <div
          style={{
            display: 'flex',
            gap: '8px',
            flexWrap: 'wrap',
            marginBottom: '14px'
          }}
        >
          <span className="pill">RAM: {resources.totalRamGb} GB</span>
          <span className="pill">CPU Cores: {resources.cpuCores}</span>
          <span className="pill indigo">
            Recommended Model: {resources.recommendedModel.toUpperCase()}
          </span>
        </div>
      )}

      <div
        className="model-row"
        style={{ marginTop: 0, marginBottom: '14px', borderColor: binaryInstalled ? 'rgba(34,197,94,0.35)' : 'rgba(245,158,11,0.45)' }}
      >
        <div style={{ flex: 1 }}>
          <div style={{ fontSize: '13.5px', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '8px' }}>
            whisper.cpp Windows Runtime
            {binaryInstalled ? (
              <span className="pill green">Installed</span>
            ) : (
              <span className="pill amber">Not Installed</span>
            )}
          </div>
          <div className="setting-help">
            {binaryInstalled
              ? `Executable ready: ${whisperStatus.binaryPath}`
              : 'Downloads official prebuilt whisper.cpp Windows x64 binaries to app data.'}
          </div>
          {progressState?.target === 'binary' && progressState.stage !== 'complete' && (
            <div className="progress-track">
              <div
                className="progress-fill"
                style={{ width: `${progressState.percent ?? 15}%` }}
              />
            </div>
          )}
          {progressState?.target === 'binary' && progressState.stage === 'error' && (
            <div style={{ color: '#fca5a5', fontSize: '12px', marginTop: '6px' }}>
              {progressState.error}
            </div>
          )}
        </div>

        <button
          type="button"
          className={`btn ${binaryInstalled ? '' : 'primary'}`}
          onClick={onDownloadBinary}
          disabled={binaryDownloading}
        >
          {binaryDownloading ? (
            <>
              <Loader2 size={14} className="spin" />
              {progressState?.stage === 'extracting'
                ? 'Extracting...'
                : `${progressState?.percent ?? 0}%`}
            </>
          ) : (
            <>
              <Download size={14} />
              {binaryInstalled ? 'Reinstall Engine' : 'Install Engine'}
            </>
          )}
        </button>
      </div>

      <div style={{ fontSize: '13px', fontWeight: 600, marginBottom: '6px', display: 'flex', alignItems: 'center', gap: '6px' }}>
        <HardDrive size={14} />
        Whisper Models ({whisperStatus?.modelsDir})
      </div>

      {models.map((model) => {
        const isSelected = selectedModelId === model.id;
        const isRecommended = resources?.recommendedModel === model.id;
        const modelProgress =
          progressState?.target === 'model' && progressState?.modelId === model.id
            ? progressState
            : null;
        const isDownloading =
          model.downloading ||
          (modelProgress && modelProgress.stage !== 'complete' && modelProgress.stage !== 'error');

        return (
          <div key={model.id} className={`model-row ${isSelected ? 'selected' : ''}`}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <span style={{ fontSize: '13.5px', fontWeight: 600 }}>{model.name}</span>
                <span className="pill">{model.sizeLabel}</span>
                {isRecommended && <span className="pill indigo">Recommended</span>}
                {model.downloaded && <span className="pill green">Downloaded</span>}
                {isSelected && <span className="pill indigo">Active</span>}
              </div>
              <div className="setting-help">{model.description}</div>

              {isDownloading && (
                <div className="progress-track">
                  <div
                    className="progress-fill"
                    style={{ width: `${modelProgress?.percent ?? 10}%` }}
                  />
                </div>
              )}

              {modelProgress?.stage === 'error' && (
                <div style={{ color: '#fca5a5', fontSize: '12px', marginTop: '6px' }}>
                  {modelProgress.error}
                </div>
              )}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
              {model.downloaded ? (
                <>
                  <button
                    type="button"
                    className={`btn sm ${isSelected ? 'primary' : ''}`}
                    onClick={() => onSelectModel(model.id)}
                  >
                    <CheckCircle2 size={13} />
                    {isSelected ? 'Selected' : 'Use Model'}
                  </button>
                  <button
                    type="button"
                    className="btn sm danger"
                    onClick={() => onDeleteModel(model.id)}
                    title="Delete model file"
                  >
                    <Trash2 size={13} />
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  className="btn sm primary"
                  onClick={() => onDownloadModel(model.id)}
                  disabled={isDownloading}
                >
                  {isDownloading ? (
                    <>
                      <Loader2 size={13} className="spin" />
                      {modelProgress?.percent != null ? `${modelProgress.percent}%` : 'Downloading'}
                    </>
                  ) : (
                    <>
                      <Download size={13} />
                      Download
                    </>
                  )}
                </button>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
