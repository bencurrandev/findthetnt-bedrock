/** A tiny stand-in for the parts of @minecraft/server the game uses, so rounds can run in unit tests. */
interface Position {
  x: number;
  y: number;
  z: number;
}

export const GROUND_Y = 64;

export class TextPrimitive {
  scale = 1;
  constructor(
    readonly location: Position,
    public text: string
  ) {}
  setText(text: string) {
    this.text = text;
  }
}

export class ItemStack {
  keepOnDeath = false;
  lockMode = "none";
  constructor(readonly typeId: string) {}
}
export const ItemLockMode = { inventory: "inventory" };
export const Difficulty = { Peaceful: "Peaceful" };
export const StructureSaveMode = { World: "World" };
export const TimeOfDay = { Noon: 6000 };

/** Blocks that differ from the flat grass world. */
const changedBlocks = new Map<string, string>();
export const setBlock = ({ x, y, z }: Position, typeId: string) => changedBlocks.set(`${x},${y},${z}`, typeId);

export class Block {
  readonly isWaterlogged = false;
  constructor(
    readonly dimension: typeof overworld,
    readonly location: Position
  ) {}
  get typeId(): string {
    const { x, y, z } = this.location;
    const natural = y > GROUND_Y ? "air" : y === GROUND_Y ? "grass_block" : "dirt";
    return `minecraft:${changedBlocks.get(`${x},${y},${z}`) ?? natural}`;
  }
  readonly isLiquid = false;
  get isAir() {
    return this.typeId === "minecraft:air";
  }
  above() {
    return new Block(this.dimension, { ...this.location, y: this.location.y + 1 });
  }
  below() {
    return new Block(this.dimension, { ...this.location, y: this.location.y - 1 });
  }
}

/** Every block within this distance of an explosion is destroyed. */
export const BLAST_RADIUS = 5;
export const worldSounds: string[] = [];
export class MolangVariableMap {
  setColorRGB() {}
}
export const explosions: Position[] = [];
/** Items lying on the ground. */
export let droppedItems: { typeId: string; location: Position }[] = [];
export const overworld = {
  getEntities: ({ location: from, volume }: { location: Position; volume: Position }) =>
    droppedItems
      .filter(({ location }) =>
        (["x", "y", "z"] as const).every(
          (axis) => location[axis] >= from[axis] && location[axis] <= from[axis] + volume[axis]
        )
      )
      .map((item) => ({
        getComponent: () => ({ itemStack: { typeId: item.typeId } }),
        remove: () => (droppedItems = droppedItems.filter((other) => other !== item)),
      })),
  id: "minecraft:overworld",
  getBlock: (location: Position): Block => new Block(overworld, location),
  getTopmostBlock: ({ x, z }: { x: number; z: number }): Block => new Block(overworld, { x, y: GROUND_Y, z }),
  heightRange: { min: -64, max: 320 },
  createExplosion: (location: Position) => {
    explosions.push(location);
    const centre = { x: Math.floor(location.x), y: Math.floor(location.y), z: Math.floor(location.z) };
    for (let x = -BLAST_RADIUS; x <= BLAST_RADIUS; x++)
      for (let y = -BLAST_RADIUS; y <= BLAST_RADIUS; y++)
        for (let z = -BLAST_RADIUS; z <= BLAST_RADIUS; z++)
          setBlock({ x: centre.x + x, y: centre.y + y, z: centre.z + z }, "air");
  },
  spawnParticle: () => {},
  playSound: (id: string) => worldSounds.push(id),
  spawnItem: () => {},
};

export class Player {
  dimension = overworld;
  isValid = true;
  location = { x: 0.5, y: GROUND_Y + 1, z: 0.5 };
  sounds: string[] = [];
  actionBar = "";
  title = "";
  deaths = 0;
  slots: (ItemStack | undefined)[] = Array(36).fill(undefined);
  constructor(readonly name: string) {}
  get id() {
    return this.name;
  }
  onScreenDisplay = {
    setActionBar: (text: string) => (this.actionBar = text),
    setTitle: (text: string) => (this.title = text),
  };
  getComponent() {
    return {
      container: {
        size: this.slots.length,
        getItem: (slot: number) => this.slots[slot],
        setItem: (slot: number, item: ItemStack) => (this.slots[slot] = item),
        addItem: (item: ItemStack) => {
          const free = this.slots.indexOf(undefined);
          if (free < 0) return item;
          this.slots[free] = item;
          return undefined;
        },
      },
    };
  }
  playSound(id: string) {
    this.sounds.push(id);
  }
  sendMessage() {}
  particles = 0;
  spawnParticle() {
    this.particles++;
  }
  kill() {
    this.deaths++;
    return true;
  }
  teleport(location: Position, options?: { dimension: typeof overworld }) {
    this.location = location;
    if (options) this.dimension = options.dimension;
  }
}

export const system = { currentTick: 0, waitTicks: async () => {} };

export let labels: TextPrimitive[] = [];
export const loadedAreas = new Set<string>();
/** Saved ground: every changed block at the time, and the corner it was saved from. */
const structures = new Map<string, { corner: Position; blocks: Map<string, string> }>();
const properties = new Map<string, unknown>();
export const hasSavedGround = () => structures.size > 0;
export const world = {
  getDimension: () => overworld,
  getDynamicProperty: (name: string) => properties.get(name),
  setDynamicProperty: (name: string, value: unknown) => properties.set(name, value),
  structureManager: {
    delete: (name: string) => structures.delete(name),
    createFromWorld: (name: string, _: unknown, corner: Position) =>
      structures.set(name, { corner, blocks: new Map(changedBlocks) }),
    place: (name: string, _: unknown, location: Position) => {
      const saved = structures.get(name);
      if (!saved || JSON.stringify(saved.corner) !== JSON.stringify(location)) throw new Error("bad placement");
      changedBlocks.clear();
      saved.blocks.forEach((typeId, key) => changedBlocks.set(key, typeId));
    },
  },
  players: [] as Player[],
  gameRules: {},
  getAllPlayers: () => world.players,
  sendMessage: () => {},
  setTimeOfDay: () => {},
  setDifficulty: () => {},
  primitiveShapesManager: {
    addText: (label: TextPrimitive) => labels.push(label),
    removeAll: () => (labels = []),
  },
  tickingAreaManager: {
    hasTickingArea: (name: string) => loadedAreas.has(name),
    createTickingArea: async (name: string) => loadedAreas.add(name),
    removeTickingArea: (name: string) => loadedAreas.delete(name),
  },
};

export function resetFakes(...names: string[]): Player[] {
  world.players = names.map((name) => new Player(name));
  changedBlocks.clear();
  explosions.length = 0;
  worldSounds.length = 0;
  droppedItems = [];
  structures.clear();
  properties.clear();
  system.currentTick = 0;
  return world.players;
}
