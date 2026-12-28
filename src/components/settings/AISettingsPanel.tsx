"use client";

import React, { useState } from "react";
import { SideSheet, SwitchRow, Word, sheetStyles } from "@/components/paper/SideSheet";
import { useAIStore } from "@/store/aiStore";
import { useGlassToast } from "@/components/shared/GlassToast";
import { AIEndpointList } from "./ai/AIEndpointList";
import { AIDetailTabs } from "./ai/AIDetailTabs";
import { AIProviderPicker } from "./ai/AIProviderPicker";
import { AITransfer } from "./ai/AITransfer";
import type { ProviderPreset } from "./ai/types";

interface AISettingsPanelProps {
  isOpen: boolean;
  onClose: () => void;
}

export const AISettingsPanel: React.FC<AISettingsPanelProps> = ({ isOpen, onClose }) => {
  const configs = useAIStore((state) => state.configs);
  const activeConfigId = useAIStore((state) => state.activeConfigId);
  const addConfig = useAIStore((state) => state.addConfig);
  const removeConfig = useAIStore((state) => state.removeConfig);
  const updateConfig = useAIStore((state) => state.updateConfig);
  const duplicateConfig = useAIStore((state) => state.duplicateConfig);
  const setActiveConfig = useAIStore((state) => state.setActiveConfig);
  const importConfigs = useAIStore((state) => state.importConfigs);
  const resetToDefaultConfigs = useAIStore((state) => state.resetToDefaultConfigs);
  const testConfig = useAIStore((state) => state.testConfig);
  const fetchModels = useAIStore((state) => state.fetchModels);
  const isEnabled = useAIStore((state) => state.isEnabled);
  const setEnabled = useAIStore((state) => state.setEnabled);

  const { showToast } = useGlassToast();

  const [view, setView] = useState<"list" | "add" | "transfer">("list");
  // undefined：还没点过，先展开正在用的那一家；null：点开又收起了
  const [openedId, setOpenedId] = useState<string | null | undefined>(undefined);
  const [isResetting, setIsResetting] = useState(false);
  const [availableModels, setAvailableModels] = useState<string[]>([]);
  const [isFetchingModels, setIsFetchingModels] = useState(false);

  const selectedConfig = configs.find(
    (config) => config.id === (openedId === undefined ? activeConfigId : openedId)
  );

  const open = (id: string | null | undefined) => {
    setOpenedId(id);
    setAvailableModels([]);
  };

  const handleSelectProvider = (preset: ProviderPreset) => {
    const newId = addConfig({
      name: preset.name,
      providerId: preset.id,
      baseUrl: preset.baseUrl,
      apiKey: "",
      model: preset.defaultModel,
      temperature: 0.7,
      topP: 1.0,
      maxTokens: 2048,
      timeout: 30000,
      stream: true,
    });
    open(newId);
    setView("list");
    showToast(`已添加 ${preset.name}，填上密钥就能用`, "success");
  };

  const handleTest = async (id: string) => {
    const isOk = await testConfig(id);
    showToast(isOk ? "连得上" : "连不上，检查一下接口地址和密钥", isOk ? "success" : "error");
  };

  const handleFetchModels = async (id: string) => {
    setIsFetchingModels(true);
    const models = await fetchModels(id);
    setAvailableModels(models);
    setIsFetchingModels(false);

    if (models.length > 0) {
      showToast(`拿到 ${models.length} 个模型`, "info");
      const target = configs.find((c) => c.id === id);
      if (target && (!target.model || target.model === "deepseek-v4-flash")) {
        updateConfig(id, { model: models[0] });
      }
    } else {
      showToast("没拿到模型。检查一下密钥，或直接填模型名字", "warning");
    }
    return models;
  };

  const handleDuplicate = (id: string) => {
    const newId = duplicateConfig(id);
    if (newId) {
      open(newId);
      showToast("已复制一份", "success");
    }
  };

  const handleDelete = (id: string) => {
    removeConfig(id);
    open(null);
    showToast("已删除", "info");
  };

  const handleActivate = (id: string) => {
    setActiveConfig(id);
    showToast("已换成这一家", "success");
  };

  if (view !== "list") {
    return (
      <SideSheet
        isOpen={isOpen}
        onClose={() => setView("list")}
        title={view === "add" ? "添加服务" : "导入导出"}
        width={640}
      >
        {view === "add" ? (
          <AIProviderPicker onPick={handleSelectProvider} />
        ) : (
          <AITransfer
            configs={configs}
            onImport={(imported, mode) => {
              importConfigs(imported, mode);
              setView("list");
              showToast(`导入了 ${imported.length} 家`, "success");
            }}
          />
        )}
      </SideSheet>
    );
  }

  return (
    <SideSheet
      isOpen={isOpen}
      onClose={onClose}
      title="AI 设置"
      width={640}
      actions={
        <>
          <Word onClick={() => setView("transfer")}>导入导出</Word>
          <Word onClick={() => setIsResetting(true)}>换回自带的</Word>
        </>
      }
      footer={
        <>
          <span className="text-soft">共 {configs.length} 家</span>
          <button type="button" className={sheetStyles.solid} onClick={() => setView("add")}>
            添加一家
          </button>
        </>
      }
    >
      {isResetting && (
        <div className={`${sheetStyles.notice} mt-4`}>
          <p>会换回自带的几家。你填过的名字、地址和密钥都会被替换，找不回来。</p>
          <div className={`${sheetStyles.acts} mt-2`}>
            <Word onClick={() => setIsResetting(false)}>不换了</Word>
            <Word
              className="text-danger"
              onClick={() => {
                resetToDefaultConfigs();
                open(undefined);
                setIsResetting(false);
                showToast("已换回自带的几家", "success");
              }}
            >
              换回自带的
            </Word>
          </div>
        </div>
      )}
      <div className={`${sheetStyles.body} mt-4`}>
        <SwitchRow
          label="使用 AI"
          note="关掉后，找歌、歌词笔记和情感分析都不会去问 AI"
          checked={isEnabled}
          onChange={setEnabled}
        />
        <AIEndpointList
          configs={configs}
          activeConfigId={activeConfigId}
          selectedConfigId={selectedConfig?.id ?? null}
          onSelect={open}
          onActivate={handleActivate}
          onTest={(id) => void handleTest(id)}
        >
          {selectedConfig && (
            <AIDetailTabs
              key={selectedConfig.id}
              config={selectedConfig}
              onUpdate={(updates) => updateConfig(selectedConfig.id, updates)}
              onTest={() => void handleTest(selectedConfig.id)}
              onDuplicate={() => handleDuplicate(selectedConfig.id)}
              onDelete={configs.length > 1 ? () => handleDelete(selectedConfig.id) : undefined}
              onFetchModels={() => handleFetchModels(selectedConfig.id)}
              availableModels={availableModels}
              isFetchingModels={isFetchingModels}
              isActive={activeConfigId === selectedConfig.id}
              onActivate={() => handleActivate(selectedConfig.id)}
            />
          )}
        </AIEndpointList>
      </div>
    </SideSheet>
  );
};

export default AISettingsPanel;
