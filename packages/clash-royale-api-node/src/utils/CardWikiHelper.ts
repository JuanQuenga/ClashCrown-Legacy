import * as fs from 'fs';
import * as path from 'path';
import { IIconUrls, Rarity } from '../common/types';
import { IText, LocaleHelper } from './LocaleHelper';
import { Locales } from './LocaleHelper';

export enum CardType {
  Character = 'character',
  Spell = 'spell',
  Building = 'building'
}

/**
 * Helper class for retrieving card details by name or decklink id
 */
export module CardWikiHelper {
  const areaEffectObjects: Map<string, IAreaEffectObjDetails> = new Map();

  const spells: Map<string, ICardDetails> = new Map();
  const buildings: Map<string, ICardDetails> = new Map();
  const characters: Map<string, ICharacterDetails> = new Map();

  const cardsById: Map<number, ICardDetails> = new Map();
  const cardsByName: Map<string, ICardDetails> = new Map();
  const cardIds: Set<number> = new Set();
  const cdnUrl: string = 'https://www.clashcrown.com';

  // Individual Units
  const areaEffectObjectsJsonPath: string = path.join(__dirname, '..', '..', 'assets', 'area_effect_objects.json');
  const areaEffectObjectsJson: ISpellJson[] = <ISpellJson[]>JSON.parse(fs.readFileSync(areaEffectObjectsJsonPath, 'utf8'));

  // Load json object array into Maps
  for (const unit of areaEffectObjectsJson) {
    const unitNormalized: ICardDetails = convertToAreaEffectObjDetails(unit, CardType.Spell);
    if (unitNormalized == null) { continue; }
    spells.set(unitNormalized.name.en, unitNormalized);
  }


  // Individual Units
  const spellsJsonPath: string = path.join(__dirname, '..', '..', 'assets', 'character_buffs.json');
  const charactersJsonPath: string = path.join(__dirname, '..', '..', 'assets', 'characters.json');
  const buildingsJsonPath: string = path.join(__dirname, '..', '..', 'assets', 'buildings.json');
  const spellsJson: ISpellJson[] = <ISpellJson[]>JSON.parse(fs.readFileSync(spellsJsonPath, 'utf8'));
  const charactersJson: ICharacterJson[] = <ICharacterJson[]>JSON.parse(fs.readFileSync(charactersJsonPath, 'utf8'));
  const buildingsJson: IBuildingJson[] = <IBuildingJson[]>JSON.parse(fs.readFileSync(buildingsJsonPath, 'utf8'));

  // Load json object array into Maps
  for (const unit of spellsJson) {
    const unitNormalized: ICardDetails = addLevelStats(unit, CardType.Spell);
    if (unitNormalized == null) { continue; }
    spells.set(unitNormalized.name.en, unitNormalized);
  }

  for (const unit of charactersJson) {
    const unitNormalized: ICardDetails = addLevelStats(unit, CardType.Character);
    if (unitNormalized == null) { continue; }
    spells.set(unitNormalized.name.en, unitNormalized);
  }

  for (const unit of buildingsJson) {
    const unitNormalized: ICardDetails = addLevelStats(unit, CardType.Building);
    if (unitNormalized == null) { continue; }
    spells.set(unitNormalized.name.en, unitNormalized);
  }

  // Cards
  const spellCardsJsonPath: string = path.join(__dirname, '..', '..', 'assets', 'spells_other.json');
  const characteCardsJsonPath: string = path.join(__dirname, '..', '..', 'assets', 'spells_characters.json');
  const buildingCardsJsonPath: string = path.join(__dirname, '..', '..', 'assets', 'spells_buildings.json');
  const spellCards: ISpellJson[] = <ISpellJson[]>JSON.parse(fs.readFileSync(spellCardsJsonPath, 'utf8'));
  const characterCards: ICharacterJson[] = <ICharacterJson[]>JSON.parse(fs.readFileSync(characteCardsJsonPath, 'utf8'));
  const buildingCards: IBuildingJson[] = <IBuildingJson[]>JSON.parse(fs.readFileSync(buildingCardsJsonPath, 'utf8'));

  // Load cards object array into Maps
  for (const card of spellCards) {
    const cardNormalized: ICardDetails = convertToCardDetails(card, CardType.Spell);
    if (cardNormalized == null) { continue; }
    addCardToMaps(cardNormalized);
  }

  for (const card of characterCards) {
    const cardNormalized: ICardDetails = convertToCardDetails(card, CardType.Character);
    if (cardNormalized == null) { continue; }
    addCardToMaps(cardNormalized);
  }

