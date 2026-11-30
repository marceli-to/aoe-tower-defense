import { AGES, TECHS } from '../data/progression';
import { BUILD_MENU, STRUCTURES } from '../data/structures';
import { UNIT_LINES, UNITS } from '../data/units';
import type { Cost, StructureId, TechId, UnitLineId } from '../data/types';
import { aliveStructure } from '../sim/combat';
import { placeError } from '../sim/commands';
import { canAfford, lineUnit, structureCost, unitCost } from '../sim/stats';
import { techAvailable } from '../sim/structures';
import type { GameState, Stance } from '../sim/types';

/**
 * The command grid (plan §10): 3 × 5 slots, context-sensitive. Hotkeys follow the slot position
 * (Q W E R T / A S D F G / Z X C V B), so a key always means the same place on the grid.
 */
export const GRID_KEYS = ['q', 'w', 'e', 'r', 't', 'a', 's', 'd', 'f', 'g', 'z', 'x', 'c', 'v', 'b'] as const;

export type SlotAction =
  | { kind: 'build'; structure: StructureId }
  | { kind: 'train'; structure: number; line: UnitLineId }
  | { kind: 'research'; structure: number; tech: TechId }
  | { kind: 'ageUp' }
  | { kind: 'upgrade'; structure: number }
  | { kind: 'sell'; structure: number }
  | { kind: 'stance'; stance: Stance }
  | { kind: 'stop' }
  | { kind: 'ready' }
  | { kind: 'idleVillager' }
  | { kind: 'repairMode' };

export interface Slot {
  index: number;
  key: string;
  /** Icon id (`ui/icons/<icon>.png` when present, else a drawn glyph). */
  icon: string;
  label: string;
  cost: Cost | null;
  disabled: boolean;
  /** Why it is disabled, or extra info. */
  note: string;
  blurb: string;
  active: boolean;
  action: SlotAction;
}

export interface GridContext {
  units: { id: number; villager: boolean; stance: Stance }[];
  structure: number | null;
}

function slot(index: number, icon: string, label: string, action: SlotAction, extra: Partial<Slot> = {}): Slot {
  return { index, key: GRID_KEYS[index]!, icon, label, cost: null, disabled: false, note: '', blurb: '', active: false, action, ...extra };
}

function buildSlots(s: GameState): Slot[] {
  return BUILD_MENU.map((id, i) => {
    const def = STRUCTURES[id];
    const cost = structureCost(s, id);
    const locked = def.age > s.def.age;
    const limit = def.limit !== undefined && s.structures.filter((b) => !b.destroyed && b.type === id).length >= def.limit;
    return slot(i, id, def.name, { kind: 'build', structure: id }, {
      cost,
      disabled: locked || limit || !canAfford(s, cost),
      note: locked ? `Requires ${AGES[def.age]!.name}` : limit ? 'Limit reached' : '',
      blurb: def.blurb,
    });
  });
}

