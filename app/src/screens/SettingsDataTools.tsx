import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { IOSSegmented } from '../components/IOSSegmented';
import { IOSSlider } from '../components/IOSSlider';
import { IOSSwitch } from '../components/IOSSwitch';
import { ListRow, ListSection } from '../components/ListSection';
import * as fs from '../llama/fs';
import { listLocalModels, MODELS_DIR } from '../llama/downloader';
import { useApp } from '../store/AppContext';
import {
  BACKUP_DIR,
  createBackup,
  importBackupFile,
  writeBackup,
  type EvorezBackup,
} from '../store/backup';
import { EXPORTS_DIR } from '../store/exportChat';
import { useTheme } from '../theme/ThemeProvider';
import { formatBytes, spacing } from '../theme';
import type { SettingsCategory } from './settingsCategories';

type ToolProps = {
  settingsRoute?: SettingsCategory;
  onOpenCategory?: (category: SettingsCategory) => void;
  onOpenModels?: () => void;
};

function Note({ children }: { children: React.ReactNode }) {
  const theme = useTheme();
  return (
    <Text
      style={[
        styles.note,
        {
          color: theme.inkFaint,
          fontSize: 13 * (theme.textScale ?? 1),
          lineHeight: 18 * (theme.textScale ?? 1),
        },
      ]}
    >
      {children}
    </Text>
  );
}

function SwitchRow({
  title,
  detail,
  value,
  onValueChange,
  last,
}: {
  title: string;
  detail: string;
  value: boolean;
  onValueChange: (next: boolean) => void;
  last?: boolean;
}) {
  return (
    <ListRow title={title} detail={detail} last={last}>
      <IOSSwitch
        value={value}
        onValueChange={onValueChange}
        accessibilityLabel={title}
      />
    </ListRow>
  );
}

/** Privacy controls live here, not inside the backup or storage tools. */
export function PrivacySettings(_props: ToolProps) {
  const theme = useTheme();
  const {
    settings,
    updateSettings,
    cloudProviders,
    memories,
    clearMemoriesAction,
  } = useApp();
  const providerCount = Object.values(cloudProviders).filter(
    provider => provider.apiKey?.trim(),
  ).length;
  const confirmClear = () => {
    Alert.alert(
      'Forget every memory?',
      'This deletes stored personal memories. Chats, documents and backups are not changed.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Forget everything',
          style: 'destructive',
          onPress: clearMemoriesAction,
        },
      ],
    );
  };
  return (
    <ListSection header="Privacy & security" >
      <SwitchRow
        title="Send prompts to a provider"
        detail="Only cloud models can use this. Local models never leave the phone."
        value={settings.allowCloudModels}
        onValueChange={value => void updateSettings({ allowCloudModels: value })}
      />
      <SwitchRow
        title="Allow network tools"
        detail="Off by default. When on, an approved agent may request web pages."
        value={settings.allowNetworkTools}
        onValueChange={value => void updateSettings({ allowNetworkTools: value })}
      />
      <SwitchRow
        title="Personal memory"
        detail="Off by default. Stored memories are never sent while this is off."
        value={settings.memoryEnabled}
        onValueChange={value => void updateSettings({ memoryEnabled: value })}
        last
      />
      <View style={styles.scopeBlock}>
        <Text
          style={[
            styles.scopeLabel,
            {
              color: theme.ink,
              fontSize: 16 * (theme.textScale ?? 1),
              lineHeight: 21 * (theme.textScale ?? 1),
            },
          ]}
        >
          Cloud context
        </Text>
        <IOSSegmented
          value={settings.cloudScope}
          options={[
            { key: 'message-quote', label: 'Quote' },
            { key: 'new-message', label: 'New' },
            { key: 'selected-history', label: 'History' },
            { key: 'full-thread', label: 'Full' },
          ]}
          onChange={value => void updateSettings({ cloudScope: value })}
        />
        <Note>
          Quote sends the message and any explicit quote. New sends only the new
          message. History and Full include progressively more of the thread.
          The send preflight still asks before disclosure.
        </Note>
      </View>
      <ListRow
        title="Provider keys"
        detail="Provider credential fields are excluded from backups. Private chats, memories and documents are encrypted separately."
        value={providerCount ? `${providerCount} configured` : 'None configured'}
      />
      <ListRow
        title="Backup encryption"
        value="Required"
        detail="Chats, agents, memories, documents and settings are encrypted with Android Keystore AES-GCM before the file is written."
      />
      {memories.length > 0 ? (
        <ListRow
          title="Forget everything"
          detail="Delete all stored personal memories; chats and documents stay intact."
          destructive
          last
          onPress={confirmClear}
        />
      ) : null}
    </ListSection>
  );
}