  for (const card of buildingCards) {
    const cardNormalized: ICardDetails = convertToCardDetails(card, CardType.Building);
    if (cardNormalized == null) { continue; }
    addCardToMaps(cardNormalized);
  }


  /**
   * Adds a card with all it's details to the maps. For each locale one entry has to be made, so that we can
   * lookup the card by any localized name.
   * @param card Card with all details to be added
   */
  function addCardToMaps(card: ICardDetails): void {
    cardIds.add(card.id);
    cardsById.set(card.id, card);
    const keys: (keyof typeof Locales)[] = <(keyof typeof Locales)[]>Object.keys(Locales);
    for (const key of keys) {
      const locale: string = Locales[key];
      cardsByName.set(`${locale}-${card.name[locale]}`, card);
    }
  }

  function convertToProjectileDetails(card: ICharacterJson | ISpellJson | IBuildingJson, cardType: CardType): ICardDetails {
    // Filter invalid objects first
    if (card.TID == null || (card.notInUse != null && card.notInUse)) {
      return null;
    }

    const cardText: IText = LocaleHelper.getTextById(card.TID);
    const cardSlugs: IText = LocaleHelper.getSluggifiedTextById(card.TID);

    return {
      id: card.scid,
      slug: cardSlugs,
      cardKey: card.iconFile,
      name: cardText,
      description: LocaleHelper.getTextById(card.TID_INFO),
      iconUrls: {
        tiny: `${cdnUrl}/img/clash-royale/cards/${cardSlugs.en}-tiny.png`,
        small: `${cdnUrl}/img/clash-royale/cards/${cardSlugs.en}-small.png`,
        medium: `${cdnUrl}/img/clash-royale/cards/${cardSlugs.en}-medium.png`,
        large: `${cdnUrl}/img/clash-royale/cards/${cardSlugs.en}-large.png`
      },
      elixir: card.manaCost,
      cardType,
      rarity: <Rarity>card.rarity,
      unlockArena: card.unlockArena,
    };
  }

  /**
   * Tries to convert a given character, spell or building to ICardDetails. If that fails it will return null.
   * @param card Either a character, spell or building which shall be normalized
   */
  function convertToCardDetails(card: ICharacterJson | ISpellJson | IBuildingJson, cardType: CardType): ICardDetails {
    // Filter invalid objects first
    if (card.TID == null || (card.notInUse != null && card.notInUse)) {
      return null;
    }

    const cardText: IText = LocaleHelper.getTextById(card.TID);
    const cardSlugs: IText = LocaleHelper.getSluggifiedTextById(card.TID);

    return {
      id: card.scid,
      slug: cardSlugs,
      cardKey: card.iconFile,
      name: cardText,
      description: LocaleHelper.getTextById(card.TID_INFO),
      iconUrls: {
        tiny: `${cdnUrl}/img/clash-royale/cards/${cardSlugs.en}-tiny.png`,
        small: `${cdnUrl}/img/clash-royale/cards/${cardSlugs.en}-small.png`,
        medium: `${cdnUrl}/img/clash-royale/cards/${cardSlugs.en}-medium.png`,
        large: `${cdnUrl}/img/clash-royale/cards/${cardSlugs.en}-large.png`
      },
      elixir: card.manaCost,
      cardType,
      rarity: <Rarity>card.rarity,
      unlockArena: card.unlockArena,
    };
  }

  /**
   * Returns card details by cardId
   * @param cardId The card's id (we use Supercell's ids)
   */
  export function getCardById(cardId: number): ICardDetails {
    const card: ICardDetails = cardsById.get(cardId);
    if (card == null) { throw new TypeError(`A card with the id '${cardId}' does not exist`); }

    return card;
  }

  /**
   * Returns an array of card details for a given array of card ids.
   * @param localCardIds An array of card ids
   */
  export function getCardsByIds(localCardIds: number[]): ICardDetails[] {
    const cardDetails: ICardDetails[] = [];
    for (const id of localCardIds) {
      cardDetails.push(getCardById(id));
    }

    return cardDetails;
  }

  /**
   * Returns card details by card name.
   * @param cardName The card's name.
   * @param locale In what language the given name is.
   */
  export function getCardByName(cardName: string, locale: Locales = Locales.En): ICardDetails {
    const card: ICardDetails = cardsByName.get(`${locale}-${cardName}`);
    if (card == null) { throw new TypeError(`A card with the name '${cardName}' does not exist for the Locale '${locale}'`); }

    return card;
  }

