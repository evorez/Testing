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

/** Pick one existing settings section for the current route. */
function routeFor(node: React.ReactNode): SettingsCategory | null {
  if (!React.isValidElement(node)) return null;
  const props = node.props as {
    header?: string;
    title?: string;
    children?: React.ReactNode;
    /** Tool sections opt into the same route filtering as ListSection. */
    settingsRoute?: SettingsCategory;
  };

  if (props.settingsRoute) return props.settingsRoute;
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
  const childArray = React.Children.toArray(children);
  // A consolidated destination is an ordered composition, not merely a
  // filter. This keeps Performance profiles at the top of Model Settings.
  const orderedChildren = groupedRoutes.length
    ? groupedRoutes.flatMap(route =>
        childArray.filter(child => routeFor(child) === route),
      )
    : childArray;

  return (
    <>
      {orderedChildren.map((child, index) => {
        const route = routeFor(child);
        const visible =
          route === category ||
          (route !== null && groupedRoutes.includes(route));
        if (!visible) return null;
        const key = React.isValidElement(child) ? child.key ?? index : index;
        return <React.Fragment key={key}>{child}</React.Fragment>;
      })}
    </>
  );
}
