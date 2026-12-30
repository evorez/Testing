import React, { useMemo } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { useTheme } from '../theme/ThemeProvider';
import { radius, spacing, typography } from '../theme';

/**
 * A small Markdown renderer.
 *
 * A full Markdown library is ~50 KB and pulls in HTML parsing we don't need.
 * This handles the subset that actually shows up in model output:
 * fenced code blocks, inline code, bold, italic, headings, bullet lists and
 * numbered lists. Everything is rendered as React Native primitives — no
 * HTML, no WebView.
 */

type Block =
  | { kind: 'code'; language?: string; content: string }
  | { kind: 'heading'; level: number; content: string }
  | { kind: 'bullet'; content: string }
  | { kind: 'ordered'; index: number; content: string }
  | { kind: 'paragraph'; content: string }
  | { kind: 'rule' };

/** Split text into block-level chunks. */
export function parseBlocks(text: string): Block[] {
  const lines = text.split('\n');
  const blocks: Block[] = [];

  let i = 0;
  let paragraph: string[] = [];

  const flushParagraph = () => {
    if (paragraph.length) {
      blocks.push({ kind: 'paragraph', content: paragraph.join('\n') });
      paragraph = [];
    }
  };

  while (i < lines.length) {
    const line = lines[i];

    // Fenced code block
    if (line.trimStart().startsWith('```')) {
      flushParagraph();
      const language = line.trim().slice(3).trim() || undefined;
      const body: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].trimStart().startsWith('```')) {
        body.push(lines[i]);
        i += 1;
      }
      i += 1; // consume closing fence (may be absent — that's fine)
      blocks.push({ kind: 'code', language, content: body.join('\n') });
      continue;
    }

    // Heading
    const heading = /^(#{1,4})\s+(.*)$/.exec(line);
    if (heading) {
      flushParagraph();
      blocks.push({
        kind: 'heading',
        level: heading[1].length,
        content: heading[2].trim(),
      });
      i += 1;
      continue;
    }

    // Horizontal rule
    if (/^\s*([-*_])\s*\1\s*\1[\s\-*_]*$/.test(line)) {
      flushParagraph();
      blocks.push({ kind: 'rule' });
      i += 1;
      continue;
    }

    // Bullet list
    const bullet = /^\s*[-*•]\s+(.*)$/.exec(line);
    if (bullet) {
      flushParagraph();
      blocks.push({ kind: 'bullet', content: bullet[1] });
      i += 1;
      continue;
    }

    // Ordered list
    const ordered = /^\s*(\d+)[.)]\s+(.*)$/.exec(line);
    if (ordered) {
      flushParagraph();
      blocks.push({
        kind: 'ordered',
        index: Number(ordered[1]),
        content: ordered[2],
      });
      i += 1;
      continue;
    }

    // Blank line
    if (!line.trim()) {
      flushParagraph();
      i += 1;
      continue;
    }

    paragraph.push(line);
    i += 1;
  }

  flushParagraph();
  return blocks;
}

/**
 * Inline formatting: `code`, **bold**, *italic* / _italic_.
 * Returns React Native <Text> nodes.
 */
function renderInline(text: string, keyPrefix: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  const pattern = /(`[^`\n]+`)|(\*\*[^*\n]+\*\*)|(__[^_\n]+__)|(\*[^*\n]+\*)|(_[^_\n]+_)/g;

  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let index = 0;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(
        <Text key={`${keyPrefix}-t${index++}`}>{text.slice(lastIndex, match.index)}</Text>,
      );
    }

    const token = match[0];

    if (token.startsWith('`')) {
      nodes.push(
        <Text key={`${keyPrefix}-c${index++}`} style={styles.inlineCode}>
          {token.slice(1, -1)}
        </Text>,
      );
    } else if (token.startsWith('**') || token.startsWith('__')) {
      nodes.push(
        <Text key={`${keyPrefix}-b${index++}`} style={styles.bold}>
          {token.slice(2, -2)}
        </Text>,
      );
    } else {
      nodes.push(
        <Text key={`${keyPrefix}-i${index++}`} style={styles.italic}>
          {token.slice(1, -1)}
        </Text>,
      );
    }

    lastIndex = match.index + token.length;
  }

  if (lastIndex < text.length) {
    nodes.push(
      <Text key={`${keyPrefix}-t${index++}`}>{text.slice(lastIndex)}</Text>,
    );
  }

  return nodes;
}

