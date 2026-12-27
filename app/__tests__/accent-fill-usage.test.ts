/**
 * The accent has two jobs, and the palette gives them two colours.
 *
 *   - `theme.accent` is the accent *text* colour.
 *   - `theme.accentFill` is the solid fill that carries white text.
 *
 * In dark mode Apple's #0A84FF is the right accent for text on a dark
 * card but the wrong colour under white text — only 3.7:1. So a filled
 * control must use `accentFill`.
 *
 * The rendered-contrast test next door catches this whenever the filled
 * control happens to be on screen. This test catches it always: it
 * parses every component and looks for a single JSX element that both
 * paints an `accent` background and renders `onAccent` text inside it.
 */
import fs from 'fs';
import path from 'path';
import ts from 'typescript';

const root = path.resolve(__dirname, '..', 'src');

function sourceFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(full);
    return entry.isFile() && full.endsWith('.tsx') ? [full] : [];
  });
}

/** True when the expression text mentions `theme.accent` but not a variant. */
function isRawAccent(text: string): boolean {
  return /theme\.accent(?!Fill|Border|Wash)/.test(text);
}

describe('accent fill usage', () => {
  it('never paints white text directly on a raw accent fill', () => {
    const offenders: string[] = [];

    for (const file of sourceFiles(root)) {
      const source = fs.readFileSync(file, 'utf8');
      const parsed = ts.createSourceFile(
        file,
        source,
        ts.ScriptTarget.Latest,
        true,
        ts.ScriptKind.TSX,
      );

      const visit = (node: ts.Node) => {
        if (ts.isJsxElement(node) || ts.isJsxSelfClosingElement(node)) {
          const opening = ts.isJsxElement(node)
            ? node.openingElement
            : (node as ts.JsxSelfClosingElement);

          // The element's own style prop.
          const styleAttr = opening.attributes.properties.find(
            (attribute): attribute is ts.JsxAttribute =>
              ts.isJsxAttribute(attribute) &&
              ts.isIdentifier(attribute.name) &&
              attribute.name.text === 'style',
          );

          let paintsAccent = false;
          if (styleAttr?.initializer) {
            const text = styleAttr.initializer.getText(parsed);
            paintsAccent = isRawAccent(text);
          }

          // Anything inside the element that paints onAccent text.
          const inner = node.getText(parsed);
          const carriesWhiteText = /theme\.onAccent/.test(inner);

          if (paintsAccent && carriesWhiteText) {
            const line = parsed.getLineAndCharacterOfPosition(
              opening.getStart(parsed),
            ).line + 1;
            offenders.push(
              `${path.relative(root, file)}:${line} <${opening.tagName.getText(parsed)}>`,
            );
          }
        }
        ts.forEachChild(node, visit);
      };

      visit(parsed);
    }

    expect(offenders).toEqual([]);
  });
});
