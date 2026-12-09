import { NextFunction, Request, Response, Router } from 'express';
import * as Joi from 'joi';
import {
  ArenaHelper,
  BattleType,
  BattleTypeFriendly,
  BattleTypeFriendlyReversed,
  ChallengeMode,
  gameTypes
} from 'wrap-royale';
import { redis } from '../config/redis';
import { IPopularDecksResponseEnriched } from '../helpers/pre-processor';

export const decksRouter: Router = Router();

/**
 * Setup Pages route handlers.
 */
decksRouter.get('/challenge/:challengeType?', challengeDecks);
decksRouter.get('/:battleType/:arenaNumber?', pvpDecks);

async function challengeDecks(req: Request, res: Response, next: NextFunction): Promise<void> {
  // Parameter validation
  const validChallengeTypes: string[] = ['grand', 'classic', 'reddit-decks'];
  const popularDecksParameters: Joi.ObjectSchema = Joi.object({
    challengeType: Joi.string().valid(validChallengeTypes)
  }).required();

  const { error, value: validatedParams } = Joi.validate(req.params, popularDecksParameters);
  if (error) {
    return next();
  }

  const challengeType: string = validatedParams.challengeType;
  let challengeTypeLabel: string = '';
  let challengeId: number = null;
  switch (challengeType) {
    case 'classic':
      challengeTypeLabel = 'Classic challenge';
      challengeId = ChallengeMode.Classic;
      break;
    case 'reddit-decks':
      challengeTypeLabel = 'Reddit Decks Challenge';
      challengeId = 73001358;
      break;
    default:
      challengeTypeLabel = 'Grand challenge';
      challengeId = ChallengeMode.Grand;
  }

  const popularDecks: IPopularDecksResponseEnriched[] = await redis.getPopularDecks(
    BattleType.Challenge,
    null,
    challengeId
  );

  return res.render('decks/decks', {
    battleTypeLabel: 'Challenge',
    battleType: 'challenge',
    challengeTypeLabel,
    popularDecks,
    BattleTypeFriendly,
    gameTypes
  });
}

/**
 * Renders popular decks for a given battle type (and arena)
 */
async function pvpDecks(req: Request, res: Response, next: NextFunction): Promise<void> {
  // Parameter validation
  const validBattleTypeKeys: string[] = Object.keys(BattleTypeFriendlyReversed);
  const popularDecksParameters: Joi.ObjectSchema = Joi.object({
    battleType: Joi.string()
      .valid(validBattleTypeKeys)
      .required(),
    arenaNumber: Joi.alternatives().when('battleType', {
      is: BattleTypeFriendly.PvP,
      then: Joi.number()
        .min(1)
        .max(12)
    })
  }).required();

  const { error, value: validatedParams } = Joi.validate(req.params, popularDecksParameters);
  if (error) {
    return next();
  }

  // Parameters are valid, get the decks now
  let battleType: string = validatedParams.battleType;
  const arenaNumber: number = validatedParams.arenaNumber;
  const arenaId: number = arenaNumber != null ? ArenaHelper.getArenaByNumber(arenaNumber).id : null;
  let arenaLabel: string = arenaId != null ? ArenaHelper.getArenaByNumber(arenaNumber).name.en : 'All arenas';
  if (arenaNumber === 12) {
    arenaLabel = 'Arena 12+';
  }

  // Resolve actual BattleType from given BattleTypeFriendly value
  battleType = BattleTypeFriendlyReversed[battleType];
  const popularDecks: IPopularDecksResponseEnriched[] = await redis.getPopularDecks(<BattleType>battleType, arenaId);

  let battleTypeLabel: string = '';
  switch (battleType) {
    case 'PvP':
      battleTypeLabel = 'Arena';
      break;
    case '2v2':
      battleTypeLabel = '2v2';
      break;
    case 'challenge':
      battleTypeLabel = 'Challenge';
      break;
    case 'challenge2v2':
      battleTypeLabel = 'Challenge 2v2';
      break;
    case 'tournament':
      battleTypeLabel = 'Tournament';
      break;

    default:
      battleTypeLabel = 'Unknown';
  }

  return res.render('decks/decks', {
    battleTypeLabel,
    battleType,
    arenaLabel,
    popularDecks,
    BattleTypeFriendly,
    gameTypes
  });
}
