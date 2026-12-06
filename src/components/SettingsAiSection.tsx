import { Fragment } from 'react'
import { Copy } from '@phosphor-icons/react';
import { AI_AGENT_DEFINITIONS, getAiAgentAvailability, getAiAgentDefinition, type AiAgentId, type AiAgentsStatus } from '../lib/aiAgents';
import { agentTargetId, configuredModelTargets, resolveAiTarget, type AiModelProvider } from '../lib/aiTargets';
import type { Settings } from '../types';
import { AiProviderSettings } from './AiProviderSettings';
import { AiAgentIcon } from './AiAgentIcon';
import { SectionHeading, SelectControl, SettingsGroup, SettingsRow, SettingsSwitchRow } from './SettingsControls';
import { Button } from './ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from './ui/tabs';
import type { createTranslator } from '../lib/i18n'
type Translate = ReturnType<typeof createTranslator>
interface AiAgentSettingsSectionProps {
 t: Translate
 aiFeaturesEnabled: boolean
 setAiFeaturesEnabled: (enabled: boolean) => void
 aiAgentsStatus: AiAgentsStatus
 defaultAiTarget: string
 setDefaultAiTarget: (target: string) => void
 aiModelProviders: AiModelProvider[]
 setAiModelProviders: (providers: AiModelProvider[]) => void
 onCopyMcpConfig?: () => void
}
function buildDefaultAiTargetOptions(aiAgentsStatus: AiAgentsStatus, providers: AiModelProvider[], t: Translate): Array<{
    value: string;
    label: string;
}> {
    const agentOptions = AI_AGENT_DEFINITIONS.map((definition) => {
        const status = getAiAgentAvailability(aiAgentsStatus, definition.id);
        const suffix = status.status === 'installed'
            ? ` (${t('settings.aiAgents.installed')}${status.version ? ` ${status.version}` : ''})`
            : ` (${t('settings.aiAgents.missing')})`;
        return {
            value: agentTargetId(definition.id),
            label: `${t('settings.aiAgents.agentGroup')}: ${definition.label}${suffix}`,
        };
    });
    const modelOptions = configuredModelTargets(providers).map((target) => ({
        value: target.id,
        label: `${target.provider.kind === 'ollama' || target.provider.kind === 'lm_studio' ? t('settings.aiAgents.localGroup') : t('settings.aiAgents.apiGroup')}: ${target.label}`,
    }));
    return [...agentOptions, ...modelOptions];
}
export function AiAgentSettingsSection(functionOptions: AiAgentSettingsSectionProps) {
    const { t, aiFeaturesEnabled, setAiFeaturesEnabled, aiAgentsStatus, defaultAiTarget, setDefaultAiTarget, aiModelProviders, setAiModelProviders, onCopyMcpConfig } = functionOptions;
    const selectedTarget = resolveAiTarget({
        default_ai_target: defaultAiTarget,
        ai_model_providers: aiModelProviders,
    } as Settings);
    return (<Fragment>
      <SectionHeading title={t('settings.aiAgents.title')}/>

      <SettingsGroup>
        <SettingsSwitchRow label={t('settings.aiFeatures.enable')} description={t('settings.aiFeatures.enableDescription')} checked={aiFeaturesEnabled} onChange={setAiFeaturesEnabled} testId="settings-ai-features-enabled"/>
      </SettingsGroup>

      {aiFeaturesEnabled ? (<Fragment>
          <SettingsGroup>
            <SettingsRow label={t('settings.aiAgents.defaultTarget')} description={renderDefaultAiTargetSummary(selectedTarget, aiAgentsStatus, t)} controlWidth="wide">
              <SelectControl ariaLabel={t('settings.aiAgents.defaultTarget')} value={defaultAiTarget} onValueChange={setDefaultAiTarget} options={buildDefaultAiTargetOptions(aiAgentsStatus, aiModelProviders, t)} testId="settings-default-ai-agent"/>
            </SettingsRow>
          </SettingsGroup>

          <AiTargetManagementTabs t={t} aiAgentsStatus={aiAgentsStatus} aiModelProviders={aiModelProviders} setAiModelProviders={setAiModelProviders} onCopyMcpConfig={onCopyMcpConfig}/>
        </Fragment>) : null}
    </Fragment>);
}
function AiTargetManagementTabs({ t, aiAgentsStatus, aiModelProviders, setAiModelProviders, onCopyMcpConfig }: {
    t: Translate;
    aiAgentsStatus: AiAgentsStatus;
    aiModelProviders: AiModelProvider[];
    setAiModelProviders: (value: AiModelProvider[]) => void;
    onCopyMcpConfig?: () => void;
}) {
    return (<Tabs defaultValue="agents" className="gap-3">
      <TabsList className="grid h-9 w-full grid-cols-3">
        <TabsTrigger value="agents">{t('settings.aiAgents.agentGroup')}</TabsTrigger>
        <TabsTrigger value="local">{t('settings.aiAgents.localGroup')}</TabsTrigger>
        <TabsTrigger value="api">{t('settings.aiAgents.apiGroup')}</TabsTrigger>
      </TabsList>
      <TabsContent value="agents" className="space-y-3">
        <AiAgentsInstalledSection t={t} aiAgentsStatus={aiAgentsStatus}/>
        {onCopyMcpConfig ? <CopyMcpConfigButton t={t} onCopyMcpConfig={onCopyMcpConfig}/> : null}
      </TabsContent>
      <TabsContent value="local">
        <AiProviderSettings t={t} mode="local" providers={aiModelProviders} onChange={setAiModelProviders}/>
      </TabsContent>
      <TabsContent value="api">
        <AiProviderSettings t={t} mode="api" providers={aiModelProviders} onChange={setAiModelProviders}/>
      </TabsContent>
    </Tabs>);
}
function CopyMcpConfigButton({ t, onCopyMcpConfig }: {
    t: Translate;
    onCopyMcpConfig: () => void;
}) {
    return (<Button type="button" variant="outline" size="sm" onClick={onCopyMcpConfig} className="w-fit gap-2" aria-label={t('ai.panel.copyMcpConfig')} data-testid="settings-copy-mcp-config">
      <Copy size={15}/>
      {t('ai.panel.copyMcpConfig')}
    </Button>);
}
function AiAgentsInstalledSection({ t, aiAgentsStatus }: {
    t: Translate;
    aiAgentsStatus: AiAgentsStatus;
}) {
    return (<div className="rounded-md border border-border bg-card p-3">
      <div className="text-sm font-medium text-foreground">{t('settings.aiAgents.installedTitle')}</div>
      <div className="mt-1 text-xs leading-5 text-muted-foreground">{t('settings.aiAgents.installedDescription')}</div>
      <div className="mt-3 grid grid-cols-2 gap-2">
        {AI_AGENT_DEFINITIONS.map((definition) => {
            const status = getAiAgentAvailability(aiAgentsStatus, definition.id);
            const installed = status.status === 'installed';
            return (<div key={definition.id} className="rounded-md border border-border bg-background px-3 py-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <AiAgentIcon agent={definition.id} size={16}/>
                  <div className="truncate text-sm font-medium text-foreground">{definition.label}</div>
                </div>
                <div className={installed ? 'text-xs text-emerald-700' : 'text-xs text-muted-foreground'}>
                  {installed ? t('settings.aiAgents.installed') : t('settings.aiAgents.missing')}
                </div>
              </div>
              <div className="mt-1 truncate text-xs text-muted-foreground">
                {status.version || t('settings.aiAgents.noVersion')}
              </div>
            </div>);
        })}
      </div>
    </div>);
}
function renderDefaultAiAgentSummary(defaultAiAgent: AiAgentId, aiAgentsStatus: AiAgentsStatus, t: Translate): string {
    const definition = getAiAgentDefinition(defaultAiAgent);
    const status = getAiAgentAvailability(aiAgentsStatus, defaultAiAgent);
    if (status.status === 'installed') {
        return t('settings.aiAgents.ready', {
            agent: definition.label,
            version: status.version ? ` ${status.version}` : '',
        });
    }
    return t('settings.aiAgents.notInstalled', { agent: definition.label });
}
function renderDefaultAiTargetSummary(target: ReturnType<typeof resolveAiTarget>, aiAgentsStatus: AiAgentsStatus, t: Translate): string {
    if (target.kind === 'api_model') {
        const storage = target.provider.api_key_storage === 'local_file'
            ? t('settings.aiAgents.apiLocalKey')
            : target.provider.api_key_env_var
                ? t('settings.aiAgents.apiEnv', {
                    env: target.provider.api_key_env_var,
                })
                : t('settings.aiAgents.apiNoKey');
        return t('settings.aiAgents.apiReady', { target: target.label, storage });
    }
    return renderDefaultAiAgentSummary(target.agent, aiAgentsStatus, t);
}