  /**
   * Pass an array of cardIds and you will get all "not mentioned" Cards back.
   *
   * Example: You want to pass all cardIds of a player's found cards. This method will return an array of cardDetails
   * of all missing / to be found cards.
   * @param existingCardIds An array of cardIds which already have been found
   */
  export function getToBeFoundCards(existingCardIds: number[]): ICardDetails[] {
    const existingCardSet: Set<number> = new Set(existingCardIds);
    const missingCardIds: number[] = [...cardIds].filter((x: number) => !existingCardSet.has(x));

    return missingCardIds.map((x: number) => cardsById.get(x));
  }
}

export interface ICardDetails {
  /**
   * Supercell's card id (26000000 - 28xxxxxx).
   */
  id: number;
  /**
   * Localized slugs of card names.
   */
  slug: IText;
  /**
   * Supercell's internal card name.
   */
  cardKey: string;
  /**
   * Localized card names.
   */
  name: IText;
  /**
   * Localized card descriptions.
   */
  description: IText;
  iconUrls?: IIconUrls;
  /**
   * Elixir cost for this card.
   */
  elixir: number;
  /**
   * Is this card a character, spell or building.
   */
  cardType: CardType;
  /**
   * The card rarity (e.g. 'Common')
   */
  rarity: Rarity;
  /**
   * At what arena can you get this card from chests.
   */
  unlockArena: string;
}

export interface IAreaEffectObjDetails {
  name: string,
  rarity: string,
  lifeDuration: number,
  radius: number,
  hitsGround: boolean,
  hitsAir: boolean,
  lifeDurationIncreasePerLevel: number, // level stats
  lifeDurationIncreaseAfterTournamentCap: number, // level stats
  hitSpeed: number,
  buff: string,
  buffTime: number,
  capBuffTimeToAreaEffectTime: boolean,
  buffNumber: number,
  onlyOwnTroops: boolean,
  buffTimeIncreasePerLevel: number, // level stats
  buffTimeIncreaseAfterTournamentCap: number, // level stats
  projectile?: string, // level stats (lightning projectile)
  damage?: number, // level stats (zap)
  crownTowerDamagePercent?: number, // level stats (zap)
  spawnCharacter?: string, // graveyard /*
  spawnInterval?: number,
  spawnRandomizeSequence: true,
  spawnTime?: number,
  spawnCharacterLevelIndex?: number,
  spawnInitialDelay?: number,
  spawnMinRadius?: number, // graveyard */
  ignoreBuildings?: boolean,
  controlsBuff?: boolean,
  attractPercentage: 220,
  clone: true
}

export interface IProjectileDetails {
  name: string,
  rarity: string,
  speed: number,
  onlyEnemies: boolean,
  hitEffect: string,
  damage: number, // Level Stats
  crownTowerDamagePercent: number, // Level Stats
  pushback: number,
  radius: number,
  aoeToAir: boolean,
  aoeToGround: boolean,
  gravity: number,
  homing: boolean,
  use360Frames: boolean,
  spawnCharacterLevelIndex: number,
  spawnCharacterDeployTime: number,
  spawnCharacter: string, // Level Stats
  spawnConstPriority: boolean,
  spawnCharacterCount: number, // Level Stats
  targetBuff: string, // Level Stats (maybe)
  buffTime: number,
  shadowDisableRotate: boolean,
  projectileRadius: number,
  projectileRange: number,
  spawnProjectile: string,
  minDistance: number,
  pushbackAll: boolean,
  projectileRadiusY: number,
  constantHeight: number,
  shakesTargets: boolean,
  pingpongVisualTime: number,
  damagingDistance: number,
  shakesShooter: number,
  checkCollisions: boolean,
  randomDelay: number,
  chainedHitRadius: number,
  chainedHitCount: number,
  scale: number 
}

