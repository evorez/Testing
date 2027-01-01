import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useApp } from '../store/AppContext';
import { useTheme } from '../theme/ThemeProvider';
import { radius, spacing } from '../theme';
import { ListRow, ListSection } from '../components/ListSection';
import { EvorezHeader } from '../components/EvorezHeader';
import { EvorezRow, EvorezSection } from '../components/EvorezUI';
import { CLOUD_PROVIDERS, type CloudProvider } from '../llama/cloud/providers';
import {
  listModels,
  testProvider,
  type CloudModel,
} from '../llama/cloud/client';

/**
 * The cloud models screen.
 *
 * A key is put in here, a model is chosen from what the provider
 * offers, and from then on that model appears in the ordinary model
 * picker next to the ones on the device. There is nothing else to
 * learn: a cloud model behaves like any other model once it is picked.
 *
 * The key never leaves this phone except to the provider it belongs to.
 */

export function CloudScreen({
  onBack,
  initialProviderId,
  providerId,
  onProviderChange,
  backLabel = 'Back to Settings',
}: {
  /** Returns to the screen that pushed this one. */
  onBack: () => void;
  /** Open one existing provider entry directly from a connector shortcut. */
  initialProviderId?: string;
  /** Controlled provider detail, used by the app's navigation stack. */
  providerId?: string | null;
  /** Open or close provider detail without losing the provider list step. */
  onProviderChange?: (providerId: string | null) => void;
  /** Label for the provider-list Back action. */
  backLabel?: string;
}) {
  const theme = useTheme();
  const { cloudProviders, setCloudProvider } = useApp();
  const [internalProviderId, setInternalProviderId] = useState<
    string | null
  >(initialProviderId ?? null);
  const controlled = onProviderChange !== undefined;
  const openProviderId = controlled
    ? providerId ?? null
    : internalProviderId;
  const openProvider =
    CLOUD_PROVIDERS.find(provider => provider.id === openProviderId) ?? null;
  const showProvider = (provider: CloudProvider | null) => {
    if (controlled) onProviderChange?.(provider?.id ?? null);
    else setInternalProviderId(provider?.id ?? null);
  };

  if (openProvider) {
    return (
      <ProviderDetail
        // The key forces a fresh screen for each provider. Without it
        // React would keep the state of the one that was open before,
        // and one provider's key would appear under another's name.
        key={openProvider.id}
        provider={openProvider}
        onBack={() => showProvider(null)}
        onSave={(patch) => setCloudProvider(openProvider.id, patch)}
        onRemove={() => setCloudProvider(openProvider.id, null)}
        saved={cloudProviders[openProvider.id]}
      />
    );
  }

  const providerMarks: Record<string, string> = {
    openai: 'OA',
    anthropic: 'A',
    xai: 'x',
    mistral: 'M',
    deepseek: 'D',
    perplexity: 'P',
    minimax: 'MM',
    openrouter: 'OR',
    freemodel: 'FM',
    groq: 'G',
    gemini: 'G',
    huggingface: 'HF',
    nvidia: 'N',
    cloudflare: 'CF',
    cerebras: 'C',
  };

  const providerOrder = [
    'openai',
    'anthropic',
    'xai',
    'mistral',
    'deepseek',
    'perplexity',
    'minimax',
    'openrouter',
    'freemodel',
    'groq',
    'gemini',
    'huggingface',
    'nvidia',
    'cloudflare',
    'cerebras',
  ];
  const ordered = [...CLOUD_PROVIDERS].sort(
    (a, b) =>
      (providerOrder.indexOf(a.id) < 0 ? 999 : providerOrder.indexOf(a.id)) -
      (providerOrder.indexOf(b.id) < 0 ? 999 : providerOrder.indexOf(b.id)),
  );
  const connected = ordered.filter(provider => {
    const saved = cloudProviders[provider.id];
    return (
      provider.id !== 'custom' &&
      !!(saved?.apiKey?.trim() || saved?.apiKeyEncrypted || saved?.apiKeyError)
    );
  });
  const available = ordered.filter(provider => {
    const saved = cloudProviders[provider.id];
    return (
      provider.id !== 'custom' &&
      !saved?.apiKey?.trim() &&
      !saved?.apiKeyEncrypted &&
      !saved?.apiKeyError
    );
  });
  const custom = CLOUD_PROVIDERS.find(provider => provider.id === 'custom')!;
  const customSaved = !!(
    cloudProviders.custom?.apiKey?.trim() ||
    cloudProviders.custom?.apiKeyEncrypted ||
    cloudProviders.custom?.apiKeyError
  );

  return (
    <SafeAreaView
      style={[styles.safe, { backgroundColor: theme.canvas }]}
      edges={['top']}
    >
      <EvorezHeader
        title="API providers"
        onBack={onBack}
        backLabel={backLabel}
      />
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <EvorezSection title="Connected providers">
          {connected.length ? (
            connected.map((provider, index) => {
              const saved = cloudProviders[provider.id];
              return (
                <EvorezRow
                  key={provider.id}
                  title={provider.name}
                  detail={
                    saved?.apiKeyError
                      ? 'Key needs attention — re-enter the API key'
                      : saved.model
                        ? 'Connected'
                        : 'Needs attention'
                  }
                  iconLabel={providerMarks[provider.id]}
                  onPress={() => showProvider(provider)}
                  last={index === connected.length - 1}
                />
              );
            })
          ) : (
            <EvorezRow
              title="No providers connected"
              detail="Choose a provider below to add an API key."
              last
            />
          )}
        </EvorezSection>

        <EvorezSection title="Available providers">
          {available.map((provider, index) => (
            <EvorezRow
              key={provider.id}
              title={provider.name}
              iconLabel={providerMarks[provider.id]}
              onPress={() => showProvider(provider)}
              last={index === available.length - 1}
            />
          ))}
        </EvorezSection>

        <EvorezSection>
          <EvorezRow
            title="Custom endpoint"
            detail="Connect an OpenAI-compatible server."
            value={customSaved ? 'Connected' : undefined}
            icon="sliders"
            onPress={() => showProvider(custom)}
            last
          />
        </EvorezSection>
      </ScrollView>
    </SafeAreaView>
  );
}

