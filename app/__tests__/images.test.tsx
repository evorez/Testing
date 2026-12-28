/**
 * Image attachments (V2 section 20 / EV-REQ-036.6, 036.7).
 *
 *   1. Capability guard: local text models refuse, local vision
 *      models refuse (projector not loaded — never pretend),
 *      cloud text models refuse, cloud vision models pass.
 *   2. Attachment building: mime by extension, empty refused,
 *      oversize refused with the limit named.
 *   3. Wire shape: runCloudTurn sends text+image_url parts only
 *      when an image is attached; plain turns stay plain strings.
 *   4. Preflight: the image shows as its own preview row.
 *   5. ChatScreen: attach on a local model refuses BEFORE any
 *      picker opens; on a cloud vision model the library choice
 *      attaches, the chip shows, and sending stores only the file
 *      name on the user message.
 */

import React from 'react';
import { Alert } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { launchCamera, launchImageLibrary } from 'react-native-image-picker';
import {
  MAX_IMAGE_BYTES,
  cloudModelLooksVision,
  imageRefusalFor,
  toAttachedImage,
} from '../src/llama/images';
import { runCloudTurn, runTurn } from '../src/agent/runner';
import {
  initVisionForModel,
  isVisionReady,
  loadModel,
  unloadModel,
} from '../src/llama/engine';
import { DEFAULT_SETTINGS } from '../src/types';
import { buildSendPreview } from '../src/agent/quotes';
import { MessageBubble } from '../src/components/MessageBubble';
import { ChatScreen } from '../src/screens/ChatScreen';
import { ThemeProvider } from '../src/theme/ThemeProvider';
import { AppProvider, useApp } from '../src/store/AppContext';
import {
  collectText,
  findByLabel,
  flush,
  press,
  render,
  waitFor,
  waitForText,
  type Json,
} from '../test-utils/render';
import type { ModelEntry } from '../src/types';

const mockStreamChat = jest.fn();

jest.mock('../src/llama/cloud/client', () => ({
  streamChat: (...args: unknown[]) => mockStreamChat(...args),
  listModels: jest.fn(async () => []),
  testProvider: jest.fn(async () => ({ ok: true, message: 'ok' })),
  normaliseBaseUrl: (url: string) => url.replace(/\/+$/, ''),
}));

const settings = {
  temperature: 0.7,
  topP: 0.9,
  maxTokens: 512,
  systemPrompt: '',
  contextSize: 2048,
  threads: 4,
  gpuLayers: 0,
  agentMode: false,
  enableThinking: false,
};

const localText: ModelEntry = {
  id: 'fake/text@x.gguf',
  name: 'Fake Text 3B',
  repo: 'fake/text',
  file: 'x.gguf',
  params: '3B',
  quant: 'Q4_K_M',
  family: 'Fake',
  license: 'MIT',
  uncensored: false,
};

const localVision: ModelEntry = {
  ...localText,
  id: 'fake/vision@y.gguf',
  name: 'Fake Vision 3B',
  vision: true,
  companionFile: 'mmproj-F16.gguf',
};

const cloudVision: ModelEntry = {
  ...localText,
  id: 'cloud:openrouter:openai/gpt-4o',
  name: 'openai/gpt-4o',
  cloud: { providerId: 'openrouter', modelId: 'openai/gpt-4o' },
};

const cloudText: ModelEntry = {
  ...localText,
  id: 'cloud:openrouter:meta-llama/llama-3.1-8b-instruct',
  name: 'meta-llama/llama-3.1-8b-instruct',
  cloud: {
    providerId: 'openrouter',
    modelId: 'meta-llama/llama-3.1-8b-instruct',
  },
};

describe('the capability guard', () => {
  it('refuses local text models plainly', () => {
    expect(imageRefusalFor(localText)).toContain('cannot read images');
  });

  it('refuses local vision models while the projector is not loaded', () => {
    const refusal = imageRefusalFor(localVision);
    expect(refusal).toContain('vision model');
    expect(refusal).toContain('projector');
    expect(refusal).toContain('not loaded');
  });

  it('allows local vision models once the projector is ready (036.7)', () => {
    expect(imageRefusalFor(localVision, { visionReady: true })).toBeNull();
  });

  it('refuses cloud models that do not look vision-capable', () => {
    expect(imageRefusalFor(cloudText)).toContain('does not appear');
  });

  it('allows recognisable cloud vision models', () => {
    expect(imageRefusalFor(cloudVision)).toBeNull();
  });
});

