/**
 * Chat projects (V2 section 16).
 *
 *   1. Registry: names cleaned, empties/duplicates rejected,
 *      deletion only removes the label.
 *   2. Drawer: chips filter (All / Unfiled / named), search and
 *      project filter compose, filing tag shows, the move button
 *      cycles chats between projects.
 *   3. Empty states say exactly what is true.
 */

import React from 'react';
import {
  render,
  findByLabel,
  flush,
  press,
  collectText,
} from '../test-utils/render';
import { ThemeProvider } from '../src/theme/ThemeProvider';
import {
  createProject,
  removeProject,
  type Project,
} from '../src/store/projects';
import { Drawer } from '../src/components/Drawer';

const PROJECTS: Project[] = [
  { id: 'p1', name: 'Work', createdAt: 1 },
  { id: 'p2', name: 'Ideas', createdAt: 2 },
];

const CHATS = [
  { id: 'c1', title: 'Alpha report', updatedAt: 3, projectId: 'p1' },
  { id: 'c2', title: 'Beta notes', updatedAt: 2 },
  { id: 'c3', title: 'Gamma sketch', updatedAt: 1, projectId: 'p2' },
];

describe('the project registry', () => {
  it('creates once, rejects empties and duplicates', () => {
    const one = createProject([], '  Deep   Work  ', 'p9', 5);
    expect(one).toHaveLength(1);
    expect(one[0].name).toBe('Deep Work');
    expect(createProject(one, 'deep work', 'p10', 6)).toHaveLength(1);
    expect(createProject(one, '   ', 'p11', 6)).toHaveLength(1);
    expect(removeProject(one, 'p9')).toHaveLength(0);
  });
});

async function renderDrawer(overrides: object = {}) {
  const props = {
    visible: true,
    conversations: CHATS,
    activeId: 'c1',
    onSelect: jest.fn(),
    onClose: jest.fn(),
    onNewChat: jest.fn(),
    projects: PROJECTS,
    onCreateProject: jest.fn(() => true),
    onDeleteProject: jest.fn(),
    onMoveToProject: jest.fn(),
    ...overrides,
  };
  const { tree } = await render(
    <ThemeProvider override="light" material="solid">
      <Drawer {...props} />
    </ThemeProvider>,
  );
  return { tree, props };
}

describe('project chips in the drawer', () => {
  it('filters chats honestly and shows the filing tag', async () => {
    const { tree } = await renderDrawer();
    const texts = collectText(tree.toJSON()).join(' ');
    expect(texts).toContain('Work');
    expect(texts).toContain('Alpha report');

    const workChip = findByLabel(
      tree.toJSON(),
      'Chats in Work. Long press to delete project',
    );
    expect(workChip).toBeTruthy();
    await press(workChip);
    const after = collectText(tree.toJSON()).join(' ');
    expect(after).toContain('Alpha report');
    expect(after).not.toContain('Beta notes');
    expect(after).not.toContain('Gamma sketch');
  });

  it('Unfiled shows only chats in no project', async () => {
    const { tree } = await renderDrawer();
    await press(findByLabel(tree.toJSON(), 'Unfiled chats'));
    const texts = collectText(tree.toJSON()).join(' ');
    expect(texts).toContain('Beta notes');
    expect(texts).not.toContain('Alpha report');
  });

  it('an empty project says so plainly', async () => {
    const { tree } = await renderDrawer({
      conversations: [{ id: 'c9', title: 'Solo', updatedAt: 1 }],
    });
    await press(
      findByLabel(tree.toJSON(), 'Chats in Ideas. Long press to delete project'),
    );
    expect(collectText(tree.toJSON()).join(' ')).toContain(
      'No chats are filed under “Ideas” yet.',
    );
  });

  it('cycles a chat through projects with the move button', async () => {
    const { tree, props } = await renderDrawer();
    // Beta notes is unfiled → next is the first project.
    await press(
      findByLabel(tree.toJSON(), 'Move Beta notes to a project'),
    );
    expect(props.onMoveToProject).toHaveBeenCalledWith('c2', 'p1');
    // Alpha report is in p1 → next is p2.
    await press(
      findByLabel(tree.toJSON(), 'Move Alpha report to a project'),
    );
    expect(props.onMoveToProject).toHaveBeenCalledWith('c1', 'p2');
  });

  it('creates a project from the inline name field', async () => {
    const { tree, props } = await renderDrawer();
    await press(findByLabel(tree.toJSON(), 'New project'));
    const node = findByLabel(tree.toJSON(), 'New project name');
    expect(node).toBeTruthy();
    node!.props.onChangeText('Side quests');
    await flush();
    await press(findByLabel(tree.toJSON(), 'Create project'));
    expect(props.onCreateProject).toHaveBeenCalledWith('Side quests');
  });
});
