const characterBases = require('../assets/characters');
const characterInfos = require('../assets/spells_characters');
import * as fs from 'fs';
/**
 * 
 */

const levelStats: any = [];
console.log(characterBases.length);
console.log(characterInfos.length);
for (let i: number = 0; i < characterBases.length; i += 1) {
  const characterBase: any = characterBases[i];
  const characterInfo: any = characterInfos[i];
  try {
    if (characterBase.scid !== characterInfo.scid) { console.log('INVAID'); }
  } catch {
    console.log(characterBase);
  }
}
console.log('done.');

/*fs.writeFile('../assets/level_stats.json', JSON.stringify(levelStats), function(err: Error) {
  if (err) throw err;
  console.log('complete');
  }
);*/