describe('cloud vision detection', () => {
  it('recognises the usual vision ids and rejects text ones', () => {
    for (const id of [
      'openai/gpt-4o',
      'anthropic/claude-3-5-sonnet',
      'google/gemini-1.5-pro',
      'meta-llama/llama-3.2-vision-instruct',
      'qwen/qwen2.5-vl-7b-instruct',
      'mistralai/pixtral-12b',
    ]) {
      expect(cloudModelLooksVision(id)).toBe(true);
    }
    for (const id of [
      'meta-llama/llama-3.1-8b-instruct',
      'deepseek/deepseek-chat',
      'mistralai/mistral-small-3.1',
    ]) {
      expect(cloudModelLooksVision(id)).toBe(false);
    }
  });
});

describe('building the attachment', () => {
  it('makes a data URL with the right mime', () => {
    const built = toAttachedImage({
      fileName: 'photo.PNG',
      base64: 'ZmFrZQ==',
      sizeBytes: 4,
    });
    expect('error' in built).toBe(false);
    if (!('error' in built)) {
      expect(built.dataUrl).toBe('data:image/png;base64,ZmFrZQ==');
      expect(built.name).toBe('photo.PNG');
    }
  });

  it('refuses unsupported types, empty payloads and oversize files', () => {
    const bad = toAttachedImage({
      fileName: 'scan.tiff',
      base64: 'ZmFrZQ==',
      sizeBytes: 4,
    });
    expect('error' in bad && bad.error).toContain('not a supported image');

    const empty = toAttachedImage({ fileName: 'photo.jpg', sizeBytes: 4 });
    expect('error' in empty && empty.error).toContain('empty');

    const big = toAttachedImage({
      fileName: 'huge.jpg',
      base64: 'ZmFrZQ==',
      sizeBytes: MAX_IMAGE_BYTES + 1,
    });
    expect('error' in big && big.error).toContain('too');
    expect('error' in big && big.error).toContain('large');
  });
});

describe('the wire shape', () => {
  beforeEach(() => {
    mockStreamChat.mockReset();
    mockStreamChat.mockImplementation(async () => 'seen');
  });

  it('sends text + image_url parts when attached', async () => {
    await runCloudTurn({
      providerId: 'openrouter',
      apiKey: 'k',
      model: 'openai/gpt-4o',
      history: [],
      userInput: 'what is this?',
      settings,
      image: { name: 'photo.png', dataUrl: 'data:image/png;base64,ZmFrZQ==' },
    });
    const request = mockStreamChat.mock.calls[0][0];
    const last = request.messages[request.messages.length - 1];
    expect(last.role).toBe('user');
    expect(last.content).toEqual([
      { type: 'text', text: 'what is this?' },
      {
        type: 'image_url',
        image_url: { url: 'data:image/png;base64,ZmFrZQ==' },
      },
    ]);
  });

  it('keeps plain turns as plain strings', async () => {
    await runCloudTurn({
      providerId: 'openrouter',
      apiKey: 'k',
      model: 'openai/gpt-4o',
      history: [],
      userInput: 'hi',
      settings,
    });
    const request = mockStreamChat.mock.calls[0][0];
    expect(request.messages[request.messages.length - 1]).toEqual({
      role: 'user',
      content: 'hi',
    });
  });
});

describe('local vision wire (036.7)', () => {
  it('passes media_paths on the first completion only', async () => {
    const seen: any[] = [];
    const ctx = {
      completion: async (params: any) => {
        seen.push(params);
        return { content: 'I see a garden.', tokens_predicted: 4 };
      },
    };
    await runTurn({
      ctx,
      history: [],
      userInput: 'what is this?',
      settings,
      toolCtx: { sandboxRoot: '/tmp', allowNetwork: false },
      imagePath: '/tmp/photo.png',
    });
    expect(seen[0].media_paths).toEqual(['/tmp/photo.png']);

    seen.length = 0;
    await runTurn({
      ctx,
      history: [],
      userInput: 'hi',
      settings,
      toolCtx: { sandboxRoot: '/tmp', allowNetwork: false },
    });
    expect(seen[0].media_paths).toBeUndefined();
  });

  it('engine attaches the projector and reports readiness', async () => {
    await loadModel('/tmp/model.gguf', DEFAULT_SETTINGS);
    expect(isVisionReady()).toBe(false);
    await expect(initVisionForModel('/tmp/mmproj.gguf')).resolves.toBe(true);
    expect(isVisionReady()).toBe(true);
    await unloadModel();
    expect(isVisionReady()).toBe(false);
  });
});

describe('the preflight preview', () => {
  it('shows the image as its own row with size', () => {
    const preview = buildSendPreview({
      providerId: 'openrouter',
      providerName: 'OpenRouter',
      modelId: 'openai/gpt-4o',
      modelName: 'openai/gpt-4o',
      systemPrompt: '',
      history: [],
      userText: 'describe it',
      image: { name: 'photo.png', sizeBytes: 2048 },
    });
    const row = preview.parts.find(p => p.label === 'Image attachment');
    expect(row).toBeTruthy();
    expect(row!.text).toContain('photo.png');
    expect(row!.text).toContain('KB');
  });
});

