import { useId, useRef, useState, type ReactNode } from 'react';
import { Heading } from '../fundamentals/Heading';
import { Badge } from '../fundamentals/Badge';
import { Icon } from '../fundamentals/Icon';
import { useHint } from '../fundamentals/Tooltip';
import type { IconName } from '../../icons/icons';
import type { DataAttributes } from '../types';

/** One destination in the navigation. */
export interface NavigationItem {
  /** Stable identity; matched against `current`. */
  id: string;
  /** The page's name, as it reads in the list. */
  label: string;
  /** Where it goes: a URL or an in-app route. */
  href: string;
  /** A leading glyph. Needed in a `rail`, where it stands for the page; elsewhere it's optional and decorative. */
  icon?: IconName;
  /** A count after the name (things waiting there). Hidden at 0. */
  count?: number;
  /** The count in words for assistive technology: "43 tasks". Defaults to the number. */
  countLabel?: string;
}

/**
 * A family of related destinations inside a group (Buttons, Inputs): a name that opens and closes its pages. A family
 * may hold families of its own (a template → its sections → their flows), up to three levels deep.
 */
export interface NavigationFamily {
  /** Stable identity; listed in `expanded` while the family is open. */
  id: string;
  /** The family's name, on the button that opens and closes it. */
  title: string;
  items: (NavigationItem | NavigationFamily)[];
}

/** Destinations that belong together, under one heading: pages directly, families of pages, or both. */
export interface NavigationGroup {
  id: string;
  /** The group's name, shown as a heading above its entries; also names its list for assistive technology. */
  title: string;
  items: (NavigationItem | NavigationFamily)[];
}

export interface NavigationProps extends DataAttributes {
  /** The groups, in reading order. */
  groups: NavigationGroup[];
  /** The `id` of the page the person is on: marked with a full-shape fill and `aria-current`. */
  current?: string;
  /** The `id`s of the open families. Leave it out and the navigation keeps its own, starting with the current page's family open. */
  expanded?: string[];
  /** Called with the open families' `id`s when the person opens or closes one. */
  onExpandedChange?: (expanded: string[]) => void;
  /** The heading level of each group's title, so it fits the page's outline. */
  headingLevel?: 2 | 3 | 4 | 5 | 6;
  /** Narrow screens: one disclosure naming the current page, with the list inside it. */
  collapsed?: boolean;
  /** Whether the collapsed disclosure is open; read only when `collapsed`. */
  open?: boolean;
  /** Called when the person opens or closes the collapsed disclosure. */
  onOpenChange?: (open: boolean) => void;
  /** The disclosure's name when no item is current. */
  fallbackLabel?: string;
  /** Called with an item's `id` when the person follows it, for apps that route on the client. The link still follows its `href`. */
  onNavigate?: (id: string) => void;
  /**
   * Icons only, for a narrow sidebar beside a work surface (an editor's canvas): each page shows its `icon`, its name
   * is its accessible name and its hint (beside it, on hover and keyboard focus), a count pins to the icon's corner, and
   * the group titles give way to one hairline between groups (they still name the lists). Pages only, no families.
   */
  rail?: boolean;
}

const isFamily = (entry: NavigationItem | NavigationFamily): entry is NavigationFamily => 'items' in entry;

/** One page: its icon, name and count; in a rail the icon alone, the name as its hint beside it. */
function NavigationLink({ item, current, rail, onNavigate }: { item: NavigationItem; current: boolean; rail: boolean; onNavigate?: (id: string) => void }) {
  const anchor = useRef<HTMLAnchorElement>(null);
  const hint = useHint(anchor, item.label, { side: 'end', enabled: rail });
  const counted = !!item.count && item.count > 0;
  const countLabel = item.countLabel ?? String(item.count);
  return (
    <li>
      <a
        ref={anchor}
        href={item.href}
        data-dl-part="item"
        aria-current={current ? 'page' : undefined}
        aria-label={rail ? (counted ? `${item.label}, ${countLabel}` : item.label) : undefined}
        onClick={onNavigate && (() => onNavigate(item.id))}
        {...(rail ? hint.handlers : {})}
      >
        {item.icon && <Icon name={item.icon} size="sm" />}
        <span data-dl-part="label">{item.label}</span>
        {counted && <Badge kind="count" count={item.count} label={countLabel} size="s" />}
        {hint.tip}
      </a>
    </li>
  );
}