export interface ICharacterDetails {
  name: string,
  rarity: string,
  sightRange: number,
  deployTime: number,
  hitpoints: number,
  hitSpeed: number,
  loadTime: number,
  range: number,
  attacksGround: boolean,
  scale: number,
  collisionRadius: number,
  mass: number,
  healthBar: 'Medium',
  TID: string,
  scid: number,
  speed: number,
  damage: number,
  spawnEffect: 'knight_deploy',
  shadowScaleX: 85,
  shadowScaleY: 85,
  shadowY: -10,
  shadowSkew: 35,
  scale: 98,
  collisionRadius: 500,
  mass: 6,
  healthBar: 'Medium',
  healthBarOffsetY: 35,
  damageExportName: 'filter_damage',
  attackStartEffect: 'knight_attack_start',
  projectileStartRadius: 450,
  projectileStartZ: 450,
  TID: 'TID_SPELL_KNIGHT',
  deployBaseAnimExportName: 'filter_deploy_unit_default',
  projectile: string,
  attacksAir: boolean,
  projectileEffect: 'ArcherAttack',
  deployDelay: 400,
  shadowX: -5,
  targetOnlyBuildings: true,
  crowdEffects: true,
  ignorePushback: true,
  stopMovementAfterMS: 640,
  waitMS: 100,
  sightClip: 2000,
  sightClipSide: 2000,
  walkingSpeedTweakPercentage: 20,
  flyingHeight: 1500,
  deathSpawnCharacter: 'BalloonBomb',
  spawnStartTime: 1000,
  spawnInterval: 300,
  spawnNumber: 3,
  spawnPauseTime: 6400,
  spawnCharacterLevelIndex: 5,
  spawnCharacter: 'Skeleton',
  spawnCharacterEffect: 'witch_deploy_skeleton',
  deathDamageRadius: 2000,
  deathDamage: 195,
  deathPushBack: 1800,
  continuousEffect: 'golem_cont_effect',
  deathSpawnCount: 2,
  deathSpawnRadius: 1500,
  deathSpawnPushback: true,
  dontStopMoveAnim: true,
  areaDamageRadius: 2000,
  selfAsAoeCenter: true,
  spawnRadius: 800,
  chargeRange: 250,
  damageSpecial: 490,
  damageEffectSpecial: 'prince_charge_hit',
  chargeEffect: 'prince_charge',
  chargeSpeedMultiplier: 200,
  jumpHeight: 4000,
  landingEffect: 'hog_rider_landing',
  jumpSpeed: 160,
  jumpEnabled: true,
  customFirstProjectile: 'PrincessProjectile',
  multipleProjectiles: 5,
  shieldHitpoints: 200,
  shieldLostEffect: 'GuardShieldDown',
  blueShieldExportName: 'BlackKnight_shield_blue',
  redShieldExportName: 'BlackKnight_shield_red',
  kamikaze: true,
  crownTowerDamagePercent: -60,
  spawnPathfindSpeed: 650,
  spawnPathfindEffect: 'miner_travel_effect',
  loadFirstHit: true,
  attackPushBack: 750,
  projectileEffectSpecial: 'zapmachine_attack',
  loadAttackEffect1: 'zapmachine_load_weapon_1',
  loadAttackEffect2: 'zapmachine_load_weapon_2',
  loadAttackEffect3: 'zapmachine_load_weapon_3',
  loadAttackEffectReady: 'zapmachine_load_weapon',
  rotateAngleSpeed: 600,
  deathAreaEffect: 'FreezeIceGolemite',
  variableDamage2: 100,
  variableDamageTime1: 2000,
  variableDamage3: 350,
  variableDamageTime2: 2000,
  targettedDamageEffect1: 'inferno_dragon_beam_lvl1',
  targettedDamageEffect2: 'inferno_dragon_beam_lvl2',
  targettedDamageEffect3: 'inferno_dragon_beam_lvl3',
  flameEffect1: 'inferno_dragon_muzzle',
  flameEffect2: 'inferno_dragon_muzzle_stage2',
  flameEffect3: 'inferno_dragon_muzzle_stage3',
  targetEffectY: -20,
  visualHitSpeed: 1200,
  spawnDeployBaseAnim: 'filter_deploy_unit_miner',
  spawnAngleShift: 180,
  deathSpawnDeployTime: 1000,
  targetedHitEffect: 'battle_ram_hit',
  attackShakeTime: 500,
  multipleTargets: 2,
  allTargetsHit: true,
  buffOnDamage: 'ZapFreeze',
  buffOnDamageTime: 500,
  spawnAreaObject: 'Zap',
  spawnAreaObjectLevelIndex: 8,
  dashImmuneToDamageTime: 100,
  dashStartEffect: 'assassin_dash_start',
  dashEffect: 'assassin_dashing',
  dashCooldown: 800,
  dashDamage: 320,
  dashFilter: 'filter_bandit_charge',
  dashMinRange: 3500,
  dashMaxRange: 6000,
  hideTimeMs: 400,
  buffWhenNotAttacking: 'Invisibility',
  buffWhenNotAttackingTime: 1200,
  buffWhenNotAttackingEffect: 'BlowdartArrowHit',
  buffWhenNotAttackingRemoveEffect: 'BlowdartArrowHit',
  attachedCharacter: 'GhostOverlay',
  targetedEffectVisualPushback: 750,
  shadowCustom: 'bat_shadow',
  shadowCustomLow: 'bat_shadow',
  attackDashTime: 150,
  loopingFilter: 'filter_wiggle',
  healOnMorph: true,
  morphKeepTarget: true,
  lifeTime: 20000,
  morphTime: 1000,
  hasRotationOnTimeline: true,
  dashPushBack: 1000,
  dashRadius: 2200,
  dashConstantTime: 800,
  dashLandingTime: 300,
  spawnLimit: 1,
  spawnPushback: 1000,
  spawnPushbackRadius: 1000,
  loopMoveEffect: true,
  flyDirectPaths: true,
  kamikazeTime: 500,
  kamikazeEffect: 'skeleton_balloon_die'
}