/** The same persisted limits used by the model download queue. */
export function DownloadSettings(_props: ToolProps) {
  const theme = useTheme();
  const { settings, updateSettings } = useApp();
  return (
    <ListSection header="Download settings">
      <IOSSlider
        label="Maximum download speed"
        value={settings.downloadSpeedLimitBps}
        min={0}
        max={100 * 1024 * 1024}
        step={1024 * 1024}
        format={value =>
          value === 0
            ? 'Unlimited'
            : `${Math.round(value / (1024 * 1024))} MB/s`
        }
        onChange={value =>
          void updateSettings({
            downloadSpeedLimitBps: Math.round(value),
          })
        }
      />
      <View style={styles.scopeBlock}>
        <Text
          style={[
            styles.scopeLabel,
            {
              color: theme.ink,
              fontSize: 16 * (theme.textScale ?? 1),
              lineHeight: 21 * (theme.textScale ?? 1),
            },
          ]}
        >
          Mobile-data policy
        </Text>
        <IOSSegmented
          value={settings.downloadNetworkPolicy}
          options={[
            { key: 'any', label: 'Any' },
            { key: 'ask-mobile', label: 'Ask' },
            { key: 'wifi-only', label: 'Wi-Fi' },
          ]}
          onChange={value =>
            void updateSettings({ downloadNetworkPolicy: value })
          }
        />
        <Note>
          Wi-Fi only fails closed when connectivity cannot be confirmed. Mobile
          data always asks before a transfer.
        </Note>
      </View>
      <ListRow
        title="Model files"
        detail="Downloads use the app’s private documents directory and can be managed from Models."
        last
      />
    </ListSection>
  );
}