export function Markdown({
  text,
  streaming,
  onSelectionExcerpt,
}: {
  text: string;
  streaming?: boolean;
  /**
   * Fires with the exact selected substring whenever the user selects
   * text in a paragraph or code block. Ranges are turned into the
   * excerpt here, where the rendered plain text is known.
   */
  onSelectionExcerpt?: (excerpt: string) => void;
}) {
  const theme = useTheme();
  const textScale = theme.textScale ?? 1;
  const blocks = useMemo(() => parseBlocks(text), [text]);

  return (
    <View>
      {blocks.map((block, i) => {
        switch (block.kind) {
          case 'code':
            return (
              <View
                key={i}
                style={[
                  styles.codeBlock,
                  { backgroundColor: theme.codeSurface },
                ]}
              >
                {block.language ? (
                  <Text style={[styles.codeLang, { color: theme.inkFaint }]}>
                    {block.language}
                  </Text>
                ) : null}
                {/* A read-only TextInput, not Text: React Native 0.87's
                    Text has no selection-change event wired to JS, but
                    TextInput does — and a code excerpt must be exact,
                    whitespace included. */}
                <TextInput
                  editable={false}
                  multiline
                  value={block.content}
                  onSelectionChange={e => {
                    const sel = e.nativeEvent.selection;
                    onSelectionExcerpt?.(
                      block.content.slice(sel.start, sel.end),
                    );
                  }}
                  style={[
                    styles.codeText,
                    styles.codeInput,
                    { color: theme.codeText },
                    typography.mono,
                    {
                      fontSize: 13 * textScale,
                      lineHeight: 19 * textScale,
                    },
                  ]}
                />
              </View>
            );

          case 'heading':
            return (
              <Text
                key={i}
                style={[
                  block.level <= 2 ? styles.h2 : styles.h3,
                  typography.heading,
                  {
                    color: theme.ink,
                    fontSize: (block.level <= 2 ? 20 : 17) * textScale,
                    lineHeight: (block.level <= 2 ? 26 : 23) * textScale,
                  },
                ]}
              >
                {renderInline(block.content, `h${i}`)}
              </Text>
            );

          case 'bullet':
            return (
              <View key={i} style={styles.listRow}>
                <Text style={[styles.bulletMark, { color: theme.inkSoft }]}>•</Text>
                <Text
                  style={[
                    styles.listText,
                    typography.body,
                    {
                      color: theme.ink,
                      fontSize: 15 * textScale,
                      lineHeight: 22 * textScale,
                    },
                  ]}
                >
                  {renderInline(block.content, `l${i}`)}
                </Text>
              </View>
            );

          case 'ordered':
            return (
              <View key={i} style={styles.listRow}>
                <Text style={[styles.orderedMark, { color: theme.inkSoft }]}>
                  {block.index}.
                </Text>
                <Text
                  style={[
                    styles.listText,
                    typography.body,
                    {
                      color: theme.ink,
                      fontSize: 15 * textScale,
                      lineHeight: 22 * textScale,
                    },
                  ]}
                >
                  {renderInline(block.content, `o${i}`)}
                </Text>
              </View>
            );

          case 'rule':
            return (
              <View
                key={i}
                style={[styles.rule, { backgroundColor: theme.border }]}
              />
            );

          default:
            return (
              <Text
                key={i}
                style={[
                  styles.paragraph,
                  typography.body,
                  {
                    color: theme.ink,
                    fontSize: 15 * textScale,
                    lineHeight: 22 * textScale,
                  },
                ]}
                selectable
              >
                {renderInline(block.content, `p${i}`)}
                {streaming && i === blocks.length - 1 ? (
                  <Text style={styles.caret}>▍</Text>
                ) : null}
              </Text>
            );
        }
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  // Evorez Ai sets the thread's leading to 1.55em and gives headings
  // weight 500 with a little negative tracking, so a long answer reads
  // as a page rather than as a wall of chat.
  paragraph: { marginBottom: spacing.md, lineHeight: 22 },
  h2: { marginTop: spacing.lg, marginBottom: spacing.xs, fontWeight: '500' },
  h3: { marginTop: spacing.md, marginBottom: spacing.xs, fontWeight: '500' },
  bold: { fontWeight: '600' },
  italic: { fontStyle: 'italic' },
  inlineCode: {
    fontFamily: 'monospace',
    fontSize: 13.5,
    backgroundColor: 'rgba(127, 127, 127, 0.18)',
    borderRadius: radius.sm,
  },
  codeBlock: {
    borderRadius: radius.md,
    padding: spacing.md,
    marginVertical: spacing.sm,
  },
  codeLang: {
    fontSize: 10.5,
    letterSpacing: 0.8,
    textTransform: 'uppercase',
    marginBottom: spacing.xs,
    fontWeight: '500',
  },
  codeText: { fontSize: 13, lineHeight: 19 },
  codeInput: { padding: 0, margin: 0, backgroundColor: 'transparent' },
  listRow: { flexDirection: 'row', marginBottom: spacing.xs },
  bulletMark: { width: 18, fontSize: 15.5, lineHeight: 22 },
  orderedMark: {
    width: 22,
    fontSize: 14,
    lineHeight: 22,
    fontWeight: '500',
    fontVariant: ['tabular-nums'],
  },
  listText: { flex: 1 },
  rule: { height: 1, marginVertical: spacing.md },
  caret: { color: '#10A37F' },
});
