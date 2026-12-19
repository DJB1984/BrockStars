import { levelShowers } from './showers.js';

export const TJ_FLOORS = ['brock_basement', 'brock1', 'brock2', 'brock3'];
const REQUIRED_DAMAGE = 50;

// Each running game page has its own quest, including when two players use separate tabs.
export class TjUnlock {
  #floors = new Set();
  #damage = 0;
  #showers = new Map();
  #bathroomComplete = false;
  #invited = false;
  #unlocked = false;

  get unlocked() { return this.#unlocked; }
  get canEnter() {
    return this.#floors.size === TJ_FLOORS.length && this.#damage >= REQUIRED_DAMAGE && this.#bathroomComplete;
  }

  visitFloor(level) {
    if (TJ_FLOORS.includes(level)) this.#floors.add(level);
  }

  recordDamage(damage) {
    if (Number.isFinite(damage) && damage > 0) this.#damage = Math.min(REQUIRED_DAMAGE, this.#damage + damage);
  }

  recordShower(level, id) {
    if (this.#bathroomComplete || !TJ_FLOORS.includes(level)) return;
    const { showers, rooms } = levelShowers(level);
    const shower = showers.find(s => s.id === id);
    if (!shower || !rooms[shower.room]) return;
    const key = `${level}/${shower.room}`;
    const roomShowers = showers.filter(s => s.room === shower.room);
    const turnedOn = this.#showers.get(key) ?? new Set();
    turnedOn.add(id);
    this.#showers.set(key, turnedOn);
    this.#bathroomComplete = roomShowers.every(s => turnedOn.has(s.id));
  }

  checklist() {
    return [
      { label: 'Visit all four floors, including the basement', value: `${this.#floors.size}/${TJ_FLOORS.length}`, done: this.#floors.size === TJ_FLOORS.length },
      { label: 'Deal damage to other players', value: `${Math.floor(this.#damage)}/${REQUIRED_DAMAGE}`, done: this.#damage >= REQUIRED_DAMAGE },
      { label: 'Personally turn on every shower in one bathroom', value: this.#bathroomComplete ? '1/1' : '0/1', done: this.#bathroomComplete },
    ];
  }

  takeInvitation() {
    if (!this.canEnter || this.#invited) return false;
    this.#invited = true;
    return true;
  }

  finishMeeting() {
    if (!this.canEnter || this.#unlocked) return false;
    this.#unlocked = true;
    return true;
  }
}

export const tjUnlock = new TjUnlock();

export const isTjLocked = id => id === 'tj' && !tjUnlock.unlocked;