export interface IBuildingDetails {
    identifier: string,
    name: IText,
    slug: IText,
    rarity: Rarity,
    deployTime: number,
    hitpoints: number,
    hitSpeed: number,
    attacksGround: boolean,
    lifeTime: number,
    scale: number,
    collisionRadius: number,
    spawnInterval?: number,
    spawnNumber?: number,
    spawnPauseTime?: number,
    spawnCharacterLevelIndex?: number,
    spawnCharacter?: string,
    scid: number,
    sightRange?: number

    "name": "Tesla",
    "rarity": "Common",
    "sightRange": 5500,
    "deployTime": 1000,
    "hitpoints": 450,
    "hitSpeed": 1000,
    "loadTime": 300,
    "damage": 90,
    "range": 5500,
    "attacksGround": true,
    "attacksAir": true,
    "lifeTime": 40000,
    "fileName": "sc/building_tesla.sc",
    "blueExportName": "tesla1_blue",
    "redExportName": "tesla1_red",
    "damageEffect": "tesla_hit_effect",
    "deathEffect": "tesla_die",
    "spawnEffect": "tesla_deploy",
    "shadowScaleX": 80,
    "shadowScaleY": 80,
    "shadowSkew": 35,
    "scale": 90,
    "collisionRadius": 500,
    "healthBarOffsetY": 10,
    "attackStartEffect": "Tesla_beam",
    "projectileStartRadius": 1000,
    "projectileStartZ": 1000,
    "TID": "TID_BUILDING_TESLA",
    "targetEffectY": -60,
    "hidesWhenNotAttacking": true,
    "hideTimeMs": 800,
    "targetedHitEffect": "Tesla_beam",
    "upTimeMs": 800,
    "hideEffect": "tesla_down",
    "appearEffect": "tesla_up",
    "scid": 35000008
  },
}

export interface IBuildingJson {
  name: string;
  iconFile: string;
  unlockArena: string;
  rarity: string;
  manaCost: number;
  summonCharacter: string;
  castSound: string;
  TID: string;
  TID_INFO: string;
  scid: number;
  notInUse?: boolean;
}

export interface ICharacterJson {
  name: string;
  iconFile: string;
  unlockArena: string;
  rarity: string;
  manaCost: number;
  summonCharacter: string;
  effect: string;
  TID: string;
  TID_INFO: string;
  scid: number;
  summonNumber?: number;
  onlyOwnTroops?: boolean;
  summonRadius?: number;
  summonCharacterLevelIndex?: number;
  statsUnderInfo?: boolean;
  canDeployOnEnemySide?: boolean;
  touchdownLimitedDeploy?: boolean;
  summonCharacterSecond?: string;
  summonCharacterSecondCount?: number;
  radius?: number;
  iconSWF?: string;
  notInUse?: boolean;
  releaseDate?: string;
  summonDeployDelay?: number;
  projectile?: string;
  height?: number;
}

export interface ISpellJson {
  name: string;
  iconFile: string;
  unlockArena: string;
  rarity: string;
  manaCost: number;
  projectile?: string;
  canPlaceOnBuildings: boolean;
  onlyEnemies?: boolean;
  canDeployOnEnemySide?: boolean;
  castSound: string;
  TID: string;
  TID_INFO: string;
  scid: number;
  radius?: number;
  effect?: string;
  multipleProjectiles?: number;
  customFirstProjectile?: string;
  onlyOwnTroops?: boolean;
  areaEffectObject?: string;
  touchdownLimitedDeploy?: boolean;
  mirror?: boolean;
  spellAsDeploy?: boolean;
  indicatorFileName?: string;
  indicatorEffect?: string;
  hideRadiusIndicator?: boolean;
  notInUse?: boolean;
}
