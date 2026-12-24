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

export const explosions: Position[] = [];
export const overworld = {
  id: "minecraft:overworld",
  getBlock: (location: Position): Block => new Block(overworld, location),
  getTopmostBlock: ({ x, z }: { x: number; z: number }): Block => new Block(overworld, { x, y: GROUND_Y, z }),
  createExplosion: (location: Position) => explosions.push(location),
  spawnParticle: () => {},
  spawnItem: () => {},
};

export class Player {
  readonly dimension = overworld;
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
  kill() {
    this.deaths++;
    return true;
  }
  teleport(location: Position) {
    this.location = location;
  }
}

export const system = { currentTick: 0, waitTicks: async () => {} };

export let labels: TextPrimitive[] = [];
export const loadedAreas = new Set<string>();
export const world = {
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
  system.currentTick = 0;
  return world.players;
}