describe('the bubble', () => {
  it('names the attached image on the user card', async () => {
    const { tree } = await render(
      <ThemeProvider override="light" material="solid">
        <MessageBubble
          message={{
            id: 'u1',
            role: 'user',
            content: 'look at this',
            imageName: 'garden.jpg',
            createdAt: 1,
          }}
          onReply={() => {}}
        />
      </ThemeProvider>,
    );
    await waitForText(tree, 'Image attached: garden.jpg');
  });
});

const pickerMocks = {
  camera: launchCamera as unknown as jest.Mock,
  library: launchImageLibrary as unknown as jest.Mock,
};

function findInput(tree: Json): Json | null {
  let found: Json | null = null;
  (function walk(current: Json) {
    if (found || !current || typeof current !== 'object') return;
    if (Array.isArray(current)) {
      current.forEach(walk);
      return;
    }
    if (
      current.props?.accessibilityLabel === 'Message' &&
      typeof current.props?.onChangeText === 'function'
    ) {
      found = current;
      return;
    }
    walk(current.children);
  })(tree);
  return found;
}

describe('attaching in the chat', () => {
  const store = new Map<string, string>();

  beforeEach(() => {
    store.clear();
    pickerMocks.camera.mockClear();
    pickerMocks.library.mockClear();
    const mock = AsyncStorage as unknown as Record<string, jest.Mock>;
    mock.getItem.mockImplementation(async (k: string) => store.get(k) ?? null);
    mock.setItem.mockImplementation(async (k: string, v: string) => {
      store.set(k, v);
    });
    mock.removeItem.mockImplementation(async (k: string) => {
      store.delete(k);
    });
  });

  async function renderChatWith(model: ModelEntry) {
    const api: { current?: ReturnType<typeof useApp> } = {};
    function Probe() {
      api.current = useApp();
      return null;
    }
    const rendered = await render(
      <AppProvider>
        <Probe />
        <ThemeProvider>
          <ChatScreen />
        </ThemeProvider>
      </AppProvider>,
    );
    await waitFor(() => api.current?.ready === true);
    const ReactTestRenderer = require('react-test-renderer');
    await ReactTestRenderer.act(async () => {
      await api.current!.selectModel(model);
    });
    await flush();
    return { ...rendered, api };
  }

  it('refuses on a local model before any picker opens', async () => {
    const { tree } = await renderChatWith(localText);
    await press(findByLabel(tree.toJSON(), 'Attach image'));
    await flush();
    expect(collectText(tree.toJSON()).join(' ')).toContain(
      'cannot read images',
    );
    expect(pickerMocks.camera).not.toHaveBeenCalled();
    expect(pickerMocks.library).not.toHaveBeenCalled();
  });

  it('attaches from the library on a cloud vision model and stores only the name', async () => {
    const alertSpy = jest
      .spyOn(Alert, 'alert')
      .mockImplementation(() => {});
    try {
      const { tree, api } = await renderChatWith(cloudVision);
      await press(findByLabel(tree.toJSON(), 'Attach image'));
      await flush();
      expect(alertSpy).toHaveBeenCalled();
      const buttons = alertSpy.mock.calls[0][2] as Array<{
        text: string;
        onPress?: () => void;
      }>;
      const library = buttons.find(b => b.text === 'Photo library');
      expect(library?.onPress).toBeTruthy();
      const ReactTestRenderer = require('react-test-renderer');
      await ReactTestRenderer.act(async () => {
        library!.onPress!();
      });
      await flush();
      expect(pickerMocks.library).toHaveBeenCalled();
      expect(collectText(tree.toJSON()).join(' ')).toContain('photo.png');
      expect(findByLabel(tree.toJSON(), 'Remove image attachment')).toBeTruthy();

      const input = findInput(tree.toJSON());
      expect(input).toBeTruthy();
      input!.props.onChangeText('what is in this photo?');
      await flush();
      await press(findByLabel(tree.toJSON(), 'Send message'));
      await flush();

      const allMessages = api.current!.conversations.flatMap(
        c => c.messages,
      );
      const user = allMessages.find(
        m => m.role === 'user' && m.content === 'what is in this photo?',
      );
      expect(user?.imageName).toBe('photo.png');
      // The image bytes never enter the stored transcript.
      expect(JSON.stringify(allMessages)).not.toContain('base64');
    } finally {
      alertSpy.mockRestore();
    }
  });
});