/**
 * One provider's settings.
 *
 * The key, the base URL and the model. The base URL is editable because
 * these services move their endpoints around and some are only
 * reachable through a proxy.
 */
function ProviderDetail({
  provider,
  saved,
  onBack,
  onSave,
  onRemove,
}: {
  provider: CloudProvider;
  saved?: {
    apiKey?: string;
    apiKeyEncrypted?: string;
    apiKeyError?: boolean;
    baseUrl?: string;
    model?: string;
  };
  onBack: () => void;
  onSave: (patch: {
    apiKey?: string;
    baseUrl?: string;
    model?: string;
  }) => void | Promise<void>;
  onRemove: () => void;
}) {
  const theme = useTheme();

  const [apiKey, setApiKey] = useState(saved?.apiKey ?? '');
  const [baseUrl, setBaseUrl] = useState(saved?.baseUrl ?? provider.baseUrl);
  const [model, setModel] = useState(saved?.model ?? '');
  const [models, setModels] = useState<CloudModel[]>([]);
  const [manualModel, setManualModel] = useState('');
  const [status, setStatus] = useState<string | null>(null);
  const [ok, setOk] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);

  const effectiveBase = baseUrl.trim() || provider.baseUrl;

  const runTest = useCallback(async () => {
    setBusy(true);
    setStatus(null);
    setOk(null);

    const result = await testProvider(provider.id, apiKey.trim(), effectiveBase);
    setOk(result.ok);
    setStatus(result.message);

    if (result.ok) {
      try {
        const listed = await listModels(
          provider.id,
          apiKey.trim(),
          effectiveBase,
        );
        setModels(listed);
      } catch {
        setModels([]);
      }
    }

    setBusy(false);
  }, [apiKey, effectiveBase, provider.id]);

  const save = useCallback(async () => {
    try {
      await onSave({
        apiKey: apiKey.trim(),
        baseUrl: effectiveBase,
        model: (manualModel || model).trim(),
      });
      onBack();
    } catch {
      // Keep the edited form open so a failed save does not look successful.
      setOk(false);
      setStatus('Could not save this provider. Try again.');
    }
  }, [apiKey, effectiveBase, manualModel, model, onBack, onSave]);

  return (
    <SafeAreaView
      style={[styles.safe, { backgroundColor: theme.canvas }]}
      edges={['top']}
    >
      <EvorezHeader
        title={provider.name}
        onBack={onBack}
        backLabel="Back to API providers"
      />
      <View style={styles.detailSave}>
        <Pressable
          onPress={save}
          accessibilityRole="button"
          accessibilityLabel="Save provider"
          style={styles.saveButton}
        >
          <Text style={[styles.saveText, { color: theme.ink }]}>Save</Text>
        </Pressable>
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <ListSection header="API key">
          {saved?.apiKeyError ? (
            <ListRow
              title="Saved key needs attention"
              detail="The saved key could not be decrypted. Re-enter it below; no plaintext fallback was used."
              destructive
            />
          ) : null}
          <View style={styles.field}>
            <TextInput
              style={[
                styles.input,
                {
                  backgroundColor: theme.surface,
                  borderColor: theme.border,
                  color: theme.ink,
                },
              ]}
              value={apiKey}
              onChangeText={setApiKey}
              placeholder={provider.keyHint}
              placeholderTextColor={theme.inkFaint}
              autoCapitalize="none"
              autoCorrect={false}
              secureTextEntry
              accessibilityLabel={`${provider.name} API key`}
            />
          </View>

          {provider.signupUrl ? (
            <ListRow
              title="Get a key"
              detail={provider.signupUrl.replace(/^https?:\/\//, '')}
              onPress={() => {
                // The app has no browser, so the address is shown for the
                // person to open on their own.
                setStatus(`Open ${provider.signupUrl} to make a key.`);
                setOk(null);
              }}
            />
          ) : null}
        </ListSection>

        <ListSection header="Base URL">
          <View style={styles.field}>
            <TextInput
              style={[
                styles.input,
                {
                  backgroundColor: theme.surface,
                  borderColor: theme.border,
                  color: theme.ink,
                },
              ]}
              value={baseUrl}
              onChangeText={setBaseUrl}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="url"
              accessibilityLabel="Base URL"
            />
          </View>
        </ListSection>

        <ListSection header="Connection">
          <ListRow
            title={busy ? 'Testing…' : 'Test connection'}
            detail={
              status ??
              'Checks the key against the provider without sending a message.'
            }
            onPress={busy ? undefined : runTest}
            accessory={
              busy ? (
                <ActivityIndicator color={theme.inkFaint} />
              ) : ok === null ? null : (
                <Text
                  style={{
                    color: ok ? theme.success : theme.danger,
                    fontSize: 15,
                    fontWeight: '600',
                  }}
                >
                  {ok ? '✓' : '✕'}
                </Text>
              )
            }
          />
        </ListSection>

        {models.length > 0 ? (
          <ListSection header="Models">
            {models.map((m, index) => {
              const active = (manualModel || model) === m.id;
              return (
                <ListRow
                  key={m.id}
                  title={m.id}
                  detail={
                    m.id.includes(':free') || m.id.startsWith('free')
                      ? 'Free tier'
                      : m.contextLength
                        ? `${Math.round(m.contextLength / 1000)}k context`
                        : undefined
                  }
                  accessory={
                    active ? (
                      <Text
                        style={{ color: theme.accent, fontSize: 16, fontWeight: '700' }}
                      >
                        ✓
                      </Text>
                    ) : null
                  }
                  onPress={() => {
                    setManualModel(m.id);
                    setModel(m.id);
                  }}
                  last={index === models.length - 1}
                />
              );
            })}
          </ListSection>
        ) : null}

        <ListSection header="Model">
          <View style={styles.field}>
            <TextInput
              style={[
                styles.input,
                {
                  backgroundColor: theme.surface,
                  borderColor: theme.border,
                  color: theme.ink,
                },
              ]}
              value={manualModel || model}
              onChangeText={setManualModel}
              placeholder="model id"
              placeholderTextColor={theme.inkFaint}
              autoCapitalize="none"
              autoCorrect={false}
              accessibilityLabel="Model id"
            />
          </View>
        </ListSection>

        {saved?.apiKey ? (
          <ListSection>
            <ListRow
              title="Remove this provider"
              destructive
              onPress={() => {
                onRemove();
                onBack();
              }}
            />
          </ListSection>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  content: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xxxl },
  detailSave: { paddingHorizontal: spacing.lg, paddingBottom: spacing.sm, alignItems: 'flex-end' },
  saveButton: { paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  saveText: { fontSize: 16, fontWeight: '600' },
  field: { padding: spacing.md },
  input: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    fontSize: 16,
    minHeight: 46,
  },
  prose: {
    fontSize: 15,
    lineHeight: 21,
    padding: spacing.md,
  },
});