export function commandSlots(s: GameState, ctx: GridContext): Slot[] {
  if (s.phase === 'draft') return [];
  const out: Slot[] = [];
  const readySlot = (i: number): Slot =>
    slot(i, 'ready', s.phase === 'build' ? 'Ready (send the wave)' : 'Wave in progress', { kind: 'ready' }, { disabled: s.phase !== 'build', blurb: 'Start the next wave now instead of waiting.' });
  if (ctx.structure) {
    const b = aliveStructure(s, ctx.structure);
    if (!b) return out;
    const def = STRUCTURES[b.type];
    const busy = b.built < 1;
    if (def.trains) {
      def.trains.forEach((line, i) => {
        const u = lineUnit(s, 'def', line, s.def.age);
        const show = u ?? (line === 'unique' ? null : UNIT_LINES[line].steps[0]!);
        if (!show) return;
        const cost = unitCost(s, 'def', show);
        const locked = !u;
        out.push(
          slot(i, show, `Train ${UNITS[show].name}`, { kind: 'train', structure: b.id, line }, {
            cost,
            disabled: busy || locked || !canAfford(s, cost) || b.queue.length >= 5,
            note: locked ? `Requires ${AGES[UNITS[show].age]!.name}` : '',
            blurb: UNITS[show].blurb,
          }),
        );
      });
    }
    if (b.type === 'town_center') {
      const next = AGES[s.def.age + 1];
      if (next) {
        out.push(
          slot(1, `age_${next.index}`, s.ageUp ? `Advancing to ${next.name}…` : `Advance to ${next.name}`, { kind: 'ageUp' }, {
            cost: next.cost,
            disabled: !!s.ageUp || !canAfford(s, next.cost),
            blurb: `Unlocks new towers, buildings and units. Takes ${next.time} s.`,
            active: !!s.ageUp,
          }),
        );
      }
      out.push(readySlot(4));
    }
    if (def.researches) {
      // One slot per blacksmith line: its next tech.
      const lines: TechId[][] = [
        ['forging', 'iron_casting', 'blast_furnace'],
        ['fletching', 'bodkin_arrow', 'bracer'],
        ['scale_mail', 'chain_mail', 'plate_mail'],
        ['scale_barding', 'chain_barding', 'plate_barding'],
        ['padded_archer', 'leather_archer', 'ring_archer'],
      ];
      lines.forEach((line, i) => {
        const next = line.find((t) => !s.def.techs.includes(t));
        if (!next) return;
        const t = TECHS[next];
        const researching = s.structures.some((x) => x.research?.tech === next);
        const ok = techAvailable(s, next);
        out.push(
          slot(i, next, t.name, { kind: 'research', structure: b.id, tech: next }, {
            cost: t.cost,
            disabled: busy || !!b.research || !ok || !canAfford(s, t.cost),
            note: !ok && t.age > s.def.age ? `Requires ${AGES[t.age]!.name}` : '',
            blurb: t.blurb,
            active: researching,
          }),
        );
      });
    }
    if (def.upgradeTo) {
      const to = STRUCTURES[def.upgradeTo];
      const cost = structureCost(s, def.upgradeTo);
      out.push(
        slot(0, def.upgradeTo, `Upgrade to ${to.name}`, { kind: 'upgrade', structure: b.id }, {
          cost,
          disabled: busy || !!b.upgrading || to.age > s.def.age || !canAfford(s, cost),
          note: to.age > s.def.age ? `Requires ${AGES[to.age]!.name}` : '',
          blurb: to.blurb,
          active: !!b.upgrading,
        }),
      );
    }
    if (b.id !== s.tcId) out.push(slot(14, 'sell', 'Demolish (refund half)', { kind: 'sell', structure: b.id }, { blurb: 'Tear it down. Unfinished buildings refund in full. Key: Delete.' }));
    return out;
  }
  const villagers = ctx.units.filter((u) => u.villager);
  const army = ctx.units.filter((u) => !u.villager);
  if (army.length > 0) {
    const stance = army[0]!.stance;
    out.push(slot(0, 'aggressive', 'Aggressive stance', { kind: 'stance', stance: 'aggressive' }, { active: stance === 'aggressive', blurb: 'Chase any enemy in sight.' }));
    out.push(slot(1, 'defensive', 'Defensive stance', { kind: 'stance', stance: 'defensive' }, { active: stance === 'defensive', blurb: 'Engage nearby enemies, return to post (default).' }));
    out.push(slot(2, 'ground', 'Stand ground', { kind: 'stance', stance: 'ground' }, { active: stance === 'ground', blurb: 'Never move; attack what comes in range.' }));
    out.push(slot(6, 'stop', 'Stop', { kind: 'stop' }, { blurb: 'Cancel orders and hold here.' }));
    return out;
  }
  // Villagers or nothing selected: the build menu.
  out.push(...buildSlots(s));
  if (villagers.length) {
    out.push(slot(13, 'repair', 'Repair', { kind: 'repairMode' }, { blurb: 'Then click a damaged building. (Or right-click it.)' }));
    out.push(slot(14, 'stop', 'Stop', { kind: 'stop' }, { blurb: 'Stop working.' }));
  } else {
    out.push(slot(13, 'villager', 'Next idle villager', { kind: 'idleVillager' }, { blurb: 'Key: .' }));
    out.push(readySlot(14));
  }
  return out;
}

export { placeError };
