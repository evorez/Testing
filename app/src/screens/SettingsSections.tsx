import React from 'react';
import { View } from 'react-native';
import { EvorezSection } from '../components/EvorezUI';
import { ListSection } from '../components/ListSection';
import { AgentSettings } from './AgentSettings';
import {
  SETTINGS_CATEGORY_SECTIONS,
  SETTINGS_SECTION_ROUTES,
  type SettingsCategory,
} from './settingsCategories';

/**
 * Pick one existing settings section for the current route.
 *
 * The section bodies stay in SettingsScreen so their state and behaviour are
 * preserved, while the router prevents the old all-sections page from being
 * rendered. Only actual section containers are inspected; rows with similar
 * titles cannot accidentally become routes.
 */
function routeFor(node: React.ReactNode): SettingsCategory | null {
  if (!React.isValidElement(node)) return null;
  const props = node.props as {
    header?: string;
    title?: string;
    children?: React.ReactNode;
  };

  if (node.type === AgentSettings) return 'agents';
  if (node.type === ListSection) {
    return (props.header && SETTINGS_SECTION_ROUTES[props.header]) || null;
  }
  if (node.type === EvorezSection) {
    return (props.title && SETTINGS_SECTION_ROUTES[props.title]) || null;
  }
  if (node.type === View || node.type === React.Fragment) {
    for (const child of React.Children.toArray(props.children)) {
      const route = routeFor(child);
      if (route) return route;
    }
  }
  return null;
}

export function SettingsSections({
  category,
  children,
}: {
  category: SettingsCategory;
  children: React.ReactNode;
}) {
  const groupedRoutes = SETTINGS_CATEGORY_SECTIONS[category] ?? [];

  return (
    <>
      {React.Children.map(children, child => {
        const route = routeFor(child);
        return route === category ||
          (route !== null && groupedRoutes.includes(route))
          ? child
          : null;
      })}
    </>
  );
}
