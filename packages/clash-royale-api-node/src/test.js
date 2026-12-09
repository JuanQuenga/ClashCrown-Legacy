var jsonObjects = require('../assets/characters');
let defaultKeys = {};
const globalKeys = {};
for (let i = 0; i < jsonObjects.length; i += 1) {
    const jsonObject = jsonObjects[i];
    if (i === 0) {
        defaultKeys = jsonObject;
    } else {
        for (const key in defaultKeys) {
            if (!jsonObject[key]) { delete defaultKeys[key]; }
        }
    }
    for (const key in jsonObject) {
        if (!globalKeys[key]) { globalKeys[key] = jsonObject[key]; }
    }
}
console.log(globalKeys);
console.log(defaultKeys);