/** Every family around the page `current`, outermost first: open them all so the person can see where they are. */
export function familyPathOf(groups: NavigationGroup[], current: string | undefined): string[] {
  const walk = (entries: (NavigationItem | NavigationFamily)[], path: string[]): string[] | undefined => {
    for (const e of entries) {
      if (!isFamily(e)) {
        if (e.id === current) return path;
      } else {
        const found = walk(e.items, [...path, e.id]);
        if (found) return found;
      }
    }
    return undefined;
  };
  for (const g of groups) {
    const found = walk(g.items, []);
    if (found) return found;
  }
  return [];
}

/** The innermost family holding the page `current`, if any. */
export function familyOf(groups: NavigationGroup[], current: string | undefined) {
  return familyPathOf(groups, current).at(-1);
}

/** Every page in the entries, families opened out. */
const pagesIn = (entries: (NavigationItem | NavigationFamily)[]): NavigationItem[] => entries.flatMap((e) => (isFamily(e) ? pagesIn(e.items) : [e]));

/**
 * Moves between the pages of an app or a document set: headed groups of pages and families of pages, the current page
 * marked. Groups are told apart by a heading and the largest space; a family's pages sit under its name, indented so
 * their names line up with it, and open and close together. A family inside a family indents one more step (three at most).
 * Not for actions (use Button), for choosing how content shows (use SegmentedControl) or for the steps of a task.
 * @tier compound
 * @family navigation
 * @a11y Put it inside a navigation landmark (LibraryLayout's nav region is one). Each group's title is a heading and
 * names its list; each family is a disclosure button (`aria-expanded`, `aria-controls`) over its own list. The current
 * item carries `aria-current="page"` and keeps an outline in forced colours, so it is never shown by colour alone.
 * Items and family buttons keep a 44 px target, a gap between them so two fills never touch, the same geometry on
 * hover, press and focus, and room for an unclipped focus ring. Collapsed, it is one native disclosure whose summary
 * names the current page. In a rail each page is its icon alone: the name is the link's accessible name (with its count)
 * and its hint beside it on hover and keyboard focus; the group titles stay as hidden headings naming the lists.
 * @key Tab: moves through the items and family buttons in reading order
 * @key Enter: follows the focused item
 * @key Enter / Space: opens or closes the focused family, or the collapsed disclosure from its summary
 */
export function Navigation({ groups, current, expanded, onExpandedChange, headingLevel = 2, collapsed = false, open = false, onOpenChange, fallbackLabel = 'Pages', onNavigate, rail = false, ...data }: NavigationProps) {
  const base = useId();
  const [own, setOwn] = useState<string[]>(() => familyPathOf(groups, current));
  const opened = expanded ?? own;
  const toggle = (id: string) => {
    const next = opened.includes(id) ? opened.filter((f) => f !== id) : [...opened, id];
    if (expanded === undefined) setOwn(next);
    onExpandedChange?.(next);
  };
  const currentItem = groups.flatMap((g) => pagesIn(g.items)).find((i) => i.id === current);
  const link = (i: NavigationItem) => <NavigationLink key={i.id} item={i} current={i.id === current} rail={rail} onNavigate={onNavigate} />;
  const entry = (e: NavigationItem | NavigationFamily, scope: string): ReactNode => {
    if (!isFamily(e)) return link(e);
    const isOpen = opened.includes(e.id);
    const listId = `${base}-${scope}-${e.id}`;
    return (
      <li key={e.id} data-dl-part="family">
        <button type="button" data-dl-part="family-toggle" aria-expanded={isOpen} aria-controls={listId} onClick={() => toggle(e.id)}>
          <Icon name={isOpen ? 'chevron-down' : 'chevron-end'} size="sm" />
          {e.title}
        </button>
        <ul id={listId} data-dl-part="family-items" aria-label={e.title} hidden={!isOpen}>
          {e.items.map((x) => entry(x, `${scope}-${e.id}`))}
        </ul>
      </li>
    );
  };
  const list = (
    <div data-dl-part="groups">
      {groups.map((g) => (
        <div key={g.id} data-dl-part="group">
          <Heading level={headingLevel} size={4} id={`${base}-${g.id}`}>
            {g.title}
          </Heading>
          <ul data-dl-part="items" aria-labelledby={`${base}-${g.id}`}>
            {g.items.map((e) => entry(e, g.id))}
          </ul>
        </div>
      ))}
    </div>
  );
  return (
    <div {...data} data-dl="navigation" data-rail={rail || undefined}>
      {collapsed && !rail ? (
        <details data-dl-part="disclosure" open={open} onToggle={(e) => onOpenChange?.(e.currentTarget.open)}>
          <summary>
            <Icon name="chevron-down" size="sm" />
            {currentItem?.label ?? fallbackLabel}
          </summary>
          {list}
        </details>
      ) : (
        list
      )}
    </div>
  );
}