/** Export and restore are separate steps: import creates a review draft. */
export function BackupSettings(_props: ToolProps) {
  const theme = useTheme();
  const {
    settings,
    conversations,
    projects,
    agents,
    memories,
    documents,
    restoreBackupAction,
  } = useApp();
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState<EvorezBackup | null>(null);

  const exportNow = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const path = await writeBackup(
        createBackup({
          settings,
          conversations,
          projects,
          agents,
          memories,
          documents,
        }),
      );
      Alert.alert(
        'Encrypted backup saved',
        `Saved on this device at ${path}. Chats, memories, documents and settings are encrypted. Provider credential fields and local model files are not included.`,
      );
    } catch (error) {
      Alert.alert('Backup failed', (error as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const chooseRestore = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const result = await importBackupFile();
      if (!result.ok) {
        Alert.alert('Import not enabled', result.error);
        return;
      }
      setDraft(result.backup);
    } catch (error) {
      Alert.alert('Import failed', (error as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const restore = async (backup: EvorezBackup) => {
    setBusy(true);
    try {
      await restoreBackupAction(backup);
      setDraft(null);
      Alert.alert(
        'Backup restored',
        'Local chats, agents, memories, documents and settings were restored. Provider keys were kept.',
      );
    } catch (error) {
      Alert.alert('Restore failed', (error as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const confirmRestore = () => {
    if (!draft || busy) return;
    Alert.alert(
      'Replace local data?',
      `Restore ${draft.conversations.length} chats, ${draft.agents.length} agents, ${draft.memories.length} memories and ${draft.documents.length} documents? Current local data in those stores will be replaced. Provider keys and model files are kept.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Restore',
          style: 'destructive',
          onPress: () => void restore(draft),
        },
      ],
    );
  };

  return (
    <ListSection header="Backup & restore">
      <ListRow
        title={busy ? 'Working…' : 'Export a backup'}
        detail="Encrypt local chats, agents, memories, documents and allowlisted settings with Android Keystore before saving them on this device."
        icon="download"
        onPress={() => void exportNow()}
      />
      <ListRow
        title="Import an encrypted backup"
        detail="The encrypted file is decrypted and validated first. Nothing is replaced until you review and confirm. Plaintext backups are rejected."
        icon="refresh"
        onPress={() => void chooseRestore()}
        last={!draft}
      />
      {draft ? (
        <View style={styles.review}>
          <Text
            style={[
              styles.reviewTitle,
              {
                color: theme.ink,
                fontSize: 17 * (theme.textScale ?? 1),
                lineHeight: 22 * (theme.textScale ?? 1),
              },
            ]}
          >
            Review restore
          </Text>
          <Note>
            {draft.conversations.length} chats · {draft.projects.length} projects ·{' '}
            {draft.agents.length} agents · {draft.memories.length} memories ·{' '}
            {draft.documents.length} documents. Created{' '}
            {new Date(draft.createdAt).toLocaleString()}. Provider credential
            fields and local model binaries are not in this file. The complete
            payload, including private text, is encrypted.
          </Note>
          <ListRow
            title="Restore this backup"
            detail="You will be asked to confirm before any store is replaced."
            destructive
            last
            onPress={confirmRestore}
          />
        </View>
      ) : null}
      <Note>
        Backups are encrypted app-private files protected by this device’s
        Android Keystore. Keep a separate copy if you want another backup.
        Decryption is bound to the device and Keystore that created the file;
        another device cannot restore it without that original Keystore.
        Local GGUF files must be downloaded or imported again.
      </Note>
    </ListSection>
  );
}

async function directorySize(path: string): Promise<number> {
  try {
    const entries = await fs.readDir(path);
    return entries
      .filter(entry => entry.isFile())
      .reduce((total, entry) => total + (Number(entry.size) || 0), 0);
  } catch {
    return 0;
  }
}

async function removeExportFiles(): Promise<void> {
  const entries = await fs.readDir(EXPORTS_DIR);
  for (const entry of entries) {
    if (entry.isFile()) await fs.unlink(entry.path);
  }
}

/** A read-only overview plus narrowly scoped export cleanup. */
export function StorageSettings({ onOpenModels }: ToolProps) {
  const { conversations, documents, memories, customModels } = useApp();
  const mounted = useRef(true);
  const [usage, setUsage] = useState({
    models: 0,
    exports: 0,
    backups: 0,
    free: undefined as number | undefined,
    modelCount: 0,
  });
  const refresh = useCallback(async () => {
    const [models, exports, backups, modelFiles, free] = await Promise.all([
      directorySize(MODELS_DIR),
      directorySize(EXPORTS_DIR),
      directorySize(BACKUP_DIR),
      listLocalModels().catch(() => []),
      fs.freeDiskBytes().catch(() => undefined),
    ]);
    if (mounted.current) {
      setUsage({
        models,
        exports,
        backups,
        free,
        modelCount: modelFiles.length,
      });
    }
  }, []);
  useEffect(() => {
    mounted.current = true;
    void refresh();
    return () => {
      mounted.current = false;
    };
  }, [refresh]);

  const confirmDeleteExports = () => {
    Alert.alert(
      'Delete exported files?',
      'This removes exported chat transcripts and agent definitions from app storage. Models, backups, chats and documents are not deleted.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete exports',
          style: 'destructive',
          onPress: () => {
            void removeExportFiles()
              .then(refresh)
              .catch(error =>
                Alert.alert('Delete failed', (error as Error).message),
              );
          },
        },
      ],
    );
  };

  return (
    <ListSection header="Storage">
      <ListRow
        title="Downloaded models"
        detail={`${customModels.length} imported or discovered definitions`}
        value={`${usage.modelCount} files · ${formatBytes(usage.models)}`}
        onPress={onOpenModels}
      />
      <ListRow
        title="Local data"
        value={`${conversations.length} chats · ${documents.length} documents · ${memories.length} memories`}
      />
      <ListRow
        title="Exported files"
        value={formatBytes(usage.exports)}
        detail="Chat transcripts and agent definitions saved from the drawer or Agents."
      />
      <ListRow
        title="Backups"
        value={formatBytes(usage.backups)}
        detail="Backup files are kept separate from ordinary exports."
      />
      <ListRow title="Free space" value={formatBytes(usage.free)} last />
      <ListRow
        title="Delete exported files"
        detail="Only files in the app’s exports folder are removed."
        destructive
        onPress={confirmDeleteExports}
        last
      />
      <Note>
        Model deletion remains in Models so each file and its resume state can
        be handled explicitly. No storage control deletes a backup silently.
      </Note>
    </ListSection>
  );
}

/** Advanced is a small destination for diagnostics and runtime shortcuts. */
export function AdvancedSettings({ onOpenCategory }: ToolProps) {
  const open = (category: SettingsCategory) => () => onOpenCategory?.(category);
  return (
    <ListSection header="Advanced">
      <ListRow
        title="Notifications"
        detail="Notification preferences are managed by your device."
        icon="bell"
        onPress={() =>
          Alert.alert(
            'Notifications',
            'Notification preferences are managed by your device.',
          )
        }
      />
      <ListRow
        title="Runtime & generation"
        detail="Performance profiles, context, CPU threads and generation controls."
        icon="cpu"
        onPress={onOpenCategory ? open('performance') : undefined}
      />
      <ListRow
        title="Download network"
        detail="Speed limit and mobile-data policy."
        icon="download"
        onPress={onOpenCategory ? open('downloads') : undefined}
      />
      <ListRow
        title="Privacy & security"
        detail="Cloud disclosure, network tools and personal memory."
        icon="shield"
        onPress={onOpenCategory ? open('privacy') : undefined}
        last
      />
    </ListSection>
  );
}

const styles = StyleSheet.create({
  note: {
    fontSize: 13,
    lineHeight: 18,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  scopeBlock: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
  },
  scopeLabel: {
    fontSize: 16,
    lineHeight: 21,
    marginBottom: spacing.sm,
  },
  review: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: spacing.sm,
  },
  reviewTitle: {
    fontSize: 17,
    lineHeight: 22,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
  },
});
