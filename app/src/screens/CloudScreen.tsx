import React, { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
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
import { LargeTitle, NavBar } from '../components/NavBar';
import { ListRow, ListSection } from '../components/ListSection';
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
}: {
  /** Returns to the screen that pushed this one. */
  onBack: () => void;
}) {
  const theme = useTheme();
  const { cloudProviders, setCloudProvider } = useApp();
  const [openProvider, setOpenProvider] = useState<CloudProvider | null>(null);

  const configured = useMemo(
    () =>
      Object.entries(cloudProviders).filter(([, v]) => v.apiKey?.trim()).length,
    [cloudProviders],
  );

  if (openProvider) {
    return (
      <ProviderDetail
        // The key forces a fresh screen for each provider. Without it
        // React would keep the state of the one that was open before,
        // and one provider's key would appear under another's name.
        key={openProvider.id}
        provider={openProvider}
        onBack={() => setOpenProvider(null)}
        onSave={(patch) => setCloudProvider(openProvider.id, patch)}
        onRemove={() => setCloudProvider(openProvider.id, null)}
        saved={cloudProviders[openProvider.id]}
      />
    );
  }

  return (
    <SafeAreaView
      style={[styles.safe, { backgroundColor: theme.canvas }]}
      edges={['top']}
    >
      <NavBar
        title="Cloud Models"
        back={{ label: 'Settings', onPress: onBack }}
      />

      <ScrollView contentContainerStyle={styles.content}>
        <LargeTitle>Cloud Models</LargeTitle>

        <ListSection
          header="Providers"
          footer="Every one of these speaks the same OpenAI API, so a model from any of them works the same way in the chat. Your key is stored on this phone and is only ever sent to the provider it belongs to."
        >
          {CLOUD_PROVIDERS.map((provider, index) => {
            const saved = cloudProviders[provider.id];
            const hasKey = !!saved?.apiKey?.trim();
            const last = index === CLOUD_PROVIDERS.length - 1;

            return (
              <ListRow
                key={provider.id}
                title={provider.name}
                detail={
                  hasKey
                    ? saved.model
                      ? `${saved.model}`
                      : 'Key saved — pick a model'
                    : provider.free
                }
                value={hasKey ? 'Set up' : undefined}
                icon={provider.id === 'custom' ? 'sliders' : 'cloud'}
                onPress={() => setOpenProvider(provider)}
                last={last}
              />
            );
          })}
        </ListSection>

        {configured > 0 ? (
          <ListSection header="In use">
            {Object.entries(cloudProviders)
              .filter(([, v]) => v.apiKey?.trim())
              .map(([id, v], index, list) => {
                const provider =
                  CLOUD_PROVIDERS.find(p => p.id === id) ?? CLOUD_PROVIDERS[0];
                return (
                  <ListRow
                    key={id}
                    title={v.model ?? provider.name}
                    detail={`${provider.name} · ${v.model ? 'model set' : 'no model chosen'}`}
                    value={v.baseUrl ? 'Custom URL' : undefined}
                    onPress={() =>
                      setOpenProvider(
                        CLOUD_PROVIDERS.find(p => p.id === id) ?? provider,
                      )
                    }
                    last={index === list.length - 1}
                  />
                );
              })}
          </ListSection>
        ) : (
          <ListSection header="Getting started">
            <Text style={[styles.prose, { color: theme.inkSoft }]}>
              Pick a provider above, paste in the key it gives you, and the
              models it offers will show up in the model picker in the chat.
              Nothing here costs money unless the provider says so, and every
              one of these has a free tier that does not ask for a card.
            </Text>
          </ListSection>
        )}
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
  saved?: { apiKey?: string; baseUrl?: string; model?: string };
  onBack: () => void;
  onSave: (patch: { apiKey?: string; baseUrl?: string; model?: string }) => void;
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

  const save = useCallback(() => {
    onSave({
      apiKey: apiKey.trim(),
      baseUrl: effectiveBase,
      model: (manualModel || model).trim(),
    });
    onBack();
  }, [apiKey, effectiveBase, manualModel, model, onBack, onSave]);

  return (
    <SafeAreaView
      style={[styles.safe, { backgroundColor: theme.canvas }]}
      edges={['top']}
    >
      <NavBar
        title={provider.name}
        back={{ label: 'Cloud Models', onPress: onBack }}
        trailing={{ icon: 'check', label: 'Save', onPress: save }}
      />

      <ScrollView contentContainerStyle={styles.content}>
        <ListSection header="API key" footer={provider.free}>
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

        <ListSection
          header="Base URL"
          footer="Change this if the provider asks for it, or if you are going through a proxy."
        >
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
          <ListSection
            header="Models"
            footer="Pick the model the chat should use. The free ones are marked."
          >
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

        <ListSection
          header="Model"
          footer="If the provider did not list any models, type the exact id here."
        >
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
              detail="Deletes the key from this phone"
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
  content: { padding: spacing.lg, paddingBottom: spacing.xxxl },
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
